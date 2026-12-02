namespace cems_api.Models
{
    public class EquipmentCategory
    {
        public int CategoryId { get; set; }

        public string CategoryName { get; set; } = string.Empty;

        public string? Description { get; set; }

        /// <summary>Archived instead of deleted. Cannot archive while non-archived equipment uses this category.</summary>
        public bool IsArchived { get; set; }
        public DateTime? ArchivedAt { get; set; }
    }
}
