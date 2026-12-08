using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class EquipmentReportScheduleLink : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "MaintenanceRequestId",
                table: "EquipmentSchedule",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_EquipmentSchedule_MaintenanceRequestId",
                table: "EquipmentSchedule",
                column: "MaintenanceRequestId",
                unique: true,
                filter: "[MaintenanceRequestId] IS NOT NULL AND [IsArchived] = 0 AND [ScheduleStatus] <> 'Cancelled'");

            migrationBuilder.AddForeignKey(
                name: "FK_EquipmentSchedule_MaintenanceRequest_MaintenanceRequestId",
                table: "EquipmentSchedule",
                column: "MaintenanceRequestId",
                principalTable: "MaintenanceRequest",
                principalColumn: "RequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_EquipmentSchedule_MaintenanceRequest_MaintenanceRequestId",
                table: "EquipmentSchedule");

            migrationBuilder.DropIndex(
                name: "IX_EquipmentSchedule_MaintenanceRequestId",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "MaintenanceRequestId",
                table: "EquipmentSchedule");
        }
    }
}
