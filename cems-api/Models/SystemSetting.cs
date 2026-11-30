namespace cems_api.Models
{
    /// <summary>
    /// Key-value store for configurable system parameters (org name, reminder days, etc.).
    /// Allows setting changes without code deployments or schema migrations.
    /// </summary>
    public class SystemSetting
    {
        public int SettingId { get; set; }

        public string SettingKey { get; set; } = string.Empty;

        public string? SettingValue { get; set; }

        public string? Description { get; set; }

        public DateTime? UpdatedAt { get; set; }

        /// <summary>SET NULL when the last-updating user is deleted.</summary>
        public int? UpdatedByUserId { get; set; }
    }
}
