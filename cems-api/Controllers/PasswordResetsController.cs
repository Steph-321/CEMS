using System.Data;
using Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/password-resets")]
    public sealed class PasswordResetsController : ApiControllerBase
    {
        private static readonly TimeSpan OtpLifetime = TimeSpan.FromMinutes(5);
        private static readonly TimeSpan OtpResendCooldown = TimeSpan.FromMinutes(2);
        private static readonly TimeSpan TemporaryPasswordLifetime = TimeSpan.FromMinutes(30);
        private const int MaxOtpAttempts = 5;
        private const string InvalidOtpMessage = "That code is invalid or expired. Request a new code and try again.";
        private const string GenericStartMessage =
            "If an active account matches that email, a reset code has been sent. It expires in 5 minutes; you can request another after 2 minutes.";

        private readonly PasswordResetService _resetService;
        private readonly IGoogleEmailService _email;
        private readonly ILogger<PasswordResetsController> _logger;

        public PasswordResetsController(
            CemsDbContext db,
            PasswordResetService resetService,
            IGoogleEmailService email,
            ILogger<PasswordResetsController> logger) : base(db)
        {
            _resetService = resetService;
            _email = email;
            _logger = logger;
        }

        [HttpPost("start")]
        [AllowAnonymous]
        [EnableRateLimiting("password-reset-start")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<ActionResult<PasswordResetChallengeResponse>> Start(
            [FromBody] StartPasswordResetRequest request,
            CancellationToken cancellationToken)
        {
            var email = request.Email.Trim().ToLowerInvariant();
            var user = await Db.Users
                .Include(account => account.Department)
                .AsNoTracking()
                .FirstOrDefaultAsync(account =>
                    account.Email.ToLower() == email
                    && account.AccountStatus == "Active"
                    && account.EmailVerifiedAt != null
                    && (account.DepartmentId == null ||
                        (account.Department!.IsActive && !account.Department.IsArchived)),
                    cancellationToken);

            var now = DateTime.UtcNow;
            string code;
            PasswordResetRequest challenge;

            await using (var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken))
            {
                var lastRequestAt = await Db.PasswordResetRequests
                    .Where(item => item.Email == email)
                    .OrderByDescending(item => item.CreatedAtUtc)
                    .Select(item => (DateTime?)item.CreatedAtUtc)
                    .FirstOrDefaultAsync(cancellationToken);
                var resendAt = lastRequestAt?.Add(OtpResendCooldown);
                if (resendAt is DateTime availableAt && now < availableAt)
                {
                    var retryAfterSeconds = (int)Math.Ceiling((availableAt - now).TotalSeconds);
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = $"Please wait {retryAfterSeconds} seconds before requesting another code.",
                        retryAfterSeconds
                    });
                }

                code = _resetService.CreateOtp();
                challenge = new PasswordResetRequest
                {
                    Id = Guid.NewGuid(),
                    UserId = user?.UserId,
                    Email = email,
                    OtpHash = _resetService.HashOtp(code),
                    OtpExpiresAtUtc = now.Add(OtpLifetime),
                    CreatedAtUtc = now,
                    Status = "AwaitingOtp",
                };

                var previousChallenges = await Db.PasswordResetRequests
                    .Where(item => item.Email == email && item.Status == "AwaitingOtp")
                    .ToListAsync(cancellationToken);
                foreach (var previous in previousChallenges)
                    previous.Status = "Superseded";

                Db.PasswordResetRequests.Add(challenge);
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }

            if (user is not null)
            {
                try
                {
                    await _resetService.SendOtpAsync(user.Email, user.FullName, code, cancellationToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception,
                        "Could not send a password-reset OTP for request {PasswordResetRequestId}.",
                        challenge.Id);
                }
            }

            return Ok(new PasswordResetChallengeResponse(
                challenge.Id,
                challenge.OtpExpiresAtUtc,
                challenge.CreatedAtUtc.Add(OtpResendCooldown),
                GenericStartMessage));
        }

        [HttpPost("verify")]
        [AllowAnonymous]
        [EnableRateLimiting("password-reset-verify")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> Verify(
            [FromBody] VerifyPasswordResetOtpRequest request,
            CancellationToken cancellationToken)
        {
            await using var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);
            var reset = await Db.PasswordResetRequests
                .FirstOrDefaultAsync(item => item.Id == request.RequestId, cancellationToken);
            if (reset is null) return Fail(400, InvalidOtpMessage);

            if (reset.Status == "Pending" && reset.UserId is not null)
                return Ok(new { message = "Your identity is verified. A Super Admin has been notified and will email a temporary password valid for 30 minutes." });

            var now = DateTime.UtcNow;
            if (reset.Status != "AwaitingOtp" || now >= reset.OtpExpiresAtUtc)
            {
                reset.Status = "Expired";
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(400, InvalidOtpMessage);
            }

            if (!_resetService.VerifyOtp(reset.OtpHash, request.Code))
            {
                reset.FailedAttempts++;
                if (reset.FailedAttempts >= MaxOtpAttempts)
                    reset.Status = "Expired";
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(400, InvalidOtpMessage);
            }

            if (reset.UserId is not int userId)
            {
                reset.Status = "Expired";
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(400, InvalidOtpMessage);
            }

            var user = await Db.Users
                .Include(account => account.Department)
                .FirstOrDefaultAsync(account =>
                    account.UserId == userId
                    && account.EmailVerifiedAt != null
                    && account.AccountStatus == "Active"
                    && (account.DepartmentId == null ||
                        (account.Department!.IsActive && !account.Department.IsArchived)),
                    cancellationToken);
            if (user is null)
            {
                reset.Status = "Expired";
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(400, InvalidOtpMessage);
            }

            var previousRequests = await Db.PasswordResetRequests
                .Where(item => item.UserId == user.UserId
                    && item.Id != reset.Id
                    && item.Status == "Pending")
                .ToListAsync(cancellationToken);
            foreach (var previous in previousRequests)
                previous.Status = "Superseded";

            reset.Status = "Pending";
            reset.VerifiedAtUtc = now;
            var admins = await Db.Users
                .Where(account => account.Role!.RoleName == Roles.SuperAdmin && account.AccountStatus == "Active")
                .Select(account => new { account.UserId, account.Email, account.FullName })
                .ToListAsync(cancellationToken);

            var notifications = new List<(Notification Notification, string Email, string FullName)>();
            foreach (var admin in admins)
            {
                var notification = new Notification
                {
                    RecipientUserId = admin.UserId,
                    NotificationType = "PasswordReset",
                    Title = "Password reset requested",
                    Message = $"User {user.FullName} ({user.Email}) verified their identity and requested a password reset.",
                    CreatedAt = now,
                };
                Db.Notifications.Add(notification);
                notifications.Add((notification, admin.Email, admin.FullName));
            }

            LogActivity(user.UserId, "Password Reset Requested",
                $"{user.FullName} ({user.Email}) verified their identity and requested a password reset.",
                departmentId: user.DepartmentId);
            await Db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            foreach (var item in notifications)
            {
                try
                {
                    await _email.SendAsync(new SendEmailRequest
                    {
                        To = item.Email,
                        Subject = "CEMS: Password reset requested",
                        Body = $"Hi {item.FullName},\n\n{item.Notification.Message}\n\n" +
                            "Review the request in the Super Admin Password Reset Requests section."
                    }, cancellationToken);
                    item.Notification.EmailedAt = DateTime.UtcNow;
                    await Db.SaveChangesAsync(cancellationToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception,
                        "Could not email Super Admin {SuperAdminUserId} about password reset request {PasswordResetRequestId}; the saved notification will be retried.",
                        item.Notification.RecipientUserId,
                        reset.Id);
                }
            }

            return Ok(new
            {
                message = "Your identity is verified. A Super Admin has been notified and will email a temporary password valid for 30 minutes."
            });
        }

        [HttpGet("pending")]
        [Authorize(Roles = Roles.SuperAdmin)]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> GetPending(CancellationToken cancellationToken)
        {
            var requests = await Db.PasswordResetRequests
                .AsNoTracking()
                .Where(request => request.Status == "Pending" && request.UserId != null)
                .Join(Db.Users,
                    request => request.UserId,
                    user => user.UserId,
                    (request, user) => new
                    {
                        request.Id,
                        request.Email,
                        user.FullName,
                        user.AccountStatus,
                        request.CreatedAtUtc,
                        request.VerifiedAtUtc,
                    })
                .OrderBy(request => request.VerifiedAtUtc)
                .ToListAsync(cancellationToken);
            return Ok(requests);
        }

        [HttpPost("{id:guid}/issue-temporary-password")]
        [Authorize(Roles = Roles.SuperAdmin)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status502BadGateway)]
        [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
        public async Task<IActionResult> IssueTemporaryPassword(
            Guid id,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            await using var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);
            var request = await Db.PasswordResetRequests
                .FirstOrDefaultAsync(item => item.Id == id && item.Status == "Pending", cancellationToken);
            if (request is null) return NotFound(new { message = "This password reset request is no longer pending." });

            var user = await Db.Users
                .Include(account => account.Department)
                .FirstOrDefaultAsync(account =>
                    account.UserId == request.UserId
                    && account.Email == request.Email
                    && account.EmailVerifiedAt != null
                    && account.AccountStatus == "Active"
                    && (account.DepartmentId == null ||
                        (account.Department!.IsActive && !account.Department.IsArchived)),
                    cancellationToken);
            if (user is null) return Conflict(new { message = "This account is no longer eligible for a password reset." });

            var now = DateTime.UtcNow;
            var expiresAt = now.Add(TemporaryPasswordLifetime);
            var temporaryPassword = _resetService.CreateTemporaryPassword();
            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(temporaryPassword);
            user.MustChangePassword = true;
            user.TemporaryPasswordExpiresAtUtc = expiresAt;
            user.TokenVersion++;
            user.FailedLoginCount = 0;
            user.LockoutEndUtc = null;
            request.Status = "Completed";
            request.CompletedAtUtc = now;
            LogActivity(caller.UserId, "Password Reset",
                $"A 30-minute temporary password was issued to {user.Username} ({user.FullName}).",
                departmentId: user.DepartmentId);
            await Db.SaveChangesAsync(cancellationToken);

            try
            {
                await _resetService.SendTemporaryPasswordAsync(
                    user.Email,
                    user.FullName,
                    temporaryPassword,
                    cancellationToken);
            }
            catch (GoogleIntegrationNotConnectedException exception)
            {
                await transaction.RollbackAsync(cancellationToken);
                _logger.LogWarning(exception, "Google email is not connected while issuing reset request {PasswordResetRequestId}.", id);
                return Fail(503, "Google email is not connected. Connect the system Google account, then retry.");
            }
            catch (GoogleIntegrationConfigurationException exception)
            {
                await transaction.RollbackAsync(cancellationToken);
                _logger.LogError(exception, "Google email is not configured while issuing reset request {PasswordResetRequestId}.", id);
                return Fail(503, "Google email is not configured. Correct the integration settings, then retry.");
            }
            catch (GoogleApiException exception)
            {
                await transaction.RollbackAsync(cancellationToken);
                _logger.LogWarning(exception, "Google could not deliver a temporary password for reset request {PasswordResetRequestId}.", id);
                return Fail(502, "The temporary password email could not be delivered. Retry the request.");
            }

            await transaction.CommitAsync(cancellationToken);
            return NoContent();
        }
    }
}
