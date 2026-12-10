using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using cems_api.Models;

namespace cems_api.Services
{
    public class TokenService
    {
        public const string MustChangePasswordClaim = "must_change_password";
        public const string TokenVersionClaim = "ver";

        private readonly IConfiguration _config;

        public TokenService(IConfiguration config)
        {
            _config = config;
        }

        public string CreateToken(Users user, string roleName)
        {
            var claims = new[]
            {
                new Claim(JwtRegisteredClaimNames.Sub,  user.UserId.ToString()),
                new Claim(JwtRegisteredClaimNames.Name, user.FullName),
                new Claim("username",                   user.Username),
                new Claim(JwtRegisteredClaimNames.Email,user.Email),
                new Claim(ClaimTypes.Role,              roleName),
                new Claim(JwtRegisteredClaimNames.Jti,  Guid.NewGuid().ToString()),
                // Temporary-password accounts may only change their password (see Program.cs).
                new Claim(MustChangePasswordClaim,      user.MustChangePassword ? "true" : "false"),
                // Must match Users.TokenVersion on every request (Program.cs), so old or copied tokens stop working.
                new Claim(TokenVersionClaim,            user.TokenVersion.ToString()),
            };

            var key   = new SymmetricSecurityKey(
                            Encoding.UTF8.GetBytes(_config["Jwt:SecretKey"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var token = new JwtSecurityToken(
                issuer:             _config["Jwt:Issuer"],
                audience:           _config["Jwt:Audience"],
                claims:             claims,
                expires:            DateTime.UtcNow.Add(SessionCookie.Lifetime),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}
