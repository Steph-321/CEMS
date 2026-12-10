using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class PasswordResetWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "TemporaryPasswordExpiresAtUtc",
                table: "Users",
                type: "datetime2",
                nullable: true);

            migrationBuilder.Sql(
                "UPDATE [Users] SET [TemporaryPasswordExpiresAtUtc] = SYSUTCDATETIME() WHERE [MustChangePassword] = 1;");

            migrationBuilder.CreateTable(
                name: "PasswordResetRequest",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<int>(type: "int", nullable: true),
                    Email = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    OtpHash = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    OtpExpiresAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false),
                    VerifiedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PasswordResetRequest", x => x.Id);
                    table.CheckConstraint("CK_PasswordResetRequest_FailedAttempts", "[FailedAttempts] BETWEEN 0 AND 5");
                    table.CheckConstraint("CK_PasswordResetRequest_Status", "[Status] IN ('AwaitingOtp','Pending','Completed','Expired','Superseded')");
                    table.ForeignKey(
                        name: "FK_PasswordResetRequest_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PasswordResetRequest_Email_CreatedAtUtc",
                table: "PasswordResetRequest",
                columns: new[] { "Email", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PasswordResetRequest_Status_CreatedAtUtc",
                table: "PasswordResetRequest",
                columns: new[] { "Status", "CreatedAtUtc" });

            migrationBuilder.CreateIndex(
                name: "IX_PasswordResetRequest_UserId",
                table: "PasswordResetRequest",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PasswordResetRequest");

            migrationBuilder.DropColumn(
                name: "TemporaryPasswordExpiresAtUtc",
                table: "Users");
        }
    }
}
