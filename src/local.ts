// The desktop program's own settings (local.json in the data folder). Shared by src/main.ts and the server's
// /api/local routes. Not used by the Docker server.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const DEFAULT_PORT = 4747;
export type Local = {
  token: string; port: number; passwordHash?: string; backupDir?: string; lastBackup?: number; setupDone?: boolean;
  hostUrl?: string; hostTokenSha?: string; // host mode (src/host.ts)
};

export function dataDir(): string {
  if (process.env.DENSHO_HOME) return process.env.DENSHO_HOME;
  const home = homedir();
  if (process.platform === "win32") return join(process.env.APPDATA || join(home, "AppData", "Roaming"), "densho");
  if (process.platform === "darwin") return join(home, "Library", "Application Support", "densho");
  return join(process.env.XDG_DATA_HOME || join(home, ".local", "share"), "densho");
}
const file = () => join(dataDir(), "local.json");

export function readLocal(): Local {
  mkdirSync(dataDir(), { recursive: true });
  let s: Partial<Local> = {};
  try { s = JSON.parse(readFileSync(file(), "utf8")); } catch { /* first run */ }
  if (!s.token || !s.port) {
    s.token ||= Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    s.port ||= DEFAULT_PORT;
    saveLocal(s as Local);
  }
  return s as Local;
}
export function saveLocal(s: Local) {
  writeFileSync(file(), JSON.stringify(s, null, 2));
  try { chmodSync(file(), 0o600); } catch { /* Windows: the folder is private to the user already */ }
}
export function updateLocal(f: (s: Local) => void) { const s = readLocal(); f(s); saveLocal(s); return s; }
