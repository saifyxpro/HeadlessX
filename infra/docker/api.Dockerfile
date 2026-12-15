FROM oven/bun:1.4.5-slim AS headfox-build

WORKDIR /app

# Copy workspace manifests first so dependency layers stay cached
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/cli/package.json ./packages/cli/
COPY packages/headfox-js/package.json ./packages/headfox-js/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --filter headfox-js --ignore-scripts

# Build the workspace headfox-js package the API links against
COPY packages/headfox-js ./packages/headfox-js
WORKDIR /app/packages/headfox-js
RUN bun run build

FROM oven/bun:1.4.5-slim AS base

ENV HEADFOX_JS_RELEASE_REPO="daijro/camoufox"
ENV HEADFOX_JS_RELEASE_TAG="v135.0.1-beta.24"

# Install required dependencies for Camoufox/Playwright, the managed display, and privilege dropping
RUN apt-get update && apt-get install -y \
    xvfb \
    x11vnc \
    websockify \
    openbox \
    x11-utils \
    xauth \
    libnss3 \
    libnspr4 \
    libatk1.0-0t64 \
    libatk-bridge2.0-0t64 \
    libgtk-3-0t64 \
    libcups2t64 \
    libdrm2 \
    libx11-xcb1 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2t64 \
    libpango-1.0-0 \
    libcairo2 \
    python3 \
    openssl \
    util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && command -v setpriv

ADD --checksum=sha256:b1003a11b6e6e8d8f7f5e5586daae7f8ca651d8aee0aa155ff9ac841c48f52c6 https://github.com/novnc/noVNC/archive/refs/tags/v1.7.0.tar.gz /tmp/novnc.tar.gz
RUN mkdir -p /usr/share/novnc \
    && tar -xzf /tmp/novnc.tar.gz -C /usr/share/novnc --strip-components=1 \
    && rm /tmp/novnc.tar.gz \
    && test -f /usr/share/novnc/vnc.html \
    && ! dpkg -s nodejs >/dev/null 2>&1

WORKDIR /app

# Copy workspace configuration
COPY package.json bun.lock bunfig.toml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY packages/cli/package.json ./packages/cli/
COPY packages/headfox-js/package.json ./packages/headfox-js/

# Install production dependencies for the API workspace
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --filter headlessx-api

COPY --from=headfox-build /app/packages/headfox-js/dist ./packages/headfox-js/dist
COPY packages/headfox-js/bin ./packages/headfox-js/bin

# Fetch into the runtime user's cache so the unprivileged process can launch it.
RUN HOME=/home/bun bun /app/packages/headfox-js/bin/headfox-js.mjs fetch \
    && chown -R bun:bun /home/bun

# Copy API app
COPY apps/api ./apps/api
COPY infra/docker/api-entrypoint.sh /usr/local/bin/headlessx-api-entrypoint
COPY infra/docker/worker-entrypoint.sh /usr/local/bin/headlessx-worker-entrypoint
COPY infra/docker/runtime-user.sh /usr/local/lib/headlessx/runtime-user.sh

# Generate Prisma Client
WORKDIR /app/apps/api
RUN bun --bun prisma generate

# Start the API
RUN chmod +x /usr/local/bin/headlessx-api-entrypoint /usr/local/bin/headlessx-worker-entrypoint \
    && mkdir -p /app/apps/api/data/browser-profile /app/apps/api/logs /tmp/.X11-unix \
    && chmod 1777 /tmp/.X11-unix \
    && chown -R bun:bun /app/apps/api/data /app/apps/api/logs

# The entrypoints start as root only to fix volume ownership, then drop to the bun user.
ENV HOME=/home/bun
CMD ["/usr/local/bin/headlessx-api-entrypoint"]
