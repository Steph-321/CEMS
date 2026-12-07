namespace cems_api.Models
{
    public sealed class PendingUserRegistration
    {
        public Guid Id { get; set; }
        public string FullName { get; set; } = string.Empty;
        public string Username { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string PasswordHash { get; set; } = string.Empty;
        public string ProtectedOtp { get; set; } = string.Empty;
        public DateTime ExpiresAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime LastSentAt { get; set; }
        public int SendCount { get; set; }
        public int FailedAttempts { get; set; }
        public int RoleId { get; set; }
        public int DepartmentId { get; set; }
        public int CreatedByUserId { get; set; }
    }
}
