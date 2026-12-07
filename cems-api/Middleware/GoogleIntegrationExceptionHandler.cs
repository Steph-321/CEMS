using Google;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using System.Net.Http;
using cems_api.Services;

namespace cems_api.Middleware
{
    internal sealed class GoogleIntegrationExceptionHandler(
        ILogger<GoogleIntegrationExceptionHandler> logger) : IExceptionHandler
    {
        public async ValueTask<bool> TryHandleAsync(
            HttpContext httpContext,
            Exception exception,
            CancellationToken cancellationToken)
        {
            var (statusCode, title, detail) = exception switch
            {
                GoogleIntegrationConfigurationException =>
                    (StatusCodes.Status503ServiceUnavailable,
                     "Google integration is not configured.",
                     "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in API configuration, then restart the API. For local development, use dotnet user-secrets from the cems-api directory. The local redirect URI defaults to http://localhost:5000/signin-google."),
                GoogleIntegrationNotConnectedException =>
                    (StatusCodes.Status503ServiceUnavailable,
                     "Google account is not connected.",
                     "A Super Admin must complete Google authorization before using this service."),
                CalendarEventConflictException =>
                    (StatusCodes.Status409Conflict,
                     "Calendar event conflicts with an existing event.",
                     exception.Message),
                ArgumentException =>
                    (StatusCodes.Status400BadRequest,
                     "Invalid request.",
                     exception.Message),
                GoogleApiException =>
                    (StatusCodes.Status502BadGateway,
                     "Google API request failed.",
                     "Check the Google integration and retry the request."),
                HttpRequestException =>
                    (StatusCodes.Status502BadGateway,
                     "Google API request failed.",
                     "Check the Google integration and retry the request."),
                _ => (0, string.Empty, string.Empty)
            };

            if (statusCode == 0)
                return false;

            logger.LogWarning(
                "Handled Google integration request failure with status {StatusCode}: {Title}",
                statusCode,
                title);

            httpContext.Response.StatusCode = statusCode;
            await httpContext.Response.WriteAsJsonAsync(new ProblemDetails
            {
                Status = statusCode,
                Title = title,
                Detail = detail,
                Instance = httpContext.Request.Path
            }, cancellationToken);
            return true;
        }
    }
}
