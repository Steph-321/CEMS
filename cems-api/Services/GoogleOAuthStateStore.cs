using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using cems_api.Data;
using cems_api.Models;

namespace cems_api.Services
{
    public sealed class GoogleOAuthStateStore : IGoogleOAuthStateStore
    {
        private readonly CemsDbContext _db;

        public GoogleOAuthStateStore(CemsDbContext db)
        {
            _db = db;
        }

        public async Task SaveAsync(
            string protectedState,
            DateTimeOffset expiresAt,
            CancellationToken cancellationToken)
        {
            var now = DateTimeOffset.UtcNow;
            await _db.GoogleOAuthStates
                .Where(state => state.ExpiresAt <= now)
                .ExecuteDeleteAsync(cancellationToken);

            _db.GoogleOAuthStates.Add(new GoogleOAuthState
            {
                StateHash = Hash(protectedState),
                ExpiresAt = expiresAt
            });
            await _db.SaveChangesAsync(cancellationToken);
        }

        public async Task<bool> ConsumeAsync(
            string protectedState,
            CancellationToken cancellationToken)
        {
            var rowsDeleted = await _db.GoogleOAuthStates
                .Where(state =>
                    state.StateHash == Hash(protectedState) &&
                    state.ExpiresAt > DateTimeOffset.UtcNow)
                .ExecuteDeleteAsync(cancellationToken);

            return rowsDeleted == 1;
        }

        private static string Hash(string state) =>
            Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(state)));
    }
}
