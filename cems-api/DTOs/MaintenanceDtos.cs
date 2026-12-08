using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    public class CreateMaintenanceRequest
    {
        public int? EquipmentId { get; set; }
        public ManualMaintenanceAsset? ManualAsset { get; set; }
        [Required] public string IssueCategory { get; set; } = string.Empty;
        [Required] public string Severity { get; set; } = string.Empty;
        [Required, MaxLength(2000)] public string Description { get; set; } = string.Empty;
        /// <summary>Optional photo of the problem: the name POST /api/files returned.</summary>
        [MaxLength(64)] public string? PhotoFileName { get; set; }
    }

    public class ManualMaintenanceAsset
    {
        [Required, MaxLength(120)] public string Name { get; set; } = string.Empty;
        [Required, MaxLength(60)] public string AssetTag { get; set; } = string.Empty;
        [MaxLength(100)] public string? SerialNumber { get; set; }
        [MaxLength(150)] public string? Location { get; set; }
    }

    public class AssignMaintenanceRequest
    {
        [Range(1, int.MaxValue, ErrorMessage = "Select a staff member.")]
        public int StaffUserId { get; set; }
        [MaxLength(500)] public string? Note { get; set; }
    }

    public class SubmitRepairRequest
    {
        [Required, MaxLength(150)] public string ActionPerformed { get; set; } = string.Empty;
        [MaxLength(4000)] public string? RepairSteps { get; set; }
        [MaxLength(2000)] public string? PartsReplaced { get; set; }
        [Range(0, 9_999_999_999.99)] public decimal? RepairCost { get; set; }
        /// <summary>"Repaired" or "Unserviceable" — the technician's proposed result; the Administrator decides.</summary>
        [Required] public string ProposedOutcome { get; set; } = "Repaired";
        [MaxLength(500)] public string? UnserviceableReason { get; set; }
        /// <summary>Optional photo of the finished repair: the name POST /api/files returned.</summary>
        [MaxLength(64)] public string? EvidenceFileName { get; set; }
    }

    public class CloseMaintenanceRequest
    {
        /// <summary>"Completed" or "Unserviceable".</summary>
        [Required] public string Outcome { get; set; } = "Completed";
        [MaxLength(500)] public string? Note { get; set; }
    }

    public class NoteRequest
    {
        [MaxLength(500)] public string? Note { get; set; }
    }

    public class MaintenanceSummaryDto
    {
        public int RequestId { get; set; }
        public string RequestCode { get; set; } = string.Empty;
        public int EquipmentId { get; set; }
        public string AssetCode { get; set; } = string.Empty;
        public string EquipmentName { get; set; } = string.Empty;
        public string DepartmentCode { get; set; } = string.Empty;
        public string? Location { get; set; }
        public string IssueCategory { get; set; } = string.Empty;
        public string Severity { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string RequestStatus { get; set; } = string.Empty;
        public DateTime SubmittedAt { get; set; }
        public DateTime? ClosedAt { get; set; }
        public int? ScheduledScheduleId { get; set; }
        public DateOnly? ScheduledDate { get; set; }
        public TimeOnly? ScheduledStart { get; set; }
        public TimeOnly? ScheduledEnd { get; set; }
        public string? ScheduledType { get; set; }
        public string? ScheduledStatus { get; set; }
        public string? ScheduleNotes { get; set; }
        public int? ReporterUserId { get; set; }
        public string? ReportedBy { get; set; }
        public int? AssignedStaffUserId { get; set; }
        public string? AssignedTo { get; set; }
        public decimal? RepairCost { get; set; }
    }
}
