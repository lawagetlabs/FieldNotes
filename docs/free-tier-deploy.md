# Superseded: Oracle + Cloudflare Tunnel

This earlier plan is retained for history only and is not the current target. Follow [docs/vercel-deploy.md](./vercel-deploy.md) for the requested Vercel + Neon + Upstash + Supabase setup.

# FIELDNOTES: Oracle Always Free + Cloudflare Tunnel

This is the requested $0-recurring-cost deployment path for the existing Node.js/Next.js, Express, PostgreSQL, Redis, and BullMQ application. It is a **non-SLA pilot**, not a high-assurance production environment. Oracle free capacity can be unavailable or reclaimed; quotas and account eligibility can change. Stay within resources explicitly marked Always Free, set a cloud budget alert, and check current terms before creating anything billable.

There is no live Oracle account or bucket configured in this repository. The S3-compatible adapter has a local mock test; complete the real OCI put/get/delete test in step 8 before uploading any documents.

## 1. What this deployment runs

`docker-compose.oracle.yml` builds the web app, API, and worker, and runs PostgreSQL, Redis, Caddy, and `cloudflared` on one private Docker network. No container publishes a host port. Caddy routes `/api/*` and `/health` to the API and all other paths to Next.js. Cloudflare Tunnel makes only that gateway reachable from the internet.

The app uses PostgreSQL, not Oracle Database. It does not use MongoDB, Kafka, RabbitMQ, or WebSockets. OCI Object Storage is used only through its S3 Compatibility API.

## 2. Provision the Oracle VM

