using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class ArchiveInsteadOfDelete : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsActive",
                table: "EquipmentCategory");

            migrationBuilder.RenameColumn(
                name: "IsRetired",
                table: "Equipment",
                newName: "IsArchived");

            migrationBuilder.RenameIndex(
                name: "IX_Equipment_IsRetired",
                table: "Equipment",
                newName: "IX_Equipment_IsArchived");

            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "EquipmentSchedule",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "EquipmentSchedule",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "EquipmentCategory",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "EquipmentCategory",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "Equipment",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ArchivedAt",
                table: "Department",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsArchived",
                table: "Department",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.UpdateData(
                table: "Department",
                keyColumn: "DepartmentId",
                keyValue: 1,
                column: "ArchivedAt",
                value: null);

            migrationBuilder.UpdateData(
                table: "Department",
                keyColumn: "DepartmentId",
                keyValue: 2,
                column: "ArchivedAt",
                value: null);

            migrationBuilder.UpdateData(
                table: "Department",
                keyColumn: "DepartmentId",
                keyValue: 3,
                column: "ArchivedAt",
                value: null);

            migrationBuilder.UpdateData(
                table: "Department",
                keyColumn: "DepartmentId",
                keyValue: 4,
                column: "ArchivedAt",
                value: null);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "EquipmentSchedule");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "EquipmentCategory");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "EquipmentCategory");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Equipment");

            migrationBuilder.DropColumn(
                name: "ArchivedAt",
                table: "Department");

            migrationBuilder.DropColumn(
                name: "IsArchived",
                table: "Department");

            migrationBuilder.RenameColumn(
                name: "IsArchived",
                table: "Equipment",
                newName: "IsRetired");

            migrationBuilder.RenameIndex(
                name: "IX_Equipment_IsArchived",
                table: "Equipment",
                newName: "IX_Equipment_IsRetired");

            migrationBuilder.AddColumn<bool>(
                name: "IsActive",
                table: "EquipmentCategory",
                type: "bit",
                nullable: false,
                defaultValue: true);
        }
    }
}
