FROM node:22-slim AS node

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV UV_LINK_MODE=copy
ENV YT_ENGINE_TEMP_DIR=/app/tmp/yt-engine
ENV HEADLESSX_RUNTIME_USER_NAME=ytengine
ENV HEADLESSX_RUNTIME_HOME=/home/ytengine

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp only needs the node binary as its JS runtime. Copy it from the official
# node image (patched 22.x) instead of Debian's nodejs package, which lags behind.
COPY --from=node /usr/local/bin/node /usr/local/bin/node

RUN python -m pip install --no-cache-dir --upgrade pip uv

WORKDIR /app

COPY apps/yt-engine ./apps/yt-engine
COPY infra/docker/runtime-user.sh /usr/local/lib/headlessx/runtime-user.sh
COPY infra/docker/yt-engine-entrypoint.sh /usr/local/bin/headlessx-yt-engine-entrypoint

RUN useradd --system --create-home --home-dir /home/ytengine --shell /usr/sbin/nologin ytengine \
    && mkdir -p /app/tmp/yt-engine \
    && chown -R ytengine:ytengine /app/tmp/yt-engine \
    && chmod +x /usr/local/bin/headlessx-yt-engine-entrypoint \
    && uv pip install --system "./apps/yt-engine"

EXPOSE 8090

WORKDIR /app/apps/yt-engine

ENTRYPOINT ["/usr/local/bin/headlessx-yt-engine-entrypoint"]
CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8090"]
