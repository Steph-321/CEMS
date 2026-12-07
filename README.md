# CEMS

## Run locally

Install the prerequisites: the .NET SDK required by `cems-api` and Node.js/npm.
Start SQL Server Express and make sure the `cedbms` database is available. From
the repository root, run:

```powershell
npm install
npm run dev
```

`npm run dev` starts the ASP.NET API on `http://localhost:5000` and the Vite
frontend. Open the frontend URL printed by Vite (normally
`http://localhost:5173`). Keep this terminal open while using the app; stopping
it stops both services. The frontend proxies `/api` requests to the API.

To run either service separately, use two terminals:

```powershell
dotnet run --project cems-api
npm run dev:web
```

If sign-in reports that the API is unavailable, check the `npm run dev`
terminal for an API startup or SQL Server connection error. Invalid credentials
are reported separately; they do not indicate that the API is offline.

See [cems-api/README.md](./cems-api/README.md) for database migrations,
Google OAuth email/calendar setup, and Data Protection configuration.
