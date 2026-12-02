using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Department",
                columns: table => new
                {
                    DepartmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Code = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    DepartmentHead = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    ContactEmail = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Department", x => x.DepartmentId);
                });

            migrationBuilder.CreateTable(
                name: "EquipmentCategory",
                columns: table => new
                {
                    CategoryId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CategoryName = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false, defaultValue: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EquipmentCategory", x => x.CategoryId);
                });

            migrationBuilder.CreateTable(
                name: "Role",
                columns: table => new
                {
                    RoleId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RoleName = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Role", x => x.RoleId);
                });

            migrationBuilder.CreateTable(
                name: "Equipment",
                columns: table => new
                {
                    EquipmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    DepartmentId = table.Column<int>(type: "int", nullable: false),
                    CategoryId = table.Column<int>(type: "int", nullable: false),
                    Location = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    AssetCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    StaffAssetTag = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    EquipmentName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Brand = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: true),
                    Model = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SerialNumber = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    AssetDate = table.Column<DateOnly>(type: "date", nullable: false),
                    AcquisitionCost = table.Column<decimal>(type: "decimal(12,2)", nullable: false),
                    Condition = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false, defaultValue: "Good"),
                    AvailabilityStatus = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false, defaultValue: "Available"),
                    UsefulLifeYears = table.Column<int>(type: "int", nullable: true),
                    ResidualValue = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    WarrantyCoverage = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    WarrantyExpiry = table.Column<DateOnly>(type: "date", nullable: true),
                    IsRetired = table.Column<bool>(type: "bit", nullable: false, defaultValue: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Equipment", x => x.EquipmentId);
                    table.CheckConstraint("CK_Equipment_AvailabilityStatus", "[AvailabilityStatus] IN ('Available','Under Maintenance','Out of Service','Retired')");
                    table.CheckConstraint("CK_Equipment_Condition", "[Condition] IN ('Good','Fair','Needs Repair','Unserviceable')");
                    table.ForeignKey(
                        name: "FK_Equipment_Department_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Department",
                        principalColumn: "DepartmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Equipment_EquipmentCategory_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "EquipmentCategory",
                        principalColumn: "CategoryId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    UserId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RoleId = table.Column<int>(type: "int", nullable: false),
                    DepartmentId = table.Column<int>(type: "int", nullable: true),
                    FullName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    Username = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Email = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    AccountStatus = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "Active"),
                    MustChangePassword = table.Column<bool>(type: "bit", nullable: false, defaultValue: false),
                    LastLogin = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.UserId);
                    table.CheckConstraint("CK_Users_AccountStatus", "[AccountStatus] IN ('Active','Deactivated')");
                    table.ForeignKey(
                        name: "FK_Users_Department_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Department",
                        principalColumn: "DepartmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Users_Role_RoleId",
                        column: x => x.RoleId,
                        principalTable: "Role",
                        principalColumn: "RoleId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Users_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.CreateTable(
                name: "DepreciationRecord",
                columns: table => new
                {
                    DepreciationId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    FiscalYear = table.Column<int>(type: "int", nullable: false),
                    DepreciationMethod = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    OpeningBookValue = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    DepreciationAmount = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    AccumulatedDepreciation = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    ClosingBookValue = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    CalculatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DepreciationRecord", x => x.DepreciationId);
                    table.CheckConstraint("CK_DepreciationRecord_Method", "[DepreciationMethod] IS NULL OR [DepreciationMethod] IN ('Straight-Line','Declining Balance')");
                    table.ForeignKey(
                        name: "FK_DepreciationRecord_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EquipmentActivityLog",
                columns: table => new
                {
                    ActivityId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    PerformedByUserId = table.Column<int>(type: "int", nullable: true),
                    ActivityType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    ActivityDescription = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    ActivityAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EquipmentActivityLog", x => x.ActivityId);
                    table.ForeignKey(
                        name: "FK_EquipmentActivityLog_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EquipmentActivityLog_Users_PerformedByUserId",
                        column: x => x.PerformedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "EquipmentSchedule",
                columns: table => new
                {
                    ScheduleId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    StaffUserId = table.Column<int>(type: "int", nullable: false),
                    Location = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ScheduleType = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    ScheduleDate = table.Column<DateOnly>(type: "date", nullable: false),
                    StartTime = table.Column<TimeOnly>(type: "time", nullable: false),
                    EndTime = table.Column<TimeOnly>(type: "time", nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ScheduleStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false, defaultValue: "Scheduled"),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CancelledByUserId = table.Column<int>(type: "int", nullable: true),
                    CancelledAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CancellationReason = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EquipmentSchedule", x => x.ScheduleId);
                    table.CheckConstraint("CK_EquipmentSchedule_Status", "[ScheduleStatus] IN ('Scheduled','Confirmed','Approved','Cancelled')");
                    table.CheckConstraint("CK_EquipmentSchedule_TimeRange", "[EndTime] > [StartTime]");
                    table.CheckConstraint("CK_EquipmentSchedule_Type", "[ScheduleType] IN ('Equipment session','Maintenance','Inspection','Appointment')");
                    table.ForeignKey(
                        name: "FK_EquipmentSchedule_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EquipmentSchedule_Users_CancelledByUserId",
                        column: x => x.CancelledByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_EquipmentSchedule_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_EquipmentSchedule_Users_StaffUserId",
                        column: x => x.StaffUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "EquipmentStatusHistory",
                columns: table => new
                {
                    StatusHistoryId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    ChangedByUserId = table.Column<int>(type: "int", nullable: false),
                    PreviousStatus = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    NewStatus = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    PreviousCondition = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    NewCondition = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    ChangeNotes = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    ChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EquipmentStatusHistory", x => x.StatusHistoryId);
                    table.ForeignKey(
                        name: "FK_EquipmentStatusHistory_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_EquipmentStatusHistory_Users_ChangedByUserId",
                        column: x => x.ChangedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Inspection",
                columns: table => new
                {
                    InspectionId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    InspectorUserId = table.Column<int>(type: "int", nullable: false),
                    InspectionType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    ScheduledDate = table.Column<DateOnly>(type: "date", nullable: true),
                    InspectedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ChecklistResults = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    InspectionNotes = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    Outcome = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: true),
                    NextInspectionDate = table.Column<DateOnly>(type: "date", nullable: true),
                    PhotoUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Inspection", x => x.InspectionId);
                    table.CheckConstraint("CK_Inspection_InspectionType", "[InspectionType] IN ('Routine','Quarterly','Annual','Post-Repair','Pre-Retirement')");
                    table.CheckConstraint("CK_Inspection_Outcome", "[Outcome] IS NULL OR [Outcome] IN ('Passed','Failed','Conditional','Pending')");
                    table.ForeignKey(
                        name: "FK_Inspection_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Inspection_Users_InspectorUserId",
                        column: x => x.InspectorUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MaintenanceRequest",
                columns: table => new
                {
                    RequestId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestCode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    ReporterUserId = table.Column<int>(type: "int", nullable: true),
                    IssueCategory = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    Severity = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    Description = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    AttachmentUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    RequestStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false, defaultValue: "Unassigned"),
                    SubmittedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    ClosedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    AdminNotes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaintenanceRequest", x => x.RequestId);
                    table.CheckConstraint("CK_MaintenanceRequest_IssueCategory", "[IssueCategory] IN ('Hardware Failure','Damage','Software Issue','Preventive Maintenance','Other')");
                    table.CheckConstraint("CK_MaintenanceRequest_RequestStatus", "[RequestStatus] IN ('Unassigned','Assigned','In Progress','Completed','Unserviceable','Cancelled')");
                    table.CheckConstraint("CK_MaintenanceRequest_Severity", "[Severity] IN ('Low','Medium','High','Critical')");
                    table.ForeignKey(
                        name: "FK_MaintenanceRequest_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MaintenanceRequest_Users_ReporterUserId",
                        column: x => x.ReporterUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "RetirementAssessment",
                columns: table => new
                {
                    AssessmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    AssessedByUserId = table.Column<int>(type: "int", nullable: true),
                    ReportingPeriod = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    PurchaseCost = table.Column<decimal>(type: "decimal(12,2)", nullable: false),
                    CumulativeRepairCost = table.Column<decimal>(type: "decimal(12,2)", nullable: false),
                    RepairRatio = table.Column<decimal>(type: "decimal(6,4)", nullable: false),
                    Recommendation = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: true),
                    DecisionStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    AssessedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    Notes = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RetirementAssessment", x => x.AssessmentId);
                    table.CheckConstraint("CK_RetirementAssessment_Decision", "[DecisionStatus] IS NULL OR [DecisionStatus] IN ('Pending','Review','Approve Retirement','Keep')");
                    table.ForeignKey(
                        name: "FK_RetirementAssessment_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RetirementAssessment_Users_AssessedByUserId",
                        column: x => x.AssessedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "MaintenanceAssignment",
                columns: table => new
                {
                    AssignmentId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<int>(type: "int", nullable: false),
                    StaffUserId = table.Column<int>(type: "int", nullable: false),
                    AssignedByUserId = table.Column<int>(type: "int", nullable: true),
                    AssignedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    AssignmentStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false, defaultValue: "Active"),
                    Notes = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaintenanceAssignment", x => x.AssignmentId);
                    table.CheckConstraint("CK_MaintenanceAssignment_Status", "[AssignmentStatus] IN ('Active','Superseded','Cancelled')");
                    table.ForeignKey(
                        name: "FK_MaintenanceAssignment_MaintenanceRequest_RequestId",
                        column: x => x.RequestId,
                        principalTable: "MaintenanceRequest",
                        principalColumn: "RequestId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MaintenanceAssignment_Users_AssignedByUserId",
                        column: x => x.AssignedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                    table.ForeignKey(
                        name: "FK_MaintenanceAssignment_Users_StaffUserId",
                        column: x => x.StaffUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MaintenanceLog",
                columns: table => new
                {
                    MaintenanceLogId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<int>(type: "int", nullable: true),
                    EquipmentId = table.Column<int>(type: "int", nullable: false),
                    TechnicianUserId = table.Column<int>(type: "int", nullable: false),
                    ActionPerformed = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    RepairSteps = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    PartsReplaced = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    RepairCost = table.Column<decimal>(type: "decimal(12,2)", nullable: true),
                    MaintenanceStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false, defaultValue: "In Progress"),
                    UnserviceableReason = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    EvidenceUrl = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaintenanceLog", x => x.MaintenanceLogId);
                    table.CheckConstraint("CK_MaintenanceLog_Status", "[MaintenanceStatus] IN ('In Progress','Completed','Unserviceable')");
                    table.ForeignKey(
                        name: "FK_MaintenanceLog_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_MaintenanceLog_MaintenanceRequest_RequestId",
                        column: x => x.RequestId,
                        principalTable: "MaintenanceRequest",
                        principalColumn: "RequestId",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MaintenanceLog_Users_TechnicianUserId",
                        column: x => x.TechnicianUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Notification",
                columns: table => new
                {
                    NotificationId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RecipientUserId = table.Column<int>(type: "int", nullable: true),
                    RecipientRoleId = table.Column<int>(type: "int", nullable: true),
                    EquipmentId = table.Column<int>(type: "int", nullable: true),
                    RequestId = table.Column<int>(type: "int", nullable: true),
                    NotificationType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    IsRead = table.Column<bool>(type: "bit", nullable: false, defaultValue: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Notification", x => x.NotificationId);
                    table.CheckConstraint("CK_Notification_Type", "[NotificationType] IN ('Maintenance','Warranty','Audit','Inspection','Schedule','System')");
                    table.ForeignKey(
                        name: "FK_Notification_Equipment_EquipmentId",
                        column: x => x.EquipmentId,
                        principalTable: "Equipment",
                        principalColumn: "EquipmentId",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Notification_MaintenanceRequest_RequestId",
                        column: x => x.RequestId,
                        principalTable: "MaintenanceRequest",
                        principalColumn: "RequestId",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Notification_Role_RecipientRoleId",
                        column: x => x.RecipientRoleId,
                        principalTable: "Role",
                        principalColumn: "RoleId",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Notification_Users_RecipientUserId",
                        column: x => x.RecipientUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.InsertData(
                table: "Department",
                columns: new[] { "DepartmentId", "Code", "ContactEmail", "CreatedAt", "DepartmentHead", "IsActive", "Name", "UpdatedAt" },
                values: new object[,]
                {
                    { 1, "COTE", null, new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Utc), null, true, "College of Technology and Engineering", null },
                    { 2, "COED", null, new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Utc), null, true, "College of Education", null },
                    { 3, "CAS", null, new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Utc), null, true, "College of Arts and Sciences", null },
                    { 4, "CHMT", null, new DateTime(2026, 1, 1, 0, 0, 0, 0, DateTimeKind.Utc), null, true, "College of Hospitality Management and Tourism", null }
                });

            migrationBuilder.InsertData(
                table: "Role",
                columns: new[] { "RoleId", "Description", "RoleName" },
                values: new object[,]
                {
                    { 1, "Campus-wide system access. Manages departments, administrators, and system settings.", "SuperAdmin" },
                    { 2, "Department-scoped access. Manages equipment, maintenance, inspections, and staff.", "Administrator" },
                    { 3, "Task-scoped access. Views assigned maintenance tasks and department equipment.", "Staff" }
                });

            migrationBuilder.CreateIndex(
                name: "IX_Department_Code",
                table: "Department",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_DepreciationRecord_EquipmentId_FiscalYear",
                table: "DepreciationRecord",
                columns: new[] { "EquipmentId", "FiscalYear" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_AssetCode",
                table: "Equipment",
                column: "AssetCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_AvailabilityStatus",
                table: "Equipment",
                column: "AvailabilityStatus");

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_CategoryId",
                table: "Equipment",
                column: "CategoryId");

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_DepartmentId",
                table: "Equipment",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_IsRetired",
                table: "Equipment",
                column: "IsRetired");

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_SerialNumber",
                table: "Equipment",
                column: "SerialNumber",
                unique: true,
                filter: "[SerialNumber] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentActivityLog_ActivityAt",
                table: "EquipmentActivityLog",
                column: "ActivityAt");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentActivityLog_EquipmentId",
                table: "EquipmentActivityLog",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentActivityLog_PerformedByUserId",
                table: "EquipmentActivityLog",
                column: "PerformedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentCategory_CategoryName",
                table: "EquipmentCategory",
                column: "CategoryName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_CancelledByUserId",
                table: "EquipmentSchedule",
                column: "CancelledByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_CreatedByUserId",
                table: "EquipmentSchedule",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_EquipmentId",
                table: "EquipmentSchedule",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_ScheduleDate",
                table: "EquipmentSchedule",
                column: "ScheduleDate");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_StaffUserId",
                table: "EquipmentSchedule",
                column: "StaffUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentStatusHistory_ChangedAt",
                table: "EquipmentStatusHistory",
                column: "ChangedAt");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentStatusHistory_ChangedByUserId",
                table: "EquipmentStatusHistory",
                column: "ChangedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentStatusHistory_EquipmentId",
                table: "EquipmentStatusHistory",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Inspection_EquipmentId",
                table: "Inspection",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Inspection_InspectedAt",
                table: "Inspection",
                column: "InspectedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Inspection_InspectorUserId",
                table: "Inspection",
                column: "InspectorUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceAssignment_AssignedByUserId",
                table: "MaintenanceAssignment",
                column: "AssignedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceAssignment_RequestId",
                table: "MaintenanceAssignment",
                column: "RequestId",
                unique: true,
                filter: "[AssignmentStatus] = 'Active'");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceAssignment_StaffUserId",
                table: "MaintenanceAssignment",
                column: "StaffUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceLog_EquipmentId",
                table: "MaintenanceLog",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceLog_RequestId",
                table: "MaintenanceLog",
                column: "RequestId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceLog_TechnicianUserId",
                table: "MaintenanceLog",
                column: "TechnicianUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequest_EquipmentId",
                table: "MaintenanceRequest",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequest_ReporterUserId",
                table: "MaintenanceRequest",
                column: "ReporterUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequest_RequestCode",
                table: "MaintenanceRequest",
                column: "RequestCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequest_RequestStatus",
                table: "MaintenanceRequest",
                column: "RequestStatus");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequest_SubmittedAt",
                table: "MaintenanceRequest",
                column: "SubmittedAt");

            migrationBuilder.CreateIndex(
                name: "IX_Notification_EquipmentId",
                table: "Notification",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Notification_RecipientRoleId",
                table: "Notification",
                column: "RecipientRoleId");

            migrationBuilder.CreateIndex(
                name: "IX_Notification_RecipientUserId_IsRead",
                table: "Notification",
                columns: new[] { "RecipientUserId", "IsRead" });

            migrationBuilder.CreateIndex(
                name: "IX_Notification_RequestId",
                table: "Notification",
                column: "RequestId");

            migrationBuilder.CreateIndex(
                name: "IX_RetirementAssessment_AssessedByUserId",
                table: "RetirementAssessment",
                column: "AssessedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_RetirementAssessment_EquipmentId",
                table: "RetirementAssessment",
                column: "EquipmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Role_RoleName",
                table: "Role",
                column: "RoleName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_CreatedByUserId",
                table: "Users",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_DepartmentId",
                table: "Users",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_RoleId",
                table: "Users",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "IX_Users_Username",
                table: "Users",
                column: "Username",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DepreciationRecord");

            migrationBuilder.DropTable(
                name: "EquipmentActivityLog");

            migrationBuilder.DropTable(
                name: "EquipmentSchedule");

            migrationBuilder.DropTable(
                name: "EquipmentStatusHistory");

            migrationBuilder.DropTable(
                name: "Inspection");

            migrationBuilder.DropTable(
                name: "MaintenanceAssignment");

            migrationBuilder.DropTable(
                name: "MaintenanceLog");

            migrationBuilder.DropTable(
                name: "Notification");

            migrationBuilder.DropTable(
                name: "RetirementAssessment");

            migrationBuilder.DropTable(
                name: "MaintenanceRequest");

            migrationBuilder.DropTable(
                name: "Equipment");

            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropTable(
                name: "EquipmentCategory");

            migrationBuilder.DropTable(
                name: "Department");

            migrationBuilder.DropTable(
                name: "Role");
        }
    }
}
