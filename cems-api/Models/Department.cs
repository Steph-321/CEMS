namespace cems_api.Models
{
    public class Department
    {
        public int DepartmentId { get; set; }

        /// <summary>Short code, e.g. COTE, COED.</summary>
        public string Code { get; set; } = string.Empty;

        public string Name { get; set; } = string.Empty;

        /// <summary>Person name string — not a FK to User.</summary>
        public string? DepartmentHead { get; set; }

        public string? ContactEmail { get; set; }

        /// <summary>false = archived/deactivated.</summary>
        public bool IsActive { get; set; } = true;
        /// <summary>Archived instead of deleted. Separate from IsActive (Active/Inactive).</summary>
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }
    }
}
