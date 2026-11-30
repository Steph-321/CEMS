namespace cems_api.Models
{
    public class RetirementAssessment
    {
        public int AssessmentId { get; set; }

        public int EquipmentId { get; set; }

        /// <summary>SET NULL when the assessing user is deleted.</summary>
        public int? AssessedByUserId { get; set; }

        public string ReportingPeriod { get; set; } = string.Empty;

        public decimal PurchaseCost { get; set; }

        public decimal CumulativeRepairCost { get; set; }

        /// <summary>Stored as a fraction: 0.5444 means 54.44%.</summary>
        public decimal RepairRatio { get; set; }

        public string? Recommendation { get; set; }

        /// <summary>Pending, Review, Approve Retirement, Keep</summary>
        public string? DecisionStatus { get; set; }

        public DateTime AssessedAt { get; set; } = DateTime.UtcNow;

        public string? Notes { get; set; }
    }
}
