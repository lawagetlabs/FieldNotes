# Production environment variable inventory

Configure separate values in local, staging, and production. Never copy production credentials into local `.env`; never commit `.env`. Provider dashboards/secret managers must hold server secrets. `NEXT_PUBLIC_*` values are intentionally public and are embedded in browser output at build time.

| Variable | Purpose | Required? / secret? | Service / source |
| --- | --- | --- | --- |
| `NODE_ENV` | Controls production cookie/logging behavior | Required in production; non-secret | API and web; set to `production` |
| `PORT` | Hosting-assigned Node listener port (API default now honors it) | Host-provided; non-secret | API / web host |
| `API_PORT` | Explicit API listener port, overrides `PORT` | Optional; non-secret | API; use 4000 locally |
| `WEB_ORIGIN` | Exact web origin, API CORS allowlist, successful OAuth redirect destination | Required; non-secret | API; canonical web URL |
| `SITE_URL` | Server canonical website URL for feeds/sitemaps | Required for canonical production links; non-secret | Web; canonical public origin |
| `NEXT_PUBLIC_SITE_URL` | Build-time public canonical website URL | Optional fallback; public | Web build |
| `NEXT_PUBLIC_API_URL` | Browser API base path | Required; public | Web build; e.g. `https://api.<owned-domain>/api/v1` |
| `FIELDNOTES_API_INTERNAL_URL` | Private API base for server-side Next.js requests | Optional; non-secret URL | Web runtime; provider private API URL |
| `DATABASE_URL` | Runtime PostgreSQL connection | Required; secret | API; provider connection URI; may be pooled after compatibility testing |
| `DATABASE_DIRECT_URL` | Direct/non-pooled PostgreSQL URI for Prisma migrations | Optional; secret | API deployment/migration job; provider direct URI |
| `REDIS_URL` | BullMQ/ioredis connection | Required; secret | API and worker; use provider TLS endpoint (`rediss://`) when required |
| `SESSION_SECRET` | Signs two-hour session JWTs | Required; secret; minimum 32 characters | API only; generate independently per environment |
| `JWT_SECRET` | Legacy fallback for session signing | Optional if `SESSION_SECRET` is set; secret; minimum 32 characters when used | API only |
| `ENCRYPTION_KEY` | AES-256-GCM key for encrypted private fields/files | Required; secret; base64 encoding of 32 random bytes | API; generate independently per environment and securely back up |
| `ALLOW_PUBLIC_SIGNUP` | Allows public account creation | Optional; defaults to disabled in production; non-secret | API |
| `ALLOW_PASSWORD_SIGNUP` | Explicit production opt-in for email/password signup | Optional; defaults to disabled in production; non-secret | API; keep disabled until live email flow tests pass |
| `GOOGLE_CLIENT_ID` | Google OAuth public client identifier | Optional until OAuth enabled; not confidential but server-configured | API; Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Google OAuth code exchange | Optional until OAuth enabled; secret | API only; Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | Exact Google callback URL | Optional locally; non-secret URL | API; exact registered callback |
| `SMTP_HOST` | Transactional email relay host | Required for verification/reset delivery; non-secret | API |
| `SMTP_PORT` | SMTP relay port (default `587`; `465` uses implicit TLS) | Optional; non-secret | API |
| `SMTP_USER` | SMTP relay login | Required for verification/reset delivery; secret | API |
| `SMTP_PASSWORD` | SMTP relay credential | Required for verification/reset delivery; secret | API |
| `SMTP_FROM` | Verified sender address; also receives the SMTP smoke test | Required for verification/reset delivery; non-secret | API |
| `STORAGE_CONNECTION_STRING` | Azure Blob storage connection string | Optional; secret | API; configure only when Azure Blob is selected |
| `STORAGE_CONTAINER` | Azure private blob container | Optional; non-secret name | API; defaults to `private-sources` |
| `S3_ENDPOINT` | S3-compatible object endpoint | Optional; non-secret URL | API; R2 account endpoint or validated OCI compatibility endpoint |
| `S3_REGION` | S3 signing region | Required with S3 settings; non-secret | API; `auto` for R2 or OCI region identifier |
| `S3_BUCKET` | Private bucket name | Required with S3 settings; non-secret | API; create bucket in provider |
| `S3_ACCESS_KEY_ID` | Object storage access key | Required with S3 settings; secret | API; create least-privilege bucket-scoped key |
| `S3_SECRET_ACCESS_KEY` | Object storage secret key | Required with S3 settings; secret | API; generated with object storage credentials |
| `UPLOAD_DIR` | Local filesystem fallback path | Optional; non-secret path | API; development only on ephemeral hosts |
| `LOG_LEVEL` | Worker Pino log level | Optional; non-secret | Worker; defaults to `info` |
| `NEXT_PUBLIC_SOCIAL_LINKEDIN_URL` | Public footer link | Optional; public URL | Web build |
| `NEXT_PUBLIC_SOCIAL_X_URL` | Public footer link | Optional; public URL | Web build |
| `NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL` | Public footer link | Optional; public URL | Web build |
| `NEXT_PUBLIC_SOCIAL_FACEBOOK_URL` | Public footer link | Optional; public URL | Web build |
| `NEXT_PUBLIC_SOCIAL_YOUTUBE_URL` | Public footer link | Optional; public URL | Web build |
| `NEXT_PUBLIC_SOCIAL_GITHUB_URL` | Public footer link | Optional; public URL | Web build |

The API validates all five S3 values as a group and forbids simultaneous Azure and S3 configuration. If neither remote backend is configured, it writes to `UPLOAD_DIR`; do not use that fallback in production without persistent storage and backups.

`COOKIE_DOMAIN` is not read by the application. Session cookies are host-only, `HttpOnly`, `Secure` in production, and `SameSite=Lax`; do not set a cookie domain to bridge separate web/API hosts. `SESSION_SECRET` is used by the API only and is not a web-project variable.

## Unsupported / not implemented

Transactional email verification and password resets are implemented through the `SMTP_*` settings above. There are currently no Sentry/OTel variables, analytics variables, MongoDB, Kafka, RabbitMQ, or WebSocket settings. Publication invitations and worker-based editorial notification delivery are not implemented.

## Secret handling rules

- Store server-side values in the host's encrypted environment/secret manager. Restrict access and audit changes.
- Do not put database, Redis, JWT, encryption, OAuth client-secret, or object-store credentials into any `NEXT_PUBLIC_*` variable, build arg, source file, client request, or chat.
- Rotate `SESSION_SECRET` to invalidate signed sessions (`JWT_SECRET` is only the legacy fallback). Rotating `ENCRYPTION_KEY` without a tested re-encryption/key-version strategy makes existing encrypted records and uploads unreadable.
- Stage changes in staging first. Keep a secure offline recovery copy of the active encryption key; do not put it in the same backup as ciphertext.
- Use distinct credentials, buckets, Google clients, DBs, Redis instances, and email sender mode for staging and production.
