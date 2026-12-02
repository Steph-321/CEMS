using System.Linq.Expressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>
    /// User accounts.
    /// - SuperAdmin sees and manages every account, and creates Administrators and Staff.
    /// - An Administrator sees and manages only the Staff accounts they created, always in their own department.
    /// - Accounts are never deleted; they are deactivated (AccountStatus = Deactivated) and can be reactivated.
    /// - SuperAdmin accounts are only created with "dotnet run -- init-admin".
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class UsersController : ApiControllerBase
    {
        public UsersController(CemsDbContext db) : base(db) { }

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
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] CreateUserRequest request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            if (request.Role != Roles.Administrator && request.Role != Roles.Staff)
                return Fail(400, "Role must be Administrator or Staff.");
            if (!caller.IsSuperAdmin && request.Role != Roles.Staff)
                return Fail(403, "Administrators can only create Staff accounts.");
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

            var role = await Db.Roles.FirstAsync(r => r.RoleName == request.Role);
            var user = new Users
            {
                FullName = request.FullName.Trim(),
                Username = username,
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.TemporaryPassword),
                RoleId = role.RoleId,
                DepartmentId = department.DepartmentId,
                AccountStatus = "Active",
                MustChangePassword = true,
                CreatedAt = DateTime.UtcNow,
                CreatedByUserId = caller.UserId,
            };
            Db.Users.Add(user);

            // The first Administrator of a department becomes its head, unless one is already recorded.
            if (request.Role == Roles.Administrator && string.IsNullOrWhiteSpace(department.DepartmentHead))
                department.DepartmentHead = user.FullName;

            await Db.SaveChangesAsync();
            return Ok(await Db.Users.Where(u => u.UserId == user.UserId).Select(ToDto).FirstAsync());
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

            user.AccountStatus = status;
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
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── Helpers ──────────────────────────────────────────

        /// <summary>SuperAdmin: every account. Administrator: only the Staff accounts they created.</summary>
        private IQueryable<Users> Visible(Caller caller) => caller.IsSuperAdmin
            ? Db.Users
            : Db.Users.Where(u => u.CreatedByUserId == caller.UserId && u.Role!.RoleName == Roles.Staff);

        private static readonly Expression<Func<Users, UserDto>> ToDto = u => new UserDto
        {
            UserId = u.UserId,
            FullName = u.FullName,
            Username = u.Username,
            Email = u.Email,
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
    }
}
