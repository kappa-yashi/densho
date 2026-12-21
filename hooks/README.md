# densho hooks for Claude Code

Two automatic things on every Claude Code session in a repo that has a `.densho` file:

- **SessionStart** → the project's densho context (handoff, doing / ready / blocked / waiting tasks, last sessions) is added to the session, so Claude starts already knowing where things stand.
- **SessionEnd** → if commits were made during the session, densho gets a session log with the commit SHAs and subjects. Claude's own `log_session` summary stays the real record; this is the safety net.

Works on Linux and on Windows (Claude Code runs hooks through Git Bash, which comes with Git for Windows). Needs `curl` and `git`, and the computer must be on the tailnet. When densho can't be reached (e.g. Tailscale is off), the hooks stay silent and the session starts normally.

**Easier, on any OS:** if the [densho program](../README.md#desktop-app) is on the PC, `densho connect code` installs hooks that run `densho hook start|end` — no bash, curl or Git Bash. They use the densho on that computer, or your server when `~/.densho` has `DENSHO_URL` and `DENSHO_TOKEN` (below). The script here is for PCs without the program.

## Install (once per PC)

1. Copy `densho-hook.sh` to `~/.claude/hooks/densho-hook.sh`.
   Windows (PowerShell):
   ```powershell
   mkdir $HOME\.claude\hooks -Force
   copy densho-hook.sh $HOME\.claude\hooks\
   ```
2. Create `~/.densho` (Windows: `C:\Users\<you>\.densho`) with two lines:
   ```
   DENSHO_URL=https://my-server.tail1234.ts.net
   DENSHO_TOKEN=<the Claude Code token from install.sh>
   ```
   Keep it private (Linux: `chmod 600 ~/.densho`).
3. Add the hooks to `~/.claude/settings.json` (merge with what is already there):
   ```json
   {
     "hooks": {
       "SessionStart": [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/densho-hook.sh start" }] }],
       "SessionEnd":   [{ "hooks": [{ "type": "command", "command": "bash ~/.claude/hooks/densho-hook.sh end" }] }]
     }
   }
   ```
4. Add the MCP server too, so Claude can update tasks itself:
   ```
   claude mcp add --transport http --scope user densho https://my-server.tail1234.ts.net/mcp --header "Authorization: Bearer <token>"
   ```

## Per repo

In the repo root, a file `.densho`:
```
project=my-site
```
and this block in the repo's `CLAUDE.md` (see `CLAUDE-snippet.md`). Repos without `.densho` are ignored.

**Repos that must not show densho** (another brand's repo, a client's repo): keep `.densho` local on each computer and out of git, without touching the repo's `.gitignore`:
```bash
echo "project=my-site" > .densho
echo ".densho" >> .git/info/exclude
```
`.git/info/exclude` works like `.gitignore` but is never committed. Put the densho rules in your user-level `~/.claude/CLAUDE.md` instead of the repo's `CLAUDE.md`, for the same reason.

## Check it works
Start `claude` in the repo: the first message context should begin with `# densho context: <project>`.
Make a commit, exit, then look at the project's **activity** view in the densho UI: an `[auto]` session entry with the commit.
