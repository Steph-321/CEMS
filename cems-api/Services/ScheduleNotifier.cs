using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Services
{
    /// <summary>Adds "Schedule" notifications for a calendar schedule. The caller saves the changes.</summary>
    public static class ScheduleNotifier
    {
        /// <summary>
        /// Notifies the coordinator and the active Administrators of the equipment's department
        /// (plus every SuperAdmin when includeSuperAdmins), except excludeUserId (the person who made the change).
        /// </summary>
        public static async Task NotifyAsync(CemsDbContext db, EquipmentSchedule schedule, string title, string message,
            int? excludeUserId = null, bool includeSuperAdmins = false)
        {
            var departmentId = await db.Equipment.Where(e => e.EquipmentId == schedule.EquipmentId).Select(e => e.DepartmentId).FirstAsync();
            var recipients = await db.Users.AsNoTracking()
                .Where(u => u.AccountStatus == "Active" && (
                    u.UserId == schedule.StaffUserId
                    || (u.Role!.RoleName == Roles.Administrator && u.DepartmentId == departmentId)
                    || (includeSuperAdmins && u.Role!.RoleName == Roles.SuperAdmin)))
                .Select(u => u.UserId)
                .ToListAsync();

            foreach (var userId in recipients.Where(id => id != excludeUserId))
                db.Notifications.Add(new Notification
                {
                    RecipientUserId = userId,
                    EquipmentId = schedule.EquipmentId,
                    ScheduleId = schedule.ScheduleId,
                    NotificationType = "Schedule",
                    Title = title.Length > 150 ? title[..150] : title,
                    Message = message,
                });
        }

        public static bool IsInspection(EquipmentSchedule schedule) =>
            schedule.ScheduleType.Contains("Inspection", StringComparison.OrdinalIgnoreCase) || schedule.SeriesId is not null;
    }
}
