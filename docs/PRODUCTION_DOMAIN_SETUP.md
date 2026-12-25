# Production domain, DNS, and HTTPS

## Recommended hostname layout

Use one Next.js application for public pages and the authenticated studio; a separate `app.` frontend is unnecessary.

- `www.<your-domain>` — Next.js website and studio.
- `api.<your-domain>` — Express API.
- Optional apex `<your-domain>` — redirect to the canonical `www` hostname.

Do not use a placeholder domain in provider configuration. Register a domain you control through Cloudflare Registrar or another registrar, and use Cloudflare nameservers if Cloudflare will manage DNS. A provider-assigned hostname can be used before buying a domain.

## DNS and hosting connection

1. Add the owned domain to Cloudflare DNS and follow the registrar/Cloudflare nameserver instructions. Wait for the authoritative nameserver change to complete.
2. Add `www` and `api` as custom domains in their respective hosting services first. Copy the exact CNAME/target values that the hosting dashboard gives you; targets differ by provider and should not be guessed.
3. In Cloudflare DNS, create the provider-prescribed records. Start with **DNS only** (unproxied) until the host validates the domain and HTTPS certificate.
4. Enable the provider's managed TLS certificate and verify both hostnames serve valid HTTPS. If you later enable Cloudflare proxying, use Full (strict) mode and retest cookies, API CORS, redirects, uploads, and host header handling.
5. Redirect the apex to `www` at the hosting provider or Cloudflare only after the canonical hostname and certificate work.
6. Do not create separate app origins unless the deployment actually needs them.

## App settings for this layout

Replace the placeholders with the exact final HTTPS origins:

```text
SITE_URL=https://www.<your-domain>
NEXT_PUBLIC_SITE_URL=https://www.<your-domain>
WEB_ORIGIN=https://www.<your-domain>
NEXT_PUBLIC_API_URL=https://api.<your-domain>/api/v1
GOOGLE_REDIRECT_URI=https://api.<your-domain>/api/v1/auth/google/callback
```

`WEB_ORIGIN` is an exact origin (scheme + host, no path) and is the API's credentialed CORS allowlist plus the Google callback redirect target. `NEXT_PUBLIC_API_URL` is browser-visible and included by Next.js at build time. `SITE_URL` is the server canonical origin used by web metadata/feed/sitemap code. `NEXT_PUBLIC_SITE_URL` is the build-time fallback. The server-rendered web application may additionally use `FIELDNOTES_API_INTERNAL_URL` with the hosting provider's private API address.

Cookies are host-only (no broad cookie `Domain` is configured), HttpOnly, Secure in production, and SameSite=Lax. With separate `www` and `api` subdomains, browser requests must include credentials and the API must allow the exact `WEB_ORIGIN`. Do not broaden CORS to `*`. Confirm that login/session/logout work across the final HTTPS hostnames.

## DNS records you may need

The hosting dashboard supplies the web/API CNAME or A/AAAA record. Email and Google OAuth setup supply their own values:

- Hosting: exact CNAME/A/AAAA from the hosting dashboard.
- Email: provider-generated SPF, DKIM, and DMARC records; see [email setup](./PRODUCTION_EMAIL_SETUP.md).
- Google OAuth: authorized redirect URI; it is configured in Google Cloud Console, not a DNS record.
- Domain ownership verification: provider-generated TXT record if requested.

Do not copy example TXT values from docs into DNS. Never publish secrets in TXT records.

## URLs

Until the custom domain is connected, use the host-assigned HTTPS URL (for example, Render's `*.onrender.com`). Cloudflare Pages/Workers can assign `*.pages.dev`/`*.workers.dev`, but FIELDNOTES's Next.js build has not been validated on Cloudflare's beta Next adapter path. OCI gives a VM public IP; it does not automatically provide a stable branded HTTPS website URL.
