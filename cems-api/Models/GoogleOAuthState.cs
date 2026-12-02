namespace cems_api.Models
{
    public sealed class GoogleOAuthState
    {
        public string StateHash { get; set; } = string.Empty;

        public DateTimeOffset ExpiresAt { get; set; }
    }
}
