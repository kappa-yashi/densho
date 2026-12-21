# densho 伝書

**A shared task list and handoff log for Claude chat, Claude Code and you, on your own server.**

Every new Claude session starts from zero. densho is the scroll that gets handed on: a living handoff document per project, open tasks with dependencies, a log of what each session did, and the decisions you don't want to argue again. Claude Desktop and Claude Code read and write it over MCP, Claude Code also gets it at the start of every session, and you see it all on a small board in the browser or on your phone.

One SQLite file in one small container, reachable only inside your [Tailscale](https://tailscale.com) network. Part of the [kappa.yashi](https://www.kappayashi.page/) lab.

```
Claude Desktop (mcp-remote) ─┐
Claude Code ────────────────┼─ tailnet ─▶ tailscale serve (HTTPS) ─▶ 127.0.0.1:8080 densho (Bun + Hono + SQLite)
browser / phone (PWA) ──────┘
```

## What it does

| | |
|---|---|
| **Tasks** | status `todo / doing / blocked / done / dropped`, priority 0–3, tags, `depends_on` (cycles refused), who wrote it (`chat / code / me`), a note history |
| **Handoff** | one living markdown document per project; every version kept; `expected_version` stops chat and Code from overwriting each other |
| **Sessions** | what each chat or Code session did, with commit SHAs and links |
| **Decisions** | lasting choices, so later sessions don't reopen them |
| **MCP** | 13 tools; `get_context` returns the handoff plus doing / ready / waiting / blocked tasks (with each task's latest note), recent sessions and decisions; `create_tasks` adds many tasks in one call; writes answer short unless asked for `full` |
| **Web UI** | board, list, graph (dependencies and decisions as nodes: flow or cloud, focus, "unlocks N", critical path), handoff (edit + version history), activity, decisions; search by task number or words (`s`), `/` palette, hjkl, 1–5 for status; 19 themes; installable on a phone (PWA) |
| **Claude Code hooks** | project context added at session start; commits logged at session end (`hooks/`) |
| **Backups** | consistent snapshot + JSON export while running; copy to a USB stick or external disk with one command |

## Security

- **Nothing public.** The app listens on `127.0.0.1` only; `tailscale serve` exposes it to your tailnet with a real certificate. No port forwarding, no tunnel, no Funnel.
- Every endpoint needs auth: a bearer token for Claude Desktop, Claude Code and the hooks; an HttpOnly SameSite=Strict cookie for the web UI. (densho also contains an OAuth 2.1 server for claude.ai web connectors; on a tailnet-only server it is simply never used, since claude.ai cannot reach the tailnet.)
- One password, stored as an argon2id hash, rate-limited (5 failures per IP per 15 minutes, 20 overall). Tokens and UI sessions are stored only as SHA-256 hashes.
- Cookie writes need an `X-Densho` header (CSRF). Strict CSP: no inline script or style.

## Requirements

- An always-on Linux server (written for Debian 13; an old mini PC is plenty, densho uses about 150 MB of RAM), x86-64 with AVX2 for the default image.
- Docker Engine + compose plugin (from docker.com's apt repo).
- Tailscale on the server and on every computer and phone that uses densho, with **MagicDNS** and **HTTPS Certificates** turned on in the Tailscale admin console.

---

## Install

On the server:
```bash
cd /srv          # or wherever your apps live
git clone https://github.com/kappa-yashi/densho.git
cd densho
bash install.sh
```
The installer checks Tailscale and Docker, finds the server's tailnet name, asks for a password (twice), writes `.env` (mode 600), builds and starts densho on `127.0.0.1:8080`, offers to run `tailscale serve` for it, offers example data, and prints the Claude token **once**: save it in your password manager.

Without the installer:
```bash
cp .env.example .env                                   # fill in, then chmod 600 .env
docker compose run --rm densho bun run cli hash-password
docker compose run --rm densho bun run cli gen-token
mkdir -p data && sudo chown 1000:1000 data             # the container runs as uid 1000
docker compose up -d --build
sudo tailscale serve --bg --https=443 http://127.0.0.1:8080
```

### Connect
Each computer must be on the tailnet. `<url>` is your densho address, e.g. `https://my-server.tail1234.ts.net`.

- **Web UI / phone**: open `<url>/`, sign in with the password. On a phone: browser menu → *Add to Home screen*.
- **Claude Code** (once per computer, all repos):
  ```bash
  claude mcp add --transport http --scope user densho <url>/mcp --header "Authorization: Bearer <token>"
  ```
  Hooks that give Claude Code the project context automatically: `hooks/README.md`.
- **Claude Desktop** (needs Node on the computer): add to `claude_desktop_config.json` and restart Desktop (Quit from the tray icon, then open it again). On Windows the file is in `%APPDATA%\Claude\`, or, for the packaged (MSIX) install, in `%LOCALAPPDATA%\Claude-Data\claude_<id>\`; *Settings → Developer → Edit Config* opens the right one when the Developer section is shown. If the file already has settings, add `"mcpServers"` next to them instead of replacing the file:
  ```json
  {
    "mcpServers": {
      "densho": {
        "command": "cmd",
        "args": ["/c", "npx", "-y", "mcp-remote", "<url>/mcp", "--header", "Authorization:${DENSHO_AUTH}"],
        "env": { "DENSHO_AUTH": "Bearer <token>" }
      }
    }
  }
  ```
  On Linux / macOS use `"command": "npx"` and drop `"/c"`. Desktop's *Settings → Connectors* cannot be used: those connect from Anthropic's cloud, which can't see your tailnet. For the same reason the Claude web and phone apps don't get densho; use the web UI there.

## Your own starter data
Put a `seed/seed.json` (same format as `seed/example.json`, handoff files next to it) in the densho folder before `install.sh`, or import it later:
```bash
docker compose exec densho bun run cli import /app/seed/seed.json
```
Importing again only adds what is missing. `seed/seed.json` and `seed/handoffs/` are git-ignored.

**Groups.** A project can belong to a group, its umbrella: for example the Claude app Project it lives in. Set it in the seed (`"group": "My Group"`), in the UI (*groups* in the projects panel: move projects, make or rename groups; or *edit project*), or from Claude (`create_project` / `update_project`). The projects panel lists projects by group, and the graph can show one project, its whole group, or everything with a frame around each group.

## Backups
```bash
bash scripts/backup.sh                  # data/backup.db + data/export.json, safe while densho runs
bash scripts/backup.sh /media/usb       # the same, plus dated copies on a USB stick / external disk
```
- `backup.db` is a consistent SQLite copy (`VACUUM INTO`); `export.json` holds every project, task, note, handoff version, session and decision as plain JSON (no passwords or tokens).
- For nightly backups to a second disk, run `scripts/backup.sh` first in your backup job and back up `data/backup.db`, never the live `data/densho.db`.

Restore:
```bash
docker compose stop densho
cp /path/to/densho-YYYY-MM-DD_HHMM.db data/densho.db && rm -f data/densho.db-wal data/densho.db-shm
sudo chown 1000:1000 data/densho.db
docker compose start densho
```

## Two people, two instances
densho has one password and one set of projects. For two people, run two instances side by side, each in its own folder (folder name = instance name):
```bash
git clone https://github.com/kappa-yashi/densho.git densho-anna && cd densho-anna && bash install.sh
```
Give it another local port (e.g. `8081`) and another tailnet HTTPS port (e.g. `8443`) when the installer asks; its URL becomes `https://<server>.<tailnet>.ts.net:8443`.

## Everyday
```bash
git pull && docker compose up -d --build      # update
docker compose logs -f densho                  # logs
```
New Claude token (the old one stops working): `docker compose run --rm densho bun run cli gen-token`, put the new `DENSHO_API_TOKEN_SHA256` in `.env`, `docker compose up -d`, then update the token on each computer.

## Develop / test
```bash
bun install
HASH=$(bun -e "console.log(await Bun.password.hash('test-password-123'))")
DENSHO_PUBLIC_URL=http://localhost:8080 DENSHO_PASSWORD_HASH="$HASH" bun run dev
DENSHO_TEST_PASSWORD=test-password-123 bun run smoke        # auth + every MCP tool
# UI test (Playwright): import seed/example.json first, then
DENSHO_TEST_PASSWORD=test-password-123 node scripts/ui-test.mjs
```

## Licence
MIT. A kappa.yashi lab project.
