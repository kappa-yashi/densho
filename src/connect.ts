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
export async function connectCapture(what: "code" | "desktop", replace = false): Promise<string> {
  const lines: string[] = [], prev = out;
  out = (s) => lines.push(s);
  try { await connect(what, process.execPath, replace); } finally { out = prev; }
  return lines.join("\n");
}

export async function connect(what: string, exe: string, replace = process.argv.includes("--replace")) {
  const run = self(exe);
  if (what === "all" || what === "code") await connectCode(run, replace);
  if (what === "all" || what === "desktop") connectDesktop(run, replace);
  if (!["all", "code", "desktop"].includes(what)) { out("Usage: densho connect [code|desktop] [--replace]"); process.exitCode = 1; }
}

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
  };
}
