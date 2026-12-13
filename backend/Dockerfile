FROM node:24-bookworm-slim AS build
RUN --mount=type=bind,target=/source --mount=type=secret,id=proxy_ca \
    set -eu; \
    if [ -r /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends python3 make g++; \
    mkdir -p /build /release; \
    cp -r /source/backend /source/config /build/; \
    cd /build/backend; \
    npm ci --strict-ssl=true --no-audit --no-fund; \
    npm run build; \
    npm prune --omit=dev --no-audit --no-fund; \
    mv package.json dist node_modules /release/; \
    cd /; \
    rm -rf /build /root/.npm /var/lib/apt/lists/*

FROM node:24-bookworm-slim AS runtime
WORKDIR /app/backend
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 DATABASE_PATH=/data/zenith.sqlite JWT_SECRET_FILE=/data/jwt-secret
RUN install -d -o node -g node -m 0700 /data
COPY --from=build --chown=node:node /release/ ./
USER node
EXPOSE 3001
CMD ["node", "dist/backend/src/index.js"]
