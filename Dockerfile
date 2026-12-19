ARG NODE_VERSION=24.24.0
FROM docker.io/library/node:${NODE_VERSION}-bookworm-slim AS frontend
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
ARG PUBLIC_ORIGIN
ARG PUBLIC_ANALYTICS_ENABLED
ARG PUBLIC_UMAMI_SCRIPT_URL
ARG PUBLIC_GA_MEASUREMENT_ID
ARG PUBLIC_UMAMI_WEBSITE_ID
RUN pnpm run build:ssr \
    && test -s public/build/manifest.json \
    && test -s bootstrap/ssr/app.js

FROM docker.io/library/rust:1.100.1-bookworm AS rust-build
WORKDIR /app
COPY Cargo.toml Cargo.lock rust-toolchain.toml build.rs ./
COPY src ./src
COPY database ./database
FROM rust-build AS rust-local
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/app/target,sharing=locked \
    cargo build --locked --bin pomodoro && install -D target/debug/pomodoro /out/pomodoro
FROM rust-build AS rust-production
RUN --mount=type=cache,target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,target=/app/target,sharing=locked \
    cargo build --locked --release --bin pomodoro && install -D target/release/pomodoro /out/pomodoro

FROM docker.io/library/node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=frontend /app/package.json ./
COPY --from=frontend /app/node_modules ./node_modules
COPY --from=frontend /app/public ./public
COPY --from=frontend /app/bootstrap/ssr ./bootstrap/ssr
COPY resources/views ./resources/views
COPY docker-entrypoint.sh /usr/local/bin/pomodoro-entrypoint
RUN chmod 755 /usr/local/bin/pomodoro-entrypoint \
    && mkdir -p storage/app storage/logs \
    && chown -R node:node storage
USER node
EXPOSE 8000
ENTRYPOINT ["pomodoro-entrypoint"]
FROM runtime AS local
COPY --from=rust-local /out/pomodoro /usr/local/bin/pomodoro
FROM runtime AS production
COPY --from=rust-production /out/pomodoro /usr/local/bin/pomodoro
