using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>The signed-in user making the request.</summary>
    public record Caller(int UserId, string Role, int? DepartmentId)
    {
        public bool IsSuperAdmin => Role == Roles.SuperAdmin;

        /// <summary>SuperAdmin sees every department; everyone else only their own.</summary>
        public bool CanAccessDepartment(int departmentId) => IsSuperAdmin || DepartmentId == departmentId;
    }

    public abstract class ApiControllerBase : ControllerBase
    {
        protected readonly CemsDbContext Db;

        protected ApiControllerBase(CemsDbContext db) => Db = db;

        /// <summary>
        /// Looks the caller up in the database instead of trusting the token's claims,
        /// so a deactivation or department change takes effect on the next request.
        /// Returns null when the token's user no longer exists, is deactivated, or belongs to a
        /// department that was deactivated or archived.
        /// </summary>
        protected async Task<Caller?> GetCallerAsync()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            if (!int.TryParse(id, out var userId)) return null;

            return await Db.Users
                .AsNoTracking()
                .Where(u => u.UserId == userId && u.AccountStatus == "Active"
                    && (u.DepartmentId == null || (u.Department!.IsActive && !u.Department.IsArchived)))
                .Select(u => new Caller(u.UserId, u.Role!.RoleName, u.DepartmentId))
                .FirstOrDefaultAsync();
        }

        /// <summary>Changes equipment availability/condition and records it in the equipment's history.</summary>
        protected void SetEquipmentStatus(Equipment equipment, string status, string? condition, Caller caller, string note)
        {
            if (equipment.AvailabilityStatus == status && (condition is null || equipment.Condition == condition)) return;
            Db.EquipmentStatusHistories.Add(new EquipmentStatusHistory
            {
                EquipmentId = equipment.EquipmentId,
                ChangedByUserId = caller.UserId,
                PreviousStatus = equipment.AvailabilityStatus,
                NewStatus = status,
                PreviousCondition = equipment.Condition,
                NewCondition = condition ?? equipment.Condition,
                ChangeNotes = note,
            });
            Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
            {
                EquipmentId = equipment.EquipmentId,
                PerformedByUserId = caller.UserId,
                ActivityType = "Status Change",
                ActivityDescription = $"{equipment.AssetCode}: {equipment.AvailabilityStatus} → {status}. {note}",
            });
            equipment.AvailabilityStatus = status;
            if (condition is not null) equipment.Condition = condition;
            equipment.UpdatedAt = DateTime.UtcNow;
        }

        /// <summary>
        /// Adds an entry to the activity log (saved with the caller's next SaveChanges).
        /// Pass equipmentId for equipment events, or departmentId for department events (users, departments);
        /// leave both null for campus-wide events (categories, settings).
        /// </summary>
        protected void LogActivity(int? userId, string type, string description, int? equipmentId = null, int? departmentId = null) =>
            Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
            {
                EquipmentId = equipmentId,
                DepartmentId = departmentId,
                PerformedByUserId = userId,
                ActivityType = type.Length > 30 ? type[..30] : type,
                ActivityDescription = description,
            });

        /// <summary>
        /// Repair reports that count as spending (Reports, Dashboard, Retirement): only the latest report of a request
        /// closed as Completed or Unserviceable. Earlier reports on the same request were returned and replaced, so adding
        /// them too would count the same repair twice. Logs without a request (older records) always count.
        /// </summary>
        protected IQueryable<MaintenanceLog> ApprovedRepairLogs() =>
            Db.MaintenanceLogs.Where(l => l.RepairCost != null && (l.RequestId == null || (
                Db.MaintenanceRequests.Any(r => r.RequestId == l.RequestId && (r.RequestStatus == "Completed" || r.RequestStatus == "Unserviceable"))
                && !Db.MaintenanceLogs.Any(newer => newer.RequestId == l.RequestId && newer.MaintenanceLogId > l.MaintenanceLogId))));

        /// <summary>Request codes look like MR-2026-00001 (year submitted, running number).</summary>
        protected async Task<string> NextRequestCodeAsync()
        {
            var prefix = $"MR-{DateTime.UtcNow.Year}-";
            var codes = await Db.MaintenanceRequests.AsNoTracking()
                .Where(r => r.RequestCode.StartsWith(prefix))
                .Select(r => r.RequestCode)
                .ToListAsync();
            var last = codes.Select(c => int.TryParse(c[prefix.Length..], out var n) ? n : 0).DefaultIfEmpty(0).Max();
            return $"{prefix}{last + 1:D5}";
        }

        /// <summary>Notifies every active Administrator of the department. Returns how many were notified.</summary>
        protected async Task<int> NotifyDepartmentAdminsAsync(int departmentId, string type, string title, string message,
            int? equipmentId = null, int? requestId = null, int? scheduleId = null)
        {
            var admins = await Db.Users.AsNoTracking()
                .Where(u => u.DepartmentId == departmentId && u.Role!.RoleName == Roles.Administrator && u.AccountStatus == "Active")
                .Select(u => u.UserId)
                .ToListAsync();
            foreach (var adminId in admins)
                Db.Notifications.Add(new Notification
                {
                    RecipientUserId = adminId,
                    EquipmentId = equipmentId,
                    RequestId = requestId,
                    ScheduleId = scheduleId,
                    NotificationType = type,
                    Title = title.Length > 150 ? title[..150] : title,
                    Message = message,
                });
            return admins.Count;
        }

        /// <summary>The single settings row; defaults when it has not been created yet.</summary>
        protected async Task<SystemSettings> GetSettingsAsync() =>
            await Db.SystemSettings.AsNoTracking().FirstOrDefaultAsync(s => s.SettingsId == 1) ?? new SystemSettings { SettingsId = 1 };

        /// <summary>
        /// Checks an uploaded photo reference sent with a form (the name POST /api/files returned).
        /// Returns the stored value, null for none, or an error message.
        /// </summary>
        protected (string? Value, string? Error) CheckUpload(string? fileName)
        {
            if (string.IsNullOrWhiteSpace(fileName)) return (null, null);
            var storage = HttpContext.RequestServices.GetRequiredService<Services.FileStorage>();
            return storage.Exists(fileName) ? (fileName, null) : (null, "The attached photo was not found. Upload it again.");
        }

        /// <summary>Error response in the same { message } shape AuthController already uses.</summary>
        protected ObjectResult Fail(int status, string message) => StatusCode(status, new { message });
    }
}
