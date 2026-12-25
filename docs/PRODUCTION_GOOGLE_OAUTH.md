# Google OAuth production setup

## What the application implements

The API routes are mounted under `/api/v1`:

- Start: `GET /api/v1/auth/google`
- Callback: `GET /api/v1/auth/google/callback`

With an API origin of `https://api.<your-domain>`, the exact callback URI is:

```text
https://api.<your-domain>/api/v1/auth/google/callback
```

This is derived from the actual route and must match `GOOGLE_REDIRECT_URI` and the Google Console URI byte-for-byte. The callback exchanges the authorization code server-side, fetches Google OpenID user info, requires `email_verified`, then sets the FIELDNOTES session cookie. It redirects to `/studio` on `WEB_ORIGIN`.

The API creates a random `state`, stores it in an HttpOnly, production-Secure, SameSite=Lax cookie for 10 minutes, and compares callback state with a timing-safe comparison. OAuth credentials remain server-side. PKCE and OIDC nonce are not implemented.

## Google Cloud Console steps

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a dedicated FIELDNOTES project (separate projects for staging and production are preferred).
2. Configure the Google Auth Platform / OAuth consent screen:
   - Choose **External** if users outside your Google Workspace must sign in.
   - Supply the real app name, user-support email, owned domains, home page, privacy policy, and terms URLs.
   - Request only `openid`, `email`, and `profile`; these are the scopes used by the application.
   - While the audience is in Testing, add the specific test Google accounts. Testing mode is not general public launch.
   - Complete Google's app verification requirements if the Console requires it for public use.
3. Create an OAuth 2.0 client ID of type **Web application**.
4. Under **Authorized redirect URIs**, add exactly:
   `https://api.<your-domain>/api/v1/auth/google/callback`
   Replace the placeholder with the final API host. Do not add an invented or wildcard callback.
5. The app redirects from its server and exchanges the code server-to-server; it does not call Google's JavaScript SDK. An authorized JavaScript origin is not required by this implementation. Add one only if a future browser-side Google flow is introduced.
6. Copy the client ID and secret directly into the hosting provider's encrypted environment settings. Never put the client secret in a `NEXT_PUBLIC_` variable, source file, browser bundle, or chat.
7. Set the API variables:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI` to the exact registered callback
   - `WEB_ORIGIN` to the exact HTTPS web origin, since the successful callback redirects there
8. Create separate staging and production clients/callbacks. Do not use the localhost callback in production.

## Verification checklist

Test on the deployed staging domain with an approved Google test account:

1. Start from the web Sign in page; confirm the browser goes to Google's HTTPS authorization page.
2. Complete consent; confirm the callback is exactly the URI registered in the Console.
3. Confirm Google returns a verified email and the API issues a two-hour HttpOnly, Secure, SameSite=Lax FIELDNOTES session cookie.
4. Visit `/studio`, refresh, and verify the session persists; inspect only cookie attributes, never copy or log the cookie value.
5. Sign out and verify the browser cookie is cleared. **A copied stateless JWT is not revoked by logout**, and remains valid until its two-hour expiry.
6. Test a cancelled consent, malformed state, missing code, unverified profile, invalid client secret, and mismatched redirect URI. Confirm no session is issued and error responses do not expose provider secrets.
7. Confirm a Google identity cannot take over an existing password account by email matching. The current code now rejects automatic email-based account linking; explicit account linking is not implemented.

## Security limitations and follow-up

OAuth state validation is implemented. PKCE, OIDC nonce validation, explicit account-linking flow, session revocation, and provider-failure UX tests are not implemented. The production cookie's `secure` flag depends on `NODE_ENV=production`. Do not claim logout revokes a token. If the Google identity corresponds to an existing account, the application now returns 409 rather than linking implicitly; the user must use the existing account method until a safe, authenticated linking flow exists.

## References

- [Google OAuth 2.0 for web-server applications](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Google OAuth consent configuration](https://support.google.com/cloud/answer/15549257)
