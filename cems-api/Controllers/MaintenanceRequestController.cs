using System.Linq.Expressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>
    /// Maintenance workflow:
    ///   Unassigned → Assigned → In Progress → For Review → Completed | Unserviceable   (or Cancelled)
    ///   For Review → In Progress again when an Administrator returns the repair report.
    /// Who can see what:
    ///   SuperAdmin: every request (oversight; can remind department Administrators about unassigned ones).
    ///   Administrator: requests for equipment in their department; assigns, reviews, closes, cancels.
    ///   Staff: requests they reported or are assigned to; starts work and submits the repair report.
    /// Every status change is written to MaintenanceRequestHistory. Nothing is deleted.
    /// </summary>
    [ApiController]
    [Route("api/maintenance")]
    [Authorize]
    public class MaintenanceRequestController : ApiControllerBase
    {
        private static readonly string[] IssueCategories = { "Hardware Failure", "Damage", "Software Issue", "Preventive Maintenance", "Other" };
        private static readonly string[] Severities = { "Low", "Medium", "High", "Critical" };
        private static readonly string[] OpenStatuses = { "Unassigned", "Assigned", "In Progress", "For Review" };

        public MaintenanceRequestController(CemsDbContext db) : base(db) { }

        // ── GET /api/maintenance?equipmentId= ────────────────
        [HttpGet]
        public async Task<IActionResult> GetAll([FromQuery] int? equipmentId)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var query = Scoped(caller);
            if (equipmentId is not null) query = query.Where(r => r.EquipmentId == equipmentId);
            return Ok(await query.OrderByDescending(r => r.SubmittedAt).Select(ToSummary).ToListAsync());
        }

        // ── GET /api/maintenance/{id} ────────────────────────
        /// <summary>One request with its full timeline, repair reports and assignment history.</summary>
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetById(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var summary = await Scoped(caller).Where(r => r.RequestId == id).Select(ToSummary).FirstOrDefaultAsync();
            if (summary is null) return NotFound(new { message = "Maintenance request not found." });

            var history = await Db.MaintenanceRequestHistories.AsNoTracking()
                .Where(h => h.RequestId == id)
                .OrderBy(h => h.ChangedAt).ThenBy(h => h.HistoryId)
                .Select(h => new
                {
                    h.FromStatus,
                    h.ToStatus,
                    h.Note,
                    h.ChangedAt,
                    ChangedBy = Db.Users.Where(u => u.UserId == h.ChangedByUserId).Select(u => u.FullName).FirstOrDefault(),
                })
                .ToListAsync();

            var repairReports = await Db.MaintenanceLogs.AsNoTracking()
                .Where(l => l.RequestId == id)
                .OrderByDescending(l => l.MaintenanceLogId)
                .Select(l => new
                {
                    l.MaintenanceLogId,
                    l.ActionPerformed,
                    l.RepairSteps,
                    l.PartsReplaced,
                    l.RepairCost,
                    l.MaintenanceStatus,
                    l.UnserviceableReason,
                    l.StartedAt,
                    l.CompletedAt,
                    EvidenceFileName = l.EvidenceUrl,
                    Technician = Db.Users.Where(u => u.UserId == l.TechnicianUserId).Select(u => u.FullName).FirstOrDefault(),
                })
                .ToListAsync();

            var attachment = await Db.MaintenanceRequests.Where(r => r.RequestId == id).Select(r => r.AttachmentUrl).FirstAsync();
            var inspection = await Db.Inspections.AsNoTracking()
                .Where(i => i.FollowUpRequestId == id)
                .Select(i => new { i.InspectionId, i.ScheduleId, i.InspectedAt, i.Outcome, i.ConditionFound, Findings = i.InspectionNotes })
                .FirstOrDefaultAsync();

            return Ok(new { Request = summary, History = history, RepairReports = repairReports, AttachmentFileName = attachment, FromInspection = inspection });
        }

        // ── GET /api/maintenance/{id}/staff-options ──────────
        /// <summary>Active Staff in the equipment's department, for the Assign dropdown.</summary>
        [HttpGet("{id:int}/staff-options")]
        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> StaffOptions(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            var request = await Scoped(caller).Include(r => r.Equipment).FirstOrDefaultAsync(r => r.RequestId == id);
            if (request is null) return NotFound(new { message = "Maintenance request not found." });

            var staff = await Db.Users.AsNoTracking()
                .Where(u => u.DepartmentId == request.Equipment!.DepartmentId && u.Role!.RoleName == Roles.Staff && u.AccountStatus == "Active")
                .OrderBy(u => u.FullName)
                .Select(u => new
                {
                    u.UserId,
                    u.FullName,
                    OpenTasks = Db.MaintenanceAssignments.Count(a => a.StaffUserId == u.UserId && a.AssignmentStatus == "Active"
                        && Db.MaintenanceRequests.Any(r => r.RequestId == a.RequestId && OpenStatuses.Contains(r.RequestStatus))),
                })
                .ToListAsync();
            return Ok(staff);
        }

        // ── POST /api/maintenance ────────────────────────────
        /// <summary>Report a problem. Staff and Administrators report for equipment in their own department.</summary>
        [HttpPost]
        [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff}")]
        public async Task<IActionResult> Create([FromBody] CreateMaintenanceRequest input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (!IssueCategories.Contains(input.IssueCategory))
                return Fail(400, $"Issue category must be one of: {string.Join(", ", IssueCategories)}.");
            if (!Severities.Contains(input.Severity))
                return Fail(400, $"Severity must be one of: {string.Join(", ", Severities)}.");
            if (string.IsNullOrWhiteSpace(input.Description)) return Fail(400, "Describe the problem.");
            var (photo, photoError) = CheckUpload(input.PhotoFileName);
            if (photoError is not null) return Fail(400, photoError);

            await using var transaction = await Db.Database.BeginTransactionAsync();
            Equipment? equipment;
            if (input.EquipmentId is not null)
            {
                equipment = await Db.Equipment.FirstOrDefaultAsync(e => e.EquipmentId == input.EquipmentId);
                if (equipment is null || equipment.IsArchived || equipment.DepartmentId != caller.DepartmentId)
                    return Fail(400, "Select active equipment from your department.");
                // A repair would set it back to Available, undoing the SuperAdmin's retirement approval.
                if (equipment.AvailabilityStatus == "Retired")
                    return Fail(409, $"{equipment.AssetCode} is retired, so it can no longer be reported for repair.");
            }
            else if (input.ManualAsset is not null && caller.DepartmentId is not null)
            {
                var categoryId = await Db.EquipmentCategories.AsNoTracking()
                    .Where(c => !c.IsArchived)
                    .Select(c => (int?)c.CategoryId)
                    .FirstOrDefaultAsync();
                if (categoryId is null) return Fail(400, "No active equipment category is available.");

                equipment = new Equipment
                {
                    DepartmentId = caller.DepartmentId.Value,
                    CategoryId = categoryId.Value,
                    AssetCode = $"MANUAL-{DateTime.UtcNow:yyyyMMddHHmmss}-{Guid.NewGuid():N}"[..40],
                    StaffAssetTag = input.ManualAsset.AssetTag.Trim(),
                    EquipmentName = input.ManualAsset.Name.Trim(),
                    SerialNumber = Clean(input.ManualAsset.SerialNumber),
                    Location = Clean(input.ManualAsset.Location),
                    AssetDate = DateOnly.FromDateTime(DateTime.UtcNow),
                    Condition = "Needs Repair",
                    AvailabilityStatus = "Available",
                    AcquisitionCost = 0,
                    CreatedAt = DateTime.UtcNow,
                };
                Db.Equipment.Add(equipment);
                await Db.SaveChangesAsync();
                Db.EquipmentStatusHistories.Add(new EquipmentStatusHistory
                {
                    EquipmentId = equipment.EquipmentId,
                    ChangedByUserId = caller.UserId,
                    NewStatus = equipment.AvailabilityStatus,
                    NewCondition = equipment.Condition,
                    ChangeNotes = "Created from an unregistered equipment report.",
                });
            }
            else
            {
                return Fail(400, "Enter the unregistered equipment details.");
            }

            var open = await Db.MaintenanceRequests.AsNoTracking()
                .Where(r => r.EquipmentId == equipment.EquipmentId && OpenStatuses.Contains(r.RequestStatus))
                .Select(r => r.RequestCode)
                .FirstOrDefaultAsync();
            if (open is not null)
                return Fail(409, $"{equipment.AssetCode} already has an open request ({open}). Add details there instead.");

            var request = new MaintenanceRequest
            {
                RequestCode = await NextRequestCodeAsync(),
                EquipmentId = equipment.EquipmentId,
                ReporterUserId = caller.UserId,
                IssueCategory = input.IssueCategory,
                Severity = input.Severity,
                Description = input.Description.Trim(),
                AttachmentUrl = photo,
                RequestStatus = "Unassigned",
                SubmittedAt = DateTime.UtcNow,
            };
            Db.MaintenanceRequests.Add(request);
            await Db.SaveChangesAsync();

            AddHistory(request, caller, null, "Unassigned", "Request submitted.");
            await NotifyAdministratorsAsync(equipment.DepartmentId, request, $"New maintenance request {request.RequestCode}",
                $"{equipment.AssetCode} {equipment.EquipmentName}: {input.IssueCategory} ({input.Severity}). Assign a staff member.");
            await Db.SaveChangesAsync();
            await transaction.CommitAsync();

            return Ok(await SummaryAsync(request.RequestId));
        }

        // ── POST /api/maintenance/{id}/assign ────────────────
        /// <summary>Assign (or reassign) a Staff member from the equipment's department.</summary>
        [HttpPost("{id:int}/assign")]
        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> Assign(int id, [FromBody] AssignMaintenanceRequest input)
        {
            var (caller, request, error) = await LoadAsync(id, "Unassigned", "Assigned", "In Progress");
            if (error is not null) return error;

            var staff = await Db.Users.AsNoTracking()
                .Where(u => u.UserId == input.StaffUserId && u.DepartmentId == request!.Equipment!.DepartmentId
                    && u.Role!.RoleName == Roles.Staff && u.AccountStatus == "Active")
                .Select(u => new { u.UserId, u.FullName })
                .FirstOrDefaultAsync();
            if (staff is null) return Fail(400, "Select an active Staff member from this department.");

            var current = await Db.MaintenanceAssignments.FirstOrDefaultAsync(a => a.RequestId == id && a.AssignmentStatus == "Active");
            if (current?.StaffUserId == staff.UserId) return Fail(409, $"{staff.FullName} is already assigned to this request.");
            if (current is not null) current.AssignmentStatus = "Superseded";

            Db.MaintenanceAssignments.Add(new MaintenanceAssignment
            {
                RequestId = id,
                StaffUserId = staff.UserId,
                AssignedByUserId = caller!.UserId,
                AssignedAt = DateTime.UtcNow,
                AssignmentStatus = "Active",
                Notes = Clean(input.Note),
            });

            var reassigned = current is not null;
            var newStatus = request!.RequestStatus == "In Progress" ? "In Progress" : "Assigned";
            AddHistory(request!, caller, request.RequestStatus, newStatus,
                $"{(reassigned ? "Reassigned" : "Assigned")} to {staff.FullName}.{(Clean(input.Note) is { } note ? $" {note}" : "")}");
            request.RequestStatus = newStatus;
            Notify(staff.UserId, request, $"You were assigned {request.RequestCode}",
                $"{request.Equipment!.AssetCode} {request.Equipment.EquipmentName}: {request.IssueCategory} ({request.Severity}).");

            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/start ─────────────────
        /// <summary>The assigned Staff member starts work; the equipment becomes Under Maintenance.</summary>
        [HttpPost("{id:int}/start")]
        [Authorize(Roles = Roles.Staff)]
        public async Task<IActionResult> Start(int id)
        {
            var (caller, request, error) = await LoadAsync(id, "Assigned");
            if (error is not null) return error;
            if (!await IsAssignedAsync(id, caller!.UserId)) return Fail(403, "Only the assigned staff member can start this repair.");

            AddHistory(request!, caller, request!.RequestStatus, "In Progress", "Repair started.");
            request.RequestStatus = "In Progress";
            SetEquipmentStatus(request.Equipment!, "Under Maintenance", null, caller, $"Repair started for {request.RequestCode}.");
            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/repair-report ─────────
        /// <summary>
        /// Submit what was done. The assigned Staff member submits; an Administrator may also record it
        /// (for example when the work was done by an outside technician). Moves the request to For Review.
        /// </summary>
        [HttpPost("{id:int}/repair-report")]
        [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff}")]
        public async Task<IActionResult> SubmitRepair(int id, [FromBody] SubmitRepairRequest input)
        {
            var (caller, request, error) = await LoadAsync(id, "Assigned", "In Progress");
            if (error is not null) return error;
            var assignedStaffId = await Db.MaintenanceAssignments
                .Where(a => a.RequestId == id && a.AssignmentStatus == "Active")
                .Select(a => (int?)a.StaffUserId)
                .FirstOrDefaultAsync();
            if (caller!.Role == Roles.Staff && assignedStaffId != caller.UserId)
                return Fail(403, "Only the assigned staff member can submit the repair report.");
            if (input.ProposedOutcome != "Repaired" && input.ProposedOutcome != "Unserviceable")
                return Fail(400, "Result must be Repaired or Unserviceable.");
            if (input.ProposedOutcome == "Unserviceable" && string.IsNullOrWhiteSpace(input.UnserviceableReason))
                return Fail(400, "Explain why the equipment cannot be repaired.");
            if (string.IsNullOrWhiteSpace(input.ActionPerformed)) return Fail(400, "Describe the action performed.");
            var (evidence, evidenceError) = CheckUpload(input.EvidenceFileName);
            if (evidenceError is not null) return Fail(400, evidenceError);

            var startedAt = await Db.MaintenanceRequestHistories
                .Where(h => h.RequestId == id && h.ToStatus == "In Progress")
                .OrderBy(h => h.ChangedAt)
                .Select(h => (DateTime?)h.ChangedAt)
                .FirstOrDefaultAsync();

            Db.MaintenanceLogs.Add(new MaintenanceLog
            {
                RequestId = id,
                EquipmentId = request!.EquipmentId,
                TechnicianUserId = assignedStaffId ?? caller.UserId,
                ActionPerformed = input.ActionPerformed.Trim(),
                RepairSteps = Clean(input.RepairSteps),
                PartsReplaced = Clean(input.PartsReplaced),
                RepairCost = input.RepairCost,
                // The technician's proposed result; it becomes final when an Administrator closes the request.
                MaintenanceStatus = input.ProposedOutcome == "Unserviceable" ? "Unserviceable" : "Completed",
                UnserviceableReason = Clean(input.UnserviceableReason),
                StartedAt = startedAt ?? DateTime.UtcNow,
                CompletedAt = DateTime.UtcNow,
                EvidenceUrl = evidence,
            });

            if (request.RequestStatus == "Assigned")
                SetEquipmentStatus(request.Equipment!, "Under Maintenance", null, caller, $"Repair recorded for {request.RequestCode}.");
            AddHistory(request!, caller, request.RequestStatus, "For Review",
                $"Repair report submitted: {input.ActionPerformed.Trim()} (proposed: {input.ProposedOutcome}).");
            request.RequestStatus = "For Review";
            if (caller.Role == Roles.Staff)
                await NotifyAdministratorsAsync(request.Equipment!.DepartmentId, request, $"{request.RequestCode} is ready for review",
                    $"{request.Equipment.AssetCode}: repair report submitted (proposed: {input.ProposedOutcome}).");

            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/return ────────────────
        /// <summary>Send the repair report back to the technician for correction or more work.</summary>
        [HttpPost("{id:int}/return")]
        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> Return(int id, [FromBody] NoteRequest input)
        {
            if (string.IsNullOrWhiteSpace(input.Note)) return Fail(400, "Tell the technician what needs to be corrected.");
            var (caller, request, error) = await LoadAsync(id, "For Review");
            if (error is not null) return error;

            AddHistory(request!, caller!, request!.RequestStatus, "In Progress", $"Returned for correction: {input.Note!.Trim()}");
            request.RequestStatus = "In Progress";
            var technician = await Db.MaintenanceAssignments
                .Where(a => a.RequestId == id && a.AssignmentStatus == "Active")
                .Select(a => (int?)a.StaffUserId)
                .FirstOrDefaultAsync();
            if (technician is not null)
                Notify(technician.Value, request, $"{request.RequestCode} was returned to you", input.Note.Trim());

            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/close ─────────────────
        /// <summary>Approve the repair: Completed (equipment Available) or Unserviceable (equipment Out of Service).</summary>
        [HttpPost("{id:int}/close")]
        [Authorize(Roles = Roles.Administrator)]
        public async Task<IActionResult> Close(int id, [FromBody] CloseMaintenanceRequest input)
        {
            if (input.Outcome != "Completed" && input.Outcome != "Unserviceable")
                return Fail(400, "Outcome must be Completed or Unserviceable.");
            var (caller, request, error) = await LoadAsync(id, "For Review");
            if (error is not null) return error;

            var latestReport = await Db.MaintenanceLogs.Where(l => l.RequestId == id).OrderByDescending(l => l.MaintenanceLogId).FirstOrDefaultAsync();
            if (latestReport is not null) latestReport.MaintenanceStatus = input.Outcome;

            AddHistory(request!, caller!, request!.RequestStatus, input.Outcome,
                $"Closed as {input.Outcome}.{(Clean(input.Note) is { } note ? $" {note}" : "")}");
            request.RequestStatus = input.Outcome;
            request.ClosedAt = DateTime.UtcNow;
            request.AdminNotes = Clean(input.Note) ?? request.AdminNotes;

            if (input.Outcome == "Completed")
                SetEquipmentStatus(request.Equipment!, "Available", "Good", caller!, $"Repaired under {request.RequestCode}.");
            else
                SetEquipmentStatus(request.Equipment!, "Out of Service", "Unserviceable", caller!, $"Declared unserviceable under {request.RequestCode}.");

            await NotifyParticipantsAsync(request, $"{request.RequestCode} closed: {input.Outcome}",
                $"{request.Equipment!.AssetCode} {request.Equipment.EquipmentName} is now {request.Equipment.AvailabilityStatus}.");
            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/cancel ────────────────
        /// <summary>Cancel a request that is not needed (duplicate, reported by mistake). A reason is required.</summary>
        [HttpPost("{id:int}/cancel")]
        [Authorize(Roles = $"{Roles.Administrator},{Roles.Staff}")]
        public async Task<IActionResult> Cancel(int id, [FromBody] NoteRequest input)
        {
            if (string.IsNullOrWhiteSpace(input.Note)) return Fail(400, "Give a reason for cancelling.");
            var (caller, request, error) = await LoadAsync(id, "Unassigned", "Assigned", "In Progress");
            if (error is not null) return error;
            // Staff may only withdraw their own report before anyone is assigned.
            if (caller!.Role == Roles.Staff && (request!.ReporterUserId != caller.UserId || request.RequestStatus != "Unassigned"))
                return Fail(403, "You can only cancel your own request before it is assigned.");

            var assignment = await Db.MaintenanceAssignments.FirstOrDefaultAsync(a => a.RequestId == id && a.AssignmentStatus == "Active");
            if (assignment is not null) assignment.AssignmentStatus = "Cancelled";
            if (request!.RequestStatus == "In Progress" && request.Equipment!.AvailabilityStatus == "Under Maintenance")
                SetEquipmentStatus(request.Equipment, "Available", null, caller, $"{request.RequestCode} was cancelled.");

            AddHistory(request!, caller, request.RequestStatus, "Cancelled", $"Cancelled: {input.Note!.Trim()}");
            request.RequestStatus = "Cancelled";
            request.ClosedAt = DateTime.UtcNow;
            await NotifyParticipantsAsync(request, $"{request.RequestCode} was cancelled", input.Note.Trim());
            await Db.SaveChangesAsync();
            return Ok(await SummaryAsync(id));
        }

        // ── POST /api/maintenance/{id}/notify-admin ──────────
        /// <summary>SuperAdmin oversight: remind the department's Administrators about an unassigned request.</summary>
        [HttpPost("{id:int}/notify-admin")]
        [Authorize(Roles = Roles.SuperAdmin)]
        public async Task<IActionResult> NotifyAdmin(int id)
        {
            var (caller, request, error) = await LoadAsync(id, "Unassigned");
            if (error is not null) return error;

            var waitingDays = (int)(DateTime.UtcNow - request!.SubmittedAt).TotalDays;
            var notified = await NotifyAdministratorsAsync(request.Equipment!.DepartmentId, request,
                $"Reminder: {request.RequestCode} is still unassigned",
                $"{request.Equipment.AssetCode} {request.Equipment.EquipmentName} ({request.Severity}) has waited {waitingDays} day(s). Please assign a staff member.");
            if (notified == 0)
                return Fail(409, "This department has no active Administrator. Create one in User Management first.");

            AddHistory(request!, caller!, "Unassigned", "Unassigned", $"SuperAdmin reminded {notified} department administrator(s).");
            await Db.SaveChangesAsync();
            return Ok(new { notified });
        }

        // ── Helpers ──────────────────────────────────────────

        private IQueryable<MaintenanceRequest> Scoped(Caller caller) => caller.Role switch
        {
            Roles.SuperAdmin => Db.MaintenanceRequests,
            Roles.Administrator => Db.MaintenanceRequests.Where(r => r.Equipment!.DepartmentId == caller.DepartmentId),
            _ => Db.MaintenanceRequests.Where(r => r.ReporterUserId == caller.UserId
                || Db.MaintenanceAssignments.Any(a => a.RequestId == r.RequestId && a.StaffUserId == caller.UserId && a.AssignmentStatus == "Active")),
        };

        private Expression<Func<MaintenanceRequest, MaintenanceSummaryDto>> ToSummary => r => new MaintenanceSummaryDto
        {
            RequestId = r.RequestId,
            RequestCode = r.RequestCode,
            EquipmentId = r.EquipmentId,
            AssetCode = r.Equipment!.AssetCode,
            EquipmentName = r.Equipment.EquipmentName,
            DepartmentCode = r.Equipment.Department!.Code,
            Location = r.Equipment.Location,
            IssueCategory = r.IssueCategory,
            Severity = r.Severity,
            Description = r.Description,
            RequestStatus = r.RequestStatus,
            SubmittedAt = r.SubmittedAt,
            ClosedAt = r.ClosedAt,
            ScheduledScheduleId = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => (int?)s.ScheduleId).FirstOrDefault(),
            ScheduledDate = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => (DateOnly?)s.ScheduleDate).FirstOrDefault(),
            ScheduledStart = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => (TimeOnly?)s.StartTime).FirstOrDefault(),
            ScheduledEnd = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => (TimeOnly?)s.EndTime).FirstOrDefault(),
            ScheduledType = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => s.ScheduleType).FirstOrDefault(),
            ScheduledStatus = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => s.ScheduleStatus).FirstOrDefault(),
            ScheduleNotes = Db.EquipmentSchedules
                .Where(s => s.MaintenanceRequestId == r.RequestId && !s.IsArchived && s.ScheduleStatus != "Cancelled")
                .Select(s => s.Description).FirstOrDefault(),
            ReporterUserId = r.ReporterUserId,
            ReportedBy = Db.Users.Where(u => u.UserId == r.ReporterUserId).Select(u => u.FullName).FirstOrDefault(),
            AssignedStaffUserId = Db.MaintenanceAssignments
                .Where(a => a.RequestId == r.RequestId && a.AssignmentStatus == "Active")
                .Select(a => (int?)a.StaffUserId).FirstOrDefault(),
            AssignedTo = Db.MaintenanceAssignments
                .Where(a => a.RequestId == r.RequestId && a.AssignmentStatus == "Active")
                .Select(a => Db.Users.Where(u => u.UserId == a.StaffUserId).Select(u => u.FullName).FirstOrDefault())
                .FirstOrDefault(),
            RepairCost = Db.MaintenanceLogs
                .Where(l => l.RequestId == r.RequestId)
                .OrderByDescending(l => l.MaintenanceLogId)
                .Select(l => l.RepairCost)
                .FirstOrDefault(),
        };

        private Task<MaintenanceSummaryDto> SummaryAsync(int id) =>
            Db.MaintenanceRequests.AsNoTracking().Where(r => r.RequestId == id).Select(ToSummary).FirstAsync();

        /// <summary>Loads a request in the caller's scope and checks it is in one of the allowed statuses.</summary>
        private async Task<(Caller? Caller, MaintenanceRequest? Request, IActionResult? Error)> LoadAsync(int id, params string[] allowedStatuses)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return (null, null, Unauthorized());
            var request = await Scoped(caller).Include(r => r.Equipment).FirstOrDefaultAsync(r => r.RequestId == id);
            if (request is null) return (caller, null, NotFound(new { message = "Maintenance request not found." }));
            if (!allowedStatuses.Contains(request.RequestStatus))
                return (caller, request, Fail(409, $"This request is {request.RequestStatus}; that action is not available now."));
            return (caller, request, null);
        }

        private Task<bool> IsAssignedAsync(int requestId, int userId) =>
            Db.MaintenanceAssignments.AnyAsync(a => a.RequestId == requestId && a.StaffUserId == userId && a.AssignmentStatus == "Active");

        /// <summary>Records a status change on the request's timeline and in the activity log.</summary>
        private void AddHistory(MaintenanceRequest request, Caller caller, string? from, string to, string note)
        {
            Db.MaintenanceRequestHistories.Add(new MaintenanceRequestHistory
            {
                RequestId = request.RequestId,
                ChangedByUserId = caller.UserId,
                FromStatus = from,
                ToStatus = to,
                Note = note.Length > 500 ? note[..500] : note,
            });
            var change = from is null || from == to ? to : $"{from} → {to}";
            LogActivity(caller.UserId, "Maintenance", $"{request.RequestCode} ({change}): {note}", request.EquipmentId);
        }

        private void Notify(int userId, MaintenanceRequest request, string title, string message) =>
            Db.Notifications.Add(new Notification
            {
                RecipientUserId = userId,
                EquipmentId = request.EquipmentId,
                RequestId = request.RequestId,
                NotificationType = "Maintenance",
                Title = title.Length > 150 ? title[..150] : title,
                Message = message,
            });

        /// <summary>Notifies every active Administrator of the department. Returns how many were notified.</summary>
        private Task<int> NotifyAdministratorsAsync(int departmentId, MaintenanceRequest request, string title, string message) =>
            NotifyDepartmentAdminsAsync(departmentId, "Maintenance", title, message, request.EquipmentId, request.RequestId);

        /// <summary>Tells the reporter and the assigned technician about a final outcome.</summary>
        private async Task NotifyParticipantsAsync(MaintenanceRequest request, string title, string message)
        {
            var technician = await Db.MaintenanceAssignments
                .Where(a => a.RequestId == request.RequestId && (a.AssignmentStatus == "Active" || a.AssignmentStatus == "Cancelled"))
                .OrderByDescending(a => a.AssignedAt)
                .Select(a => (int?)a.StaffUserId)
                .FirstOrDefaultAsync();
            foreach (var userId in new[] { request.ReporterUserId, technician }.Where(u => u is not null).Distinct())
                Notify(userId!.Value, request, title, message);
        }

        private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
