#!/usr/bin/env bash
# densho installer for a Tailscale-only Linux server (tested target: Debian 13).
# Run from the densho folder:  bash install.sh
# Nothing is published to the internet: the app listens on 127.0.0.1 and `tailscale serve` exposes it to the tailnet.
# Safe to re-run: it keeps an existing .env unless you choose to recreate it.
set -euo pipefail
cd "$(dirname "$0")"

c_ok=$'\e[32m'; c_warn=$'\e[33m'; c_err=$'\e[31m'; c_dim=$'\e[2m'; c_off=$'\e[0m'
say()  { printf '%s\n' "${c_ok}▸${c_off} $*"; }
warn() { printf '%s\n' "${c_warn}! $*${c_off}"; }
die()  { printf '%s\n' "${c_err}✗ $*${c_off}" >&2; exit 1; }
ask()  { local p="$1" d="${2:-}" v; read -r -p "$p${d:+ [$d]}: " v; printf '%s' "${v:-$d}"; }
confirm() { local v; read -r -p "$1 [y/N]: " v; [[ "$v" =~ ^[Yy] ]]; }

[[ "$(id -u)" -eq 0 ]] && die "Run as your normal user (the script uses sudo where needed)."
command -v sudo >/dev/null || die "sudo is required."

# Instance name = folder name (densho, densho-anna, …). Each folder is a separate densho.
INSTANCE="$(basename "$PWD" | tr 'A-Z' 'a-z' | tr -c 'a-z0-9-\n' '-')"
say "Instance: $INSTANCE"

# ---------- 1. machine ----------
grep -qw avx2 /proc/cpuinfo || warn "CPU has no AVX2: change the Dockerfile base image to oven/bun:1-slim-baseline."
command -v tailscale >/dev/null || die "Tailscale is not installed. Install it and join the tailnet first (https://tailscale.com/download/linux)."
tailscale status >/dev/null 2>&1 || die "Tailscale is installed but not connected (sudo tailscale up)."
command -v docker >/dev/null || die "Docker is not installed. Install Docker Engine + compose plugin from docker.com's apt repo first."
DOCKER=(docker)
if ! docker info >/dev/null 2>&1; then
  sudo docker info >/dev/null 2>&1 || die "Docker daemon is not running (sudo systemctl start docker)."
  DOCKER=(sudo docker)
  warn "Using sudo for docker (add yourself to the docker group to avoid it)."
fi
"${DOCKER[@]}" compose version >/dev/null 2>&1 || die "docker compose plugin missing (sudo apt install docker-compose-plugin)."
dc() { "${DOCKER[@]}" compose "$@"; }

