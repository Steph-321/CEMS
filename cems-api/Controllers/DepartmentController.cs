using Microsoft.AspNetCore.Mvc;
using cems_api.Models;

namespace cems_api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class DepartmentController : ControllerBase
    {
        [HttpGet]
        public IActionResult GetAll() => Ok(new List<Department>());

        [HttpGet("{id}")]
        public IActionResult GetById(int id) => Ok(new Department());

        [HttpPost]
        public IActionResult Create([FromBody] Department department) => CreatedAtAction(nameof(GetById), new { id = department.DepartmentId }, department);

        [HttpPut("{id}")]
        public IActionResult Update(int id, [FromBody] Department department) => NoContent();

        // Records are never deleted. Archive hides a record; restore brings it back.
        [HttpPatch("{id}/archive")]
        public IActionResult Archive(int id) => NoContent();

        [HttpPatch("{id}/restore")]
        public IActionResult Restore(int id) => NoContent();
    }
}
