namespace cems_api.Models
{
    public class EquipmentSchedule
    {
        public int ScheduleId { get; set; }

        public int EquipmentId { get; set; }

        public int LocationId { get; set; }

        public int CoordinatorUserId { get; set; }

        public string Title { get; set; } = string.Empty;

        /// <summary>Equipment session, Maintenance, Inspection, Appointment</summary>
        public string ScheduleType { get; set; } = string.Empty;

        public DateOnly ScheduleDate { get; set; }

        public TimeOnly StartTime { get; set; }

        public TimeOnly EndTime { get; set; }

        public string? Description { get; set; }

        /// <summary>Scheduled, Confirmed, Approved, Cancelled</summary>
        public string ScheduleStatus { get; set; } = "Scheduled";

        /// <summary>Only populated when ScheduleStatus = Cancelled.</summary>
        public string? CancellationReason { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    }
}
