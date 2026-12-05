using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;

namespace cems_api.Controllers
{
    /// <summary>
    /// Activity log. SuperAdmin: the whole campus (or one department). Administrator: their department's
    /// equipment and account events. Entries are written by the actions themselves and never edited.
    /// </summary>
    [ApiController]
    [Route("api/activity")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class ActivityLogController : ApiControllerBase
    {
        private const int MaxRows = 1000;

        public ActivityLogController(CemsDbContext db) : base(db) { }

        // ── GET /api/activity?from=&to=&departmentId= ────────
        [HttpGet]
        public async Task<IActionResult> Get([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int? departmentId)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (!caller.IsSuperAdmin) departmentId = caller.DepartmentId;

            var end = to ?? DateOnly.FromDateTime(DateTime.Today);
            var start = from ?? end.AddDays(-30);
            if (start > end) return Fail(400, "The start date must be on or before the end date.");
            var startUtc = start.ToDateTime(TimeOnly.MinValue, DateTimeKind.Local).ToUniversalTime();
            var endUtc = end.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Local).ToUniversalTime();

            var rows = from a in Db.EquipmentActivityLogs.AsNoTracking()
                       join e in Db.Equipment on a.EquipmentId equals e.EquipmentId into equipment
                       from e in equipment.DefaultIfEmpty()
                       join u in Db.Users on a.PerformedByUserId equals u.UserId into users
                       from u in users.DefaultIfEmpty()
                       let rowDepartmentId = e != null ? (int?)e.DepartmentId : a.DepartmentId
                       where a.ActivityAt >= startUtc && a.ActivityAt < endUtc
                           && (departmentId == null || rowDepartmentId == departmentId)
                       orderby a.ActivityAt descending, a.ActivityId descending
                       select new
                       {
                           a.ActivityId,
                           a.ActivityType,
                           a.ActivityDescription,
                           a.ActivityAt,
                           PerformedBy = u != null ? u.FullName : null,
                           PerformedByRole = u != null ? u.Role!.RoleName : null,
                           a.EquipmentId,
                           AssetCode = e != null ? e.AssetCode : null,
                           DepartmentCode = Db.Departments.Where(d => d.DepartmentId == rowDepartmentId).Select(d => d.Code).FirstOrDefault(),
                       };

            var list = await rows.Take(MaxRows + 1).ToListAsync();
            return Ok(new { From = start, To = end, Truncated = list.Count > MaxRows, Items = list.Take(MaxRows) });
        }
    }
}
