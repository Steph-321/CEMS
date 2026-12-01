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

            var user = await _db.Users
                .Include(u => u.Role)
                .FirstOrDefaultAsync(u =>
                    u.Username.ToLower() == identifier ||
                    u.Email.ToLower()    == identifier);

            if (user is null)
                return Unauthorized(new { message = "No account matches that username or email." });

            if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
                return Unauthorized(new { message = "Incorrect password." });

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
            });
        }

        // ── POST /api/auth/register ──────────────────────────
        /// <summary>
        /// Creates a new Administrator or Staff account.
        /// - SuperAdmin accounts cannot be created through this endpoint.
        /// - Only SuperAdmin may create Administrator accounts (enforced via [Authorize]).
        /// - Administrators may create Staff accounts (enforced via [Authorize]).
        /// - DepartmentId and RoleId supplied by the client are validated server-side.
        ///   They are NEVER trusted without verification.
        /// </summary>
        [HttpPost("register")]
        [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.FullName)  ||
                string.IsNullOrWhiteSpace(req.Username)  ||
                string.IsNullOrWhiteSpace(req.Email)     ||
                string.IsNullOrWhiteSpace(req.Password))
                return BadRequest(new { message = "All fields are required." });

            // ── Resolve the calling user's role ──────────────────
            var callerUsername = User.Identity?.Name
                ?? User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value;
            var callerRoleName = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value
                ?? User.FindFirst("http://schemas.microsoft.com/ws/2008/06/identity/claims/role")?.Value;

            // ── Reject SuperAdmin creation via API ───────────────
            var requestedRole = await _db.Roles.FindAsync(req.RoleId);
            if (requestedRole is null)
                return BadRequest(new { message = "Invalid role." });

            if (requestedRole.RoleName == Roles.SuperAdmin)
                return Forbid(); // SuperAdmin can only be created via CLI init-admin

            // ── Administrators can only create Staff ──────────────
            if (callerRoleName == Roles.Administrator &&
                requestedRole.RoleName != Roles.Staff)
                return Forbid();

            // ── Administrators can only create Staff in their own department ──
            if (callerRoleName == Roles.Administrator)
            {
                // Resolve caller's DepartmentId from the database — not from the JWT claim
                var callerEmail = User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value
                    ?? User.FindFirst("email")?.Value;

                var callerDeptId = await _db.Users
                    .Where(u => u.Email.ToLower() == (callerEmail ?? "").ToLower())
                    .Select(u => u.DepartmentId)
                    .FirstOrDefaultAsync();

                if (callerDeptId == null)
                    return Forbid();

                if (req.DepartmentId != callerDeptId)
                    return Forbid();
            }

            // ── DepartmentId requirement ─────────────────────────
            if (requestedRole.RoleName != Roles.SuperAdmin && req.DepartmentId is null)
                return BadRequest(new { message = "DepartmentId is required for Administrator and Staff accounts." });

            if (req.DepartmentId.HasValue)
            {
                var deptExists = await _db.Departments
                    .AnyAsync(d => d.DepartmentId == req.DepartmentId && d.IsActive && !d.IsArchived);
                if (!deptExists)
                    return BadRequest(new { message = "Department not found or is inactive." });
            }

            // ── Uniqueness check ─────────────────────────────────
            var username = req.Username.Trim().TrimStart('@');
            var email    = req.Email.Trim().ToLowerInvariant();

            var exists = await _db.Users.AnyAsync(u =>
                u.Username.ToLower() == ("@" + username.ToLower()) ||
                u.Email.ToLower()    == email);

            if (exists)
                return Conflict(new { message = "Username or email is already in use." });

            // ── Resolve caller's UserId for CreatedByUserId ───────
            int? createdByUserId = null;
            {
                var callerEmail2 = User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value
                    ?? User.FindFirst("email")?.Value;
                if (!string.IsNullOrEmpty(callerEmail2))
                {
                    createdByUserId = await _db.Users
                        .Where(u => u.Email.ToLower() == callerEmail2.ToLower())
                        .Select(u => (int?)u.UserId)
                        .FirstOrDefaultAsync();
                }
            }

            var user = new Users
            {
                FullName        = req.FullName.Trim(),
                Username        = "@" + username,
                Email           = email,
                PasswordHash    = BCrypt.Net.BCrypt.HashPassword(req.Password),
                RoleId          = req.RoleId,
                DepartmentId    = req.DepartmentId,
                AccountStatus   = "Active",
                CreatedAt       = DateTime.UtcNow,
                CreatedByUserId = createdByUserId,
                MustChangePassword = createdByUserId != null,
            };

            _db.Users.Add(user);
            await _db.SaveChangesAsync();

            return CreatedAtAction(nameof(Login), new { message = "Account created.", userId = user.UserId });
        }
    }
}
