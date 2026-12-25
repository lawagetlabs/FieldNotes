# FIELDNOTES Vercel + free managed data pilot

## Short ordered runbook

1. Create accounts, in order: **GitHub → Neon → Upstash → Supabase → Brevo → Google Cloud → Vercel**. Do not add a payment card. If a provider requires one for your account/region, stop: this exact no-card topology is unavailable to that account.
2. Copy only the required values from each dashboard: GitHub repository; Neon pooled and direct PostgreSQL URLs; Upstash TLS Redis URL; Supabase S3 endpoint, region, bucket and S3 key pair; Brevo SMTP values; Google OAuth client ID/secret; Vercel production URLs.
3. Put API secrets and database/service URLs in the Vercel **API project** environment; put Next.js public/site/API-origin variables in the **web project** environment. Put the worker's `REDIS_URL` and heartbeat interval in the root local `.env`. Never paste secrets into chat.
4. From your machine, configure the Neon URLs in `.env`, then run `npm ci`, `npm run db:generate`, and `npm run db:migrate`. No seed script exists.
5. Add Supabase S3 credentials to local `.env`; build the API and run the real storage smoke test. Complete the Neon scratch-branch backup/restore drill.
6. Import the repository into **two Vercel projects**: API root `apps/api` and web root `apps/web`. The API project exposes Express routes as Vercel Functions; the web rewrite proxies `/api/*` to the API project. For this pilot, the production URLs are `https://fieldnotes-llf15mfge-fieldgate.vercel.app` (web) and `https://fieldnotes-mu6tk563g-fieldgate.vercel.app` (API).
7. Start the worker on your machine: `docker compose -f docker-compose.worker.yml up --build -d`. It uses Upstash, not a local Redis/Postgres container. It stops when your machine or Docker stops.
8. Run the checks below: production web/API URLs and health, OAuth, API upload/download limits, worker heartbeat, offline queue/drain, and job retry inspection.

## Selected topology and account setup

Use two Vercel projects to keep the Next.js build and Express functions independent:

- **API project:** GitHub repository root directory `apps/api`; configure the production API build command from `apps/api/vercel.json`. Enable access to repository files outside the project root if Vercel offers that monorepo option. Production URL: `https://fieldnotes-mu6tk563g-fieldgate.vercel.app`.
- **Web project:** same GitHub repository, root directory `apps/web`, Next.js framework preset. `apps/web/vercel.json` proxies `/api/*` to `https://fieldnotes-mu6tk563g-fieldgate.vercel.app/api/*`. Production URL: `https://fieldnotes-llf15mfge-fieldgate.vercel.app`.

The browser uses `NEXT_PUBLIC_API_URL=/api/v1`. The rewrite makes API requests and Google callbacks same-origin with the web project, so the existing secure, HTTP-only session cookie works without third-party-cookie settings. The API's `WEB_ORIGIN` must be the exact production web origin. The Google redirect URI is the existing API route proxied through that origin:

```text
https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/auth/google/callback
```

This app's callback is **not** `/auth/google/callback` without `/api/v1`. Add the exact URI to the Google OAuth client's authorized redirect URIs. Add the web origin as an authorized JavaScript origin. While the Google consent screen is in testing mode, add the account used for the round-trip test as a test user.

Set these five URL variables in **Production on both Vercel projects**. The API URL has the `/api/v1` prefix exactly once; do not add trailing slashes:

```text
APP_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app
WEB_ORIGIN=https://fieldnotes-llf15mfge-fieldgate.vercel.app
NEXT_PUBLIC_API_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1
FIELDNOTES_API_INTERNAL_URL=https://fieldnotes-mu6tk563g-fieldgate.vercel.app/api/v1
GOOGLE_REDIRECT_URI=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/auth/google/callback
```

Google Cloud Console values:

```text
Authorized JavaScript origin:
https://fieldnotes-llf15mfge-fieldgate.vercel.app

Authorized redirect URI:
https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/auth/google/callback
```

Redeploy **both** projects after changing these settings. `NEXT_PUBLIC_API_URL` is embedded at Next.js build time, so changing it only at runtime does not update the web bundle.

### What to copy from each provider

