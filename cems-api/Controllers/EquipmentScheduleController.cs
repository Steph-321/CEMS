using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;
using cems_api.Services;

namespace cems_api.Controllers
{
    /// <summary>
    /// Equipment calendar.
    /// - SuperAdmin sees every schedule; Administrators and Staff only their own department's
    ///   (a schedule belongs to the department of its equipment).
    /// - Staff create one-off inspections and edit only schedules they created or coordinate.
    /// - Records are never deleted: archive hides a schedule, restore brings it back.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class EquipmentScheduleController : ApiControllerBase
    {
        private const string Managers = $"{Roles.SuperAdmin},{Roles.Administrator}";
        private static readonly string[] Types = { "Inspection appointment", "Equipment session", "Maintenance", "Inspection", "Appointment" };
        private static readonly string[] Statuses = { "Scheduled", "In Progress", "Completed", "Overdue", "Confirmed", "Approved", "Cancelled" };

        public EquipmentScheduleController(CemsDbContext db) : base(db) { }

        // ── GET /api/equipmentschedule ───────────────────────
        /// <summary>Every schedule in the caller's scope, archived included (flagged).</summary>
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            // shortcut: returns every schedule in scope; filter by month when the table grows large.
            var rows = await Query(caller).ToListAsync();
            return Ok(rows.Select(ToDto));
        }

        // ── POST /api/equipmentschedule ──────────────────────
        /// <summary>Creates one schedule, or a quarterly series when SeriesDates is given.</summary>
        [HttpPost]
        public async Task<IActionResult> Create([FromBody] ScheduleInput input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var isStaff = caller.Role == Roles.Staff;
            if (isStaff && !input.Type.Contains("Inspection")) return Fail(403, "Staff can create inspections only.");
            var extraDates = input.SeriesDates ?? new List<string>();
            if (extraDates.Count > 0 && (isStaff || !input.Type.Contains("Inspection")))
                return Fail(403, "Only administrators can create quarterly inspection series.");
            if (extraDates.Count > 11) return Fail(400, "A series can have at most 12 occurrences.");
            if (input.MaintenanceRequestId is not null)
            {
                if (caller.Role != Roles.Administrator && caller.Role != Roles.SuperAdmin)
                    return Fail(403, "Only administrators can schedule work for a maintenance report.");
                if (extraDates.Count > 0) return Fail(400, "A maintenance report schedule cannot be a series.");
                if (input.Type != "Inspection" && input.Type != "Maintenance")
                    return Fail(400, "Choose Inspection or Maintenance for a reported-equipment schedule.");

                var request = await Db.MaintenanceRequests
                    .Include(r => r.Equipment)
                    .FirstOrDefaultAsync(r => r.RequestId == input.MaintenanceRequestId);
                if (request is null || request.Equipment is null || !caller.CanAccessDepartment(request.Equipment.DepartmentId))
                    return Fail(404, "Maintenance request not found.");
                if (request.EquipmentId != input.EquipmentId)
                    return Fail(400, "The schedule equipment must match the reported equipment.");
                if (request.RequestStatus is "Completed" or "Unserviceable" or "Cancelled")
                    return Fail(409, "A closed maintenance request cannot be scheduled.");
                if (await Db.EquipmentSchedules.AnyAsync(s => s.MaintenanceRequestId == request.RequestId
                    && !s.IsArchived && s.ScheduleStatus != "Cancelled"))
                    return Fail(409, "This report already has an active schedule. Update that schedule instead.");
            }

            var (fields, error) = await ValidateAsync(input, caller);
            if (error is not null) return error;
            var dates = new List<DateOnly> { fields!.Date };
            foreach (var value in extraDates)
            {
                if (!DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var extra))
                    return Fail(400, "A series date is not valid.");
                dates.Add(extra);
            }
            if (dates.Any(d => d < Today)) return Fail(400, "Schedules can only be set for today or future dates.");

