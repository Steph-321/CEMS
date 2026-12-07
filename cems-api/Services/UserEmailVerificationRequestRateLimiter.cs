using System.Threading.RateLimiting;

namespace cems_api.Services
{
    public sealed class UserEmailVerificationRequestRateLimiter : IDisposable
    {
        private readonly PartitionedRateLimiter<string> _limiter =
            PartitionedRateLimiter.Create<string, string>(ipAddress =>
                RateLimitPartition.GetFixedWindowLimiter(ipAddress, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10,
                    Window = TimeSpan.FromHours(1),
                    QueueLimit = 0,
                    AutoReplenishment = true,
                }));

        public bool TryAcquire(string partitionKey, out int retryAfterSeconds)
        {
            using var lease = _limiter.AttemptAcquire(partitionKey);
            if (lease.IsAcquired)
            {
                retryAfterSeconds = 0;
                return true;
            }

            retryAfterSeconds = lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds))
                : 60;
            return false;
        }

        public void Dispose() => _limiter.Dispose();
    }
}