| Account | Dashboard path | Copy / configure |
| --- | --- | --- |
| GitHub | Repository settings | Repository URL; give Vercel access to this repository. Keep the repository private if desired. |
| Neon | Console → project → **Connect** | Copy the **pooled** connection string for runtime `DATABASE_URL` and the **direct** connection string for `MIGRATION_DATABASE_URL`. Keep `sslmode=require`; use the pooled `-pooler` hostname only for runtime. |
| Upstash | Console → Redis database → **Connect** | Copy the `rediss://` TLS URL for `REDIS_URL`. Keep the URL's password private. |
| Supabase | Dashboard → project → **Storage** → create bucket | Create a private bucket named `fieldnotes`. Under Storage S3 settings/credentials, create an S3 access key and secret. Copy the project S3 endpoint and region. |
| Brevo | SMTP & API → SMTP | Verify a sender identity/domain; copy SMTP host, port, login, SMTP key, and sender address. These are used for verification and password-reset email. |
| Google Cloud | APIs & Services → Credentials | Create a Web OAuth client; copy the client ID and secret. Add the Vercel web origin and exact callback above. |
| Vercel | New Project → Import Git Repository | Create both projects, confirm root directories and production branch, and copy each project's production URL. Do not enable paid options or add a card. |

Supabase S3 settings for this adapter:

```text
S3_ENDPOINT=https://<project-ref>.supabase.co/storage/v1/s3
S3_REGION=<region shown by Supabase S3 settings, commonly us-east-1>
S3_BUCKET=fieldnotes
S3_ACCESS_KEY=<Supabase S3 access key>
S3_SECRET_KEY=<Supabase S3 secret>
S3_FORCE_PATH_STYLE=true
```

The adapter sends SigV4 requests through AWS SDK v3 and uses path-style addressing when configured. The real smoke test in this runbook is required; the local mock test is not proof that Supabase accepts these credentials/settings.

## Environment variables: Vercel vs local machine

Set Vercel variables under the correct project and **Production** environment. Do not copy private values into the web project's `NEXT_PUBLIC_*` variables.

### Vercel API project (`apps/api`)

Set these in Vercel → API project → Settings → Environment Variables:

```text
NODE_ENV=production
APP_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app
WEB_ORIGIN=https://fieldnotes-llf15mfge-fieldgate.vercel.app
NEXT_PUBLIC_API_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1
FIELDNOTES_API_INTERNAL_URL=https://fieldnotes-mu6tk563g-fieldgate.vercel.app/api/v1
DATABASE_URL=<Neon pooled connection string>
MIGRATION_DATABASE_URL=<Neon direct connection string>
DATABASE_POOL_MAX=1
REDIS_URL=<Upstash rediss:// URL>
SESSION_SECRET=<random secret, at least 32 characters>
JWT_SECRET=<optional legacy fallback; SESSION_SECRET takes precedence>
ENCRYPTION_KEY=<base64 encoding of exactly 32 random bytes>
ALLOW_PUBLIC_SIGNUP=true
ALLOW_PASSWORD_SIGNUP=false
GOOGLE_CLIENT_ID=<Google client ID>
GOOGLE_CLIENT_SECRET=<Google client secret>
GOOGLE_REDIRECT_URI=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/auth/google/callback
S3_ENDPOINT=<Supabase S3 endpoint>
S3_REGION=<Supabase S3 region>
S3_BUCKET=fieldnotes
S3_ACCESS_KEY=<Supabase S3 access key>
S3_SECRET_KEY=<Supabase S3 secret>
S3_FORCE_PATH_STYLE=true
UPLOAD_MAX_BYTES=4000000
SMTP_HOST=<Brevo SMTP host>
SMTP_PORT=587
SMTP_USER=<Brevo SMTP login>
SMTP_PASSWORD=<Brevo SMTP key>
SMTP_FROM=<verified sender>
```

Password signup is disabled unless both `ALLOW_PUBLIC_SIGNUP=true` and `ALLOW_PASSWORD_SIGNUP=true`. Password registration sends a verification email and does not create a session until the email is verified. Do not set `ALLOW_PASSWORD_SIGNUP=true` until the disposable-database auth integration test passes and the SMTP smoke email is received at the verified sender address. To block all new accounts, set `ALLOW_PUBLIC_SIGNUP=false`.

`DATABASE_POOL_MAX=1` limits per-function PostgreSQL connections; Vercel can scale multiple function instances, so Neon pooled mode is still required. `MIGRATION_DATABASE_URL` is for local/one-shot Prisma migration commands; the runtime API uses only `DATABASE_URL`.

