# Google Gmail and Calendar integration

The API uses a single system Google account for outbound email and event
management. The OAuth callback is `/signin-google`; only a Super Admin can
start authorization, while event and email operations require a CEMS
Administrator or Super Admin JWT.

## Configuration

For local development, store OAuth client credentials with .NET User Secrets.
Never add OAuth secrets, access tokens, or refresh tokens to source control:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 web client secret |
| `GOOGLE_REDIRECT_URI` | Required outside Development; must exactly match a registered redirect URI. Local default: `http://localhost:5000/signin-google` |
| `CEMS_DATA_PROTECTION_KEYS_PATH` | Optional persistent, private directory for ASP.NET Core Data Protection keys |

Create a **Web application** OAuth client in Google Cloud Console. Enable the
Gmail API and Google Calendar API, add
`http://localhost:5000/signin-google` as an authorized redirect URI, and
configure the OAuth consent screen. If the consent screen is in Testing, add
the Google account that will authorize CEMS as a test user. An API key cannot
authenticate Gmail or Calendar.

If Google displays “Access blocked” or “developer-approved testers”
(`403 access_denied`), add the account you are authorizing with under
**Google Auth Platform → Audience → Test users** in the same Google Cloud
project, then retry with that account. This is a Google Cloud consent-screen
setting; restarting the CEMS API will not resolve it. For production access
outside the test-user list, publish the app and complete any Google
verification required for its scopes.

Store the OAuth client ID and secret locally without committing them:

```powershell
dotnet user-secrets set "GOOGLE_CLIENT_ID" "<OAuth client ID>" --project cems-api
dotnet user-secrets set "GOOGLE_CLIENT_SECRET" "<OAuth client secret>" --project cems-api
npm run dev
```

The local redirect URI defaults to
`http://localhost:5000/signin-google`; register that exact URI in Google Cloud
Console. For production, provide all three OAuth settings through the hosting
environment or a managed secret store, with the redirect URI registered for
that deployment. Restart the API after changing credentials.

## Start or restart the backend API

The ASP.NET Core API project is in `cems-api` and listens at
`http://localhost:5000`. From the repository root, start it with:

```powershell
dotnet run --project .\cems-api
```

Stop an API running in that terminal with `Ctrl+C`, then run the command again.
If it is running in another terminal, find and verify the listener before
stopping it:

```powershell
$listener = Get-NetTCPConnection -LocalPort 5000 -State Listen |
    Select-Object -First 1
if ($listener) {
    $api = Get-Process -Id $listener.OwningProcess
    if ($api.ProcessName -ne "cems-api") {
        throw "Port 5000 is used by $($api.ProcessName), not cems-api."
    }
    Stop-Process -Id $api.Id
}
dotnet run --project .\cems-api
```

`npm run dev` reuses an API already listening on port 5000. Restarting Vite
does not restart that API process, so restart it separately after changing
OAuth credentials. The local .NET setup uses User Secrets; adding a `.env` file
does not configure the API unless an explicit dotenv loader is added.

The OAuth grant requests only Gmail send and Calendar event scopes. The
authorization flow requests offline access and consent so Google can return a
refresh token. `UserCredential` refreshes expired access tokens automatically;
the Google client flow writes refreshed credentials back to the protected
token store.

Token payloads are encrypted with ASP.NET Core Data Protection before being
stored in the `GoogleOAuthToken` SQL Server table. Keep the Data Protection key
directory persistent, private to the API service account, and shared by all
instances that need to use the same token store. Losing those keys makes the
stored token unreadable and requires Google authorization again.

Apply the database migration before starting the integration:

```powershell
dotnet run --project cems-api -- database-update
```

## User creation and email verification

The **Add New User** form validates a Gmail address before submission. The
backend accepts `@gmail.com` only, requires a 6–30 character local part made
from letters, numbers, and non-consecutive periods, and rejects common
placeholder-style names with `400 No Gmail account found you provided.`.
It rejects duplicate CEMS emails and usernames, hashes the temporary password,
and creates the account before starting email verification. The account is
marked to change its temporary password after the first sign-in.

