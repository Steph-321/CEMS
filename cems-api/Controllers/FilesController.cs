using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using cems_api.Data;
using cems_api.Services;

namespace cems_api.Controllers
{
    /// <summary>
    /// Photo uploads. The browser uploads first, then sends the returned name with the form it belongs to
    /// (problem report, repair report, inspection result), which checks the name exists.
    /// </summary>
    [ApiController]
    [Route("api/files")]
    [Authorize]
    public class FilesController : ApiControllerBase
    {
        private readonly FileStorage _storage;

        public FilesController(CemsDbContext db, FileStorage storage) : base(db) => _storage = storage;

        // ── POST /api/files ──────────────────────────────────
        [HttpPost]
        [RequestSizeLimit(FileStorage.MaxBytes + 64 * 1024)]
        public async Task<IActionResult> Upload(IFormFile? file)
        {
            if (await GetCallerAsync() is null) return Unauthorized();
            if (file is null) return Fail(400, "Choose a photo to upload.");
            var (name, error) = await _storage.SaveAsync(file);
            return error is null ? Ok(new { fileName = name }) : Fail(400, error);
        }

        // ── GET /api/files/{name} ────────────────────────────
        // shortcut: any signed-in user who knows a file's random 128-bit name can open it;
        // check the record that references the file if photos ever become sensitive.
        [HttpGet("{name}")]
        public async Task<IActionResult> Download(string name)
        {
            if (await GetCallerAsync() is null) return Unauthorized();
            var path = _storage.PathFor(name);
            return path is null ? NotFound(new { message = "Photo not found." }) : PhysicalFile(path, FileStorage.ContentType(name));
        }
    }
}
