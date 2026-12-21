// Desktop entry: the `densho` program people download (built with `bun build --compile src/main.ts`).
// Same code as the server; this file only decides where the data lives and how Claude connects.
//
//   densho                start densho on this computer and open it in the browser (or just open it, if running)
//   densho open           open the running densho in the browser
//   densho mcp            MCP over stdio, for Claude Desktop / Claude Code (they start it themselves)
//   densho hook start|end Claude Code hooks (context at session start, commits at session end)
//   densho connect        connect Claude Code and Claude Desktop on this computer (or: connect code | connect desktop)
//   densho backup <file.db> | export <file.json> | import <seed.json>
//   densho set-password   optional: a password for the sign-in page (also needed for host mode later)
//   densho where          show where the data is
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const VERSION = "0.4.0";
const DEFAULT_PORT = 4747;
// `densho --no-open` = start without opening the browser
const first = process.argv[2];
const cmd = !first || (first.startsWith("-") && !["-h", "--help", "-v", "--version"].includes(first)) ? "start" : first;
const args = process.argv.slice(cmd === first ? 3 : 2);

// ---------- where the data lives ----------
export function dataDir(): string {
  if (process.env.DENSHO_HOME) return process.env.DENSHO_HOME;
  const home = homedir();
  if (process.platform === "win32") return join(process.env.APPDATA || join(home, "AppData", "Roaming"), "densho");
  if (process.platform === "darwin") return join(home, "Library", "Application Support", "densho");
  return join(process.env.XDG_DATA_HOME || join(home, ".local", "share"), "densho");
}
const dir = dataDir();
mkdirSync(dir, { recursive: true });
const settingsFile = join(dir, "local.json");
type Local = { token: string; port: number; passwordHash?: string };
function readLocal(): Local {
  let s: Partial<Local> = {};
  try { s = JSON.parse(readFileSync(settingsFile, "utf8")); } catch { /* first run */ }
  if (!s.token || !s.port) {
    s.token ||= Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    s.port ||= DEFAULT_PORT;
    saveLocal(s as Local);
  }
  return s as Local;
}
function saveLocal(s: Local) {
  writeFileSync(settingsFile, JSON.stringify(s, null, 2));
  try { chmodSync(settingsFile, 0o600); } catch { /* Windows: the folder is already private to the user */ }
}
const local = readLocal();
const sha = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex");

function setEnv(port: number) {
  process.env.DENSHO_LOCAL = "1";
  process.env.DENSHO_DB = join(dir, "densho.db");
  process.env.DENSHO_PORT = String(port);
  process.env.DENSHO_PUBLIC_URL = `http://127.0.0.1:${port}`;
  process.env.DENSHO_API_TOKEN_SHA256 = sha(local.token);
  if (local.passwordHash) process.env.DENSHO_PASSWORD_HASH = local.passwordHash;
}
setEnv(local.port);

const base = (port = local.port) => `http://127.0.0.1:${port}`;
async function running(port = local.port): Promise<boolean> {
  try {
    const r = await fetch(`${base(port)}/api/me`, { headers: { Authorization: `Bearer ${local.token}` }, signal: AbortSignal.timeout(1500) });
    return r.ok && (await r.json() as any)?.local === true;
  } catch { return false; }
}
async function portFree(port: number): Promise<boolean> {
  try { const s = Bun.listen({ hostname: "127.0.0.1", port, socket: { data() {} } }); s.stop(true); return true; } catch { return false; }
}
function openBrowser(url: string) {
  const c = process.platform === "win32" ? ["cmd", "/c", "start", "", url] : process.platform === "darwin" ? ["open", url] : ["xdg-open", url];
  try { Bun.spawn(c, { stdout: "ignore", stderr: "ignore" }); } catch { /* no desktop */ }
}
async function openRunning() {
  const r = await fetch(`${base()}/api/local/link`, { method: "POST", headers: { Authorization: `Bearer ${local.token}` } });
  const { key } = await r.json() as any;
  const url = `${base()}/#k=${key}`;
  openBrowser(url);
  console.log(`densho is open in your browser. If it did not open, go to ${base()} and run \`densho open\` again for a sign-in link.`);
}

// ---------- commands ----------
switch (cmd) {
  case "start": case "serve": {
    if (await running()) { await openRunning(); break; }
    // find a free port near the saved one (another program may have taken it)
    let port = local.port;
    for (let i = 0; i < 20 && !(await portFree(port)); i++) port = DEFAULT_PORT + 1 + i;
    if (port !== local.port) { local.port = port; saveLocal(local); setEnv(port); }
    const { serve } = await import("./app");
    serve();
    if (!args.includes("--no-open")) {
      const { newLoginKey } = await import("./api");
      openBrowser(`${base(port)}/#k=${newLoginKey()}`);
    }
    console.log(`Data: ${dir}\nKeep this window open while you use densho (Ctrl+C stops it).`);
    break;
  }
  case "open": {
    if (!(await running())) { console.error("densho is not running. Start it with: densho"); process.exit(1); }
    await openRunning();
    break;
  }
  case "mcp": {
    const { runStdio } = await import("./stdio");
    await runStdio();
    break;
  }
  case "hook": {
    const { runHook } = await import("./hook");
    await runHook(args[0] ?? "");
    break;
  }
  case "connect": {
    const { connect } = await import("./connect");
    await connect(args[0] ?? "all", process.execPath);
    break;
  }
  case "set-password": {
    process.stdout.write("New password (min 12 chars, empty to remove): ");
    let pw = "";
    for await (const line of console) { pw = line.trim(); break; }
    if (pw && pw.length < 12) { console.error("Too short."); process.exit(1); }
    if (pw) local.passwordHash = await Bun.password.hash(pw, { algorithm: "argon2id" }); else delete local.passwordHash;
    saveLocal(local);
    console.log(pw ? "Password set. Restart densho to use it." : "Password removed.");
    break;
  }
  case "where": console.log(dir); break;
  case "version": case "--version": case "-v": console.log(`densho ${VERSION}`); break;
  case "backup": case "export": case "import": await import("./cli"); break; // same argv layout as `bun run cli <cmd> <file>`
  case "help": case "--help": case "-h":
  default:
    console.log(`densho ${VERSION} — task + handoff log shared by Claude chat and Claude Code

  densho                 start densho and open it in the browser
  densho open            open the running densho (new sign-in link)
  densho connect         connect Claude Code and Claude Desktop on this computer
  densho connect code    only Claude Code      densho connect desktop   only Claude Desktop
  densho mcp             MCP over stdio (Claude starts this itself)
  densho hook start|end  Claude Code hooks (added by \`densho connect code\`)
  densho backup <file.db> | export <file.json> | import <seed.json>
  densho set-password    optional password for the sign-in page
  densho where           where the data is (${dir})`);
    if (cmd !== "help" && !cmd.startsWith("-")) process.exit(1);
}
