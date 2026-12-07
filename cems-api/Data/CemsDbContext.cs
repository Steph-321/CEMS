using Microsoft.EntityFrameworkCore;
using cems_api.Models;

namespace cems_api.Data
{
    public class CemsDbContext : DbContext
    {
        public CemsDbContext(DbContextOptions<CemsDbContext> options) : base(options) { }

        // ── DbSets ───────────────────────────────────────────────
<<<<<<< HEAD
        public DbSet<Department>                   Departments                   { get; set; }
        public DbSet<Role>                         Roles                         { get; set; }
        public DbSet<Users>                        Users                         { get; set; }
        public DbSet<EquipmentCategory>            EquipmentCategories           { get; set; }
        public DbSet<Equipment>                    Equipment                     { get; set; }
        public DbSet<EquipmentStatusHistory>       EquipmentStatusHistories      { get; set; }
        public DbSet<MaintenanceRequest>           MaintenanceRequests           { get; set; }
        public DbSet<MaintenanceAssignment>        MaintenanceAssignments        { get; set; }
        public DbSet<MaintenanceLog>               MaintenanceLogs               { get; set; }
        public DbSet<Inspection>                   Inspections                   { get; set; }
        public DbSet<EquipmentSchedule>            EquipmentSchedules            { get; set; }
        public DbSet<Notification>                 Notifications                 { get; set; }
        public DbSet<DepreciationRecord>           DepreciationRecords           { get; set; }
        public DbSet<RetirementAssessment>         RetirementAssessments         { get; set; }
        public DbSet<SystemSettings>               SystemSettings                { get; set; }
        public DbSet<GoogleOAuthToken>              GoogleOAuthTokens             { get; set; }
        public DbSet<GoogleOAuthState>              GoogleOAuthStates             { get; set; }
        public DbSet<PendingUserRegistration>       PendingUserRegistrations      { get; set; }
=======
        public DbSet<Department>             Departments              { get; set; }
        public DbSet<Role>                   Roles                    { get; set; }
        public DbSet<Users>                  Users                    { get; set; }
        public DbSet<EquipmentCategory>      EquipmentCategories      { get; set; }
        public DbSet<Equipment>              Equipment                { get; set; }
        public DbSet<EquipmentStatusHistory> EquipmentStatusHistories { get; set; }
>>>>>>> 8a5945a1fb96fe3d1ccde931bc345f4b9ca5b04d
        public DbSet<EquipmentActivityLog>   EquipmentActivityLogs    { get; set; }
        public DbSet<MaintenanceRequestHistory> MaintenanceRequestHistories { get; set; }
<<<<<<< HEAD
=======
        public DbSet<Inspection>             Inspections              { get; set; }
        public DbSet<EquipmentSchedule>      EquipmentSchedules       { get; set; }
        public DbSet<Notification>           Notifications            { get; set; }
        public DbSet<DepreciationRecord>     DepreciationRecords      { get; set; }
        public DbSet<RetirementAssessment>   RetirementAssessments    { get; set; }
        public DbSet<SystemSettings>         SystemSettings           { get; set; }
        public DbSet<GoogleOAuthToken>       GoogleOAuthTokens        { get; set; }
        public DbSet<GoogleOAuthState>       GoogleOAuthStates        { get; set; }
>>>>>>> 8a5945a1fb96fe3d1ccde931bc345f4b9ca5b04d

        // ── No-deletion rule ─────────────────────────────────────
        // Records are never deleted, only archived. Any code path that tries to delete
        // a row is rejected here, so the rule holds even if a controller gets it wrong.
        public override int SaveChanges(bool acceptAllChangesOnSuccess)
        {
            RejectDeletes();
            return base.SaveChanges(acceptAllChangesOnSuccess);
        }

        public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
        {
            RejectDeletes();
            return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
        }

