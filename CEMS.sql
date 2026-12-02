IF DB_ID(N'CEMS') IS NULL
BEGIN
    CREATE DATABASE CEMS;
END;
GO

USE CEMS;
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

CREATE TABLE [Role]
(
    RoleId int IDENTITY(1,1) NOT NULL,
    RoleName nvarchar(30) NOT NULL,
    Description nvarchar(255) NULL,
    CONSTRAINT PK_Role PRIMARY KEY (RoleId),
    CONSTRAINT UQ_Role_RoleName UNIQUE (RoleName)
);
GO

CREATE TABLE Department
(
    DepartmentId int IDENTITY(1,1) NOT NULL,
    Code nvarchar(30) NOT NULL,
    Name nvarchar(150) NOT NULL,
    DepartmentHead nvarchar(255) NULL,
    ContactEmail nvarchar(150) NULL,
    IsActive bit NOT NULL CONSTRAINT DF_Department_IsActive DEFAULT (1),
    IsArchived bit NOT NULL CONSTRAINT DF_Department_IsArchived DEFAULT (0),
    ArchivedAt datetime2 NULL,
    CreatedAt datetime2 NOT NULL,
    UpdatedAt datetime2 NULL,
    CONSTRAINT PK_Department PRIMARY KEY (DepartmentId),
    CONSTRAINT UQ_Department_Code UNIQUE (Code)
);
GO

CREATE TABLE EquipmentCategory
(
    CategoryId int IDENTITY(1,1) NOT NULL,
    CategoryName nvarchar(100) NOT NULL,
    Description nvarchar(255) NULL,
    IsArchived bit NOT NULL CONSTRAINT DF_EquipmentCategory_IsArchived DEFAULT (0),
    ArchivedAt datetime2 NULL,
    CONSTRAINT PK_EquipmentCategory PRIMARY KEY (CategoryId),
    CONSTRAINT UQ_EquipmentCategory_CategoryName UNIQUE (CategoryName)
);
GO

