namespace cems_api.Models
{
    public class EquipmentActivityLog
    {
        public int ActivityId { get; set; }
        /// <summary>NULL for events that are not about one piece of equipment (users, departments, settings).</summary>
        public int? EquipmentId { get; set; }
        /// <summary>Department the event belongs to when it has no equipment; NULL for campus-wide events.</summary>
        public int? DepartmentId { get; set; }
        /// <summary>SET NULL for system actions or when the user is deleted.</summary>
        public int? PerformedByUserId { get; set; }
        /// <summary>e.g. Registered, Updated, Moved, Scanned, Retired</summary>
        public string ActivityType { get; set; } = string.Empty;
        public string ActivityDescription { get; set; } = string.Empty;
        public DateTime ActivityAt { get; set; } = DateTime.UtcNow;
    }
}
