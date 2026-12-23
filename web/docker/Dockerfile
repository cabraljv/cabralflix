# Cabralflix web: the browser app (web/) built with Vite and served by nginx, which also hands the
# app's API calls to Jellyfin and the homelab's Cabralflix APIs, so everything is one origin.
#   docker build -f web/docker/Dockerfile -t cabralflix-webapp .
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npm run web:build

FROM nginx:1.29-alpine
ENV JELLYFIN_UPSTREAM=http://jellyfin:8096 \
    STATUS_UPSTREAM=http://watcher:8000 \
    STORAGE_UPSTREAM=http://limpeza:8000
COPY web/docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/web/dist /usr/share/nginx/html
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q --spider http://127.0.0.1/healthz || exit 1
