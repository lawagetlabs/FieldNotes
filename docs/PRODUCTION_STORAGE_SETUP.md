# Private file storage setup

## Current behavior

Investigation attachments are stored under random UUID keys and served only through authenticated API routes that re-check source ownership/investigation membership. The API encrypts file bytes and original names with AES-256-GCM using `ENCRYPTION_KEY`, then stores encrypted bytes as opaque objects. Uploads are buffered in process memory (one file, 20 MB maximum), checked against a supported MIME set and basic signatures, and downloaded with `Cache-Control: private, no-store` and `nosniff`.

Storage backends currently supported:

1. S3-compatible object storage when all five `S3_*` settings are present (added for Cloudflare R2 / compatible endpoints).
2. Azure Blob Storage when `STORAGE_CONNECTION_STRING` is configured.
3. Local filesystem (`UPLOAD_DIR`) as a development fallback.

The S3 adapter has not been tested against a live R2 or OCI account in this workspace. A real private-bucket upload/read/delete test is a deployment gate. No backend issues signed/public download URLs. No antivirus scan, document-content parsing, object lifecycle/deletion workflow, or per-user upload quota is implemented.

## Recommended: private Cloudflare R2

R2 is S3-compatible and has no egress fee. Its current Standard free tier lists 10 GB-month, 1 million Class A operations, and 10 million Class B operations monthly. It does not provide a free cross-region backup by itself; keep independent backups.

1. Create a Cloudflare account and an R2 bucket in the intended account/location. Use a neutral private bucket name; no bucket name is assumed here.
2. Keep public access disabled. Do **not** enable an `r2.dev` public URL or public custom domain for investigative documents.
3. Create an R2 API token / S3 key with only object read/write permissions for this bucket. Do not use an account-wide administrator API token.
4. Use endpoint `https://<cloudflare-account-id>.r2.cloudflarestorage.com`, region `auto`, and the bucket name shown in the dashboard.
5. Set these server-side API variables:
   - `S3_ENDPOINT`
   - `S3_REGION=auto`
   - `S3_BUCKET`
   - `S3_ACCESS_KEY_ID`
   - `S3_SECRET_ACCESS_KEY`
6. Configure all five variables together. The API rejects partial S3 configuration and rejects configuring S3 and Azure Blob simultaneously.
7. Keep `ENCRYPTION_KEY` independent from object credentials. Store a protected recovery copy of the key; losing it makes existing encrypted records/objects unreadable.
8. Test upload, authorized download, unauthorized-user denial (404), object deletion, app restart, and failure cleanup on staging. Confirm bucket objects are opaque ciphertext and bucket access is not public.

An example endpoint shape is documented by Cloudflare; use the account-specific identifier from your dashboard, not a placeholder value.

## Oracle Cloud Object Storage alternative

OCI Object Storage documents an S3 Compatibility API. Its Always Free allowance currently lists 20 GB combined storage and 50,000 Object Storage API requests/month for an Always Free-only account (trial/paid accounts show a different split of free allowances). It is regional, private by default unless access policy changes it, and OCI encrypts stored objects at rest.

To evaluate OCI with the generic adapter:

1. In the chosen OCI **home region**, create a private bucket and an IAM policy/user with only the object permissions needed for that bucket.
2. Create an OCI Customer Secret Key for the IAM user. OCI states the secret cannot be retrieved after creation; record it securely once.
3. Use OCI's documented path-style compatibility endpoint:
   `https://<namespace>.compat.objectstorage.<region>.oci.customer-oci.com`
4. Set `S3_ENDPOINT` to that endpoint, `S3_REGION` to the exact OCI region identifier, `S3_BUCKET` to the bucket name, and the S3 access/secret values to the OCI Customer Secret Key pair.
5. Verify AWS Signature V4, path-style requests, upload, read and delete on a non-sensitive test object before selecting OCI for production. OCI S3 compatibility has service-specific differences; this repository has not verified them.
6. Keep the bucket private and use OCI IAM/policies, not public pre-authenticated requests, for this application.

OCI Oracle Autonomous Database is not required for Object Storage. Keep the application database as PostgreSQL.

## Data, retention, and recovery

- Separate private investigation documents from public website assets. Never put private documents in Next.js `public/`, a public bucket, CDN cache, or static site build.
- Private file reads remain mediated by `GET /api/v1/files/:fileId/content`; the app must authenticate the user and check source/investigation membership each time.
- Define retention and deletion rules with newsroom/legal stakeholders before enabling source uploads. Database row deletion currently does not automatically constitute a tested complete storage lifecycle.
- Configure object versioning/retention/backups only after documenting deletion obligations and key recovery. A versioned bucket does not replace an independent backup.
- Encrypt backups and keep them separately access-controlled. Test restoration and decryption with the active `ENCRYPTION_KEY`.
- Add malware scanning/content-disarm and quarantine before accepting unknown uploads. The current signature check is not antivirus and DOCX is not parsed.
- Consider streaming uploads/scanning rather than increasing the in-memory 20 MB cap. Limit concurrent uploads and watch API memory.
- Do not log original file names, source details, file contents, object keys, credentials, or private URLs.

## References

- [Cloudflare R2 S3 API](https://developers.cloudflare.com/r2/api/s3/)
- [Cloudflare R2 pricing and free tier](https://developers.cloudflare.com/r2/pricing/)
- [Oracle Object Storage S3 Compatibility API](https://docs.oracle.com/en-us/iaas/Content/Object/Tasks/s3compatibleapi.htm)
- [Oracle Object Storage overview/security](https://docs.oracle.com/en-us/iaas/Content/Object/Concepts/objectstorageoverview.htm)
- [Oracle Always Free object storage limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
