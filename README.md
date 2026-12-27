# Yopem Pomodoro

Plan tasks, run timed focus sessions, and review your progress. Guest
data stays in your browser. Signed-in users can sync across devices.

![Yopem Pomodoro preview](./preview.png)

## Features

### Focus and breaks

Switch between focus sessions, short breaks, and long breaks. Pause or
skip an interval when your schedule changes.

### Projects and reports

Group tasks by project, reuse templates, and review completed sessions
in reports.

## Tech Stack

- **Backend**: Laravel for Rust 0.4
- **Frontend**: Inertia.js v3, React, and TypeScript
- **UI**: Yopem UI and StyleX
- **Database**: PostgreSQL
- **Authentication**: Optional Yopem Accounts sign-in via OIDC
- **Build tools**: Cargo, Vite Plus, and pnpm

## Prerequisites

### For Local Development

- Git and the Rust toolchain in `rust-toolchain.toml`
- [Vite Plus](https://viteplus.dev/) and the Node.js and pnpm versions in `package.json`
- A dedicated PostgreSQL database

### For Docker Setup

- Docker Engine with Docker Compose

## Installation

### Local Development Setup

```sh
git clone https://github.com/yopem/pomodoro.git
cd pomodoro
```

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

Open `http://127.0.0.1:8004`. `SERVER_HOST` and `SERVER_PORT` control the
listener. Keep `APP_URL` equal to the browser origin.

### Docker Setup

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

## Environment Variables

Use `.env.example` as a template. Keep `.env` out of Git. Set `APP_URL`
to the browser origin, generate `APP_KEY` once, and check `DATABASE_URL`
before you run migrations.

### Sign in with Accounts

`AUTH_MODE=off` or unset enables guest use. Do not expose a private instance
with authentication off on an untrusted network. To require sign-in, set
`AUTH_MODE=true`, register the exact `/auth/callback` URL with Yopem Accounts,
and set `OIDC_CLIENTS_CLIENT_ID`,
`OIDC_CLIENTS_CLIENT_SECRET`, and `OIDC_REDIRECT_URI`.
Use HTTPS outside local development. The app uses OIDC and stores
sessions in PostgreSQL. It does not import accounts from other issuers.

## Usage

Select **Add task**, enter a task, and choose it for your next session.
Select **Start**. After the session, choose **Short break** or **Long break**.

## Starter Template

Shared Laravel Rust code comes from [yopem/starter](https://github.com/yopem/starter).
Follow its consumer sync and browser smoke test instructions when you change
shared code. Keep this app’s routes, data, and access rules local.

## Available Commands

| Command | Purpose |
| --- | --- |
| `vp run dev` | Start local development servers. |
| `vp run build:ssr` | Build browser and server assets. |
| `vp run ssr` | Start the internal rendering server. |
| `vp run check` | Check formatting and lint rules. |
| `vp run types:check` | Check TypeScript types. |

### Production

Set `APP_URL` to the public HTTPS origin at runtime.
Build browser and SSR assets with `pnpm run build:ssr`. Run `pnpm run ssr`
alongside the root `pomodoro` binary. The container starts both processes and
uses port `13714` for SSR; it does not expose that port. Set the public HTTPS
`APP_URL`, `APP_ENV=production`, and server secrets. Put a
reverse proxy in front of the app and trust only known proxies. Back up the
target database before deployment. The production container applies pending
migrations before it starts the app. If a migration fails, the container stops.
The image build does not connect to the database. For a release with more than
one replica, start one container first. Start the other replicas after the first
container is ready.

`compose.production.yaml` overrides the local Compose configuration; it still
uses its local PostgreSQL service and is not a production database deployment.
Review database hosting, secrets, TLS, backups, and network policy before use.

### Checks

Run `pnpm run types:check`, `pnpm exec vp fmt --check`, `pnpm exec vp lint`,
`cargo fmt --all -- --check`, and
`cargo clippy --all-targets --locked`. Git hooks check staged
snapshots for commits and pushed snapshots for pushes to `origin`. CI also
runs dependency audits, screen tests, React Doctor, and asset and image
builds. Use isolated services for integration tests.

## License

[GNU Affero General Public License v3.0 or later](LICENSE)
(`AGPL-3.0-or-later`).
