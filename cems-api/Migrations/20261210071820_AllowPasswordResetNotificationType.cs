using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class AllowPasswordResetNotificationType : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Notification_Type",
                table: "Notification");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notification_Type",
                table: "Notification",
                sql: "[NotificationType] IN ('Maintenance','Warranty','Audit','Inspection','Schedule','System','PasswordReset')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Notification_Type",
                table: "Notification");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Notification_Type",
                table: "Notification",
                sql: "[NotificationType] IN ('Maintenance','Warranty','Audit','Inspection','Schedule','System')");
        }
    }
}