Verification and password-reset tokens are SHA-256 hashed in PostgreSQL, expire after 30 minutes, and can be consumed once. Resetting a password increments the account's session version, invalidating existing session cookies. Auth request limits use Redis fixed windows keyed by IP and (where applicable) a hashed email; they use the configured Redis TCP/TLS URL and fail closed if Redis is unavailable. Do not use an in-memory limiter or a REST-only Redis endpoint.

### Vercel web project (`apps/web`)

Set:

```text
NODE_ENV=production
SITE_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app
NEXT_PUBLIC_SITE_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app
APP_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app
WEB_ORIGIN=https://fieldnotes-llf15mfge-fieldgate.vercel.app
NEXT_PUBLIC_API_URL=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1
FIELDNOTES_API_INTERNAL_URL=https://fieldnotes-mu6tk563g-fieldgate.vercel.app/api/v1
GOOGLE_REDIRECT_URI=https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/auth/google/callback
```

Optional social URLs can be added as `NEXT_PUBLIC_SOCIAL_*_URL`. They are public values, not secrets. `FIELDNOTES_API_INTERNAL_URL` is for server-rendered Next.js requests; the browser uses the same-origin rewrite.

### Local root `.env`

Start with `cp .env.example .env` (or `npm run setup` to generate local signing/encryption secrets), then set:

```text
DATABASE_URL=<Neon pooled URL>
MIGRATION_DATABASE_URL=<Neon direct URL>
DATABASE_POOL_MAX=1
REDIS_URL=<Upstash rediss:// URL>
SESSION_SECRET=<local secret; do not reuse a production key>
JWT_SECRET=<optional legacy fallback>
ENCRYPTION_KEY=<local base64 32-byte key>
APP_URL=<local web origin>
WEB_ORIGIN=<local web origin>
GOOGLE_CLIENT_ID=<only if testing local OAuth>
GOOGLE_CLIENT_SECRET=<only if testing local OAuth>
GOOGLE_REDIRECT_URI=<Google-authorized local callback>
S3_ENDPOINT=<Supabase S3 endpoint>
S3_REGION=<Supabase S3 region>
S3_BUCKET=fieldnotes
S3_ACCESS_KEY=<Supabase S3 access key>
S3_SECRET_KEY=<Supabase S3 secret>
S3_FORCE_PATH_STYLE=true
SMTP_HOST=<Brevo SMTP host>
SMTP_PORT=587
SMTP_USER=<Brevo SMTP login>
SMTP_PASSWORD=<Brevo SMTP key>
SMTP_FROM=<verified sender>
WORKER_HEARTBEAT_INTERVAL_MS=30000
```

The example's localhost database/Redis values are only for the repository's local-development Compose stack. For this pilot, use the remote Neon/Upstash values. Keep `.env` untracked and mode `600`. Generate independent Vercel/local `SESSION_SECRET` and `ENCRYPTION_KEY` values; preserve the encryption key securely or encrypted application content cannot be recovered. The worker container receives only `REDIS_URL` and its heartbeat interval, not the other `.env` secrets. Set `ALLOW_PASSWORD_SIGNUP=false` until the auth and live SMTP checks below pass; the sample `.env.example` keeps it disabled.

## Migrations, backups, and restore

From the repository root, set `DATABASE_URL` to the Neon pooled URL and `MIGRATION_DATABASE_URL` to the direct URL in `.env`, then run:

```sh
npm ci
npm run db:generate
npm run db:migrate
```

Prisma config prefers `MIGRATION_DATABASE_URL`, then the legacy `DATABASE_DIRECT_URL`, then `DATABASE_URL`. `migrate deploy` applies checked-in migrations. There is no seed script. Run migrations once from your machine or a one-off job; do not run them concurrently from API function instances.

### Neon backup and scratch-branch restore drill

Install PostgreSQL client tools and GPG locally. In the Neon Console, open the project **Branches** page, create a short-lived scratch branch from the database, and copy that branch's direct connection string. The scratch URL is destructive restore target data; never point it at production.

Load the private root environment without shell tracing, set `SCRATCH_DATABASE_URL` to the scratch branch's direct URL, and create an encrypted custom-format dump:

```sh
set -a
. ./.env
set +a
export SCRATCH_DATABASE_URL='<scratch branch direct URL>'
umask 077
pg_dump --format=custom --no-owner --no-acl "$MIGRATION_DATABASE_URL" \
  | gpg --symmetric --cipher-algo AES256 --output fieldnotes-neon.dump.gpg
```

