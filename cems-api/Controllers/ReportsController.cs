using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;

namespace cems_api.Controllers
{
    /// <summary>
    /// Read-only report data. Administrators always get their own department;
    /// the SuperAdmin gets every department, or one when departmentId is given.
    /// The page derives the four reports (inventory, maintenance, financial, depreciation) from these rows.
    /// </summary>
    [ApiController]
    [Route("api/reports")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class ReportsController : ApiControllerBase
    {
        // Only repair costs on approved closures count; a report the admin returned is not a final cost.
        private static readonly string[] ClosedWithRepair = { "Completed", "Unserviceable" };

        public ReportsController(CemsDbContext db) : base(db) { }

        // ── GET /api/reports?departmentId=&from=&to= ─────────
        [HttpGet]
        public async Task<IActionResult> Get([FromQuery] int? departmentId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (!caller.IsSuperAdmin) departmentId = caller.DepartmentId;

            var end = to ?? DateOnly.FromDateTime(DateTime.Today);
            var start = from ?? new DateOnly(end.Year, 1, 1);
            if (start > end) return Fail(400, "The start date must be on or before the end date.");
            var startUtc = start.ToDateTime(TimeOnly.MinValue, DateTimeKind.Local).ToUniversalTime();
            var endUtc = end.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Local).ToUniversalTime();

            var equipment = Db.Equipment.AsNoTracking().Where(e => !e.IsArchived);
            if (departmentId is not null) equipment = equipment.Where(e => e.DepartmentId == departmentId);

            var approvedLogs = Db.MaintenanceLogs.Where(l => l.RepairCost != null
                && (l.RequestId == null || Db.MaintenanceRequests.Any(r => r.RequestId == l.RequestId && ClosedWithRepair.Contains(r.RequestStatus))));

            var assets = await equipment
                .OrderBy(e => e.AssetCode)
                .Select(e => new
                {
                    e.EquipmentId,
                    e.AssetCode,
                    e.EquipmentName,
                    DepartmentCode = e.Department!.Code,
                    Category = e.Category!.CategoryName,
                    e.AssetDate,
                    e.AcquisitionCost,
                    e.UsefulLifeYears,
                    e.ResidualValue,
                    e.Condition,
                    e.AvailabilityStatus,
                    e.WarrantyExpiry,
                    RepairCost = approvedLogs.Where(l => l.EquipmentId == e.EquipmentId).Sum(l => (decimal?)l.RepairCost) ?? 0,
                    RepairCount = Db.MaintenanceRequests.Count(r => r.EquipmentId == e.EquipmentId && ClosedWithRepair.Contains(r.RequestStatus)),
                })
                .ToListAsync();

            var requests = Db.MaintenanceRequests.AsNoTracking().Where(r => r.SubmittedAt >= startUtc && r.SubmittedAt < endUtc);
            if (departmentId is not null) requests = requests.Where(r => r.Equipment!.DepartmentId == departmentId);
            var requestRows = await requests
                .OrderByDescending(r => r.SubmittedAt)
                .Select(r => new
                {
                    r.RequestCode,
                    r.Equipment!.AssetCode,
                    r.Equipment.EquipmentName,
                    DepartmentCode = r.Equipment.Department!.Code,
                    r.IssueCategory,
                    r.Severity,
                    r.RequestStatus,
                    r.SubmittedAt,
                    r.ClosedAt,
                    RepairCost = ClosedWithRepair.Contains(r.RequestStatus)
                        ? Db.MaintenanceLogs.Where(l => l.RequestId == r.RequestId).Sum(l => (decimal?)l.RepairCost) ?? 0
                        : 0,
                    Technician = Db.MaintenanceAssignments
                        .Where(a => a.RequestId == r.RequestId && a.AssignmentStatus == "Active")
                        .Select(a => Db.Users.Where(u => u.UserId == a.StaffUserId).Select(u => u.FullName).FirstOrDefault())
                        .FirstOrDefault(),
                })
                .ToListAsync();

            var departments = await Db.Departments.AsNoTracking()
                .Where(d => !d.IsArchived && (caller.IsSuperAdmin || d.DepartmentId == caller.DepartmentId))
                .OrderBy(d => d.Code)
                .Select(d => new { d.DepartmentId, d.Code, d.Name })
                .ToListAsync();

            return Ok(new { From = start, To = end, Departments = departments, Assets = assets, Requests = requestRows });
        }
    }
}
