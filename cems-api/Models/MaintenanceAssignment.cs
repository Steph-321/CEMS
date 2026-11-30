namespace cems_api.Models
{
    public class MaintenanceAssignment
    {
        public int AssignmentId { get; set; }

        public int RequestId { get; set; }

        public int StaffUserId { get; set; }

        /// <summary>SET NULL when the assigning administrator is deleted.</summary>
        public int? AssignedByUserId { get; set; }

        public DateTime AssignedAt { get; set; } = DateTime.UtcNow;

        /// <summary>Active, Superseded, Cancelled</summary>
        public string AssignmentStatus { get; set; } = "Active";

        /// <summary>Reason for reassignment, if applicable.</summary>
        public string? Notes { get; set; }
    }
}
