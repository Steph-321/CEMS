using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly CemsDbContext _db;
        private readonly TokenService  _tokens;

        public AuthController(CemsDbContext db, TokenService tokens)
        {
            _db     = db;
            _tokens = tokens;
        }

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

            var user = await _db.Users
                .Include(u => u.Role)
                .FirstOrDefaultAsync(u =>
                    u.Username.ToLower() == asUsername ||
                    u.Email.ToLower()    == identifier);

            if (user is null)
                return Unauthorized(new { message = "Incorrect username or password." });

            if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
                return Unauthorized(new { message = "Incorrect username or password." });

            if (user.AccountStatus != "Active")
                return Unauthorized(new { message = "This account is deactivated. Contact an administrator." });

            user.LastLogin = DateTime.UtcNow;
            await _db.SaveChangesAsync();

            var roleName = user.Role?.RoleName ?? Roles.Staff;
            var token    = _tokens.CreateToken(user, roleName);

            return Ok(new LoginResponse
            {
                Token        = token,
                UserId       = user.UserId,
                FullName     = user.FullName,
                Username     = user.Username,
                Email        = user.Email,
                Role         = roleName,
                DepartmentId = user.DepartmentId,
                MustChangePassword = user.MustChangePassword,
            });
        }

        // ── PUT /api/auth/profile ────────────────────────────
        /// <summary>Lets any signed-in user correct their own name and email.</summary>
        [HttpPut("profile")]
        [Authorize]
        public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
        {
            var id = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var user = int.TryParse(id, out var userId)
                ? await _db.Users.FirstOrDefaultAsync(u => u.UserId == userId && u.AccountStatus == "Active")
                : null;
            if (user is null) return Unauthorized();

            var email = req.Email.Trim().ToLowerInvariant();
            if (await _db.Users.AnyAsync(u => u.UserId != user.UserId && u.Email.ToLower() == email))
                return Conflict(new { message = "That email is already used by another account." });

            user.FullName = req.FullName.Trim();
            user.Email = email;
            await _db.SaveChangesAsync();
            return Ok(new { user.FullName, user.Email });
        }

        // ── POST /api/auth/change-password ───────────────────
        /// <summary>Changes the signed-in user's own password and clears the temporary-password flag.</summary>
        [HttpPost("change-password")]
        [Authorize]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
        {
            var id = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
            var user = int.TryParse(id, out var userId)
                ? await _db.Users.FirstOrDefaultAsync(u => u.UserId == userId && u.AccountStatus == "Active")
                : null;
            if (user is null) return Unauthorized();

            if (!BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
                return BadRequest(new { message = "The current password is incorrect." });
            if (req.NewPassword == req.CurrentPassword)
                return BadRequest(new { message = "Choose a new password that is different from your current password." });
            if (!PasswordRules.IsStrongEnough(req.NewPassword))
                return BadRequest(new { message = $"The new password must have {PasswordRules.Description}." });

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            user.MustChangePassword = false;
            await _db.SaveChangesAsync();
            return NoContent();
        }
    }
}
