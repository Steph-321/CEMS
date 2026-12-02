using System.ComponentModel.DataAnnotations;

namespace cems_api.DTOs
{
    // ── Request bodies ───────────────────────────────────────

    /// <summary>Fields an administrator may set when registering or editing equipment.</summary>
    public class EquipmentInput
    {
        /// <summary>Ignored for Administrators: their own department is always used.</summary>
        public int DepartmentId { get; set; }
        [Range(1, int.MaxValue, ErrorMessage = "Select a category.")]
        public int CategoryId { get; set; }
        [Required, MaxLength(120)]
        public string EquipmentName { get; set; } = string.Empty;
        [MaxLength(80)]  public string? Brand { get; set; }
        [MaxLength(100)] public string? Model { get; set; }
        [MaxLength(100)] public string? SerialNumber { get; set; }
        [MaxLength(60)]  public string? StaffAssetTag { get; set; }
        [MaxLength(150)] public string? Location { get; set; }
        public DateOnly AssetDate { get; set; }
        [Range(0, 9_999_999_999.99)]
        public decimal AcquisitionCost { get; set; }
        [Required] public string Condition { get; set; } = "Good";
        [Required] public string AvailabilityStatus { get; set; } = "Available";
        [Range(1, 100)] public int? UsefulLifeYears { get; set; }
        [Range(0, 9_999_999_999.99)] public decimal? ResidualValue { get; set; }
        [MaxLength(60)] public string? WarrantyCoverage { get; set; }
        public DateOnly? WarrantyExpiry { get; set; }
        [MaxLength(60)] public string? DeliveryReference { get; set; }
    }

    /// <summary>
    /// Several identical units from one delivery. Shared details are entered once;
    /// each entry in SerialNumbers becomes one asset (blank = serial added later).
    /// </summary>
    public class BulkEquipmentRequest
    {
        [Required]
        public EquipmentInput Details { get; set; } = new();

        [MinLength(1, ErrorMessage = "Add at least one unit.")]
        [MaxLength(EquipmentLimits.MaxBulkUnits, ErrorMessage = "A delivery can have at most 200 units per save.")]
        public List<string?> SerialNumbers { get; set; } = new();
    }

    /// <summary>Rows from an uploaded spreadsheet; each row is one asset and may differ from the others.</summary>
    public class EquipmentImportRequest
    {
        [MinLength(1, ErrorMessage = "The file has no rows to import.")]
        [MaxLength(EquipmentLimits.MaxBulkUnits, ErrorMessage = "Import at most 200 rows per file.")]
        public List<EquipmentInput> Items { get; set; } = new();
    }

    public static class EquipmentLimits
    {
        public const int MaxBulkUnits = 200;
    }

    // ── Response bodies ──────────────────────────────────────

    public class EquipmentDto
    {
        public int EquipmentId { get; set; }
        public string AssetCode { get; set; } = string.Empty;
        public string? StaffAssetTag { get; set; }
        public string EquipmentName { get; set; } = string.Empty;
        public string? Brand { get; set; }
        public string? Model { get; set; }
        public string? SerialNumber { get; set; }
        public int CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public int DepartmentId { get; set; }
        public string DepartmentCode { get; set; } = string.Empty;
        public string? Location { get; set; }
        public DateOnly AssetDate { get; set; }
        public decimal AcquisitionCost { get; set; }
        public string Condition { get; set; } = string.Empty;
        public string AvailabilityStatus { get; set; } = string.Empty;
        public int? UsefulLifeYears { get; set; }
        public decimal? ResidualValue { get; set; }
        public string? WarrantyCoverage { get; set; }
        public DateOnly? WarrantyExpiry { get; set; }
        public string? DeliveryReference { get; set; }
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }
        public DateTime CreatedAt { get; set; }
        public DateTime? UpdatedAt { get; set; }
    }

    public class CategoryDto
    {
        public int CategoryId { get; set; }
        public string CategoryName { get; set; } = string.Empty;
        public string? Description { get; set; }
        public bool IsArchived { get; set; }
        public int EquipmentCount { get; set; }
    }

    public class CategoryInput
    {
        [Required, MaxLength(100)] public string CategoryName { get; set; } = string.Empty;
        [MaxLength(255)] public string? Description { get; set; }
    }

    public class DepartmentDto
    {
        public int DepartmentId { get; set; }
        public string Code { get; set; } = string.Empty;
        public string Name { get; set; } = string.Empty;
        public string? DepartmentHead { get; set; }
        public string? ContactEmail { get; set; }
        public bool IsActive { get; set; }
        public bool IsArchived { get; set; }
    }

    public class DepartmentInput
    {
        [Required, MaxLength(30)]  public string Code { get; set; } = string.Empty;
        [Required, MaxLength(150)] public string Name { get; set; } = string.Empty;
        [MaxLength(255)] public string? DepartmentHead { get; set; }
        [MaxLength(150), EmailAddress] public string? ContactEmail { get; set; }
        public bool IsActive { get; set; } = true;
    }
}
