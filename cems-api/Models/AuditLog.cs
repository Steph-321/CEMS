namespace cems_api.Models
{
    /// <summary>
    /// Immutable log of all significant system actions across all entity types.
    /// Replaces the former AssetActivityLog which only tracked equipment movement.
    /// Rows are written once and never modified or deleted.
    /// </summary>
    public class AuditLog
    {
        public int AuditLogId { get; set; }

        /// <summary>SET NULL for system-generated actions or when the user is deleted.</summary>
        public int? PerformedByUserId { get; set; }

        /// <summary>e.g. Equipment, User, MaintenanceRequest</summary>
        public string EntityType { get; set; } = string.Empty;

        /// <summary>Primary key of the affected record. Nullable for login/logout events.</summary>
        public int? EntityId { get; set; }

        /// <summary>Create, Update, Delete, Login, Logout, Assign, StatusChange, Transfer, Export</summary>
        public string ActionType { get; set; } = string.Empty;

        public string Description { get; set; } = string.Empty;

        /// <summary>JSON snapshot of relevant fields before the change.</summary>
        public string? PreviousValue { get; set; }

        /// <summary>JSON snapshot of relevant fields after the change.</summary>
        public string? NewValue { get; set; }

        public DateTime PerformedAt { get; set; } = DateTime.UtcNow;

        /// <summary>Optional; supports IPv6 (45 chars max).</summary>
        public string? IpAddress { get; set; }
    }
}
