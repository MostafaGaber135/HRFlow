# HRFlow API. Two images from one build, both run as an unprivileged user:
#   docker build -f docker/api/Dockerfile --target api     -t hrflow-api .
#   docker build -f docker/api/Dockerfile --target migrate -t hrflow-migrate .   (runs the migrations and exits)
FROM node:24-slim AS build
# Prisma looks for OpenSSL when it installs its migration engine.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
RUN npm install --global pnpm@12.29.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
# Generating the Prisma client needs an address to be set but never connects to it.
RUN DATABASE_URL=postgresql://build@localhost/none \
    pnpm install --frozen-lockfile --offline --filter hrflow --filter @hrflow/api... \
  && pnpm --filter @hrflow/api build \
  && pnpm --filter @hrflow/api --prod --legacy --ignore-scripts deploy /out

FROM build AS migrate
ENV NODE_ENV=production
USER node
WORKDIR /repo/apps/api
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:24-slim AS api
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.API_PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
