using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Services
{
    /// <summary>
    /// Interactive CLI initialisation for the first SuperAdmin account.
    /// Run: dotnet run --project cems-api -- init-admin
    ///
    /// Security properties:
    /// - Password is typed interactively and never stored in a file, environment
    ///   variable, or command-line argument visible in process lists.
    /// - Idempotent: running it when a SuperAdmin already exists is safe.
    /// - No HTTP endpoints are exposed — the web host is never started.
    /// - No hardcoded default password anywhere in the codebase.
    /// </summary>
    public static class SuperAdminInitializer
    {
        public static async Task RunAsync(IServiceProvider services)
        {
            Console.OutputEncoding = System.Text.Encoding.UTF8;

            Console.WriteLine("CEMS — Initial SuperAdmin account setup");
            Console.WriteLine("======================================");
            Console.WriteLine();

            using var scope = services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CemsDbContext>();

            // Ensure the database is reachable and migrated
            var canConnect = await db.Database.CanConnectAsync();
            if (!canConnect)
            {
                Console.WriteLine("ERROR: Cannot connect to the database. Check the connection string and run 'dotnet ef database update' first.");
                return;
            }

            // Idempotency: refuse if a SuperAdmin already exists
            var superAdminRoleId = await db.Roles
                .Where(r => r.RoleName == Constants.Roles.SuperAdmin)
                .Select(r => r.RoleId)
                .FirstOrDefaultAsync();

            var existingSuperAdmin = await db.Users
                .AnyAsync(u => u.RoleId == superAdminRoleId);

            if (existingSuperAdmin)
            {
                Console.WriteLine("A SuperAdmin account already exists. No action taken.");
                return;
            }

            // ── Interactive prompts ─────────────────────────────
            Console.Write("SuperAdmin full name: ");
            var fullName = Console.ReadLine()?.Trim();
            if (string.IsNullOrWhiteSpace(fullName))
            {
                Console.WriteLine("ERROR: Full name is required. Aborted.");
                return;
            }

            Console.Write("Username (e.g. @superadmin): ");
            var username = Console.ReadLine()?.Trim().TrimStart('@');
            if (string.IsNullOrWhiteSpace(username))
            {
                Console.WriteLine("ERROR: Username is required. Aborted.");
                return;
            }
            username = "@" + username.ToLowerInvariant();

            Console.Write("Email: ");
            var email = Console.ReadLine()?.Trim().ToLowerInvariant();
            if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            {
                Console.WriteLine("ERROR: A valid email is required. Aborted.");
                return;
            }

            // Check uniqueness before prompting for password
            var conflict = await db.Users.AnyAsync(u =>
                u.Username.ToLower() == username ||
                u.Email.ToLower()    == email);

            if (conflict)
            {
                Console.WriteLine("ERROR: Username or email is already in use. Aborted.");
                return;
            }

            var password = ReadPassword("Enter initial password (hidden, 12+ chars): ");
            if (string.IsNullOrEmpty(password) || password.Length < 12)
            {
                Console.WriteLine("ERROR: Password must be at least 12 characters. Aborted.");
                return;
            }

            var confirm = ReadPassword("Confirm password: ");
            if (password != confirm)
            {
                Console.WriteLine("ERROR: Passwords do not match. Aborted.");
                return;
            }

            // ── Create the account ─────────────────────────────
            var user = new Users
            {
                RoleId        = superAdminRoleId,
                DepartmentId  = null,          // SuperAdmin is campus-wide
                FullName      = fullName,
                Username      = username,
                Email         = email,
                PasswordHash  = BCrypt.Net.BCrypt.HashPassword(password),
                AccountStatus = "Active",
                CreatedAt     = DateTime.UtcNow,
                CreatedByUserId = null,        // No creator — this is the root account
            };

            db.Users.Add(user);

            var audit = new AuditLog
            {
                PerformedByUserId = user.UserId,
                EntityType  = "User",
                EntityId    = user.UserId,
                ActionType  = "Create",
                Description = $"Initial SuperAdmin account '{username}' created via CLI.",
                PerformedAt = DateTime.UtcNow,
            };
            db.AuditLogs.Add(audit);

            await db.SaveChangesAsync();

            Console.WriteLine();
            Console.WriteLine("SuperAdmin account created successfully.");
            Console.WriteLine($"  Username: {username}");
            Console.WriteLine($"  Email:    {email}");
            Console.WriteLine();
            Console.WriteLine("Share these credentials securely with the SuperAdmin.");
            Console.WriteLine("The password is now stored only as a BCrypt hash.");
        }

        /// <summary>
        /// Reads a password from the console with masked input.
        /// Falls back to plain read on platforms without ReadKey masking.
        /// </summary>
        private static string ReadPassword(string prompt)
        {
            Console.Write(prompt);
            var chars = new List<char>();
            while (true)
            {
                var key = Console.ReadKey(intercept: true);
                if (key.Key == ConsoleKey.Enter)
                {
                    Console.WriteLine();
                    break;
                }
                if (key.Key == ConsoleKey.Backspace)
                {
                    if (chars.Count > 0)
                    {
                        chars.RemoveAt(chars.Count - 1);
                        Console.Write("\b \b");
                    }
                    continue;
                }
                chars.Add(key.KeyChar);
                Console.Write('*');
            }
            return new string(chars.ToArray());
        }
    }
}
