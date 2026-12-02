namespace cems_api.Models
{
    public class Equipment
    {
        public int EquipmentId { get; set; }
        public int DepartmentId { get; set; }
        public int CategoryId { get; set; }
        /// <summary>Room / lab name, e.g. "Computer Laboratory 1". Picked from a list in the UI.</summary>
        public string? Location { get; set; }
        public string AssetCode { get; set; } = string.Empty;
        /// <summary>Institutional property tag attached by staff.</summary>
        public string? StaffAssetTag { get; set; }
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
        /// <summary>Salvage value at end of useful life. Required for depreciation.</summary>
        public decimal? ResidualValue { get; set; }
        public string? WarrantyCoverage { get; set; }
        /// <summary>Delivery receipt / PO number. Groups units received in the same bulk delivery.</summary>
        public string? DeliveryReference { get; set; }
        /// <summary>Warranty status (Active/Expired) is computed from this date, not stored.</summary>
        public DateOnly? WarrantyExpiry { get; set; }
        /// <summary>Archived instead of deleted. Records are never deleted (see CemsDbContext.SaveChanges).</summary>
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        // ── Navigation properties ────────────────────────────
        public Department? Department { get; set; }
        public EquipmentCategory? Category { get; set; }
    }
}
