namespace cems_api.Models
{
    public class EquipmentSchedule
    {
        public int ScheduleId { get; set; }
        public int EquipmentId { get; set; }
        public int? MaintenanceRequestId { get; set; }
        /// <summary>Staff member coordinating the schedule.</summary>
        public int StaffUserId { get; set; }
        public string? Location { get; set; }
        public string Title { get; set; } = string.Empty;
        /// <summary>Inspection appointment, Equipment session, Maintenance, Inspection, Appointment</summary>
        public string ScheduleType { get; set; } = string.Empty;
        public DateOnly ScheduleDate { get; set; }
        public TimeOnly StartTime { get; set; }
        public TimeOnly EndTime { get; set; }
        public string? Description { get; set; }
        /// <summary>Scheduled, In Progress, Completed, Overdue, Cancelled (Confirmed/Approved kept for older rows)</summary>
        public string ScheduleStatus { get; set; } = "Scheduled";
        /// <summary>SET NULL when the creator is deleted.</summary>
        public int? CreatedByUserId { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        /// <summary>Cancellation fields are only populated when ScheduleStatus = Cancelled.</summary>
        public int? CancelledByUserId { get; set; }
        public DateTime? CancelledAt { get; set; }
        public string? CancellationReason { get; set; }
        /// <summary>Archived instead of deleted; hidden from the calendar but kept for history.</summary>
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }
        /// <summary>Shared by every occurrence of a quarterly inspection series; null for one-off schedules.</summary>
        public string? SeriesId { get; set; }
        public int? OccurrenceIndex { get; set; }
        public int? OccurrenceCount { get; set; }
    }
}
