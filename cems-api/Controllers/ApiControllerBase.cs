using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>The signed-in user making the request.</summary>
    public record Caller(int UserId, string Role, int? DepartmentId)
    {
        public bool IsSuperAdmin => Role == Roles.SuperAdmin;

        /// <summary>SuperAdmin sees every department; everyone else only their own.</summary>
        public bool CanAccessDepartment(int departmentId) => IsSuperAdmin || DepartmentId == departmentId;
    }

    public abstract class ApiControllerBase : ControllerBase
    {
        protected readonly CemsDbContext Db;

        protected ApiControllerBase(CemsDbContext db) => Db = db;

        /// <summary>
        /// Looks the caller up in the database instead of trusting the token's claims,
        /// so a deactivation or department change takes effect on the next request.
        /// Returns null when the token's user no longer exists or is deactivated.
        /// </summary>
        protected async Task<Caller?> GetCallerAsync()
        {
            var id = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            if (!int.TryParse(id, out var userId)) return null;

            return await Db.Users
                .AsNoTracking()
                .Where(u => u.UserId == userId && u.AccountStatus == "Active")
                .Select(u => new Caller(u.UserId, u.Role!.RoleName, u.DepartmentId))
                .FirstOrDefaultAsync();
        }

        /// <summary>Changes equipment availability/condition and records it in the equipment's history.</summary>
        protected void SetEquipmentStatus(Equipment equipment, string status, string? condition, Caller caller, string note)
        {
            if (equipment.AvailabilityStatus == status && (condition is null || equipment.Condition == condition)) return;
            Db.EquipmentStatusHistories.Add(new EquipmentStatusHistory
            {
                EquipmentId = equipment.EquipmentId,
                ChangedByUserId = caller.UserId,
                PreviousStatus = equipment.AvailabilityStatus,
                NewStatus = status,
                PreviousCondition = equipment.Condition,
                NewCondition = condition ?? equipment.Condition,
                ChangeNotes = note,
            });
            Db.EquipmentActivityLogs.Add(new EquipmentActivityLog
            {
                EquipmentId = equipment.EquipmentId,
                PerformedByUserId = caller.UserId,
                ActivityType = "Status Change",
                ActivityDescription = $"{equipment.AssetCode}: {equipment.AvailabilityStatus} → {status}. {note}",
            });
            equipment.AvailabilityStatus = status;
            if (condition is not null) equipment.Condition = condition;
            equipment.UpdatedAt = DateTime.UtcNow;
        }

        /// <summary>Error response in the same { message } shape AuthController already uses.</summary>
        protected ObjectResult Fail(int status, string message) => StatusCode(status, new { message });
    }
}
