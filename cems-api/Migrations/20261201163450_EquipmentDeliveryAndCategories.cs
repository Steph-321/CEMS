using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace cems_api.Migrations
{
    /// <inheritdoc />
    public partial class EquipmentDeliveryAndCategories : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "DeliveryReference",
                table: "Equipment",
                type: "nvarchar(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.InsertData(
                table: "EquipmentCategory",
                columns: new[] { "CategoryId", "ArchivedAt", "CategoryName", "Description" },
                values: new object[,]
                {
                    { 1, null, "Computer Equipment", "Desktops, laptops, and monitors." },
                    { 2, null, "Computer Accessories", "Keyboards, mice, and other peripherals." },
                    { 3, null, "Networking Equipment", "Routers, switches, and network tools." },
                    { 4, null, "Presentation Equipment", "Projectors, screens, and speakers." },
                    { 5, null, "Printing Equipment", "Printers and scanners." },
                    { 6, null, "Storage Device", "External drives and flash drives." }
                });

            migrationBuilder.CreateIndex(
                name: "IX_Equipment_DeliveryReference",
                table: "Equipment",
                column: "DeliveryReference");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Equipment_DeliveryReference",
                table: "Equipment");

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 3);

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 4);

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 5);

            migrationBuilder.DeleteData(
                table: "EquipmentCategory",
                keyColumn: "CategoryId",
                keyValue: 6);

            migrationBuilder.DropColumn(
                name: "DeliveryReference",
                table: "Equipment");
        }
    }
}
