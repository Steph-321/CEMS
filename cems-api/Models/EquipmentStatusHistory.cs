namespace cems_api.Models
{
    /// <summary>
    /// Immutable log of every status/condition change on an Equipment record.
    /// Rows are written once and never modified.
    /// Replaces the former EquipmentStatusReport model.
    /// </summary>
    public class EquipmentStatusHistory
    {
        public int StatusHistoryId { get; set; }

        public int EquipmentId { get; set; }

        public int ChangedByUserId { get; set; }

        /// <summary>NULL for the initial registration event.</summary>
        public string? PreviousStatus { get; set; }

        public string NewStatus { get; set; } = string.Empty;

        public string? PreviousCondition { get; set; }

        public string? NewCondition { get; set; }

        public string? ChangeNotes { get; set; }

        public DateTime ChangedAt { get; set; } = DateTime.UtcNow;
    }
}
