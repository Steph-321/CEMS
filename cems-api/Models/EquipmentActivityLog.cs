namespace cems_api.Models
{
    public class EquipmentActivityLog
    {
        public int ActivityId { get; set; }
        public int EquipmentId { get; set; }
        /// <summary>SET NULL for system actions or when the user is deleted.</summary>
        public int? PerformedByUserId { get; set; }
        /// <summary>e.g. Registered, Updated, Moved, Scanned, Retired</summary>
        public string ActivityType { get; set; } = string.Empty;
        public string ActivityDescription { get; set; } = string.Empty;
        public DateTime ActivityAt { get; set; } = DateTime.UtcNow;
    }
}
