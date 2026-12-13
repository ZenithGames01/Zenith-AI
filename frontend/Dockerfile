FROM node:24-bookworm-slim AS build
RUN --mount=type=bind,target=/source --mount=type=secret,id=proxy_ca \
    set -eu; \
    if [ -r /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    mkdir -p /build; \
    cp -r /source/frontend /build/frontend; \
    cd /build/frontend; \
    npm ci --strict-ssl=true --no-audit --no-fund; \
    npm run build; \
    mv dist /site; \
    cd /; \
    rm -rf /build /root/.npm

FROM nginxinc/nginx-unprivileged:1.28-alpine AS runtime
ENV ZENITH_HTTPS_HOST=localhost.invalid
USER 0
RUN install -d -m 0755 /etc/nginx/templates
COPY --chown=101:101 frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /site /usr/share/nginx/html
USER 101
EXPOSE 8080
