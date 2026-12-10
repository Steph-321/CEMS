namespace cems_api.Models
{
    public sealed class PendingEmailVerification
    {
        public Guid Id { get; set; }
        public int? UserId { get; set; }
        public string Email { get; set; } = string.Empty;
        public string ProtectedOtp { get; set; } = string.Empty;
        public DateTime ExpiresAt { get; set; }
        public DateTime? VerifiedAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime LastSentAt { get; set; }
        public int SendCount { get; set; }
        public int FailedAttempts { get; set; }
        public int CreatedByUserId { get; set; }
    }
}
