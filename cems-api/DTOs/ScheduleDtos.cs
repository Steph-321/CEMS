using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    /// <summary>Create or edit a calendar schedule. Dates are yyyy-MM-dd, times HH:mm.</summary>
    public class ScheduleInput
    {
        [Range(1, int.MaxValue, ErrorMessage = "Select the equipment.")]
        public int EquipmentId { get; set; }
        public int? MaintenanceRequestId { get; set; }
        [Range(1, int.MaxValue, ErrorMessage = "Select a coordinator.")]
        public int CoordinatorUserId { get; set; }
        [Required, MaxLength(150)] public string Title { get; set; } = string.Empty;
        [Required] public string Type { get; set; } = string.Empty;
        /// <summary>Only used on edit; new schedules start as Scheduled.</summary>
        public string? Status { get; set; }
        [Required] public string Date { get; set; } = string.Empty;
        [Required] public string Start { get; set; } = string.Empty;
        [Required] public string End { get; set; } = string.Empty;
        [MaxLength(150)] public string? Location { get; set; }
        [MaxLength(2000)] public string? Description { get; set; }
        /// <summary>Create only: extra dates for a quarterly inspection series (Administrators only).</summary>
        public List<string>? SeriesDates { get; set; }
    }

    public class CancelScheduleRequest
    {
        [MaxLength(255)] public string? Reason { get; set; }
    }
}
