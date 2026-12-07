using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class ScheduleNotifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ScheduleId",
                table: "Notification",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Notification_ScheduleId",
                table: "Notification",
                column: "ScheduleId");

            migrationBuilder.AddForeignKey(
                name: "FK_Notification_EquipmentSchedule_ScheduleId",
                table: "Notification",
                column: "ScheduleId",
                principalTable: "EquipmentSchedule",
                principalColumn: "ScheduleId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Notification_EquipmentSchedule_ScheduleId",
                table: "Notification");

            migrationBuilder.DropIndex(
                name: "IX_Notification_ScheduleId",
                table: "Notification");

            migrationBuilder.DropColumn(
                name: "ScheduleId",
                table: "Notification");
        }
    }
}
