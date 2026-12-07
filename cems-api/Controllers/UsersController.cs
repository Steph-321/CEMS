using System.Data;
using System.Linq.Expressions;
using System.Net.Http;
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
    /// - SuperAdmin sees and manages every account, and creates Administrators and Staff.
    /// - An Administrator sees and manages the Staff (technician) accounts of their own department,
    ///   whoever created them, and creates new ones only there.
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
        private static readonly TimeSpan RegistrationLifetime = TimeSpan.FromMinutes(30);
        private const int MaxOtpAttempts = 5;
        private const int MaxOtpSends = 5;

        private readonly UserEmailVerificationService _emailVerification;
        private readonly ILogger<UsersController> _logger;

        public UsersController(
            CemsDbContext db,
            UserEmailVerificationService emailVerification,
            ILogger<UsersController> logger) : base(db)
        {
            _emailVerification = emailVerification;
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

        // ── POST /api/users ──────────────────────────────────
        /// <summary>Starts email verification. No user account is created until the OTP is verified.</summary>
        [HttpPost]
        [EnableRateLimiting("user-registration-start")]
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

            // Administrators always create Staff in their own department.
            var departmentId = caller.IsSuperAdmin ? request.DepartmentId : caller.DepartmentId;
            var department = await Db.Departments.FirstOrDefaultAsync(d => d.DepartmentId == departmentId);
            if (department is null || !department.IsActive || department.IsArchived)
                return Fail(400, "Select an active department.");

            var (username, email) = Normalize(request.Username, request.Email);
            if (username.Length < 2) return Fail(400, "Enter a username.");
            var clash = await FindClashAsync(username, email, excludeId: null);
            if (clash is not null) return Fail(409, clash);

            var role = await Db.Roles.FirstOrDefaultAsync(r => r.RoleName == request.Role, cancellationToken);
            if (role is null) return Fail(400, "The selected role is unavailable.");

            var now = DateTime.UtcNow;
            var fullName = request.FullName.Trim();
            var passwordHash = BCrypt.Net.BCrypt.HashPassword(request.TemporaryPassword);
            var sendOtp = false;
            var isNewChallenge = false;
            string? otp = null;
            PendingUserRegistration pending;

            await using (var transaction = await Db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken))
            {
                await Db.PendingUserRegistrations
                    .Where(registration => registration.CreatedAt <= now - RegistrationLifetime)
                    .ExecuteDeleteAsync(cancellationToken);

                var existingPending = await LockPendingRegistrations()
                    .FirstOrDefaultAsync(registration =>
                        registration.Email == email || registration.Username == username,
                        cancellationToken);

                if (existingPending is not null)
                {
                    pending = existingPending;
                    if (pending.Email != email || pending.Username != username ||
                        pending.CreatedByUserId != caller.UserId)
                        return Fail(409, "A registration verification is already in progress for this email or username.");

                    pending.FullName = fullName;
                    pending.PasswordHash = passwordHash;
                    pending.RoleId = role.RoleId;
                    pending.DepartmentId = department.DepartmentId;

                    if (now < pending.LastSentAt + ResendCooldown)
                    {
                        await Db.SaveChangesAsync(cancellationToken);
                        await transaction.CommitAsync(cancellationToken);
                        return Ok(ToVerificationResponse(pending));
                    }

                    if (pending.SendCount >= MaxOtpSends)
                        return StatusCode(StatusCodes.Status429TooManyRequests, new
                        {
                            message = "Too many verification emails were requested. Wait 30 minutes, then restart the registration."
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
                    pending = new PendingUserRegistration
                    {
                        Id = Guid.NewGuid(),
                        FullName = fullName,
                        Username = username,
                        Email = email,
                        PasswordHash = passwordHash,
                        ProtectedOtp = generatedCode.ProtectedCode,
                        ExpiresAt = now + OtpLifetime,
                        CreatedAt = now,
                        LastSentAt = now,
                        SendCount = 1,
                        FailedAttempts = 0,
                        RoleId = role.RoleId,
                        DepartmentId = department.DepartmentId,
                        CreatedByUserId = caller.UserId,
                    };
                    Db.PendingUserRegistrations.Add(pending);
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
                    return Fail(409, "A registration verification is already in progress for this email or username.");
                }
            }

            if (sendOtp)
            {
                try
                {
                    await _emailVerification.SendCodeAsync(email, fullName, otp!, cancellationToken);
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
            var pending = await LockPendingRegistrations()
                .FirstOrDefaultAsync(registration =>
                    registration.Id == verificationId &&
                    registration.CreatedByUserId == caller.UserId,
                    cancellationToken);
            if (pending is null) return NotFound(new { message = "This registration verification was not found. Start again." });

            var now = DateTime.UtcNow;
            if (pending.CreatedAt <= now - RegistrationLifetime)
            {
                await Db.PendingUserRegistrations
                    .Where(registration => registration.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return StatusCode(StatusCodes.Status410Gone, new
                {
                    message = "This registration has expired. Return to the form and start again."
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
                    await Db.PendingUserRegistrations
                        .Where(registration => registration.Id == verificationId)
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

            var department = await Db.Departments
                .FirstOrDefaultAsync(item => item.DepartmentId == pending.DepartmentId, cancellationToken);
            var role = await Db.Roles
                .FirstOrDefaultAsync(item => item.RoleId == pending.RoleId, cancellationToken);
            if (department is null || !department.IsActive || department.IsArchived ||
                role is null ||
                (role.RoleName != Roles.Administrator && role.RoleName != Roles.Staff) ||
                (!caller.IsSuperAdmin && (role.RoleName != Roles.Staff || caller.DepartmentId != department.DepartmentId)))
            {
                await Db.PendingUserRegistrations
                    .Where(registration => registration.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(409, "The selected role or department is no longer available. Start the registration again.");
            }

            var clash = await FindClashAsync(pending.Username, pending.Email, excludeId: null);
            if (clash is not null)
            {
                await Db.PendingUserRegistrations
                    .Where(registration => registration.Id == verificationId)
                    .ExecuteDeleteAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return Fail(409, clash);
            }

            var user = new Users
            {
                FullName = pending.FullName,
                Username = pending.Username,
                Email = pending.Email,
                EmailVerifiedAt = now,
                PasswordHash = pending.PasswordHash,
                RoleId = pending.RoleId,
                DepartmentId = pending.DepartmentId,
                AccountStatus = "Active",
                MustChangePassword = true,
                CreatedAt = now,
                CreatedByUserId = caller.UserId,
            };
            Db.Users.Add(user);

            if (role.RoleName == Roles.Administrator && string.IsNullOrWhiteSpace(department.DepartmentHead))
                department.DepartmentHead = user.FullName;

            LogActivity(caller.UserId, "Account Created",
                $"{role.RoleName} account {user.Username} ({user.FullName}) was created in {department.Code}.",
                departmentId: department.DepartmentId);

            await Db.PendingUserRegistrations
                .Where(registration => registration.Id == verificationId)
                .ExecuteDeleteAsync(cancellationToken);

            try
            {
                await Db.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when
                (exception.InnerException is SqlException { Number: 2601 or 2627 })
            {
                await transaction.RollbackAsync(cancellationToken);
                return Fail(409, "That username or email is already in use.");
            }

            var created = await Db.Users
                .Where(item => item.UserId == user.UserId)
                .Select(ToDto)
                .FirstAsync(cancellationToken);
            return Ok(created);
        }

        [HttpPost("{verificationId:guid}/resend")]
        [EnableRateLimiting("user-registration-resend")]
        public async Task<IActionResult> ResendVerification(
            Guid verificationId,
            CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            PendingUserRegistration pending;
            string otp;
            await using (var transaction = await Db.Database.BeginTransactionAsync(
                IsolationLevel.Serializable, cancellationToken))
            {
                var matchingPending = await LockPendingRegistrations()
                    .FirstOrDefaultAsync(registration =>
                        registration.Id == verificationId &&
                        registration.CreatedByUserId == caller.UserId,
                        cancellationToken);
                if (matchingPending is null) return NotFound(new { message = "This registration verification was not found. Start again." });
                pending = matchingPending;

                var now = DateTime.UtcNow;
                if (pending.CreatedAt <= now - RegistrationLifetime)
                {
                    await Db.PendingUserRegistrations
                        .Where(registration => registration.Id == verificationId)
                        .ExecuteDeleteAsync(cancellationToken);
                    await transaction.CommitAsync(cancellationToken);
                    return StatusCode(StatusCodes.Status410Gone, new
                    {
                        message = "This registration has expired. Return to the form and start again."
                    });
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
                        message = "Too many verification emails were requested. Wait 30 minutes, then restart the registration."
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
                await _emailVerification.SendCodeAsync(pending.Email, pending.FullName, otp, cancellationToken);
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

            return Ok(ToVerificationResponse(pending));
        }

        [HttpDelete("{verificationId:guid}")]
        public async Task<IActionResult> CancelVerification(Guid verificationId, CancellationToken cancellationToken)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var rowsDeleted = await Db.PendingUserRegistrations
                .Where(registration =>
                    registration.Id == verificationId &&
                    registration.CreatedByUserId == caller.UserId)
                .ExecuteDeleteAsync(cancellationToken);
            return rowsDeleted == 0 ? NotFound(new { message = "This registration verification was not found." }) : NoContent();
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
                }
                if (request.DepartmentId is not null && request.DepartmentId != user.DepartmentId)
                {
                    var department = await Db.Departments.AsNoTracking().FirstOrDefaultAsync(d => d.DepartmentId == request.DepartmentId);
                    if (department is null || !department.IsActive || department.IsArchived)
                        return Fail(400, "Select an active department.");
                    user.DepartmentId = department.DepartmentId;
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

        private IQueryable<PendingUserRegistration> LockPendingRegistrations() =>
            Db.PendingUserRegistrations.FromSqlRaw(
                "SELECT * FROM [PendingUserRegistration] WITH (UPDLOCK, ROWLOCK)");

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

        private static UserRegistrationVerificationResponse ToVerificationResponse(PendingUserRegistration pending) =>
            new(pending.Id, pending.Email, pending.ExpiresAt, pending.LastSentAt + ResendCooldown);

        private Task<int> RemoveUnsentChallengeAsync(Guid verificationId, string protectedOtp) =>
            Db.PendingUserRegistrations
                .Where(registration =>
                    registration.Id == verificationId &&
                    registration.ProtectedOtp == protectedOtp)
                .ExecuteDeleteAsync(CancellationToken.None);
    }
}
