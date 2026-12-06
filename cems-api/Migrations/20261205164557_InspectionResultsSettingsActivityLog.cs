using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class InspectionResultsSettingsActivityLog : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "InspectionNotes",
                table: "Inspection",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ConditionFound",
                table: "Inspection",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "FollowUpRequestId",
                table: "Inspection",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ScheduleId",
                table: "Inspection",
                type: "int",
                nullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "EquipmentId",
                table: "EquipmentActivityLog",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddColumn<int>(
                name: "DepartmentId",
                table: "EquipmentActivityLog",
                type: "int",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "SystemSettings",
                columns: table => new
                {
                    SettingsId = table.Column<int>(type: "int", nullable: false),
                    RepairRatioThreshold = table.Column<decimal>(type: "decimal(4,2)", nullable: false),
                    UnassignedOverdueDays = table.Column<int>(type: "int", nullable: false),
                    InspectionReminderDays = table.Column<int>(type: "int", nullable: false),
                    QuarterlyOccurrences = table.Column<int>(type: "int", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    UpdatedByUserId = table.Column<int>(type: "int", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SystemSettings", x => x.SettingsId);
                    table.CheckConstraint("CK_SystemSettings_OverdueDays", "[UnassignedOverdueDays] BETWEEN 1 AND 30");
                    table.CheckConstraint("CK_SystemSettings_Quarterly", "[QuarterlyOccurrences] BETWEEN 2 AND 12");
                    table.CheckConstraint("CK_SystemSettings_ReminderDays", "[InspectionReminderDays] BETWEEN 2 AND 30");
                    table.CheckConstraint("CK_SystemSettings_RepairRatio", "[RepairRatioThreshold] > 0 AND [RepairRatioThreshold] <= 1");
                    table.CheckConstraint("CK_SystemSettings_SingleRow", "[SettingsId] = 1");
                    table.ForeignKey(
                        name: "FK_SystemSettings_Users_UpdatedByUserId",
                        column: x => x.UpdatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.InsertData(
                table: "SystemSettings",
                columns: new[] { "SettingsId", "InspectionReminderDays", "QuarterlyOccurrences", "RepairRatioThreshold", "UnassignedOverdueDays", "UpdatedAt", "UpdatedByUserId" },
                values: new object[] { 1, 7, 4, 0.50m, 3, null, null });

            migrationBuilder.CreateIndex(
                name: "IX_Inspection_FollowUpRequestId",
                table: "Inspection",
                column: "FollowUpRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_Inspection_ScheduleId",
                table: "Inspection",
                column: "ScheduleId",
                unique: true,
                filter: "[ScheduleId] IS NOT NULL");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Inspection_ConditionFound",
                table: "Inspection",
                sql: "[ConditionFound] IS NULL OR [ConditionFound] IN ('Good','Fair','Needs Repair','Unserviceable')");

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentActivityLog_DepartmentId",
                table: "EquipmentActivityLog",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_SystemSettings_UpdatedByUserId",
                table: "SystemSettings",
                column: "UpdatedByUserId");

            migrationBuilder.AddForeignKey(
                name: "FK_EquipmentActivityLog_Department_DepartmentId",
                table: "EquipmentActivityLog",
                column: "DepartmentId",
                principalTable: "Department",
                principalColumn: "DepartmentId",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Inspection_EquipmentSchedule_ScheduleId",
                table: "Inspection",
                column: "ScheduleId",
                principalTable: "EquipmentSchedule",
                principalColumn: "ScheduleId");

            migrationBuilder.AddForeignKey(
                name: "FK_Inspection_MaintenanceRequest_FollowUpRequestId",
                table: "Inspection",
                column: "FollowUpRequestId",
                principalTable: "MaintenanceRequest",
                principalColumn: "RequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_EquipmentActivityLog_Department_DepartmentId",
                table: "EquipmentActivityLog");

            migrationBuilder.DropForeignKey(
                name: "FK_Inspection_EquipmentSchedule_ScheduleId",
                table: "Inspection");

            migrationBuilder.DropForeignKey(
                name: "FK_Inspection_MaintenanceRequest_FollowUpRequestId",
                table: "Inspection");

            migrationBuilder.DropTable(
                name: "SystemSettings");

            migrationBuilder.DropIndex(
                name: "IX_Inspection_FollowUpRequestId",
                table: "Inspection");

            migrationBuilder.DropIndex(
                name: "IX_Inspection_ScheduleId",
                table: "Inspection");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Inspection_ConditionFound",
                table: "Inspection");

            migrationBuilder.DropIndex(
                name: "IX_EquipmentActivityLog_DepartmentId",
                table: "EquipmentActivityLog");

            migrationBuilder.DropColumn(
                name: "ConditionFound",
                table: "Inspection");

            migrationBuilder.DropColumn(
                name: "FollowUpRequestId",
                table: "Inspection");

            migrationBuilder.DropColumn(
                name: "ScheduleId",
                table: "Inspection");

            migrationBuilder.DropColumn(
                name: "DepartmentId",
                table: "EquipmentActivityLog");

            migrationBuilder.AlterColumn<string>(
                name: "InspectionNotes",
                table: "Inspection",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(2000)",
                oldMaxLength: 2000,
                oldNullable: true);

            migrationBuilder.AlterColumn<int>(
                name: "EquipmentId",
                table: "EquipmentActivityLog",
                type: "int",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);
        }
    }
}
