namespace cems_api.Models
{
    public class Users
    {
        public int UserId { get; set; }

        public int RoleId { get; set; }

        /// <summary>
        /// NULL for SuperAdmin only.
        /// Administrator and Staff must have a DepartmentId.
        /// Enforced in the service layer.
        /// </summary>
        public int? DepartmentId { get; set; }

        public string FullName { get; set; } = string.Empty;

        public string Username { get; set; } = string.Empty;

        public string Email { get; set; } = string.Empty;

        public DateTime? EmailVerifiedAt { get; set; }

        public string PasswordHash { get; set; } = string.Empty;

        public string AccountStatus { get; set; } = "Active";
        /// <summary>true for admin-created accounts with a temporary password; cleared after the first password change.</summary>
        public bool MustChangePassword { get; set; }

        public DateTime? TemporaryPasswordExpiresAtUtc { get; set; }

        public DateTime? LastLogin { get; set; }

        /// <summary>Stored file name of the profile picture (the image is in the uploads folder, see FileStorage). Null = initials.</summary>
        public string? ProfilePhoto { get; set; }

        /// <summary>
        /// Copied into every login token. Raising it (logout, password change or reset, deactivation, role or
        /// department change) makes every token issued before that moment invalid, even if someone copied it.
        /// </summary>
        public int TokenVersion { get; set; }

        /// <summary>Wrong passwords in a row; reset by a successful sign-in.</summary>
        public int FailedLoginCount { get; set; }

        /// <summary>While this is in the future the account cannot sign in (set after too many wrong passwords).</summary>
        public DateTime? LockoutEndUtc { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

        /// <summary>
        /// Who created this account. NULL for seeded and CLI-initialised accounts.
        /// Self-referencing FK — SET NULL on creator deletion.
        /// </summary>
        public int? CreatedByUserId { get; set; }

        // ── Navigation properties ────────────────────────────
        public Role? Role { get; set; }
        public Department? Department { get; set; }
        /// <summary>The account that created this one (null for init-admin accounts).</summary>
        public Users? CreatedBy { get; set; }
    }
}
