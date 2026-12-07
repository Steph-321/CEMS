using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Controllers
{
    public class AssessRequest
    {
        [Required] public int EquipmentId { get; set; }
        /// <summary>Keep or Retire.</summary>
        [Required] public string Decision { get; set; } = string.Empty;
        [Required, MaxLength(1000)] public string Notes { get; set; } = string.Empty;
    }

    public class RetirementDecisionRequest
    {
        public bool Approve { get; set; }
        [Required, MaxLength(500)] public string Note { get; set; } = string.Empty;
    }

    /// <summary>
    /// Retirement assessments. Flow:
    /// Administrator assesses an asset → "Keep" (final) or proposes retirement → "Review";
    /// SuperAdmin approves → "Approve Retirement" (equipment becomes Retired) or rejects → "Keep".
    /// Each assessment snapshots the cost figures at the time, so later repairs don't rewrite history.
    /// </summary>
    [ApiController]
    [Route("api/retirement")]
    [Authorize(Roles = $"{Roles.SuperAdmin},{Roles.Administrator}")]
    public class RetirementAssessmentController : ApiControllerBase
    {
        // Same rules as the Financial & Retirement report (src/pages/shared/reports/reportMath.js);
        // the repair-ratio threshold comes from System Settings.
        private static readonly string[] OpenRequestStatuses = { "Unassigned", "Assigned", "In Progress", "For Review" };

        public RetirementAssessmentController(CemsDbContext db) : base(db) { }

        // ── GET /api/retirement ──────────────────────────────
        /// <summary>Assessments plus every non-retired asset with its retirement reasons (candidates).</summary>
        [HttpGet]
        public async Task<IActionResult> Get()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var equipment = Db.Equipment.AsNoTracking().Where(e => caller.IsSuperAdmin || e.DepartmentId == caller.DepartmentId);

            var assessments = await Db.RetirementAssessments.AsNoTracking()
                .Join(equipment, a => a.EquipmentId, e => e.EquipmentId, (a, e) => new { a, e })
                .OrderByDescending(x => x.a.AssessedAt)
                .Select(x => new
                {
                    x.a.AssessmentId,
                    x.a.EquipmentId,
                    x.e.AssetCode,
                    x.e.EquipmentName,
                    DepartmentCode = x.e.Department!.Code,
                    x.e.AvailabilityStatus,
                    x.a.ReportingPeriod,
                    x.a.PurchaseCost,
                    x.a.CumulativeRepairCost,
                    x.a.RepairRatio,
                    x.a.Recommendation,
                    x.a.DecisionStatus,
                    x.a.Notes,
                    x.a.AssessedAt,
                    AssessedBy = Db.Users.Where(u => u.UserId == x.a.AssessedByUserId).Select(u => u.FullName).FirstOrDefault(),
                })
                .ToListAsync();

            var assets = await CandidateRows(equipment.Where(e => !e.IsArchived && e.AvailabilityStatus != "Retired")).ToListAsync();
            var today = DateOnly.FromDateTime(DateTime.Today);
            var threshold = (await GetSettingsAsync()).RepairRatioThreshold;
            var candidates = assets.Select(c => new
            {
                c.EquipmentId, c.AssetCode, c.EquipmentName, c.DepartmentCode, c.Category, c.AssetDate,
                c.AcquisitionCost, c.UsefulLifeYears, c.Condition, c.AvailabilityStatus, c.RepairCost, c.InReview,
                Reasons = Reasons(c.AcquisitionCost, c.RepairCost, c.AssetDate, c.UsefulLifeYears, c.Condition, c.AvailabilityStatus, today, threshold),
            }).OrderByDescending(c => c.Reasons.Count).ThenBy(c => c.AssetCode).ToList();

            return Ok(new { Assessments = assessments, Candidates = candidates });
        }

        // ── POST /api/retirement ─────────────────────────────
        [HttpPost]
        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> Assess([FromBody] AssessRequest body)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (body.Decision is not ("Keep" or "Retire")) return Fail(400, "Decision must be Keep or Retire.");
            if (string.IsNullOrWhiteSpace(body.Notes)) return Fail(400, "Write the reason for your decision.");

            var equipment = await Db.Equipment.FirstOrDefaultAsync(e => e.EquipmentId == body.EquipmentId && !e.IsArchived);
            if (equipment is null || !caller.CanAccessDepartment(equipment.DepartmentId)) return Fail(404, "Equipment not found in your department.");
            if (equipment.AvailabilityStatus == "Retired") return Fail(409, $"{equipment.AssetCode} is already retired.");
            if (await Db.RetirementAssessments.AnyAsync(a => a.EquipmentId == equipment.EquipmentId && a.DecisionStatus == "Review"))
                return Fail(409, $"{equipment.AssetCode} already has a retirement proposal waiting for SuperAdmin approval.");
            if (body.Decision == "Retire")
            {
                var openRequest = await Db.MaintenanceRequests
                    .Where(r => r.EquipmentId == equipment.EquipmentId && OpenRequestStatuses.Contains(r.RequestStatus))
                    .Select(r => r.RequestCode).FirstOrDefaultAsync();
                if (openRequest is not null) return Fail(409, $"Close or cancel {openRequest} before proposing retirement.");
            }

            var row = await CandidateRows(Db.Equipment.Where(e => e.EquipmentId == equipment.EquipmentId)).FirstAsync();
            var reasons = Reasons(row.AcquisitionCost, row.RepairCost, row.AssetDate, row.UsefulLifeYears, row.Condition, row.AvailabilityStatus, DateOnly.FromDateTime(DateTime.Today),
                (await GetSettingsAsync()).RepairRatioThreshold);
            var recommendation = reasons.Count == 0 ? "No retirement criteria met" : string.Join("; ", reasons);

            var assessment = new RetirementAssessment
            {
                EquipmentId = equipment.EquipmentId,
                AssessedByUserId = caller.UserId,
                ReportingPeriod = $"FY {DateTime.Today.Year}",
                PurchaseCost = row.AcquisitionCost,
                CumulativeRepairCost = row.RepairCost,
                RepairRatio = row.AcquisitionCost > 0 ? Math.Min(99.9999m, Math.Round(row.RepairCost / row.AcquisitionCost, 4)) : 0,
                Recommendation = recommendation.Length > 60 ? recommendation[..60] : recommendation,
                DecisionStatus = body.Decision == "Keep" ? "Keep" : "Review",
                Notes = body.Notes.Trim(),
            };
            Db.RetirementAssessments.Add(assessment);
            Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
            {
                EquipmentId = equipment.EquipmentId,
                PerformedByUserId = caller.UserId,
                ActivityType = "Retirement Assessment",
                ActivityDescription = body.Decision == "Keep"
                    ? $"{equipment.AssetCode} assessed: keep in service."
                    : $"{equipment.AssetCode} proposed for retirement; waiting for SuperAdmin approval.",
            });

            if (body.Decision == "Retire")
            {
                var superAdmins = await Db.Users.AsNoTracking()
                    .Where(u => u.Role!.RoleName == Roles.SuperAdmin && u.AccountStatus == "Active")
                    .Select(u => u.UserId).ToListAsync();
                superAdmins.ForEach(id => Notify(id, equipment.EquipmentId, "Retirement approval needed",
                    $"{equipment.AssetCode} · {equipment.EquipmentName} was proposed for retirement. {recommendation}."));
            }

            await Db.SaveChangesAsync();
            return Ok(new { assessment.AssessmentId, assessment.DecisionStatus });
        }

        // ── POST /api/retirement/{id}/decide ─────────────────
        [HttpPost("{id:int}/decide")]
        [Authorize(Roles = Roles.SuperAdmin)]
        public async Task<IActionResult> Decide(int id, [FromBody] RetirementDecisionRequest body)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (string.IsNullOrWhiteSpace(body.Note)) return Fail(400, "Write a note explaining the decision.");

            var assessment = await Db.RetirementAssessments.FirstOrDefaultAsync(a => a.AssessmentId == id);
            if (assessment is null) return Fail(404, "Assessment not found.");
            if (assessment.DecisionStatus != "Review") return Fail(409, "This assessment has already been decided.");
            var equipment = await Db.Equipment.FirstAsync(e => e.EquipmentId == assessment.EquipmentId);
            // A request may have been opened after the proposal; retiring now would leave it open on retired equipment.
            if (body.Approve)
            {
                var openRequest = await Db.MaintenanceRequests
                    .Where(r => r.EquipmentId == equipment.EquipmentId && OpenRequestStatuses.Contains(r.RequestStatus))
                    .Select(r => r.RequestCode).FirstOrDefaultAsync();
                if (openRequest is not null)
                    return Fail(409, $"{equipment.AssetCode} has an open maintenance request ({openRequest}). Close or cancel it before approving retirement.");
            }
            var deciderName = await Db.Users.Where(u => u.UserId == caller.UserId).Select(u => u.FullName).FirstAsync();

            assessment.DecisionStatus = body.Approve ? "Approve Retirement" : "Keep";
            // The table has no separate decision columns, so the SuperAdmin's decision is appended to the notes.
            var decisionLine = $"{(body.Approve ? "Retirement approved" : "Retirement rejected; keep in service")} by {deciderName} on {DateTime.Now:MMM d, yyyy}: {body.Note.Trim()}";
            assessment.Notes = $"{assessment.Notes}\n{decisionLine}";

            if (body.Approve)
                SetEquipmentStatus(equipment, "Retired", null, caller, $"Retirement approved: {body.Note.Trim()}");
            else
                Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
                {
                    EquipmentId = equipment.EquipmentId,
                    PerformedByUserId = caller.UserId,
                    ActivityType = "Retirement Assessment",
                    ActivityDescription = $"{equipment.AssetCode} retirement rejected; keep in service. {body.Note.Trim()}",
                });

            if (assessment.AssessedByUserId is int assessorId)
                Notify(assessorId, equipment.EquipmentId, body.Approve ? "Retirement approved" : "Retirement rejected",
                    $"{equipment.AssetCode} · {equipment.EquipmentName}: {decisionLine}");

            await Db.SaveChangesAsync();
            return Ok(new { assessment.AssessmentId, assessment.DecisionStatus });
        }

        // ── Helpers ──────────────────────────────────────────

        private IQueryable<CandidateRow> CandidateRows(IQueryable<Equipment> equipment)
        {
            var approvedLogs = ApprovedRepairLogs();
            return equipment.Select(e => new CandidateRow
            {
                EquipmentId = e.EquipmentId,
                AssetCode = e.AssetCode,
                EquipmentName = e.EquipmentName,
                DepartmentCode = e.Department!.Code,
                Category = e.Category!.CategoryName,
                AssetDate = e.AssetDate,
                AcquisitionCost = e.AcquisitionCost,
                UsefulLifeYears = e.UsefulLifeYears,
                Condition = e.Condition,
                AvailabilityStatus = e.AvailabilityStatus,
                // Only approved repairs count (latest report per request), as in the reports.
                RepairCost = approvedLogs.Where(l => l.EquipmentId == e.EquipmentId).Sum(l => (decimal?)l.RepairCost) ?? 0,
                InReview = Db.RetirementAssessments.Any(a => a.EquipmentId == e.EquipmentId && a.DecisionStatus == "Review"),
            });
        }

        private class CandidateRow
        {
            public int EquipmentId { get; set; }
            public string AssetCode { get; set; } = "";
            public string EquipmentName { get; set; } = "";
            public string DepartmentCode { get; set; } = "";
            public string Category { get; set; } = "";
            public DateOnly AssetDate { get; set; }
            public decimal AcquisitionCost { get; set; }
            public int? UsefulLifeYears { get; set; }
            public string Condition { get; set; } = "";
            public string AvailabilityStatus { get; set; } = "";
            public decimal RepairCost { get; set; }
            public bool InReview { get; set; }
        }

        internal static List<string> Reasons(decimal cost, decimal repairCost, DateOnly assetDate, int? usefulLife, string condition, string status, DateOnly today, decimal repairRatioThreshold)
        {
            var reasons = new List<string>();
            if (cost > 0 && repairCost / cost >= repairRatioThreshold) reasons.Add($"Repairs at {Math.Round(repairCost / cost * 100)}% of cost");
            if (usefulLife > 0 && assetDate.AddYears(usefulLife.Value) <= today) reasons.Add("Past useful life");
            if (condition == "Unserviceable" || status == "Out of Service") reasons.Add("Unserviceable");
            return reasons;
        }

        private void Notify(int userId, int equipmentId, string title, string message) =>
            Db.Notifications.Add(new Notification
            {
                RecipientUserId = userId,
                EquipmentId = equipmentId,
                NotificationType = "Audit",
                Title = title,
                Message = message.Length > 1000 ? message[..1000] : message,
            });
    }
}
