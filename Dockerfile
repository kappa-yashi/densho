FROM oven/bun:1-slim
# time zone data, so TZ (e.g. Europe/Athens) sets the day deadlines are counted in
RUN apt-get update && apt-get install -y --no-install-recommends tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY src ./src
COPY ui ./ui
COPY seed ./seed
RUN mkdir -p /data && chown bun:bun /data
USER bun
ENV NODE_ENV=production DENSHO_DB=/data/densho.db DENSHO_PORT=8080
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "run", "src/index.ts"]
