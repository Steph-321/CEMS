using System.Text.Json;
using Google.Apis.Util.Store;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Services
{
    public sealed class ProtectedGoogleTokenDataStore : IDataStore
    {
        private readonly CemsDbContext _db;
        private readonly IDataProtector _protector;

        public ProtectedGoogleTokenDataStore(
            CemsDbContext db,
            IDataProtectionProvider protectionProvider)
        {
            _db = db;
            _protector = protectionProvider.CreateProtector("CEMS.GoogleOAuthToken.v1");
        }

        public async Task StoreAsync<T>(string key, T value)
        {
            var serialized = JsonSerializer.Serialize(value);
            var protectedValue = _protector.Protect(serialized);
            var token = await _db.GoogleOAuthTokens.SingleOrDefaultAsync(item => item.Id == key);

            if (token is null)
            {
                _db.GoogleOAuthTokens.Add(new GoogleOAuthToken
                {
                    Id = key,
                    ProtectedToken = protectedValue,
                    UpdatedAt = DateTime.UtcNow
                });
            }
            else
            {
                token.ProtectedToken = protectedValue;
                token.UpdatedAt = DateTime.UtcNow;
            }

            await _db.SaveChangesAsync();
        }

        public async Task<T?> GetAsync<T>(string key)
        {
            var token = await _db.GoogleOAuthTokens
                .AsNoTracking()
                .SingleOrDefaultAsync(item => item.Id == key);

            if (token is null)
                return default;

            var serialized = _protector.Unprotect(token.ProtectedToken);
            return JsonSerializer.Deserialize<T>(serialized);
        }

        public async Task DeleteAsync<T>(string key)
        {
            var token = await _db.GoogleOAuthTokens.SingleOrDefaultAsync(item => item.Id == key);
            if (token is null)
                return;

            _db.GoogleOAuthTokens.Remove(token);
            await _db.SaveChangesAsync();
        }

        public async Task ClearAsync()
        {
            await _db.GoogleOAuthTokens.ExecuteDeleteAsync();
        }
    }
}
