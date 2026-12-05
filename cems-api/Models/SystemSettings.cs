namespace cems_api.Models
{
    /// <summary>
    /// Campus-wide settings, managed by the SuperAdmin. A single row (SettingsId = 1).
    /// Every value here changes how the system behaves; nothing is display-only.
    /// </summary>
    public class SystemSettings
    {
        public int SettingsId { get; set; }
        /// <summary>Repair spending at or above this share of the purchase cost flags equipment for retirement (0.50 = 50%).</summary>
        public decimal RepairRatioThreshold { get; set; } = 0.50m;
        /// <summary>An unassigned maintenance request is overdue after this many days.</summary>
        public int UnassignedOverdueDays { get; set; } = 3;
        /// <summary>First inspection reminder, this many days before the inspection (a second one is sent 24 hours before).</summary>
        public int InspectionReminderDays { get; set; } = 7;
        /// <summary>Number of occurrences in a new quarterly inspection series.</summary>
        public int QuarterlyOccurrences { get; set; } = 4;
        public DateTime? UpdatedAt { get; set; }
        public int? UpdatedByUserId { get; set; }
    }
}
