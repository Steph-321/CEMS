using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;
using cems_api.Services;

namespace cems_api.Controllers
{
    public class RecordInspectionRequest
    {
        [Range(1, int.MaxValue, ErrorMessage = "Select the inspection appointment.")]
        public int ScheduleId { get; set; }
        /// <summary>Passed, Conditional or Failed.</summary>
        [Required] public string Outcome { get; set; } = string.Empty;
        /// <summary>Good, Fair, Needs Repair or Unserviceable.</summary>
        [Required] public string ConditionFound { get; set; } = string.Empty;
        [MaxLength(2000)] public string? Findings { get; set; }
        /// <summary>yyyy-MM-dd. Books the next inspection (one-off appointments only; a series already has its next date).</summary>
        public string? NextInspectionDate { get; set; }
        [MaxLength(64)] public string? PhotoFileName { get; set; }
        /// <summary>Failed only: describes the maintenance request opened for the repair.</summary>
        public string? IssueCategory { get; set; }
        public string? Severity { get; set; }
    }

    /// <summary>
    /// Inspection results. An inspection is booked on the calendar (EquipmentSchedule); recording its result here:
    ///   - marks the appointment Completed and updates the equipment's condition;
    ///   - Failed: opens a maintenance request for the department's Administrators (or links the open one);
    ///   - optionally books the next inspection.
    /// The coordinating technician or a department Administrator records results; the SuperAdmin monitors.
    /// </summary>
    [ApiController]
    [Route("api/inspections")]
    [Authorize]
    public class InspectionController : ApiControllerBase
    {
        private static readonly string[] Outcomes = { "Passed", "Conditional", "Failed" };
        private static readonly string[] Conditions = { "Good", "Fair", "Needs Repair", "Unserviceable" };
        private static readonly string[] IssueCategories = { "Hardware Failure", "Damage", "Software Issue", "Preventive Maintenance", "Other" };
        private static readonly string[] Severities = { "Low", "Medium", "High", "Critical" };
        private static readonly string[] OpenRequestStatuses = { "Unassigned", "Assigned", "In Progress", "For Review" };

        public InspectionController(CemsDbContext db) : base(db) { }

