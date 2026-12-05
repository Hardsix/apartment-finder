#!/bin/bash
# Started by the launch agent com.user.apartment-finder at login, and
# restarted by it if it exits. Brings up Postgres, then the API.
export PATH="$HOME/.nvm/versions/node/v22.11.0/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT" || exit 1
LOG="$ROOT/startup.log"

# Docker may still be starting right after login.
if ! docker info >/dev/null 2>&1; then
  open -ga Docker >/dev/null 2>&1
fi
for _ in $(seq 1 60); do
  docker info >/dev/null 2>&1 && break
  sleep 5
done

docker start apartment-finder-postgres-1 >> "$LOG" 2>&1 || exit 1
for _ in $(seq 1 30); do
  docker exec apartment-finder-postgres-1 pg_isready -U admin >/dev/null 2>&1 && break
  sleep 2
done

exec node dist/main >> "$LOG" 2>&1
