# Google Gmail and Calendar integration

The API uses a single system Google account for outbound email and event
management. The OAuth callback is `/signin-google`; only a Super Admin can
start authorization, while event and email operations require a CEMS
Administrator or Super Admin JWT.

## Configuration

Set these values in the API process environment (or a development-only secret
store). Never add OAuth secrets, access tokens, or refresh tokens to source
control:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 web client secret |
| `GOOGLE_REDIRECT_URI` | Must exactly match a registered redirect URI; local default is `http://localhost:5000/signin-google` |
| `CEMS_DATA_PROTECTION_KEYS_PATH` | Optional persistent, private directory for ASP.NET Core Data Protection keys |

For local PowerShell development, set the values in the same shell before
starting the API:

```powershell
$env:GOOGLE_CLIENT_ID = "<OAuth client ID>"
$env:GOOGLE_CLIENT_SECRET = "<rotated OAuth client secret>"
$env:GOOGLE_REDIRECT_URI = "http://localhost:5000/signin-google"
$env:CEMS_DATA_PROTECTION_KEYS_PATH = "$env:LOCALAPPDATA\CEMS\DataProtection-Keys"
dotnet run --project cems-api\cems-api.csproj
```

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
dotnet ef database update --project cems-api\cems-api.csproj
```

## Authorization and endpoints

1. Sign in to CEMS as a Super Admin and use the resulting JWT to call
   `GET /api/google/authorization-url`.
2. Open the returned `authorizationUrl` in a browser and approve access. Google
   returns to `GOOGLE_REDIRECT_URI`; the callback validates and consumes a
   protected, one-time, ten-minute OAuth state before exchanging the code.
3. Use `GET /api/google/status` to confirm the connection.
4. Send email with `POST /api/notifications/email`.
5. Create, fetch, patch, or delete events under `/api/scheduler/events`.
   Create requests can set `checkConflicts` to reject overlapping events.
6. `POST /api/scheduler/events/with-notification` creates the event first and
   then sends its email. If Gmail fails after the event was created, the API
   returns a Problem Details response containing the created event ID; retry
   the email separately rather than creating a duplicate event.

See [cems-api.http](./cems-api.http) for example requests.
