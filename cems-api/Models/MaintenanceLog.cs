namespace cems_api.Models
{
    public class MaintenanceLog
    {
        public int MaintenanceLogId { get; set; }

        public int RequestId { get; set; }

        public int TechnicianId { get; set; }

        public string ActionPerformed { get; set; } = string.Empty;

        public string? RepairSteps { get; set; }

        public string? PartsReplaced { get; set; }

        public decimal? RepairCost { get; set; }

        /// <summary>In Progress, Completed, Unserviceable</summary>
        public string Outcome { get; set; } = "In Progress";

        /// <summary>Required when Outcome = Unserviceable. Enforced in service layer.</summary>
        public string? UnserviceableReason { get; set; }

        public DateTime? StartedAt { get; set; }

        public DateTime? CompletedAt { get; set; }
    }
}
