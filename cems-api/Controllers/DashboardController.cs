using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;

namespace cems_api.Controllers
{
    /// <summary>
    /// Dashboard figures, all calculated from the database at request time.
    /// SuperAdmin: whole campus plus a per-department breakdown. Administrator: own department only.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class DashboardController : ApiControllerBase
    {
        private static readonly string[] OpenRequestStatuses = { "Unassigned", "Assigned", "In Progress", "For Review" };
        // Same rule as Reports and Retirement: only repairs an Administrator approved count as spending.
        private static readonly string[] ClosedWithRepair = { "Completed", "Unserviceable" };

        public DashboardController(CemsDbContext db) : base(db) { }

        [HttpGet]
        public async Task<IActionResult> Get()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var today = DateOnly.FromDateTime(DateTime.Today);
            var equipment = caller.IsSuperAdmin ? Db.Equipment.AsNoTracking() : Db.Equipment.AsNoTracking().Where(e => e.DepartmentId == caller.DepartmentId);
            var active = equipment.Where(e => !e.IsArchived);
            var equipmentIds = equipment.Select(e => e.EquipmentId);

            var statusCounts = await active.GroupBy(e => e.AvailabilityStatus)
                .Select(g => new { Status = g.Key, Count = g.Count() })
                .ToListAsync();
            int CountOf(string status) => statusCounts.FirstOrDefault(s => s.Status == status)?.Count ?? 0;

            var requests = Db.MaintenanceRequests.AsNoTracking().Where(r => equipmentIds.Contains(r.EquipmentId));
            var requestCounts = await requests.Where(r => OpenRequestStatuses.Contains(r.RequestStatus))
                .GroupBy(r => r.RequestStatus)
                .Select(g => new { Status = g.Key, Count = g.Count() })
                .ToListAsync();

            // Approved repair spending for the last 6 calendar months.
            var firstMonth = new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(-5);
            var costRows = await Db.MaintenanceLogs.AsNoTracking()
                .Where(l => equipmentIds.Contains(l.EquipmentId) && l.CompletedAt >= firstMonth && l.RepairCost != null
                    && (l.RequestId == null || Db.MaintenanceRequests.Any(r => r.RequestId == l.RequestId && ClosedWithRepair.Contains(r.RequestStatus))))
                .GroupBy(l => new { l.CompletedAt!.Value.Year, l.CompletedAt.Value.Month })
                .Select(g => new { g.Key.Year, g.Key.Month, Total = g.Sum(l => l.RepairCost!.Value) })
                .ToListAsync();
            var monthlyRepairCosts = Enumerable.Range(0, 6).Select(i =>
            {
                var month = firstMonth.AddMonths(i);
                var total = costRows.FirstOrDefault(r => r.Year == month.Year && r.Month == month.Month)?.Total ?? 0;
                return new { Month = month.ToString("MMM yyyy"), Total = total };
            }).ToList();

            var warrantyExpiring = await active
                .Where(e => e.WarrantyExpiry != null && e.WarrantyExpiry >= today && e.WarrantyExpiry <= today.AddDays(30))
                .OrderBy(e => e.WarrantyExpiry)
                .Select(e => new { e.EquipmentId, e.AssetCode, e.EquipmentName, e.WarrantyExpiry, DepartmentCode = e.Department!.Code })
                .Take(5)
                .ToListAsync();
            var warrantyExpiringCount = await active.CountAsync(e => e.WarrantyExpiry != null && e.WarrantyExpiry >= today && e.WarrantyExpiry <= today.AddDays(30));

            var recentActivity = await Db.EquipmentActivityLogs.AsNoTracking()
                .Where(a => a.EquipmentId != null && equipmentIds.Contains(a.EquipmentId.Value))
                .OrderByDescending(a => a.ActivityAt)
                .Take(8)
                .Select(a => new
                {
                    a.ActivityType,
                    a.ActivityDescription,
                    a.ActivityAt,
                    PerformedBy = Db.Users.Where(u => u.UserId == a.PerformedByUserId).Select(u => u.FullName).FirstOrDefault(),
                })
                .ToListAsync();

            var upcomingSchedules = await Db.EquipmentSchedules.AsNoTracking()
                .Where(s => equipmentIds.Contains(s.EquipmentId) && !s.IsArchived && s.ScheduleStatus != "Cancelled" && s.ScheduleDate >= today)
                .OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime)
                .Take(4)
                .Select(s => new { s.ScheduleId, s.Title, s.ScheduleType, s.ScheduleDate, s.StartTime, s.EndTime })
                .ToListAsync();

            var overdueInspections = await Db.EquipmentSchedules.AsNoTracking()
                .CountAsync(s => equipmentIds.Contains(s.EquipmentId) && !s.IsArchived && s.ScheduleStatus == "Overdue");

            object? departments = null;
            if (caller.IsSuperAdmin)
            {
                departments = await Db.Departments.AsNoTracking()
                    .Where(d => !d.IsArchived)
                    .OrderBy(d => d.Code)
                    .Select(d => new
                    {
                        d.DepartmentId,
                        d.Code,
                        d.Name,
                        d.IsActive,
                        Assets = Db.Equipment.Count(e => e.DepartmentId == d.DepartmentId && !e.IsArchived),
                        UnderMaintenance = Db.Equipment.Count(e => e.DepartmentId == d.DepartmentId && !e.IsArchived && e.AvailabilityStatus == "Under Maintenance"),
                        OpenRequests = Db.MaintenanceRequests.Count(r => OpenRequestStatuses.Contains(r.RequestStatus)
                            && Db.Equipment.Any(e => e.EquipmentId == r.EquipmentId && e.DepartmentId == d.DepartmentId)),
                        Administrators = Db.Users.Count(u => u.DepartmentId == d.DepartmentId && u.Role!.RoleName == Roles.Administrator && u.AccountStatus == "Active"),
                    })
                    .ToListAsync();
            }

            return Ok(new
            {
                Assets = new
                {
                    Total = statusCounts.Sum(s => s.Count),
                    Available = CountOf("Available"),
                    UnderMaintenance = CountOf("Under Maintenance"),
                    OutOfService = CountOf("Out of Service"),
                    Retired = CountOf("Retired"),
                    AcquisitionValue = await active.SumAsync(e => (decimal?)e.AcquisitionCost) ?? 0,
                },
                OpenRequests = new
                {
                    Unassigned = requestCounts.FirstOrDefault(r => r.Status == "Unassigned")?.Count ?? 0,
                    Assigned = requestCounts.FirstOrDefault(r => r.Status == "Assigned")?.Count ?? 0,
                    InProgress = requestCounts.FirstOrDefault(r => r.Status == "In Progress")?.Count ?? 0,
                    ForReview = requestCounts.FirstOrDefault(r => r.Status == "For Review")?.Count ?? 0,
                },
                MonthlyRepairCosts = monthlyRepairCosts,
                WarrantyExpiringCount = warrantyExpiringCount,
                WarrantyExpiring = warrantyExpiring,
                RecentActivity = recentActivity,
                UpcomingSchedules = upcomingSchedules,
                OverdueInspections = overdueInspections,
                Departments = departments,
            });
        }
    }
}
