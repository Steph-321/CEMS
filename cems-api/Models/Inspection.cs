namespace cems_api.Models
{
    public class Inspection
    {
        public int InspectionId { get; set; }
        public int EquipmentId { get; set; }
        public int InspectorUserId { get; set; }
        /// <summary>Routine, Quarterly, Annual, Post-Repair, Pre-Retirement</summary>
        public string InspectionType { get; set; } = string.Empty;
        public DateOnly? ScheduledDate { get; set; }
        /// <summary>Actual date and time the inspection was conducted.</summary>
        public DateTime? InspectedAt { get; set; }
        /// <summary>JSON array, e.g. [{"item":"Power on","result":"Pass","notes":null}]</summary>
        public string? ChecklistResults { get; set; }
        public string? InspectionNotes { get; set; }
        /// <summary>Passed, Failed, Conditional, Pending</summary>
        public string? Outcome { get; set; }
        public DateOnly? NextInspectionDate { get; set; }
        public string? PhotoUrl { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
