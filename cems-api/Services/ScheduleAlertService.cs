using Microsoft.EntityFrameworkCore;
using cems_api.Data;

namespace cems_api.Services
{
    /// <summary>
    /// Every few minutes: marks past, unfinished inspections Overdue and notifies once, and sends one
    /// reminder N days (System Settings) and one 24 hours before an inspection starts. Moves an Overdue inspection back to
    /// Scheduled when it was rescheduled to a future date.
    /// </summary>
    public class ScheduleAlertService(IServiceScopeFactory scopes, ILogger<ScheduleAlertService> logger) : BackgroundService
    {
        private static readonly TimeSpan Interval = TimeSpan.FromMinutes(5);
        private static readonly string[] Finished = { "Completed", "Cancelled" };

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(Interval);
            do
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    await RunOnceAsync(scope.ServiceProvider.GetRequiredService<CemsDbContext>(), DateTime.Now, stoppingToken);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogError(ex, "Schedule reminders could not be checked.");
                }
            } while (await timer.WaitForNextTickAsync(stoppingToken));
        }

        public static async Task RunOnceAsync(CemsDbContext db, DateTime now, CancellationToken cancellationToken = default)
        {
            var today = DateOnly.FromDateTime(now);
            var reminderDays = (await db.SystemSettings.AsNoTracking()
                .Where(settings => settings.SettingsId == 1)
                .Select(settings => (int?)settings.InspectionReminderDays)
                .FirstOrDefaultAsync(cancellationToken)) ?? 7;
            var horizon = today.AddDays(reminderDays + 1);
            var schedules = await db.EquipmentSchedules
                .Where(s => !s.IsArchived && !Finished.Contains(s.ScheduleStatus) && s.ScheduleDate <= horizon)
                .ToListAsync(cancellationToken);

            foreach (var schedule in schedules.Where(ScheduleNotifier.IsInspection))
            {
                if (schedule.ScheduleDate < today)
                {
                    schedule.ScheduleStatus = "Overdue";
                    await NotifyOnceAsync(db, schedule, "Inspection overdue",
                        $"{schedule.Title} was scheduled for {schedule.ScheduleDate:yyyy-MM-dd} and is not marked completed.");
                    continue;
                }
                if (schedule.ScheduleStatus == "Overdue") schedule.ScheduleStatus = "Scheduled";

                var startsAt = schedule.ScheduleDate.ToDateTime(schedule.StartTime);
                if (startsAt <= now) continue;
                foreach (var (label, offset) in new[] { ($"{reminderDays} days", TimeSpan.FromDays(reminderDays)), ("24 hours", TimeSpan.FromHours(24)) })
                    if (now >= startsAt - offset)
                        await NotifyOnceAsync(db, schedule, $"Inspection in {label}",
                            $"{schedule.Title} is scheduled for {schedule.ScheduleDate:yyyy-MM-dd} at {schedule.StartTime:HH:mm}.");
            }
            await db.SaveChangesAsync(cancellationToken);
        }

        /// <summary>Skips the alert when this schedule already got one with the same title (the dedupe key).</summary>
        private static async Task NotifyOnceAsync(CemsDbContext db, Models.EquipmentSchedule schedule, string title, string message)
        {
            if (await db.Notifications.AnyAsync(n => n.ScheduleId == schedule.ScheduleId && n.Title == title)) return;
            await ScheduleNotifier.NotifyAsync(db, schedule, title, message);
        }
    }
}
