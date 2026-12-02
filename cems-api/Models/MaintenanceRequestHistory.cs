namespace cems_api.Models
{
    /// <summary>
    /// One row per status change (or reminder) on a maintenance request, so every request
    /// has a visible timeline: who moved it, from what, to what, when, and why.
    /// Written once, never edited or deleted.
    /// </summary>
    public class MaintenanceRequestHistory
    {
        public int HistoryId { get; set; }
        public int RequestId { get; set; }
        public int? ChangedByUserId { get; set; }
        /// <summary>NULL when the request is first submitted.</summary>
        public string? FromStatus { get; set; }
        public string ToStatus { get; set; } = string.Empty;
        public string? Note { get; set; }
        public DateTime ChangedAt { get; set; } = DateTime.UtcNow;
    }
}
