# LOYAR Cloudflare Workers migration

## Safety
- The existing `main` branch and Node.js deployment remain unchanged.
- Cloudflare migration work is isolated on `cloudflare-worker-port`.
- Do not deploy this branch yet. The Worker port and static assets are implemented on this branch, but the real D1 database, secrets, and production smoke tests are still outstanding.

## Verified current backend
- Runtime: Node.js built-in `http` server.
- Persistence: synchronous JSON file at `data/db.json` using `fs.readFileSync` / `fs.writeFileSync`.
- Crypto: Node `crypto.scryptSync`, HMAC token signing, `randomUUID`, `randomInt`, and SHA-256.
- Admin UI: root `admin.html`; current server path lookup does not include that root file as a fallback.
- Staff UI: `staff.html` is referenced by the server but is not present in the repository.
- Environment defaults include a known admin password and placeholder token secret. These must not be used on a public deployment.

## API surface inventoried from server.js
- Public: `GET /api/public/townships`, `GET /api/public/track`.
- Authentication: `POST /api/auth/login`.
- Admin/staff shared: townships, rates, orders, order updates.
- Admin-only: customer-care and merchant payouts, staff ledger, staff management, pickup-group assignment, delivery assignment, admin status updates.
- Staff-only: staff summary, deposits, pickup assignment acceptance/confirmation, delivery assignment acceptance, delivery status updates.
- The existing business rules and Burmese status labels must be preserved during the port.

## Required port work
1. Replace the Node HTTP request/response server with a Fetch API Worker `fetch(request, env, ctx)` entry point.
2. Replace synchronous JSON-file persistence with Cloudflare D1. D1 calls are asynchronous, so every route that reads or writes data must be refactored to await repository operations. Do not use a single shared JSON blob as the production database.
3. Replace Node-only crypto/password handling with Workers Web Crypto APIs and introduce a versioned password-hash migration. Existing scrypt hashes cannot simply be assumed compatible with Web Crypto.
4. Preserve all routes, role checks, order transitions, COD calculations, payout validation, and response shapes; add automated tests before deployment.
5. Serve the Admin HTML and the new Staff Portal as static assets. A first Android WebView client and APK build workflow are now included; a richer native Android experience remains future work.
6. Set required secrets (admin password, token signing secret) through Cloudflare secrets. Remove insecure defaults from production configuration.

## Deployment gate
Do not connect or deploy this branch from the Cloudflare dashboard until the Worker entry point, D1 migrations, route parity tests, secrets, and static asset configuration are complete. The dashboard's current Deploy action would not complete this migration.


## Work completed on this branch
- Worker fetch entry point, D1 repository adapter, HMAC authentication, scrypt-compatible password verification, Admin/Staff API handlers, public tracking, and static asset serving.
- D1 schema migration for all current data collections.
- Admin HTML copied into `public/admin.html`; responsive Staff Portal added as `public/staff.html`.
- CI runs syntax checks, password-hash compatibility tests, API route checks, and executes the D1 migration against in-memory SQLite.
- Android WebView client and GitHub Actions debug APK build added.
- Staff Portal refresh logic corrected to load summary, orders, and deposits once each.
- Cloudflare login now refuses to issue tokens until `TOKEN_SECRET` is set, and refuses admin login until `ADMIN_USER` and `ADMIN_PASS` are set.

## Remaining deployment gates
- Create the real Cloudflare D1 database and copy its UUID into `wrangler.toml`.
- Apply the migration remotely and configure `ADMIN_USER`, `ADMIN_PASS`, and `TOKEN_SECRET` as Cloudflare secrets.
- Deploy and smoke-test against a real D1 database; verify all legacy business workflows and data migration.
- The current persistence adapter reloads and rewrites the full dataset on each mutation. This is acceptable only for a small initial test workload; optimize to targeted transactional D1 operations before meaningful production scale.
- The Android deliverable is currently a WebView shell around the Staff Portal, not a fully native offline-capable app. Sign a release build and test on physical Android devices before production distribution.
