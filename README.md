# Pomodoro

A Laravel for Rust 0.4.0 and Inertia React focus timer with tasks, projects, templates, and reports. Guest data stays
in the browser. Signed-in users can sync data through PostgreSQL.

## Local setup

Use Rust from `rust-toolchain.toml`, Node.js and pnpm from `package.json`, and
an isolated PostgreSQL database. Run commands from the repository root.

```sh
cp -n .env.example .env
pnpm install --frozen-lockfile
pnpm exec lefthook install
```

Set `DATABASE_URL` in `.env` to an empty local PostgreSQL database. Confirm
its name and host before you run migrations. Generate `APP_KEY` only on first
setup. Keep secrets out of Git.

```sh
cargo run --locked -- key:generate
cargo run --locked -- migrate
pnpm run dev
```

Open `http://127.0.0.1:13001`. `SERVER_HOST` and `SERVER_PORT` control the
listener. Keep `APP_URL` and `PUBLIC_ORIGIN` equal to the browser origin.

### Yopem Accounts

`AUTH_MODE=off` or unset enables guest use. Do not expose a private instance
with authentication off on an untrusted network. To require sign-in, set
`AUTH_MODE=true`, register the exact `/auth/callback` URL with Yopem Accounts,
and set `TINYAUTH_OIDC_CLIENTS_POMODORO_CLIENTID`,
`TINYAUTH_OIDC_CLIENTS_POMODORO_CLIENTSECRET`, and `TINYAUTH_OIDC_REDIRECTURI`.
Use HTTPS outside local development. The app uses TinyAuth OIDC and stores
sessions in PostgreSQL. It does not import accounts from other issuers.

## Local Docker Compose

Set `APP_ENV=local`, `APP_KEY`, and `LOCAL_POSTGRES_PASSWORD` in `.env`. Use a
URL-safe database password. Compose sets the app database URL and binds the
app and database ports to loopback. Confirm ports and the database volume before
starting. Existing Compose volume data is retained.

```sh
docker compose build app
docker compose up -d --wait postgres
docker compose run --rm --no-deps app migrate
docker compose up -d --wait app
```

Startup does not run migrations. `docker compose down` stops services and keeps
the named database volume. Do not add `--volumes` unless data removal is
approved.

## Production

Set `PUBLIC_ORIGIN` to the public HTTPS origin before the build.
Build browser and SSR assets with `pnpm run build:ssr`. Run `pnpm run ssr`
alongside the root `pomodoro` binary. The container starts both processes and
uses port `13714` for SSR; it does not expose that port. Set the public HTTPS
`APP_URL` and `PUBLIC_ORIGIN`, `APP_ENV=production`, and server secrets. Put a
reverse proxy in front of the app and trust only known proxies. Apply database
migrations as a separate approved release step. Back up the target first.

`compose.production.yaml` overrides the local Compose configuration; it still
uses its local PostgreSQL service and is not a production database deployment.
Review database hosting, secrets, TLS, backups, and network policy before use.

## Checks

Run `pnpm run types:check`, `pnpm exec vp fmt --check`, `pnpm exec vp lint`,
`cargo fmt --all -- --check`, and
`cargo clippy --all-targets --locked`. Git hooks check staged
snapshots for commits and pushed snapshots for pushes to `origin`. CI also
runs dependency audits, screen tests, React Doctor, and asset and image
builds. Use isolated services for integration tests.

## License

See [LICENSE.md](LICENSE.md).
