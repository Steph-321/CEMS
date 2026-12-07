namespace cems_api.DTOs
{
    // ── Request bodies ───────────────────────────────────────

    public class LoginRequest
    {
        public string UsernameOrEmail { get; set; } = string.Empty;
        public string Password        { get; set; } = string.Empty;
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
        public string? DepartmentCode { get; set; }
        public bool   MustChangePassword { get; set; }
        public string? ProfilePhoto { get; set; }
    }
}
