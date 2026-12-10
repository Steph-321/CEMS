using System;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using cems_api.Data;

#nullable disable

namespace cems_api.Migrations
{
    /// <summary>Notification.EmailedAt: when NotificationEmailService emailed it (NULL = not yet).</summary>
    [DbContext(typeof(CemsDbContext))]
    [Migration("20261209090000_NotificationEmailedAt")]
    public partial class NotificationEmailedAt : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "EmailedAt",
                table: "Notification",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "EmailedAt",
                table: "Notification");
        }
    }
}