GPG prompts for a passphrase; keep it separate from the dump. Restore only to the scratch branch, replacing its cloned tables:

```sh
gpg --decrypt fieldnotes-neon.dump.gpg \
  | pg_restore --clean --if-exists --no-owner --no-acl --dbname="$SCRATCH_DATABASE_URL"
```

Compare schema and row counts for every public table:

```sh
table_counts() {
  psql "$1" -XAtc "SELECT format('SELECT %L, count(*) FROM %I.%I;', schemaname || '.' || tablename, schemaname, tablename) FROM pg_tables WHERE schemaname = 'public' ORDER BY 1" \
    | psql "$1" -XAt
}
table_counts "$MIGRATION_DATABASE_URL" | sort > fieldnotes-source-counts.txt
table_counts "$SCRATCH_DATABASE_URL" | sort > fieldnotes-restored-counts.txt
diff -u fieldnotes-source-counts.txt fieldnotes-restored-counts.txt
```

Require an empty `diff` and inspect the schema/tables in Neon before deleting the scratch branch in the Console. Remove local dump/count files securely after the drill, and retain any needed encrypted backup in a separate protected location. This is a manual restore test, not automated PITR or an off-site backup service.

## Supabase Storage live smoke test

The script uses the application's configured S3 adapter, not its unit-test mock. It writes a random encrypted test object, reads it back, compares bytes, and deletes it. Run on your machine after configuring Supabase's endpoint/region/bucket/access key/secret in root `.env`:

```sh
npm ci
npm run setup
# Edit .env with the Supabase S3 settings and a valid local ENCRYPTION_KEY.
npm run build -w @fieldnotes/api
npm run storage:smoke -w @fieldnotes/api
```

The command fails if `S3_ENDPOINT` is missing or any storage operation fails. Confirm the random object is absent from the private `fieldnotes` bucket after success. A live attempt from the configured local environment returned HTTP 403 `SignatureDoesNotMatch`; **the put/read/delete round trip has not passed**. The configured `S3_SECRET_KEY` is still a placeholder. Create or rotate the S3 credential pair in Supabase Storage → S3 settings and enter both values directly in local `.env`; do not send them in chat. The local `ENCRYPTION_KEY` also needs to be a valid base64-encoded 32-byte key. Generate one locally with `openssl rand -base64 32`, store it securely, then rerun the smoke command. Do not reuse the temporary smoke-only key used during diagnosis for application data.

Vercel Functions impose a request/response body limit around 4.5 MB. The existing upload route previously accepted 20 MB, so the API now reads `UPLOAD_MAX_BYTES`; set it to `4000000` for Vercel. This keeps single uploads/downloads under the function payload limit but is a deliberate pilot cap. Do not increase it on Vercel. Larger files need a separately designed direct-to-storage encrypted upload flow.

## Local worker: Upstash queue, heartbeat, retries

`docker-compose.worker.yml` defines **only** the `worker` service, publishes no ports, and reads the shared root `.env` through Compose interpolation. Start and inspect it from your machine:

```sh
docker compose -f docker-compose.worker.yml config --quiet
docker compose -f docker-compose.worker.yml up --build -d
docker compose -f docker-compose.worker.yml logs -f worker
```

The worker opens an outbound TLS `rediss://` connection to Upstash. It does not run PostgreSQL/Redis locally, expose a port, or need a tunnel. It writes `fieldnotes:worker:last-seen` to Upstash every 30 seconds by default:

```sh
npm run build -w @fieldnotes/worker
npm run status -w @fieldnotes/worker
```

`status` prints `Worker last seen X ago` and labels a heartbeat older than three intervals as stale. It keeps only a timestamp in Redis; no job payload is stored in the heartbeat.

BullMQ jobs live in Upstash Redis independently of the worker. The API uses five attempts with exponential backoff starting at 5 seconds. Completed jobs are retained for at most 24 hours/1,000 jobs; failed jobs for at most 7 days/500 jobs. Inspect waiting and failed jobs, or retry a failed job:

```sh
npm run queue:waiting -w @fieldnotes/worker
npm run queue:failed -w @fieldnotes/worker
npm run queue:retry -w @fieldnotes/worker -- <jobId>
```

