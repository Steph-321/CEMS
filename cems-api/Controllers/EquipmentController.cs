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
    /// Equipment register.
    /// - Everyone signed in can read; Administrators and Staff only see their own department.
    /// - Administrators register equipment for their own department.
    /// - Administrators and SuperAdmins can edit, archive, and restore.
    /// - Records are never deleted (see CemsDbContext.SaveChanges).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class EquipmentController : ApiControllerBase
    {
        private const string Managers = $"{Roles.SuperAdmin},{Roles.Administrator}";
        /// <summary>Only department Administrators register new equipment; the SuperAdmin oversees and corrects.</summary>
        private const string Registrars = Roles.Administrator;
        private static readonly string[] Conditions = { "Good", "Fair", "Needs Repair", "Unserviceable" };
        private static readonly string[] Statuses = { "Available", "Under Maintenance", "Out of Service", "Retired" };
        /// <summary>
        /// Statuses an administrator may set by hand. "Under Maintenance" is set by the maintenance workflow and
        /// "Retired" only by an approved retirement assessment, so the register cannot skip either workflow.
        /// </summary>
        private static readonly string[] ManualStatuses = { "Available", "Out of Service" };
        private static readonly string[] OpenRequestStatuses = { "Unassigned", "Assigned", "In Progress", "For Review" };

        private const string ConcurrentSaveMessage = "Another user registered equipment at the same moment. Please save again.";

        /// <summary>One asset to create: its details, owning department, and serial (null = added later).</summary>
        private record NewAsset(EquipmentInput Input, Department Department, string? Serial);

        public EquipmentController(CemsDbContext db) : base(db) { }

        // ── GET /api/equipment ───────────────────────────────
        /// <summary>All equipment in the caller's scope, archived included (flagged), newest first.</summary>
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            // shortcut: returns the whole register in one call; add paging when it passes a few thousand rows.
            var list = await Scoped(caller)
                .OrderByDescending(e => e.CreatedAt)
                .ThenByDescending(e => e.EquipmentId)
                .Select(ToDto)
                .ToListAsync();
            return Ok(list);
        }

        // ── GET /api/equipment/{id} ──────────────────────────
        [HttpGet("{id:int}")]
        public async Task<IActionResult> GetById(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var dto = await Scoped(caller).Where(e => e.EquipmentId == id).Select(ToDto).FirstOrDefaultAsync();
            return dto is null ? NotFound(new { message = "Equipment not found." }) : Ok(dto);
        }

        // ── GET /api/equipment/{id}/history ──────────────────
        /// <summary>Status/condition history and activity for one asset, newest first.</summary>
        [HttpGet("{id:int}/history")]
        public async Task<IActionResult> GetHistory(int id)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();
            if (!await Scoped(caller).AnyAsync(e => e.EquipmentId == id))
                return NotFound(new { message = "Equipment not found." });

            var activity = await Db.EquipmentActivityLogs.AsNoTracking()
                .Where(a => a.EquipmentId == id)
                .OrderByDescending(a => a.ActivityAt)
                .Select(a => new
                {
                    a.ActivityType,
                    a.ActivityDescription,
                    a.ActivityAt,
                    PerformedBy = Db.Users.Where(u => u.UserId == a.PerformedByUserId).Select(u => u.FullName).FirstOrDefault(),
                })
                .ToListAsync();
            return Ok(activity);
        }

        // ── GET /api/equipment/next-code ─────────────────────
        /// <summary>
        /// Preview of the asset code the next registration will get (the code the QR label holds),
        /// e.g. prefix "COTE-2026-" and nextNumber 31 → COTE-2026-00031. The final code is confirmed
        /// on save, in case someone else registers equipment in between.
        /// </summary>
        [HttpGet("next-code")]
        [Authorize(Roles = Registrars)]
        public async Task<IActionResult> NextCode([FromQuery] int departmentId, [FromQuery] DateOnly assetDate)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var id = caller.IsSuperAdmin ? departmentId : caller.DepartmentId ?? 0;
            var code = await Db.Departments.AsNoTracking().Where(d => d.DepartmentId == id).Select(d => d.Code).FirstOrDefaultAsync();
            if (code is null) return Fail(400, "Select a department.");

            var year = assetDate == default ? DateTime.Today.Year : assetDate.Year;
            var prefix = $"{code}-{year}-";
            return Ok(new { prefix, nextNumber = await LastAssetNumberAsync(prefix) + 1 });
        }

        // ── POST /api/equipment ──────────────────────────────
        [HttpPost]
        [Authorize(Roles = Registrars)]
        public async Task<IActionResult> Create([FromBody] EquipmentInput input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var (department, status, message) = await ValidateAsync(input, caller, new[] { input.SerialNumber }, excludeId: null);
            if (message is not null) return Fail(status, message);

            var created = await SaveNewAssetsAsync(new() { new(input, department!, input.SerialNumber) }, caller, batchNote: "");
            if (created is null) return Fail(409, ConcurrentSaveMessage);
            return CreatedAtAction(nameof(GetById), new { id = created[0].EquipmentId }, created[0]);
        }

        // ── POST /api/equipment/bulk ─────────────────────────
        /// <summary>
        /// Registers several identical units from one delivery in a single all-or-nothing save.
        /// If any unit fails validation (e.g. a duplicate serial), nothing is saved.
        /// </summary>
        [HttpPost("bulk")]
        [Authorize(Roles = Registrars)]
        public async Task<IActionResult> CreateBulk([FromBody] BulkEquipmentRequest request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var (department, status, message) = await ValidateAsync(request.Details, caller, request.SerialNumbers, excludeId: null);
            if (message is not null) return Fail(status, message);

            var reference = Clean(request.Details.DeliveryReference);
            var note = $" as part of a delivery of {request.SerialNumbers.Count}{(reference is null ? "" : $" ({reference})")}";
            var items = request.SerialNumbers.Select(serial => new NewAsset(request.Details, department!, serial)).ToList();
            var created = await SaveNewAssetsAsync(items, caller, note);
            if (created is null) return Fail(409, ConcurrentSaveMessage);
            return Ok(created);
        }

        // ── POST /api/equipment/import ───────────────────────
        /// <summary>
        /// Registers rows from an uploaded spreadsheet (each row can differ). All or nothing:
        /// the first invalid row is reported as "Row N: ..." and nothing is saved.
        /// </summary>
        [HttpPost("import")]
        [Authorize(Roles = Registrars)]
        public async Task<IActionResult> Import([FromBody] EquipmentImportRequest request)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            // Duplicate serials across rows are checked once for the whole file.
            var serialCheck = await ValidateSerialsAsync(request.Items.Select(i => i.SerialNumber), excludeId: null);
            if (serialCheck.Message is not null) return Fail(serialCheck.Status, serialCheck.Message);

            var items = new List<NewAsset>();
            for (var i = 0; i < request.Items.Count; i++)
            {
                var row = request.Items[i];
                var (department, status, message) = await ValidateAsync(row, caller, Array.Empty<string?>(), excludeId: null);
                if (message is not null) return Fail(status, $"Row {i + 1}: {message}");
                items.Add(new NewAsset(row, department!, row.SerialNumber));
            }

            var created = await SaveNewAssetsAsync(items, caller, $" from a spreadsheet import of {items.Count}");
            if (created is null) return Fail(409, ConcurrentSaveMessage);
            return Ok(created);
        }

        // ── PUT /api/equipment/{id} ──────────────────────────
        [HttpPut("{id:int}")]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Update(int id, [FromBody] EquipmentInput input)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var asset = await Scoped(caller).FirstOrDefaultAsync(e => e.EquipmentId == id);
            if (asset is null) return NotFound(new { message = "Equipment not found." });
            if (asset.IsArchived) return Fail(409, "Restore this equipment before editing it.");

            var (department, status, message) = await ValidateAsync(input, caller, new[] { input.SerialNumber }, excludeId: id);
            if (message is not null) return Fail(status, message);

            if (input.AvailabilityStatus != asset.AvailabilityStatus)
            {
                if (!ManualStatuses.Contains(asset.AvailabilityStatus))
                    return Fail(409, $"{asset.AssetCode} is {asset.AvailabilityStatus}; that status is managed by its {(asset.AvailabilityStatus == "Retired" ? "retirement assessment" : "maintenance request")}, not by editing.");
                if (!ManualStatuses.Contains(input.AvailabilityStatus))
                    return Fail(400, input.AvailabilityStatus == "Retired"
                        ? "Retire equipment through a retirement assessment; the SuperAdmin approves it."
                        : "Equipment goes Under Maintenance when a technician starts a maintenance request.");
                var openRequest = await OpenRequestCodeAsync(asset.EquipmentId);
                if (openRequest is not null)
                    return Fail(409, $"{asset.AssetCode} has an open maintenance request ({openRequest}); its status follows that request.");
            }

            var previousStatus = asset.AvailabilityStatus;
            var previousCondition = asset.Condition;
            Apply(asset, input, department!.DepartmentId);
            asset.SerialNumber = Clean(input.SerialNumber);
            asset.UpdatedAt = DateTime.UtcNow;

            if (previousStatus != asset.AvailabilityStatus || previousCondition != asset.Condition)
            {
                Db.EquipmentStatusHistories.Add(new EquipmentStatusHistory
                {
                    EquipmentId = asset.EquipmentId,
                    ChangedByUserId = caller.UserId,
                    PreviousStatus = previousStatus,
                    NewStatus = asset.AvailabilityStatus,
                    PreviousCondition = previousCondition,
                    NewCondition = asset.Condition,
                    ChangeNotes = "Updated from the equipment register.",
                });
            }
            Log(asset.EquipmentId, caller, "Updated", $"{asset.AssetCode} details were updated.");

            if (!await TrySaveAsync()) return Fail(409, "This serial number is already registered to other equipment.");
            return Ok(await Db.Equipment.Where(e => e.EquipmentId == id).Select(ToDto).FirstAsync());
        }

        // ── PATCH /api/equipment/{id}/archive | restore ──────
        [HttpPatch("{id:int}/archive")]
        [Authorize(Roles = Managers)]
        public Task<IActionResult> Archive(int id) => SetArchived(id, true);

        [HttpPatch("{id:int}/restore")]
        [Authorize(Roles = Managers)]
        public Task<IActionResult> Restore(int id) => SetArchived(id, false);

        private async Task<IActionResult> SetArchived(int id, bool archived)
        {
            var caller = await GetCallerAsync();
            if (caller is null) return Unauthorized();

            var asset = await Scoped(caller).FirstOrDefaultAsync(e => e.EquipmentId == id);
            if (asset is null) return NotFound(new { message = "Equipment not found." });
            if (asset.IsArchived == archived) return NoContent();
            if (archived && await OpenRequestCodeAsync(asset.EquipmentId) is { } openRequest)
                return Fail(409, $"Close or cancel {openRequest} before archiving {asset.AssetCode}.");

            asset.IsArchived = archived;
            asset.ArchivedAt = archived ? DateTime.UtcNow : null;
            asset.UpdatedAt = DateTime.UtcNow;
            Log(asset.EquipmentId, caller, archived ? "Archived" : "Restored",
                $"{asset.AssetCode} was {(archived ? "archived" : "restored")}.");
            await Db.SaveChangesAsync();
            return NoContent();
        }

        // ── Helpers ──────────────────────────────────────────

        private IQueryable<Equipment> Scoped(Caller caller) => caller.IsSuperAdmin
            ? Db.Equipment
            : Db.Equipment.Where(e => e.DepartmentId == caller.DepartmentId);

        private static readonly Expression<Func<Equipment, EquipmentDto>> ToDto = e => new EquipmentDto
        {
            EquipmentId = e.EquipmentId,
            AssetCode = e.AssetCode,
            StaffAssetTag = e.StaffAssetTag,
            EquipmentName = e.EquipmentName,
            Brand = e.Brand,
            Model = e.Model,
            SerialNumber = e.SerialNumber,
            CategoryId = e.CategoryId,
            CategoryName = e.Category!.CategoryName,
            DepartmentId = e.DepartmentId,
            DepartmentCode = e.Department!.Code,
            Location = e.Location,
            AssetDate = e.AssetDate,
            AcquisitionCost = e.AcquisitionCost,
            Condition = e.Condition,
            AvailabilityStatus = e.AvailabilityStatus,
            UsefulLifeYears = e.UsefulLifeYears,
            ResidualValue = e.ResidualValue,
            WarrantyCoverage = e.WarrantyCoverage,
            WarrantyExpiry = e.WarrantyExpiry,
            DeliveryReference = e.DeliveryReference,
            IsArchived = e.IsArchived,
            ArchivedAt = e.ArchivedAt,
            CreatedAt = e.CreatedAt,
            UpdatedAt = e.UpdatedAt,
        };

        private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

        private Task<string?> OpenRequestCodeAsync(int equipmentId) =>
            Db.MaintenanceRequests.Where(r => r.EquipmentId == equipmentId && OpenRequestStatuses.Contains(r.RequestStatus))
                .Select(r => r.RequestCode).FirstOrDefaultAsync();

        /// <summary>
        /// Checks business rules the DTO attributes cannot express.
        /// Returns the department the asset will belong to, or a status code and message.
        /// </summary>
        private async Task<(Department? Department, int Status, string? Message)> ValidateAsync(
            EquipmentInput input, Caller caller, IEnumerable<string?> serials, int? excludeId)
        {
            if (string.IsNullOrWhiteSpace(input.EquipmentName))
                return (null, 400, "Equipment name is required.");
            if (!Conditions.Contains(input.Condition))
                return (null, 400, $"Condition must be one of: {string.Join(", ", Conditions)}.");
            if (!Statuses.Contains(input.AvailabilityStatus))
                return (null, 400, $"Availability status must be one of: {string.Join(", ", Statuses)}.");
            if (excludeId is null && !ManualStatuses.Contains(input.AvailabilityStatus))
                return (null, 400, "New equipment is registered as Available or Out of Service.");
            if (input.AssetDate == default || input.AssetDate > DateOnly.FromDateTime(DateTime.Today))
                return (null, 400, "Date received is required and cannot be in the future.");
            if (input.WarrantyExpiry is not null && input.WarrantyExpiry < input.AssetDate)
                return (null, 400, "Warranty expiry cannot be before the date received.");
            if (input.ResidualValue > input.AcquisitionCost)
                return (null, 400, "Residual value cannot be higher than the acquisition cost.");

            // Administrators always register into their own department, whatever the request says.
            var departmentId = caller.IsSuperAdmin ? input.DepartmentId : caller.DepartmentId ?? 0;
            var department = await Db.Departments.AsNoTracking().FirstOrDefaultAsync(d => d.DepartmentId == departmentId);
            if (department is null || !department.IsActive || department.IsArchived)
                return (null, 400, "Select an active department.");

            var category = await Db.EquipmentCategories.AsNoTracking().FirstOrDefaultAsync(c => c.CategoryId == input.CategoryId);
            if (category is null || category.IsArchived)
                return (null, 400, "Select an active category.");

            var serialCheck = await ValidateSerialsAsync(serials, excludeId);
            if (serialCheck.Message is not null) return (null, serialCheck.Status, serialCheck.Message);

            return (department, 200, null);
        }

        /// <summary>Serials must be unique within the request and across the whole register.</summary>
        private async Task<(int Status, string? Message)> ValidateSerialsAsync(IEnumerable<string?> serials, int? excludeId)
        {
            var cleaned = serials.Select(Clean).Where(s => s is not null).Select(s => s!).ToList();
            var repeated = cleaned.GroupBy(s => s, StringComparer.OrdinalIgnoreCase).FirstOrDefault(g => g.Count() > 1);
            if (repeated is not null)
                return (400, $"Serial number {repeated.Key} is entered more than once.");
            if (cleaned.Count == 0) return (200, null);

            var taken = await Db.Equipment.AsNoTracking()
                .Where(e => e.SerialNumber != null && cleaned.Contains(e.SerialNumber) && e.EquipmentId != excludeId)
                .Select(e => new { e.SerialNumber, e.AssetCode })
                .FirstOrDefaultAsync();
            return taken is null
                ? (200, null)
                : (409, $"Serial number {taken.SerialNumber} is already registered as {taken.AssetCode}.");
        }

        private static void Apply(Equipment asset, EquipmentInput input, int departmentId)
        {
            asset.DepartmentId = departmentId;
            asset.CategoryId = input.CategoryId;
            asset.EquipmentName = input.EquipmentName.Trim();
            asset.Brand = Clean(input.Brand);
            asset.Model = Clean(input.Model);
            asset.StaffAssetTag = Clean(input.StaffAssetTag);
            asset.Location = Clean(input.Location);
            asset.AssetDate = input.AssetDate;
            asset.AcquisitionCost = input.AcquisitionCost;
            asset.Condition = input.Condition;
            asset.AvailabilityStatus = input.AvailabilityStatus;
            asset.UsefulLifeYears = input.UsefulLifeYears;
            asset.ResidualValue = input.ResidualValue;
            asset.WarrantyCoverage = Clean(input.WarrantyCoverage);
            asset.WarrantyExpiry = input.WarrantyExpiry;
            asset.DeliveryReference = Clean(input.DeliveryReference);
        }

        /// <summary>
        /// Creates the given assets with generated asset codes, an initial status-history row and an
        /// activity entry each. All or nothing. Returns null when another save took the same asset codes first.
        /// </summary>
        private async Task<List<EquipmentDto>?> SaveNewAssetsAsync(List<NewAsset> items, Caller caller, string batchNote)
        {
            await using var transaction = await Db.Database.BeginTransactionAsync();

            // Next running number per department + year prefix, loaded once per prefix.
            var nextNumber = new Dictionary<string, int>();
            var assets = new List<Equipment>();
            foreach (var item in items)
            {
                var prefix = $"{item.Department.Code}-{item.Input.AssetDate.Year}-";
                if (!nextNumber.ContainsKey(prefix)) nextNumber[prefix] = await LastAssetNumberAsync(prefix);
                nextNumber[prefix]++;

                var asset = new Equipment
                {
                    AssetCode = $"{prefix}{nextNumber[prefix]:D5}",
                    SerialNumber = Clean(item.Serial),
                    CreatedAt = DateTime.UtcNow,
                };
                Apply(asset, item.Input, item.Department.DepartmentId);
                assets.Add(asset);
            }

            Db.Equipment.AddRange(assets);
            if (!await TrySaveAsync()) return null;

            foreach (var asset in assets)
            {
                Db.EquipmentStatusHistories.Add(new EquipmentStatusHistory
                {
                    EquipmentId = asset.EquipmentId,
                    ChangedByUserId = caller.UserId,
                    NewStatus = asset.AvailabilityStatus,
                    NewCondition = asset.Condition,
                    ChangeNotes = "Initial registration.",
                });
                Log(asset.EquipmentId, caller, "Registered", $"{asset.AssetCode} was registered{batchNote}.");
            }
            await Db.SaveChangesAsync();
            await transaction.CommitAsync();

            var ids = assets.Select(a => a.EquipmentId).ToList();
            return await Db.Equipment.AsNoTracking()
                .Where(e => ids.Contains(e.EquipmentId))
                .OrderBy(e => e.AssetCode)
                .Select(ToDto)
                .ToListAsync();
        }

        /// <summary>
        /// Asset codes look like COTE-2026-00031: department, year received, running number.
        /// Returns the highest number used so far for the prefix. The unique index on AssetCode
        /// stops two simultaneous saves from sharing a code.
        /// </summary>
        private async Task<int> LastAssetNumberAsync(string prefix)
        {
            var existing = await Db.Equipment.AsNoTracking()
                .Where(e => e.AssetCode.StartsWith(prefix))
                .Select(e => e.AssetCode)
                .ToListAsync();
            return existing
                .Select(code => int.TryParse(code[prefix.Length..], out var n) ? n : 0)
                .DefaultIfEmpty(0)
                .Max();
        }

        private void Log(int equipmentId, Caller caller, string type, string description) =>
            Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
            {
                EquipmentId = equipmentId,
                PerformedByUserId = caller.UserId,
                ActivityType = type,
                ActivityDescription = description,
            });

        /// <summary>Saves, turning a unique-index clash (asset code or serial) into false instead of a 500.</summary>
        private async Task<bool> TrySaveAsync()
        {
            try
            {
                await Db.SaveChangesAsync();
                return true;
            }
            catch (DbUpdateException ex) when (ex.InnerException?.Message.Contains("duplicate key") == true)
            {
                Db.ChangeTracker.Clear();
                return false;
            }
        }
    }
}
