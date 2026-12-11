# FallSense web app. Build context is ../web (see compose.yaml).
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci && npx prisma generate

# One-off jobs: migrations and the first-admin seed
FROM deps AS tools
COPY . .

FROM deps AS build
COPY . .
# NEXT_PUBLIC_* is fixed into the build. The other two are placeholders for the build only.
ARG NEXT_PUBLIC_APP_URL
RUN NEXT_PUBLIC_APP_URL="$NEXT_PUBLIC_APP_URL" \
    DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    BETTER_AUTH_SECRET="build-only-placeholder-not-used-at-runtime" \
    npm run build

FROM base AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
