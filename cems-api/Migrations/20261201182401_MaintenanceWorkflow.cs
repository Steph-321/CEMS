using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class MaintenanceWorkflow : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_MaintenanceRequest_RequestStatus",
                table: "MaintenanceRequest");

            migrationBuilder.CreateTable(
                name: "MaintenanceRequestHistory",
                columns: table => new
                {
                    HistoryId = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RequestId = table.Column<int>(type: "int", nullable: false),
                    ChangedByUserId = table.Column<int>(type: "int", nullable: true),
                    FromStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    ToStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    ChangedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MaintenanceRequestHistory", x => x.HistoryId);
                    table.ForeignKey(
                        name: "FK_MaintenanceRequestHistory_MaintenanceRequest_RequestId",
                        column: x => x.RequestId,
                        principalTable: "MaintenanceRequest",
                        principalColumn: "RequestId");
                    table.ForeignKey(
                        name: "FK_MaintenanceRequestHistory_Users_ChangedByUserId",
                        column: x => x.ChangedByUserId,
                        principalTable: "Users",
                        principalColumn: "UserId");
                });

            migrationBuilder.AddCheckConstraint(
                name: "CK_MaintenanceRequest_RequestStatus",
                table: "MaintenanceRequest",
                sql: "[RequestStatus] IN ('Unassigned','Assigned','In Progress','For Review','Completed','Unserviceable','Cancelled')");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequestHistory_ChangedByUserId",
                table: "MaintenanceRequestHistory",
                column: "ChangedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_MaintenanceRequestHistory_RequestId",
                table: "MaintenanceRequestHistory",
                column: "RequestId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "MaintenanceRequestHistory");

            migrationBuilder.DropCheckConstraint(
                name: "CK_MaintenanceRequest_RequestStatus",
                table: "MaintenanceRequest");

            migrationBuilder.AddCheckConstraint(
                name: "CK_MaintenanceRequest_RequestStatus",
                table: "MaintenanceRequest",
                sql: "[RequestStatus] IN ('Unassigned','Assigned','In Progress','Completed','Unserviceable','Cancelled')");
        }
    }
}
