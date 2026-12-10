using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Threading.RateLimiting;
using Google.Apis.Auth.OAuth2;
using Google.Apis.Auth.OAuth2.Flows;
using Google.Apis.Calendar.v3;
using Google.Apis.Gmail.v1;
using Google.Apis.Util.Store;
using cems_api.Data;
using cems_api.Middleware;
using cems_api.Services;

var builder = WebApplication.CreateBuilder(args);

// ── CLI: database-update ──────────────────────────────────
// Run with: dotnet run --project cems-api -- database-update
// Applies EF migrations without starting the web server.
if (args.Contains("database-update"))
{
    builder.Services.AddDbContext<CemsDbContext>(options =>
        options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

    var cliApp = builder.Build();
    await using var scope = cliApp.Services.CreateAsyncScope();
    var db = scope.ServiceProvider.GetRequiredService<CemsDbContext>();
    await db.Database.MigrateAsync();
    return;
}

// ── CLI: init-admin ───────────────────────────────────────
// Run with: dotnet run --project cems-api -- init-admin
// Creates the initial SuperAdmin account interactively.
// The web server is NOT started during this operation.
if (args.Contains("init-admin"))
{
    // Build only what is needed: DbContext + BCrypt — no HTTP pipeline.
    builder.Services.AddDbContext<CemsDbContext>(options =>
        options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

    var cliApp = builder.Build();
    await SuperAdminInitializer.RunAsync(cliApp.Services);
    return;
}

// ── Database ─────────────────────────────────────────────
builder.Services.AddDbContext<CemsDbContext>(options =>
    options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// ── JWT Auth ─────────────────────────────────────────────
// No default key in appsettings.json: a server without its own key must refuse to start,
// otherwise tokens would be signed with a value anyone can read in the repository.
var jwtKey = builder.Configuration["Jwt:SecretKey"];
if (string.IsNullOrWhiteSpace(jwtKey) || Encoding.UTF8.GetByteCount(jwtKey) < 32)
    throw new InvalidOperationException(
        "Jwt:SecretKey is missing or shorter than 32 bytes. Set the Jwt__SecretKey environment variable " +
        "(or use 'dotnet user-secrets set Jwt:SecretKey <value>' in development) to a long random value.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer           = true,
            ValidateAudience         = true,
            ValidateLifetime         = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer              = builder.Configuration["Jwt:Issuer"],
            ValidAudience            = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey         = new SymmetricSecurityKey(
                                           Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew                = TimeSpan.Zero,
        };
        options.Events = new JwtBearerEvents
        {
            // The token is read only from the HttpOnly session cookie. An "Authorization: Bearer" header is
            // ignored, so a token copied out of the browser cannot be replayed from Postman or another site.
            OnMessageReceived = context =>
            {
                context.Token = context.Request.Cookies[SessionCookie.Name];
                return Task.CompletedTask;
            },
            // A valid signature is not enough: the account must still exist, be active, be in an active
            // department, have the same role, and the token's version must match the database. Logging out,
            // changing or resetting a password, or deactivating an account raises the version, which ends
            // every older token at once.
            OnTokenValidated = async context =>
            {
                var principal = context.Principal!;
                var idText = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub);
                var db = context.HttpContext.RequestServices.GetRequiredService<CemsDbContext>();
                var user = int.TryParse(idText, out var userId)
                    ? await db.Users.AsNoTracking().Include(u => u.Role).Include(u => u.Department)
                        .FirstOrDefaultAsync(u => u.UserId == userId)
                    : null;
                if (user is null
                    || user.AccountStatus != "Active"
                    || user.Department is { IsActive: false } or { IsArchived: true }
                    || (user.MustChangePassword &&
                        (!user.TemporaryPasswordExpiresAtUtc.HasValue ||
                         user.TemporaryPasswordExpiresAtUtc.Value <= DateTime.UtcNow))
                    || user.Role?.RoleName != principal.FindFirstValue(ClaimTypes.Role)
                    || user.TokenVersion.ToString() != principal.FindFirstValue(TokenService.TokenVersionClaim))
                {
                    SessionCookie.Delete(context.HttpContext);
                    context.Fail("This session has ended.");
                    return;
                }
                // Sliding expiry: while the user keeps working the session is renewed; 30 minutes without any
                // request and the token expires on the server, no matter what the browser does.
                if (context.SecurityToken.ValidTo - DateTime.UtcNow < SessionCookie.Lifetime / 2)
                {
                    var tokens = context.HttpContext.RequestServices.GetRequiredService<TokenService>();
                    SessionCookie.Append(context.HttpContext, tokens.CreateToken(user, user.Role!.RoleName));
                }
            },
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, cancellationToken) =>
    {
        var retryAfterSeconds = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
            ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds))
            : 60;
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            message = $"Too many attempts. Retry in {retryAfterSeconds} seconds.",
            retryAfterSeconds
        }, cancellationToken);
    };
    // Per-account lockout (AuthController) stops guessing one account's password; this stops one computer
    // trying a common password against many accounts.
    options.AddPolicy("login", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
    options.AddPolicy("user-registration-verify", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
    options.AddPolicy("user-registration-resend", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromHours(1),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
    options.AddPolicy("password-reset-start", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(15),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
    options.AddPolicy("password-reset-verify", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true,
            }));
});

