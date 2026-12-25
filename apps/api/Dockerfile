FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
ENV DATABASE_URL=postgresql://fieldnotes:fieldnotes_local@localhost:5432/fieldnotes
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci

FROM dependencies AS build
WORKDIR /app
COPY apps/api apps/api
RUN npm run db:generate -w @fieldnotes/api && npm run build -w @fieldnotes/api

FROM build AS migration
CMD ["npm", "run", "db:migrate", "-w", "@fieldnotes/api"]

FROM build AS production-dependencies
RUN npm prune --omit=dev --workspace=@fieldnotes/api --include-workspace-root=false

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
RUN mkdir -p /app/apps/api/uploads && chown -R node:node /app/apps/api/uploads
USER node
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
