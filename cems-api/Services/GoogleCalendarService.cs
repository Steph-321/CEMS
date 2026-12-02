using Google.Apis.Calendar.v3;
using Google.Apis.Calendar.v3.Data;
using Google.Apis.Services;
using cems_api.DTOs;

namespace cems_api.Services
{
    public sealed class GoogleCalendarService : IGoogleCalendarService
    {
        private readonly IGoogleOAuthService _oauth;

        public GoogleCalendarService(IGoogleOAuthService oauth)
        {
            _oauth = oauth;
        }

        public async Task<CalendarEventResponse> GetAsync(
            string eventId,
            CancellationToken cancellationToken)
        {
            var calendar = await CreateCalendarServiceAsync(cancellationToken);
            var calendarEvent = await calendar.Events.Get("primary", eventId)
                .ExecuteAsync(cancellationToken);
            return ToResponse(calendarEvent);
        }

        public async Task<CalendarEventResponse> CreateAsync(
            CreateCalendarEventRequest request,
            CancellationToken cancellationToken)
        {
            ValidateRange(request.Start, request.End, request.TimeZoneId);

            var calendar = await CreateCalendarServiceAsync(cancellationToken);
            if (request.CheckConflicts &&
                await HasConflictAsync(calendar, request.Start, request.End, cancellationToken))
            {
                throw new CalendarEventConflictException();
            }

            var calendarEvent = new Event
            {
                Summary = request.Summary.Trim(),
                Description = request.Description,
                Start = ToEventDateTime(request.Start, request.TimeZoneId),
                End = ToEventDateTime(request.End, request.TimeZoneId)
            };

            var created = await calendar.Events.Insert(calendarEvent, "primary")
                .ExecuteAsync(cancellationToken);
            return ToResponse(created);
        }

        public async Task<CalendarEventResponse> UpdateAsync(
            string eventId,
            UpdateCalendarEventRequest request,
            CancellationToken cancellationToken)
        {
            var hasTimeChange = request.Start.HasValue || request.End.HasValue;
            if (hasTimeChange && (!request.Start.HasValue || !request.End.HasValue))
                throw new ArgumentException("Start and End must be supplied together when rescheduling.");

            if (hasTimeChange)
            {
                if (string.IsNullOrWhiteSpace(request.TimeZoneId))
                    throw new ArgumentException("TimeZoneId is required when rescheduling.");

                ValidateRange(request.Start!.Value, request.End!.Value, request.TimeZoneId);
            }

            if (request.Summary is null &&
                request.Description is null &&
                !hasTimeChange)
            {
                throw new ArgumentException("At least one event field must be provided.");
            }

            var update = new Event();
            if (request.Summary is not null)
                update.Summary = request.Summary.Trim();
            if (request.Description is not null)
                update.Description = request.Description;
            if (hasTimeChange)
            {
                update.Start = ToEventDateTime(request.Start!.Value, request.TimeZoneId!);
                update.End = ToEventDateTime(request.End!.Value, request.TimeZoneId!);
            }

            var calendar = await CreateCalendarServiceAsync(cancellationToken);
            var updated = await calendar.Events.Patch(update, "primary", eventId)
                .ExecuteAsync(cancellationToken);
            return ToResponse(updated);
        }

        public async Task DeleteAsync(string eventId, CancellationToken cancellationToken)
        {
            var calendar = await CreateCalendarServiceAsync(cancellationToken);
            await calendar.Events.Delete("primary", eventId).ExecuteAsync(cancellationToken);
        }

        private async Task<CalendarService> CreateCalendarServiceAsync(
            CancellationToken cancellationToken)
        {
            var credential = await _oauth.GetCredentialAsync(cancellationToken);
            return new CalendarService(new BaseClientService.Initializer
            {
                HttpClientInitializer = credential,
                ApplicationName = "CEMS"
            });
        }

        private static async Task<bool> HasConflictAsync(
            CalendarService calendar,
            DateTimeOffset start,
            DateTimeOffset end,
            CancellationToken cancellationToken)
        {
            var request = calendar.Events.List("primary");
            request.TimeMinDateTimeOffset = start;
            request.TimeMaxDateTimeOffset = end;
            request.SingleEvents = true;
            request.ShowDeleted = false;
            request.MaxResults = 2500;

            do
            {
                var result = await request.ExecuteAsync(cancellationToken);
                foreach (var existingEvent in result.Items ?? [])
                {
                    if (existingEvent.Status == "cancelled" ||
                        existingEvent.Transparency == "transparent")
                        continue;

                    var existingStart = existingEvent.Start?.DateTimeDateTimeOffset;
                    var existingEnd = existingEvent.End?.DateTimeDateTimeOffset;
                    if (existingStart.HasValue &&
                        existingEnd.HasValue &&
                        existingStart.Value < end &&
                        start < existingEnd.Value)
                        return true;
                }

                request.PageToken = result.NextPageToken;
            }
            while (!string.IsNullOrEmpty(request.PageToken));

            return false;
        }

        private static void ValidateRange(
            DateTimeOffset start,
            DateTimeOffset end,
            string timeZoneId)
        {
            if (start == default || end == default || end <= start)
                throw new ArgumentException("End must be later than Start.");

            if (string.IsNullOrWhiteSpace(timeZoneId))
                throw new ArgumentException("A time zone is required.");

            try
            {
                TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
            }
            catch (TimeZoneNotFoundException)
            {
                throw new ArgumentException("TimeZoneId must be a recognized time zone.");
            }
            catch (InvalidTimeZoneException)
            {
                throw new ArgumentException("TimeZoneId must be a recognized time zone.");
            }
        }

        private static EventDateTime ToEventDateTime(DateTimeOffset value, string timeZoneId) =>
            new()
            {
                DateTimeDateTimeOffset = value,
                TimeZone = timeZoneId
            };

        private static CalendarEventResponse ToResponse(Event calendarEvent) =>
            new(
                calendarEvent.Id,
                calendarEvent.Summary ?? string.Empty,
                calendarEvent.Description,
                calendarEvent.Start?.DateTimeDateTimeOffset,
                calendarEvent.End?.DateTimeDateTimeOffset,
                calendarEvent.Start?.TimeZone,
                calendarEvent.HtmlLink);
    }

    public sealed class CalendarEventConflictException()
        : Exception("The requested time overlaps an existing calendar event.");
}
