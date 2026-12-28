// `densho connect [code|desktop|all] [--replace]` — connect Claude on this computer to the local densho.
// Code:    `claude mcp add --scope user densho -- <densho> mcp`, plus the SessionStart / SessionEnd hooks in
//          ~/.claude/settings.json (merged; a copy of the old file is kept next to it).
// Desktop: adds "densho" to claude_desktop_config.json ("mcpServers"), in every config file found
//          (Windows keeps a different one for the Store / packaged app). The .mcpb extension does the same in one click.
// A "densho" that points somewhere else (e.g. your densho server) is left alone unless --replace is given.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const home = homedir();
const slash = (p: string) => (process.platform === "win32" ? p.replace(/\\/g, "/") : p);

// how to start this densho: the compiled binary alone, or `bun src/main.ts` when run from source
function self(exe: string): string[] {
  const entry = process.argv[1] ?? "";
  return /\.(ts|js)$/.test(entry) && !/\$bunfs|~BUN/.test(entry) ? [exe, entry] : [exe];
}
const isOurs = (cmd: unknown, args: unknown) =>
  typeof cmd === "string" && Array.isArray(args) && args[args.length - 1] === "mcp" && /densho|main\.ts/.test(`${cmd} ${args.join(" ")}`);

function readJson(file: string): any | null {
  if (!existsSync(file)) return {};
  try { const t = readFileSync(file, "utf8").trim(); return t ? JSON.parse(t) : {}; } catch { return null; }
}
function writeJson(file: string, data: unknown) {
  mkdirSync(dirname(file), { recursive: true });
  if (existsSync(file)) copyFileSync(file, `${file}.before-densho`);
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

let out: (s: string) => void = (s) => console.log(s);

// for the setup page: same work, the messages come back as text instead of being printed
export async function connectCapture(what: string, replace = false): Promise<string> {
  const lines: string[] = [], prev = out;
  out = (s) => lines.push(s);
  try { await connect(what, process.execPath, replace); } finally { out = prev; }
  return lines.join("\n");
}

export async function connect(what: string, exe: string, replace = process.argv.includes("--replace")) {
  const run = self(exe);
  // Claude first: "all" is Claude Code + Claude Desktop. Other AI tools are added by name.
  if (what === "all" || what === "code") await connectCode(run, replace);
  if (what === "all" || what === "desktop") connectDesktop(run, replace);
  if (what in OTHERS) connectOther(what as OtherTool, run, replace);
  if (what === "others") for (const t of Object.keys(OTHERS) as OtherTool[]) if (OTHERS[t].found()) connectOther(t, run, replace);
  if (!["all", "code", "desktop", "others", ...Object.keys(OTHERS)].includes(what)) {
    out(`Usage: densho connect [code|desktop] [--replace]   (Claude; no name = both)\n       densho connect ${Object.keys(OTHERS).join("|")}|others   (other AI tools)`);
    process.exitCode = 1;
  }
}

// ---------- other AI tools (extra; Claude stays first) ----------
// Each one reads MCP servers from its own settings file; densho adds itself there as a local (stdio) server.
// Their sessions don't get densho's context by themselves (that is a Claude Code hook): agentsSnippet() is the
// text for AGENTS.md / GEMINI.md that asks them to call get_context first.
type OtherTool = "codex" | "cursor" | "gemini" | "vscode" | "windsurf";
const appData = () => process.env.APPDATA || join(home, "AppData", "Roaming");
const vscodeUser = () => process.platform === "win32" ? join(appData(), "Code", "User") : process.platform === "darwin" ? join(home, "Library", "Application Support", "Code", "User") : join(process.env.XDG_CONFIG_HOME || join(home, ".config"), "Code", "User");
const OTHERS: Record<OtherTool, { label: string; file: () => string; found: () => boolean; kind: "json" | "toml"; key?: string }> = {
  codex: { label: "ChatGPT desktop / Codex", file: () => join(process.env.CODEX_HOME || join(home, ".codex"), "config.toml"), found: () => existsSync(process.env.CODEX_HOME || join(home, ".codex")), kind: "toml" },
  cursor: { label: "Cursor", file: () => join(home, ".cursor", "mcp.json"), found: () => existsSync(join(home, ".cursor")), kind: "json", key: "mcpServers" },
  gemini: { label: "Gemini CLI", file: () => join(home, ".gemini", "settings.json"), found: () => existsSync(join(home, ".gemini")), kind: "json", key: "mcpServers" },
  vscode: { label: "VS Code (Copilot)", file: () => join(vscodeUser(), "mcp.json"), found: () => existsSync(vscodeUser()), kind: "json", key: "servers" },
  windsurf: { label: "Windsurf", file: () => join(home, ".codeium", "windsurf", "mcp_config.json"), found: () => existsSync(join(home, ".codeium", "windsurf")), kind: "json", key: "mcpServers" },
};
export const otherTools = () => (Object.keys(OTHERS) as OtherTool[]).map((id) => ({ id, label: OTHERS[id].label }));

const tomlStr = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const TOML_HEAD = /^\[mcp_servers\.densho\]\s*$/m;
function tomlSection(text: string): { start: number; end: number; body: string } | null {
  const m = TOML_HEAD.exec(text);
  if (!m) return null;
  const rest = text.slice(m.index + m[0].length);
  const next = /^\[/m.exec(rest);
  const end = m.index + m[0].length + (next ? next.index : rest.length);
  return { start: m.index, end, body: text.slice(m.index, end) };
}

function otherState(t: OtherTool): "this" | "stale" | "other" | "none" {
  const o = OTHERS[t], f = o.file();
  if (!existsSync(f)) return "none";
  if (o.kind === "toml") {
    const sec = tomlSection(readFileSync(f, "utf8"));
    if (!sec) return "none";
    const cmd = /^command\s*=\s*"((?:[^"\\]|\\.)*)"/m.exec(sec.body)?.[1]?.replace(/\\(.)/g, "$1") ?? "";
    const args = /^args\s*=\s*\[(.*)\]/m.exec(sec.body)?.[1] ?? "";
    return which(cmd, args.includes('"mcp"') ? [...(args.includes("main.ts") ? ["main.ts"] : []), "mcp"] : []);
  }
  const c = readJson(f), cur = c?.[o.key!]?.densho;
  return cur ? which(cur.command, cur.args) : "none";
}

