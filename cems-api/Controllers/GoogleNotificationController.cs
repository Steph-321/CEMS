using Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    // SuperAdmin only: the connected Gmail account belongs to the institution, so department Administrators
    // must not be able to send arbitrary mail from it. Every send is written to the activity log.
    [Authorize(Roles = Roles.SuperAdmin)]
    [Route("api/notifications")]
    public sealed class GoogleNotificationController : ApiControllerBase
    {
        private readonly IGoogleEmailService _email;
        private readonly ILogger<GoogleNotificationController> _logger;

        public GoogleNotificationController(
            CemsDbContext db,
            IGoogleEmailService email,
            ILogger<GoogleNotificationController> logger) : base(db)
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
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            try
            {
                var sent = await _email.SendAsync(request, cancellationToken);
                LogActivity(caller.UserId, "Email Sent", $"Email \"{request.Subject}\" was sent to {request.To} through the connected Google account.");
                await Db.SaveChangesAsync(CancellationToken.None);
                return Ok(sent);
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
