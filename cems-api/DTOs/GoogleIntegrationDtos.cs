using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    /// <summary>Returns the Google OAuth authorization URL.</summary>
    public sealed record GoogleAuthorizationUrlResponse(string AuthorizationUrl);

    /// <summary>Reports whether the system Google account has been connected.</summary>
    public sealed record GoogleConnectionStatusResponse(bool Connected);

    /// <summary>Message to send through the connected CEMS Gmail account.</summary>
    public sealed record SendEmailRequest
    {
        [Required, EmailAddress, MaxLength(254)]
        public required string To { get; init; }

        [Required, MinLength(1), MaxLength(998)]
        public required string Subject { get; init; }

        [Required, MinLength(1), MaxLength(100000)]
        public required string Body { get; init; }
    }

    /// <summary>Confirms a message was accepted by the Gmail API.</summary>
    public sealed record SendEmailResponse(string MessageId);

    /// <summary>Calendar event to create in the connected Google Calendar.</summary>
    public sealed record CreateCalendarEventRequest
    {
        [Required, MinLength(1), MaxLength(200)]
        public required string Summary { get; init; }

        [MaxLength(10000)]
        public string? Description { get; init; }

        public required DateTimeOffset Start { get; init; }

        public required DateTimeOffset End { get; init; }

        [Required, MinLength(1), MaxLength(100)]
        public required string TimeZoneId { get; init; }

        public bool CheckConflicts { get; init; }
    }

    /// <summary>Fields to update on an existing Google Calendar event.</summary>
    public sealed record UpdateCalendarEventRequest
    {
        [MinLength(1), MaxLength(200)]
        public string? Summary { get; init; }

        [MaxLength(10000)]
        public string? Description { get; init; }

        public DateTimeOffset? Start { get; init; }

        public DateTimeOffset? End { get; init; }

        [MinLength(1), MaxLength(100)]
        public string? TimeZoneId { get; init; }
    }

    /// <summary>Details of an event stored in Google Calendar.</summary>
    public sealed record CalendarEventResponse(
        string Id,
        string Summary,
        string? Description,
        DateTimeOffset? Start,
        DateTimeOffset? End,
        string? TimeZoneId,
        string? HtmlLink);

    /// <summary>Creates a calendar event and emails the supplied notification recipient.</summary>
    public sealed record ScheduleWithNotificationRequest
    {
        [Required]
        public required CreateCalendarEventRequest Event { get; init; }

        [Required]
        public required SendEmailRequest Notification { get; init; }
    }

    /// <summary>Confirms an event was scheduled and its notification email was sent.</summary>
    public sealed record ScheduleWithNotificationResponse(
        CalendarEventResponse Event,
        string NotificationMessageId);
}
