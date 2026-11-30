namespace cems_api.Models
{
    /// <summary>
    /// Immutable record of every inter-department equipment transfer.
    /// Written inside the same transaction that updates Equipment.DepartmentId.
    /// Never updated or deleted.
    /// </summary>
    public class EquipmentTransfer
    {
        public int TransferId { get; set; }

        public int EquipmentId { get; set; }

        /// <summary>Department before the transfer.</summary>
        public int FromDepartmentId { get; set; }

        /// <summary>Department after the transfer.</summary>
        public int ToDepartmentId { get; set; }

        public DateTime TransferredAt { get; set; } = DateTime.UtcNow;

        /// <summary>SuperAdmin who authorised the transfer. SET NULL on user deletion.</summary>
        public int? AuthorizedByUserId { get; set; }

        public string? Reason { get; set; }

        // ── Navigation properties ────────────────────────────
        public Equipment? Equipment { get; set; }
        public Department? FromDepartment { get; set; }
        public Department? ToDepartment { get; set; }
        public Users? AuthorizedBy { get; set; }
    }
}
