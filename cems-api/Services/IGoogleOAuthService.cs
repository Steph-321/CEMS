using Google.Apis.Auth.OAuth2;

namespace cems_api.Services
{
    public interface IGoogleOAuthService
    {
        string CreateAuthorizationUrl(string state);
        Task ExchangeCodeAsync(string code, CancellationToken cancellationToken);
        Task<bool> IsConnectedAsync(CancellationToken cancellationToken);
        Task<UserCredential> GetCredentialAsync(CancellationToken cancellationToken);
    }
}
