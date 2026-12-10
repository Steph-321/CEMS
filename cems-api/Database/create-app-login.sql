/*
  Least-privilege database account for the CEMS API.

  The API should NOT connect as the server admin (or as your Windows login, which is sysadmin).
  cems_app can only read and write rows. It cannot create, alter or drop tables, read other
  databases, or manage logins, so even a bug in the API could never drop or reshape the database.

  Migrations need more rights, so they are run separately with the admin login:
      dotnet run --project cems-api -- database-update
  and the hosted API must keep Database__MigrateOnStartup unset (or false).

  Replace <STRONG_PASSWORD> with a long random value. Never commit the real password.
*/

/* ── Option A: Azure SQL Database ─────────────────────────────────────────────
   Connect to the CEMS database itself (not master) as the server admin, then run: */
CREATE USER cems_app WITH PASSWORD = '<STRONG_PASSWORD>';
ALTER ROLE db_datareader ADD MEMBER cems_app;
ALTER ROLE db_datawriter ADD MEMBER cems_app;
GO
/* API connection string (App Service > Configuration > Connection strings > DefaultConnection):
   Server=tcp:<server>.database.windows.net,1433;Initial Catalog=<db>;User ID=cems_app;
   Password=<STRONG_PASSWORD>;Encrypt=True;TrustServerCertificate=False;MultipleActiveResultSets=True; */


/* ── Option B: local SQL Server Express (database "cedbms") ───────────────────
   SQL logins need "SQL Server and Windows Authentication mode" turned on
   (SSMS > server Properties > Security), then restart the SQL Server service.
   Comment out Option A and run this instead:

USE master;
CREATE LOGIN cems_app WITH PASSWORD = '<STRONG_PASSWORD>', CHECK_POLICY = ON;
GO
USE cedbms;
CREATE USER cems_app FOR LOGIN cems_app;
ALTER ROLE db_datareader ADD MEMBER cems_app;
ALTER ROLE db_datawriter ADD MEMBER cems_app;
GO

   API connection string (set it with: dotnet user-secrets set "ConnectionStrings:DefaultConnection" "..."):
   Server=localhost\SQLEXPRESS;Database=cedbms;User ID=cems_app;Password=<STRONG_PASSWORD>;
   TrustServerCertificate=True;MultipleActiveResultSets=true
*/


/* ── Proof for the demo: signed in as cems_app, both of these are refused ──────
   DROP TABLE Users;            -- fails: permission denied
   ALTER TABLE Users ADD x INT; -- fails: permission denied
*/
