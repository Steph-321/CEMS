using System.Text.RegularExpressions;

namespace cems_api.Services
{
    /// <summary>
    /// Stores uploaded photos (repair evidence, inspection photos, problem reports) on disk, outside the web root,
    /// under random names. Files are only served through the authenticated GET /api/files/{name}.
    /// </summary>
    public partial class FileStorage
    {
        public const long MaxBytes = 5 * 1024 * 1024;

        // Extension → the first bytes a real file of that type starts with.
        private static readonly Dictionary<string, byte[][]> Signatures = new()
        {
            [".jpg"] = new[] { new byte[] { 0xFF, 0xD8, 0xFF } },
            [".png"] = new[] { new byte[] { 0x89, 0x50, 0x4E, 0x47 } },
            [".webp"] = new[] { "RIFF"u8.ToArray() },
        };

        private readonly string _root;

        public FileStorage(IConfiguration config, IWebHostEnvironment env)
        {
            _root = config["Uploads:Path"] is { Length: > 0 } path ? path : Path.Combine(env.ContentRootPath, "App_Data", "uploads");
            Directory.CreateDirectory(_root);
        }

        [GeneratedRegex("^[0-9a-f]{32}\\.(jpg|png|webp)$")]
        private static partial Regex NamePattern();

        /// <summary>Saves the file and returns its stored name, or an error message for anything that is not a photo.</summary>
        public async Task<(string? Name, string? Error)> SaveAsync(IFormFile file)
        {
            if (file.Length == 0) return (null, "The file is empty.");
            if (file.Length > MaxBytes) return (null, "Photos can be at most 5 MB.");

            var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (extension == ".jpeg") extension = ".jpg";
            if (!Signatures.TryGetValue(extension, out var signatures)) return (null, "Upload a JPG, PNG or WEBP photo.");

            var header = new byte[4];
            await using (var stream = file.OpenReadStream())
                _ = await stream.ReadAsync(header);
            if (!signatures.Any(signature => header.Take(signature.Length).SequenceEqual(signature)))
                return (null, "The file is not a valid photo.");

            var name = $"{Guid.NewGuid():N}{extension}";
            await using var output = File.Create(Path.Combine(_root, name));
            await file.CopyToAsync(output);
            return (name, null);
        }

        public bool Exists(string name) => NamePattern().IsMatch(name) && File.Exists(Path.Combine(_root, name));

        /// <summary>Full path of a stored file, or null for an invalid or unknown name (blocks path tricks like "../").</summary>
        public string? PathFor(string name) => Exists(name) ? Path.Combine(_root, name) : null;

        public static string ContentType(string name) => Path.GetExtension(name) switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg",
        };
    }
}
