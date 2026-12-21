// Checks `densho mcp` (stdio) and `densho hook` against a fresh data folder.
// Usage: bun run scripts/stdio-smoke.ts [path-to-densho-binary]   (default: run from source)
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const bin = process.argv[2];
const cmd = bin ? [bin] : ["bun", join(import.meta.dir, "../src/main.ts")];
const home = mkdtempSync(join(tmpdir(), "densho-stdio-"));
const env = { ...process.env, DENSHO_HOME: home, DENSHO_CONFIG: join(home, "no-remote") };
let fails = 0;
const check = (name: string, ok: boolean, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " " + extra}`); if (!ok) fails++; };

async function session(lines: unknown[]) {
  const p = Bun.spawn([...cmd, "mcp"], { env, stdin: "pipe", stdout: "pipe", stderr: "pipe" });
  for (const l of lines) p.stdin.write((typeof l === "string" ? l : JSON.stringify(l)) + "\n"); // strings go raw
  p.stdin.end();
  const out = await new Response(p.stdout).text();
  await p.exited;
  return out.split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
const call = (id: number, name: string, args: unknown) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
const json = (r: any) => JSON.parse(r.result.content[0].text);

const res = await session([
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
  call(3, "create_project", { slug: "demo", name: "Demo", group: "Tests" }),
  call(4, "create_task", { project: "demo", title: "first", source: "code" }),
  call(5, "create_task", { project: "demo", title: "second", source: "code", depends_on: [1] }),
  call(6, "get_context", { project: "demo" }),
  "not json",
]);
const byId = (id: number) => res.find((r) => r.id === id);
check("initialize", byId(1)?.result?.serverInfo?.name === "densho", JSON.stringify(byId(1)));
check("notification gets no answer", res.length === 7, String(res.length)); // 6 calls + 1 parse error
check("tools/list: 13 tools", byId(2)?.result?.tools?.length === 13);
check("create_project with group", json(byId(3)).group === "Tests");
check("create_task", json(byId(4)).id === 1);
const ctx = json(byId(6));
check("get_context: ready + waiting", ctx.tasks.ready.length === 1 && ctx.tasks.waiting.length === 1, JSON.stringify(ctx.tasks).slice(0, 200));
check("bad line → parse error", res.some((r) => r.error?.code === -32700));

// a second process sees the same data
const again = await session([call(1, "list_projects", {})]);
check("data persists between runs", json(again[0]).some((p: any) => p.slug === "demo"));

// hook: context at start, nothing to log without commits
const repo = join(home, "repo"); mkdirSync(repo);
writeFileSync(join(repo, ".densho"), "project=demo\n");
const h = Bun.spawn([...cmd, "hook", "start"], { env: { ...env, CLAUDE_PROJECT_DIR: repo }, stdin: "pipe", stdout: "pipe" });
h.stdin.write(JSON.stringify({ session_id: "abc", cwd: repo })); h.stdin.end();
const md = await new Response(h.stdout).text();
check("hook start prints the context", md.includes("# densho context: demo") && (await h.exited) === 0, md.slice(0, 120));
const h2 = Bun.spawn([...cmd, "hook", "start"], { env: { ...env, CLAUDE_PROJECT_DIR: join(home) }, stdin: "pipe", stdout: "pipe" });
h2.stdin.end();
check("hook outside a densho repo: silent", (await new Response(h2.stdout).text()) === "" && (await h2.exited) === 0);

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
