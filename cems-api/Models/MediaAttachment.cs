namespace cems_api.Models
{
    /// <summary>
    /// Stores file attachment metadata for maintenance requests, repair logs, and inspections.
    /// Supports multiple attachments per parent record.
    /// Exactly one of RequestId / MaintenanceLogId / InspectionId must be non-null — enforced
    /// by a database CHECK constraint in CemsDbContext.
    /// Actual file bytes are stored externally (file system or cloud storage).
    /// </summary>
    public class MediaAttachment
    {
        public int AttachmentId { get; set; }

        /// <summary>Set when the attachment belongs to a MaintenanceRequest.</summary>
        public int? RequestId { get; set; }

        /// <summary>Set when the attachment belongs to a MaintenanceLog entry.</summary>
        public int? MaintenanceLogId { get; set; }

        /// <summary>Set when the attachment belongs to an Inspection.</summary>
        public int? InspectionId { get; set; }

        /// <summary>SET NULL when the uploading user is deleted.</summary>
        public int? UploadedByUserId { get; set; }

        public string FileName { get; set; } = string.Empty;

        public string StoragePath { get; set; } = string.Empty;

        /// <summary>MIME type, e.g. image/jpeg, application/pdf.</summary>
        public string? FileType { get; set; }

        public long? FileSizeBytes { get; set; }

        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

        // ── Navigation properties ────────────────────────────
        public MaintenanceRequest? Request { get; set; }
        public MaintenanceLog? MaintenanceLog { get; set; }
        public Inspection? Inspection { get; set; }
        public Users? UploadedBy { get; set; }
    }
}
