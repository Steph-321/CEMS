using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    public class UserDto
    {
        public int UserId { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string Username { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public DateTime? EmailVerifiedAt { get; set; }
        public string Role { get; set; } = string.Empty;
        public int? DepartmentId { get; set; }
        public string? DepartmentCode { get; set; }
        public string AccountStatus { get; set; } = string.Empty;
        public bool MustChangePassword { get; set; }
        public DateTime? LastLogin { get; set; }
        public DateTime CreatedAt { get; set; }
        public string? CreatedBy { get; set; }
    }

    public class CreateUserRequest
    {
        [Required, MaxLength(120)] public string FullName { get; set; } = string.Empty;
        [Required, MaxLength(59)] public string Username { get; set; } = string.Empty;
        [MaxLength(150)] public string? Email { get; set; }
        public Guid VerificationId { get; set; }
        [Required] public string Role { get; set; } = "Staff";
        public int? DepartmentId { get; set; }
        [Required] public string TemporaryPassword { get; set; } = string.Empty;
    }

    public sealed class StartEmailVerificationRequest
    {
        [Required, MaxLength(150)] public string Email { get; set; } = string.Empty;
    }

    public sealed class VerifyUserEmailRequest
    {
        public string? Code { get; set; }
    }

    public sealed record EmailVerificationChallengeResponse(
        Guid VerificationId,
        string Email,
        DateTime ExpiresAt,
        DateTime ResendAvailableAt);

    public class UpdateUserRequest
    {
        [Required, MaxLength(120)] public string FullName { get; set; } = string.Empty;
        [Required, MaxLength(59)]  public string Username { get; set; } = string.Empty;
        [Required, MaxLength(150), EmailAddress] public string Email { get; set; } = string.Empty;
        /// <summary>SuperAdmin only; ignored for Administrators.</summary>
        public string? Role { get; set; }
        /// <summary>SuperAdmin only; ignored for Administrators.</summary>
        public int? DepartmentId { get; set; }
    }

    public class ResetPasswordRequest
    {
        [Required] public string TemporaryPassword { get; set; } = string.Empty;
    }

    /// <summary>The name POST /api/files returned, or null to remove the picture.</summary>
    public class UpdateProfilePhotoRequest
    {
        [MaxLength(64)] public string? Photo { get; set; }
    }

    public class UpdateProfileRequest
    {
        [Required, MaxLength(120)] public string FullName { get; set; } = string.Empty;
        [Required, MaxLength(150), EmailAddress] public string Email { get; set; } = string.Empty;
        /// <summary>Required only when the email changes, so someone at an unlocked screen cannot take over the account.</summary>
        public string? CurrentPassword { get; set; }
    }

    public class ChangePasswordRequest
    {
        [Required] public string CurrentPassword { get; set; } = string.Empty;
        [Required] public string NewPassword { get; set; } = string.Empty;
    }

    public static class PasswordRules
    {
        public const string Description = "at least 8 characters with a letter and a number";

        public static bool IsStrongEnough(string password) =>
            password.Length >= 8 && password.Any(char.IsLetter) && password.Any(char.IsDigit);
    }
}
