# Production deployment topology and procedure

## Recommended topology

```text
Readers / newsroom staff
        |
        v
Cloudflare DNS (owned domain; optional proxy after host TLS is verified)
        |
        +--> www.<your-domain> --> Render web service (Next.js Node server)
        |                              |
        |                              +--> private service URL for server-rendered API reads
        |
        +--> api.<your-domain> --> Render API service (Express)
                                      |       |       |
                                      |       |       +--> private R2 bucket (S3 API; no public object URLs)
                                      |       +----------> Render Key Value (Redis/BullMQ)
                                      +------------------> Render PostgreSQL
                                                               ^
                                                               |
                                  Render worker service <--- Redis queue

Future email delivery: worker/outbox --> Resend (not integrated yet)
Future error/metric alerting: API + web + worker --> Sentry/OTel (not integrated yet)
```

The public site and authenticated `/studio` routes are in the same Next.js app. The API and worker are separate Node processes. PostgreSQL and Redis remain private managed dependencies; object storage is a separate private bucket.

## Why not deploy the current Next build directly to Cloudflare Workers?

The web container uses standard `next build` and Next's standalone Node server. Cloudflare's current official Next.js Worker page recommends `vinext`, which is explicitly beta, and asks existing applications to run a compatibility check. This is a possible later migration, not a verified production deployment path for this repository. Use a Node-compatible host now; Cloudflare can still manage DNS and R2.

## Services to create

Create in the same supported region where possible:

1. **Web service** from `apps/web` (working directory is the repository root).
2. **API service** from `apps/api`.
3. **Worker service** from `apps/worker`, with no public HTTP route.
4. Managed PostgreSQL and Redis/Key Value.
5. Private object bucket (R2 recommended).
6. Owned domain and DNS records.

Configure different service instances, databases, Redis, buckets, credentials, OAuth clients, and sender identities for staging and production. Render free instances are suitable for evaluation only; select paid sizes and a production-appropriate workspace for the real deployment. The `docker-compose.yml` file is local development infrastructure, not a production HA/backups/firewall configuration.

## Build and start commands

Use the repo root as the service build context so npm workspaces can resolve. Build the Prisma client before compiling the API.

| Service | Build command | Start command | Health |
| --- | --- | --- | --- |
| Web | `npm ci && npm run build -w @fieldnotes/web` | `npm run start -w @fieldnotes/web` | HTTP `GET /` |
| API | `npm ci && npm run db:generate && npm run build -w @fieldnotes/api` | `npm run start -w @fieldnotes/api` | HTTP `GET /health` |
| Worker | `npm ci && npm run build -w @fieldnotes/worker` | `npm run start -w @fieldnotes/worker` | Host process status/logs; no worker HTTP health route |

The API now uses the hosting-provided `PORT` if `API_PORT` is unset. Set `NODE_ENV=production`. Configure all other values from [the environment inventory](./PRODUCTION_ENVIRONMENT.md). `NEXT_PUBLIC_API_URL` and social URLs must be available at Next.js build time. `SITE_URL` must be available to the running web server. If the host offers an internal private API address, set `FIELDNOTES_API_INTERNAL_URL` on web for server-side API calls.

## Database migrations

1. Create the production DB and configure `DATABASE_URL` for application runtime and `MIGRATION_DATABASE_URL` for direct migration access. `DATABASE_DIRECT_URL` is supported as a legacy fallback.
2. Take/confirm a backup and inspect the migration SQL.
3. Confirm the checked-in `20261225200000_profile_sessions` migration is included, then run migrations **once** from a pre-deploy/one-off job before deploying code that depends on the new schema:

   ```sh
   npm run db:migrate -w @fieldnotes/api
   ```

4. Do not set a pooled URL as `MIGRATION_DATABASE_URL` (or `DATABASE_DIRECT_URL`); do not launch one migration per replica.
5. Deploy API, worker, and web. Roll back app binaries only if the migration is backward-compatible; database schema rollback is a separate controlled operation.

## Domain and auth wiring

Use `www.<your-domain>` and `api.<your-domain>`; follow [domain setup](./PRODUCTION_DOMAIN_SETUP.md). Set:

- `WEB_ORIGIN=https://www.<your-domain>`
- `NEXT_PUBLIC_API_URL=https://api.<your-domain>/api/v1`
- `SITE_URL=https://www.<your-domain>`
- `NEXT_PUBLIC_SITE_URL=https://www.<your-domain>`
- `GOOGLE_REDIRECT_URI=https://api.<your-domain>/api/v1/auth/google/callback`

Use the exact origins in Cloudflare, Render, and Google Console. Set `FIELDNOTES_API_INTERNAL_URL` only to the host-provided private URL, if available. Browser API requests need credentials; the API CORS configuration is exact-origin, credentialed, and uses `WEB_ORIGIN`.

## Verification gate

Before inviting real users:

1. Run `npm test`, `npm run typecheck`, and `npm run build`.
2. Confirm API `GET /health` reports Postgres and Redis healthy.
3. Test public homepage, discovery filters, article detail, RSS, `robots.txt`, sitemap, section/topic archive, and unknown route behavior.
4. Test sign-up/login/logout and Google OAuth on staging. Do not enable general email/password signup until verification and reset workflows are implemented.
5. Test publication and investigation role boundaries using separate accounts; test cross-investigation file access returns not found.
6. Test private object upload/read/delete with a real bucket, API restart, and denied unauthorized reads. Confirm the bucket has no public access and object bytes are encrypted.
7. Confirm worker receives the expected queue event. Do not mistake its current log-only handler for email delivery.
8. Test RSS and sitemap canonical URLs against the final domain, cookie Secure attribute, CORS, upload limits, rate limits, 404/500 responses, and provider TLS.
9. Restore a production-like DB and object backup into isolated staging and verify decrypting a test fixture with the managed key.
10. Verify uptime checks, alerts, log retention, spending caps, and on-call/incident contact.

## Rollback

- Keep the previous web/API/worker release available for application rollback.
- Use additive schema migrations so old and new app code can coexist during rollout.
- Before destructive migration, capture a recoverable backup and schedule a maintenance window.
- For a bad release, stop new writes if data integrity/security is in doubt, roll back application services, and restore the DB/object data only through an approved recovery runbook.
- Never roll back encrypted data using a different `ENCRYPTION_KEY`; preserve key-version mapping and a secure backup.

No cloud account or deployment has been created by this work. External setup, credentials, DNS ownership, OAuth approval, live object-store tests, and deployment approval are still required.

## References

- [Cloudflare Next.js deployment guidance](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
- [Render pricing and supported services](https://render.com/pricing)
- [FieldNotes API health route](../apps/api/src/server.ts)
