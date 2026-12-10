using Microsoft.EntityFrameworkCore;
using cems_api.Data;
using cems_api.DTOs;

namespace cems_api.Services
{
    /// <summary>
    /// Every minute: emails the important in-app notifications (maintenance, retirement approvals,
    /// failed/conditional inspections, overdue and next-day inspections) to the recipient's email,
    /// sent from the connected system Gmail. Skips quietly while Google is not connected.
    /// </summary>
    public class NotificationEmailService(IServiceScopeFactory scopes, ILogger<NotificationEmailService> logger) : BackgroundService
    {
        private static readonly TimeSpan Interval = TimeSpan.FromMinutes(1);
        // Older ones are not emailed, so connecting Google late does not flood inboxes with a backlog.
        private static readonly TimeSpan MaxAge = TimeSpan.FromHours(24);

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(Interval);
            do
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    await RunOnceAsync(
                        scope.ServiceProvider.GetRequiredService<CemsDbContext>(),
                        scope.ServiceProvider.GetRequiredService<IGoogleEmailService>(),
                        stoppingToken);
                }
                catch (GoogleIntegrationNotConnectedException) { } // nothing to send with yet; retried next tick
                catch (GoogleIntegrationConfigurationException) { }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    logger.LogError(ex, "Notification emails could not be sent.");
                }
            } while (await timer.WaitForNextTickAsync(stoppingToken));
        }

        private async Task RunOnceAsync(CemsDbContext db, IGoogleEmailService email, CancellationToken cancellationToken)
        {
            var since = DateTime.UtcNow - MaxAge;
            var pending = await db.Notifications
                .Where(n => n.EmailedAt == null && n.CreatedAt >= since && n.RecipientUserId != null && (
                    n.NotificationType == "Maintenance"
                    || n.NotificationType == "Audit"
                    || n.NotificationType == "PasswordReset"
                    || (n.NotificationType == "Inspection" && !n.Title.StartsWith("Inspection passed"))
                    || n.Title == "Inspection overdue"
                    || n.Title == "Inspection in 24 hours"))
                .Join(db.Users.Where(u => u.AccountStatus == "Active"), n => n.RecipientUserId, u => u.UserId,
                    (n, u) => new { Notification = n, u.Email, u.FullName })
                .OrderBy(x => x.Notification.NotificationId)
                .Take(50)
                .ToListAsync(cancellationToken);

            foreach (var item in pending)
            {
                try
                {
                    await email.SendAsync(new SendEmailRequest
                    {
                        To = item.Email,
                        Subject = $"CEMS: {item.Notification.Title}",
                        Body = $"Hi {item.FullName},\n\n{item.Notification.Message}\n\nSign in to CEMS to view the details.\n\n— CEMS (automated message, please do not reply)",
                    }, cancellationToken);
                }
                // Bad address or Gmail rejected this one message: retrying would never work, and would block the queue.
                catch (Exception ex) when (ex is ArgumentException
                    || ex is Google.GoogleApiException { HttpStatusCode: System.Net.HttpStatusCode.BadRequest })
                {
                    logger.LogWarning(ex, "Notification {Id} not emailed: the address or message was rejected.", item.Notification.NotificationId);
                }
                // Saved per email so a later failure never resends the ones already delivered.
                item.Notification.EmailedAt = DateTime.UtcNow;
                await db.SaveChangesAsync(cancellationToken);
            }
        }
    }
}
