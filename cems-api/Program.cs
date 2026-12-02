using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using cems_api.Data;
using cems_api.Services;

var builder = WebApplication.CreateBuilder(args);
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("ConnectionStrings:DefaultConnection is not configured.");

// ── CLI: init-admin ───────────────────────────────────────
// Run with: dotnet run --project cems-api -- init-admin
// Creates the initial SuperAdmin account interactively.
// The web server is NOT started during this operation.
if (args.Contains("init-admin"))
{
    // Build only what is needed: DbContext + BCrypt — no HTTP pipeline.
    builder.Services.AddDbContext<CemsDbContext>(options =>
        options.UseSqlServer(connectionString));

    var cliApp = builder.Build();
    await SuperAdminInitializer.RunAsync(cliApp.Services);
    return;
}

// ── Database ─────────────────────────────────────────────
builder.Services.AddDbContext<CemsDbContext>(options =>
    options.UseSqlServer(connectionString));

// ── JWT Auth ─────────────────────────────────────────────
var jwtKey = builder.Configuration["Jwt:SecretKey"]
    ?? throw new InvalidOperationException(
        "Jwt:SecretKey is not configured. Set the CEMS__Jwt__SecretKey environment variable.");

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
                                           Encoding.UTF8.GetBytes(jwtKey))
        };
    });

builder.Services.AddAuthorization();

// ── Services ──────────────────────────────────────────────
builder.Services.AddScoped<TokenService>();
// All DateTimes are stored in UTC. SQL Server hands them back without a time zone, so mark them
// as UTC when sending JSON ("...Z"); the browser then shows them in the user's local time.
builder.Services.AddControllers()
    .AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new UtcDateTimeConverter()));
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// ── CORS (allow React dev server) ─────────────────────────
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

// ── Middleware ────────────────────────────────────────────
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors("AllowFrontend");
app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();
