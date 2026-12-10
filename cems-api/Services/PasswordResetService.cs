using System.Globalization;
using System.Security.Cryptography;
using cems_api.DTOs;

namespace cems_api.Services
{
    public sealed class PasswordResetService(IGoogleEmailService email)
    {
        public string CreateOtp() =>
            RandomNumberGenerator.GetInt32(1_000_000)
                .ToString("D6", CultureInfo.InvariantCulture);

        public string HashOtp(string code) => BCrypt.Net.BCrypt.HashPassword(code);

        public bool VerifyOtp(string hash, string? code) =>
            code is { Length: 6 } &&
            code.All(character => character is >= '0' and <= '9') &&
            BCrypt.Net.BCrypt.Verify(code, hash);

        public string CreateTemporaryPassword() =>
            Convert.ToHexString(RandomNumberGenerator.GetBytes(16));

        public Task SendOtpAsync(
            string recipient,
            string fullName,
            string code,
            CancellationToken cancellationToken) =>
            email.SendAsync(new SendEmailRequest
            {
                To = recipient,
                Subject = "Your CEMS password reset code",
                Body = $"Hello {fullName},\n\nYour CEMS password reset code is {code}.\n\n" +
                    "This code expires in 5 minutes. If you did not request a password reset, you can ignore this message."
            }, cancellationToken);

        public Task SendTemporaryPasswordAsync(
            string recipient,
            string fullName,
            string temporaryPassword,
            CancellationToken cancellationToken) =>
            email.SendAsync(new SendEmailRequest
            {
                To = recipient,
                Subject = "Your CEMS temporary password",
                Body = $"Hello {fullName},\n\nA Super Admin approved your CEMS password reset.\n\n" +
                    $"Temporary password: {temporaryPassword}\n\n" +
                    "It expires in 30 minutes. Sign in with it and immediately choose a new password."
            }, cancellationToken);

        public Task SendNewAccountPasswordAsync(
            string recipient,
            string fullName,
            string username,
            string temporaryPassword,
            CancellationToken cancellationToken) =>
            email.SendAsync(new SendEmailRequest
            {
                To = recipient,
                Subject = "Your new CEMS account",
                Body = $"Hello {fullName},\n\nA CEMS account was created for you.\n\n" +
                    $"Username: {username}\nTemporary password: {temporaryPassword}\n\n" +
                    "The temporary password expires in 30 minutes. Sign in with it and you will be asked to choose a new password."
            }, cancellationToken);
    }
}