        private void RejectDeletes()
        {
            var deleted = ChangeTracker.Entries().FirstOrDefault(e => e.State == EntityState.Deleted);
            if (deleted != null)
                throw new InvalidOperationException(
                    $"Deleting {deleted.Entity.GetType().Name} records is not allowed. Archive the record instead.");
        }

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
                e.Property(d => d.Code).IsRequired().HasMaxLength(30);
                e.Property(d => d.Name).IsRequired().HasMaxLength(150);
                e.Property(d => d.DepartmentHead).HasMaxLength(255);
                e.Property(d => d.ContactEmail).HasMaxLength(150);
                e.Property(d => d.IsActive).IsRequired().HasDefaultValue(true);
                e.Property(d => d.IsArchived).IsRequired().HasDefaultValue(false);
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
            // 3. USERS  ("USER" is a reserved word in SQL Server)
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Users>(e =>
            {
                e.ToTable("Users", t => t.HasCheckConstraint(
                    "CK_Users_AccountStatus",
                    "[AccountStatus] IN ('Active','Deactivated')"));

                e.HasKey(u => u.UserId);
                e.Property(u => u.FullName).IsRequired().HasMaxLength(120);
                e.Property(u => u.Username).IsRequired().HasMaxLength(60);
                e.Property(u => u.Email).IsRequired().HasMaxLength(150);
<<<<<<< HEAD
                e.Property(u => u.EmailVerifiedAt);
=======
                e.Property(u => u.ProfilePhoto).HasMaxLength(64);
>>>>>>> 8a5945a1fb96fe3d1ccde931bc345f4b9ca5b04d
                e.Property(u => u.PasswordHash).IsRequired().HasMaxLength(255);
                e.Property(u => u.AccountStatus).IsRequired().HasMaxLength(20).HasDefaultValue("Active");
                e.Property(u => u.MustChangePassword).IsRequired().HasDefaultValue(false);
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

                // Self-referencing CreatedByUserId. SQL Server forbids SET NULL on self-references.
                e.HasOne(u => u.CreatedBy)
                 .WithMany()
                 .HasForeignKey(u => u.CreatedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
            });

            // ════════════════════════════════════════════════════
            // 4. EQUIPMENT CATEGORY
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentCategory>(e =>
            {
                e.ToTable("EquipmentCategory");
                e.HasKey(c => c.CategoryId);
                e.Property(c => c.CategoryName).IsRequired().HasMaxLength(100);
                e.Property(c => c.Description).HasMaxLength(255);
                e.Property(c => c.IsArchived).IsRequired().HasDefaultValue(false);

                e.HasIndex(c => c.CategoryName).IsUnique();
            });

            // ════════════════════════════════════════════════════
            // 5. EQUIPMENT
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
                e.Property(eq => eq.Location).HasMaxLength(150);
                e.Property(eq => eq.AssetCode).IsRequired().HasMaxLength(40);
                e.Property(eq => eq.StaffAssetTag).HasMaxLength(60);
                e.Property(eq => eq.EquipmentName).IsRequired().HasMaxLength(120);
                e.Property(eq => eq.Brand).HasMaxLength(80);
                e.Property(eq => eq.Model).HasMaxLength(100);
                e.Property(eq => eq.SerialNumber).HasMaxLength(100);
                e.Property(eq => eq.AcquisitionCost).IsRequired().HasColumnType("decimal(12,2)");
                e.Property(eq => eq.Condition).IsRequired().HasMaxLength(40).HasDefaultValue("Good");
                e.Property(eq => eq.AvailabilityStatus).IsRequired().HasMaxLength(40).HasDefaultValue("Available");
                e.Property(eq => eq.ResidualValue).HasColumnType("decimal(12,2)");
                e.Property(eq => eq.WarrantyCoverage).HasMaxLength(60);
                e.Property(eq => eq.DeliveryReference).HasMaxLength(60);
                e.Property(eq => eq.IsArchived).IsRequired().HasDefaultValue(false);
                e.Property(eq => eq.CreatedAt).IsRequired();

                e.HasIndex(eq => eq.AssetCode).IsUnique();
                e.HasIndex(eq => eq.SerialNumber)
                 .IsUnique()
                 .HasFilter("[SerialNumber] IS NOT NULL");
                e.HasIndex(eq => eq.DepartmentId);
                e.HasIndex(eq => eq.AvailabilityStatus);
                e.HasIndex(eq => eq.IsArchived);
                e.HasIndex(eq => eq.DeliveryReference);

                e.HasOne(eq => eq.Department)
                 .WithMany()
                 .HasForeignKey(eq => eq.DepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne(eq => eq.Category)
                 .WithMany()
                 .HasForeignKey(eq => eq.CategoryId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 6. EQUIPMENT STATUS HISTORY
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentStatusHistory>(e =>
            {
                e.ToTable("EquipmentStatusHistory");
                e.HasKey(s => s.StatusHistoryId);
                e.Property(s => s.NewStatus).IsRequired().HasMaxLength(40);
                e.Property(s => s.PreviousStatus).HasMaxLength(40);
                e.Property(s => s.PreviousCondition).HasMaxLength(40);
                e.Property(s => s.NewCondition).HasMaxLength(40);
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
            // 7. EQUIPMENT ACTIVITY LOG
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentActivityLog>(e =>
            {
                e.ToTable("EquipmentActivityLog");
                e.HasKey(a => a.ActivityId);
                e.Property(a => a.ActivityType).IsRequired().HasMaxLength(30);
                e.Property(a => a.ActivityDescription).IsRequired();
                e.Property(a => a.ActivityAt).IsRequired();

                e.HasIndex(a => a.EquipmentId);
                e.HasIndex(a => a.DepartmentId);
                e.HasIndex(a => a.ActivityAt);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(a => a.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Department>()
                 .WithMany()
                 .HasForeignKey(a => a.DepartmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(a => a.PerformedByUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 8. MAINTENANCE REQUEST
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
                        "[RequestStatus] IN ('Unassigned','Assigned','In Progress','For Review','Completed','Unserviceable','Cancelled')");
                });

                e.HasKey(r => r.RequestId);
                e.Property(r => r.RequestCode).IsRequired().HasMaxLength(30);
                e.Property(r => r.IssueCategory).IsRequired().HasMaxLength(60);
                e.Property(r => r.Severity).IsRequired().HasMaxLength(20);
                e.Property(r => r.Description).IsRequired();
                e.Property(r => r.AttachmentUrl).HasMaxLength(500);
                e.Property(r => r.RequestStatus).IsRequired().HasMaxLength(30).HasDefaultValue("Unassigned");
                e.Property(r => r.SubmittedAt).IsRequired();
                e.Property(r => r.AdminNotes).HasMaxLength(500);

                e.HasIndex(r => r.RequestCode).IsUnique();
                e.HasIndex(r => r.EquipmentId);
                e.HasIndex(r => r.RequestStatus);
                e.HasIndex(r => r.SubmittedAt);

                e.HasOne(r => r.Equipment)
                 .WithMany()
                 .HasForeignKey(r => r.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(r => r.ReporterUserId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 9. MAINTENANCE ASSIGNMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceAssignment>(e =>
            {
                e.ToTable("MaintenanceAssignment", t => t.HasCheckConstraint(
                    "CK_MaintenanceAssignment_Status",
                    "[AssignmentStatus] IN ('Active','Superseded','Cancelled')"));

                e.HasKey(a => a.AssignmentId);
                e.Property(a => a.AssignedAt).IsRequired();
                e.Property(a => a.AssignmentStatus).IsRequired().HasMaxLength(30).HasDefaultValue("Active");
                e.Property(a => a.Notes).HasMaxLength(500);

                // At most one Active assignment per request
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

                // NoAction to prevent multiple cascade paths from the Users table
                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(a => a.AssignedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
            });

            // ════════════════════════════════════════════════════
            // 10. MAINTENANCE LOG
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceLog>(e =>
            {
                e.ToTable("MaintenanceLog", t => t.HasCheckConstraint(
                    "CK_MaintenanceLog_Status",
                    "[MaintenanceStatus] IN ('In Progress','Completed','Unserviceable')"));

                e.HasKey(l => l.MaintenanceLogId);
                e.Property(l => l.ActionPerformed).IsRequired().HasMaxLength(150);
                e.Property(l => l.RepairCost).HasColumnType("decimal(12,2)");
                e.Property(l => l.MaintenanceStatus).IsRequired().HasMaxLength(30).HasDefaultValue("In Progress");
                e.Property(l => l.EvidenceUrl).HasMaxLength(500);

                e.HasIndex(l => l.RequestId);
                e.HasIndex(l => l.EquipmentId);

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(l => l.RequestId)
                 .OnDelete(DeleteBehavior.Cascade);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(l => l.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(l => l.TechnicianUserId)
                 .OnDelete(DeleteBehavior.Restrict);
            });

            // ════════════════════════════════════════════════════
            // 10b. MAINTENANCE REQUEST HISTORY (status timeline)
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<MaintenanceRequestHistory>(e =>
            {
                e.ToTable("MaintenanceRequestHistory");
                e.HasKey(h => h.HistoryId);
                e.Property(h => h.FromStatus).HasMaxLength(30);
                e.Property(h => h.ToStatus).IsRequired().HasMaxLength(30);
                e.Property(h => h.Note).HasMaxLength(500);
                e.Property(h => h.ChangedAt).IsRequired();

                e.HasIndex(h => h.RequestId);

                // NoAction on both: rows are never deleted, and SQL Server rejects multiple cascade paths.
                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(h => h.RequestId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(h => h.ChangedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
            });

            // ════════════════════════════════════════════════════
            // 11. INSPECTION
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Inspection>(e =>
            {
                e.ToTable("Inspection", t =>
                {
                    t.HasCheckConstraint("CK_Inspection_InspectionType",
                        "[InspectionType] IN ('Routine','Quarterly','Annual','Post-Repair','Pre-Retirement')");
                    t.HasCheckConstraint("CK_Inspection_Outcome",
                        "[Outcome] IS NULL OR [Outcome] IN ('Passed','Failed','Conditional','Pending')");
                    t.HasCheckConstraint("CK_Inspection_ConditionFound",
                        "[ConditionFound] IS NULL OR [ConditionFound] IN ('Good','Fair','Needs Repair','Unserviceable')");
                });

                e.HasKey(i => i.InspectionId);
                e.Property(i => i.InspectionType).IsRequired().HasMaxLength(50);
                e.Property(i => i.Outcome).HasMaxLength(40);
                e.Property(i => i.ConditionFound).HasMaxLength(40);
                e.Property(i => i.InspectionNotes).HasMaxLength(2000);
                e.Property(i => i.PhotoUrl).HasMaxLength(500);
                e.Property(i => i.CreatedAt).IsRequired();

                e.HasIndex(i => i.EquipmentId);
                e.HasIndex(i => i.InspectedAt);
                // One recorded result per calendar appointment.
                e.HasIndex(i => i.ScheduleId).IsUnique().HasFilter("[ScheduleId] IS NOT NULL");

                // NoAction: schedules and requests are never deleted, and SQL Server allows one cascade path.
                e.HasOne<EquipmentSchedule>()
                 .WithMany()
                 .HasForeignKey(i => i.ScheduleId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(i => i.FollowUpRequestId)
                 .OnDelete(DeleteBehavior.NoAction);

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
            // 12. EQUIPMENT SCHEDULE
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<EquipmentSchedule>(e =>
            {
                e.ToTable("EquipmentSchedule", t =>
                {
                    t.HasCheckConstraint("CK_EquipmentSchedule_Type",
                        "[ScheduleType] IN ('Inspection appointment','Equipment session','Maintenance','Inspection','Appointment')");
                    t.HasCheckConstraint("CK_EquipmentSchedule_Status",
                        "[ScheduleStatus] IN ('Scheduled','In Progress','Completed','Overdue','Confirmed','Approved','Cancelled')");
                    t.HasCheckConstraint("CK_EquipmentSchedule_TimeRange",
                        "[EndTime] > [StartTime]");
                });

                e.HasKey(s => s.ScheduleId);
                e.Property(s => s.Location).HasMaxLength(150);
                e.Property(s => s.Title).IsRequired().HasMaxLength(150);
                e.Property(s => s.ScheduleType).IsRequired().HasMaxLength(40);
                e.Property(s => s.ScheduleDate).IsRequired();
                e.Property(s => s.StartTime).IsRequired();
                e.Property(s => s.EndTime).IsRequired();
                e.Property(s => s.ScheduleStatus).IsRequired().HasMaxLength(30).HasDefaultValue("Scheduled");
                e.Property(s => s.CancellationReason).HasMaxLength(255);
                e.Property(s => s.SeriesId).HasMaxLength(64);
                e.Property(s => s.IsArchived).IsRequired().HasDefaultValue(false);
                e.Property(s => s.CreatedAt).IsRequired();

                e.HasIndex(s => s.EquipmentId);
                e.HasIndex(s => s.ScheduleDate);

                e.HasOne<Equipment>()
                 .WithMany()
                 .HasForeignKey(s => s.EquipmentId)
                 .OnDelete(DeleteBehavior.Restrict);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.StaffUserId)
                 .OnDelete(DeleteBehavior.Restrict);

                // NoAction: several FKs from this table to Users; SQL Server allows only one cascade path.
                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.CreatedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.CancelledByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
            });

            // ════════════════════════════════════════════════════
            // 13. NOTIFICATION
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<Notification>(e =>
            {
                e.ToTable("Notification", t => t.HasCheckConstraint(
                    "CK_Notification_Type",
                    "[NotificationType] IN ('Maintenance','Warranty','Audit','Inspection','Schedule','System')"));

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

                // NoAction: schedules are never deleted (archive only), and SQL Server allows one cascade path.
                e.HasOne<EquipmentSchedule>()
                 .WithMany()
                 .HasForeignKey(n => n.ScheduleId)
                 .OnDelete(DeleteBehavior.NoAction);

                e.HasOne<MaintenanceRequest>()
                 .WithMany()
                 .HasForeignKey(n => n.RequestId)
                 .OnDelete(DeleteBehavior.SetNull);
            });

            // ════════════════════════════════════════════════════
            // 14. DEPRECIATION RECORD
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
            // 15. RETIREMENT ASSESSMENT
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<RetirementAssessment>(e =>
            {
                e.ToTable("RetirementAssessment", t => t.HasCheckConstraint(
                    "CK_RetirementAssessment_Decision",
                    "[DecisionStatus] IS NULL OR [DecisionStatus] IN ('Pending','Review','Approve Retirement','Keep')"));

                e.HasKey(r => r.AssessmentId);
                e.Property(r => r.ReportingPeriod).IsRequired().HasMaxLength(40);
                e.Property(r => r.PurchaseCost).IsRequired().HasColumnType("decimal(12,2)");
                e.Property(r => r.CumulativeRepairCost).IsRequired().HasColumnType("decimal(12,2)");
                // Fraction: 0.5444 = 54.44%. (6,4) allows ratios up to 99.9999.
                e.Property(r => r.RepairRatio).IsRequired().HasColumnType("decimal(6,4)");
                e.Property(r => r.Recommendation).HasMaxLength(60);
                e.Property(r => r.DecisionStatus).HasMaxLength(30);
                e.Property(r => r.AssessedAt).IsRequired();

                e.HasIndex(r => r.EquipmentId);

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
<<<<<<< HEAD
            // 21. SYSTEM SETTING
=======
            // 21. GOOGLE OAUTH
>>>>>>> 8a5945a1fb96fe3d1ccde931bc345f4b9ca5b04d
            // ════════════════════════════════════════════════════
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

            modelBuilder.Entity<PendingUserRegistration>(e =>
            {
                e.ToTable("PendingUserRegistration", table =>
                    table.HasCheckConstraint(
                        "CK_PendingUserRegistration_Attempts",
                        "[FailedAttempts] BETWEEN 0 AND 4 AND [SendCount] BETWEEN 1 AND 5"));
                e.HasKey(registration => registration.Id);
                e.Property(registration => registration.FullName).IsRequired().HasMaxLength(120);
                e.Property(registration => registration.Username).IsRequired().HasMaxLength(60);
                e.Property(registration => registration.Email).IsRequired().HasMaxLength(150);
                e.Property(registration => registration.PasswordHash).IsRequired().HasMaxLength(255);
                e.Property(registration => registration.ProtectedOtp).IsRequired().HasMaxLength(500);
                e.Property(registration => registration.ExpiresAt).IsRequired();
                e.Property(registration => registration.CreatedAt).IsRequired();
                e.Property(registration => registration.LastSentAt).IsRequired();
                e.Property(registration => registration.SendCount).IsRequired();
                e.Property(registration => registration.FailedAttempts).IsRequired();
                e.HasIndex(registration => registration.Email).IsUnique();
                e.HasIndex(registration => registration.Username).IsUnique();
                e.HasIndex(registration => registration.CreatedByUserId);
                e.HasOne<Role>()
                    .WithMany()
                    .HasForeignKey(registration => registration.RoleId)
                    .OnDelete(DeleteBehavior.Restrict);
                e.HasOne<Department>()
                    .WithMany()
                    .HasForeignKey(registration => registration.DepartmentId)
                    .OnDelete(DeleteBehavior.Restrict);
                e.HasOne<Users>()
                    .WithMany()
                    .HasForeignKey(registration => registration.CreatedByUserId)
                    .OnDelete(DeleteBehavior.Restrict);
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

            // Equipment categories — equipment cannot be registered without one
            modelBuilder.Entity<EquipmentCategory>().HasData(
                new EquipmentCategory { CategoryId = 1, CategoryName = "Computer Equipment",     Description = "Desktops, laptops, and monitors." },
                new EquipmentCategory { CategoryId = 2, CategoryName = "Computer Accessories",   Description = "Keyboards, mice, and other peripherals." },
                new EquipmentCategory { CategoryId = 3, CategoryName = "Networking Equipment",   Description = "Routers, switches, and network tools." },
                new EquipmentCategory { CategoryId = 4, CategoryName = "Presentation Equipment", Description = "Projectors, screens, and speakers." },
                new EquipmentCategory { CategoryId = 5, CategoryName = "Printing Equipment",     Description = "Printers and scanners." },
                new EquipmentCategory { CategoryId = 6, CategoryName = "Storage Device",         Description = "External drives and flash drives." }
            );

            // ════════════════════════════════════════════════════
            // 16. SYSTEM SETTINGS (single row, SettingsId = 1)
            // ════════════════════════════════════════════════════
            modelBuilder.Entity<SystemSettings>(e =>
            {
                e.ToTable("SystemSettings", t =>
                {
                    t.HasCheckConstraint("CK_SystemSettings_SingleRow", "[SettingsId] = 1");
                    t.HasCheckConstraint("CK_SystemSettings_RepairRatio", "[RepairRatioThreshold] > 0 AND [RepairRatioThreshold] <= 1");
                    t.HasCheckConstraint("CK_SystemSettings_OverdueDays", "[UnassignedOverdueDays] BETWEEN 1 AND 30");
                    t.HasCheckConstraint("CK_SystemSettings_ReminderDays", "[InspectionReminderDays] BETWEEN 2 AND 30");
                    t.HasCheckConstraint("CK_SystemSettings_Quarterly", "[QuarterlyOccurrences] BETWEEN 2 AND 12");
                });
                e.HasKey(s => s.SettingsId);
                e.Property(s => s.SettingsId).ValueGeneratedNever();
                e.Property(s => s.RepairRatioThreshold).HasColumnType("decimal(4,2)");
                e.HasOne<Users>()
                 .WithMany()
                 .HasForeignKey(s => s.UpdatedByUserId)
                 .OnDelete(DeleteBehavior.NoAction);
                e.HasData(new SystemSettings { SettingsId = 1 });
            });
        }
    }
}
