namespace cems_api.Models
{
    public sealed class GoogleOAuthToken
    {
        public string Id { get; set; } = string.Empty;

        public string ProtectedToken { get; set; } = string.Empty;

        public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    }
}
