using System.Data;
using System.ComponentModel.DataAnnotations;
using System.Linq.Expressions;
using System.Net.Http;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Data.SqlClient;
using Google;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;
using cems_api.Services;

namespace cems_api.Controllers
{
    /// <summary>
    /// User accounts.
    /// - SuperAdmin sees and manages every account.
    /// - An Administrator sees and manages the Staff (technician) accounts of their own department,
    ///   whoever created them.
    /// - Accounts are never deleted; they are deactivated (AccountStatus = Deactivated) and can be reactivated.
    /// - SuperAdmin accounts are only created with "dotnet run -- init-admin".
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class UsersController : ApiControllerBase
    {
        private static readonly TimeSpan OtpLifetime = TimeSpan.FromMinutes(5);
        private static readonly TimeSpan ResendCooldown = TimeSpan.FromSeconds(60);
        private static readonly TimeSpan VerificationLifetime = TimeSpan.FromMinutes(30);
        private const int MaxOtpAttempts = 5;
        private const int MaxOtpSends = 5;
        private const string GmailAddressError = "Enter a valid Gmail address.";
        private static readonly Regex GmailLocalPartPattern = new(
            "^[a-z0-9]+(?:\\.[a-z0-9]+)*$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);
        private static readonly Regex PlaceholderGmailLocalPartPattern = new(
            "^(?:test|fake|invalid|example|nonexistent|doesnotexist|notreal|unknown|dummy|sample|noaccount|noemail|nobody|none)(?:user|account|email|address|name|gmail)?[0-9]*$",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

        private readonly UserEmailVerificationService _emailVerification;
        private readonly UserEmailVerificationRequestRateLimiter _startRateLimiter;
        private readonly ILogger<UsersController> _logger;
        private readonly PasswordResetService _passwordEmails;

        public UsersController(
            CemsDbContext db,
            UserEmailVerificationService emailVerification,
            UserEmailVerificationRequestRateLimiter startRateLimiter,
            ILogger<UsersController> logger,
            PasswordResetService passwordEmails) : base(db)
        {
            _passwordEmails = passwordEmails;
            _emailVerification = emailVerification;
            _startRateLimiter = startRateLimiter;
            _logger = logger;
        }

        // ── GET /api/users ───────────────────────────────────
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var list = await Visible(caller)
                .OrderByDescending(u => u.CreatedAt)
                .Select(ToDto)
                .ToListAsync();
            return Ok(list);
        }

        [HttpPost("email-exists")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> CheckEmailExists(
            [FromBody] StartEmailVerificationRequest request,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var email = request.Email.Trim();
            if (!new EmailAddressAttribute().IsValid(email))
                return Fail(400, "Enter a valid email address.");

            var normalizedEmail = email.ToLowerInvariant();
            var exists = await Visible(caller)
                .AsNoTracking()
                .AnyAsync(user => user.Email.Trim().ToLower() == normalizedEmail, cancellationToken);
            return Ok(new { exists });
        }

        // ── POST /api/users ──────────────────────────────────
        /// <summary>Creates a local account after the registration email has been verified.</summary>
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateUserRequest request, CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            if (request.Role != Roles.Administrator && request.Role != Roles.Staff)
                return Fail(400, "Role must be Administrator or Staff.");
            if (!caller.IsSuperAdmin && request.Role != Roles.Staff)
                return Fail(403, "Administrators can only create Staff accounts.");
            if (string.IsNullOrWhiteSpace(request.FullName))
                return Fail(400, "Enter a full name.");
            if (!PasswordRules.IsStrongEnough(request.TemporaryPassword))
                return Fail(400, $"The temporary password must have {PasswordRules.Description}.");

            var emailInput = request.Email?.Trim() ?? string.Empty;
            if (!IsValidGmailAddress(emailInput))
                return Fail(400, GmailAddressError);
            if (request.VerificationId == Guid.Empty)
                return Fail(400, "Verify the Gmail address before creating the account.");

            var departmentId = caller.IsSuperAdmin ? request.DepartmentId : caller.DepartmentId;
            var department = await Db.Departments
                .FirstOrDefaultAsync(d => d.DepartmentId == departmentId, cancellationToken);
            if (department is null || !department.IsActive || department.IsArchived)
                return Fail(400, "Select an active department.");

            var (username, email) = Normalize(request.Username, emailInput);
            if (username.Length < 2) return Fail(400, "Enter a username.");
            var clash = await FindClashAsync(username, email, excludeId: null);
            if (clash is not null) return Fail(409, clash);

            var role = await Db.Roles.FirstOrDefaultAsync(r => r.RoleName == request.Role, cancellationToken);
            if (role is null) return Fail(400, "The selected role is unavailable.");

            await using var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);
            var verification = await LockPendingVerifications()
                .FirstOrDefaultAsync(item =>
                    item.Id == request.VerificationId &&
                    item.CreatedByUserId == caller.UserId &&
                    item.UserId == null &&
                    item.Email == email &&
                    item.VerifiedAt != null,
                    cancellationToken);
            if (verification is null || verification.CreatedAt <= DateTime.UtcNow - VerificationLifetime)
                return Fail(400, "Verify the Gmail address before creating the account.");

            var createdAt = DateTime.UtcNow;
            var user = new Users
            {
                FullName = request.FullName.Trim(),
                Username = username,
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.TemporaryPassword),
                RoleId = role.RoleId,
                DepartmentId = department.DepartmentId,
                AccountStatus = "Active",
                EmailVerifiedAt = verification.VerifiedAt,
                MustChangePassword = true,
                CreatedAt = createdAt,
                TemporaryPasswordExpiresAtUtc = createdAt.AddMinutes(30),
                CreatedByUserId = caller.UserId,
            };
            Db.Users.Add(user);

            if (request.Role == Roles.Administrator && string.IsNullOrWhiteSpace(department.DepartmentHead))
                department.DepartmentHead = user.FullName;

            LogActivity(caller.UserId, "Account Created",
                $"{request.Role} account {username} ({user.FullName}) was created in {department.Code}.",
                departmentId: department.DepartmentId);
            try
            {
                await Db.SaveChangesAsync(cancellationToken);
                await Db.PendingEmailVerifications
                    .Where(item => item.Id == verification.Id)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when
                (exception.InnerException is SqlException { Number: 2601 or 2627 })
            {
                await transaction.RollbackAsync(cancellationToken);
                return Fail(409, "That email address or username is already in use.");
            }

            // The account is already saved, so an email failure is reported instead of undoing it.
            var temporaryPasswordEmailed = true;
            try
            {
                await _passwordEmails.SendNewAccountPasswordAsync(
                    user.Email, user.FullName, user.Username, request.TemporaryPassword, CancellationToken.None);
            }
            catch (Exception exception)
            {
                temporaryPasswordEmailed = false;
                _logger.LogError(exception, "Could not email the temporary password for new user {UserId}.", user.UserId);
            }

            return Ok(new
            {
                user = await Db.Users
                    .Where(u => u.UserId == user.UserId)
                    .Select(ToDto)
                    .FirstAsync(CancellationToken.None),
                temporaryPasswordEmailed,
            });
        }

        [HttpPost("registration-email-verifications")]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> StartRegistrationEmailVerification(
            [FromBody] StartEmailVerificationRequest request,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var emailInput = request.Email.Trim();
            if (!IsValidGmailAddress(emailInput))
                return Fail(400, GmailAddressError);

            var email = emailInput.ToLowerInvariant();
            if (await Db.Users.AsNoTracking()
                .AnyAsync(user => user.Email.Trim().ToLower() == email, cancellationToken))
                return Conflict(new { message = "This email address is already used by a CEMS account." });

            var now = DateTime.UtcNow;
            var sendOtp = false;
            var isNewChallenge = false;
            string? otp = null;
            PendingEmailVerification pending;

            await using (var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken))
            {
                await Db.PendingEmailVerifications
                    .Where(item => item.CreatedAt <= now - VerificationLifetime)
                    .ExecuteDeleteAsync(cancellationToken);

                if (!_startRateLimiter.TryAcquire(
                    HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    out var retryAfterSeconds))
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = $"Too many verification requests. Retry in {retryAfterSeconds} seconds.",
                        retryAfterSeconds
                    });

