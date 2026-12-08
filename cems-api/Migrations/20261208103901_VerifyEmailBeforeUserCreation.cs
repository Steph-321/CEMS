using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class VerifyEmailBeforeUserCreation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_PendingEmailVerification_UserId",
                table: "PendingEmailVerification");

            migrationBuilder.AlterColumn<int>(
                name: "UserId",
                table: "PendingEmailVerification",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddColumn<DateTime>(
                name: "VerifiedAt",
                table: "PendingEmailVerification",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_PendingEmailVerification_UserId",
                table: "PendingEmailVerification",
                column: "UserId",
                unique: true,
                filter: "[UserId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_PendingEmailVerification_UserId",
                table: "PendingEmailVerification");

            migrationBuilder.DropColumn(
                name: "VerifiedAt",
                table: "PendingEmailVerification");

            migrationBuilder.AlterColumn<int>(
                name: "UserId",
                table: "PendingEmailVerification",
                type: "int",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_PendingEmailVerification_UserId",
                table: "PendingEmailVerification",
                column: "UserId",
                unique: true);
        }
    }
}
