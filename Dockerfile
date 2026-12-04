# The live system on a public host (Railway, Render or any host that builds a Dockerfile):
# the screens' server and the runner, started by scripts/orbit-host.js. See docs/orbit-runbook.md, "Public host".
FROM node:22-slim
# The public data sources are fetched with curl (src/orbit/sources.js).
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY . .
# Settings that are not secret. The key and the admin token are set in the host's settings, never here.
# DATA_DIR: mount a volume there to keep the campaign across deploys (without one, each deploy starts from deploy/seed).
# The box is open to visitors, behind the host's proxy, under its own caps; the money caps are lower than the laptop's.
ENV NODE_ENV=production \
    DATA_DIR=/data \
    ORBIT_PUBLIC_ASK=1 \
    TRUST_PROXY=1 \
    BUDGET_USD=4 \
    DAILY_BUDGET_USD=1.5 \
    RESERVE_USD=0.5 \
    ORBIT_MAX_ASKS=40 \
    PORT=8080
EXPOSE 8080
CMD ["node", "scripts/orbit-host.js"]
