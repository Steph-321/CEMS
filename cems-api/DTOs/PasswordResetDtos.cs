using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    public sealed class StartPasswordResetRequest
    {
        [Required, EmailAddress, MaxLength(150)]
        public string Email { get; set; } = string.Empty;
    }

    public sealed class VerifyPasswordResetOtpRequest
    {
        [Required]
        public Guid RequestId { get; set; }

        [Required, StringLength(6, MinimumLength = 6)]
        public string Code { get; set; } = string.Empty;
    }

    public sealed record PasswordResetChallengeResponse(
        Guid RequestId,
        DateTime ExpiresAtUtc,
        DateTime ResendAvailableAtUtc,
        string Message);
}
