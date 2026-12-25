FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci

FROM dependencies AS build
WORKDIR /app
COPY apps/worker apps/worker
RUN npm run build -w @fieldnotes/worker

FROM build AS production-dependencies
RUN npm prune --omit=dev --workspace=@fieldnotes/worker --include-workspace-root=false

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/worker/package.json apps/worker/package.json
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build /app/apps/worker/dist ./apps/worker/dist
USER node
CMD ["node", "apps/worker/dist/worker.js"]
