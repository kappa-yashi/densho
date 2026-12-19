#!/usr/bin/env bash
# densho backup, run on the server from the densho folder.
#   bash scripts/backup.sh                 → data/backup.db + data/export.json (consistent, safe while running)
#   bash scripts/backup.sh /media/usb      → the same, plus dated copies in that folder (USB stick / external disk)
# The nightly restic job of the server picks up data/backup.db; restic never reads the live densho.db.
set -euo pipefail
cd "$(dirname "$0")/.."

dc() { if docker info >/dev/null 2>&1; then docker compose "$@"; else sudo docker compose "$@"; fi; }

dc exec -T densho bun run cli backup /data/backup.db
dc exec -T densho bun run cli export /data/export.json

target="${1:-}"
if [[ -n "$target" ]]; then
  [[ -d "$target" && -w "$target" ]] || { echo "✗ $target is not a writable folder (is the USB disk mounted?)" >&2; exit 1; }
  stamp="$(date +%Y-%m-%d_%H%M)"
  name="$(basename "$PWD")"
  cp data/backup.db "$target/$name-$stamp.db"
  cp data/export.json "$target/$name-$stamp.json"
  sync
  echo "copied to $target: $name-$stamp.db, $name-$stamp.json"
fi
