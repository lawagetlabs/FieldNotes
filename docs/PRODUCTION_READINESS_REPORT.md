# FIELDNOTES deployment readiness report

**Target:** Vercel Hobby web + Express API Functions, Neon PostgreSQL, Upstash Redis, private Supabase Storage, and a local Docker worker. **Status:** deployment plan/configuration prepared; no live deployment or end-to-end provider integration has been completed. A local SMTP smoke test was reported successful, with the message received.

Follow the ordered [Vercel deployment runbook](./vercel-deploy.md). The earlier Oracle/Cloudflare Tunnel plan is not the selected topology.

## Limits to plan around

| Area | Current target constraint |
| --- | --- |
| Vercel web | Free `*.vercel.app` URL; Hobby terms/quotas apply and are not an SLA. |
| Vercel API | Serverless invocation, cold starts, configured 60-second maximum, and roughly 4.5 MB request/response payload limit. Upload limit is configured to 4,000,000 bytes for Vercel. |
| Neon | Free database storage cap: 0.5 GB; compute can scale to zero. |
| Supabase Storage | Free storage cap: 1 GB. |
| Upstash Redis | Free capacity: 250 MB for the requested plan; quota/availability are provider-controlled. |
| Worker | Runs on the user's machine only. Jobs pause while it is offline and drain after reconnect if Upstash retains them and remains available. |
| Email | One Brevo SMTP smoke message was reported received. This does not verify the application signup/verification/reset flows end to end. |

## Blockers before real users or sensitive documents

1. **Incomplete live verification:** Vercel routing, Google OAuth, Upstash queue persistence, Neon migration/restore, and remote health checks remain unverified. The Supabase storage smoke attempt failed with `SignatureDoesNotMatch`; the local S3 secret is a placeholder and must be replaced before retesting.
2. **No sensitive documents:** Do not accept them until the real Supabase storage smoke test and encrypted Neon backup-to-scratch-branch restore drill both pass. This pilot still has no SLA, tested automated off-site backup, malware scanning, per-user storage quota, or high-assurance security review.
3. **Signup:** production blocks new accounts by default. Keep `ALLOW_PASSWORD_SIGNUP=false` until live registration → verification → login and forgot-password → reset → login tests pass through the configured SMTP sender. For a controlled pilot, only Google-verified accounts may be enabled with `ALLOW_PUBLIC_SIGNUP=true`; otherwise keep it false.
4. **Worker:** local worker uptime depends on the user's machine, Docker, and network. The current handler logs notification events only; it does not send email. This is not a 24/7 notification service.
5. **No-card plan eligibility:** provider terms and account/region card requirements can change. Vercel Hobby has personal/non-commercial terms; confirm the intended use qualifies and do not enter a card under the stated constraint.

This is a low-cost pilot plan, **not** a production/SLA or sensitive-data approval. Cloudflare, a custom domain, Oracle, Render, and R2 are not required by the selected topology.
