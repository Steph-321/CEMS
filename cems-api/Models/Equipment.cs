namespace cems_api.Models
{
    public class Equipment
    {
        public int EquipmentId { get; set; }

        /// <summary>
        /// Direct department ownership for authorisation.
        /// Only updated via an EquipmentTransfer transaction.
        /// </summary>
        public int DepartmentId { get; set; }

        public int CategoryId { get; set; }

        public int LocationId { get; set; }

        public string AssetCode { get; set; } = string.Empty;

        /// <summary>Government / institutional property tag.</summary>
        public string? PropertyNumber { get; set; }

        public string EquipmentName { get; set; } = string.Empty;

        public string? Brand { get; set; }

        public string? Model { get; set; }

        public string? SerialNumber { get; set; }

        public DateOnly AssetDate { get; set; }

        public decimal AcquisitionCost { get; set; }

        /// <summary>Good, Fair, Needs Repair, Unserviceable</summary>
        public string Condition { get; set; } = "Good";

        /// <summary>Available, Under Maintenance, Out of Service, Retired</summary>
        public string AvailabilityStatus { get; set; } = "Available";

        /// <summary>Required for the depreciation schedule.</summary>
        public int? UsefulLifeYears { get; set; }

        public decimal? ResidualValue { get; set; }

        public string? WarrantyCoverage { get; set; }

        public DateOnly? WarrantyExpiry { get; set; }

        public string? WarrantyStatus { get; set; }

        /// <summary>false = active. true = retired (soft delete). Equipment is never hard-deleted.</summary>
        public bool IsRetired { get; set; }

        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        // ── Navigation properties ────────────────────────────
        public Department? Department { get; set; }
        public EquipmentCategory? Category { get; set; }
        public CampusLocation? Location { get; set; }
    }
}
