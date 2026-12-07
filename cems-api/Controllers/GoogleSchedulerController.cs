using Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using cems_api.Constants;
using cems_api.DTOs;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    // SuperAdmin only: this is one shared calendar with no department boundaries.
    [Authorize(Roles = Roles.SuperAdmin)]
    [Route("api/scheduler/events")]
    public sealed class GoogleSchedulerController : ControllerBase
    {
        private readonly IGoogleCalendarService _calendar;
        private readonly IGoogleEmailService _email;
        private readonly ILogger<GoogleSchedulerController> _logger;

        public GoogleSchedulerController(
            IGoogleCalendarService calendar,
            IGoogleEmailService email,
            ILogger<GoogleSchedulerController> logger)
        {
            _calendar = calendar;
            _email = email;
            _logger = logger;
        }

        /// <summary>Gets one event from the system Google Calendar.</summary>
        [HttpGet("{eventId}")]
        [ProducesResponseType<CalendarEventResponse>(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<CalendarEventResponse>> Get(
            string eventId,
            CancellationToken cancellationToken)
        {
            try
            {
                return Ok(await _calendar.GetAsync(eventId, cancellationToken));
            }
            catch (GoogleApiException exception)
            {
                return GoogleFailure(exception);
            }
        }

        /// <summary>Creates a timed event in the primary Google Calendar.</summary>
        [HttpPost]
        [ProducesResponseType<CalendarEventResponse>(StatusCodes.Status201Created)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
        public async Task<ActionResult<CalendarEventResponse>> Create(
            [FromBody] CreateCalendarEventRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                var created = await _calendar.CreateAsync(request, cancellationToken);
                return CreatedAtAction(nameof(Get), new { eventId = created.Id }, created);
            }
            catch (ArgumentException exception)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid calendar event.",
                    Detail = exception.Message
                });
            }
            catch (CalendarEventConflictException exception)
            {
                return Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Calendar event conflicts with an existing event.",
                    Detail = exception.Message
                });
            }
            catch (GoogleApiException exception)
            {
                return GoogleFailure(exception);
            }
        }

        /// <summary>Creates a calendar event and then sends its notification email.</summary>
        [HttpPost("with-notification")]
        [ProducesResponseType<ScheduleWithNotificationResponse>(StatusCodes.Status201Created)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
        public async Task<ActionResult<ScheduleWithNotificationResponse>> CreateWithNotification(
            [FromBody] ScheduleWithNotificationRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                _email.Validate(request.Notification);
            }
            catch (ArgumentException exception)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid notification email.",
                    Detail = exception.Message
                });
            }

            CalendarEventResponse created;
            try
            {
                created = await _calendar.CreateAsync(request.Event, cancellationToken);
            }
            catch (ArgumentException exception)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid calendar event.",
                    Detail = exception.Message
                });
            }
            catch (CalendarEventConflictException exception)
            {
                return Conflict(new ProblemDetails
                {
                    Status = StatusCodes.Status409Conflict,
                    Title = "Calendar event conflicts with an existing event.",
                    Detail = exception.Message
                });
            }
            catch (GoogleApiException exception)
            {
                return GoogleFailure(exception);
            }

            try
            {
                var sent = await _email.SendAsync(request.Notification, cancellationToken);
                var response = new ScheduleWithNotificationResponse(created, sent.MessageId);
                return CreatedAtAction(nameof(Get), new { eventId = created.Id }, response);
            }
            catch (GoogleApiException exception)
            {
                _logger.LogWarning(
                    "Calendar event {EventId} was created, but Gmail failed with status {StatusCode}.",
                    created.Id,
                    exception.HttpStatusCode);

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status502BadGateway,
                    Title = "Event scheduled, but notification email failed.",
                    Detail = "The event exists in Google Calendar. Retry the email separately; do not recreate the event."
                };
                problem.Extensions["eventId"] = created.Id;
                problem.Extensions["event"] = created;
                return StatusCode(StatusCodes.Status502BadGateway, problem);
            }
            catch (GoogleIntegrationNotConnectedException)
            {
                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Event scheduled, but notification email could not be sent.",
                    Detail = "The event exists in Google Calendar. Connect Gmail and retry the email separately."
                };
                problem.Extensions["eventId"] = created.Id;
                problem.Extensions["event"] = created;
                return StatusCode(StatusCodes.Status503ServiceUnavailable, problem);
            }
            catch (GoogleIntegrationConfigurationException)
            {
                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Event scheduled, but notification email could not be sent.",
                    Detail = "The event exists in Google Calendar. Correct the Google integration configuration and retry the email separately."
                };
                problem.Extensions["eventId"] = created.Id;
                problem.Extensions["event"] = created;
                return StatusCode(StatusCodes.Status503ServiceUnavailable, problem);
            }
        }

        /// <summary>Updates event details or reschedules an existing event.</summary>
        [HttpPatch("{eventId}")]
        [ProducesResponseType<CalendarEventResponse>(StatusCodes.Status200OK)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<ActionResult<CalendarEventResponse>> Update(
            string eventId,
            [FromBody] UpdateCalendarEventRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                return Ok(await _calendar.UpdateAsync(eventId, request, cancellationToken));
            }
            catch (ArgumentException exception)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid calendar event update.",
                    Detail = exception.Message
                });
            }
            catch (GoogleApiException exception)
            {
                return GoogleFailure(exception);
            }
        }

        /// <summary>Deletes an event from the primary Google Calendar.</summary>
        [HttpDelete("{eventId}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Delete(
            string eventId,
            CancellationToken cancellationToken)
        {
            try
            {
                await _calendar.DeleteAsync(eventId, cancellationToken);
                return NoContent();
            }
            catch (GoogleApiException exception)
            {
                return GoogleFailure(exception);
            }
        }

        private ObjectResult GoogleFailure(GoogleApiException exception)
        {
            var statusCode = exception.HttpStatusCode == System.Net.HttpStatusCode.NotFound
                ? StatusCodes.Status404NotFound
                : StatusCodes.Status502BadGateway;
            var title = statusCode == StatusCodes.Status404NotFound
                ? "Calendar event was not found."
                : "Google Calendar request failed.";

            _logger.LogWarning(
                "Google Calendar API request failed with status {StatusCode}.",
                exception.HttpStatusCode);

            return Problem(
                statusCode: statusCode,
                title: title,
                detail: statusCode == StatusCodes.Status404NotFound
                    ? "The requested event does not exist in the primary calendar."
                    : "Check the Google integration and retry the request.");
        }
    }
}
