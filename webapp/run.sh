#!/usr/bin/env sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PORT="${PORT:-4173}"

mkdir -p "$ROOT/data/seed" "$ROOT/data/exports" "$ROOT/logs/run" "$ROOT/logs/front" "$ROOT/logs/backend" "$ROOT/logs/db"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 20+ is required."
  exit 1
fi

if [ ! -f "$ROOT/.env" ] && [ -f "$ROOT/.env.example" ]; then
  cp "$ROOT/.env.example" "$ROOT/.env"
fi

if [ ! -f "$ROOT/data/jobaplus.sqlite" ]; then
  : > "$ROOT/data/jobaplus.sqlite"
fi

if [ ! -f "$ROOT/data/local-store.json" ]; then
  cp "$ROOT/backend/src/data/local-store.seed.json" "$ROOT/data/local-store.json"
fi

node "$ROOT/backend/src/dev-preview-server.mjs" --port "$PORT" --root "$ROOT"

