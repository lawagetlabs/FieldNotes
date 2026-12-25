# Production security checklist

Status reflects repository evidence and local checks as of 2026-12-25. "Implemented" does not imply independently penetration-tested or production-verified.

| Control | Status | Evidence / required action |
| --- | --- | --- |
| HTTPS | Requires external configuration | Hosting must issue TLS certificates; Cloudflare proxy mode and redirect behavior are not configured here. Enforce HTTPS at the host and test all custom domains. |
| Session cookie | Implemented but not verified | HttpOnly, `Secure` in production, SameSite=Lax, path `/`, 2-hour max age. Test through the final proxy and browser origins. |
| Session expiry / logout | Implemented but not verified | HS256 JWT expires in two hours. Logout clears the cookie but cannot revoke a copied JWT before expiry; server-side invalidation is not implemented. |
| CSRF | Not implemented | There is no CSRF token. The API allows only `WEB_ORIGIN` and rejects a supplied untrusted `Origin`, which is useful defense but not a complete CSRF/session-revocation design. Test browser and non-browser requests carefully. |
| CORS | Implemented but not verified | Credentials are enabled for the exact `WEB_ORIGIN`; no wildcard is configured. Set the final HTTPS origin and test browser credentials. |
| OAuth state | Implemented but not verified | Random state is stored in a short-lived HttpOnly cookie and timing-safe compared. PKCE and OIDC nonce are not implemented. Test cancellation, bad state, provider errors, callback mismatch, and final HTTPS cookies. |
| OAuth account linking | Implemented and verified | The API now resolves users by Google subject only and rejects implicit email-based linking with HTTP 409. Unit tests cover matching-subject selection and email-link rejection. A secure explicit account-linking flow is not implemented. |
| Password hashing / policy | Implemented but not verified | bcrypt cost 12; registration requires 12–128 characters. Perform online-password-guessing and account lifecycle tests before launch. |
| Email verification | Not implemented | Password registration marks accounts unverified but issues a session; login does not check `emailVerified`. Gate public signup until verification is implemented. |
| Password reset / account recovery | Not implemented | No reset token, route, flow, or session revocation after password changes exists. |
| Authentication rate limit | Implemented but not verified | Auth routes have 20 requests/15 minutes using an in-process limiter. It is not shared across replicas and is not a distributed abuse-control solution. |
| API authorization | Implemented but not verified | Investigation membership and publication roles are checked in routes/services. Expand cross-user/cross-publication tests before storing source data. |
| Database network access | Requires external configuration | Use TLS/private networking/IP restrictions, separate app and migration credentials, and keep DB ports private. No production database exists. |
| Database backups | Requires external configuration | No production backup schedule or restore test exists. Configure backups, retention, encryption, and regular isolated restore drills. |
| Redis protection | Requires external configuration | Configure authentication, TLS, private networking, max connections, and persistence/HA. Queue retry/retention/alert policy is not configured. |
| Object bucket privacy | Requires external configuration | S3 adapter uses server credentials and application-mediated reads. Create a private bucket, scoped key, and test that anonymous object URLs fail. |
| File authorization | Implemented but not verified | Download routes authenticate and check creator/investigation membership. Add negative tests across unrelated users and memberships. |
| Upload validation | Implemented but not verified | 20 MB, one-file limit; supported MIME and basic signatures. Files are buffered in API memory. DOCX is not parsed; antivirus/content-disarm scanning and per-user quotas are not implemented. |
| Application encryption | Implemented but not verified | AES-256-GCM application encryption is used for selected private fields/files. `ENCRYPTION_KEY` must be a base64-encoded 32-byte value. No key rotation/versioning or managed KMS integration exists. |
| Secret handling | Requires external configuration | No production secrets have been provisioned. Store secrets in host secret storage; use separate per-environment credentials and protect encryption-key recovery copies. |
| Logging redaction | Implemented but not verified | API Pino request logs redact cookie/authorization/set-cookie fields; worker logs no longer include queue payloads. Verify actual provider logs and prevent retention of source content, tokens, uploaded filenames, and credentials. |
| Error exposure | Implemented but not verified | API error handler returns generic unexpected-error responses; inspect logs for stack/data exposure and test every error path behind production proxy. |
| Monitoring and alerting | Requires external configuration | No Sentry/OTel, uptime monitor, queue alert, or security alert integration exists. |
| Data retention / deletion | Not implemented | No newsroom-approved source, user, email, object, or backup retention/deletion policy is enforced by the application. |
| Malware scanning | Not implemented | Signature checks are not malware detection. Add quarantine and scanning before accepting sensitive documents from users. |
| Domain/OAuth/email verification | Requires external configuration | Owned domain, Google consent/client, email sender verification, SPF, DKIM, and DMARC are not configured. |

## Minimum gate before real users or sensitive sources

- Implement and test email verification, password reset, account recovery, and safe session invalidation—or restrict password account creation to an explicitly managed invitation-only process.
- Implement CSRF protection suitable for the final cookie topology and test it with real browsers and the final domain configuration.
- Add object-store provider integration tests, antivirus/quarantine, upload concurrency/quotas, and a documented retention/deletion workflow.
- Configure production storage/database/Redis access boundaries, strong per-environment secrets, automated encrypted backups, and successful restore/decrypt exercises.
- Test publication/investigation authorization, cross-account access, public API projections, file authorization, upload size/type handling, and OAuth failure cases.
- Add production log retention/redaction, error/uptime/queue alerts, a spending cap, incident contacts, and an on-call response procedure.
- Complete editorial legal/privacy/terms review appropriate to the jurisdictions and reporting risks.