// ── Google OAuth and API clients ───────────────────────────
var dataProtection = builder.Services.AddDataProtection()
    .SetApplicationName("CEMS");
var dataProtectionKeysPath = builder.Configuration["CEMS_DATA_PROTECTION_KEYS_PATH"];
if (!string.IsNullOrWhiteSpace(dataProtectionKeysPath))
{
    Directory.CreateDirectory(dataProtectionKeysPath);
    dataProtection.PersistKeysToFileSystem(new DirectoryInfo(dataProtectionKeysPath));
}

builder.Services.AddScoped<IDataStore, ProtectedGoogleTokenDataStore>();
builder.Services.AddScoped<GoogleAuthorizationCodeFlow>(services =>
    new GoogleAuthorizationCodeFlow(new GoogleAuthorizationCodeFlow.Initializer
    {
        ClientSecrets = new ClientSecrets
        {
            ClientId = builder.Configuration["GOOGLE_CLIENT_ID"] ?? string.Empty,
            ClientSecret = builder.Configuration["GOOGLE_CLIENT_SECRET"] ?? string.Empty
        },
        Scopes =
        [
            GmailService.Scope.GmailSend,
            CalendarService.Scope.CalendarEvents
        ],
        DataStore = services.GetRequiredService<IDataStore>()
    }));

// ── Services ──────────────────────────────────────────────
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<PasswordResetService>();
builder.Services.AddScoped<IGoogleOAuthService, GoogleOAuthService>();
builder.Services.AddScoped<IGoogleOAuthStateStore, GoogleOAuthStateStore>();
builder.Services.AddScoped<IGoogleEmailService, GoogleEmailService>();
builder.Services.AddScoped<UserEmailVerificationService>();
builder.Services.AddSingleton<UserEmailVerificationRequestRateLimiter>();
builder.Services.AddScoped<IGoogleCalendarService, GoogleCalendarService>();
builder.Services.AddSingleton<FileStorage>();
builder.Services.AddHostedService<ScheduleAlertService>();
builder.Services.AddHostedService<NotificationEmailService>();
// All DateTimes are stored in UTC. SQL Server hands them back without a time zone, so mark them
// as UTC when sending JSON ("...Z"); the browser then shows them in the user's local time.
builder.Services.AddControllers()
    .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new UtcDateTimeConverter()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddExceptionHandler<GoogleIntegrationExceptionHandler>();
builder.Services.AddProblemDetails();

// ── CORS (which frontend addresses may call the API) ──────
// appsettings.json lists the Vite dev server. When hosted, set Cors__AllowedOrigins__0 (and __1, ...)
// to the deployed frontend address, e.g. https://cems.vercel.app (no trailing slash).
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()); // lets the listed frontend send the session cookie
});

var app = builder.Build();

// Migrations are not run automatically on laptops (run `dotnet ef database update` yourself).
// A hosted server opts in with Database__MigrateOnStartup=true (see DEPLOYMENT.md).
if (builder.Configuration.GetValue<bool>("Database:MigrateOnStartup"))
{
    await using var migrationScope = app.Services.CreateAsyncScope();
    var db = migrationScope.ServiceProvider.GetRequiredService<CemsDbContext>();
    await db.Database.MigrateAsync();
}

// ── Middleware ────────────────────────────────────────────
// Any unexpected error answers with a plain message only: no stack trace, SQL or table names reach the
// browser, even in Development. The full error is still written to the server log.
app.UseExceptionHandler(errorApp => errorApp.Run(context =>
    context.Response.WriteAsJsonAsync(new { message = "Something went wrong on the server. Please try again." })));
app.UseStatusCodePages();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Security headers on every API response:
// nosniff stops browsers guessing file types (an uploaded "photo" can never run as a script);
// DENY stops other sites framing CEMS (click-jacking); no-referrer keeps CEMS addresses out of other sites' logs;
// no-store stops the browser keeping copies of personal data (users, reports) in its cache.
app.Use(async (context, next) =>
{
    var headers = context.Response.Headers;
    headers["X-Content-Type-Options"] = "nosniff";
    headers["X-Frame-Options"] = "DENY";
    headers["Referrer-Policy"] = "no-referrer";
    headers["Cache-Control"] = "no-store";
    await next();
});

if (!app.Environment.IsDevelopment())
    app.UseHsts(); // browsers remember to use HTTPS only for this site

app.UseHttpsRedirection();
app.UseRouting();
app.UseCors("AllowFrontend");
app.UseAuthentication();

// A temporary password must be replaced before anything else: the token says so (TokenService),
// and every endpoint except "who am I" and "change password" refuses until it is done.
string[] allowedWithTemporaryPassword = { "/api/auth/me", "/api/auth/change-password", "/api/auth/logout" };
app.Use(async (context, next) =>
{
    if (context.User.FindFirst(TokenService.MustChangePasswordClaim)?.Value == "true"
        && !allowedWithTemporaryPassword.Any(path => context.Request.Path.Equals(path, StringComparison.OrdinalIgnoreCase)))
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        await context.Response.WriteAsJsonAsync(new { message = "Change your temporary password before continuing.", mustChangePassword = true });
        return;
    }
    await next();
});

app.UseAuthorization();
app.UseRateLimiter();
app.MapControllers();
app.Run();
