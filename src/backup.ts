// Backups of the live database (safe while densho runs): VACUUM INTO a temp file, then rename.
// The desktop program makes one a day into the folder chosen on the setup page and keeps the last 14.
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { db } from "./db";

export function backupTo(file: string) {
  const tmp = `${file}.tmp`;
  rmSync(tmp, { force: true });
  db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
  renameSync(tmp, file);
  return file;
}

export function dailyBackup(dir: string, keep = 14) {
  mkdirSync(dir, { recursive: true });
  const day = new Date().toISOString().slice(0, 10);
  const file = backupTo(join(dir, `densho-${day}.db`));
  const old = readdirSync(dir).filter((f) => /^densho-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse().slice(keep);
  for (const f of old) rmSync(join(dir, f), { force: true });
  return file;
}
