# =============================================================================
# Stage 1: Build Backend (TypeScript) & Frontend (Vite + React + Tailwind)
# =============================================================================
FROM node:22-slim AS builder

WORKDIR /app

# Install backend dependencies (including postinstall patch for yt-cast-receiver)
COPY package.json package-lock.json* ./
COPY scripts ./scripts
RUN npm install

# Install frontend dependencies
COPY web/package.json web/package-lock.json* ./web/
RUN npm --prefix web install

# Copy sources & build both backend and frontend
COPY tsconfig.json ./
COPY src ./src
COPY web ./web

RUN npm run build

# Prune devDependencies for minimal runtime image
RUN npm prune --omit=dev

# =============================================================================
# Stage 2: Minimal Runtime Image (Node.js + ffmpeg + python3 + yt-dlp)
# =============================================================================
FROM node:22-slim AS runtime

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    curl \
    ca-certificates \
  && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
  && chmod a+rx /usr/local/bin/yt-dlp \
  && apt-get clean \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy production artifacts
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/web/dist ./web/dist

# Persistent data volume (/data/config.json, /data/cookies.txt, /data/cast-store.json, /data/bin/yt-dlp)
RUN mkdir -p /data/bin
VOLUME ["/data"]

ENV NODE_ENV=production \
    NODE_OPTIONS="--max-old-space-size=192" \
    MALLOC_ARENA_MAX=2 \
    DATA_DIR=/data \
    PORT=9090 \
    LOG_LEVEL=info \
    TZ=Europe/Berlin

EXPOSE 9090 8008

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-9090}/api/health" > /dev/null || exit 1

CMD ["node", "dist/index.js"]
