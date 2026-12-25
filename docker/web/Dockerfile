# HRFlow web app: static files behind nginx, which also passes /api on to the API. Runs as an unprivileged user.
#   docker build -f docker/web/Dockerfile -t hrflow-web .
FROM node:24-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@12.29.0
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
# Fixed into the files at build time. Give MAP_TILE_ORIGIN below the same host.
ARG VITE_MAP_TILE_URL=
RUN pnpm install --frozen-lockfile --offline --filter hrflow --filter @hrflow/web... \
  && VITE_MAP_TILE_URL="${VITE_MAP_TILE_URL:-https://tile.openstreetmap.org/{z}/{x}/{y}.png}" pnpm --filter @hrflow/web exec vite build

FROM nginxinc/nginx-unprivileged:1.31-alpine
ENV API_UPSTREAM=api:3000 MAP_TILE_ORIGIN=https://tile.openstreetmap.org
COPY docker/web/*.template /etc/nginx/templates/
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
