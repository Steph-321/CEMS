# Google Gmail and Calendar integration

The API uses a single system Google account for outbound email and event
management. The OAuth callback is `/signin-google`; only a Super Admin can
start authorization, while event and email operations require a CEMS
Administrator or Super Admin JWT.

## Configuration

For local development, store the OAuth client credentials with .NET User
Secrets; the API project is configured to load them in Development. Never put
OAuth secrets, access tokens, or refresh tokens in source control:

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
the Google account that will authorize CEMS as a test user. An API key is not
a substitute for this OAuth client.

Set the client ID and secret locally without committing them:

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

## Administrator and Technician email verification

Creating an Administrator or Technician starts a pending registration and sends
a six-digit OTP through the connected CEMS Gmail account. The user row is
created only after the OTP is verified. Apply migrations with the command above
before enabling this flow, and complete Google OAuth authorization as a Super
Admin so Gmail sending is available.

OTP challenges are stored in `PendingUserRegistration`; the temporary password
is BCrypt-hashed and the OTP is protected with ASP.NET Core Data Protection.
Challenges expire after 5 minutes, allow 5 incorrect attempts, enforce a
60-second resend cooldown, and allow at most 5 OTP sends during the 30-minute
registration lifetime. API rate limits also apply per client IP. A successful
verification removes the pending row and saves the user, activity record, and
email-verified timestamp in one database transaction. Cancelling removes the
pending row; abandoned rows are cleaned up when a new registration is started.

Keep the Data Protection key ring persistent and private. If its keys are lost
or rotated before a challenge is completed, the pending registration must be
cancelled and started again. Email changes made later clear the account's
`EmailVerifiedAt` timestamp.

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
