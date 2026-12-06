using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Data;

namespace cems_api.Controllers
{
    /// <summary>The signed-in user's own notifications. Read state can change; notifications are never deleted.</summary>
    [ApiController]
    [Route("api/notifications")]
    [Authorize]
    public class NotificationController : ApiControllerBase
    {
        public NotificationController(CemsDbContext db) : base(db) { }

        // ── GET /api/notifications ───────────────────────────
        [HttpGet]
        public async Task<IActionResult> GetMine()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var mine = Db.Notifications.AsNoTracking().Where(n => n.RecipientUserId == caller.UserId);
            var items = await mine
                .OrderByDescending(n => n.CreatedAt)
                .Take(100)
                .Select(n => new
                {
                    n.NotificationId,
                    n.NotificationType,
                    n.Title,
                    n.Message,
                    n.IsRead,
                    n.CreatedAt,
                    n.RequestId,
                    n.EquipmentId,
                    n.ScheduleId,
                    RequestCode = Db.MaintenanceRequests.Where(r => r.RequestId == n.RequestId).Select(r => r.RequestCode).FirstOrDefault(),
                })
                .ToListAsync();
            return Ok(new { Unread = await mine.CountAsync(n => !n.IsRead), Items = items });
        }

        // ── PATCH /api/notifications/{id}/read ───────────────
        [HttpPatch("{id:int}/read")]
        public async Task<IActionResult> MarkRead(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var notification = await Db.Notifications.FirstOrDefaultAsync(n => n.NotificationId == id && n.RecipientUserId == caller.UserId);
            if (notification is null) return NotFound(new { message = "Notification not found." });
            notification.IsRead = true;
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── PATCH /api/notifications/read-all ────────────────
        [HttpPatch("read-all")]
        public async Task<IActionResult> MarkAllRead()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            await Db.Notifications
                .Where(n => n.RecipientUserId == caller.UserId && !n.IsRead)
                .ExecuteUpdateAsync(setters => setters.SetProperty(n => n.IsRead, true));
            return NoContent();
        }
    }
}
