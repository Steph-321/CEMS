namespace cems_api.Models
{
    public sealed class PasswordResetRequest
    {
        public Guid Id { get; set; }
        public int? UserId { get; set; }
        public string Email { get; set; } = string.Empty;
        public string OtpHash { get; set; } = string.Empty;
        public DateTime OtpExpiresAtUtc { get; set; }
        public int FailedAttempts { get; set; }
        public string Status { get; set; } = "AwaitingOtp";
        public DateTime CreatedAtUtc { get; set; }
        public DateTime? VerifiedAtUtc { get; set; }
        public DateTime? CompletedAtUtc { get; set; }
    }
}
