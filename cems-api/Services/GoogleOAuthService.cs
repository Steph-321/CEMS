using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Auth.OAuth2.Requests;
using Google.Apis.Auth.OAuth2.Responses;
using Google.Apis.Util.Store;

namespace cems_api.Services
{
    public sealed class GoogleOAuthService : IGoogleOAuthService
    {
        public const string SystemAccountId = "cems-system";

        private readonly IConfiguration _configuration;
        private readonly GoogleAuthorizationCodeFlow _flow;
        private readonly IHostEnvironment _environment;

        public GoogleOAuthService(
            IConfiguration configuration,
            GoogleAuthorizationCodeFlow flow,
            IHostEnvironment environment)
        {
            _configuration = configuration;
            _flow = flow;
            _environment = environment;
        }

        public string CreateAuthorizationUrl(string state)
        {
            EnsureConfigured();

            var request = (GoogleAuthorizationCodeRequestUrl)
                _flow.CreateAuthorizationCodeRequest(GetRedirectUri());
            request.AccessType = "offline";
            request.Prompt = "consent";
            request.State = state;
            return request.Build().ToString();
        }

        public async Task ExchangeCodeAsync(string code, CancellationToken cancellationToken)
        {
            EnsureConfigured();

            var previousToken = await _flow.LoadTokenAsync(SystemAccountId, cancellationToken);
            var token = await _flow.ExchangeCodeForTokenAsync(
                SystemAccountId,
                code,
                GetRedirectUri(),
                cancellationToken);

            if (string.IsNullOrWhiteSpace(token.RefreshToken) &&
                !string.IsNullOrWhiteSpace(previousToken?.RefreshToken))
            {
                token.RefreshToken = previousToken.RefreshToken;
            }

            if (string.IsNullOrWhiteSpace(token.RefreshToken))
                throw new InvalidOperationException(
                    "Google did not return a refresh token. Revoke the existing CEMS grant and authorize again.");

            await _flow.DataStore.StoreAsync(SystemAccountId, token);
        }

        public async Task<bool> IsConnectedAsync(CancellationToken cancellationToken)
        {
            var token = await _flow.LoadTokenAsync(SystemAccountId, cancellationToken);
            return !string.IsNullOrWhiteSpace(token?.RefreshToken);
        }

        public async Task<UserCredential> GetCredentialAsync(CancellationToken cancellationToken)
        {
            EnsureConfigured();

            var token = await _flow.LoadTokenAsync(SystemAccountId, cancellationToken);
            if (string.IsNullOrWhiteSpace(token?.RefreshToken))
                throw new GoogleIntegrationNotConnectedException();

            var credential = new UserCredential(_flow, SystemAccountId, token);
            await credential.GetAccessTokenForRequestAsync(string.Empty, cancellationToken);
            return credential;
        }

        private string GetRedirectUri()
        {
            var configuredUri = _configuration["GOOGLE_REDIRECT_URI"];
            if (!string.IsNullOrWhiteSpace(configuredUri))
                return configuredUri;
            if (_environment.IsDevelopment())
                return "http://localhost:5000/signin-google";

            throw new GoogleIntegrationConfigurationException(
                "GOOGLE_REDIRECT_URI must be configured outside local development.");
        }

        private void EnsureConfigured()
        {
            if (string.IsNullOrWhiteSpace(_configuration["GOOGLE_CLIENT_ID"]) ||
                string.IsNullOrWhiteSpace(_configuration["GOOGLE_CLIENT_SECRET"]))
            {
                throw new GoogleIntegrationConfigurationException(
                    "Google OAuth client credentials are missing. For local development, set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET with dotnet user-secrets. A Google API key cannot authenticate Gmail or Calendar.");
            }
        }
    }

    public sealed class GoogleIntegrationConfigurationException(string message) : Exception(message)
    {
    }

    public sealed class GoogleIntegrationNotConnectedException()
        : Exception("The Google integration has not been authorized.");
}
