using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using cems_api.DTOs;

namespace cems_api.Services
{
    public sealed class UserEmailVerificationService
    {
        private readonly IDataProtector _otpProtector;
        private readonly IGoogleEmailService _email;

        public UserEmailVerificationService(
            IDataProtectionProvider protectionProvider,
            IGoogleEmailService email)
        {
            _otpProtector = protectionProvider.CreateProtector("CEMS.UserRegistrationOTP.v1");
            _email = email;
        }

        public (string Code, string ProtectedCode) CreateCode()
        {
            var code = RandomNumberGenerator.GetInt32(1_000_000)
                .ToString("D6", CultureInfo.InvariantCulture);
            return (code, _otpProtector.Protect(code));
        }

        public bool VerifyCode(string protectedCode, string? submittedCode)
        {
            if (submittedCode is null || submittedCode.Length != 6 ||
                submittedCode.Any(character => character < '0' || character > '9'))
                return false;

            var expected = Encoding.ASCII.GetBytes(_otpProtector.Unprotect(protectedCode));
            var submitted = Encoding.ASCII.GetBytes(submittedCode);
            return expected.Length == submitted.Length &&
                CryptographicOperations.FixedTimeEquals(expected, submitted);
        }

        public Task SendCodeAsync(
            string email,
            string fullName,
            string code,
            CancellationToken cancellationToken) =>
            _email.SendAsync(new SendEmailRequest
            {
                To = email,
                Subject = "Verify your CEMS account email",
                Body = $"Hello {fullName},\n\nYour CEMS account verification code is {code}.\n\n" +
                    "This code expires in 5 minutes. If you did not expect this message, you can ignore it."
            }, cancellationToken);
    }
}
