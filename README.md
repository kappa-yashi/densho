<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/densho-logomark-logotype-white.svg">
    <img src="brand/densho-logomark-logotype-black.svg" alt="densho" width="260">
  </picture>
</p>

# densho 伝書

**A shared task list and handoff log for Claude chat, Claude Code and you, on your own computer or your own server.**

Every new Claude session starts from zero. densho is the scroll that gets handed on: a living handoff document per project, open tasks with dependencies, a log of what each session did, and the decisions you don't want to argue again. Claude Desktop and Claude Code read and write it over MCP, Claude Code also gets it at the start of every session, and you see it all on a small board in the browser or on your phone.

Two ways to run it, from the same code:

- **On your computer** — download one program, run it, connect Claude with one command. Nothing to host. Claude Desktop and Claude Code on that computer share it ([Desktop app](#desktop-app)).
- **On a server for all your devices** — one small container, reachable only inside your [Tailscale](https://tailscale.com) network, so Claude on all your computers and the browser on your phone use the same densho ([Install on a server](#install)).

Part of the [kappa.yashi](https://www.kappayashi.page/) lab.

```
Claude Desktop (mcp-remote) ─┐
Claude Code ────────────────┼─ tailnet ─▶ tailscale serve (HTTPS) ─▶ 127.0.0.1:8080 densho (Bun + Hono + SQLite)
browser / phone (PWA) ──────┘
```

## Desktop app

**Easiest: the installer.** From the [Releases](https://github.com/kappa-yashi/densho/releases) page: `densho_…_x64-setup.exe` or `.msi` (Windows), `densho_…_aarch64.dmg` / `_x64.dmg` (macOS), `densho_…_amd64.deb` or `.AppImage` (Linux). It installs densho with a window and a tray icon (close the window and it keeps running in the tray; *Quit densho* in the tray stops it; *Start with the computer* is a tick there). The first time it opens a **setup page**: connect Claude Code and Claude Desktop with one button each, pick a folder for daily backups (the last 14 days are kept), add two example projects. The setup page is in the `/` palette later (*setup*), and in the tray (*Connect Claude, backups…*).

**Or just the program**, one file, no installer, no Node, Bun or Docker:

| | program | Claude Desktop extension |
|---|---|---|
| Windows | `densho-windows-x64.exe` | `densho-windows-x64.mcpb` |
| macOS (Apple Silicon / Intel) | `densho-macos-arm64` / `densho-macos-x64` | `densho-macos-arm64.mcpb` / `densho-macos-x64.mcpb` |
| Linux (x64 / arm64) | `densho-linux-x64` / `densho-linux-arm64` | `densho-linux-x64.mcpb` (Claude Desktop for Linux is in beta) |

1. Put the program somewhere it can stay (for example `C:\Tools\densho.exe`, `~/Applications/densho`, `~/.local/bin/densho`) and rename it to `densho` (`densho.exe` on Windows). On macOS and Linux make it runnable: `chmod +x densho`.
2. **Run it.** densho starts and opens in your browser, already signed in. Keep its window open while you use it (a tray app comes later).
3. **Connect Claude:** the setup page that opens the first time, or in a terminal `densho connect`. It adds densho to Claude Code (MCP server + the session hooks) and to Claude Desktop, then tells you to restart Claude Desktop. Or install the `.mcpb` file in Claude Desktop: double-click it, or *Settings → Extensions → Advanced settings → Install Extension…*.
4. In each repo that belongs to a project, add a file `.densho` with one line, `project=<slug>`, so Claude Code knows which project it is in.

Your data stays in one folder on your computer (`densho where` shows it: `%APPDATA%\densho`, `~/Library/Application Support/densho` or `~/.local/share/densho`). densho listens on `127.0.0.1` only. Claude reaches it through `densho mcp`, a program Claude starts itself: no network, no token. The browser signs in with a one-time link that densho opens for you (`densho open` makes a new one); `densho set-password` adds a password if you want one.

**Unsigned downloads.** Until the downloads are signed, Windows may show *Windows protected your PC*: click *More info → Run anyway*. On macOS, if it says the program can't be opened: *System Settings → Privacy & Security → Open Anyway*, or run `xattr -d com.apple.quarantine densho` once.

**Your other devices.** On its own, this densho is for this computer only. To use it from your other computers and your phone too, turn on *Your other devices* on the setup page (needs [Tailscale](https://tailscale.com/download) on every device): densho asks for a password for the sign-in page, runs `tailscale serve` for you, and shows a token once, with what to paste on the other computers. Nothing becomes public; *stop sharing* turns it off. That computer has to be on for the others to reach it; if you want something that is always on, run densho on a server (below). Chats on claude.ai in the browser or the Claude phone app can't reach a Tailscale network, so they see neither.

**Moving** between this computer and a server: `densho backup move.db` on one side, and on the other `densho restore move.db` (desktop; quit densho first) or, on a server, `docker compose stop`, copy it to `data/densho.db`, `docker compose start`.

```
densho                 start and open in the browser      densho connect [code|desktop]  connect Claude
densho open            new sign-in link                   densho backup <file.db> | export <file.json>
densho mcp             MCP over stdio (Claude runs it)    densho import <seed.json>
densho hook start|end  Claude Code hooks                  densho where | set-password | version
```

`densho connect` never replaces a `densho` that points somewhere else (your server, say); add `--replace` if you want this computer's densho instead. A copy of each file it changes is kept next to it (`*.before-densho`).

## Other AI tools

densho is made for Claude, and that is where it does the most: Claude chat and Claude Code read and write it, and Claude Code gets each project's context and logs its commits by itself (hooks). Other tools that speak MCP can use the same densho too, under their own name: ChatGPT desktop / Codex, Cursor, Gemini CLI, VS Code (Copilot), Windsurf. Connect them from the setup page (*Other AI tools*), or with `densho connect codex|cursor|gemini|vscode|windsurf` (`densho connect others` does every one that is installed). They don't get the project context at session start by themselves, so put the densho note in the repo's `AGENTS.md` (`GEMINI.md` for Gemini CLI): `densho agents-md <slug>` prints it. Chats in ChatGPT on the web can't reach a local or Tailscale densho, the same as claude.ai in the browser.

## What it does

| | |
|---|---|
| **Tasks** | status `todo / doing / blocked / done / dropped`, priority 0–3, tags, `depends_on` (cycles refused), who wrote it (`chat / code / me`), a note history |
| **Handoff** | one living markdown document per project; every version kept; `expected_version` stops chat and Code from overwriting each other |
| **Sessions** | what each chat or Code session did, with commit SHAs and links |
| **Decisions** | lasting choices, so later sessions don't reopen them |
| **MCP** | 17 tools; `get_context` returns the project's rules and handoff plus doing / ready / waiting / blocked tasks (with each task's latest note), recent sessions and decisions; `create_tasks` adds many tasks in one call; writes answer short unless asked for `full` |
| **Web UI** | board, list, graph (dependencies and decisions as nodes: flow or cloud, focus, "unlocks N", critical path), handoff (edit + version history), activity, decisions; search by task number or words (`s`), `/` palette, hjkl, 1–5 for status; 19 themes plus your own (Softimage XSI with its own shapes: relief, dark fields, round corners; theme editor: colour pickers, contrast check, shared by every device, .json import/export in the same format as kappayashi.page); installable on a phone (PWA) |
| **Claude Code hooks** | project context added at session start; commits logged at session end (`densho connect code`, or `hooks/` for a server without the program) |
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

On a server, for every device (the [desktop app](#desktop-app) is simpler if one computer is enough).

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
- `backup.db` is a consistent SQLite copy (`VACUUM INTO`); `export.json` holds every project, task, note, handoff version, session, decision and rule as plain JSON (no passwords or tokens).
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

## Rules
Each project has its own rules: the standing instructions Claude follows there, in versions. `get_context` and the Claude Code hook give them first. Claude cannot change them: `propose_rule_change` sends one change at a time, with what the rule says now, what it would say, why, what gets better, what gets worse and what happens on a no. The project shows a bar until you accept, refuse or ask back in the **rules** view. Only a person signed in to the app can answer, never an API token.

A Claude Project's own instructions can't be edited by Claude, so they get old. The rules view has a short text to paste there once (*instructions for the Claude Project → Copy*) that sends Claude to densho. If densho does not answer at the start of a Claude Code session, the hook says so instead of staying silent.

## Deadlines
Tasks can have a `due_date` (YYYY-MM-DD, a day only). `get_context` starts with `today`, the time zone and `deadlines`: overdue, the next 7 days, and conflicts (a task due before something it waits on). A task that another open task waits on inherits the earlier date (`needed_by`). Writes that create a conflict return `warnings`. Date changes go into the task's history. On a server set `TZ` in `.env` (e.g. `Europe/Athens`) so "today" is your day, not UTC's.

## Project deadline and plan
A project can have a `due_date` (`update_project`), and tasks an `estimate_days` (work days, halves allowed; Claude's estimate). densho plans back from the deadline, Monday to Friday, with independent tasks in parallel (critical path method): each open task gets `plan.start_by`, `plan.finish_by`, `plan.slack_days` and `plan.critical`, and `get_context.plan` says whether it fits (`verdict`, `spare_work_days`), the critical path and which tasks miss an estimate (they count as 1 day until Claude fills them in). With a deadline, a task's `due` is the plan's finish-by when that is earlier than its own date. Estimate changes go into the task's history.
Work days skip public holidays (`holidays`: `GR` = Greece, fixed days plus those that move with Orthodox Easter; `none`; empty = automatic, Greece when the time zone is Europe/Athens) and the project's `days_off` (dates or ranges `YYYY-MM-DD..YYYY-MM-DD`). `get_context.plan.days_off_ahead` lists the weekdays off before the deadline.

## Deleting a project
In the app: *edit project → Delete project…*, confirm twice (the second time by typing the project's id). Only a person signed in to the app can delete, never an API token. Claude and other AI tools can only ask (`request_project_deletion`); the project then shows a red bar with *Delete…* / *Keep it*. Before deleting, densho writes the whole project to `deleted/<slug>-<time>.json` next to its database; bring it back with `densho restore-project <file>` (server: `docker compose run --rm densho bun run cli restore-project /data/deleted/<file>`).

## Everyday
```bash
git pull && docker compose up -d --build      # update
docker compose logs -f densho                  # logs
```
New Claude token (the old one stops working): `docker compose run --rm densho bun run cli gen-token`, put the new `DENSHO_API_TOKEN_SHA256` in `.env`, `docker compose up -d`, then update the token on each computer.

## Develop / test

The server (`src/index.ts`) and the desktop program (`src/main.ts`) share everything else in `src/`; a feature written once is in both. The tray app (`desktop/`, Tauri) is only a window and a tray around the same program, which it runs as a sidecar.

```bash
bun run scripts/build.ts linux-x64     # dist/densho-linux-x64 + .mcpb (all platforms: no argument)
bun run scripts/stdio-smoke.ts [binary] # MCP over stdio + hooks, from source or a built binary
cd desktop && npm ci && npm run build   # tray app installers for this machine (needs Rust; Linux: libwebkit2gtk-4.1-dev)
```
A tag `v*` runs `.github/workflows/release.yml`: tests, builds every platform, and makes a draft GitHub Release.

```bash
bun install
HASH=$(bun -e "console.log(await Bun.password.hash('test-password-123'))")
DENSHO_PUBLIC_URL=http://localhost:8080 DENSHO_PASSWORD_HASH="$HASH" bun run dev
DENSHO_TEST_PASSWORD=test-password-123 bun run smoke        # auth + every MCP tool
# UI test (Playwright): import seed/example.json first, then
DENSHO_TEST_PASSWORD=test-password-123 node scripts/ui-test.mjs
```

## Versions
densho uses MAJOR.MINOR.PATCH. PATCH (0.5.**2**): fixes only. MINOR (0.**6**.0): new features or database changes (migrations). MAJOR (**1**.0.0): when densho is stable, or a change breaks something older. While the version starts with 0, densho is still taking shape. The number goes up in the same change that adds the feature or fix.

## Licence

densho is made by **kappa.yashi**, a project of the [kappa.yashi](https://www.kappayashi.page/) underground fanzine.

Free to use, change and share for noncommercial purposes: [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) **with additional terms** (see [LICENSE.md](LICENSE.md)):

- **credit** — keep "densho by kappa.yashi" with a link to https://www.kappayashi.page/ where users see it;
- **no rebranding** — not under another name or brand, and not as your own work, without written permission;
- **share what you add** — a changed version you distribute is free for everyone, with its source, under the same terms;
- **no selling** — anything commercial needs a separate licence from kappa.yashi.

The densho logo (`brand/`: logomark, logotype, both) is kappa.yashi's and is not licensed for other uses (term 5).

The bundled font, JetBrains Mono (`ui/fonts/`), keeps its own licence: SIL Open Font License 1.1 (`ui/fonts/OFL.txt`).

**Ελληνικά:** ελεύθερο για μη εμπορική χρήση, αλλαγές και διανομή. Με αναφορά «densho by kappa.yashi» και link στο https://www.kappayashi.page/, χωρίς αλλαγή ονόματος ή brand και χωρίς να το παρουσιάζεις ως δικό σου χωρίς γραπτή άδεια, ό,τι προσθέτεις και διανέμεις μένει δωρεάν για όλους με τον κώδικά του και τους ίδιους όρους, και χωρίς πώληση. Ο πλήρης όρος είναι το [LICENSE.md](LICENSE.md).
