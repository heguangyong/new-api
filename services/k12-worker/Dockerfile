FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates chromium \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /worker

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server ./server
COPY codex_register ./codex_register
COPY LICENSE ./LICENSE

ENV HOST=0.0.0.0 \
    PORT=8796 \
    NODE_ENV=production \
    SENTINEL_BROWSER_PATH=/usr/bin/chromium

EXPOSE 8796
VOLUME ["/worker/data", "/worker/json"]

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8796/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["npm", "start"]
