FROM node:22-slim AS base

# Install pnpm
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV COREPACK_HOME="/usr/local/share/corepack"
RUN corepack enable

WORKDIR /app

# Copy workspace configuration
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY nx.json ./

# Copy Web app
COPY apps/web ./apps/web

# Install dependencies
RUN pnpm install --frozen-lockfile

# Build the Web app
WORKDIR /app
RUN pnpm exec nx run headlessx-web:build \
    && chown -R node:node /app/apps/web/.next "$COREPACK_HOME"

# Start the Web app
WORKDIR /app/apps/web
USER node
CMD ["pnpm", "start"]
