using System.Net.Mail;
using System.Text;
using Google.Apis.Gmail.v1;
using Google.Apis.Gmail.v1.Data;
using cems_api.DTOs;

namespace cems_api.Services
{
    public sealed class GoogleEmailService : IGoogleEmailService
    {
        private readonly IGoogleOAuthService _oauth;

        public GoogleEmailService(IGoogleOAuthService oauth)
        {
            _oauth = oauth;
        }

        public async Task<SendEmailResponse> SendAsync(
            SendEmailRequest request,
            CancellationToken cancellationToken)
        {
            Validate(request);

            var recipient = new MailAddress(request.To).Address;
            var mimeMessage = string.Join("\r\n",
                $"To: {recipient}",
                $"Subject: =?UTF-8?B?{Convert.ToBase64String(Encoding.UTF8.GetBytes(request.Subject))}?=",
                "MIME-Version: 1.0",
                "Content-Type: text/plain; charset=UTF-8",
                "Content-Transfer-Encoding: base64",
                "",
                Convert.ToBase64String(Encoding.UTF8.GetBytes(request.Body)));
            var rawMessage = Convert.ToBase64String(Encoding.UTF8.GetBytes(mimeMessage))
                .TrimEnd('=')
                .Replace('+', '-')
                .Replace('/', '_');

            var credential = await _oauth.GetCredentialAsync(cancellationToken);
            var gmail = new GmailService(new Google.Apis.Services.BaseClientService.Initializer
            {
                HttpClientInitializer = credential,
                ApplicationName = "CEMS"
            });

            var sentMessage = await gmail.Users.Messages.Send(
                    new Message { Raw = rawMessage },
                    "me")
                .ExecuteAsync(cancellationToken);

            return new SendEmailResponse(sentMessage.Id);
        }

        public void Validate(SendEmailRequest request)
        {
            if (request.Subject.Contains('\r') || request.Subject.Contains('\n'))
                throw new ArgumentException("Email subject cannot contain line breaks.");

            try
            {
                _ = new MailAddress(request.To);
            }
            catch (FormatException)
            {
                throw new ArgumentException("To must be a valid email address.");
            }
        }
    }
}
