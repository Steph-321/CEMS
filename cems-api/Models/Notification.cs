namespace cems_api.Models
{
    public class Notification
    {
        public int NotificationId { get; set; }

        /// <summary>Specific recipient. NULL for role-broadcast notifications.</summary>
        public int? RecipientUserId { get; set; }

        /// <summary>Role-wide broadcast. NULL for individual notifications.</summary>
        public int? RecipientRoleId { get; set; }

        public int? EquipmentId { get; set; }

        public int? RequestId { get; set; }

        /// <summary>The calendar schedule a Schedule notification is about.</summary>
        public int? ScheduleId { get; set; }

        /// <summary>Maintenance, Warranty, Audit, Inspection, System</summary>
        public string NotificationType { get; set; } = string.Empty;

        public string Title { get; set; } = string.Empty;

        public string Message { get; set; } = string.Empty;

        public bool IsRead { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        /// <summary>When NotificationEmailService emailed it; NULL = not emailed (yet).</summary>
        public DateTime? EmailedAt { get; set; }
    }
}
