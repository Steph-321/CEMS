using Microsoft.AspNetCore.Mvc;
using cems_api.Models;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class EquipmentController : ControllerBase
    {
        [HttpGet]
        public IActionResult GetAll() => Ok(new List<Equipment>());

        [HttpGet("{id}")]
        public IActionResult GetById(int id) => Ok(new Equipment());

        [HttpPost]
        public IActionResult Create([FromBody] Equipment equipment) => CreatedAtAction(nameof(GetById), new { id = equipment.EquipmentId }, equipment);

        [HttpPut("{id}")]
        public IActionResult Update(int id, [FromBody] Equipment equipment) => NoContent();

        // Records are never deleted. Archive hides a record; restore brings it back.
        [HttpPatch("{id}/archive")]
        public IActionResult Archive(int id) => NoContent();

        [HttpPatch("{id}/restore")]
        public IActionResult Restore(int id) => NoContent();
    }
}
