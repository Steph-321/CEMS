using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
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

        // ── POST /api/auth/login ─────────────────────────────
        [HttpPost("login")]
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
                return Unauthorized(new { message = "Incorrect username or password." });

            if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
                return Unauthorized(new { message = "Incorrect username or password." });

            if (user.AccountStatus != "Active")
                return Unauthorized(new { message = "This account is deactivated. Contact an administrator." });

            if (user.Department is { } department && (!department.IsActive || department.IsArchived))
                return Unauthorized(new { message = $"The {department.Code} department is no longer active. Contact the SuperAdmin." });

            user.LastLogin = DateTime.UtcNow;
            var roleName = user.Role?.RoleName ?? Roles.Staff;
            LogActivity(user.UserId, "Signed In", $"{user.Username} ({roleName}) signed in.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();

            return Ok(new LoginResponse
            {
                Token        = _tokens.CreateToken(user, roleName),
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

            var email = req.Email.Trim().ToLowerInvariant();
            if (await Db.Users.AnyAsync(u => u.UserId != user.UserId && u.Email.ToLower() == email))
                return Conflict(new { message = "That email is already used by another account." });

            user.FullName = req.FullName.Trim();
            if (!string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase))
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
            LogActivity(user.UserId, "Password Changed", $"{user.Username} changed their password.", departmentId: user.DepartmentId);
            await Db.SaveChangesAsync();
            return Ok(new { token = _tokens.CreateToken(user, caller.Role) });
        }
    }
}
