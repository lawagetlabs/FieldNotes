# Production PostgreSQL setup

## Compatibility decision

The application uses PostgreSQL, Prisma ORM 7.10.1, `@prisma/adapter-pg`, and PostgreSQL migrations (`apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations`). **Do not provision Oracle Autonomous Database for this code.** The Prisma ORM 7 supported-database list includes PostgreSQL but not Oracle Database. Oracle's free Autonomous AI Database is an Oracle database engine; using it here would require an ORM and data-model migration, not a connection-string change.

Recommended for the initial deployment: managed PostgreSQL in the same region as the API and worker. Render PostgreSQL is the simplest same-provider option in the deployment recommendation; Neon or Supabase PostgreSQL are compatible alternatives. Confirm current plan limits, pooling behavior, backups, restore access, region, and support in the account before selecting.

## Provisioning

1. Create **separate staging and production** PostgreSQL instances/projects. Never point staging at production.
2. Choose a region near the application; enable provider TLS and private networking where available.
3. Create separate least-privilege app credentials. Keep provider/admin credentials separate from the runtime role. Do not expose the database to `0.0.0.0/0` if the provider supports private networking or IP restrictions.
4. Copy the provider's PostgreSQL URI from its dashboard. Preserve required TLS query parameters and percent-encode special characters in usernames/passwords.
5. Configure two separate values in the API and migration environment:
   - `DATABASE_URL`: runtime connection string. Use the provider's pooled endpoint only after verifying `pg`/Prisma adapter compatibility. A direct endpoint is acceptable at small scale if the provider's connection limit is sufficient.
   - `MIGRATION_DATABASE_URL`: direct, non-pooled PostgreSQL URI for Prisma migrations. Prisma config prefers this, then the legacy `DATABASE_DIRECT_URL`, then `DATABASE_URL`.
6. Restrict database access to app/migration services; enable database audit/connection logs only with an appropriate sensitive-data retention policy.

The Prisma runtime uses `new PrismaPg({ connectionString: env.DATABASE_URL })`. There is no explicit application pool-size setting in this repository. Account for the default `pg` pool for each API process when choosing instance and connection limits; do not scale API replicas without monitoring open connections.

## Migrations and seed data

There is no seed script. No demo user, publication, or editorial content is created automatically. The migration runner is `npm run db:migrate -w @fieldnotes/api`; the migration directory is `apps/api/prisma/migrations`.

The profile/session release adds `20261225200000_profile_sessions`, which adds public profile fields and the `UserSession` table. Apply it before deploying code that lists or revokes sessions; do not create the table manually.

Before applying migrations, take a provider snapshot or verified logical backup. Run migrations once, from a deployment/pre-deploy job with `MIGRATION_DATABASE_URL` set to the direct URI, before serving code that depends on the new schema:

```sh
npm run db:migrate -w @fieldnotes/api
```

This command runs `prisma migrate deploy`; it applies only checked-in migrations and does not create a shadow database. Do not use `prisma migrate dev` against production.

For the current release pipeline, the API build needs the Prisma client generated:

```sh
npm ci
npm run db:generate
npm run build -w @fieldnotes/api
```

Use additive, backward-compatible migrations for rolling deployments. Review generated SQL before applying it, particularly destructive `DROP`/`ALTER` statements. Do not run migrations once per API replica.

## SSL and pooling

- Use the provider-issued TLS URI/settings; require TLS for remote PostgreSQL. Do not disable certificate validation to work around a connection error.
- Keep the migration connection direct. Poolers can reject migration operations or session-level behavior.
- Use a pooled runtime URL only if the provider documents support for PostgreSQL's protocol and Prisma's `pg` adapter. Run staging load tests against that exact endpoint.
- If the provider offers separate direct and pooled URIs, map them to `MIGRATION_DATABASE_URL` and `DATABASE_URL`, respectively. `DATABASE_DIRECT_URL` remains a supported legacy fallback. Never prefix either variable with `NEXT_PUBLIC_`.
- Keep the database and API in the same region/private network to reduce latency and avoid unnecessary transfer charges.

## Connectivity and health checks

The API health endpoint runs `SELECT 1` and a Redis queue query. It returns HTTP 503 if PostgreSQL is unavailable. If PostgreSQL is healthy but Redis is unavailable, it returns HTTP 200 with `"status":"degraded"` and `"services.redis":false`; it returns `"status":"healthy"` only when both dependencies pass:

```sh
curl -fsS https://<api-host>/health
```

Expect `status: "healthy"` and both `services.database` and `services.redis` to be `true`. This is a liveness-style dependency check, not a complete database performance or backup check.

The local commands in this repository are:

```sh
npm run db:generate
npm run db:migrate -w @fieldnotes/api
```

With secrets stored in a platform shell/job, run the migration there. Avoid putting credentials directly in shell command history or CI logs.

## Backup, recovery, and environment separation

- Enable managed automated backups and point-in-time recovery if available on the chosen plan. The free tiers of Neon and Supabase have reduced/no backup guarantees; do not rely on them for source data.
- Initial recommended target: **RPO ≤ 24 hours and RTO ≤ 8 hours**, pending newsroom approval. These are goals, not current guarantees.
- At least monthly, restore a backup into a separate staging database and run a smoke test. A backup that has not been restored is unverified.
- For a private logical export, use a controlled machine with a secure destination and remove the file after verifying the backup policy:

  ```sh
  pg_dump --format=custom --no-owner --no-acl \
    --dbname="$MIGRATION_DATABASE_URL" \
    --file=fieldnotes-production-YYYY-MM-DD.dump
  pg_restore --list fieldnotes-production-YYYY-MM-DD.dump
  ```

- Restore only into a new, isolated staging database first:

  ```sh
  pg_restore --exit-on-error --no-owner --no-acl \
    --dbname="$RESTORE_DATABASE_URL" \
    fieldnotes-production-YYYY-MM-DD.dump
  ```

- Encrypt exports at rest, restrict access, define retention/deletion dates, and keep backup credentials separate from runtime credentials. Never commit a dump or upload it to a public bucket.
- Maintain three distinct configurations: local `.env` (Compose development defaults), staging (separate DB/Redis/bucket/secrets/OAuth), and production (separate DB/Redis/bucket/secrets/OAuth). Do not restore production data to staging without explicit authorization and a privacy-safe handling plan.

## Prisma/OpenSSL warning

The local Docker build previously warned that Prisma could not detect OpenSSL and defaulted to the `openssl-1.1.x` engine. The cause was using `node:22-bookworm-slim` in the API build/migration stage without installing the OpenSSL CLI used by Prisma's engine detection. The API Dockerfile now installs `openssl` in its dependency/build stage so Prisma can select the Bookworm OpenSSL engine rather than silently defaulting.

Rebuild and verify before release:

```sh
docker compose build migrate api
```

Confirm Prisma generation no longer reports the detection warning, run migrations against a disposable/staging database, and verify `/health`. The API uses Prisma's JavaScript PostgreSQL driver adapter at runtime; migration/generation still uses Prisma CLI components, so the container warning must not be ignored.

## References

- [Prisma ORM 7 supported databases](https://www.prisma.io/docs/orm/v7/reference/supported-databases)
- [Neon pricing](https://neon.com/pricing)
- [Supabase pricing and database-only projects](https://supabase.com/pricing)
- [Render PostgreSQL pricing](https://render.com/pricing)
- [Oracle Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
