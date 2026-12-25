FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci

FROM dependencies AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ARG NEXT_PUBLIC_SOCIAL_LINKEDIN_URL=
ARG NEXT_PUBLIC_SOCIAL_X_URL=
ARG NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL=
ARG NEXT_PUBLIC_SOCIAL_FACEBOOK_URL=
ARG NEXT_PUBLIC_SOCIAL_YOUTUBE_URL=
ARG NEXT_PUBLIC_SOCIAL_GITHUB_URL=
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SOCIAL_LINKEDIN_URL=$NEXT_PUBLIC_SOCIAL_LINKEDIN_URL
ENV NEXT_PUBLIC_SOCIAL_X_URL=$NEXT_PUBLIC_SOCIAL_X_URL
ENV NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL=$NEXT_PUBLIC_SOCIAL_INSTAGRAM_URL
ENV NEXT_PUBLIC_SOCIAL_FACEBOOK_URL=$NEXT_PUBLIC_SOCIAL_FACEBOOK_URL
ENV NEXT_PUBLIC_SOCIAL_YOUTUBE_URL=$NEXT_PUBLIC_SOCIAL_YOUTUBE_URL
ENV NEXT_PUBLIC_SOCIAL_GITHUB_URL=$NEXT_PUBLIC_SOCIAL_GITHUB_URL
COPY apps/web apps/web
RUN npm run build -w @fieldnotes/web

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
