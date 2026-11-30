namespace cems_api.Models
{
    public class CampusLocation
    {
        public int LocationId { get; set; }

        public int DepartmentId { get; set; }

        public string BuildingName { get; set; } = string.Empty;

        public string RoomNumber { get; set; } = string.Empty;

        public string? Description { get; set; }

        /// <summary>false = archived. Cannot archive while non-retired equipment is assigned here.</summary>
        public bool IsActive { get; set; } = true;

        // ── Navigation properties ────────────────────────────
        public Department? Department { get; set; }
    }
}
