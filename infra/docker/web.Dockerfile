FROM oven/bun:1.4.5-slim AS build

WORKDIR /app

# Copy workspace configuration
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/cli/package.json ./packages/cli/
COPY packages/headfox-js/package.json ./packages/headfox-js/

# Install dependencies
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --filter headlessx-web

# Copy Web app
COPY apps/web ./apps/web

# Build the Web app
WORKDIR /app/apps/web
RUN bun run build \
    && rm -rf .next/cache

FROM oven/bun:1.4.5-slim AS base

WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/cli/package.json ./packages/cli/
COPY packages/headfox-js/package.json ./packages/headfox-js/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --filter headlessx-web

COPY apps/web ./apps/web
COPY --from=build --chown=bun:bun /app/apps/web/.next ./apps/web/.next

# Start the Web app
WORKDIR /app/apps/web
USER bun
CMD ["sh", "-c", "exec bun --bun next start -p \"${WEB_PORT:-34872}\""]
