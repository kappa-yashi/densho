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
import { join } from "node:path";
import { dataDir, DEFAULT_PORT, readLocal, saveLocal } from "./local";

const VERSION = "0.9.0";
// `densho --no-open` = start without opening the browser
const first = process.argv[2];
const cmd = !first || (first.startsWith("-") && !["-h", "--help", "-v", "--version"].includes(first)) ? "start" : first;
const args = process.argv.slice(cmd === first ? 3 : 2);
// --print-link: print the sign-in link (DENSHO_LINK=…) instead of opening a browser (the tray app uses this)
const printLink = args.includes("--print-link");

const dir = dataDir();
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
function show(url: string) { if (printLink) console.log(`DENSHO_LINK=${url}`); else openBrowser(url); }
async function openRunning() {
  const r = await fetch(`${base()}/api/local/link`, { method: "POST", headers: { Authorization: `Bearer ${local.token}` } });
  const { key } = await r.json() as any;
  const url = `${base()}/#k=${key}`;
  show(url);
  if (printLink) return;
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
    if (printLink) process.env.DENSHO_TELL_LANG = "1"; // the tray app follows the language chosen in densho
    const { serve } = await import("./app");
    serve();
    if (printLink) { const { getLang } = await import("./rules"); const l = getLang(); if (l) console.log(`DENSHO_LANG=${l}`); }
    if (!args.includes("--no-open") || printLink) {
      const { newLoginKey } = await import("./api");
      show(`${base(port)}/#k=${newLoginKey()}`);
    }
    // daily backup into the folder chosen on the setup page (checked every hour)
    const tick = async () => {
      const { readLocal: rl, updateLocal } = await import("./local");
      const l = rl();
      if (!l.backupDir || (l.lastBackup && Date.now() / 1000 - l.lastBackup < 23 * 3600)) return;
      try { const { dailyBackup } = await import("./backup"); dailyBackup(l.backupDir); updateLocal((x) => { x.lastBackup = Math.floor(Date.now() / 1000); }); }
      catch (e) { console.error("[backup]", e); }
    };
    setTimeout(tick, 60_000); setInterval(tick, 3600_000);
    if (!printLink) console.log(`Data: ${dir}\nKeep this window open while you use densho (Ctrl+C stops it).`);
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
  case "restore": {
    // replace this computer's data with a backup (from `densho backup`, or a server's backup.db): moving between
    // the desktop program and a server is a backup on one side and a restore on the other
    const file = args[0];
    if (!file) { console.error("Usage: densho restore <file.db>"); process.exit(1); }
    if (await running()) { console.error("Quit densho first (tray → Quit densho, or Ctrl+C in its window), then run restore again."); process.exit(1); }
    const { copyFileSync, existsSync, rmSync } = await import("node:fs");
    const { Database } = await import("bun:sqlite");
    try { const d = new Database(file, { readonly: true }); d.query("SELECT COUNT(*) FROM tasks").get(); d.close(); }
    catch { console.error(`${file} is not a densho database.`); process.exit(1); }
    const db = join(dir, "densho.db");
    if (existsSync(db)) { copyFileSync(db, `${db}.before-restore`); console.log(`old data kept as ${db}.before-restore`); }
    for (const x of ["-wal", "-shm"]) rmSync(db + x, { force: true });
    copyFileSync(file, db);
    console.log(`restored from ${file}. Start densho again.`);
    break;
  }
  case "agents-md": {
    // the densho note for AGENTS.md / GEMINI.md, for AI tools other than Claude (Claude Code gets the hooks instead)
    const { agentsSnippet } = await import("./connect");
    process.stdout.write(agentsSnippet(args[0]));
    break;
  }
  case "where": console.log(dir); break;
  case "version": case "--version": case "-v": console.log(`densho ${VERSION}`); break;
  case "backup": case "export": case "import": case "restore-project": await import("./cli"); break; // same argv layout as `bun run cli <cmd> <file>`
  case "help": case "--help": case "-h":
  default:
    console.log(`densho ${VERSION} — task + handoff log shared by Claude chat and Claude Code

  densho                 start densho and open it in the browser
  densho open            open the running densho (new sign-in link)
  densho connect         connect Claude Code and Claude Desktop on this computer
  densho connect code    only Claude Code      densho connect desktop   only Claude Desktop
  densho connect codex|cursor|gemini|vscode|windsurf|others   other AI tools too (extra)
  densho agents-md [slug]   densho note for AGENTS.md / GEMINI.md (other AI tools)
  densho mcp             MCP over stdio (Claude starts this itself)
  densho hook start|end  Claude Code hooks (added by \`densho connect code\`)
  densho backup <file.db> | export <file.json> | import <seed.json>
  densho restore <file.db>  replace this computer's data with a backup (quit densho first)
  densho restore-project <file.json>  bring back a deleted project (from the "deleted" folder)
  densho set-password    optional password for the sign-in page
  densho where           where the data is (${dir})`);
    if (cmd !== "help" && !cmd.startsWith("-")) process.exit(1);
}
