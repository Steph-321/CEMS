namespace cems_api.Models
{
    /// <summary>
    /// Reusable checklist item definitions.
    /// Scope is the four-level priority:
    ///   Level 1: DepartmentId set + CategoryId set (most specific)
    ///   Level 2: DepartmentId set + CategoryId null (dept general)
    ///   Level 3: DepartmentId null + CategoryId set (category general)
    ///   Level 4: DepartmentId null + CategoryId null (universal fallback)
    /// The backend selects the highest level with at least one active item
    /// and uses that level exclusively — items are never merged across levels.
    /// </summary>
    public class InspectionChecklistTemplate
    {
        public int TemplateItemId { get; set; }

        /// <summary>NULL = applies to all equipment categories.</summary>
        public int? CategoryId { get; set; }

        /// <summary>NULL = applies to all departments.</summary>
        public int? DepartmentId { get; set; }

        public string ItemLabel { get; set; } = string.Empty;

        public string? Description { get; set; }

        /// <summary>false = excluded from new inspections. Snapshots are unaffected.</summary>
        public bool IsActive { get; set; } = true;

        public int SortOrder { get; set; }

        // ── Navigation properties ────────────────────────────
        public EquipmentCategory? Category { get; set; }
        public Department? Department { get; set; }
    }
}
