# Multi-stage image serving every micro-frontend from one nginx, one port per app (3000-3015).
# The final image holds only the built static files and nginx; no sources or node_modules.
# Assumptions:
# - Build context is this folder (ucp-frontend/).
# - `npm run build` (root package.json) builds shared-library, every mfe-* and shell-app into <workspace>/dist.
# - package-lock.json is excluded by .dockerignore (the committed one was generated on Windows), so
#   dependencies are resolved fresh with npm install, as in Dockerfile.mfe.
# - docker/nginx-frontend.conf is a copy of local-run/docker/nginx-frontend.conf: it proxies /api/ to a
#   host named api-gateway:8080 (Docker DNS at 127.0.0.11). Keep the two copies in step.
# - The remote URLs baked into the bundles point at http://localhost:300X.
FROM node:20-alpine AS build
WORKDIR /app
COPY . .
RUN npm install --no-audit --no-fund
RUN npm run build \
 && mkdir /out \
 && for w in shell-app mfe-*; do cp -r "$w/dist" "/out/$w"; done

FROM nginx:alpine
COPY docker/nginx-frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=build /out/ /usr/share/nginx/html/
EXPOSE 3000-3015
CMD ["nginx", "-g", "daemon off;"]