                var existingPending = await LockPendingVerifications()
                    .FirstOrDefaultAsync(item => item.Email == email, cancellationToken);
                if (existingPending is not null)
                {
                    if (existingPending.UserId is not null || existingPending.CreatedByUserId != caller.UserId)
                        return Conflict(new { message = "An email verification is already in progress for this address." });

                    if (existingPending.VerifiedAt is not null)
                    {
                        await Db.PendingEmailVerifications
                            .Where(item => item.Id == existingPending.Id)
                            .ExecuteDeleteAsync(cancellationToken);
                        existingPending = null;
                    }
                    else if (now < existingPending.LastSentAt + ResendCooldown)
                    {
                        await transaction.CommitAsync(cancellationToken);
                        return Ok(ToVerificationResponse(existingPending));
                    }
                    else if (existingPending.SendCount >= MaxOtpSends)
                    {
                        return StatusCode(StatusCodes.Status429TooManyRequests, new
                        {
                            message = "Too many verification emails were requested. Wait 30 minutes, then start again."
                        });
                    }
                }

                if (existingPending is not null)
                {
                    pending = existingPending;
                    (otp, pending.ProtectedOtp) = _emailVerification.CreateCode();
                    pending.ExpiresAt = now + OtpLifetime;
                    pending.LastSentAt = now;
                    pending.SendCount++;
                    pending.FailedAttempts = 0;
                }
                else
                {
                    var generatedCode = _emailVerification.CreateCode();
                    otp = generatedCode.Code;
                    pending = new PendingEmailVerification
                    {
                        Id = Guid.NewGuid(),
                        UserId = null,
                        Email = email,
                        ProtectedOtp = generatedCode.ProtectedCode,
                        ExpiresAt = now + OtpLifetime,
                        CreatedAt = now,
                        LastSentAt = now,
                        SendCount = 1,
                        FailedAttempts = 0,
                        CreatedByUserId = caller.UserId,
                    };
                    Db.PendingEmailVerifications.Add(pending);
                    isNewChallenge = true;
                }

