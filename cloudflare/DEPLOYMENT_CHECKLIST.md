# LOYAR Cloudflare deployment checklist

**Do not deploy until every gate below is complete.** The Worker now refuses to issue login tokens unless the required secrets exist.

## 1. Create the D1 database
From the repository root, after installing dependencies and authenticating Wrangler to the correct Cloudflare account:

```bash
npm install
npx wrangler login
npx wrangler d1 create loyar-db
```

Copy the returned database UUID into `wrangler.toml`, replacing `REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID`. Keep the database name as `loyar-db` and binding as `DB`.

## 2. Apply the schema
Only after the real D1 database ID is configured:

```bash
npx wrangler d1 migrations apply loyar-db --remote
```

The schema is also executed against an in-memory SQLite database in CI. Remote migration is still an account-level step and has not been run from this repository connection.

## 3. Configure secrets
Set strong, unique values. Do not commit them to Git:

```bash
npx wrangler secret put ADMIN_USER
npx wrangler secret put ADMIN_PASS
npx wrangler secret put TOKEN_SECRET
```

Use a long random token secret (at least 32 random bytes). The Worker deliberately returns HTTP 503 for login if these required secrets are missing.

## 4. Deploy only after reviewing
```bash
npx wrangler deploy
```

Then verify:
- `GET /health` reports `ok: true` and `database: true`.
- `GET /` loads the Admin Web.
- `GET /staff.html` loads the Staff Portal.
- Admin and staff login work with newly configured credentials.
- Create a test township, rate, pickup, delivery, and deposit; verify tracking and ledger values.

## 5. Android Staff APK
The Android app currently wraps the Staff Portal in a WebView. On first launch, enter the deployed Worker HTTPS origin (for example, your actual `workers.dev` URL); the app opens `/staff.html`. The APK is built by the `LOYAR Staff Android APK` GitHub Actions workflow and is downloadable from its successful run's Artifacts section.

## Current blockers
- The actual Cloudflare D1 database has not been created from this GitHub connection.
- The D1 UUID has not been inserted into `wrangler.toml`.
- Cloudflare secrets have not been configured.
- No Worker has been deployed or smoke-tested against a real D1 instance.
- The Android APK build is successful, but it cannot connect until a real Worker URL is deployed.