To verify offline persistence against your real Upstash database, stop the worker, enqueue a harmless test job, verify it remains waiting, then restart the worker and confirm it drains:

```sh
docker compose -f docker-compose.worker.yml stop worker
npm run queue:test -w @fieldnotes/worker
npm run queue:waiting -w @fieldnotes/worker
docker compose -f docker-compose.worker.yml start worker
```

The worker's current processor only logs queued editorial events. Verification and password-reset mail is sent synchronously by the API and is not a worker job. BullMQ keeps waiting jobs in Redis while the worker is off and drains them after reconnect **as long as Upstash retains the Redis data and the account remains within quota**. This is not a promise against provider outage, account deletion, quota exhaustion, or Redis data loss. The local worker is not 24/7 and stops when the computer, Docker, network, or process is down.

## Verification checklist

Run the flow tests only against an empty disposable local/test PostgreSQL database with this migration applied. Create `fieldnotes_auth_test` once using your local PostgreSQL admin role. The integration test uses a fake mail sender, creates a unique account, and removes it afterward; it does not send real email. Configure the variables below in your shell (the session/encryption values are test-only), then run:

```sh
export AUTH_TEST_DATABASE_URL='postgresql://fieldnotes:fieldnotes_local@localhost:5432/fieldnotes_auth_test'
export DATABASE_URL="$AUTH_TEST_DATABASE_URL"
export MIGRATION_DATABASE_URL="$AUTH_TEST_DATABASE_URL"
export APP_URL=http://localhost:3000
export WEB_ORIGIN=http://localhost:3000
export GOOGLE_REDIRECT_URI=http://localhost:4000/api/v1/auth/google/callback
export SESSION_SECRET=test-only-session-secret-at-least-32-characters
export ENCRYPTION_KEY=test-only-key
export NODE_ENV=test
export ALLOW_PUBLIC_SIGNUP=true
export ALLOW_PASSWORD_SIGNUP=true
npm run db:generate -w @fieldnotes/api
npm run db:migrate -w @fieldnotes/api
npm test -w @fieldnotes/api
```

Expected API test summary: 12 tests, 12 pass, 0 fail, 0 skipped. The opt-in integration flow test is skipped if `AUTH_TEST_DATABASE_URL` is unset. Never point it at production or a database with user data.

Then run the live Brevo smoke test separately:

```sh
npm run test:smtp -w @fieldnotes/api
```

Expected output is `SMTP delivery test accepted. Check the verified sender inbox.` and the test message must arrive. The command sends one plain test message to `SMTP_FROM`; it does not reveal credentials. A provider acceptance response alone does not confirm inbox delivery.

**Reported local result:** the SMTP smoke test was accepted and the test email was received. This verifies one test delivery only; it does not replace an end-to-end verification/reset flow test against a disposable database.

Run the rest of the local checks before connecting Vercel:

```sh
npm run typecheck
npm run build
docker build -f apps/api/Dockerfile --target runtime -t fieldnotes-api:local .
docker build -f apps/web/Dockerfile -t fieldnotes-web:local .
docker build -f apps/worker/Dockerfile --target runtime -t fieldnotes-worker:local .
docker compose -f docker-compose.worker.yml config --quiet
```

Then record each remote check separately:

1. `GET https://fieldnotes-mu6tk563g-fieldgate.vercel.app/api/health` returns healthy database and Redis checks. The Vercel function is routed under `/api/*`; local Docker continues to use `/health`.
2. `GET https://fieldnotes-llf15mfge-fieldgate.vercel.app/api/v1/public/sections` passes through the Vercel rewrite.
3. Complete Google OAuth from the production web URL; verify callback, HTTP-only session cookie, `/studio` redirect, and authenticated `/auth/me`.
4. With password signup still disabled, verify/reset a test account in a safe environment and confirm the new password signs in while its prior session is rejected.
5. Run the local Supabase storage smoke test and confirm put/get/delete succeeded.
6. Complete the Neon encrypted dump → scratch-branch restore → table/row-count comparison.
7. Stop worker, enqueue test, observe waiting job, restart worker, and verify it drains; check `npm run status -w @fieldnotes/worker`.
8. Create a test failed job only in a safe test environment; inspect it with `queue:failed` and exercise `queue:retry`.
9. Verify a file above 4,000,000 bytes is rejected on Vercel and a smaller supported file uploads/downloads successfully.