            var seriesId = dates.Count > 1 ? Guid.NewGuid().ToString() : null;
            var created = dates.Select((date, index) => new EquipmentSchedule
            {
                EquipmentId = input.EquipmentId,
                MaintenanceRequestId = input.MaintenanceRequestId,
                StaffUserId = input.CoordinatorUserId,
                Title = input.Title.Trim(),
                ScheduleType = input.Type,
                ScheduleDate = date,
                StartTime = fields.Start,
                EndTime = fields.End,
                Location = Clean(input.Location),
                Description = Clean(input.Description),
                CreatedByUserId = caller.UserId,
                SeriesId = seriesId,
                OccurrenceIndex = seriesId is null ? null : index,
                OccurrenceCount = seriesId is null ? null : dates.Count,
            }).ToList();
            Db.EquipmentSchedules.AddRange(created);
            await Db.SaveChangesAsync();
            await NotifyChangeAsync(created[0], "created", caller, created.Count);

            var ids = created.Select(s => s.ScheduleId).ToList();
            var rows = await Query(caller, ids).ToListAsync();
            return Ok(rows.Select(ToDto));
        }

        // ── PUT /api/equipmentschedule/{id} ──────────────────
        [HttpPut("{id:int}")]
        public async Task<IActionResult> Update(int id, [FromBody] ScheduleInput input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var schedule = await FindEditableAsync(id, caller, creatorOnly: false);
            if (schedule is null) return Fail(404, "Schedule not found, or you cannot edit it.");
            if (caller.Role == Roles.Staff && !input.Type.Contains("Inspection")) return Fail(403, "Staff can schedule inspections only.");
            if (schedule.MaintenanceRequestId is not null)
            {
                if (input.EquipmentId != schedule.EquipmentId)
                    return Fail(400, "The schedule equipment must match the reported equipment.");
                if (input.Type != "Inspection" && input.Type != "Maintenance")
                    return Fail(400, "Choose Inspection or Maintenance for a reported-equipment schedule.");
                if (!schedule.IsArchived && (input.Status ?? schedule.ScheduleStatus) != "Cancelled"
                    && await Db.EquipmentSchedules.AnyAsync(s => s.ScheduleId != id
                        && s.MaintenanceRequestId == schedule.MaintenanceRequestId
                        && !s.IsArchived && s.ScheduleStatus != "Cancelled"))
                    return Fail(409, "This report already has another active schedule.");
            }
            if (input.Status is not null && !Statuses.Contains(input.Status)) return Fail(400, "Choose a valid status.");
            if (await Db.Inspections.AnyAsync(i => i.ScheduleId == id))
                return Fail(409, "This inspection already has a recorded result, so it can no longer be changed.");
            // An inspection is completed by recording its result (POST /api/inspections), never by status alone.
            if (input.Status == "Completed" && schedule.ScheduleStatus != "Completed" && ScheduleNotifier.IsInspection(schedule))
                return Fail(400, "Record the inspection result to complete this inspection.");

            var (fields, error) = await ValidateAsync(input, caller, schedule.StaffUserId);
            if (error is not null) return error;
            if (fields!.Date != schedule.ScheduleDate && fields.Date < Today)
                return Fail(400, "Schedules can only be set for today or future dates.");

            schedule.EquipmentId = input.EquipmentId;
            schedule.StaffUserId = input.CoordinatorUserId;
            schedule.Title = input.Title.Trim();
            schedule.ScheduleType = input.Type;
            schedule.ScheduleDate = fields.Date;
            schedule.StartTime = fields.Start;
            schedule.EndTime = fields.End;
            schedule.Location = Clean(input.Location);
            schedule.Description = Clean(input.Description);
            if (input.Status is not null) schedule.ScheduleStatus = input.Status;
            await Db.SaveChangesAsync();
            await NotifyChangeAsync(schedule, "updated", caller);
            return Ok(ToDto(await Query(caller, new[] { id }).FirstAsync()));
        }

        // ── PATCH /api/equipmentschedule/{id}/cancel ─────────
        [HttpPatch("{id:int}/cancel")]
        public async Task<IActionResult> Cancel(int id, [FromBody] CancelScheduleRequest? request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var schedule = await FindEditableAsync(id, caller, creatorOnly: true);
            if (schedule is null) return Fail(404, "Schedule not found, or you cannot cancel it.");
            schedule.ScheduleStatus = "Cancelled";
            schedule.CancelledAt = DateTime.UtcNow;
            schedule.CancelledByUserId = caller.UserId;
            schedule.CancellationReason = Clean(request?.Reason);
            await Db.SaveChangesAsync();
            await NotifyChangeAsync(schedule, "canceled", caller);
            return NoContent();
        }

        // Records are never deleted. Archive hides a record; restore brings it back.
        [HttpPatch("{id:int}/archive")]
        public async Task<IActionResult> Archive(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var schedule = await FindEditableAsync(id, caller, creatorOnly: true);
            if (schedule is null) return Fail(404, "Schedule not found, or you cannot archive it.");
            schedule.IsArchived = true;
            schedule.ArchivedAt = DateTime.UtcNow;
            await Db.SaveChangesAsync();
            await NotifyChangeAsync(schedule, "archived", caller);
            return NoContent();
        }

        [HttpPatch("{id:int}/restore")]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Restore(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var schedule = await FindEditableAsync(id, caller, creatorOnly: false);
            if (schedule is null) return Fail(404, "Schedule not found.");
            if (schedule.MaintenanceRequestId is not null
                && await Db.EquipmentSchedules.AnyAsync(s => s.ScheduleId != id
                    && s.MaintenanceRequestId == schedule.MaintenanceRequestId
                    && !s.IsArchived && s.ScheduleStatus != "Cancelled"))
                return Fail(409, "This report already has another active schedule.");
            schedule.IsArchived = false;
            schedule.ArchivedAt = null;
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── Helpers ──────────────────────────────────────────

        private static DateOnly Today => DateOnly.FromDateTime(DateTime.Now);

        /// <summary>Tells the coordinator, the department's Administrators and the SuperAdmins (not the actor) about a change.</summary>
        private async Task NotifyChangeAsync(EquipmentSchedule schedule, string action, Caller caller, int count = 1)
        {
            var actorName = await Db.Users.Where(u => u.UserId == caller.UserId).Select(u => u.FullName).FirstAsync();
            var kind = ScheduleNotifier.IsInspection(schedule) ? "Inspection" : "Schedule";
            var summary = count > 1 ? $" ({count} occurrences)" : "";
            await ScheduleNotifier.NotifyAsync(Db, schedule, $"{kind} {action}",
                $"{schedule.Title}{summary} was {action} by {actorName}.", excludeUserId: caller.UserId, includeSuperAdmins: true);
            LogActivity(caller.UserId, kind, $"{kind} \"{schedule.Title}\" on {schedule.ScheduleDate:yyyy-MM-dd}{summary} was {action}.", schedule.EquipmentId);
            await Db.SaveChangesAsync();
        }

        private record ScheduleRow(EquipmentSchedule Schedule, string EquipmentName, string AssetCode, string DepartmentCode,
            string? CoordinatorName, string? CreatedByName, int? InspectionId, string? InspectionOutcome);

        private record ParsedFields(DateOnly Date, TimeOnly Start, TimeOnly End);

        /// <summary>Schedules whose equipment is in the caller's department (SuperAdmin: all), optionally only the given ids.</summary>
        private IQueryable<ScheduleRow> Query(Caller caller, ICollection<int>? ids = null) =>
            from s in Db.EquipmentSchedules.AsNoTracking()
            join e in Db.Equipment on s.EquipmentId equals e.EquipmentId
            where (caller.IsSuperAdmin || e.DepartmentId == caller.DepartmentId) && (ids == null || ids.Contains(s.ScheduleId))
            orderby s.ScheduleDate, s.StartTime
            select new ScheduleRow(
                s,
                e.EquipmentName,
                e.AssetCode,
                e.Department!.Code,
                Db.Users.Where(u => u.UserId == s.StaffUserId).Select(u => u.FullName).FirstOrDefault(),
                Db.Users.Where(u => u.UserId == s.CreatedByUserId).Select(u => u.FullName).FirstOrDefault(),
                Db.Inspections.Where(i => i.ScheduleId == s.ScheduleId).Select(i => (int?)i.InspectionId).FirstOrDefault(),
                Db.Inspections.Where(i => i.ScheduleId == s.ScheduleId).Select(i => i.Outcome).FirstOrDefault());

        /// <summary>
        /// A tracked schedule the caller may change. Managers: anything in their department.
        /// Staff: schedules they created, or (when not creatorOnly) coordinate.
        /// </summary>
        private async Task<EquipmentSchedule?> FindEditableAsync(int id, Caller caller, bool creatorOnly)
        {
            var schedule = await Db.EquipmentSchedules.FirstOrDefaultAsync(s => s.ScheduleId == id);
            if (schedule is null) return null;
            var departmentId = await Db.Equipment.Where(e => e.EquipmentId == schedule.EquipmentId).Select(e => e.DepartmentId).FirstAsync();
            if (!caller.CanAccessDepartment(departmentId)) return null;
            if (caller.Role != Roles.Staff) return schedule;
            var isCreator = schedule.CreatedByUserId == caller.UserId;
            return isCreator || (!creatorOnly && schedule.StaffUserId == caller.UserId) ? schedule : null;
        }

        /// <summary>Checks the fields shared by create and edit; the equipment and coordinator must be in the caller's scope.</summary>
        private async Task<(ParsedFields?, ObjectResult?)> ValidateAsync(ScheduleInput input, Caller caller, int? currentCoordinatorId = null)
        {
            if (string.IsNullOrWhiteSpace(input.Title)) return (null, Fail(400, "Enter a title."));
            if (!Types.Contains(input.Type)) return (null, Fail(400, "Choose a valid schedule type."));
            if (!DateOnly.TryParseExact(input.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
                return (null, Fail(400, "Enter a valid date."));
            if (!TimeOnly.TryParseExact(input.Start, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var start)
                || !TimeOnly.TryParseExact(input.End, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var end))
                return (null, Fail(400, "Enter valid start and end times."));
            if (end <= start) return (null, Fail(400, "End time must be later than start time."));

            var equipment = await Db.Equipment.AsNoTracking()
                .Where(e => e.EquipmentId == input.EquipmentId && !e.IsArchived)
                .Select(e => new { e.DepartmentId, e.AvailabilityStatus })
                .FirstOrDefaultAsync();
            if (equipment is null || !caller.CanAccessDepartment(equipment.DepartmentId))
                return (null, Fail(400, "Select equipment from your department."));
            if (equipment.AvailabilityStatus == "Retired")
                return (null, Fail(409, "This equipment is retired, so it can no longer be scheduled."));

            var coordinator = await Db.Users.AsNoTracking()
                .Where(u => u.UserId == input.CoordinatorUserId && u.AccountStatus == "Active")
                .Select(u => new { u.DepartmentId, RoleName = u.Role!.RoleName })
                .FirstOrDefaultAsync();
            if (coordinator is null)
                return (null, Fail(400, "The coordinator must be an active technician in the equipment's department."));
            // Older schedules may already have an admin as coordinator; they can be saved with it unchanged.
            if (input.CoordinatorUserId != currentCoordinatorId
                && (coordinator.RoleName != Roles.Staff || coordinator.DepartmentId != equipment.DepartmentId))
                return (null, Fail(400, "The coordinator must be an active technician in the equipment's department."));
            if (caller.Role == Roles.Staff && input.CoordinatorUserId != caller.UserId)
                return (null, Fail(403, "Staff can only coordinate their own inspections."));

            return (new ParsedFields(date, start, end), null);
        }

        private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

        /// <summary>The shape the calendar page already uses (ids as strings, dates yyyy-MM-dd, times HH:mm).</summary>
        private static object ToDto(ScheduleRow row)
        {
            var s = row.Schedule;
            return new
            {
                id = $"SCH-{s.ScheduleId:000}",
                scheduleId = s.ScheduleId,
                maintenanceRequestId = s.MaintenanceRequestId,
                title = s.Title,
                equipmentId = s.EquipmentId,
                equipment = $"{row.EquipmentName} · {row.AssetCode}",
                department = row.DepartmentCode,
                type = s.ScheduleType,
                status = s.ScheduleStatus,
                date = s.ScheduleDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                start = s.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture),
                end = s.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture),
                location = s.Location ?? "",
                coordinator = row.CoordinatorName ?? "",
                assignedToUserId = s.StaffUserId.ToString(CultureInfo.InvariantCulture),
                description = s.Description ?? "",
                createdByUserId = s.CreatedByUserId?.ToString(CultureInfo.InvariantCulture),
                createdByName = row.CreatedByName,
                frequency = s.SeriesId is null ? "manual" : "quarterly",
                seriesId = s.SeriesId,
                occurrenceIndex = s.OccurrenceIndex,
                occurrenceCount = s.OccurrenceCount,
                cancelledAt = s.CancelledAt,
                archived = s.IsArchived,
                archivedAt = s.ArchivedAt,
                isInspection = ScheduleNotifier.IsInspection(s),
                inspectionId = row.InspectionId,
                inspectionOutcome = row.InspectionOutcome,
            };
        }
    }
}
