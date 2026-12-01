namespace cems_api.Models
{
    public class MaintenanceRequest
    {
        public int RequestId { get; set; }
        /// <summary>Human-readable code shown in the UI, e.g. TASK-001. Unique.</summary>
        public string RequestCode { get; set; } = string.Empty;
        public int EquipmentId { get; set; }
        /// <summary>SET NULL when the reporting user is deleted.</summary>
        public int? ReporterUserId { get; set; }
        /// <summary>Hardware Failure, Damage, Software Issue, Preventive Maintenance, Other</summary>
        public string IssueCategory { get; set; } = string.Empty;
        /// <summary>Low, Medium, High, Critical</summary>
        public string Severity { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string? AttachmentUrl { get; set; }
        /// <summary>Unassigned, Assigned, In Progress, Completed, Unserviceable, Cancelled</summary>
        public string RequestStatus { get; set; } = "Unassigned";
        public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
        /// <summary>Populated when a terminal status is reached.</summary>
        public DateTime? ClosedAt { get; set; }
        /// <summary>Administrator reviewer notes.</summary>
        public string? AdminNotes { get; set; }
    }
}
