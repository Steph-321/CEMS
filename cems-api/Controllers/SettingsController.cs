using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Controllers
{
    public class SettingsInput
    {
        /// <summary>Percent, e.g. 50 for 50%.</summary>
        [Range(5, 100, ErrorMessage = "The retirement threshold must be between 5% and 100%.")]
        public int RepairRatioPercent { get; set; }
        [Range(1, 30, ErrorMessage = "Overdue days must be between 1 and 30.")]
        public int UnassignedOverdueDays { get; set; }
        [Range(2, 30, ErrorMessage = "The inspection reminder must be between 2 and 30 days.")]
        public int InspectionReminderDays { get; set; }
        [Range(2, 12, ErrorMessage = "A quarterly series must have 2 to 12 occurrences.")]
        public int QuarterlyOccurrences { get; set; }
    }

    /// <summary>Campus-wide settings. Everyone signed in reads them (pages apply them); only the SuperAdmin changes them.</summary>
    [ApiController]
    [Route("api/settings")]
    [Authorize]
    public class SettingsController : ApiControllerBase
    {
        public SettingsController(CemsDbContext db) : base(db) { }

        [HttpGet]
        public async Task<IActionResult> Get()
        {
            if (await GetCallerAsync() is null) return Unauthorized();
            var settings = await GetSettingsAsync();
            var updatedBy = settings.UpdatedByUserId is int id
                ? await Db.Users.Where(u => u.UserId == id).Select(u => u.FullName).FirstOrDefaultAsync()
                : null;
            return Ok(new
            {
                RepairRatioPercent = (int)Math.Round(settings.RepairRatioThreshold * 100),
                settings.UnassignedOverdueDays,
                settings.InspectionReminderDays,
                settings.QuarterlyOccurrences,
                settings.UpdatedAt,
                UpdatedBy = updatedBy,
            });
        }

        [HttpPut]
        [Authorize(Roles = Roles.SuperAdmin)]
        public async Task<IActionResult> Update([FromBody] SettingsInput input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var settings = await Db.SystemSettings.FirstOrDefaultAsync(s => s.SettingsId == 1);
            if (settings is null)
            {
                settings = new SystemSettings { SettingsId = 1 };
                Db.SystemSettings.Add(settings);
            }
            settings.RepairRatioThreshold = input.RepairRatioPercent / 100m;
            settings.UnassignedOverdueDays = input.UnassignedOverdueDays;
            settings.InspectionReminderDays = input.InspectionReminderDays;
            settings.QuarterlyOccurrences = input.QuarterlyOccurrences;
            settings.UpdatedAt = DateTime.UtcNow;
            settings.UpdatedByUserId = caller.UserId;
            LogActivity(caller.UserId, "Settings Updated",
                $"System settings changed: retirement threshold {input.RepairRatioPercent}%, overdue after {input.UnassignedOverdueDays} day(s), " +
                $"inspection reminder {input.InspectionReminderDays} day(s) before, quarterly series of {input.QuarterlyOccurrences}.");
            await Db.SaveChangesAsync();
            return await Get();
        }
    }
}