        // ── GET /api/inspections?equipmentId= ────────────────
        /// <summary>Recorded results in the caller's scope (SuperAdmin: all; others: their department), newest first.</summary>
        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] int? equipmentId)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var rows = from i in Db.Inspections.AsNoTracking()
                       join e in Db.Equipment on i.EquipmentId equals e.EquipmentId
                       where (caller.IsSuperAdmin || e.DepartmentId == caller.DepartmentId)
                           && (equipmentId == null || i.EquipmentId == equipmentId)
                       orderby i.InspectedAt descending, i.InspectionId descending
                       select new
                       {
                           i.InspectionId,
                           i.ScheduleId,
                           ScheduleTitle = Db.EquipmentSchedules.Where(s => s.ScheduleId == i.ScheduleId).Select(s => s.Title).FirstOrDefault(),
                           i.EquipmentId,
                           e.AssetCode,
                           e.EquipmentName,
                           e.Location,
                           DepartmentCode = e.Department!.Code,
                           i.InspectionType,
                           i.ScheduledDate,
                           i.InspectedAt,
                           i.Outcome,
                           i.ConditionFound,
                           Findings = i.InspectionNotes,
                           i.NextInspectionDate,
                           PhotoFileName = i.PhotoUrl,
                           Inspector = Db.Users.Where(u => u.UserId == i.InspectorUserId).Select(u => u.FullName).FirstOrDefault(),
                           i.FollowUpRequestId,
                           FollowUpRequestCode = Db.MaintenanceRequests.Where(r => r.RequestId == i.FollowUpRequestId).Select(r => r.RequestCode).FirstOrDefault(),
                       };
            return Ok(await rows.ToListAsync());
        }

        // ── POST /api/inspections ────────────────────────────
        [HttpPost]
        [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff}")]
        public async Task<IActionResult> Record([FromBody] RecordInspectionRequest input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (!Outcomes.Contains(input.Outcome)) return Fail(400, "Result must be Passed, Conditional or Failed.");
            if (!Conditions.Contains(input.ConditionFound)) return Fail(400, $"Condition must be one of: {string.Join(", ", Conditions)}.");
            var findings = string.IsNullOrWhiteSpace(input.Findings) ? null : input.Findings.Trim();
            if (input.Outcome != "Passed" && findings is null) return Fail(400, "Describe what you found.");
            var (photo, photoError) = CheckUpload(input.PhotoFileName);
            if (photoError is not null) return Fail(400, photoError);

            var schedule = await Db.EquipmentSchedules.FirstOrDefaultAsync(s => s.ScheduleId == input.ScheduleId && !s.IsArchived);
            if (schedule is null || !ScheduleNotifier.IsInspection(schedule)) return Fail(404, "Inspection appointment not found.");
            var equipment = await Db.Equipment.FirstAsync(e => e.EquipmentId == schedule.EquipmentId);
            if (!caller.CanAccessDepartment(equipment.DepartmentId)) return Fail(404, "Inspection appointment not found.");
            // A failed result would open a repair request, which would bring retired equipment back into service.
            if (equipment.AvailabilityStatus == "Retired")
                return Fail(409, $"{equipment.AssetCode} is retired, so its inspections can no longer be recorded. Cancel this appointment instead.");
            if (caller.Role == Roles.Staff && schedule.StaffUserId != caller.UserId && schedule.CreatedByUserId != caller.UserId)
                return Fail(403, "Only the technician coordinating this inspection can record its result.");
            if (schedule.ScheduleStatus == "Cancelled") return Fail(409, "This inspection was cancelled.");
            if (await Db.Inspections.AnyAsync(i => i.ScheduleId == schedule.ScheduleId))
                return Fail(409, "A result was already recorded for this inspection.");
            var today = DateOnly.FromDateTime(DateTime.Now);
            if (schedule.ScheduleDate > today) return Fail(400, "You can record the result on or after the inspection date.");

            DateOnly? next = null;
            if (!string.IsNullOrWhiteSpace(input.NextInspectionDate))
            {
                if (schedule.SeriesId is not null) return Fail(400, "This inspection is part of a quarterly series; its next date is already booked.");
                if (!DateOnly.TryParseExact(input.NextInspectionDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed) || parsed <= today)
                    return Fail(400, "The next inspection date must be a future date.");
                next = parsed;
            }

            var issueCategory = input.IssueCategory ?? "Other";
            var severity = input.Severity ?? "Medium";
            if (input.Outcome == "Failed" && (!IssueCategories.Contains(issueCategory) || !Severities.Contains(severity)))
                return Fail(400, "Choose the issue category and severity for the repair request.");

            await using var transaction = await Db.Database.BeginTransactionAsync();
            var inspection = new Inspection
            {
                ScheduleId = schedule.ScheduleId,
                EquipmentId = equipment.EquipmentId,
                InspectorUserId = caller.UserId,
                InspectionType = schedule.SeriesId is null ? "Routine" : "Quarterly",
                ScheduledDate = schedule.ScheduleDate,
                InspectedAt = DateTime.UtcNow,
                Outcome = input.Outcome,
                ConditionFound = input.ConditionFound,
                InspectionNotes = findings,
                NextInspectionDate = next,
                PhotoUrl = photo,
            };
            Db.Inspections.Add(inspection);
            schedule.ScheduleStatus = "Completed";
            SetEquipmentStatus(equipment, equipment.AvailabilityStatus, input.ConditionFound, caller,
                $"Condition found during inspection \"{schedule.Title}\".");
            LogActivity(caller.UserId, "Inspection", $"{equipment.AssetCode} inspected: {input.Outcome}, condition {input.ConditionFound}.", equipment.EquipmentId);

            string? followUpCode = null;
            if (input.Outcome == "Failed")
            {
                var open = await Db.MaintenanceRequests
                    .FirstOrDefaultAsync(r => r.EquipmentId == equipment.EquipmentId && OpenRequestStatuses.Contains(r.RequestStatus));
                if (open is not null)
                {
                    inspection.FollowUpRequestId = open.RequestId;
                    followUpCode = open.RequestCode;
                }
                else
                {
                    var request = new MaintenanceRequest
                    {
                        RequestCode = await NextRequestCodeAsync(),
                        EquipmentId = equipment.EquipmentId,
                        ReporterUserId = caller.UserId,
                        IssueCategory = issueCategory,
                        Severity = severity,
                        Description = $"Failed inspection \"{schedule.Title}\" on {schedule.ScheduleDate:yyyy-MM-dd}: {findings}",
                        AttachmentUrl = photo,
                        RequestStatus = "Unassigned",
                        SubmittedAt = DateTime.UtcNow,
                    };
                    Db.MaintenanceRequests.Add(request);
                    await Db.SaveChangesAsync();
                    Db.MaintenanceRequestHistories.Add(new MaintenanceRequestHistory
                    {
                        RequestId = request.RequestId,
                        ChangedByUserId = caller.UserId,
                        ToStatus = "Unassigned",
                        Note = $"Opened from a failed inspection ({schedule.Title}).",
                    });
                    inspection.FollowUpRequestId = request.RequestId;
                    followUpCode = request.RequestCode;
                    LogActivity(caller.UserId, "Maintenance", $"{request.RequestCode} opened for {equipment.AssetCode} after a failed inspection.", equipment.EquipmentId);
                }
            }

            if (next is not null)
            {
                var nextSchedule = new EquipmentSchedule
                {
                    EquipmentId = schedule.EquipmentId,
                    StaffUserId = schedule.StaffUserId,
                    Title = schedule.Title,
                    ScheduleType = schedule.ScheduleType,
                    ScheduleDate = next.Value,
                    StartTime = schedule.StartTime,
                    EndTime = schedule.EndTime,
                    Location = schedule.Location,
                    Description = schedule.Description,
                    CreatedByUserId = caller.UserId,
                };
                Db.EquipmentSchedules.Add(nextSchedule);
            }

            await NotifyDepartmentAdminsAsync(equipment.DepartmentId, "Inspection", $"Inspection {input.Outcome.ToLowerInvariant()}: {equipment.AssetCode}",
                $"{schedule.Title}: {equipment.EquipmentName} was found {input.ConditionFound}."
                + (followUpCode is null ? "" : $" Repair request {followUpCode} needs a technician."),
                equipmentId: equipment.EquipmentId, requestId: inspection.FollowUpRequestId, scheduleId: schedule.ScheduleId);
            await Db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(new { inspection.InspectionId, inspection.Outcome, FollowUpRequestCode = followUpCode, NextInspectionDate = next });
        }
    }
}
