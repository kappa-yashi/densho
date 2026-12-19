#!/usr/bin/env bash
# densho hook for Claude Code (Linux, and Windows through Git Bash).
#   start → prints the project's densho context, which Claude Code adds to the session
#   end   → logs the session with the commits made during it (only if there were any)
# Needs: curl, git. Config: ~/.densho (DENSHO_URL=..., DENSHO_TOKEN=...).
# Project: a `.densho` file in the repo root with one line `project=<slug>`. No file → hook does nothing.
# Never fails the session: every error exits 0 silently.

mode="${1:-}"
input="$(cat 2>/dev/null || true)"

conf="${DENSHO_CONFIG:-$HOME/.densho}"
[ -f "$conf" ] || exit 0
DENSHO_URL="$(sed -n 's/^DENSHO_URL=//p' "$conf" | tr -d '\r' | head -1)"
DENSHO_TOKEN="$(sed -n 's/^DENSHO_TOKEN=//p' "$conf" | tr -d '\r' | head -1)"
[ -n "$DENSHO_URL" ] && [ -n "$DENSHO_TOKEN" ] || exit 0

dir="${CLAUDE_PROJECT_DIR:-$PWD}"
[ -f "$dir/.densho" ] || exit 0
project="$(sed -n 's/^project=//p' "$dir/.densho" | tr -d '\r[:space:]' | head -1)"
[ -n "$project" ] || exit 0

field() { printf '%s' "$input" | tr -d '\n' | sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p"; }
session_id="$(field session_id | tr -cd 'A-Za-z0-9_-')"
state="${TMPDIR:-/tmp}/densho-${session_id:-unknown}.head"
auth="Authorization: Bearer $DENSHO_TOKEN"

case "$mode" in
  start)
    git -C "$dir" rev-parse HEAD > "$state" 2>/dev/null || true
    curl -fsS --max-time 6 -H "$auth" "$DENSHO_URL/api/context/$project?format=md" 2>/dev/null || true
    ;;
  end)
    start_sha="$(cat "$state" 2>/dev/null)"
    rm -f "$state"
    [ -n "$start_sha" ] || exit 0
    commits="$(git -C "$dir" log --format='%h %s' "$start_sha..HEAD" 2>/dev/null)"
    [ -n "$commits" ] || exit 0
    n="$(printf '%s\n' "$commits" | wc -l | tr -d ' ')"
    branch="$(git -C "$dir" rev-parse --abbrev-ref HEAD 2>/dev/null)"
    reason="$(field reason)"
    esc() { sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\t/ /g' | awk 'BEGIN{ORS="\\n"}{print}' | sed 's/\\n$//'; }
    summary="$(printf '[auto] Claude Code session ended (%s) on %s, %s commit(s):\n%s' "${reason:-exit}" "${branch:-?}" "$n" "$commits" | esc)"
    refs="$(printf '%s\n' "$commits" | cut -d' ' -f1 | sed 's/.*/"&"/' | paste -sd, -)"
    payload="{\"project\":\"$project\",\"summary\":\"$summary\",\"refs\":[$refs],\"source\":\"code\"}"
    curl -fsS --max-time 6 -X POST -H "$auth" -H "Content-Type: application/json" \
      --data-binary "$payload" "$DENSHO_URL/api/sessions" >/dev/null 2>&1 || true
    ;;
esac
exit 0