1. Create an OCI account and choose a home region with available Always Free capacity. Create an Ubuntu 24.04 ARM/Ampere A1 VM, preferably **2 OCPUs, 12 GB RAM, and a 100 GB boot volume**. The A1 CPU/RAM and boot volume must fit within your tenancy's current Always Free allowances. If A1 capacity is unavailable, retry later; a small AMD micro is substantially more memory-constrained and may not build/run the complete stack reliably.
2. Put the VM in a **private subnet with no public IPv4 address**. Create a NAT Gateway and a route for outbound internet access so the VM can pull Docker images and connect to Cloudflare Tunnel. Review your OCI cost estimator and quotas first; do not create paid load balancers or compute resources. OCI currently lists [Bastion as free](https://www.oracle.com/cloud/price-list/#bastion), but NAT/data-transfer billing and free-tier limits can change, so confirm current pricing and set a budget alert.
3. Create an OCI Bastion for SSH administration. Create an SSH key locally and upload only its public key when creating a time-limited managed SSH session. Use the SSH command shown by the OCI Console; the Bastion service forwards to the VM's private IP. Keep the private key on your own machine.
4. In the VM's Network Security Group and UFW, allow **TCP 22 only from the Bastion's allowed VCN/CIDR source**. Do not allow inbound 80, 443, 3000, 4000, 5432, or 6379. Allow outbound access required for package/image downloads and Cloudflare Tunnel TCP/UDP port 7844. Never open SSH broadly to `0.0.0.0/0`.

## 3. Harden Ubuntu and install Docker

Run these commands over the OCI Bastion SSH session. Keep your current session open until a second Bastion SSH login succeeds after firewall changes.

```sh
sudo apt-get update
sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg ufw fail2ban unattended-upgrades
sudo systemctl enable --now fail2ban unattended-upgrades
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from <bastion-source-CIDR> to any port 22 proto tcp
sudo ufw --force enable
sudo ufw status verbose
```

If the Bastion source CIDR changes, update both the OCI rule and UFW before reconnecting. Cloudflare Tunnel and Docker image downloads need outbound network access; leave application ports closed. OCI's network rules and UFW are separate controls.

Install Docker Engine and the Compose plugin from Docker's official Ubuntu repository:

```sh
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
```

Log out and back in for the Docker group change, then verify `docker compose version`. Membership in the Docker group is root-equivalent; restrict shell access to trusted operators.

## 4. Get the application and create its production environment

Use your private repository URL or deploy key as appropriate. Do not put a repository token into the clone URL.

```sh
git clone <repository-url> fieldnotes
cd fieldnotes
cp .env.example .env
chmod 600 .env
```

Edit `.env` on the VM with `nano .env` or another local editor. Do not paste its contents into chat, issue trackers, or logs. Use generated high-entropy values; hexadecimal secrets contain no URL-reserved characters:

```sh
openssl rand -hex 32
openssl rand -hex 32
openssl rand -hex 32
openssl rand -base64 32
```

Use the outputs for PostgreSQL, Redis, and `JWT_SECRET`; use the base64 output for `ENCRYPTION_KEY` (it must decode to exactly 32 bytes). Keep a protected offline recovery copy of `ENCRYPTION_KEY`: losing it makes application-encrypted content unrecoverable.

Set these values in `.env`:

| Variable(s) | Production setting |
| --- | --- |
| `NODE_ENV` | `production` |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Strong unique database credentials; avoid punctuation that needs URL encoding |
| `DATABASE_URL` | `postgresql://<user>:<password>@postgres:5432/<db>?schema=public` |
| `MIGRATION_DATABASE_URL` | A separate URL string for the migration role/connection. Initially it may use the same database role, URL, and `postgres` service hostname as `DATABASE_URL`. |
| `REDIS_PASSWORD`, `REDIS_URL` | `REDIS_URL=redis://:<same-hex-password>@redis:6379/0` |
| `JWT_SECRET`, `ENCRYPTION_KEY` | Fresh production-only random values; never reuse development values |
| `WEB_ORIGIN`, `SITE_URL` | Initially valid placeholders, replaced with the actual Tunnel URL in step 6 |
| `NEXT_PUBLIC_API_URL` | `/api/v1` so browser traffic uses the same-origin gateway |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Leave blank until configured in step 7 |
| `GOOGLE_REDIRECT_URI` | `https://<actual-host>/api/v1/auth/google/callback`; update after the Tunnel hostname is known |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Leave empty until OCI storage is configured in step 8 |
| `ALLOW_PUBLIC_SIGNUP` | `false` by default; see the signup safety note below |
| `ALLOW_PASSWORD_SIGNUP` | Keep `false`. Password registration/reset and email verification are not implemented. |
| `CLOUDFLARE_TUNNEL_TOKEN` | Leave blank for the temporary Quick Tunnel; only required for a named Tunnel |
| `SMTP_*` | Placeholders only. The app does not currently send email. |

The local URLs shown in `.env.example` are not production URLs. Replace them as above before starting Compose. The `.env` file is ignored by Git; verify with `git status --short` before any commit.

**Signup limitation:** production blocks new accounts by default. An operator can deliberately enable only Google-verified new accounts with `ALLOW_PUBLIC_SIGNUP=true` while leaving `ALLOW_PASSWORD_SIGNUP=false`; users must then use Google sign-in. Do not enable password signup until email verification and password recovery exist and are tested. Existing password accounts have no in-app password reset.

## 5. PostgreSQL, Redis, migrations, and deployment

Validate the resolved Compose file without printing the rendered secrets:

```sh
docker compose -f docker-compose.oracle.yml config --quiet
```

Choose one ingress profile in step 6. Start the Quick Tunnel profile initially; this builds the production images, waits for PostgreSQL/Redis health, and applies Prisma migrations before starting the API:

```sh
docker compose -f docker-compose.oracle.yml --profile quick-tunnel up -d --build
docker compose -f docker-compose.oracle.yml ps
docker compose -f docker-compose.oracle.yml logs --tail=100 migrate api worker web
```

The `migrate` service runs `prisma migrate deploy`; Prisma config now prefers `MIGRATION_DATABASE_URL`, then the legacy `DATABASE_DIRECT_URL`, then `DATABASE_URL`. No seed script exists, and there are no production seed records. Signup is disabled by default, so deployment alone does not create an account.

PostgreSQL and Redis are on the private Compose network with persistent named volumes and no host-published ports. Redis requires a password and persists its queue data with AOF. `/health` reports API/PostgreSQL/Redis readiness. Application data and credentials still need operational backup and access controls; a named Docker volume is not a backup.

### PostgreSQL backup and restore drill

Run a backup regularly and before upgrades. This example encrypts the dump using GPG; GPG prompts for a passphrase in the terminal. Store that passphrase separately from the backup, and copy an encrypted backup off the VM to a location you control. A backup stored only on this VM does not protect against VM loss.

```sh
umask 077
docker compose -f docker-compose.oracle.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gpg --symmetric --cipher-algo AES256 \
      --output "$HOME/fieldnotes-$(date +%F).sql.gpg"
```

Restore into a **new, temporary database** to verify that the dump is readable without overwriting the live database:

```sh
docker compose -f docker-compose.oracle.yml exec -T postgres \
  sh -c 'createdb -U "$POSTGRES_USER" fieldnotes_restore_test'
gpg --decrypt "$HOME/fieldnotes-<date>.sql.gpg" \
  | docker compose -f docker-compose.oracle.yml exec -T postgres \
      sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d fieldnotes_restore_test'
docker compose -f docker-compose.oracle.yml exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d fieldnotes_restore_test -c "\dt"'
docker compose -f docker-compose.oracle.yml exec -T postgres \
  sh -c 'dropdb -U "$POSTGRES_USER" fieldnotes_restore_test'
```

Confirm the restored table list and representative expected rows before dropping the temporary database. Also preserve the app encryption key in an offline, access-controlled backup. A PostgreSQL dump does not back up objects in OCI Object Storage.

## 6. Cloudflare Tunnel, hostname, and DNS

### Free temporary URL (no domain required)

Cloudflare Quick Tunnels issue a random `https://<name>.trycloudflare.com` hostname. It is temporary, can change whenever the tunnel is recreated, and is not a stable production hostname or SLA. No Cloudflare API token or DNS record is needed.

Read the URL from the tunnel logs:

```sh
docker compose -f docker-compose.oracle.yml --profile quick-tunnel logs -f tunnel-quick
```

Stop following logs with Ctrl+C (the Tunnel keeps running). Copy the exact hostname into `WEB_ORIGIN` and `SITE_URL`; set `GOOGLE_REDIRECT_URI` to that host plus `/api/v1/auth/google/callback`. Keep `NEXT_PUBLIC_API_URL=/api/v1`. Rebuild the web image because `NEXT_PUBLIC_SITE_URL` is baked in:

```sh
docker compose -f docker-compose.oracle.yml --profile quick-tunnel up -d --build
```

If the Quick Tunnel gets a new hostname after restart, update those URLs and the Google OAuth redirect URI, then rebuild/restart. Until the values match, do not use OAuth; a dynamic hostname is unsuitable for a dependable public launch.

### Stable hostname (requires a domain)

There is no stable free `workers.dev` URL for this Node Compose application. For a stable public URL, register a domain (the annual price depends on the registrar/TLD; this is the unavoidable recurring/annual cost unless you already own one), add it to Cloudflare DNS, and create a named Tunnel in the Cloudflare dashboard. Configure its public hostname to point to `http://gateway:8080`. The dashboard creates a proxied CNAME for `<hostname>` to `<tunnel-id>.cfargotunnel.com`; verify it is proxied and the DNS zone is active.

Copy the named Tunnel token directly into the VM's `.env` as `CLOUDFLARE_TUNNEL_TOKEN` (do not send it in chat), stop the Quick Tunnel, and start the named profile:

```sh
docker compose -f docker-compose.oracle.yml --profile quick-tunnel stop tunnel-quick
docker compose -f docker-compose.oracle.yml --profile named-tunnel up -d
```

Use the stable HTTPS hostname in `SITE_URL`, `WEB_ORIGIN`, and `GOOGLE_REDIRECT_URI`, then rebuild web/API as needed. The token authenticates the Tunnel; do not create a broad Cloudflare API token for this manual dashboard flow.

## 7. Google OAuth

1. In Google Cloud Console, create an OAuth client of type **Web application**. Add the deployed host as an authorized JavaScript origin and the exact `GOOGLE_REDIRECT_URI` as an authorized redirect URI.
2. Put the client ID and secret in the VM's `.env`; never put the client secret in `NEXT_PUBLIC_*` variables or source code.
3. Restart the API and verify the Google sign-in and callback round trip in step 10. For Quick Tunnels, a hostname change means updating Google's redirect URI again.

## 8. OCI Object Storage and real endpoint test

1. In OCI, record the tenancy's Object Storage namespace and region identifier (for example `us-phoenix-1`). Create a private bucket in that region, with public access disabled. Keep the bucket name available for `S3_BUCKET`. See Oracle's [S3 Compatibility API endpoint and addressing documentation](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm) if your tenancy/region displays a different endpoint pattern.
2. Create a dedicated OCI user and grant only the bucket/object permissions required by your OCI policy. Generate a **Customer Secret Key** for that user. Use its Access Key as `S3_ACCESS_KEY_ID` and its secret as `S3_SECRET_ACCESS_KEY`; this is not an OCI API signing key. OCI does not show the secret again after creation.
3. Set the path-style S3 endpoint exactly as OCI documents:

   ```text
   https://<namespace>.compat.objectstorage.<region>.oci.customer-oci.com
   ```

   Set `S3_REGION` to the exact OCI region identifier, `S3_BUCKET` to the private bucket, and both S3 key variables to the Customer Secret Key pair. This app's adapter uses AWS SDK for JavaScript v3, Signature Version 4, and path-style addressing (`forcePathStyle: true`), matching OCI's documented path-style API. The app streams files through its authenticated API and does not generate S3 presigned URLs.
4. Recreate the API container with the credentials and run the live adapter smoke test:

   ```sh
   docker compose -f docker-compose.oracle.yml up -d api
   docker compose -f docker-compose.oracle.yml exec api \
     npm run storage:smoke -w @fieldnotes/api
   ```

   The smoke test writes one random, application-encrypted test object, reads it back byte-for-byte, and deletes it. It fails if S3 is not configured or any operation fails. A passing result is the required real-provider test; a local mock test is not equivalent. Verify the object is gone from the OCI bucket afterward.
5. If it fails, preserve the exact non-secret error and check the endpoint namespace/region, bucket name and region, Customer Secret Key, IAM policy, bucket access, and OCI quota. Do not switch to a public bucket. If OCI is unusable, the same S3 adapter can target a private Cloudflare R2 bucket; set its documented S3 endpoint/region/keys and run the same smoke test. R2's free quota is limited and can change; check current pricing before use.

## 9. Health checks, rollback, and teardown

From the VM, inspect service health and the public Tunnel URL:

```sh
docker compose -f docker-compose.oracle.yml ps
docker compose -f docker-compose.oracle.yml logs --tail=100 api worker tunnel-quick
curl -fsS https://<current-host>/health
curl -fsS https://<current-host>/api/v1/public/sections
```

For a named Tunnel, replace `tunnel-quick` with `tunnel-named`. API health must be healthy and the public request must traverse Cloudflare before the deployment is considered reachable.

Before an application update, capture an encrypted PostgreSQL backup, record the current deployed Git commit, and test the new build. Roll back the application to the recorded code revision and rebuild. If the new release applied a schema migration, do not assume the old code can use the new schema: restore the verified pre-upgrade backup into a planned recovery database and follow a deliberate recovery procedure. Never delete the database volume as a rollback technique.

To stop the app while retaining persistent data:

```sh
docker compose -f docker-compose.oracle.yml --profile quick-tunnel down
```

For full teardown, first verify and copy backups and encryption keys off the VM; then remove the named Tunnel and DNS route in Cloudflare, delete the OCI bucket and credentials when its contents are no longer needed, and terminate the VM. `docker compose ... down --volumes` permanently deletes local PostgreSQL, Redis, and local-upload volumes. Run it only when you have deliberately decided to destroy that data. Confirm OCI's current billing/Always Free resource list after teardown.

## 10. Verification checklist (do not skip)

Run in this order; keep the output and date as deployment evidence:

1. **Tests:** `npm test`
2. **Typecheck:** `npm run typecheck`
3. **Production build:** `npm run build`
4. **Docker images:** `docker compose -f docker-compose.oracle.yml --profile quick-tunnel build`
5. **API health:** verify `docker compose ... ps` shows API/PostgreSQL/Redis healthy and `curl -fsS https://<host>/health` succeeds.
6. **Tunnel reachability:** `curl -fsS https://<host>/api/v1/public/sections` returns valid JSON from outside the VM.
7. **Google OAuth round trip:** use the deployed sign-in button; verify consent, exact callback, session cookie, and arrival in `/studio`. Test with the configured OAuth test user. This is unverified until real credentials are set.
8. **OCI file storage:** run `npm run storage:smoke -w @fieldnotes/api` inside the API container and confirm the random test object is deleted. This test cannot pass against OCI until real OCI credentials and a bucket are configured.
9. **Postgres recovery:** complete the encrypted dump and temporary-database restore drill in step 5; confirm expected tables/rows before dropping the temporary database.

`npm test`, typecheck, build, local Docker image build, local API health, and tunnel/OAuth/storage/backup checks must each be recorded separately. A passing local unit test does not prove an external service works.

## 11. First information/credential handoff

**First, send no secrets.** The initial action is to build and validate locally; this repository change prepares that deployment. When you are ready to provision Oracle, tell me only:

1. “Proceed with the OCI pilot” (or “local only”).
2. Your chosen OCI region and whether an Always Free A1 VM is available.
3. Whether you own a domain; if so, only its public hostname (never DNS/API credentials).
4. Which operating system/architecture you created and whether your Bastion SSH session works.

Do not send an SSH private key, passwords, OAuth secret, SMTP password, OCI Customer Secret Key, Cloudflare Tunnel token, or `.env` file in chat. Enter secrets directly into the provider console and the VM's mode-600 `.env`. If deployment from an assistant environment is later necessary, use an approved secure secret-management/remote-access flow; chat is not that flow.

After non-secret readiness, configure credentials in this order:

1. **OCI VM access** — you keep the SSH private key locally; share only the non-secret VM/region details and confirmation that Bastion access is working and SSH ingress is restricted to the Bastion source.
2. **Database/cache/application secrets** — generate them on the VM, never transmit them.
3. **OCI Object Storage** — namespace, region, bucket name, and endpoint are non-secret; the Customer Secret Key pair is secret and must go straight into `.env`.
4. **Google OAuth** — client ID is not a password but still keep deployment details private; client secret is secret. Set the redirect URI after choosing the final host.
5. **SMTP** — not required for this code because email sending/verification/reset are not implemented; do not send SMTP credentials until those flows exist.
6. **Cloudflare** — a Quick Tunnel needs no credentials. A named Tunnel needs a domain and its Tunnel token, which is secret; paste it directly into the VM. A Cloudflare API token is not needed for manual dashboard setup.

## 12. Current blockers for sensitive real-user data

- No OCI VM, bucket, account credentials, DNS, or Tunnel is provisioned here; consequently no cloud deployment or live OCI S3 test has been performed.
- Password email verification, password reset, and outbound email are absent. Production signup is disabled by default; only enable Google-verified signup for a deliberately controlled pilot, and leave password signup disabled.
- A passing OCI storage smoke test and a completed PostgreSQL restore drill are mandatory before uploads. The repository cannot perform either without your account resources.
- OCI free capacity, VM uptime, quotas, and Quick Tunnel hostnames are not guaranteed; no SLA or failover exists. A durable custom hostname requires a domain, which may have an annual cost.
- Uploads are buffered in API memory and are not malware-scanned. There is no per-user storage quota, high-availability database, tested off-host automated backup, incident-response process, or formal security/compliance certification.
- Application encryption and OCI encryption-at-rest do not make the deployment appropriate for sensitive investigative material by themselves. Do not upload such material until storage, access policy, backup restoration, key recovery, and threat-model reviews have passed.
