using cems_api.DTOs;

namespace cems_api.Services
{
    public interface IGoogleCalendarService
    {
        Task<CalendarEventResponse> GetAsync(string eventId, CancellationToken cancellationToken);
        Task<CalendarEventResponse> CreateAsync(
            CreateCalendarEventRequest request,
            CancellationToken cancellationToken);
        Task<CalendarEventResponse> UpdateAsync(
            string eventId,
            UpdateCalendarEventRequest request,
            CancellationToken cancellationToken);
        Task DeleteAsync(string eventId, CancellationToken cancellationToken);
    }
}