# Machine name on the tailnet, e.g. my-server.tail1234.ts.net
TS_JSON="$(tailscale status --json 2>/dev/null || true)"
TS_NAME="$(awk '/"Self"/{s=1} s && /"DNSName"/{sub(/.*"DNSName": *"/,""); sub(/"[,]?[[:space:]]*$/,""); sub(/[.]$/,""); print; exit}' <<<"$TS_JSON")"

# ---------- 2. .env ----------
TOKEN_SHOWN=""
if [[ -f .env ]] && ! confirm "An .env already exists. Recreate it (new password + token)?"; then
  say "Keeping existing .env"
else
  [[ -f .env ]] && cp .env ".env.bak.$(date +%s)"
  : > .env
  say "Building the densho image (first time takes a minute)"
  dc build densho

  HOST_PORT=$(ask "Local port for this instance (127.0.0.1 only)" "8080")
  HTTPS_PORT=$(ask "Tailnet HTTPS port for this instance (443 = no port in the URL)" "443")
  if [[ "$HTTPS_PORT" == "443" ]]; then DEF_URL="https://${TS_NAME:-<machine>.<tailnet>.ts.net}"; else DEF_URL="https://${TS_NAME:-<machine>.<tailnet>.ts.net}:$HTTPS_PORT"; fi
  while :; do
    PUBLIC_URL=$(ask "Tailnet URL of this instance" "$DEF_URL")
    PUBLIC_URL=${PUBLIC_URL%/}
    [[ "$PUBLIC_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]] && break
    warn "Give the full https:// address, e.g. https://my-server.tail1234.ts.net"
  done

  while :; do
    read -r -s -p "densho password (min 12 chars, save it in your password manager): " PW; echo
    read -r -s -p "Repeat: " PW2; echo
    [[ "$PW" == "$PW2" ]] || { warn "Not the same, again."; continue; }
    (( ${#PW} >= 12 )) || { warn "Too short."; continue; }
    break
  done
  HASH_LINE=$(printf '%s\n' "$PW" | dc run --rm -T --no-deps densho bun run cli hash-password | grep '^DENSHO_PASSWORD_HASH=' || true)
  unset PW PW2
  [[ -n "$HASH_LINE" ]] || die "Could not hash the password."

  TOK_OUT=$(dc run --rm -T --no-deps densho bun run cli gen-token)
  API_TOKEN=$(printf '%s\n' "$TOK_OUT" | sed -n 's/^DENSHO_TOKEN=//p')
  SHA_LINE=$(printf '%s\n' "$TOK_OUT" | grep '^DENSHO_API_TOKEN_SHA256=' || true)
  [[ -n "$API_TOKEN" && -n "$SHA_LINE" ]] || die "Could not generate the Claude token."

  umask 077
  {
    echo "DENSHO_PUBLIC_URL=$PUBLIC_URL"
    echo "$HASH_LINE"
    echo "$SHA_LINE"
    echo "DENSHO_HOST_PORT=$HOST_PORT"
    echo "DENSHO_HTTPS_PORT=$HTTPS_PORT"
  } > .env
  chmod 600 .env
  TOKEN_SHOWN="$API_TOKEN"
  say ".env written (mode 600)"
fi

envget() { sed -n "s/^$1=//p" .env | head -1; }
PUBLIC_URL="$(envget DENSHO_PUBLIC_URL)"
HOST_PORT="$(envget DENSHO_HOST_PORT)"; HOST_PORT="${HOST_PORT:-8080}"
HTTPS_PORT="$(envget DENSHO_HTTPS_PORT)"; HTTPS_PORT="${HTTPS_PORT:-443}"

# ---------- 3. data folder (the container runs as uid 1000) ----------
mkdir -p data
if [[ "$(stat -c %u data)" != "1000" ]]; then
  sudo chown 1000:1000 data
  say "data/ handed to uid 1000 (the container user)"
fi

# ---------- 4. start ----------
dc up -d --build
say "Waiting for densho to become healthy"
st=""
for _ in $(seq 1 30); do
  st=$("${DOCKER[@]}" inspect -f '{{.State.Health.Status}}' "$(dc ps -q densho)" 2>/dev/null || true)
  [[ "$st" == "healthy" ]] && break
  sleep 2
done
[[ "$st" == "healthy" ]] && say "densho is healthy on 127.0.0.1:$HOST_PORT" || warn "Not healthy yet: docker compose logs densho"

# ---------- 5. tailscale serve ----------
echo
echo "${c_dim}Current tailscale serve config:${c_off}"
sudo tailscale serve status 2>/dev/null || true
SERVE_CMD="sudo tailscale serve --bg --https=$HTTPS_PORT http://127.0.0.1:$HOST_PORT"
if confirm "Publish densho to the tailnet now? ($SERVE_CMD)"; then
  $SERVE_CMD
  sleep 2
  if curl -fsS --max-time 10 "$PUBLIC_URL/health" >/dev/null; then say "Reachable on the tailnet: $PUBLIC_URL"
  else warn "Not reachable at $PUBLIC_URL yet. Check: MagicDNS and HTTPS certificates enabled in the Tailscale admin console."; fi
else
  echo "Later: $SERVE_CMD"
fi

# ---------- 6. starter data ----------
if [[ -f seed/seed.json ]]; then
  confirm "Import your starter data (seed/seed.json)?" && dc exec -T densho bun run cli import /app/seed/seed.json
elif confirm "Add two small example projects to try it out?"; then
  dc exec -T densho bun run cli import /app/seed/example.json
fi

# ---------- 7. next steps ----------
TOK="${TOKEN_SHOWN:-<your token>}"
cat <<EOF

${c_ok}Done.${c_off} Next (on each computer, which must be on the tailnet):

  Web UI / phone:   $PUBLIC_URL/   (densho password)

  Claude Code:
    claude mcp add --transport http --scope user densho $PUBLIC_URL/mcp --header "Authorization: Bearer $TOK"

  Claude Desktop (Windows, needs Node) → %APPDATA%\\Claude\\claude_desktop_config.json:
    "densho": { "command": "cmd", "args": ["/c","npx","-y","mcp-remote","$PUBLIC_URL/mcp","--header","Authorization:\${DENSHO_AUTH}"],
                "env": { "DENSHO_AUTH": "Bearer $TOK" } }

  Hooks: hooks/README.md     Backups: bash scripts/backup.sh [/media/usb]

EOF
if [[ -n "$TOKEN_SHOWN" ]]; then
  echo "${c_warn}Claude token (shown once, save it in your password manager now):${c_off}"
  echo "  $TOKEN_SHOWN"
fi
