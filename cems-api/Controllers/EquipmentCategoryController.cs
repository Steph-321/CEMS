using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using cems_api.Constants;
using cems_api.Data;
using cems_api.DTOs;
using cems_api.Models;

namespace cems_api.Controllers
{
    /// <summary>
    /// Campus-wide equipment categories. Everyone signed in reads them; only the SuperAdmin changes them,
    /// because a change affects every department. Archived instead of deleted.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class EquipmentCategoryController : ApiControllerBase
    {
        private const string Managers = Roles.SuperAdmin;

        public EquipmentCategoryController(CemsDbContext db) : base(db) { }

        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var list = await Db.EquipmentCategories.AsNoTracking()
                .OrderBy(c => c.CategoryName)
                .Select(c => new CategoryDto
                {
                    CategoryId = c.CategoryId,
                    CategoryName = c.CategoryName,
                    Description = c.Description,
                    IsArchived = c.IsArchived,
                    EquipmentCount = Db.Equipment.Count(e => e.CategoryId == c.CategoryId && !e.IsArchived),
                })
                .ToListAsync();
            return Ok(list);
        }

        [HttpPost]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Create([FromBody] CategoryInput input)
        {
            var name = input.CategoryName.Trim();
            if (await Db.EquipmentCategories.AnyAsync(c => c.CategoryName == name))
                return Fail(409, $"A category named \"{name}\" already exists.");

            var category = new EquipmentCategory { CategoryName = name, Description = input.Description?.Trim() };
            Db.EquipmentCategories.Add(category);
            LogActivity((await GetCallerAsync())?.UserId, "Category Created", $"Equipment category \"{name}\" was created.");
            await Db.SaveChangesAsync();
            return Ok(new CategoryDto { CategoryId = category.CategoryId, CategoryName = category.CategoryName, Description = category.Description });
        }

        [HttpPut("{id:int}")]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Update(int id, [FromBody] CategoryInput input)
        {
            var category = await Db.EquipmentCategories.FindAsync(id);
            if (category is null) return NotFound(new { message = "Category not found." });

            var name = input.CategoryName.Trim();
            if (await Db.EquipmentCategories.AnyAsync(c => c.CategoryName == name && c.CategoryId != id))
                return Fail(409, $"A category named \"{name}\" already exists.");

            LogActivity((await GetCallerAsync())?.UserId, "Category Updated", category.CategoryName == name
                ? $"Equipment category \"{name}\" was updated."
                : $"Equipment category \"{category.CategoryName}\" was renamed to \"{name}\".");
            category.CategoryName = name;
            category.Description = input.Description?.Trim();
            await Db.SaveChangesAsync();
            return NoContent();
        }

        [HttpPatch("{id:int}/archive")]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Archive(int id)
        {
            var category = await Db.EquipmentCategories.FindAsync(id);
            if (category is null) return NotFound(new { message = "Category not found." });

            var inUse = await Db.Equipment.CountAsync(e => e.CategoryId == id && !e.IsArchived);
            if (inUse > 0)
                return Fail(409, $"{inUse} active equipment item(s) still use this category. Move or archive them first.");

            category.IsArchived = true;
            category.ArchivedAt = DateTime.UtcNow;
            LogActivity((await GetCallerAsync())?.UserId, "Category Archived", $"Equipment category \"{category.CategoryName}\" was archived.");
            await Db.SaveChangesAsync();
            return NoContent();
        }

        [HttpPatch("{id:int}/restore")]
        [Authorize(Roles = Managers)]
        public async Task<IActionResult> Restore(int id)
        {
            var category = await Db.EquipmentCategories.FindAsync(id);
            if (category is null) return NotFound(new { message = "Category not found." });

            category.IsArchived = false;
            category.ArchivedAt = null;
            LogActivity((await GetCallerAsync())?.UserId, "Category Restored", $"Equipment category \"{category.CategoryName}\" was restored.");
            await Db.SaveChangesAsync();
            return NoContent();
        }
    }
}
