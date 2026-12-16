# ── Backend Dockerfile ────────────────────────────────────────────────────────
# Node 22 LTS (Node 20 reached end-of-life in April 2026). Alpine 3.21 pinned for
# reproducible builds; apk upgrade patches OS CVEs.
FROM node:25-alpine3.21

# Upgrade all Alpine packages to latest patch versions (fixes OS-level CVEs)
# Install wget for the HEALTHCHECK — lighter than curl on Alpine
RUN apk upgrade --no-cache && \
    apk add --no-cache wget

WORKDIR /app

# Copy manifests first so Docker layer cache is reused when only source changes
COPY package*.json ./

# Install all dependencies (including devDeps for TypeScript compilation)
RUN npm ci

# Copy application source (node_modules excluded via .dockerignore)
COPY . .

# Compile TypeScript to dist/
RUN npm run build

# Remove dev dependencies after build, then the npm CLI itself: the container only runs
# `node dist/...`, and the npm bundled with the base image carries its own vulnerable
# dependencies (tar, cross-spawn, …) that the image scan in CI flags as CRITICAL.
# Run scripts with node directly, e.g. `node dist/scripts/preflight.js`.
RUN npm prune --omit=dev && \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Never bake .env into the image — secrets are injected at runtime via env_file
ENV NODE_ENV=production

# Drop root: the built-in 'node' user ships with every node:alpine image
USER node

EXPOSE 8000

# Health check using the existing /api/health endpoint
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:8000/api/health || exit 1

CMD ["node", "dist/server.js"]
