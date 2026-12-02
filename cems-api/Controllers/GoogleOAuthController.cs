using System.Security.Cryptography;
using System.Text.Json;
using Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Mvc;
using cems_api.Constants;
using cems_api.DTOs;
using cems_api.Services;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/google")]
    public sealed class GoogleOAuthController : ControllerBase
    {
        private readonly IGoogleOAuthService _oauth;
        private readonly IGoogleOAuthStateStore _stateStore;
        private readonly IDataProtector _stateProtector;
        private readonly ILogger<GoogleOAuthController> _logger;

        public GoogleOAuthController(
            IGoogleOAuthService oauth,
            IGoogleOAuthStateStore stateStore,
            IDataProtectionProvider protectionProvider,
            ILogger<GoogleOAuthController> logger)
        {
            _oauth = oauth;
            _stateStore = stateStore;
            _stateProtector = protectionProvider.CreateProtector("CEMS.GoogleOAuthState.v1");
            _logger = logger;
        }

        /// <summary>Starts the server-side Google OAuth consent flow.</summary>
        [Authorize(Roles = Roles.SuperAdmin)]
        [HttpGet("authorization-url")]
        [ProducesResponseType<GoogleAuthorizationUrlResponse>(StatusCodes.Status200OK)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable)]
        public async Task<ActionResult<GoogleAuthorizationUrlResponse>> GetAuthorizationUrl(
            CancellationToken cancellationToken)
        {
            try
            {
                var envelope = new OAuthStateEnvelope(
                    Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),
                    DateTimeOffset.UtcNow.AddMinutes(10));
                var protectedState = _stateProtector.Protect(JsonSerializer.Serialize(envelope));
                var authorizationUrl = _oauth.CreateAuthorizationUrl(protectedState);
                await _stateStore.SaveAsync(
                    protectedState,
                    envelope.ExpiresAt,
                    cancellationToken);

                return Ok(new GoogleAuthorizationUrlResponse(authorizationUrl));
            }
            catch (GoogleIntegrationConfigurationException exception)
            {
                return Problem(
                    statusCode: StatusCodes.Status503ServiceUnavailable,
                    title: "Google integration is not configured",
                    detail: exception.Message);
            }
        }

        /// <summary>Completes Google OAuth and securely persists the system account tokens.</summary>
        [AllowAnonymous]
        [HttpGet("/signin-google")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest)]
        [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway)]
        public async Task<IActionResult> SignIn(
            [FromQuery] string? code,
            [FromQuery] string? state,
            [FromQuery] string? error,
            CancellationToken cancellationToken)
        {
            if (!await IsValidAndConsumeStateAsync(state, cancellationToken))
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Invalid or expired OAuth state."
                });

            if (!string.IsNullOrEmpty(error))
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Google authorization was not completed."
                });

            if (string.IsNullOrWhiteSpace(code))
                return BadRequest(new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = "Google authorization code is required."
                });

            try
            {
                await _oauth.ExchangeCodeAsync(code, cancellationToken);
                return Content(
                    "Google account connected successfully. You may close this window.",
                    "text/plain");
            }
            catch (GoogleApiException exception)
            {
                _logger.LogWarning(
                    "Google OAuth token exchange failed with status {StatusCode}.",
                    exception.HttpStatusCode);
                return Problem(
                    statusCode: StatusCodes.Status502BadGateway,
                    title: "Google authorization could not be completed.",
                    detail: "The authorization code could not be exchanged. Start the consent flow again.");
            }
            catch (GoogleIntegrationConfigurationException exception)
            {
                return Problem(
                    statusCode: StatusCodes.Status503ServiceUnavailable,
                    title: "Google integration is not configured",
                    detail: exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                return Problem(
                    statusCode: StatusCodes.Status502BadGateway,
                    title: "Google did not provide a usable offline grant.",
                    detail: exception.Message);
            }
        }

        /// <summary>Returns the connection state of the system Google account.</summary>
        [Authorize(Roles = Roles.SuperAdmin)]
        [HttpGet("status")]
        [ProducesResponseType<GoogleConnectionStatusResponse>(StatusCodes.Status200OK)]
        public async Task<ActionResult<GoogleConnectionStatusResponse>> GetStatus(
            CancellationToken cancellationToken)
        {
            return Ok(new GoogleConnectionStatusResponse(
                await _oauth.IsConnectedAsync(cancellationToken)));
        }

        private async Task<bool> IsValidAndConsumeStateAsync(
            string? state,
            CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(state))
                return false;

            try
            {
                var json = _stateProtector.Unprotect(state);
                var envelope = JsonSerializer.Deserialize<OAuthStateEnvelope>(json);
                return envelope is not null &&
                    envelope.ExpiresAt > DateTimeOffset.UtcNow &&
                    Convert.FromBase64String(envelope.Nonce).Length == 32 &&
                    await _stateStore.ConsumeAsync(state, cancellationToken);
            }
            catch (CryptographicException)
            {
                return false;
            }
            catch (JsonException)
            {
                return false;
            }
            catch (FormatException)
            {
                return false;
            }
        }

        private sealed record OAuthStateEnvelope(string Nonce, DateTimeOffset ExpiresAt);
    }
}
