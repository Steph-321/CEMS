namespace cems_api.Models
{
    public class DepreciationRecord
    {
        public int DepreciationId { get; set; }

        public int EquipmentId { get; set; }

        public int FiscalYear { get; set; }

        /// <summary>Straight-Line, Declining Balance</summary>
        public string? DepreciationMethod { get; set; }

        public decimal? OpeningBookValue { get; set; }

        public decimal? DepreciationAmount { get; set; }

        public decimal? AccumulatedDepreciation { get; set; }

        public decimal? ClosingBookValue { get; set; }

        public DateTime? CalculatedAt { get; set; }
    }
}
