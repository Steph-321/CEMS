namespace cems_api.Models
{
    public class EquipmentCategory
    {
        public int CategoryId { get; set; }

        public string CategoryName { get; set; } = string.Empty;

        public string? Description { get; set; }

        /// <summary>false = archived. Cannot archive while non-retired equipment uses this category.</summary>
        public bool IsActive { get; set; } = true;
    }
}