CREATE TABLE Users
(
    UserId int IDENTITY(1,1) NOT NULL,
    RoleId int NOT NULL,
    DepartmentId int NULL,
    FullName nvarchar(120) NOT NULL,
    Username nvarchar(60) NOT NULL,
    Email nvarchar(150) NOT NULL,
    PasswordHash nvarchar(255) NOT NULL,
    AccountStatus nvarchar(20) NOT NULL CONSTRAINT DF_Users_AccountStatus DEFAULT ('Active'),
    MustChangePassword bit NOT NULL CONSTRAINT DF_Users_MustChangePassword DEFAULT (0),
    LastLogin datetime2 NULL,
    CreatedAt datetime2 NOT NULL,
    CreatedByUserId int NULL,
    CONSTRAINT PK_Users PRIMARY KEY (UserId),
    CONSTRAINT CK_Users_AccountStatus CHECK (AccountStatus IN ('Active','Deactivated')),
    CONSTRAINT FK_Users_Role FOREIGN KEY (RoleId) REFERENCES [Role](RoleId) ON DELETE NO ACTION,
    CONSTRAINT FK_Users_Department FOREIGN KEY (DepartmentId) REFERENCES Department(DepartmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_Users_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION,
    CONSTRAINT UQ_Users_Username UNIQUE (Username),
    CONSTRAINT UQ_Users_Email UNIQUE (Email)
);
GO

CREATE TABLE Equipment
(
    EquipmentId int IDENTITY(1,1) NOT NULL,
    DepartmentId int NOT NULL,
    CategoryId int NOT NULL,
    Location nvarchar(150) NULL,
    AssetCode nvarchar(40) NOT NULL,
    StaffAssetTag nvarchar(60) NULL,
    EquipmentName nvarchar(120) NOT NULL,
    Brand nvarchar(80) NULL,
    Model nvarchar(100) NULL,
    SerialNumber nvarchar(100) NULL,
    AssetDate date NOT NULL,
    AcquisitionCost decimal(12,2) NOT NULL,
    Condition nvarchar(40) NOT NULL CONSTRAINT DF_Equipment_Condition DEFAULT ('Good'),
    AvailabilityStatus nvarchar(40) NOT NULL CONSTRAINT DF_Equipment_AvailabilityStatus DEFAULT ('Available'),
    UsefulLifeYears int NULL,
    ResidualValue decimal(12,2) NULL,
    WarrantyCoverage nvarchar(60) NULL,
    DeliveryReference nvarchar(60) NULL,
    WarrantyExpiry date NULL,
    IsArchived bit NOT NULL CONSTRAINT DF_Equipment_IsArchived DEFAULT (0),
    ArchivedAt datetime2 NULL,
    CreatedAt datetime2 NOT NULL,
    UpdatedAt datetime2 NULL,
    CONSTRAINT PK_Equipment PRIMARY KEY (EquipmentId),
    CONSTRAINT CK_Equipment_Condition CHECK (Condition IN ('Good','Fair','Needs Repair','Unserviceable')),
    CONSTRAINT CK_Equipment_AvailabilityStatus CHECK (AvailabilityStatus IN ('Available','Under Maintenance','Out of Service','Retired')),
    CONSTRAINT FK_Equipment_Department FOREIGN KEY (DepartmentId) REFERENCES Department(DepartmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_Equipment_Category FOREIGN KEY (CategoryId) REFERENCES EquipmentCategory(CategoryId) ON DELETE NO ACTION,
    CONSTRAINT UQ_Equipment_AssetCode UNIQUE (AssetCode)
);
GO

CREATE TABLE MaintenanceRequest
(
    RequestId int IDENTITY(1,1) NOT NULL,
    RequestCode nvarchar(30) NOT NULL,
    EquipmentId int NOT NULL,
    ReporterUserId int NULL,
    IssueCategory nvarchar(60) NOT NULL,
    Severity nvarchar(20) NOT NULL,
    Description nvarchar(max) NOT NULL,
    AttachmentUrl nvarchar(500) NULL,
    RequestStatus nvarchar(30) NOT NULL CONSTRAINT DF_MaintenanceRequest_RequestStatus DEFAULT ('Unassigned'),
    SubmittedAt datetime2 NOT NULL,
    ClosedAt datetime2 NULL,
    AdminNotes nvarchar(500) NULL,
    CONSTRAINT PK_MaintenanceRequest PRIMARY KEY (RequestId),
    CONSTRAINT CK_MaintenanceRequest_IssueCategory CHECK (IssueCategory IN ('Hardware Failure','Damage','Software Issue','Preventive Maintenance','Other')),
    CONSTRAINT CK_MaintenanceRequest_Severity CHECK (Severity IN ('Low','Medium','High','Critical')),
    CONSTRAINT CK_MaintenanceRequest_RequestStatus CHECK (RequestStatus IN ('Unassigned','Assigned','In Progress','For Review','Completed','Unserviceable','Cancelled')),
    CONSTRAINT FK_MaintenanceRequest_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_MaintenanceRequest_Reporter FOREIGN KEY (ReporterUserId) REFERENCES Users(UserId) ON DELETE SET NULL,
    CONSTRAINT UQ_MaintenanceRequest_RequestCode UNIQUE (RequestCode)
);
GO

CREATE TABLE EquipmentStatusHistory
(
    StatusHistoryId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    ChangedByUserId int NOT NULL,
    PreviousStatus nvarchar(40) NULL,
    NewStatus nvarchar(40) NOT NULL,
    PreviousCondition nvarchar(40) NULL,
    NewCondition nvarchar(40) NULL,
    ChangeNotes nvarchar(max) NULL,
    ChangedAt datetime2 NOT NULL,
    CONSTRAINT PK_EquipmentStatusHistory PRIMARY KEY (StatusHistoryId),
    CONSTRAINT FK_EquipmentStatusHistory_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_EquipmentStatusHistory_User FOREIGN KEY (ChangedByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE EquipmentActivityLog
(
    ActivityId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    PerformedByUserId int NULL,
    ActivityType nvarchar(30) NOT NULL,
    ActivityDescription nvarchar(max) NOT NULL,
    ActivityAt datetime2 NOT NULL,
    CONSTRAINT PK_EquipmentActivityLog PRIMARY KEY (ActivityId),
    CONSTRAINT FK_EquipmentActivityLog_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_EquipmentActivityLog_User FOREIGN KEY (PerformedByUserId) REFERENCES Users(UserId) ON DELETE SET NULL
);
GO

CREATE TABLE MaintenanceAssignment
(
    AssignmentId int IDENTITY(1,1) NOT NULL,
    RequestId int NOT NULL,
    StaffUserId int NOT NULL,
    AssignedByUserId int NULL,
    AssignedAt datetime2 NOT NULL,
    AssignmentStatus nvarchar(30) NOT NULL CONSTRAINT DF_MaintenanceAssignment_Status DEFAULT ('Active'),
    Notes nvarchar(500) NULL,
    CONSTRAINT PK_MaintenanceAssignment PRIMARY KEY (AssignmentId),
    CONSTRAINT CK_MaintenanceAssignment_Status CHECK (AssignmentStatus IN ('Active','Superseded','Cancelled')),
    CONSTRAINT FK_MaintenanceAssignment_Request FOREIGN KEY (RequestId) REFERENCES MaintenanceRequest(RequestId) ON DELETE CASCADE,
    CONSTRAINT FK_MaintenanceAssignment_Staff FOREIGN KEY (StaffUserId) REFERENCES Users(UserId) ON DELETE NO ACTION,
    CONSTRAINT FK_MaintenanceAssignment_AssignedBy FOREIGN KEY (AssignedByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE MaintenanceLog
(
    MaintenanceLogId int IDENTITY(1,1) NOT NULL,
    RequestId int NULL,
    EquipmentId int NOT NULL,
    TechnicianUserId int NOT NULL,
    ActionPerformed nvarchar(150) NOT NULL,
    RepairSteps nvarchar(max) NULL,
    PartsReplaced nvarchar(max) NULL,
    RepairCost decimal(12,2) NULL,
    MaintenanceStatus nvarchar(30) NOT NULL CONSTRAINT DF_MaintenanceLog_Status DEFAULT ('In Progress'),
    UnserviceableReason nvarchar(max) NULL,
    StartedAt datetime2 NULL,
    CompletedAt datetime2 NULL,
    EvidenceUrl nvarchar(500) NULL,
    CONSTRAINT PK_MaintenanceLog PRIMARY KEY (MaintenanceLogId),
    CONSTRAINT CK_MaintenanceLog_Status CHECK (MaintenanceStatus IN ('In Progress','Completed','Unserviceable')),
    CONSTRAINT FK_MaintenanceLog_Request FOREIGN KEY (RequestId) REFERENCES MaintenanceRequest(RequestId) ON DELETE CASCADE,
    CONSTRAINT FK_MaintenanceLog_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_MaintenanceLog_Technician FOREIGN KEY (TechnicianUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE MaintenanceRequestHistory
(
    HistoryId int IDENTITY(1,1) NOT NULL,
    RequestId int NOT NULL,
    ChangedByUserId int NULL,
    FromStatus nvarchar(30) NULL,
    ToStatus nvarchar(30) NOT NULL,
    Note nvarchar(500) NULL,
    ChangedAt datetime2 NOT NULL,
    CONSTRAINT PK_MaintenanceRequestHistory PRIMARY KEY (HistoryId),
    CONSTRAINT FK_MaintenanceRequestHistory_Request FOREIGN KEY (RequestId) REFERENCES MaintenanceRequest(RequestId) ON DELETE NO ACTION,
    CONSTRAINT FK_MaintenanceRequestHistory_User FOREIGN KEY (ChangedByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE Inspection
(
    InspectionId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    InspectorUserId int NOT NULL,
    InspectionType nvarchar(50) NOT NULL,
    ScheduledDate date NULL,
    InspectedAt datetime2 NULL,
    ChecklistResults nvarchar(max) NULL,
    InspectionNotes nvarchar(max) NULL,
    Outcome nvarchar(40) NULL,
    NextInspectionDate date NULL,
    PhotoUrl nvarchar(500) NULL,
    CreatedAt datetime2 NOT NULL,
    CONSTRAINT PK_Inspection PRIMARY KEY (InspectionId),
    CONSTRAINT CK_Inspection_InspectionType CHECK (InspectionType IN ('Routine','Quarterly','Annual','Post-Repair','Pre-Retirement')),
    CONSTRAINT CK_Inspection_Outcome CHECK (Outcome IS NULL OR Outcome IN ('Passed','Failed','Conditional','Pending')),
    CONSTRAINT FK_Inspection_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_Inspection_Inspector FOREIGN KEY (InspectorUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE EquipmentSchedule
(
    ScheduleId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    StaffUserId int NOT NULL,
    Location nvarchar(150) NULL,
    Title nvarchar(150) NOT NULL,
    ScheduleType nvarchar(40) NOT NULL,
    ScheduleDate date NOT NULL,
    StartTime time NOT NULL,
    EndTime time NOT NULL,
    Description nvarchar(max) NULL,
    ScheduleStatus nvarchar(30) NOT NULL CONSTRAINT DF_EquipmentSchedule_Status DEFAULT ('Scheduled'),
    CreatedByUserId int NULL,
    CreatedAt datetime2 NOT NULL,
    CancelledByUserId int NULL,
    CancelledAt datetime2 NULL,
    CancellationReason nvarchar(255) NULL,
    IsArchived bit NOT NULL CONSTRAINT DF_EquipmentSchedule_IsArchived DEFAULT (0),
    ArchivedAt datetime2 NULL,
    CONSTRAINT PK_EquipmentSchedule PRIMARY KEY (ScheduleId),
    CONSTRAINT CK_EquipmentSchedule_Type CHECK (ScheduleType IN ('Equipment session','Maintenance','Inspection','Appointment')),
    CONSTRAINT CK_EquipmentSchedule_Status CHECK (ScheduleStatus IN ('Scheduled','Confirmed','Approved','Cancelled')),
    CONSTRAINT CK_EquipmentSchedule_TimeRange CHECK (EndTime > StartTime),
    CONSTRAINT FK_EquipmentSchedule_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_EquipmentSchedule_Staff FOREIGN KEY (StaffUserId) REFERENCES Users(UserId) ON DELETE NO ACTION,
    CONSTRAINT FK_EquipmentSchedule_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION,
    CONSTRAINT FK_EquipmentSchedule_CancelledBy FOREIGN KEY (CancelledByUserId) REFERENCES Users(UserId) ON DELETE NO ACTION
);
GO

CREATE TABLE Notification
(
    NotificationId int IDENTITY(1,1) NOT NULL,
    RecipientUserId int NULL,
    RecipientRoleId int NULL,
    EquipmentId int NULL,
    RequestId int NULL,
    NotificationType nvarchar(50) NOT NULL,
    Title nvarchar(150) NOT NULL,
    Message nvarchar(max) NOT NULL,
    IsRead bit NOT NULL CONSTRAINT DF_Notification_IsRead DEFAULT (0),
    CreatedAt datetime2 NOT NULL,
    CONSTRAINT PK_Notification PRIMARY KEY (NotificationId),
    CONSTRAINT CK_Notification_Type CHECK (NotificationType IN ('Maintenance','Warranty','Audit','Inspection','Schedule','System')),
    CONSTRAINT FK_Notification_User FOREIGN KEY (RecipientUserId) REFERENCES Users(UserId) ON DELETE SET NULL,
    CONSTRAINT FK_Notification_Role FOREIGN KEY (RecipientRoleId) REFERENCES [Role](RoleId) ON DELETE SET NULL,
    CONSTRAINT FK_Notification_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE SET NULL,
    CONSTRAINT FK_Notification_Request FOREIGN KEY (RequestId) REFERENCES MaintenanceRequest(RequestId) ON DELETE SET NULL
);
GO

CREATE TABLE DepreciationRecord
(
    DepreciationId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    FiscalYear int NOT NULL,
    DepreciationMethod nvarchar(40) NULL,
    OpeningBookValue decimal(12,2) NULL,
    DepreciationAmount decimal(12,2) NULL,
    AccumulatedDepreciation decimal(12,2) NULL,
    ClosingBookValue decimal(12,2) NULL,
    CalculatedAt datetime2 NULL,
    CONSTRAINT PK_DepreciationRecord PRIMARY KEY (DepreciationId),
    CONSTRAINT CK_DepreciationRecord_Method CHECK (DepreciationMethod IS NULL OR DepreciationMethod IN ('Straight-Line','Declining Balance')),
    CONSTRAINT FK_DepreciationRecord_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT UQ_DepreciationRecord_EquipmentYear UNIQUE (EquipmentId, FiscalYear)
);
GO

CREATE TABLE RetirementAssessment
(
    AssessmentId int IDENTITY(1,1) NOT NULL,
    EquipmentId int NOT NULL,
    AssessedByUserId int NULL,
    ReportingPeriod nvarchar(40) NOT NULL,
    PurchaseCost decimal(12,2) NOT NULL,
    CumulativeRepairCost decimal(12,2) NOT NULL,
    RepairRatio decimal(6,4) NOT NULL,
    Recommendation nvarchar(60) NULL,
    DecisionStatus nvarchar(30) NULL,
    AssessedAt datetime2 NOT NULL,
    Notes nvarchar(max) NULL,
    CONSTRAINT PK_RetirementAssessment PRIMARY KEY (AssessmentId),
    CONSTRAINT CK_RetirementAssessment_Decision CHECK (DecisionStatus IS NULL OR DecisionStatus IN ('Pending','Review','Approve Retirement','Keep')),
    CONSTRAINT FK_RetirementAssessment_Equipment FOREIGN KEY (EquipmentId) REFERENCES Equipment(EquipmentId) ON DELETE NO ACTION,
    CONSTRAINT FK_RetirementAssessment_User FOREIGN KEY (AssessedByUserId) REFERENCES Users(UserId) ON DELETE SET NULL
);
GO

CREATE UNIQUE INDEX IX_Equipment_SerialNumber ON Equipment(SerialNumber) WHERE SerialNumber IS NOT NULL;
CREATE UNIQUE INDEX IX_MaintenanceAssignment_ActiveRequest ON MaintenanceAssignment(RequestId) WHERE AssignmentStatus = 'Active';
CREATE INDEX IX_Equipment_DepartmentId ON Equipment(DepartmentId);
CREATE INDEX IX_Equipment_CategoryId ON Equipment(CategoryId);
CREATE INDEX IX_Equipment_AvailabilityStatus ON Equipment(AvailabilityStatus);
CREATE INDEX IX_Equipment_IsArchived ON Equipment(IsArchived);
CREATE INDEX IX_Equipment_DeliveryReference ON Equipment(DeliveryReference);
CREATE INDEX IX_EquipmentStatusHistory_EquipmentId ON EquipmentStatusHistory(EquipmentId);
CREATE INDEX IX_EquipmentStatusHistory_ChangedByUserId ON EquipmentStatusHistory(ChangedByUserId);
CREATE INDEX IX_EquipmentStatusHistory_ChangedAt ON EquipmentStatusHistory(ChangedAt);
CREATE INDEX IX_EquipmentActivityLog_EquipmentId ON EquipmentActivityLog(EquipmentId);
CREATE INDEX IX_EquipmentActivityLog_PerformedByUserId ON EquipmentActivityLog(PerformedByUserId);
CREATE INDEX IX_EquipmentActivityLog_ActivityAt ON EquipmentActivityLog(ActivityAt);
CREATE INDEX IX_MaintenanceRequest_EquipmentId ON MaintenanceRequest(EquipmentId);
CREATE INDEX IX_MaintenanceRequest_ReporterUserId ON MaintenanceRequest(ReporterUserId);
CREATE INDEX IX_MaintenanceRequest_RequestStatus ON MaintenanceRequest(RequestStatus);
CREATE INDEX IX_MaintenanceRequest_SubmittedAt ON MaintenanceRequest(SubmittedAt);
CREATE INDEX IX_MaintenanceAssignment_StaffUserId ON MaintenanceAssignment(StaffUserId);
CREATE INDEX IX_MaintenanceAssignment_AssignedByUserId ON MaintenanceAssignment(AssignedByUserId);
CREATE INDEX IX_MaintenanceLog_RequestId ON MaintenanceLog(RequestId);
CREATE INDEX IX_MaintenanceLog_EquipmentId ON MaintenanceLog(EquipmentId);
CREATE INDEX IX_MaintenanceLog_TechnicianUserId ON MaintenanceLog(TechnicianUserId);
CREATE INDEX IX_MaintenanceRequestHistory_RequestId ON MaintenanceRequestHistory(RequestId);
CREATE INDEX IX_MaintenanceRequestHistory_ChangedByUserId ON MaintenanceRequestHistory(ChangedByUserId);
CREATE INDEX IX_Inspection_EquipmentId ON Inspection(EquipmentId);
CREATE INDEX IX_Inspection_InspectorUserId ON Inspection(InspectorUserId);
CREATE INDEX IX_Inspection_InspectedAt ON Inspection(InspectedAt);
CREATE INDEX IX_EquipmentSchedule_EquipmentId ON EquipmentSchedule(EquipmentId);
CREATE INDEX IX_EquipmentSchedule_StaffUserId ON EquipmentSchedule(StaffUserId);
CREATE INDEX IX_EquipmentSchedule_CreatedByUserId ON EquipmentSchedule(CreatedByUserId);
CREATE INDEX IX_EquipmentSchedule_CancelledByUserId ON EquipmentSchedule(CancelledByUserId);
CREATE INDEX IX_EquipmentSchedule_ScheduleDate ON EquipmentSchedule(ScheduleDate);
CREATE INDEX IX_Notification_RecipientUserId_IsRead ON Notification(RecipientUserId, IsRead);
CREATE INDEX IX_Notification_RecipientRoleId ON Notification(RecipientRoleId);
CREATE INDEX IX_Notification_EquipmentId ON Notification(EquipmentId);
CREATE INDEX IX_Notification_RequestId ON Notification(RequestId);
CREATE INDEX IX_RetirementAssessment_EquipmentId ON RetirementAssessment(EquipmentId);
CREATE INDEX IX_RetirementAssessment_AssessedByUserId ON RetirementAssessment(AssessedByUserId);
GO

SET IDENTITY_INSERT [Role] ON;
INSERT INTO [Role] (RoleId, RoleName, Description) VALUES
(1, N'SuperAdmin', N'Campus-wide system access. Manages departments, administrators, and system settings.'),
(2, N'Administrator', N'Department-scoped access. Manages equipment, maintenance, inspections, and staff.'),
(3, N'Staff', N'Task-scoped access. Views assigned maintenance tasks and department equipment.');
SET IDENTITY_INSERT [Role] OFF;

SET IDENTITY_INSERT Department ON;
INSERT INTO Department (DepartmentId, Code, Name, IsActive, IsArchived, CreatedAt) VALUES
(1, N'COTE', N'College of Technology and Engineering', 1, 0, '2026-01-01T00:00:00'),
(2, N'COED', N'College of Education', 1, 0, '2026-01-01T00:00:00'),
(3, N'CAS', N'College of Arts and Sciences', 1, 0, '2026-01-01T00:00:00'),
(4, N'CHMT', N'College of Hospitality Management and Tourism', 1, 0, '2026-01-01T00:00:00');
SET IDENTITY_INSERT Department OFF;

SET IDENTITY_INSERT EquipmentCategory ON;
INSERT INTO EquipmentCategory (CategoryId, CategoryName, Description, IsArchived) VALUES
(1, N'Computer Equipment', N'Desktops, laptops, and monitors.', 0),
(2, N'Computer Accessories', N'Keyboards, mice, and other peripherals.', 0),
(3, N'Networking Equipment', N'Routers, switches, and network tools.', 0),
(4, N'Presentation Equipment', N'Projectors, screens, and speakers.', 0),
(5, N'Printing Equipment', N'Printers and scanners.', 0),
(6, N'Storage Device', N'External drives and flash drives.', 0);
SET IDENTITY_INSERT EquipmentCategory OFF;
GO

IF OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.__EFMigrationsHistory
    (
        MigrationId nvarchar(150) NOT NULL,
        ProductVersion nvarchar(32) NOT NULL,
        CONSTRAINT PK___EFMigrationsHistory PRIMARY KEY (MigrationId)
    );
END;
GO

INSERT INTO dbo.__EFMigrationsHistory (MigrationId, ProductVersion)
SELECT v.MigrationId, v.ProductVersion
FROM (VALUES
    (N'20261201145931_InitialCreate', N'8.0.22'),
    (N'20261201153535_ArchiveInsteadOfDelete', N'8.0.22'),
    (N'20261201163450_EquipmentDeliveryAndCategories', N'8.0.22'),
    (N'20261201182401_MaintenanceWorkflow', N'8.0.22')
) v(MigrationId, ProductVersion)
WHERE NOT EXISTS
(
    SELECT 1 FROM dbo.__EFMigrationsHistory h WHERE h.MigrationId = v.MigrationId
);
GO
