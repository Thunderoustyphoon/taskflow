# ── Build stage ──────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app

# Install dependencies first (cached layer unless package.json changes)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# Copy application source
COPY . .

# ── Runtime stage ─────────────────────────────────────────────────
FROM node:20-alpine AS runtime
WORKDIR /app

# Non-root user for security
RUN addgroup -S taskflow && adduser -S taskflow -G taskflow

# Copy installed deps + source from build stage
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app .

# Change ownership
RUN chown -R taskflow:taskflow /app
USER taskflow

# Health-check using the built-in /api/health endpoint
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:${PORT:-5000}/api/health || exit 1

EXPOSE ${PORT:-5000}

CMD ["node", "index.js"]
