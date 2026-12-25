# Production transactional email

## Current implementation status: blocker

Email sending is **not implemented**. There is no email provider SDK/client, sender configuration, template system, verification-token flow, password-reset flow, invitation email, bounce webhook, or delivery handler. The API queues submission-created/updated events, but the worker only logs their type and ID. Configuring an email provider alone will not send messages.

Password registration currently creates `emailVerified: false` accounts, issues a session immediately, and login does not enforce verification. There is no password-reset endpoint. Do not enable unrestricted public registration or claim account verification/recovery until the code flows, token expiry, rate limiting, templates, and tests exist.

## Provider choice

Recommended for the first implementation: **Resend**. Its REST API and domain verification are straightforward for a small Node service; its current Free tier lists 3,000 emails/month, capped at 100/day, and Pro lists $20/month for 50,000/month. These are suitable for early testing/low-volume use, not a delivery SLA.

Alternatives:

| Provider | Current listed entry price/allowance | Trade-off |
| --- | --- | --- |
| Resend | Free: 3,000/month, 100/day; Pro: $20/month for 50,000 | Easiest initial API integration; keep sender domain authenticated |
| Postmark | Free: 100/month; Basic: $15/month for 10,000 | Transactional-email focused; higher entry cost than low-volume SES |
| Amazon SES | Essentials currently lists $0.16 per 1,000 sent emails in the first tier | Lowest unit price, but AWS account/region setup, sandbox exit, IAM, reputation, complaint/bounce, and monitoring require more operations |

Check the provider's current rates and data-retention terms before selection. Keep password-reset and verification messages out of marketing streams. Do not send source material or sensitive investigation details in email.

## Required implementation before production

Add a server-side mail adapter with a small provider-neutral interface; centralize sender/reply-to configuration instead of hardcoding addresses. A future configuration should use server-only settings such as an API key, verified `From` address, and optional reply-to. **These settings do not exist in the current repository** and should not be added to production until code consumes them.

Implement and test these flows:

- Email verification: generate cryptographically random, single-use, hashed tokens; store expiry and consumption state; do not log token or send it to an unverified account address through a public response.
- Password reset: generic success response to prevent account enumeration; single-use expiring token; invalidate/revoke existing sessions after password change.
- Publication invitations and editorial status changes: authorize the action before enqueueing; include only a minimal recipient/action/link in the queued job.
- Welcome message and security alert: send only after the underlying action is committed.
- Use an outbox/idempotency design or durable queue so email failures do not undo committed editorial actions.
- Set explicit retries/backoff, bounded job retention, dead-letter/replay process, and provider webhook validation for delivery/bounce/suppression events.
- Provide HTML and plain-text templates with safe URL construction from the configured canonical origin. Never include source titles, unpublished article content, or private file links in email.
- Rate-limit verification/resend/reset requests and test provider failure, duplicate delivery, expired/consumed tokens, bounce/suppression, and account enumeration behavior.

## Account and sender setup

1. Create an account at [Resend](https://resend.com/) (or the selected equivalent).
2. Add a sending domain that you own, preferably a subdomain such as `mail.<your-domain>` to isolate sender reputation.
3. Copy the provider-generated SPF and DKIM records into the authoritative DNS. Publish a DMARC record for the root/sender domain, starting with monitoring (`p=none`) and tightening after observing legitimate senders.
4. Use an owned identity such as `hello@<your-domain>` for product email and `security@<your-domain>` for security reports; these are examples, not existing accounts.
5. Verify domain status in the provider. Send only to controlled test inboxes until the application integration and unsubscribe/legal policy are reviewed.
6. Store the API token only in the hosting provider's encrypted server environment. Restrict it to sending if the provider supports scoped keys. Never prefix it with `NEXT_PUBLIC_`.
7. Configure webhooks for delivery, bounce, complaint, and suppression events only after validating provider signatures and implementing safe, idempotent handlers.

DNS record names/values are account-specific. Copy them from the provider dashboard; do not use sample SPF, DKIM, or DMARC values as though they were issued to your domain.

## References

- [Resend pricing](https://resend.com/pricing)
- [Postmark pricing](https://postmarkapp.com/pricing)
- [Amazon SES pricing](https://aws.amazon.com/ses/pricing/)
- [Cloudflare email DNS records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/email-records/)
