using Microsoft.AspNetCore.Mvc;
using cems_api.Models;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class EquipmentActivityLogController : ControllerBase
    {
        [HttpGet]
        public IActionResult GetAll() => Ok(new List<EquipmentActivityLog>());

        [HttpGet("{id}")]
        public IActionResult GetById(int id) => Ok(new EquipmentActivityLog());

        [HttpPost]
        public IActionResult Create([FromBody] EquipmentActivityLog log) => CreatedAtAction(nameof(GetById), new { id = log.ActivityId }, log);

        [HttpPut("{id}")]
        public IActionResult Update(int id, [FromBody] EquipmentActivityLog log) => NoContent();
    }
}
