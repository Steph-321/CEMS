namespace cems_api.Services
{
    public interface IGoogleOAuthStateStore
    {
        Task SaveAsync(
            string protectedState,
            DateTimeOffset expiresAt,
            CancellationToken cancellationToken);

        Task<bool> ConsumeAsync(string protectedState, CancellationToken cancellationToken);
    }
}
