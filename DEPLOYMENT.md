# Deploying CEMS (free tier)

- **Frontend:** React app on **Vercel**.
- **API:** ASP.NET Core on **Azure App Service, Free (F1)**.
- **Database:** **Azure SQL Database, free offer**.
- **Account:** **Azure for Students** (needs a university email; no credit card).

Do the steps in this order. Values in `<angle brackets>` are yours to fill in.

## 1. Database: Azure SQL (free offer)

1. In the Azure Portal, create an **Azure SQL Database** and choose **Apply free offer**.
2. For authentication, pick **SQL authentication** and set an admin login and password. The hosted server cannot use your Windows login.
3. Under **Networking**, turn on **Allow Azure services and resources to access this server**.
4. Copy the **ADO.NET** connection string from **Connection strings** and put your password in it. It looks like:

   ```
   Server=tcp:<server>.database.windows.net,1433;Initial Catalog=<db>;User ID=<login>;Password=<password>;Encrypt=True;TrustServerCertificate=False;MultipleActiveResultSets=True;
   ```

> Do **not** point `dotnet ef` commands on your laptop at this database. Step 3 makes the API create the tables itself. Never run `dotnet ef database drop` (on this project it once ignored `--connection` and deleted the local database).

## 2. API: Azure App Service (Free F1)

1. Create a **Web App** with publish **Code**, runtime stack **.NET 10** (check it is offered), OS **Linux**, plan **Free F1**.
2. Under **Settings → Environment variables**, add these. They are hosting settings, never committed to git.

   | Name | Value |
   |---|---|
   | `ConnectionStrings__DefaultConnection` | the connection string from step 1 |
   | `Jwt__SecretKey` | a new random key (see below), used only on this server |
   | `Cors__AllowedOrigins__0` | your Vercel address, e.g. `https://cems.vercel.app` (no trailing slash) |
   | `Database__MigrateOnStartup` | `true` |
   | `Uploads__Path` | `/home/data/uploads` |
   | `CEMS_DATA_PROTECTION_KEYS_PATH` | `/home/data/keys` |

   Generate the JWT key in PowerShell:

   ```powershell
   $b = New-Object byte[] 64; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```

   Keep the same key across redeploys; changing it signs everyone out.

   Why `/home/data`: files under `/home` survive restarts and redeploys. The app's own folder is replaced on every deploy, so photos stored there would be lost.
3. Publish the API. In Visual Studio, use **Publish → Azure**. From a terminal:

   ```
   dotnet publish cems-api -c Release -o publish
   ```

   Then zip the `publish` folder and upload it with **Deployment Center**, or use the Azure CLI `az webapp deploy`.
4. Open `https://<app>.azurewebsites.net/api/settings`. A **401** means the API is running and the tables were created; that endpoint needs sign-in.

## 3. First SuperAdmin

`init-admin` runs on your laptop but writes to the hosted database. Point it there only for this one command, in a PowerShell window:

```powershell
$env:ConnectionStrings__DefaultConnection = "<the Azure connection string>"
dotnet run --project cems-api -- init-admin
Remove-Item Env:ConnectionStrings__DefaultConnection   # back to your local database
```

You may first need to add your own IP address under the SQL server's **Networking → Firewall rules**.

## 4. Frontend: Vercel

1. Import the GitHub repository in Vercel. Framework preset **Vite**; build command `npm run build`; output folder `dist`.
2. **Do not set `VITE_API_URL`.** The sign-in cookie is `SameSite=Strict`, so the browser only sends it when the API is on the
   same site as the page. Instead, let Vercel pass `/api/...` through to Azure. Make `vercel.json` read (put your real API address in):
   ```json
   {
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://<app>.azurewebsites.net/api/:path*" },
       { "source": "/(.*)", "destination": "/index.html" }
     ]
   }
   ```
   The `/api` line must come first. **Never** put secrets in `VITE_` variables: they are built into the public JavaScript.
3. Deploy. The last rewrite sends every page address to `index.html`, so refreshing `/admin/dashboard` works.
4. Set `Cors__AllowedOrigins__0` in Azure to your Vercel address anyway. It is harmless, and it is needed if you ever call the API directly.

## 5. Check

- Sign in as the SuperAdmin, change the temporary password, create a department, an Administrator and a Staff account.
- On a phone, open the Vercel address, sign in as Staff and scan a QR label. The camera works because the site uses HTTPS.

## Free-tier limits

- The API gets about **60 CPU minutes per day**. Past that it stops until 00:00 UTC (8:00 AM Philippine time). Enough for testing and the defense; the student credit can pay for the Basic tier if needed.
- The free database **pauses when idle**, so the first request after a quiet period takes a few seconds.
- The free database starts empty. Local data is not copied.
