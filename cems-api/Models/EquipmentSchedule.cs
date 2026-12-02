namespace cems_api.Models
{
    public class EquipmentSchedule
    {
        public int ScheduleId { get; set; }
        public int EquipmentId { get; set; }
        /// <summary>Staff member coordinating the schedule.</summary>
        public int StaffUserId { get; set; }
        public string? Location { get; set; }
        public string Title { get; set; } = string.Empty;
        /// <summary>Equipment session, Maintenance, Inspection, Appointment</summary>
        public string ScheduleType { get; set; } = string.Empty;
        public DateOnly ScheduleDate { get; set; }
        public TimeOnly StartTime { get; set; }
        public TimeOnly EndTime { get; set; }
        public string? Description { get; set; }
        /// <summary>Scheduled, Confirmed, Approved, Cancelled</summary>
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
    }
}
