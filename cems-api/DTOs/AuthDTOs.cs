namespace cems_api.DTOs
{
    // ── Request bodies ───────────────────────────────────────

    public class LoginRequest
    {
        public string UsernameOrEmail { get; set; } = string.Empty;
        public string Password        { get; set; } = string.Empty;
    }

    public class RegisterRequest
    {
        public string  FullName     { get; set; } = string.Empty;
        public string  Username     { get; set; } = string.Empty;
        public string  Email        { get; set; } = string.Empty;
        public string  Password     { get; set; } = string.Empty;

        /// <summary>
        /// Role for the new account.
        /// SuperAdmin (RoleId 1) cannot be assigned here — use 'dotnet run -- init-admin'.
        /// Administrator = 2, Staff = 3.
        /// </summary>
        public int     RoleId       { get; set; } = 3; // Default: Staff

        /// <summary>Required for Administrator and Staff. Must be an active department.</summary>
        public int?    DepartmentId { get; set; }
    }

    // ── Response bodies ──────────────────────────────────────

    public class LoginResponse
    {
        public string Token        { get; set; } = string.Empty;
        public string FullName     { get; set; } = string.Empty;
        public string Username     { get; set; } = string.Empty;
        public string Email        { get; set; } = string.Empty;
        public string Role         { get; set; } = string.Empty;
        public int    UserId       { get; set; }
        public int?   DepartmentId { get; set; }
    }
}