Mailbox existence is approximated by those format and placeholder checks;
Google does not provide an API for looking up arbitrary Gmail addresses.
Therefore an unowned but plausible-looking address may pass the initial
checks. After account creation, the form calls
`POST /api/users/email-verifications` and shows the OTP step. The code expires
after 5 minutes, allows 5 incorrect attempts, enforces a 60-second resend
cooldown, and permits at most 5 sends during the 30-minute challenge lifetime.
If email delivery fails, the account remains created and the form reports the
failure instead of asking the administrator to create the account again.

Email delivery requires the connected Google account. Apply migrations before
using email verification with `dotnet run --project cems-api -- database-update`.
Keep the Data Protection key ring persistent and private; changing a user's
email clears its `EmailVerifiedAt` timestamp.

## Forgot-password and Super Admin approval

The login page's **Forgot Password?** flow sends a six-digit OTP to the email
address of an active, verified account. `POST /api/password-resets/start`
returns the same response whether or not an eligible account exists; the OTP
is stored as a hash, expires after 5 minutes, and allows at most 5 attempts.
New code requests are limited to one every 2 minutes per email address; the
server enforces the cooldown and the screen shows the remaining time.
`POST /api/password-resets/verify` creates a pending reset request after a
valid OTP and notifies active Super Admins in-app and by email. Both public
endpoints have per-IP rate limits.

Super Admins can review pending requests under **Password Resets** and choose
**Generate & send**. The API emails a generated temporary password, stores
only its hash, and requires the user to set a new password at their next sign
in. Temporary passwords expire after 30 minutes; expired credentials cannot
sign in or change the password. Email delivery uses the connected system
Google account, so connect Google from **Departments → Settings** before
issuing reset passwords.

Apply the pending password-reset migrations, including
`PasswordResetWorkflow` and `AllowPasswordResetNotificationType`, before
using password resets:

```powershell
dotnet run --project .\cems-api -- database-update
```

For safety, that migration expires any temporary-password accounts that
existed before the expiry timestamp was introduced. Their administrators must
issue new temporary passwords; regular user passwords are unaffected.

## Maintenance reports on the calendar

`POST /api/maintenance` saves each report with its UTC `submittedAt` timestamp
and initial `requestStatus` of `Unassigned`. `GET /api/maintenance` includes
the report's linked schedule fields when one exists. Results are scoped to the
caller's department; Super Admins can see all departments.

The shared Admin and Super Admin calendar displays a report marker on its
submission date. An Administrator can create an Inspection or Repair schedule
from that marker. The appointment is stored in `EquipmentSchedule` and linked
to the report through `maintenanceRequestId`; the report marker remains on the
calendar, and the linked appointment appears on its scheduled date. Use
`POST /api/equipmentschedule` to create the linked appointment, then
`PUT /api/equipmentschedule/{id}` to reschedule or edit its notes. The new
`EquipmentReportScheduleLink` migration must be applied before using this flow:

```powershell
dotnet run --project .\cems-api -- database-update
dotnet run --project .\cems-api
```

## Authorization and endpoints

1. Sign in to CEMS as a Super Admin, open **Departments → Settings**, then use
   **Connect Google** in the Google integration section. This calls
   `GET /api/google/authorization-url` with the signed-in Super Admin token.
2. Approve access in the Google sign-in window. Google returns to
   `GOOGLE_REDIRECT_URI`; the callback validates and consumes a protected,
   one-time, ten-minute OAuth state before exchanging the code.
3. Use `GET /api/google/status` to confirm the connection.
4. Send email with `POST /api/notifications/email`.
5. Create, fetch, patch, or delete events under `/api/scheduler/events`.
   Create requests can set `checkConflicts` to reject overlapping events.
6. `POST /api/scheduler/events/with-notification` creates the event first and
   then sends its email. If Gmail fails after the event was created, the API
   returns a Problem Details response containing the created event ID; retry
   the email separately rather than creating a duplicate event.

See [cems-api.http](./cems-api.http) for example requests.
