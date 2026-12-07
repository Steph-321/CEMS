using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class ExistingAccountEmailVerification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PendingUserRegistration");

            migrationBuilder.CreateTable(
                name: "PendingEmailVerification",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UserId = table.Column<int>(type: "int", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ProtectedOtp = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    LastSentAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    SendCount = table.Column<int>(type: "int", nullable: false),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PendingEmailVerification", x => x.Id);
                    table.CheckConstraint("CK_PendingEmailVerification_Attempts", "[FailedAttempts] BETWEEN 0 AND 4 AND [SendCount] BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_PendingEmailVerification_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PendingEmailVerification_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PendingEmailVerification_CreatedByUserId",
                table: "PendingEmailVerification",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PendingEmailVerification_Email",
                table: "PendingEmailVerification",
                column: "Email",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PendingEmailVerification_UserId",
                table: "PendingEmailVerification",
                column: "UserId",
                unique: true);

        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PendingEmailVerification");

            migrationBuilder.CreateTable(
                name: "PendingUserRegistration",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedByUserId = table.Column<int>(type: "int", nullable: false),
                    DepartmentId = table.Column<int>(type: "int", nullable: false),
                    Email = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    FailedAttempts = table.Column<int>(type: "int", nullable: false),
                    FullName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    LastSentAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ProtectedOtp = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    RoleId = table.Column<int>(type: "int", nullable: false),
                    SendCount = table.Column<int>(type: "int", nullable: false),
                    Username = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PendingUserRegistration", x => x.Id);
                    table.CheckConstraint("CK_PendingUserRegistration_Attempts", "[FailedAttempts] BETWEEN 0 AND 4 AND [SendCount] BETWEEN 1 AND 5");
                    table.ForeignKey(
                        name: "FK_PendingUserRegistration_Department_DepartmentId",
                        column: x => x.DepartmentId,
                        principalTable: "Department",
                        principalColumn: "DepartmentId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PendingUserRegistration_Role_RoleId",
                        column: x => x.RoleId,
                        principalTable: "Role",
                        principalColumn: "RoleId",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_PendingUserRegistration_Users_CreatedByUserId",
                        column: x => x.CreatedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PendingUserRegistration_CreatedByUserId",
                table: "PendingUserRegistration",
                column: "CreatedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_PendingUserRegistration_DepartmentId",
                table: "PendingUserRegistration",
                column: "DepartmentId");

            migrationBuilder.CreateIndex(
                name: "IX_PendingUserRegistration_Email",
                table: "PendingUserRegistration",
                column: "Email",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PendingUserRegistration_RoleId",
                table: "PendingUserRegistration",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "IX_PendingUserRegistration_Username",
                table: "PendingUserRegistration",
                column: "Username",
                unique: true);
        }
    }
}
