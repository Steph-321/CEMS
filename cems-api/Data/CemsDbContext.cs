using Microsoft.EntityFrameworkCore;
using cems_api.Models;

namespace cems_api.Data
{
    public class CemsDbContext : DbContext
    {
        public CemsDbContext(DbContextOptions<CemsDbContext> options) : base(options) { }

        // ── DbSets ───────────────────────────────────────────────
        public DbSet<Department>                   Departments                   { get; set; }
        public DbSet<Role>                         Roles                         { get; set; }
        public DbSet<Users>                        Users                         { get; set; }
        public DbSet<CampusLocation>               CampusLocations               { get; set; }
        public DbSet<EquipmentCategory>            EquipmentCategories           { get; set; }
        public DbSet<Equipment>                    Equipment                     { get; set; }
        public DbSet<EquipmentTransfer>            EquipmentTransfers            { get; set; }
        public DbSet<EquipmentStatusHistory>       EquipmentStatusHistories      { get; set; }
        public DbSet<MaintenanceRequest>           MaintenanceRequests           { get; set; }
        public DbSet<MaintenanceAssignment>        MaintenanceAssignments        { get; set; }
        public DbSet<MaintenanceLog>               MaintenanceLogs               { get; set; }
        public DbSet<Inspection>                   Inspections                   { get; set; }
        public DbSet<InspectionChecklistTemplate>  InspectionChecklistTemplates  { get; set; }
        public DbSet<InspectionChecklistItem>      InspectionChecklistItems      { get; set; }
        public DbSet<MediaAttachment>              MediaAttachments              { get; set; }
        public DbSet<EquipmentSchedule>            EquipmentSchedules            { get; set; }
        public DbSet<Notification>                 Notifications                 { get; set; }
        public DbSet<AuditLog>                     AuditLogs                     { get; set; }
        public DbSet<DepreciationRecord>           DepreciationRecords           { get; set; }
        public DbSet<RetirementAssessment>         RetirementAssessments         { get; set; }
        public DbSet<SystemSetting>                SystemSettings                { get; set; }
        public DbSet<GoogleOAuthToken>              GoogleOAuthTokens             { get; set; }
        public DbSet<GoogleOAuthState>              GoogleOAuthStates             { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            // ════════════════════════════════════════════════════
            // 1. DEPARTMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Department>(e =>
            {
                e.ToTable("Department");
                e.HasKey(d => d.DepartmentId);
                e.Property(d => d.Code).IsRequired().HasMaxLength(20);
                e.Property(d => d.Name).IsRequired().HasMaxLength(150);
                e.Property(d => d.DepartmentHead).HasMaxLength(120);
                e.Property(d => d.ContactEmail).HasMaxLength(150);
                e.Property(d => d.IsActive).IsRequired().HasDefaultValue(true);
                e.Property(d => d.CreatedAt).IsRequired();

                e.HasIndex(d => d.Code).IsUnique();
            });

            // ════════════════════════════════════════════════════
            // 2. ROLE
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Role>(e =>
            {
                e.ToTable("Role");
                e.HasKey(r => r.RoleId);
                e.Property(r => r.RoleName).IsRequired().HasMaxLength(30);
                e.Property(r => r.Description).HasMaxLength(255);

                e.HasIndex(r => r.RoleName).IsUnique();
            });

