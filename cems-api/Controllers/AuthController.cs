using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ApiControllerBase
    {
        private readonly TokenService _tokens;

        public AuthController(CemsDbContext db, TokenService tokens) : base(db) => _tokens = tokens;

        private const int MaxFailedLogins = 5;
        private static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(15);

        /// <summary>A real BCrypt hash to check against when the account does not exist (same cost as stored hashes).</summary>
        private static readonly Lazy<string> TimingDummyHash = new(() => BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString()));

        private static string LockedMessage(DateTime lockoutEndUtc) =>
            $"Too many wrong passwords. This account is locked for {Math.Max(1, (int)Math.Ceiling((lockoutEndUtc - DateTime.UtcNow).TotalMinutes))} more minute(s).";

        // ── POST /api/auth/logout ────────────────────────────
        /// <summary>
        /// Ends the session on the server, not just in the browser: raising TokenVersion invalidates this token
        /// (and any copy of it) on every device, then the cookie is removed.
        /// </summary>
        [HttpPost("logout")]
        [AllowAnonymous]
        public async Task<IActionResult> Logout()
        {
            var caller = await GetCallerAsync();
            if (caller is not null)
            {
                var user = await Db.Users.FirstAsync(u => u.UserId == caller.UserId);
                user.TokenVersion++;
                LogActivity(user.UserId, "Signed Out", $"{user.Username} signed out.", departmentId: user.DepartmentId);
                await Db.SaveChangesAsync();
            }
            SessionCookie.Delete(HttpContext);
            return NoContent();
        }

        // ── POST /api/auth/login ─────────────────────────────
        [HttpPost("login")]
        [EnableRateLimiting("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.UsernameOrEmail) ||
                string.IsNullOrWhiteSpace(req.Password))
                return BadRequest(new { message = "Username/email and password are required." });

            var identifier = req.UsernameOrEmail.Trim().ToLowerInvariant();
            // Usernames are stored with a leading "@"; accept "stephanie" and "@stephanie" alike.
            var asUsername = "@" + identifier.TrimStart('@');

            var user = await Db.Users
                .Include(u => u.Role)
                .Include(u => u.Department)
                .FirstOrDefaultAsync(u =>
                    u.Username.ToLower() == asUsername ||
                    u.Email.ToLower()    == identifier);

            if (user is null)
            {
                // Spend the same time as a real password check, so response time does not reveal which usernames exist.
                BCrypt.Net.BCrypt.Verify(req.Password, TimingDummyHash.Value);
                // The typed text is not logged: people sometimes type their password into the username box.
                LogActivity(null, "Sign-in Failed", "Failed sign-in for an unknown account.");
                await Db.SaveChangesAsync();
                return Unauthorized(new { message = "Incorrect username or password." });
            }

            // Locked accounts are refused before the password is even checked, so guessing cannot continue.
            if (user.LockoutEndUtc > DateTime.UtcNow)
                return StatusCode(StatusCodes.Status429TooManyRequests, new { message = LockedMessage(user.LockoutEndUtc.Value) });

            if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
            {
                user.FailedLoginCount++;
                var locked = user.FailedLoginCount >= MaxFailedLogins;
                if (locked)
                {
                    user.LockoutEndUtc = DateTime.UtcNow.Add(LockoutDuration);
                    user.FailedLoginCount = 0;
                }
                LogActivity(user.UserId, locked ? "Account Locked" : "Sign-in Failed",
                    locked
                        ? $"{user.Username} was locked for {LockoutDuration.TotalMinutes:0} minutes after {MaxFailedLogins} wrong passwords."
                        : $"Wrong password for {user.Username} (attempt {user.FailedLoginCount} of {MaxFailedLogins}).",
                    departmentId: user.DepartmentId);
                await Db.SaveChangesAsync();
                return locked
                    ? StatusCode(StatusCodes.Status429TooManyRequests, new { message = LockedMessage(user.LockoutEndUtc!.Value) })
                    : Unauthorized(new { message = "Incorrect username or password." });
            }
            user.FailedLoginCount = 0;
            user.LockoutEndUtc = null;

            if (user.AccountStatus != "Active")
                return Unauthorized(new { message = "This account is deactivated. Contact an administrator." });

            if (user.Department is { } department && (!department.IsActive || department.IsArchived))
                return Unauthorized(new { message = $"The {department.Code} department is no longer active. Contact the SuperAdmin." });

            if (user.MustChangePassword &&
                (!user.TemporaryPasswordExpiresAtUtc.HasValue ||
                 user.TemporaryPasswordExpiresAtUtc.Value <= DateTime.UtcNow))
            {
                return Unauthorized(new
                {
                    message = "Your temporary password has expired. Use Forgot Password to request a new one."
                });
            }

            user.LastLogin = DateTime.UtcNow;
            var roleName = user.Role?.RoleName ?? Roles.Staff;
            LogActivity(user.UserId, "Signed In", $"{user.Username} ({roleName}) signed in.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();

            // The token goes into the HttpOnly cookie only; the response body carries no token.
            SessionCookie.Append(HttpContext, _tokens.CreateToken(user, roleName));
            return Ok(new LoginResponse
            {
                UserId       = user.UserId,
                FullName     = user.FullName,
                Username     = user.Username,
                Email        = user.Email,
                Role         = roleName,
                DepartmentId = user.DepartmentId,
                DepartmentCode = user.Department?.Code,
                MustChangePassword = user.MustChangePassword,
                ProfilePhoto = user.ProfilePhoto,
            });
        }

        // ── GET /api/auth/me ─────────────────────────────────
        /// <summary>The signed-in user's current details, so the browser never relies on a stale copy.</summary>
        [HttpGet("me")]
        [Authorize]
        public async Task<IActionResult> Me()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var me = await Db.Users.AsNoTracking()
                .Where(u => u.UserId == caller.UserId)
                .Select(u => new
                {
                    u.UserId,
                    u.FullName,
                    u.Username,
                    u.Email,
                    Role = u.Role!.RoleName,
                    u.DepartmentId,
                    DepartmentCode = u.Department == null ? null : u.Department.Code,
                    u.MustChangePassword,
                    u.ProfilePhoto,
                })
                .FirstAsync();
            return Ok(me);
        }

        // ── PUT /api/auth/profile ────────────────────────────
        /// <summary>Lets any signed-in user correct their own name and email.</summary>
        [HttpPut("profile")]
        [Authorize]
        public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var user = await Db.Users.FirstAsync(u => u.UserId == caller.UserId);

            if (user.MustChangePassword &&
                (!user.TemporaryPasswordExpiresAtUtc.HasValue ||
                 user.TemporaryPasswordExpiresAtUtc.Value <= DateTime.UtcNow))
            {
                return Unauthorized(new
                {
                    message = "Your temporary password has expired. Sign in again and use Forgot Password to request a new one."
                });
            }

            var email = req.Email.Trim().ToLowerInvariant();
            var emailChanged = !string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase);
            if (emailChanged && (string.IsNullOrEmpty(req.CurrentPassword) || !BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash)))
                return BadRequest(new { message = "Enter your current password to change your email address." });
            if (await Db.Users.AnyAsync(u => u.UserId != user.UserId && u.Email.ToLower() == email))
                return Conflict(new { message = "That email is already used by another account." });

            user.FullName = req.FullName.Trim();
            if (emailChanged)
                user.EmailVerifiedAt = null;
            user.Email = email;
            LogActivity(user.UserId, "Profile Updated", $"{user.Username} updated their name or email.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return Ok(new { user.FullName, user.Email });
        }

        // ── PUT /api/auth/profile-photo ──────────────────────
        /// <summary>Sets (or removes, with null) the signed-in user's own profile picture. Upload it first with POST /api/files.</summary>
        [HttpPut("profile-photo")]
        [Authorize]
        public async Task<IActionResult> UpdateProfilePhoto([FromBody] UpdateProfilePhotoRequest req)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var (photo, error) = CheckUpload(req.Photo);
            if (error is not null) return BadRequest(new { message = error });

            var user = await Db.Users.FirstAsync(u => u.UserId == caller.UserId);
            user.ProfilePhoto = photo;
            LogActivity(user.UserId, "Profile Updated", $"{user.Username} {(photo is null ? "removed" : "changed")} their profile picture.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return Ok(new { profilePhoto = user.ProfilePhoto });
        }

        // ── POST /api/auth/change-password ───────────────────
        /// <summary>
        /// Changes the signed-in user's own password and clears the temporary-password flag.
        /// Returns a fresh token without the "must change password" restriction.
        /// </summary>
        [HttpPost("change-password")]
        [Authorize]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var user = await Db.Users.FirstAsync(u => u.UserId == caller.UserId);

            if (!BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
                return BadRequest(new { message = "The current password is incorrect." });
            if (req.NewPassword == req.CurrentPassword)
                return BadRequest(new { message = "Choose a new password that is different from your current password." });
            if (!PasswordRules.IsStrongEnough(req.NewPassword))
                return BadRequest(new { message = $"The new password must have {PasswordRules.Description}." });

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            user.MustChangePassword = false;
            user.TemporaryPasswordExpiresAtUtc = null;
            user.TokenVersion++; // signs out every other device that used the old password
            LogActivity(user.UserId, "Password Changed", $"{user.Username} changed their password.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            SessionCookie.Append(HttpContext, _tokens.CreateToken(user, caller.Role)); // this device stays signed in
            return NoContent();
        }
    }
}
