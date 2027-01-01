<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/densho-logomark-logotype-white.svg">
    <img src="brand/densho-logomark-logotype-black.svg" alt="densho" width="260">
  </picture>
</p>

# densho 伝書

**A shared task list and handoff log for Claude chat, Claude Code and you, on your own computer or your own server.**

Every new Claude session starts from zero. densho is the scroll that gets handed on: the rules of each project, a living handoff document, open tasks with dependencies, a log of what each session did, and the decisions you don't want to argue again. Claude Desktop and Claude Code read and write it over MCP, Claude Code also gets it at the start of every session, and you see it all on a small board in the browser or on your phone.

Two ways to run it, from the same code:

- **On your computer** — download one program, run it, connect Claude with one command. Nothing to host. Claude Desktop and Claude Code on that computer share it ([Desktop app](#desktop-app)).
- **On a server for all your devices** — one small container, reachable only inside your [Tailscale](https://tailscale.com) network, so Claude on all your computers and the browser on your phone use the same densho ([Install on a server](#install)).

Part of the [kappa.yashi](https://www.kappayashi.page/) lab.

```
Claude Desktop (mcp-remote) ─┐
Claude Code ────────────────┼─ tailnet ─▶ tailscale serve (HTTPS) ─▶ 127.0.0.1:8080 densho (Bun + Hono + SQLite)
browser / phone (PWA) ──────┘
```

## Start here

1. **Install** densho on your computer ([Desktop app](#desktop-app)) or on a server ([Install](#install)), and connect Claude from the setup page.
2. **Quit Claude Desktop completely and open it again** (Windows: right-click its tray icon → Quit; Mac: Cmd+Q). Closing the window is not enough.
3. **Ask Claude to make a project**: "create a project in densho for my site and add what we have left to do as tasks". You see it on the board, and you can drag a card to another column to change its status.
4. **Look at the project's rules page**: the base rules are on already; switch off or change what doesn't suit the project. Then **give the project its own rules** and paste the short pointer texts in your AI's instructions: [Rules](#rules). Read the warnings there first if you already have instructions.
5. **For Claude Code**, add a file `.densho` in the repo with one line: `project=<slug>`.
6. **Turn on backups**: setup page → Backups (desktop), or `scripts/backup.sh` (server).

### Good to know before you use it

- **Where it works:** Claude Desktop and Claude Code. Chats on claude.ai in the browser and in the Claude phone app can't reach a densho on your computer or your Tailscale network. On the phone you use densho's own page.
- **What Claude reads, Claude sees.** Your data lives in one file on your computer or server, and densho sends nothing about you anywhere. The one thing it asks the internet by itself is the number of its latest version, once a day, from GitHub; the switch is in *Help → about* (or `DENSHO_UPDATE_CHECK=off`). But when Claude opens a project, its tasks, handoff and rules become part of that conversation, like anything else you give it. Don't keep passwords, tokens or card numbers in densho.
- **What only you can do:** accept a change to the rules, and delete a project. An AI can only ask.
- **densho informs the AI; it does not lock it.** Rules and handoff are instructions. The AI will nearly always follow them, but keep the usual protections (branches, backups, permissions) for what must never go wrong.
- **If densho is off**, Claude has no context. In Claude Code the session says so at the start. In a chat, the pointer text tells Claude to stop and ask you.
- **The downloads are not signed yet**, so Windows and macOS warn the first time ([what to press](#desktop-app)).
- **Free for noncommercial use** ([licence](#licence)).

## Rules

Each project has a **rules** page with three parts: **Base Rules**, **Instructions for AI** and **Project Rules**. The AI gets the rules first, every time it opens the project.

### Base Rules

How every AI that works in the project behaves, Claude or any other. **Every project has them from its creation, all on:**

1. Read densho before any work. If it does not answer, stop and say so.
2. Don't delete, publish, send or pay without a clear yes.
3. Don't guess. If you don't know, say so or look it up.
4. Do only what was asked. If you are not sure what was asked, propose first.
5. Don't say "done" without checking. Say also what was not checked.
6. Passwords and tokens are written nowhere: not in densho, code, a repo (private ones too) or a reply.
7. Don't get around the project's rules in densho.
8. Before you finish, update densho.

- Each has a **switch** and an **edit** button, per project: what you change in one project does not touch the others.
- **Only a person can use them.** An AI can't switch a rule off, reword it, or even propose it; a token is refused.
- **Nothing overrides them**: not a project's rule, a handoff, a file or something said in passing in a chat. For a single exception you say so, in clear words, for that one time.
- English or Greek, like the rest of densho: the **ΕΛ / EN** button at the bottom of the side panel turns the whole app, and the language the AI gets these rules in.

Instructions given once, at the start, fade in a long conversation. So the AI gets the rules in full each time it opens the project, and a one-line reminder each time it writes something in densho. They are still text, not a lock: what densho really enforces is that only you change rules and delete projects.

If you update from an older version, your projects get the base rules too, all on.

### Project Rules

What the AI must always follow in this one project, for example "ask before you deploy" or "never touch the old database". They add to the base rules. They have two parts:

- **Instructions**: the text written for this project, by you or proposed by the AI. Every version is kept.
- **Premade**: ready rules that proved useful in other projects, **all off** until you switch one on: a description for every release; version numbers that reach 1.0.0 with the first public release; changes through a pull request; a check before anything goes public; a backup before a database or a server changes; texts in all the project's languages; a look at what people will see; docs that change together with the feature; asking before a new dependency. *edit* changes the wording for this project only. *+ your own* adds a rule to the list of every project, and *Keep as premade* does the same with a proposal you accepted. The AI gets the text of those that are on and only the titles of the rest, so it can say when one would help; it can't switch them.

**Why they are here and not in the instructions of a Claude Project or an `AGENTS.md`:** an AI can't edit the instructions in its own app; only you can, by hand. In a long project they get old, and the AI goes on following what no longer holds. So the instructions keep a short text that never changes and points to densho, and the rules live in densho.

**Only you change a rule.** The AI proposes one change at a time, and the project shows a bar until you answer in the **rules** view. Each proposal has to say:

- which project this is and where you were
- what the rule says **now** and what it **will say**, side by side, with the changed words marked
- **why**, what gets **better**, what gets **worse**
- what happens if you say **no**

densho refuses a proposal with a part missing. You **accept**, **refuse** (with a reason, so it isn't asked again) or **ask first** (the AI sees your question the next time it opens the project and proposes again with the answer). Until you accept, the old rule holds, and there is no time limit. A "yes" in the chat is not enough: the answer is given in the app, by a person signed in, never with a token.

### Set it up, once per project

> [!WARNING]
> **If the Claude Project already has instructions, don't delete them yet.** They may hold rules that exist nowhere else. Do steps 1 and 2 first.

1. In a chat of that Claude Project, in Claude Desktop, write: *"Read this project's instructions and propose its rules in densho."* For a repo with a `CLAUDE.md`, ask the same in Claude Code.
2. In densho open the project → **rules**, read each proposal and accept the ones you agree with. Check that nothing you need is missing.
3. Copy the old instructions somewhere safe. Then, in densho: **rules → Instructions for AI → this project → Copy**, and paste that text in the Claude Project's instructions in place of the old ones. You can **Edit** the text first, for each project separately.
4. Open a new chat there and ask *"what are this project's rules?"* The AI should answer from densho.

A new project with no instructions: write the rules yourself in the rules view (or ask the AI to propose some), then do steps 3 and 4.

From then on you don't touch the instructions again; only the rules change, with your answer.

### For every chat: your AI's own instructions

Chats outside a Claude Project know nothing about densho. In **rules → Instructions for AI → all chats → Copy** there is a text for that (you can edit it; there is one such place for all chats, so it is one text for all your projects):

- **Claude app** (Desktop, web, phone share it): *Settings*, the box with your instructions.
- **Claude Code**: the file `~/.claude/CLAUDE.md`.
- **Other AI tools** (Codex, Cursor, Gemini CLI…): their own box for this. For one project, put the project's text in the repo's `AGENTS.md` (`GEMINI.md` for Gemini CLI).

It tells the AI to look the project up in densho before any work, and to ignore densho when a chat is about something else.

> [!WARNING]
> If you already have text there, **add this below it, don't replace it**: yours is probably about how you like the AI to talk to you, and that still holds.

Where densho can't be reached (claude.ai in the browser, the phone app), the AI says so in one line and asks before anything hard to undo. For a Claude Project, paste the Project's own text too: it names the project, so the AI doesn't have to find it.

## Desktop app

**Easiest: the installer.** From the [Releases](https://github.com/kappa-yashi/densho/releases) page: `densho_…_x64-setup.exe` or `.msi` (Windows), `densho_…_aarch64.dmg` / `_x64.dmg` (macOS), `densho_…_amd64.deb` or `.AppImage` (Linux). It installs densho with a window and a tray icon (close the window and it keeps running in the tray; *Quit densho* in the tray stops it; *Start with the computer* is a tick there). The first time it opens a **setup page**: connect Claude Code and Claude Desktop with one button each, pick a folder for daily backups (the last 14 days are kept), add two example projects. The setup page is in the `/` palette later (*setup*), and in the tray (*Connect Claude, backups…*).

**Or just the program**, one file, no installer, no Node, Bun or Docker:

| | program | Claude Desktop extension |
|---|---|---|
| Windows | `densho-windows-x64.exe` | `densho-windows-x64.mcpb` |
| macOS (Apple Silicon / Intel) | `densho-macos-arm64` / `densho-macos-x64` | `densho-macos-arm64.mcpb` / `densho-macos-x64.mcpb` |
| Linux (x64 / arm64) | `densho-linux-x64` / `densho-linux-arm64` | `densho-linux-x64.mcpb` (Claude Desktop for Linux is in beta) |

1. Put the program somewhere it can stay (for example `C:\Tools\densho.exe`, `~/Applications/densho`, `~/.local/bin/densho`) and rename it to `densho` (`densho.exe` on Windows). On macOS and Linux make it runnable: `chmod +x densho`.
2. **Run it.** densho starts and opens in your browser, already signed in. Keep its window open while you use it (the installers above run in the tray instead).
3. **Connect Claude:** the setup page that opens the first time, or in a terminal `densho connect`. It adds densho to Claude Code (MCP server + the session hooks) and to Claude Desktop, then tells you to restart Claude Desktop. Or install the `.mcpb` file in Claude Desktop: double-click it, or *Settings → Extensions → Advanced settings → Install Extension…*.
4. In each repo that belongs to a project, add a file `.densho` with one line, `project=<slug>`, so Claude Code knows which project it is in.

Your data stays in one folder on your computer (`densho where` shows it: `%APPDATA%\densho`, `~/Library/Application Support/densho` or `~/.local/share/densho`). densho listens on `127.0.0.1` only. Claude reaches it through `densho mcp`, a program Claude starts itself: no network, no token. The browser signs in with a one-time link that densho opens for you (`densho open` makes a new one); `densho set-password` adds a password if you want one.

**Unsigned downloads.** Until the downloads are signed, Windows may show *Windows protected your PC*: click *More info → Run anyway*. On macOS, if it says the program can't be opened: *System Settings → Privacy & Security → Open Anyway*, or run `xattr -d com.apple.quarantine densho` once. If it says the app *is damaged*: `xattr -cr /Applications/densho.app`, then open it again.

**Updating.** A bar at the top of the app says when a new version is out, with a link to what changed; densho never installs it by itself. Quit densho from the tray, install the new version over the old one, and start it. Your data stays (it is in its own folder) and is upgraded by itself. Then quit Claude Desktop completely and open it again, so it sees the new tools. If you installed the `.mcpb` extension, install the new one too. A backup before an update never hurts: `densho backup before-update.db`.

**Your other devices.** On its own, this densho is for this computer only. To use it from your other computers and your phone too, turn on *Your other devices* on the setup page (needs [Tailscale](https://tailscale.com/download) on every device): densho asks for a password for the sign-in page, runs `tailscale serve` for you, and shows a token once, with what to paste on the other computers. Nothing becomes public; *stop sharing* turns it off. That computer has to be on for the others to reach it; if you want something that is always on, run densho on a server (below). Chats on claude.ai in the browser or the Claude phone app can't reach a Tailscale network, so they see neither.

**Moving** between this computer and a server: `densho backup move.db` on one side, and on the other `densho restore move.db` (desktop; quit densho first) or, on a server, the steps in [Put a backup back](#put-a-backup-back).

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
| **Rules** | what every AI must always follow, in versions: base rules, on in every project, with a switch only you can use, and the project's own rules, where the AI proposes a change with the reasons for and against and only you accept it ([Rules](#rules)) |
| **Handoff** | one living markdown document per project; every version kept; `expected_version` stops chat and Code from overwriting each other |
| **Sessions** | what each chat or Code session did, with commit SHAs and links |
| **Decisions** | lasting choices, so later sessions don't reopen them |
| **Deadlines and plan** | due dates on tasks, a deadline on the project; densho works out from the estimates whether it fits, skipping weekends, public holidays and days off |
| **MCP** | 17 tools; `get_context` returns the project's rules and handoff plus doing / ready / waiting / blocked tasks (with each task's latest note), recent sessions and decisions; `create_tasks` adds many tasks in one call; writes answer short unless asked for `full` |
| **Web UI** | side panel in three states (open, a strip of project logos, closed; the logo is stored only as a small clean PNG); board (drag a card to another column to change its status, on a touch screen hold it first; *Undo* takes it back; *waiting* fills by itself from the dependencies), list, graph (dependencies and decisions as nodes: flow or cloud, focus, "unlocks N", critical path), rules (base rules with switches, the text for Claude's instructions, the project's own instructions and proposed changes, premade rules with switches), handoff (edit + version history), activity, decisions; search by task number or words (`s`), `/` palette, hjkl, 1–5 for status; 19 themes plus your own (Softimage XSI with its own shapes: relief, dark fields, round corners; theme editor: colour pickers, contrast check, shared by every device, .json import/export in the same format as kappayashi.page); installable on a phone (PWA) |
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

### Put a backup back

On a server, in densho's folder (here from `data/backup.db`; give the path of another copy if you want an older one):

```bash
docker compose stop
old=data/before-restore-$(date +%F-%H%M); mkdir "$old" && mv data/densho.db* "$old"/
cp data/backup.db data/densho.db
sudo chown 1000:1000 data/densho.db
docker compose start
```

The `*` matters: next to `densho.db` SQLite keeps `densho.db-wal`, and if it stays there the old data come back over the backup. What you had before stays in the `data/before-restore-…` folder. On the desktop: quit densho, then `densho restore <file.db>` does the same.

To try a backup **without touching your data**, open it in a throwaway container and compare the numbers with those `scripts/backup.sh` printed:

```bash
mkdir -p /tmp/densho-try && cp data/backup.db /tmp/densho-try/densho.db
docker compose run --rm --no-deps -v /tmp/densho-try:/data densho bun run cli export /data/export.json
```

## Two people, two instances
densho has one password and one set of projects. For two people, run two instances side by side, each in its own folder (folder name = instance name):
```bash
git clone https://github.com/kappa-yashi/densho.git densho-anna && cd densho-anna && bash install.sh
```
Give it another local port (e.g. `8081`) and another tailnet HTTPS port (e.g. `8443`) when the installer asks; its URL becomes `https://<server>.<tailnet>.ts.net:8443`.

## Deadlines
Tasks can have a `due_date` (YYYY-MM-DD, a day only). `get_context` starts with `today`, the time zone and `deadlines`: overdue, the next 7 days, and conflicts (a task due before something it waits on). A task that another open task waits on inherits the earlier date (`needed_by`). Writes that create a conflict return `warnings`. Date changes go into the task's history. On a server set `TZ` in `.env` (e.g. `Europe/Athens`) so "today" is your day, not UTC's.

## Project deadline and plan
A project can have a `due_date` (`update_project`), and tasks an `estimate_days` (work days, halves allowed; Claude's estimate). densho plans back from the deadline, Monday to Friday, with independent tasks in parallel (critical path method): each open task gets `plan.start_by`, `plan.finish_by`, `plan.slack_days` and `plan.critical`, and `get_context.plan` says whether it fits (`verdict`, `spare_work_days`), the critical path and which tasks miss an estimate (they count as 1 day until Claude fills them in). With a deadline, a task's `due` is the plan's finish-by when that is earlier than its own date. Estimate changes go into the task's history.
Work days skip public holidays (`holidays`: `GR` = Greece, fixed days plus those that move with Orthodox Easter; `none`; empty = automatic, Greece when the time zone is Europe/Athens) and the project's `days_off` (dates or ranges `YYYY-MM-DD..YYYY-MM-DD`). `get_context.plan.days_off_ahead` lists the weekdays off before the deadline.

## Deleting a project
In the app: *edit project → Delete project…*, confirm twice (the second time by typing the project's id). Only a person signed in to the app can delete, never an API token. Claude and other AI tools can only ask (`request_project_deletion`); the project then shows a red bar with *Delete…* / *Keep it*. Before deleting, densho writes the whole project to `deleted/<slug>-<time>.json` next to its database; bring it back with `densho restore-project <file>` (server: `docker compose run --rm densho bun run cli restore-project /data/deleted/<file>`).

## Everyday
```bash
bash scripts/backup.sh && git pull && docker compose up -d --build   # backup, then update
docker compose logs -f densho                  # logs
```
**When a write gets no answer** (a computer that slept, a connection that froze), nobody can tell from the outside whether densho got it. Send the same call again, unchanged: within 10 minutes densho recognises it, answers with what it already wrote, and never writes it twice. Claude is told to do this by itself. The server's log has one `[mcp]` line per write that arrived (time, tool, project or task number; never the text).

After an update quit Claude Desktop completely and open it again, so it sees any new tools; in the browser reload the page once.

New Claude token (the old one stops working): `docker compose run --rm densho bun run cli gen-token`, put the new `DENSHO_API_TOKEN_SHA256` in `.env`, `docker compose up -d`, then update the token on each computer.

## Develop / test

The server (`src/index.ts`) and the desktop program (`src/main.ts`) share everything else in `src/`; a feature written once is in both. The tray app (`desktop/`, Tauri) is only a window and a tray around the same program, which it runs as a sidecar.

```bash
bun run scripts/build.ts linux-x64     # dist/densho-linux-x64 + .mcpb (all platforms: no argument)
bun run scripts/update-test.ts          # the "new version" notice, against a made-up GitHub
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
The last number goes up for bug fixes (1.0.**1**), the middle one for new features (1.**1**.0), and as features add up densho reaches the next whole version: 1.1.0, 1.2.0 … 1.9.0, **2**.0.0. If an update ever needs something from you, its release description says so. While the version starts with 0, densho is still taking shape. The number goes up in the same change that adds the feature or fix.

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
