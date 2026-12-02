using Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using cems_api.Constants;
using cems_api.DTOs;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    [Route("api/notifications")]
    public sealed class GoogleNotificationController : ControllerBase
    {
        private readonly IGoogleEmailService _email;
        private readonly ILogger<GoogleNotificationController> _logger;

        public GoogleNotificationController(
            IGoogleEmailService email,
            ILogger<GoogleNotificationController> logger)
        {
            _email = email;
            _logger = logger;
        }

        /// <summary>Sends a plain-text notification through the connected Gmail account.</summary>
        [HttpPost("email")]
        [ProducesResponseType<SendEmailResponse>(StatusCodes.Status200OK)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
        public async Task<ActionResult<SendEmailResponse>> SendEmail(
            [FromBody] SendEmailRequest request,
            CancellationToken cancellationToken)
        {
            try
            {
                return Ok(await _email.SendAsync(request, cancellationToken));
            }
            catch (ArgumentException exception)
            {
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid email request.",
                    Detail = exception.Message
                });
            }
            catch (GoogleIntegrationNotConnectedException)
            {
                return Problem(
                    statusCode: StatusCodes.Status503ServiceUnavailable,
                    title: "Google account is not connected.",
                    detail: "A Super Admin must complete Google authorization before sending email.");
            }
            catch (GoogleApiException exception)
            {
                _logger.LogWarning(
                    "Gmail API request failed with status {StatusCode}.",
                    exception.HttpStatusCode);
                return Problem(
                    statusCode: StatusCodes.Status502BadGateway,
                    title: "Gmail could not send the notification.",
                    detail: "Check the Google integration and retry the request.");
            }
        }
    }
}
