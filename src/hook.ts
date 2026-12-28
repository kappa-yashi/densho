// `densho hook start|end` — Claude Code hooks, written in TypeScript so they run the same on Windows, macOS and
// Linux (no bash, curl or Git Bash needed).
//   start → prints the project's densho context; Claude Code adds it to the session
//   end   → logs the session with the commits made during it (only if there were any)
// Which densho: if ~/.densho has DENSHO_URL and DENSHO_TOKEN, that server (e.g. a densho on a tailnet);
// otherwise the densho on this computer. Which project: a `.densho` file in the repo root, `project=<slug>`.
// Never fails the session (always exit 0), but a start without densho's context says so, to Claude and so to the person.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

function kv(file: string): Record<string, string> {
  try {
    return Object.fromEntries(readFileSync(file, "utf8").split(/\r?\n/).map((l) => /^\s*([A-Za-z_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean).map((m) => [m![1]!, m![2]!]));
  } catch { return {}; }
}
async function git(cwd: string, ...a: string[]): Promise<string> {
  try {
    const p = Bun.spawn(["git", "-C", cwd, ...a], { stdout: "pipe", stderr: "ignore" });
    const t = await new Response(p.stdout).text();
    return (await p.exited) === 0 ? t.trim() : "";
  } catch { return ""; }
}

const noContext = (project: string, problem: string) => `# densho: NOT LOADED for project ${project}

${problem}.
You do NOT have this project's rules, handoff or tasks. Before any work, tell the person exactly this, and ask whether to wait or go on without them. Do not fill the gap from memory or old documents.
`;

export async function runHook(mode: string) {
  try { await hook(mode); } catch { /* never break the session */ }
  process.exit(0);
}

async function hook(mode: string) {
  let input: any = {};
  try { input = JSON.parse(await Bun.stdin.text() || "{}"); } catch { /* no input */ }
  const cwd: string = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const project = (kv(join(cwd, ".densho")).project ?? "").replace(/\s/g, "");
  if (!project) return;
  const sid = String(input.session_id ?? "unknown").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || "unknown";
  const state = join(tmpdir(), `densho-${sid}.head`);

  const remote = kv(process.env.DENSHO_CONFIG ?? join(homedir(), ".densho"));
  const url = remote.DENSHO_URL?.replace(/\/+$/, ""), token = remote.DENSHO_TOKEN;
  const http = (path: string, init: RequestInit = {}) =>
    fetch(url + path, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(6000) });

  if (mode === "start") {
    const head = await git(cwd, "rev-parse", "HEAD");
    if (head) writeFileSync(state, head);
    if (url && token) {
      let problem = "";
      try {
        const r = await http(`/api/context/${encodeURIComponent(project)}?format=md`);
        if (r.ok) { process.stdout.write(await r.text()); return; }
        problem = r.status === 401 ? "the token in ~/.densho was refused" : r.status === 404 ? `densho has no project "${project}" (see the .densho file in this repo)` : `densho answered with error ${r.status}`;
      } catch { problem = "densho did not answer (is the server on, and is this computer on its network?)"; }
      process.stdout.write(noContext(project, problem));
    } else {
      try {
        const S = await import("./store");
        process.stdout.write(S.contextMarkdown(project));
      } catch (e: any) { process.stdout.write(noContext(project, e?.message ?? "densho's data could not be read")); }
    }
    return;
  }
  if (mode === "end") {
    let start = "";
    try { start = readFileSync(state, "utf8").trim(); rmSync(state, { force: true }); } catch { return; }
    if (!/^[0-9a-f]{7,64}$/.test(start)) return;
    const commits = await git(cwd, "log", "--format=%h %s", `${start}..HEAD`);
    if (!commits) return;
    const lines = commits.split("\n");
    const branch = await git(cwd, "rev-parse", "--abbrev-ref", "HEAD");
    const summary = `[auto] Claude Code session ended (${String(input.reason ?? "exit")}) on ${branch || "?"}, ${lines.length} commit(s):\n${commits}`;
    const refs = lines.map((l) => l.split(" ")[0]!);
    if (url && token) await http("/api/sessions", { method: "POST", body: JSON.stringify({ project, summary, refs, source: "code" }) });
    else { const S = await import("./store"); S.logSession(project, "code", summary, refs); }
  }
}