function connectOther(t: OtherTool, run: string[], replace: boolean) {
  const o = OTHERS[t], f = o.file();
  out(`${o.label}:`);
  if (!o.found()) { out(`  not found on this computer (looked for ${dirname(f)}).`); return; }
  const st = otherState(t);
  if (st === "other" && !replace) { out(`  ${f}\n    already has a "densho" that points somewhere else. Left it as it is (add --replace to use this computer's densho).`); return; }
  if (o.kind === "toml") {
    const text = existsSync(f) ? readFileSync(f, "utf8") : "";
    const block = `[mcp_servers.densho]\ncommand = ${tomlStr(run[0]!)}\nargs = [${[...run.slice(1), "mcp"].map(tomlStr).join(", ")}]\n`;
    const sec = tomlSection(text);
    const next = sec ? text.slice(0, sec.start) + block + "\n" + text.slice(sec.end).replace(/^\n+/, "") : (text && !text.endsWith("\n") ? text + "\n\n" : text ? text + "\n" : "") + block;
    mkdirSync(dirname(f), { recursive: true });
    if (existsSync(f)) copyFileSync(f, `${f}.before-densho`);
    writeFileSync(f, next);
  } else {
    const c = readJson(f);
    if (c === null) { out(`  ✗ ${f} is not valid JSON, so it was not changed.`); return; }
    c[o.key!] ??= {};
    c[o.key!].densho = t === "vscode" ? { type: "stdio", command: run[0], args: [...run.slice(1), "mcp"] } : { command: run[0], args: [...run.slice(1), "mcp"] };
    writeJson(f, c);
  }
  out(`  ✓ ${f}\n    Restart ${o.label}. Add the densho note to the repo's ${t === "gemini" ? "GEMINI.md" : "AGENTS.md"} so it reads the project first: densho agents-md <slug>`);
}

