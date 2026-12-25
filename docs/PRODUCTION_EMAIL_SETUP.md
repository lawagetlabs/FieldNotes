# Production transactional email

## Implemented flows and remaining gate

The API uses Brevo SMTP via Nodemailer for account verification and password-reset messages. Each message has plain-text and HTML content. Verification and reset tokens are cryptographically random, stored as SHA-256 hashes, single-use, and expire after 30 minutes. Password reset increments the user's session version, invalidating existing sessions.

`POST /auth/request-password-reset` returns the same success response whether or not an eligible account exists. Registration and verification resend also use generic responses. SMTP failures are logged server-side without exposing account existence or SMTP details to the caller. If registration email delivery fails, the user can request a verification resend.

The transactional email implementation does not include publication invitations, editorial notifications, a delivery/bounce webhook, or an outbox. These remain unimplemented; do not treat the background worker as an email delivery system.

Keep `ALLOW_PASSWORD_SIGNUP=false` until the auth integration test passes against an isolated test database and the SMTP smoke test is accepted and received. Enabling password signup also requires `ALLOW_PUBLIC_SIGNUP=true`.

## SMTP configuration

Set these server-only variables in the API environment; do not add an `SMTP_*` value to a `NEXT_PUBLIC_*` variable:

| Variable | Meaning |
| --- | --- |
| `SMTP_HOST` | Brevo SMTP relay host |
| `SMTP_PORT` | Usually `587` for STARTTLS; use `465` only if configured for implicit TLS |
| `SMTP_USER` | Brevo SMTP login |
| `SMTP_PASSWORD` | Brevo SMTP key (not a Brevo API key) |
| `SMTP_FROM` | Verified sender address |

Use the exact values from Brevo's SMTP settings. Keep `.env` out of version control and store production values in the hosting provider's encrypted environment settings. Do not log credentials, email tokens, or full verification/reset URLs.

The API logs redact request URLs because verification links arrive as `GET /auth/verify-email?token=...`. The web pages remove the token query from the browser address bar after reading it. Do not add mail-body or query logging.

## Tests

The API flow integration test uses an injected test mailer, not Brevo. It covers:

- registration → verification → login, including rejection before verification
- password-reset request → password reset → login with the new password
- reset invalidation of previous session cookies
- expired and reused tokens
- generic reset responses for unknown and existing email addresses
- resend rate limiting

Set `AUTH_TEST_DATABASE_URL` to a disposable, migrated PostgreSQL database to enable this integration test; it creates a unique fixture user and removes it afterward. Never use production data.

`npm run test:smtp -w @fieldnotes/api` sends one plain smoke-test message to `SMTP_FROM`. Success prints:

```text
SMTP delivery test accepted. Check the verified sender inbox.
```

Confirm the message actually arrives; SMTP acceptance is not an inbox-delivery guarantee. Failure output contains only a sanitized SMTP error code.

## Sender and domain operations

1. Verify the sender or sending domain in Brevo.
2. Publish the SPF and DKIM records Brevo provides, and configure DMARC for the sending domain. DNS values are account-specific; copy them from Brevo rather than using sample records.
3. Keep verification and reset messages transactional. Do not include source material, unpublished article content, private file links, or other sensitive reporting details in email.
4. Use a controlled inbox for the first live test. Check provider status and the recipient inbox before enabling password signup for a pilot.
5. Monitor SMTP failures and delivery limits. This implementation has no provider webhook or automated bounce/suppression handling.

Brevo account settings and current sending limits can change; check its dashboard before production use. A successful smoke test verifies the configured credentials and sender only at that time, not a delivery SLA.