            // ════════════════════════════════════════════════════
            // 3. USER
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Users>(e =>
            {
                e.ToTable("User", t => t.HasCheckConstraint(
                    "CK_User_AccountStatus",
                    "[AccountStatus] IN ('Active','Deactivated')"));

                e.HasKey(u => u.UserId);
                e.Property(u => u.FullName).IsRequired().HasMaxLength(120);
                e.Property(u => u.Username).IsRequired().HasMaxLength(60);
                e.Property(u => u.Email).IsRequired().HasMaxLength(150);
                e.Property(u => u.PasswordHash).IsRequired().HasMaxLength(255);
                e.Property(u => u.AccountStatus).IsRequired().HasMaxLength(20).HasDefaultValue("Active");
                e.Property(u => u.CreatedAt).IsRequired();

                e.HasIndex(u => u.Username).IsUnique();
                e.HasIndex(u => u.Email).IsUnique();
                e.HasIndex(u => u.DepartmentId);
                e.HasIndex(u => u.RoleId);

                e.HasOne(u => u.Role)
                 .WithMany()
                 .HasForeignKey(u => u.RoleId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne(u => u.Department)
                 .WithMany()
                 .HasForeignKey(u => u.DepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                // Self-referencing CreatedByUserId — SET NULL on creator deletion
                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(u => u.CreatedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 4. CAMPUS LOCATION
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<CampusLocation>(e =>
            {
                e.ToTable("CampusLocation");
                e.HasKey(c => c.LocationId);
                e.Property(c => c.BuildingName).IsRequired().HasMaxLength(100);
                e.Property(c => c.RoomNumber).IsRequired().HasMaxLength(30);
                e.Property(c => c.Description).HasMaxLength(255);
                e.Property(c => c.IsActive).IsRequired().HasDefaultValue(true);

                e.HasIndex(c => c.DepartmentId);
                e.HasIndex(c => new { c.DepartmentId, c.BuildingName, c.RoomNumber }).IsUnique();

                e.HasOne(c => c.Department)
                 .WithMany()
                 .HasForeignKey(c => c.DepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 5. EQUIPMENT CATEGORY
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentCategory>(e =>
            {
                e.ToTable("EquipmentCategory");
                e.HasKey(c => c.CategoryId);
                e.Property(c => c.CategoryName).IsRequired().HasMaxLength(100);
                e.Property(c => c.Description).HasMaxLength(255);
                e.Property(c => c.IsActive).IsRequired().HasDefaultValue(true);

                e.HasIndex(c => c.CategoryName).IsUnique();
            });

            // ════════════════════════════════════════════════════
            // 6. EQUIPMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Equipment>(e =>
            {
                e.ToTable("Equipment", t =>
                {
                    t.HasCheckConstraint("CK_Equipment_Condition",
                        "[Condition] IN ('Good','Fair','Needs Repair','Unserviceable')");
                    t.HasCheckConstraint("CK_Equipment_AvailabilityStatus",
                        "[AvailabilityStatus] IN ('Available','Under Maintenance','Out of Service','Retired')");
                });

                e.HasKey(eq => eq.EquipmentId);
                e.Property(eq => eq.AssetCode).IsRequired().HasMaxLength(40);
                e.Property(eq => eq.PropertyNumber).HasMaxLength(60);
                e.Property(eq => eq.EquipmentName).IsRequired().HasMaxLength(120);
                e.Property(eq => eq.Brand).HasMaxLength(80);
                e.Property(eq => eq.Model).HasMaxLength(100);
                e.Property(eq => eq.SerialNumber).HasMaxLength(100);
                e.Property(eq => eq.AcquisitionCost).IsRequired().HasColumnType("decimal(12,2)");
                e.Property(eq => eq.Condition).IsRequired().HasMaxLength(40).HasDefaultValue("Good");
                e.Property(eq => eq.AvailabilityStatus).IsRequired().HasMaxLength(40).HasDefaultValue("Available");
                e.Property(eq => eq.ResidualValue).HasColumnType("decimal(12,2)");
                e.Property(eq => eq.WarrantyCoverage).HasMaxLength(60);
                e.Property(eq => eq.WarrantyStatus).HasMaxLength(40);
                e.Property(eq => eq.IsRetired).IsRequired().HasDefaultValue(false);
                e.Property(eq => eq.CreatedAt).IsRequired();

                e.HasIndex(eq => eq.AssetCode).IsUnique();
                e.HasIndex(eq => eq.SerialNumber)
                 .IsUnique()
                 .HasFilter("[SerialNumber] IS NOT NULL");
                e.HasIndex(eq => eq.DepartmentId);
                e.HasIndex(eq => eq.AvailabilityStatus);
                e.HasIndex(eq => eq.IsRetired);

                e.HasOne(eq => eq.Department)
                 .WithMany()
                 .HasForeignKey(eq => eq.DepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne(eq => eq.Category)
                 .WithMany()
                 .HasForeignKey(eq => eq.CategoryId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne(eq => eq.Location)
                 .WithMany()
                 .HasForeignKey(eq => eq.LocationId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 7. EQUIPMENT TRANSFER
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentTransfer>(e =>
            {
                e.ToTable("EquipmentTransfer", t => t.HasCheckConstraint(
                    "CK_EquipmentTransfer_DifferentDept",
                    "[FromDepartmentId] <> [ToDepartmentId]"));

                e.HasKey(t => t.TransferId);
                e.Property(t => t.Reason).HasMaxLength(500);
                e.Property(t => t.TransferredAt).IsRequired();

                e.HasIndex(t => t.EquipmentId);
                e.HasIndex(t => t.TransferredAt);

                e.HasOne(t => t.Equipment)
                 .WithMany()
                 .HasForeignKey(t => t.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne(t => t.FromDepartment)
                 .WithMany()
                 .HasForeignKey(t => t.FromDepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                // NoAction to avoid multiple cascade paths from Department
                e.HasOne(t => t.ToDepartment)
                 .WithMany()
                 .HasForeignKey(t => t.ToDepartmentId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne(t => t.AuthorizedBy)
                 .WithMany()
                 .HasForeignKey(t => t.AuthorizedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 8. EQUIPMENT STATUS HISTORY
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentStatusHistory>(e =>
            {
                e.ToTable("EquipmentStatusHistory");
                e.HasKey(s => s.StatusHistoryId);
                e.Property(s => s.NewStatus).IsRequired().HasMaxLength(40);
                e.Property(s => s.PreviousStatus).HasMaxLength(40);
                e.Property(s => s.PreviousCondition).HasMaxLength(40);
                e.Property(s => s.NewCondition).HasMaxLength(40);
                e.Property(s => s.ChangeNotes).HasMaxLength(500);
                e.Property(s => s.ChangedAt).IsRequired();

                e.HasIndex(s => s.EquipmentId);
                e.HasIndex(s => s.ChangedAt);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(s => s.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.ChangedByUserId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 9. MAINTENANCE REQUEST
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceRequest>(e =>
            {
                e.ToTable("MaintenanceRequest", t =>
                {
                    t.HasCheckConstraint("CK_MaintenanceRequest_IssueCategory",
                        "[IssueCategory] IN ('Hardware Failure','Damage','Software Issue','Preventive Maintenance','Other')");
                    t.HasCheckConstraint("CK_MaintenanceRequest_Severity",
                        "[Severity] IN ('Low','Medium','High','Critical')");
                    t.HasCheckConstraint("CK_MaintenanceRequest_RequestStatus",
                        "[RequestStatus] IN ('Unassigned','Assigned','In Progress','Completed','Unserviceable','Cancelled')");
                });

                e.HasKey(r => r.RequestId);
                e.Property(r => r.IssueCategory).IsRequired().HasMaxLength(60);
                e.Property(r => r.Severity).IsRequired().HasMaxLength(20);
                e.Property(r => r.Description).IsRequired();
                e.Property(r => r.RequestStatus).IsRequired().HasMaxLength(30).HasDefaultValue("Unassigned");
                e.Property(r => r.SubmittedAt).IsRequired();
                e.Property(r => r.AdminNotes).HasMaxLength(500);

                e.HasIndex(r => r.EquipmentId);
                e.HasIndex(r => r.RequestStatus);
                e.HasIndex(r => r.SubmittedAt);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(r => r.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(r => r.ReporterUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 10. MAINTENANCE ASSIGNMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceAssignment>(e =>
            {
                e.ToTable("MaintenanceAssignment", t => t.HasCheckConstraint(
                    "CK_MaintenanceAssignment_Status",
                    "[AssignmentStatus] IN ('Active','Superseded','Cancelled')"));

                e.HasKey(a => a.AssignmentId);
                e.Property(a => a.AssignedAt).IsRequired();
                e.Property(a => a.AssignmentStatus).IsRequired().HasMaxLength(20).HasDefaultValue("Active");
                e.Property(a => a.Notes).HasMaxLength(500);

                // Partial unique index: at most one Active assignment per request
                e.HasIndex(a => a.RequestId)
                 .IsUnique()
                 .HasFilter("[AssignmentStatus] = 'Active'");

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(a => a.RequestId)
                 .OnDelete(DeleteBehavior.Cascade);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(a => a.StaffUserId)
                 .OnDelete(DeleteBehavior.Restrict);

                // NoAction to prevent multiple cascade paths from the User table
                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(a => a.AssignedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
            });

            // ════════════════════════════════════════════════════
            // 11. MAINTENANCE LOG
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceLog>(e =>
            {
                e.ToTable("MaintenanceLog", t => t.HasCheckConstraint(
                    "CK_MaintenanceLog_Outcome",
                    "[Outcome] IN ('In Progress','Completed','Unserviceable')"));

                e.HasKey(l => l.MaintenanceLogId);
                e.Property(l => l.ActionPerformed).IsRequired().HasMaxLength(255);
                e.Property(l => l.RepairCost).HasColumnType("decimal(10,2)");
                e.Property(l => l.Outcome).IsRequired().HasMaxLength(20).HasDefaultValue("In Progress");

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(l => l.RequestId)
                 .OnDelete(DeleteBehavior.Cascade);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(l => l.TechnicianId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 12. INSPECTION
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Inspection>(e =>
            {
                e.ToTable("Inspection", t =>
                {
                    t.HasCheckConstraint("CK_Inspection_InspectionType",
                        "[InspectionType] IN ('Routine','Quarterly','Annual','Post-Repair','Pre-Retirement')");
                    t.HasCheckConstraint("CK_Inspection_OverallOutcome",
                        "[OverallOutcome] IS NULL OR [OverallOutcome] IN ('Passed','Failed','Conditional','Pending')");
                });

                e.HasKey(i => i.InspectionId);
                e.Property(i => i.InspectionType).IsRequired().HasMaxLength(50);
                e.Property(i => i.OverallOutcome).HasMaxLength(40);
                e.Property(i => i.CreatedAt).IsRequired();

                e.HasIndex(i => i.EquipmentId);
                e.HasIndex(i => i.InspectedAt);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(i => i.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(i => i.InspectorUserId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 13. INSPECTION CHECKLIST TEMPLATE
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<InspectionChecklistTemplate>(e =>
            {
                e.ToTable("InspectionChecklistTemplate");
                e.HasKey(t => t.TemplateItemId);
                e.Property(t => t.ItemLabel).IsRequired().HasMaxLength(150);
                e.Property(t => t.Description).HasMaxLength(255);
                e.Property(t => t.IsActive).IsRequired().HasDefaultValue(true);

                // Four filtered unique indexes to prevent duplicate labels at the same priority level.
                e.HasIndex(t => new { t.DepartmentId, t.CategoryId, t.ItemLabel })
                 .IsUnique()
                 .HasFilter("[DepartmentId] IS NOT NULL AND [CategoryId] IS NOT NULL");

                e.HasIndex(t => new { t.DepartmentId, t.ItemLabel })
                 .IsUnique()
                 .HasFilter("[DepartmentId] IS NOT NULL AND [CategoryId] IS NULL");

                e.HasIndex(t => new { t.CategoryId, t.ItemLabel })
                 .IsUnique()
                 .HasFilter("[DepartmentId] IS NULL AND [CategoryId] IS NOT NULL");

                e.HasIndex(t => t.ItemLabel)
                 .IsUnique()
                 .HasFilter("[DepartmentId] IS NULL AND [CategoryId] IS NULL");

                e.HasOne(t => t.Category)
                 .WithMany()
                 .HasForeignKey(t => t.CategoryId)
                 .OnDelete(DeleteBehavior.SetNull);

                e.HasOne(t => t.Department)
                 .WithMany()
                 .HasForeignKey(t => t.DepartmentId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 14. INSPECTION CHECKLIST ITEM
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<InspectionChecklistItem>(e =>
            {
                e.ToTable("InspectionChecklistItem", t => t.HasCheckConstraint(
                    "CK_InspectionChecklistItem_Result",
                    "[Result] IN ('Pass','Fail','N/A')"));

                e.HasKey(i => i.ChecklistItemId);
                e.Property(i => i.ItemLabel).IsRequired().HasMaxLength(150);
                e.Property(i => i.Result).IsRequired().HasMaxLength(20);
                e.Property(i => i.Notes).HasMaxLength(255);

                e.HasOne<Inspection>()
                 .WithMany()
                 .HasForeignKey(i => i.InspectionId)
                 .OnDelete(DeleteBehavior.Cascade);

                e.HasOne<InspectionChecklistTemplate>()
                 .WithMany()
                 .HasForeignKey(i => i.TemplateItemId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 15. MEDIA ATTACHMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MediaAttachment>(e =>
            {
                e.ToTable("MediaAttachment", t => t.HasCheckConstraint(
                    "CK_MediaAttachment_SingleParent",
                    "(CASE WHEN [RequestId]        IS NOT NULL THEN 1 ELSE 0 END + " +
                    " CASE WHEN [MaintenanceLogId] IS NOT NULL THEN 1 ELSE 0 END + " +
                    " CASE WHEN [InspectionId]     IS NOT NULL THEN 1 ELSE 0 END) = 1"));

                e.HasKey(a => a.AttachmentId);
                e.Property(a => a.FileName).IsRequired().HasMaxLength(260);
                e.Property(a => a.StoragePath).IsRequired().HasMaxLength(500);
                e.Property(a => a.FileType).HasMaxLength(50);
                e.Property(a => a.UploadedAt).IsRequired();

                e.HasIndex(a => a.RequestId);
                e.HasIndex(a => a.MaintenanceLogId);
                e.HasIndex(a => a.InspectionId);
                e.HasIndex(a => a.UploadedAt);

                e.HasOne(a => a.Request)
                 .WithMany()
                 .HasForeignKey(a => a.RequestId)
                 .OnDelete(DeleteBehavior.Cascade);

                // NoAction: MaintenanceLog already cascades from MaintenanceRequest,
                // adding another Cascade here would create a multiple-cascade-path error.
                e.HasOne(a => a.MaintenanceLog)
                 .WithMany()
                 .HasForeignKey(a => a.MaintenanceLogId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne(a => a.Inspection)
                 .WithMany()
                 .HasForeignKey(a => a.InspectionId)
                 .OnDelete(DeleteBehavior.Cascade);

                e.HasOne(a => a.UploadedBy)
                 .WithMany()
                 .HasForeignKey(a => a.UploadedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 16. EQUIPMENT SCHEDULE
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentSchedule>(e =>
            {
                e.ToTable("EquipmentSchedule", t =>
                {
                    t.HasCheckConstraint("CK_EquipmentSchedule_Type",
                        "[ScheduleType] IN ('Equipment session','Maintenance','Inspection','Appointment')");
                    t.HasCheckConstraint("CK_EquipmentSchedule_Status",
                        "[ScheduleStatus] IN ('Scheduled','Confirmed','Approved','Cancelled')");
                });

                e.HasKey(s => s.ScheduleId);
                e.Property(s => s.Title).IsRequired().HasMaxLength(150);
                e.Property(s => s.ScheduleType).IsRequired().HasMaxLength(40);
                e.Property(s => s.ScheduleDate).IsRequired();
                e.Property(s => s.StartTime).IsRequired();
                e.Property(s => s.EndTime).IsRequired();
                e.Property(s => s.ScheduleStatus).IsRequired().HasMaxLength(30).HasDefaultValue("Scheduled");
                e.Property(s => s.CancellationReason).HasMaxLength(255);
                e.Property(s => s.CreatedAt).IsRequired();

                e.HasIndex(s => s.EquipmentId);
                e.HasIndex(s => s.ScheduleDate);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(s => s.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<CampusLocation>()
                 .WithMany()
                 .HasForeignKey(s => s.LocationId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.CoordinatorUserId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 17. NOTIFICATION
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Notification>(e =>
            {
                e.ToTable("Notification", t => t.HasCheckConstraint(
                    "CK_Notification_Type",
                    "[NotificationType] IN ('Maintenance','Warranty','Audit','Inspection','System')"));

                e.HasKey(n => n.NotificationId);
                e.Property(n => n.NotificationType).IsRequired().HasMaxLength(50);
                e.Property(n => n.Title).IsRequired().HasMaxLength(150);
                e.Property(n => n.Message).IsRequired();
                e.Property(n => n.IsRead).IsRequired().HasDefaultValue(false);
                e.Property(n => n.CreatedAt).IsRequired();

                e.HasIndex(n => new { n.RecipientUserId, n.IsRead });
                e.HasIndex(n => n.RecipientRoleId);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(n => n.RecipientUserId)
                 .OnDelete(DeleteBehavior.SetNull);

                e.HasOne<Role>()
                 .WithMany()
                 .HasForeignKey(n => n.RecipientRoleId)
                 .OnDelete(DeleteBehavior.SetNull);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(n => n.EquipmentId)
                 .OnDelete(DeleteBehavior.SetNull);

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(n => n.RequestId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 18. AUDIT LOG
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<AuditLog>(e =>
            {
                e.ToTable("AuditLog", t => t.HasCheckConstraint(
                    "CK_AuditLog_ActionType",
                    "[ActionType] IN ('Create','Update','Delete','Login','Logout','Assign','StatusChange','Transfer','Export')"));

                e.HasKey(a => a.AuditLogId);
                e.Property(a => a.EntityType).IsRequired().HasMaxLength(50);
                e.Property(a => a.ActionType).IsRequired().HasMaxLength(30);
                e.Property(a => a.Description).IsRequired().HasMaxLength(500);
                e.Property(a => a.IpAddress).HasMaxLength(45);
                e.Property(a => a.PerformedAt).IsRequired();

                e.HasIndex(a => a.PerformedAt);
                e.HasIndex(a => new { a.EntityType, a.EntityId });
                e.HasIndex(a => a.PerformedByUserId);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(a => a.PerformedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 19. DEPRECIATION RECORD
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<DepreciationRecord>(e =>
            {
                e.ToTable("DepreciationRecord", t => t.HasCheckConstraint(
                    "CK_DepreciationRecord_Method",
                    "[DepreciationMethod] IS NULL OR [DepreciationMethod] IN ('Straight-Line','Declining Balance')"));

                e.HasKey(d => d.DepreciationId);
                e.Property(d => d.FiscalYear).IsRequired();
                e.Property(d => d.DepreciationMethod).HasMaxLength(40);
                e.Property(d => d.OpeningBookValue).HasColumnType("decimal(12,2)");
                e.Property(d => d.DepreciationAmount).HasColumnType("decimal(12,2)");
                e.Property(d => d.AccumulatedDepreciation).HasColumnType("decimal(12,2)");
                e.Property(d => d.ClosingBookValue).HasColumnType("decimal(12,2)");

                e.HasIndex(d => new { d.EquipmentId, d.FiscalYear }).IsUnique();

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(d => d.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 20. RETIREMENT ASSESSMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<RetirementAssessment>(e =>
            {
                e.ToTable("RetirementAssessment", t => t.HasCheckConstraint(
                    "CK_RetirementAssessment_Decision",
                    "[DecisionStatus] IS NULL OR [DecisionStatus] IN ('Pending','Review','Approve Retirement','Keep')"));

                e.HasKey(r => r.AssessmentId);
                e.Property(r => r.ReportingPeriod).IsRequired().HasMaxLength(30);
                e.Property(r => r.PurchaseCost).IsRequired().HasColumnType("decimal(12,2)");
                e.Property(r => r.CumulativeRepairCost).IsRequired().HasColumnType("decimal(12,2)");
                e.Property(r => r.RepairRatio).IsRequired().HasColumnType("decimal(5,4)");
                e.Property(r => r.Recommendation).HasMaxLength(100);
                e.Property(r => r.DecisionStatus).HasMaxLength(30);
                e.Property(r => r.AssessedAt).IsRequired();

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(r => r.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(r => r.AssessedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 21. SYSTEM SETTING
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<SystemSetting>(e =>
            {
                e.ToTable("SystemSetting");
                e.HasKey(s => s.SettingId);
                e.Property(s => s.SettingKey).IsRequired().HasMaxLength(100);
                e.Property(s => s.SettingValue).HasMaxLength(500);
                e.Property(s => s.Description).HasMaxLength(255);

                e.HasIndex(s => s.SettingKey).IsUnique();

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.UpdatedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            modelBuilder.Entity<GoogleOAuthToken>(e =>
            {
                e.ToTable("GoogleOAuthToken");
                e.HasKey(token => token.Id);
                e.Property(token => token.Id).HasMaxLength(100);
                e.Property(token => token.ProtectedToken).IsRequired();
                e.Property(token => token.UpdatedAt).IsRequired();
            });

            modelBuilder.Entity<GoogleOAuthState>(e =>
            {
                e.ToTable("GoogleOAuthState");
                e.HasKey(state => state.StateHash);
                e.Property(state => state.StateHash).HasMaxLength(64);
                e.Property(state => state.ExpiresAt).IsRequired();
            });

            // ════════════════════════════════════════════════════
            // SEED DATA
            // ════════════════════════════════════════════════════

            // Roles — SuperAdmin=1, Administrator=2, Staff=3
            modelBuilder.Entity<Role>().HasData(
                new Role { RoleId = 1, RoleName = "SuperAdmin",    Description = "Campus-wide system access. Manages departments, administrators, and system settings." },
                new Role { RoleId = 2, RoleName = "Administrator", Description = "Department-scoped access. Manages equipment, maintenance, inspections, and staff." },
                new Role { RoleId = 3, RoleName = "Staff",         Description = "Task-scoped access. Views assigned maintenance tasks and department equipment." }
            );

            // Departments — initial four
            modelBuilder.Entity<Department>().HasData(
                new Department { DepartmentId = 1, Code = "COTE", Name = "College of Technology and Engineering",           IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Department { DepartmentId = 2, Code = "COED", Name = "College of Education",                           IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Department { DepartmentId = 3, Code = "CAS",  Name = "College of Arts and Sciences",                   IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
                new Department { DepartmentId = 4, Code = "CHMT", Name = "College of Hospitality Management and Tourism",  IsActive = true, CreatedAt = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc) }
            );

            // System settings — three defaults
            modelBuilder.Entity<SystemSetting>().HasData(
                new SystemSetting { SettingId = 1, SettingKey = "OrganizationName",        SettingValue = "CEMS Campus", Description = "Display name shown in page headers." },
                new SystemSetting { SettingId = 2, SettingKey = "SystemEmail",             SettingValue = "admin@cems.edu", Description = "Contact email for system notifications." },
                new SystemSetting { SettingId = 3, SettingKey = "MaintenanceReminderDays", SettingValue = "7",           Description = "Days before a schedule to trigger a reminder notification." }
            );
        }
    }
}
