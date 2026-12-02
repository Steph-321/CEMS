using System.Text.Json;
using System.Text.Json.Serialization;

namespace cems_api.Services
{
    /// <summary>
    /// Writes every DateTime as UTC with a trailing "Z" (e.g. 2026-12-01T17:11:43Z).
    /// The database stores UTC, but values read back have Kind = Unspecified; without the "Z"
    /// browsers would treat them as local time and show them 8 hours off in the Philippines.
    /// </summary>
    public class UtcDateTimeConverter : JsonConverter<DateTime>
    {
        public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
            reader.GetDateTime().ToUniversalTime();

        public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) =>
            writer.WriteStringValue(DateTime.SpecifyKind(value, value.Kind == DateTimeKind.Local ? DateTimeKind.Local : DateTimeKind.Utc)
                .ToUniversalTime());
    }
}