                try
                {
                    await Db.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    sendOtp = true;
                }
                catch (DbUpdateException exception) when
                    (exception.InnerException is SqlException { Number: 2601 or 2627 })
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Conflict(new { message = "An email verification is already in progress for this address." });
                }
            }

            if (sendOtp)
            {
                try
                {
                    await _emailVerification.SendCodeAsync(email, "there", otp!, cancellationToken);
                }
                catch (GoogleApiException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a registration email-verification code.");
                    throw;
                }
                catch (GoogleIntegrationConfigurationException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a registration email-verification code.");
                    throw;
                }
                catch (GoogleIntegrationNotConnectedException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a registration email-verification code.");
                    throw;
                }
                catch (InvalidOperationException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a registration email-verification code.");
                    throw;
                }
                catch (HttpRequestException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a registration email-verification code.");
                    throw;
                }
                catch (OperationCanceledException)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    throw;
                }
            }

            return StatusCode(StatusCodes.Status202Accepted, ToVerificationResponse(pending));
        }

        // ── POST /api/users/email-verifications ─────────────
        /// <summary>Starts email verification for an existing account, separately from account creation.</summary>
        [HttpPost("email-verifications")]
        public async Task<IActionResult> StartEmailVerification(
            [FromBody] StartEmailVerificationRequest request,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var emailInput = request.Email.Trim();
            if (!new EmailAddressAttribute().IsValid(emailInput))
                return Fail(400, "Enter a valid email address.");
            var email = emailInput.ToLowerInvariant();
            var now = DateTime.UtcNow;
            var sendOtp = false;
            var isNewChallenge = false;
            string? otp = null;
            PendingEmailVerification pending;
            Users account;

            await using (var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken))
            {
                await Db.PendingEmailVerifications
                    .Where(verification => verification.CreatedAt <= now - VerificationLifetime)
                    .ExecuteDeleteAsync(cancellationToken);

                var existingAccount = await Visible(caller)
                    .FirstOrDefaultAsync(user => user.Email.Trim().ToLower() == email, cancellationToken);
                if (existingAccount is null)
                    return NotFound(new { message = "Email verification can only be started for an existing account." });
                account = existingAccount;

                var clientIp = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
                if (!_startRateLimiter.TryAcquire(clientIp, out var retryAfterSeconds))
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = $"Too many verification requests. Retry in {retryAfterSeconds} seconds.",
                        retryAfterSeconds
                    });

                if (account.EmailVerifiedAt is not null)
                {
                    await Db.PendingEmailVerifications
                        .Where(verification => verification.UserId == account.UserId)
                        .ExecuteDeleteAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    return Conflict(new { message = "This email address is already verified." });
                }

                await Db.PendingEmailVerifications
                    .Where(verification => verification.UserId == account.UserId && verification.Email != email)
                    .ExecuteDeleteAsync(cancellationToken);

                var existingPending = await LockPendingVerifications()
                    .FirstOrDefaultAsync(verification => verification.Email == email, cancellationToken);
                if (existingPending is not null && existingPending.UserId != account.UserId)
                {
                    await Db.PendingEmailVerifications
                        .Where(verification => verification.Id == existingPending.Id)
                        .ExecuteDeleteAsync(cancellationToken);
                    existingPending = null;
                }
                else if (existingPending is not null &&
                         existingPending.CreatedAt <= now - VerificationLifetime)
                {
                    await Db.PendingEmailVerifications
                        .Where(verification => verification.Id == existingPending.Id)
                        .ExecuteDeleteAsync(cancellationToken);
                    existingPending = null;
                }

                if (existingPending is not null)
                {
                    pending = existingPending;
                    if (pending.CreatedByUserId != caller.UserId)
                        return Fail(409, "An email verification is already in progress for this account.");

                    if (now < pending.LastSentAt + ResendCooldown)
                    {
                        await transaction.CommitAsync(cancellationToken);
                        return Ok(ToVerificationResponse(pending));
                    }

                    if (pending.SendCount >= MaxOtpSends)
                        return StatusCode(StatusCodes.Status429TooManyRequests, new
                        {
                            message = "Too many verification emails were requested. Wait 30 minutes, then start again."
                        });

                    (otp, pending.ProtectedOtp) = _emailVerification.CreateCode();
                    pending.ExpiresAt = now + OtpLifetime;
                    pending.LastSentAt = now;
                    pending.SendCount++;
                    pending.FailedAttempts = 0;
                    sendOtp = true;
                }
                else
                {
                    var generatedCode = _emailVerification.CreateCode();
                    otp = generatedCode.Code;
                    pending = new PendingEmailVerification
                    {
                        Id = Guid.NewGuid(),
                        UserId = account.UserId,
                        Email = email,
                        ProtectedOtp = generatedCode.ProtectedCode,
                        ExpiresAt = now + OtpLifetime,
                        CreatedAt = now,
                        LastSentAt = now,
                        SendCount = 1,
                        FailedAttempts = 0,
                        CreatedByUserId = caller.UserId,
                    };
                    Db.PendingEmailVerifications.Add(pending);
                    sendOtp = true;
                    isNewChallenge = true;
                }

                try
                {
                    await Db.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                }
                catch (DbUpdateException exception) when
                    (exception.InnerException is SqlException { Number: 2601 or 2627 })
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Fail(409, "An email verification is already in progress for this account.");
                }
            }

            if (sendOtp)
            {
                try
                {
                    await _emailVerification.SendCodeAsync(email, account.FullName, otp!, cancellationToken);
                }
                catch (GoogleApiException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a user email-verification code.");
                    throw;
                }
                catch (GoogleIntegrationConfigurationException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a user email-verification code.");
                    throw;
                }
                catch (GoogleIntegrationNotConnectedException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a user email-verification code.");
                    throw;
                }
                catch (InvalidOperationException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a user email-verification code.");
                    throw;
                }
                catch (HttpRequestException exception)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    _logger.LogError(exception, "Could not deliver a user email-verification code.");
                    throw;
                }
                catch (OperationCanceledException)
                {
                    if (isNewChallenge) await RemoveUnsentChallengeAsync(pending.Id, pending.ProtectedOtp);
                    throw;
                }
            }

            return sendOtp
                ? StatusCode(StatusCodes.Status202Accepted, ToVerificationResponse(pending))
                : Ok(ToVerificationResponse(pending));
        }

        [HttpPost("{verificationId:guid}/verify")]
        [EnableRateLimiting("user-registration-verify")]
        public async Task<IActionResult> VerifyEmail(
            Guid verificationId,
            [FromBody] VerifyUserEmailRequest request,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            await using var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken);
            var pending = await LockPendingVerifications()
                .FirstOrDefaultAsync(verification =>
                    verification.Id == verificationId &&
                    verification.CreatedByUserId == caller.UserId,
                    cancellationToken);
            if (pending is null) return NotFound(new { message = "This email verification was not found. Start again." });

            var now = DateTime.UtcNow;
            if (pending.CreatedAt <= now - VerificationLifetime)
            {
                await Db.PendingEmailVerifications
                    .Where(verification => verification.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return StatusCode(StatusCodes.Status410Gone, new
                {
                    message = "This email verification has expired. Return to the form and start again."
                });
            }

            if (pending.UserId is null)
            {
                if (pending.VerifiedAt is not null)
                {
                    await transaction.CommitAsync(cancellationToken);
                    return Ok(new
                    {
                        message = "Email address verified.",
                        email = pending.Email,
                        emailVerifiedAt = pending.VerifiedAt
                    });
                }

                if (pending.ExpiresAt <= now)
                    return StatusCode(StatusCodes.Status410Gone, new
                    {
                        message = "This code has expired. Request a new code to continue."
                    });

                if (!_emailVerification.VerifyCode(pending.ProtectedOtp, request.Code))
                {
                    pending.FailedAttempts++;
                    if (pending.FailedAttempts >= MaxOtpAttempts)
                    {
                        await Db.PendingEmailVerifications
                            .Where(item => item.Id == verificationId)
                            .ExecuteDeleteAsync(cancellationToken);
                        await transaction.CommitAsync(cancellationToken);
                        return StatusCode(StatusCodes.Status429TooManyRequests, new
                        {
                            message = "Too many incorrect codes. This verification was invalidated; return to the form and start again."
                        });
                    }

                    await Db.SaveChangesAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    var remainingAttempts = MaxOtpAttempts - pending.FailedAttempts;
                    return Fail(400, $"That code is incorrect. You have {remainingAttempts} attempt{(remainingAttempts == 1 ? "" : "s")} remaining.");
                }

                pending.VerifiedAt = now;
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Ok(new { message = "Email address verified.", email = pending.Email, emailVerifiedAt = now });
            }

            var account = await Visible(caller)
                .FirstOrDefaultAsync(user =>
                    user.UserId == pending.UserId &&
                    user.Email.Trim().ToLower() == pending.Email,
                    cancellationToken);
            if (account is null)
            {
                await Db.PendingEmailVerifications
                    .Where(verification => verification.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return NotFound(new { message = "The account for this email verification could not be found." });
            }

            if (account.EmailVerifiedAt is not null)
            {
                await Db.PendingEmailVerifications
                    .Where(verification => verification.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Conflict(new { message = "This email address is already verified." });
            }

            if (pending.ExpiresAt <= now)
                return StatusCode(StatusCodes.Status410Gone, new
                {
                    message = "This code has expired. Request a new code to continue."
                });

            if (!_emailVerification.VerifyCode(pending.ProtectedOtp, request.Code))
            {
                pending.FailedAttempts++;
                if (pending.FailedAttempts >= MaxOtpAttempts)
                {
                    await Db.PendingEmailVerifications
                        .Where(verification => verification.Id == verificationId)
                        .ExecuteDeleteAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = "Too many incorrect codes. This verification was invalidated; return to the form and start again."
                    });
                }

                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                var remainingAttempts = MaxOtpAttempts - pending.FailedAttempts;
                return Fail(400, $"That code is incorrect. You have {remainingAttempts} attempt{(remainingAttempts == 1 ? "" : "s")} remaining.");
            }

            account.EmailVerifiedAt = now;
            LogActivity(caller.UserId, "Email Verified",
                $"The email address for {account.Username} ({account.FullName}) was verified.",
                departmentId: account.DepartmentId);

            await Db.PendingEmailVerifications
                .Where(verification => verification.Id == verificationId)
                .ExecuteDeleteAsync(cancellationToken);

            await Db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return Ok(new { message = "Email address verified.", email = account.Email, emailVerifiedAt = now });
        }

        [HttpPost("{verificationId:guid}/resend")]
        [EnableRateLimiting("user-registration-resend")]
        public async Task<IActionResult> ResendVerification(
            Guid verificationId,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            PendingEmailVerification pending;
            string recipientName;
            string otp;
            await using (var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken))
            {
                var matchingPending = await LockPendingVerifications()
                    .FirstOrDefaultAsync(verification =>
                        verification.Id == verificationId &&
                        verification.CreatedByUserId == caller.UserId,
                        cancellationToken);
                if (matchingPending is null) return NotFound(new { message = "This email verification was not found. Start again." });
                pending = matchingPending;

                var now = DateTime.UtcNow;
                if (pending.CreatedAt <= now - VerificationLifetime)
                {
                    await Db.PendingEmailVerifications
                        .Where(verification => verification.Id == verificationId)
                        .ExecuteDeleteAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    return StatusCode(StatusCodes.Status410Gone, new
                    {
                        message = "This email verification has expired. Return to the form and start again."
                    });
                }

                if (pending.UserId is null)
                {
                    if (pending.VerifiedAt is not null)
                        return Conflict(new { message = "This email address is already verified. Continue creating the account." });
                    recipientName = "there";
                }
                else
                {
                    var existingAccount = await Visible(caller)
                        .FirstOrDefaultAsync(user =>
                            user.UserId == pending.UserId &&
                            user.Email.Trim().ToLower() == pending.Email,
                            cancellationToken);
                    if (existingAccount is null)
                    {
                        await Db.PendingEmailVerifications
                            .Where(verification => verification.Id == verificationId)
                            .ExecuteDeleteAsync(cancellationToken);
                        await transaction.CommitAsync(cancellationToken);
                        return NotFound(new { message = "The account for this email verification could not be found." });
                    }

                    if (existingAccount.EmailVerifiedAt is not null)
                    {
                        await Db.PendingEmailVerifications
                            .Where(verification => verification.Id == verificationId)
                            .ExecuteDeleteAsync(cancellationToken);
                        await transaction.CommitAsync(cancellationToken);
                        return Conflict(new { message = "This email address is already verified." });
                    }

                    recipientName = existingAccount.FullName;
                }

                var resendAt = pending.LastSentAt + ResendCooldown;
                if (now < resendAt)
                {
                    var remainingSeconds = (int)Math.Ceiling((resendAt - now).TotalSeconds);
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = $"Please wait {remainingSeconds} seconds before requesting another code.",
                        retryAfterSeconds = remainingSeconds
                    });
                }

                if (pending.SendCount >= MaxOtpSends)
                    return StatusCode(StatusCodes.Status429TooManyRequests, new
                    {
                        message = "Too many verification emails were requested. Wait 30 minutes, then start again."
                    });

                var generatedCode = _emailVerification.CreateCode();
                otp = generatedCode.Code;
                pending.ProtectedOtp = generatedCode.ProtectedCode;
                pending.ExpiresAt = now + OtpLifetime;
                pending.LastSentAt = now;
                pending.SendCount++;
                pending.FailedAttempts = 0;
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }

            try
            {
                await _emailVerification.SendCodeAsync(pending.Email, recipientName, otp, cancellationToken);
            }
            catch (GoogleApiException exception)
            {
                _logger.LogError(exception, "Could not deliver a resent user email-verification code.");
                throw;
            }
            catch (GoogleIntegrationConfigurationException exception)
            {
                _logger.LogError(exception, "Could not deliver a resent user email-verification code.");
                throw;
            }
            catch (GoogleIntegrationNotConnectedException exception)
            {
                _logger.LogError(exception, "Could not deliver a resent user email-verification code.");
                throw;
            }
            catch (InvalidOperationException exception)
            {
                _logger.LogError(exception, "Could not deliver a resent user email-verification code.");
                throw;
            }
            catch (HttpRequestException exception)
            {
                _logger.LogError(exception, "Could not deliver a resent user email-verification code.");
                throw;
            }
            catch (OperationCanceledException)
            {
                throw;
            }

            return Ok(ToVerificationResponse(pending));
        }

        [HttpDelete("{verificationId:guid}")]
        public async Task<IActionResult> CancelVerification(Guid verificationId, CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var rowsDeleted = await Db.PendingEmailVerifications
                .Where(verification =>
                    verification.Id == verificationId &&
                    verification.CreatedByUserId == caller.UserId)
                .ExecuteDeleteAsync(cancellationToken);
            return rowsDeleted == 0 ? NotFound(new { message = "This email verification was not found." }) : NoContent();
        }

        // ── PUT /api/users/{id} ──────────────────────────────
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] UpdateUserRequest request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var user = await Visible(caller).Include(u => u.Role).FirstOrDefaultAsync(u => u.UserId == id);
            if (user is null) return NotFound(new { message = "User not found." });

            var (username, email) = Normalize(request.Username, request.Email);
            if (username.Length < 2) return Fail(400, "Enter a username.");
            var clash = await FindClashAsync(username, email, excludeId: id);
            if (clash is not null) return Fail(409, clash);

            user.FullName = request.FullName.Trim();
            user.Username = username;
            if (!string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase))
                user.EmailVerifiedAt = null;
            user.Email = email;

            // Only SuperAdmin changes role or department, and never for a SuperAdmin account.
            if (caller.IsSuperAdmin && user.Role!.RoleName != Roles.SuperAdmin)
            {
                if (request.Role is not null && request.Role != user.Role.RoleName)
                {
                    if (request.Role != Roles.Administrator && request.Role != Roles.Staff)
                        return Fail(400, "Role must be Administrator or Staff.");
                    user.RoleId = (await Db.Roles.FirstAsync(r => r.RoleName == request.Role)).RoleId;
                    user.TokenVersion++; // their old token still carries the old role
                }
                if (request.DepartmentId is not null && request.DepartmentId != user.DepartmentId)
                {
                    var department = await Db.Departments.AsNoTracking().FirstOrDefaultAsync(d => d.DepartmentId == request.DepartmentId);
                    if (department is null || !department.IsActive || department.IsArchived)
                        return Fail(400, "Select an active department.");
                    user.DepartmentId = department.DepartmentId;
                    user.TokenVersion++; // sign in again under the new department
                }
            }

            LogActivity(caller.UserId, "Account Updated", $"Account {user.Username} ({user.FullName}) was updated.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return Ok(await Db.Users.Where(u => u.UserId == id).Select(ToDto).FirstAsync());
        }

        // ── PATCH /api/users/{id}/deactivate | activate ──────
        [HttpPatch("{id:int}/deactivate")]
        public Task<IActionResult> Deactivate(int id) => SetStatus(id, "Deactivated");

        [HttpPatch("{id:int}/activate")]
        public Task<IActionResult> Activate(int id) => SetStatus(id, "Active");

        private async Task<IActionResult> SetStatus(int id, string status)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (id == caller.UserId) return Fail(400, "You cannot change the status of your own account.");

            var user = await Visible(caller).FirstOrDefaultAsync(u => u.UserId == id);
            if (user is null) return NotFound(new { message = "User not found." });

            if (status == "Deactivated")
            {
                // A deactivated technician cannot finish their repairs, so those must be reassigned first.
                var openWork = await Db.MaintenanceAssignments
                    .Where(a => a.StaffUserId == id && a.AssignmentStatus == "Active")
                    .Join(Db.MaintenanceRequests.Where(r => r.RequestStatus == "Assigned" || r.RequestStatus == "In Progress" || r.RequestStatus == "For Review"),
                        a => a.RequestId, r => r.RequestId, (a, r) => r.RequestCode)
                    .ToListAsync();
                if (openWork.Count > 0)
                    return Fail(409, $"{user.FullName} is still assigned to {string.Join(", ", openWork)}. Reassign or close them first.");
            }

            user.AccountStatus = status;
            if (status == "Deactivated") user.TokenVersion++; // signed out everywhere immediately
            LogActivity(caller.UserId, status == "Active" ? "Account Activated" : "Account Deactivated",
                $"Account {user.Username} ({user.FullName}) was {(status == "Active" ? "activated" : "deactivated")}.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── POST /api/users/{id}/reset-password ──────────────
        /// <summary>Sets a new temporary password; the user must change it after signing in.</summary>
        [HttpPost("{id:int}/reset-password")]
        public async Task<IActionResult> ResetPassword(int id, [FromBody] ResetPasswordRequest request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (id == caller.UserId) return Fail(400, "Use Change password on your profile for your own account.");
            if (!PasswordRules.IsStrongEnough(request.TemporaryPassword))
                return Fail(400, $"The temporary password must have {PasswordRules.Description}.");

            var user = await Visible(caller).FirstOrDefaultAsync(u => u.UserId == id);
            if (user is null) return NotFound(new { message = "User not found." });

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.TemporaryPassword);
            user.MustChangePassword = true;
            user.TemporaryPasswordExpiresAtUtc = DateTime.UtcNow.AddMinutes(30);
            user.TokenVersion++;          // anyone still signed in with the old password is signed out
            user.FailedLoginCount = 0;    // a reset also unlocks an account locked by wrong passwords
            user.LockoutEndUtc = null;
            LogActivity(caller.UserId, "Password Reset", $"A temporary password was set for {user.Username} ({user.FullName}).", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── Helpers ──────────────────────────────────────────

        /// <summary>SuperAdmin: every account. Administrator: the Staff (technician) accounts of their department.</summary>
        private IQueryable<Users> Visible(Caller caller) => caller.IsSuperAdmin
            ? Db.Users
            : Db.Users.Where(u => u.DepartmentId == caller.DepartmentId && u.Role!.RoleName == Roles.Staff);

        private static readonly Expression<Func<Users, UserDto>> ToDto = u => new UserDto
        {
            UserId = u.UserId,
            FullName = u.FullName,
            Username = u.Username,
            Email = u.Email,
            EmailVerifiedAt = u.EmailVerifiedAt,
            Role = u.Role!.RoleName,
            DepartmentId = u.DepartmentId,
            DepartmentCode = u.Department == null ? null : u.Department.Code,
            AccountStatus = u.AccountStatus,
            MustChangePassword = u.MustChangePassword,
            LastLogin = u.LastLogin,
            CreatedAt = u.CreatedAt,
            CreatedBy = u.CreatedByUserId == null ? null : u.CreatedBy!.FullName,
        };

        /// <summary>Usernames are stored lower-case with a leading "@"; emails lower-case.</summary>
        private static (string Username, string Email) Normalize(string username, string email) =>
            ("@" + username.Trim().TrimStart('@').ToLowerInvariant(), email.Trim().ToLowerInvariant());

        private static bool IsValidGmailAddress(string email)
        {
            var separator = email.LastIndexOf('@');
            if (separator <= 0 ||
                separator != email.IndexOf('@') ||
                !email[(separator + 1)..].Equals("gmail.com", StringComparison.OrdinalIgnoreCase))
                return false;

            var localPart = email[..separator];
            if (localPart.Length is < 6 or > 30 || !GmailLocalPartPattern.IsMatch(localPart))
                return false;

            return !PlaceholderGmailLocalPartPattern.IsMatch(localPart.Replace(".", string.Empty));
        }

        private IQueryable<PendingEmailVerification> LockPendingVerifications() =>
            Db.PendingEmailVerifications.FromSqlRaw(
                "SELECT * FROM [PendingEmailVerification] WITH (UPDLOCK, ROWLOCK)");

        private async Task<string?> FindClashAsync(string username, string email, int? excludeId)
        {
            var clash = await Db.Users.AsNoTracking()
                .Where(u => u.UserId != excludeId && (u.Username.ToLower() == username || u.Email.ToLower() == email))
                .Select(u => new { u.Username, u.Email })
                .FirstOrDefaultAsync();
            if (clash is null) return null;
            return clash.Username.ToLower() == username
                ? $"The username {username} is already taken."
                : $"The email {email} is already used by another account.";
        }

        private static EmailVerificationChallengeResponse ToVerificationResponse(PendingEmailVerification pending) =>
            new(pending.Id, pending.Email, pending.ExpiresAt, pending.LastSentAt + ResendCooldown);

        private Task<int> RemoveUnsentChallengeAsync(Guid verificationId, string protectedOtp) =>
            Db.PendingEmailVerifications
                .Where(verification =>
                    verification.Id == verificationId &&
                    verification.ProtectedOtp == protectedOtp)
                .ExecuteDeleteAsync(CancellationToken.None);
    }
}
