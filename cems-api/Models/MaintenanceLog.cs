namespace cems_api.Models
{
    public class MaintenanceLog
    {
        public int MaintenanceLogId { get; set; }
        /// <summary>NULL for preventive maintenance done without a request.</summary>
        public int? RequestId { get; set; }
        /// <summary>Must match the request's equipment when RequestId is set. Enforced in service layer.</summary>
        public int EquipmentId { get; set; }
        public int TechnicianUserId { get; set; }
        public string ActionPerformed { get; set; } = string.Empty;
        public string? RepairSteps { get; set; }
        public string? PartsReplaced { get; set; }
        public decimal? RepairCost { get; set; }
        /// <summary>In Progress, Completed, Unserviceable</summary>
        public string MaintenanceStatus { get; set; } = "In Progress";
        /// <summary>Required when MaintenanceStatus = Unserviceable. Enforced in service layer.</summary>
        public string? UnserviceableReason { get; set; }
        public DateTime? StartedAt { get; set; }
        public DateTime? CompletedAt { get; set; }
        public string? EvidenceUrl { get; set; }
    }
}