/** Text for AGENTS.md (Codex, Cursor, Copilot, Windsurf…) or GEMINI.md: the other tools' stand-in for Claude Code's hooks. */
export const agentsSnippet = (project = "<slug>") => `## densho

This repo's tasks, decisions and handoff live in densho (MCP server "densho"), shared with Claude chat and Claude Code.
- At the start of a session call \`get_context\` with project \`${project}\` and follow its rules and handoff.
- The rules change only through \`propose_rule_change\`; the person accepts it in the densho app. If densho does not answer, say so and ask before you go on.
- Record new work with \`create_task\`, change status with \`update_task\` (with a short note), and before you stop call \`log_session\` (2–6 lines, commit SHAs in refs).
- Always pass \`source\` as the name of this tool in lowercase (for example \`codex\`, \`cursor\`, \`gemini\`, \`copilot\`).
`;

// ---------- Claude Code ----------
async function connectCode(run: string[], replace: boolean) {
  out("Claude Code:");
  const claude = Bun.which("claude");
  const addArgs = ["mcp", "add", "--scope", "user", "densho", "--", ...run, "mcp"];
  if (!claude) {
    // no `claude` command (e.g. Claude Code only inside the Claude app): write the user-scope server ourselves,
    // in ~/.claude.json "mcpServers", where `claude mcp add --scope user` keeps it
    const file = join(home, ".claude.json");
    const c = readJson(file);
    if (c === null) out(`  ✗ ${file} is not valid JSON, so it was not changed.`);
    else {
      c.mcpServers ??= {};
      const cur = c.mcpServers.densho;
      if (cur && !isOurs(cur.command, cur.args) && !replace) {
        out("  Claude Code already has an MCP server called \"densho\" that points somewhere else (your densho server?). Left it as it is.\n  To use this computer's densho instead: densho connect code --replace");
      } else {
        c.mcpServers.densho = { type: "stdio", command: run[0], args: [...run.slice(1), "mcp"], env: {} };
        writeJson(file, c);
        out(`  ✓ MCP server "densho" added to ${file} (all projects).`);
      }
    }
  } else {
    const sh = async (a: string[]) => { const p = Bun.spawn([claude, ...a], { stdout: "pipe", stderr: "pipe" }); const o = (await new Response(p.stdout).text()) + (await new Response(p.stderr).text()); return { ok: (await p.exited) === 0, o }; };
    const cur = await sh(["mcp", "get", "densho"]);
    const ours = cur.ok && /densho(\.exe)?["']?\s.*\bmcp\b|main\.ts.*\bmcp\b/.test(cur.o) && !/https?:\/\//.test(cur.o);
    if (cur.ok && !ours && !replace) {
      out("  Claude Code already has an MCP server called \"densho\" that points somewhere else (your densho server?). Left it as it is.\n  To use this computer's densho instead: densho connect code --replace");
    } else {
      if (cur.ok) await sh(["mcp", "remove", "--scope", "user", "densho"]);
      const r = await sh(addArgs);
      out(r.ok ? "  ✓ MCP server \"densho\" added (all projects)." : `  ✗ claude mcp add failed:\n${r.o.trim().replace(/^/gm, "    ")}`);
    }
  }
  // hooks
  const file = join(home, ".claude", "settings.json");
  const s = readJson(file);
  if (s === null) { out(`  ✗ ${file} is not valid JSON, so it was not changed. Fix it and run \`densho connect code\` again.`); return; }
  s.hooks ??= {};
  const q = (p: string) => (/\s/.test(p) ? `"${slash(p)}"` : slash(p));
  const command = (m: string) => `${run.map(q).join(" ")} hook ${m}`;
  for (const [event, m] of [["SessionStart", "start"], ["SessionEnd", "end"]] as const) {
    const list: any[] = Array.isArray(s.hooks[event]) ? s.hooks[event] : [];
    // drop older densho hooks (the bash script or a previous install), keep everything else
    const kept = list.map((e) => ({ ...e, hooks: (e.hooks ?? []).filter((x: any) => !/densho(-hook\.sh|\.exe)?\b.*\b(start|end)\b|densho hook/.test(String(x.command ?? ""))) }))
      .filter((e) => e.hooks.length);
    kept.push({ hooks: [{ type: "command", command: command(m) }] });
    s.hooks[event] = kept;
  }
  writeJson(file, s);
  out(`  ✓ hooks added to ${file}\n    In each repo that belongs to a densho project, add a file .densho with one line: project=<slug>`);
}

// ---------- Claude Desktop ----------
function desktopConfigs(): { found: string[]; main: string } {
  const found: string[] = [];
  const add = (f: string) => { if (existsSync(dirname(f)) && !found.includes(f)) found.push(f); };
  let main: string;
  if (process.platform === "win32") {
    const appdata = process.env.APPDATA || join(home, "AppData", "Roaming"), lad = process.env.LOCALAPPDATA || join(home, "AppData", "Local");
    main = join(appdata, "Claude", "claude_desktop_config.json");
    add(main);
    // packaged installs keep their own copy
    for (const [root, sub] of [[join(lad, "Claude-Data"), ""], [join(lad, "Packages"), join("LocalCache", "Roaming", "Claude")]] as const) {
      try { for (const d of readdirSync(root)) if (/^claude/i.test(d)) add(join(root, d, sub, "claude_desktop_config.json")); } catch { /* not there */ }
    }
  } else if (process.platform === "darwin") {
    main = join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
    add(main);
  } else {
    main = join(process.env.XDG_CONFIG_HOME || join(home, ".config"), "Claude", "claude_desktop_config.json");
    add(main);
  }
  return { found, main };
}

function connectDesktop(run: string[], replace: boolean) {
  out("Claude Desktop:");
  const { found, main } = desktopConfigs();
  if (!found.length) {
    out(`  Claude Desktop was not found on this computer (looked for ${main}).\n  If it is installed, open it once and run \`densho connect desktop\` again, or install densho.mcpb.`);
    return;
  }
  let changed = 0;
  for (const file of found) {
    const c = readJson(file);
    if (c === null) { out(`  ✗ ${file} is not valid JSON, so it was not changed.`); continue; }
    c.mcpServers ??= {};
    const cur = c.mcpServers.densho;
    if (cur && !isOurs(cur.command, cur.args) && !replace) {
      out(`  ${file}\n    already has a "densho" that points somewhere else (your densho server?). Left it as it is.\n    To use this computer's densho instead: densho connect desktop --replace`);
      continue;
    }
    c.mcpServers.densho = { command: run[0], args: [...run.slice(1), "mcp"] };
    writeJson(file, c);
    changed++;
    out(`  ✓ ${file}`);
  }
  if (changed) out("  Quit Claude Desktop completely (tray / menu bar → Quit) and open it again.");
}

// ---------- status for the setup page ----------
// "this": points at this very program; "stale": a densho program somewhere else (moved, older copy); "other": a server
const which = (cmd: unknown, args: unknown) => (!isOurs(cmd, args) ? "other" : cmd === process.execPath ? "this" : "stale");
export async function connectStatus() {
  const claude = Bun.which("claude");
  const cj = readJson(join(home, ".claude.json")) ?? {};
  const settings = readJson(join(home, ".claude", "settings.json")) ?? {};
  const codeServer = cj?.mcpServers?.densho;
  const hooks = JSON.stringify(settings?.hooks ?? {});
  const { found } = desktopConfigs();
  const desk = found.map((f) => readJson(f)?.mcpServers?.densho).filter(Boolean);
  return {
    code: {
      cli: !!claude,
      mcp: codeServer ? which(codeServer.command, codeServer.args) : (claude ? "unknown" : "none"),
      hooks: hooks.includes(slash(process.execPath)) || hooks.includes(process.execPath),
    },
    desktop: { found: found.length > 0, mcp: desk.length ? (desk.some((d: any) => which(d.command, d.args) === "this") ? "this" : desk.some((d: any) => which(d.command, d.args) === "stale") ? "stale" : "other") : "none" },
    others: (Object.keys(OTHERS) as OtherTool[]).map((id) => ({ id, label: OTHERS[id].label, found: OTHERS[id].found(), mcp: otherState(id) })),
  };
}
