# LOYAR Cloudflare Workers migration

## Safety
- The existing `main` branch and Node.js deployment remain unchanged.
- Cloudflare migration work is isolated on `cloudflare-worker-port`.
- Do not deploy this branch yet. The current backend is not Workers-compatible.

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
5. Serve the existing Admin HTML as a static asset or Pages site, and build the missing staff interface separately.
6. Set required secrets (admin password, token signing secret) through Cloudflare secrets. Remove insecure defaults from production configuration.

## Deployment gate
Do not connect or deploy this branch from the Cloudflare dashboard until the Worker entry point, D1 migrations, route parity tests, secrets, and static asset configuration are complete. The dashboard's current Deploy action would not complete this migration.
