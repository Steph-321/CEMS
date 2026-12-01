using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>Colleges/departments. Anyone signed in can read; only SuperAdmin can change. Archived instead of deleted.</summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class DepartmentController : ApiControllerBase
    {
        public DepartmentController(CemsDbContext db) : base(db) { }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var list = await Db.Departments.AsNoTracking()
                .OrderBy(d => d.Code)
                .Select(d => new DepartmentDto
                {
                    DepartmentId = d.DepartmentId,
                    Code = d.Code,
                    Name = d.Name,
                    DepartmentHead = d.DepartmentHead,
                    ContactEmail = d.ContactEmail,
                    IsActive = d.IsActive,
                    IsArchived = d.IsArchived,
                })
                .ToListAsync();
            return Ok(list);
        }

        [HttpPost]
        [Authorize(Roles = Roles.SuperAdmin)]
        public async Task<IActionResult> Create([FromBody] DepartmentInput input)
        {
            var code = input.Code.Trim().ToUpperInvariant();
            if (await Db.Departments.AnyAsync(d => d.Code == code))
                return Fail(409, $"Department code \"{code}\" is already in use.");

            var department = new Department();
            Apply(department, input, code);
            Db.Departments.Add(department);
            await Db.SaveChangesAsync();
            return Ok(new { department.DepartmentId });
        }

        [HttpPut("{id:int}")]
        [Authorize(Roles = Roles.SuperAdmin)]
        public async Task<IActionResult> Update(int id, [FromBody] DepartmentInput input)
        {
            var department = await Db.Departments.FindAsync(id);
            if (department is null) return NotFound(new { message = "Department not found." });
            if (department.IsArchived) return Fail(409, "Restore this department before editing it.");

            var code = input.Code.Trim().ToUpperInvariant();
            if (await Db.Departments.AnyAsync(d => d.Code == code && d.DepartmentId != id))
                return Fail(409, $"Department code \"{code}\" is already in use.");

            Apply(department, input, code);
            department.UpdatedAt = DateTime.UtcNow;
            await Db.SaveChangesAsync();
            return NoContent();
        }

        [HttpPatch("{id:int}/archive")]
        [Authorize(Roles = Roles.SuperAdmin)]
        public Task<IActionResult> Archive(int id) => SetArchived(id, true);

        [HttpPatch("{id:int}/restore")]
        [Authorize(Roles = Roles.SuperAdmin)]
        public Task<IActionResult> Restore(int id) => SetArchived(id, false);

        private async Task<IActionResult> SetArchived(int id, bool archived)
        {
            var department = await Db.Departments.FindAsync(id);
            if (department is null) return NotFound(new { message = "Department not found." });

            department.IsArchived = archived;
            department.ArchivedAt = archived ? DateTime.UtcNow : null;
            department.UpdatedAt = DateTime.UtcNow;
            await Db.SaveChangesAsync();
            return NoContent();
        }

        private static void Apply(Department department, DepartmentInput input, string code)
        {
            department.Code = code;
            department.Name = input.Name.Trim();
            department.DepartmentHead = string.IsNullOrWhiteSpace(input.DepartmentHead) ? null : input.DepartmentHead.Trim();
            department.ContactEmail = string.IsNullOrWhiteSpace(input.ContactEmail) ? null : input.ContactEmail.Trim();
            department.IsActive = input.IsActive;
        }
    }
}