Local tests/builds do not prove a remote service. OAuth, Vercel function routing, Supabase S3, Neon restore, and Upstash offline persistence cannot be live-verified until you create accounts and configure your own credentials.

## Availability and pause behavior

| Component | Available when your computer is off? | Important qualification |
| --- | --- | --- |
| Vercel web (Next.js) | Yes | Hobby quotas/terms apply; static pages and server rendering depend on Vercel availability. |
| Vercel API Functions | Yes, invoked on requests | Serverless cold starts; **60-second max duration** configured; not a continuously running API process. |
| Neon PostgreSQL | Yes, provider-managed | Free database storage cap is **0.5 GB**; compute can scale to zero/sleep and cold-start. Not an SLA. |
| Upstash Redis | Yes, provider-managed | Free capacity is **250 MB** as specified for this plan; usage/quota and provider availability apply. |
| Supabase Storage | Yes, provider-managed | Free storage cap is **1 GB**; request/egress/provider limits apply. |
| Brevo SMTP | Yes, provider-managed | Transactional verification/reset emails are sent by the API; sender verification, credentials, limits, and delivery still require a live test. |
| Google OAuth | Yes, provider-managed | OAuth consent/test-user and verification rules apply. |
| Local BullMQ worker | **No** | When your computer is off, no jobs are processed. Waiting jobs remain in Upstash Redis within its limits and are drained on reconnect. |

## Blockers and limits (plainly stated)

- **No real account integrations have been performed.** There is no live Vercel, Neon, Upstash, Supabase, Brevo, or Google deployment here. This plan cannot be called deployed until your own dashboards and credentials are configured.
- **Hobby/free eligibility is not guaranteed.** Provider terms, card requirements, quotas, pausing, and free-plan features vary and change. Vercel Hobby is intended for personal/non-commercial use; confirm its current terms fit your use. Do not enter a card under this no-card constraint.
- **API constraints:** Vercel Functions have cold starts, a configured 60-second maximum, and about a 4.5 MB request/response payload ceiling. Uploads are capped at 4,000,000 bytes for this deployment. Larger encrypted files require a separate direct-storage design.
- **Data caps:** Neon 0.5 GB, Supabase Storage 1 GB, Upstash Redis 250 MB; watch usage and export/backup before limits are reached.
- **Worker availability:** jobs pause while your computer is off. Redis stores waiting jobs, with retries/backoff and retained failures, but a local worker is not a 24/7 mail-delivery system.
- **Email/authentication:** keep `ALLOW_PASSWORD_SIGNUP=false` until the disposable-database flow tests pass and the real SMTP smoke message is received. Password signup also requires `ALLOW_PUBLIC_SIGNUP=true`. The API sends verification/reset emails synchronously; email invitations and editorial notification delivery are not implemented.
- **Queue handler:** current notification worker logs job name/ID and does not send mail or update business records. Retry policy is configured, but useful notification behavior still needs implementation.
- **Sensitive files:** do not accept sensitive investigative documents until the real Supabase storage smoke test and Neon restore drill pass. Even after those, this free-tier pilot has no SLA, tested automated off-site backups, malware scanning, per-user storage quota, or high-assurance security review.
- **Domain/Cloudflare:** the free `*.vercel.app` URL requires no custom domain and Cloudflare is not in the critical path. Cloudflare DNS/proxy is optional only if you later own a domain.

## Credential handling order

Send **no secrets in chat**. First reply only with non-secret readiness: “proceed,” the GitHub repository/branch, and whether you have created the provider accounts. Enter keys directly into Vercel's Environment Variables page and your local mode-600 `.env`.

1. **GitHub:** repository URL and production branch; never send a personal access token.
2. **Neon:** pooled and direct URLs go in Vercel API variables and local `.env`; both URLs contain credentials, so keep them private.
3. **Upstash:** `rediss://` URL goes to Vercel API and local `.env`; secret.
4. **Supabase:** endpoint, region, and bucket name are non-secret; S3 access key/secret are secrets for Vercel API and local smoke-test `.env`.
5. **Brevo:** SMTP host/port/from are identifiers; login and SMTP key are secret and used server-side for verification/reset messages.
6. **Google:** client ID is an identifier; client secret is secret. The redirect URI is public configuration and must match exactly.
7. **Vercel:** project URLs and settings are not secrets; put API/web environment variables into their respective dashboards. No Cloudflare token or domain is needed.
