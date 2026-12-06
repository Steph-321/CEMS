namespace cems_api.Models
{
    public class Inspection
    {
        public int InspectionId { get; set; }
        /// <summary>The calendar appointment this result completes (one result per appointment).</summary>
        public int? ScheduleId { get; set; }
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
        /// <summary>Equipment condition the inspector found: Good, Fair, Needs Repair, Unserviceable.</summary>
        public string? ConditionFound { get; set; }
        /// <summary>Maintenance request opened because this inspection failed, if any.</summary>
        public int? FollowUpRequestId { get; set; }
        public DateOnly? NextInspectionDate { get; set; }
        public string? PhotoUrl { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
