using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class CalendarSchedules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_EquipmentSchedule_Status",
                table: "EquipmentSchedule");

            migrationBuilder.DropCheckConstraint(
                name: "CK_EquipmentSchedule_Type",
                table: "EquipmentSchedule");

            migrationBuilder.AddColumn<int>(
                name: "OccurrenceCount",
                table: "EquipmentSchedule",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "OccurrenceIndex",
                table: "EquipmentSchedule",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SeriesId",
                table: "EquipmentSchedule",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_EquipmentSchedule_Status",
                table: "EquipmentSchedule",
                sql: "[ScheduleStatus] IN ('Scheduled','In Progress','Completed','Overdue','Confirmed','Approved','Cancelled')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_EquipmentSchedule_Type",
                table: "EquipmentSchedule",
                sql: "[ScheduleType] IN ('Inspection appointment','Equipment session','Maintenance','Inspection','Appointment')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_EquipmentSchedule_Status",
                table: "EquipmentSchedule");

            migrationBuilder.DropCheckConstraint(
                name: "CK_EquipmentSchedule_Type",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "OccurrenceCount",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "OccurrenceIndex",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "SeriesId",
                table: "EquipmentSchedule");

            migrationBuilder.AddCheckConstraint(
                name: "CK_EquipmentSchedule_Status",
                table: "EquipmentSchedule",
                sql: "[ScheduleStatus] IN ('Scheduled','Confirmed','Approved','Cancelled')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_EquipmentSchedule_Type",
                table: "EquipmentSchedule",
                sql: "[ScheduleType] IN ('Equipment session','Maintenance','Inspection','Appointment')");
        }
    }
}
