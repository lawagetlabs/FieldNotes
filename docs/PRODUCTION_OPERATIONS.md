# Production operations, monitoring, backups, and incident response

## Current observability

- The API emits Pino HTTP logs; in production its request-log level defaults to `warn`. Cookie, authorization, and set-cookie fields are configured for redaction.
- The worker emits structured Pino lifecycle/job logs; queue payload data is not logged.
- `GET /health` checks PostgreSQL (`SELECT 1`) and Redis queue counts. It does not verify storage, email, external provider availability, or worker liveness.
- No Sentry, OpenTelemetry exporter, metrics endpoint, uptime monitor, paging integration, email-delivery dashboard, or alert policy is configured.

## Initial monitoring plan

Configure these checks in the selected host and an independent uptime monitor:

1. HTTPS `GET https://api.<your-domain>/health` every 1–5 minutes; alert after repeated failures and recovery.
2. Web `GET https://www.<your-domain>/` plus a lightweight public discovery request.
3. API latency/error rate, CPU/memory/restarts, DB CPU/connections/storage, Redis memory/connections/evictions, worker restarts, queue depth/oldest-job age, and failed/stalled jobs.
4. Object-storage errors/usage and upload/download failures; never include source names or object content in alerts.
5. Email send failures, bounce/complaint/suppression rates and domain authentication once email is implemented.
6. Budget/usage alerts for hosting, database, Redis, R2/object storage, email, and domain renewal.

Add an error-monitoring SDK only after selecting data region, retention, redaction, and PII/source-data handling. Do not send private article text, source data, upload bytes, session cookies, OAuth codes, reset/verification tokens, or connection strings to telemetry.

## Backup policy and recovery targets

No production backups or restoration tests are configured. Before accepting private investigation data, approve an initial target of **RPO ≤ 24 hours / RTO ≤ 8 hours** or a stricter newsroom requirement. These targets are proposed goals, not current provider guarantees.

- PostgreSQL: managed daily backups with at least 7 days retention initially; increase retention and add PITR according to the approved risk/cost plan. Export a separate encrypted logical backup on an approved schedule if needed.
- Object storage: enable provider versioning/retention or an independent encrypted copy in a separate account/region. Account for deletion/privacy obligations before enabling indefinite retention.
- Redis: queue is not the source of truth. Configure persistence and provider recovery for useful queued jobs; ensure important notifications can be regenerated from PostgreSQL.
- Encryption keys: store a protected key-recovery copy separately from ciphertext backups; document controlled recovery access. There is no key-rotation format in the application yet.
- Restore drill: monthly, restore DB and object backups into an isolated staging environment, verify schema, sample record access, and decryption with the active key, then record the outcome and elapsed time. Never restore production material into staging without privacy approval.

## Routine operations

- Deploy one migration job, then web/API/worker in a backward-compatible sequence. Do not run Prisma migrations concurrently from each replica.
- Keep previous application versions available for rollback; database rollback requires its own review/restore plan.
- Review dependency updates and security advisories; run `npm test`, `npm run typecheck`, and `npm run build` before release.
- Review provider logs without copying sensitive context into tickets or chat. Configure deletion/retention windows at the provider.
- Periodically rotate OAuth/object/database/Redis credentials. JWT key rotation invalidates active sessions. Do not rotate `ENCRYPTION_KEY` without a separately tested key-version/re-encryption process.
- Confirm TLS renewal, domain renewal, billing alerts, backups, migration status, queue backlog, and worker process status on a schedule.

## Incident response outline

For suspected source exposure, credential theft, or unauthorized access:

1. Page the designated newsroom/security contact; classify scope and preserve relevant logs/metadata without copying source content.
2. Contain first: disable/revoke compromised object/database/Redis/OAuth credentials; isolate affected service or bucket. Rotate `JWT_SECRET` if session theft is plausible (this invalidates active sessions).
3. Preserve a forensic copy of relevant logs and cloud audit records under restricted access; record UTC timestamps and actions.
4. Determine affected accounts, investigations, objects, public routes, and time window. Do not delete evidence or restore an old database over live data before preserving state.
5. Notify affected users, providers, legal counsel, and regulators as required by the incident plan and applicable law. The repository does not encode notification obligations.
6. Restore service from verified backups only after containment and integrity review. Rotate keys and validate decryption before reopening access.
7. Document root cause, scope, response time, recovery result, and corrective actions; schedule a post-incident review.

Before launch, name an incident owner and backup, define confidential reporting channels, and keep access to provider consoles and encryption-key recovery controlled.
