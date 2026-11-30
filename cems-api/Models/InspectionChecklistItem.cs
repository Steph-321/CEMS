namespace cems_api.Models
{
    /// <summary>
    /// Per-inspection snapshot of one checklist item and its recorded result.
    /// Written once at inspection submission time. Never updated afterward.
    /// ItemLabel is copied from the template so historical accuracy is preserved
    /// even if the template is later renamed or deleted.
    /// </summary>
    public class InspectionChecklistItem
    {
        public int ChecklistItemId { get; set; }

        public int InspectionId { get; set; }

        /// <summary>SET NULL if the template item is deleted; snapshot is preserved.</summary>
        public int? TemplateItemId { get; set; }

        /// <summary>Copied from InspectionChecklistTemplate.ItemLabel at snapshot time.</summary>
        public string ItemLabel { get; set; } = string.Empty;

        /// <summary>Pass, Fail, N/A</summary>
        public string Result { get; set; } = string.Empty;

        public string? Notes { get; set; }
    }
}
