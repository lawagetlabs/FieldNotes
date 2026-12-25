# FieldNotes

FieldNotes is an editorial publishing and investigative-research platform. It combines a public publication site and discovery tools with an authenticated workspace for drafting, organizing, and publishing reporting.

## Platform at a glance

| Area | Implementation |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript |
| API | Express 4, TypeScript, Zod validation |
| Persistence | PostgreSQL 16 and Prisma |
| Background work | Redis 7 and BullMQ worker |
| Private uploads | S3-compatible storage (Supabase Storage target), optional Azure Blob, or local development storage |
| Deployment target | Vercel web/API projects, Neon PostgreSQL, Upstash Redis, Supabase Storage, local Docker worker |

The repository is an npm workspace monorepo: `apps/web`, `apps/api`, and `apps/worker`. PostgreSQL migrations live in `apps/api/prisma/migrations`.

## Local development

Requirements: Node.js 20 or newer, npm, and Docker with Compose.

1. Install dependencies and create local configuration:

   ```sh
   npm run setup
   ```

   The setup command prepares the local `.env` file and required secrets. Do not commit `.env` or production credentials.

2. Start the integrated platform:

   ```sh
   docker compose up --build
   ```

   Compose starts PostgreSQL and Redis, applies Prisma migrations, and then starts the API, worker, and web application. Open `http://localhost:3000`; the API is available at `http://localhost:4000`.

For a source-watch workflow, start the infrastructure with `npm run dev:infra`, then run `npm run dev` in another terminal. `npm run db:generate` generates the Prisma client; `npm run db:migrate` applies checked-in migrations. Use the `.env.example` file as the configuration reference.

## Product areas

- **Public site:** homepage, discovery, editorial sections, topic archives, publication and author pages, and article pages.
- **Discovery:** public articles can be filtered by text, section, format, topic, publication, author, and publication date; results are paginated.
- **Editorial workspace:** authenticated dashboard, publication membership, investigations, article editing, classification, and publishing controls.
- **Feeds and indexing:** RSS, `robots.txt`, and paginated sitemap endpoints.
- **Private research:** investigation membership gates access to private research and uploads. Public article responses expose only explicitly supplied citation labels, notes, and URLs—not private source titles or URLs.

The editorial section and format values are defined by the API schema and mirrored in the web configuration. Topics are stored relationally rather than inferred from display text.

## API overview

The API is mounted at `/api/v1`; its health check is `GET /health`.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/v1/public/articles` | Paginated, filterable published article discovery |
| `GET /api/v1/public/articles/:publicationSlug/:articleSlug` | Published article detail and explicitly public references |
| `GET /api/v1/public/sections` | Editorial sections and published article counts |
| `GET /api/v1/public/topics` | Topics used by published articles |
| `GET /api/v1/public/topics/:slug` | Public topic metadata |
| `GET /api/v1/public/sitemap` | Paginated article data for sitemap generation |

Public article discovery accepts `q`, `section`, `format`, `topic`, `publication`, `author`, `since` (`7d`, `30d`, `365d`), `page`, and `pageSize`. Pagination is bounded by the API. Authenticated editorial and investigation routes are defined in `apps/api/src/routes`.

## Security and data handling

- Keep `JWT_SECRET` and `ENCRYPTION_KEY` unique, strong, and outside source control. Back up encryption keys securely: encrypted content cannot be recovered if its key is lost.
- Configure `SITE_URL`, `WEB_ORIGIN`, and `NEXT_PUBLIC_API_URL` for the deployed origins. Set OAuth credentials and redirect URI only when Google sign-in is configured.
- Production public signup and password signup are disabled by default. Do not enable password signup until email verification and password recovery are implemented; Google-only signup requires an explicit opt-in.
- Private uploads are served through authenticated API routes. Uploads are limited in size and checked against supported file signatures, but DOCX content is not parsed or malware-scanned.
- The default Compose database credentials and local secrets are for development only. Production needs managed secrets, access controls, backups, monitoring, and a deliberate storage-retention policy.
- Uploads are buffered in memory before storage; review this resource profile before increasing limits or accepting high-volume production traffic.
- This repository provides application and container build workflows, not a complete production deployment or compliance certification. Validate access policies, recovery procedures, OAuth configuration, and operational controls for the target environment.

## Quality checks

Run from the repository root:

```sh
npm test
npm run typecheck
npm run build
```

`npm test` runs API discovery, Google identity, signup-policy, and storage-adapter tests. The build compiles the API and worker and creates a production Next.js build.

## Production planning

The repository is not yet production-deployed. The requested Vercel + Neon + Upstash + Supabase plan and local worker setup are documented in the [deployment runbook](./docs/vercel-deploy.md); it includes an S3-compatible storage smoke test and a Neon backup/restore drill. The [production-readiness report](./docs/PRODUCTION_READINESS_REPORT.md) lists what remains unverified. This is a pilot, not an SLA/high-assurance setup; do not upload sensitive documents until the live storage test and restore drill pass.

## Current boundaries

FieldNotes currently supports structured editorial classification and article publishing. It does not provide a full-featured collaborative rich-text editor, live-reporting update stream, or malware-scanning pipeline. Review and test these requirements independently before representing them as available product capabilities.
