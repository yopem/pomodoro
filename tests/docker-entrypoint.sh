#!/bin/bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT

export PATH="$tmp:$PATH" COMMAND_LOG="$tmp/commands"
export APP_ENV=production APP_KEY=test-key

printf '%s\n' '#!/bin/bash' \
    'printf "%s\n" "pomodoro $*" >> "$COMMAND_LOG"' \
    'if [[ $* == "migrate --force" ]]; then exit "${MIGRATION_STATUS:-0}"; fi' > "$tmp/pomodoro"
printf '%s\n' '#!/bin/bash' 'exec sleep 60' > "$tmp/node"
chmod +x "$tmp/pomodoro" "$tmp/node"

bash "$root/docker-entrypoint.sh"
[[ $(<"$COMMAND_LOG") == $'pomodoro migrate --force\npomodoro ' ]]

: > "$COMMAND_LOG"
status=0
MIGRATION_STATUS=23 bash "$root/docker-entrypoint.sh" || status=$?
[[ $status == 23 && $(<"$COMMAND_LOG") == 'pomodoro migrate --force' ]]

: > "$COMMAND_LOG"
APP_ENV=local bash "$root/docker-entrypoint.sh"
[[ $(<"$COMMAND_LOG") == 'pomodoro ' ]]

: > "$COMMAND_LOG"
bash "$root/docker-entrypoint.sh" migrate:status
[[ $(<"$COMMAND_LOG") == 'pomodoro migrate:status' ]]

: > "$COMMAND_LOG"
if APP_KEY= bash "$root/docker-entrypoint.sh" >"$tmp/output" 2>&1; then
    exit 1
fi
[[ ! -s "$COMMAND_LOG" && $(<"$tmp/output") == 'Set APP_KEY before starting Pomodoro.' ]]
