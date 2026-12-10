namespace cems_api.Models
{
    public class Equipment
    {
        public int EquipmentId { get; set; }
        public int DepartmentId { get; set; }
        public int CategoryId { get; set; }
        public string? Location { get; set; }
        public string AssetCode { get; set; } = string.Empty;
        public string? StaffAssetTag { get; set; }
        public string EquipmentName { get; set; } = string.Empty;
        public string? Brand { get; set; }
        public string? Model { get; set; }
        public string? SerialNumber { get; set; }
        public DateOnly AssetDate { get; set; }
        public decimal AcquisitionCost { get; set; }
        public string Condition { get; set; } = "Good";
        public string AvailabilityStatus { get; set; } = "Available";
        public int? UsefulLifeYears { get; set; }
        public decimal? ResidualValue { get; set; }
        public string? WarrantyCoverage { get; set; }
        public string? DeliveryReference { get; set; }
        public DateOnly? WarrantyExpiry { get; set; }
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }
        public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
        public DateTime? UpdatedAt { get; set; }

        // ── Navigation properties ────────────────────────────
        public Department? Department { get; set; }
        public EquipmentCategory? Category { get; set; }
    }
}
