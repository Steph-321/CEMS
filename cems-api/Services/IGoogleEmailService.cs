using cems_api.DTOs;

namespace cems_api.Services
{
    public interface IGoogleEmailService
    {
        void Validate(SendEmailRequest request);
        Task<SendEmailResponse> SendAsync(
            SendEmailRequest request,
            CancellationToken cancellationToken);
    }
}
