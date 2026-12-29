// "A new version is out": once a day densho asks GitHub for the number of the latest release. The request carries nothing
// about you or your projects. It never downloads or installs anything, and the person can switch it off (Help → About).
// DENSHO_UPDATE_CHECK=off switches it off for good, for example on a server without internet.
import { config } from "./config";
import { db, now } from "./db";
import { UserError } from "./store";

const REPO = "https://github.com/kappa-yashi/densho/releases";
const API = process.env.DENSHO_UPDATE_API ?? "https://api.github.com/repos/kappa-yashi/densho/releases/latest"; // changed only by the tests
const DAY = 24 * 60 * 60;
const forced = (process.env.DENSHO_UPDATE_CHECK ?? "").toLowerCase() === "off";

type Saved = { on: boolean; latest: string | null; checked: number | null; tried: number | null; failed: boolean };
function read(): Saved {
  const empty: Saved = { on: true, latest: null, checked: null, tried: null, failed: false };
  const r = db.query("SELECT value FROM settings WHERE key = 'update-check'").get() as { value: string } | null;
  try { return r ? { ...empty, ...JSON.parse(r.value) } : empty; } catch { return empty; }
}
const keep = (v: Saved) => db.query("INSERT INTO settings (key, value, updated_at) VALUES ('update-check', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(JSON.stringify(v), now());

export function newer(a: string, b: string): boolean {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
}

export function status() {
  const s = read(), on = s.on && !forced;
  const out = on && !!s.latest && newer(s.latest, config.version);
  return {
    version: config.version, on, locked: forced, latest: on ? s.latest : null, newer: out,
    checked_at: s.checked ? new Date(s.checked * 1000).toISOString() : null,
    failed: on && s.failed, // the last try got no answer
    url: s.latest ? `${REPO}/tag/v${s.latest}` : `${REPO}/latest`, // built here, never taken from the answer
  };
}

export async function check(force = false) {
  const s = read();
  if (forced || !s.on) { if (force) throw new UserError("The check for a new version is switched off"); return status(); }
  if (!force && s.tried !== null && now() - s.tried < DAY) return status();
  const t = now();
  let latest: string | null = null;
  try {
    const r = await fetch(API, { headers: { accept: "application/vnd.github+json", "user-agent": "densho" }, signal: AbortSignal.timeout(8000) });
    const tag = r.ok ? ((await r.json()) as { tag_name?: unknown }).tag_name : null;
    latest = typeof tag === "string" ? (/^v(\d{1,4}\.\d{1,4}\.\d{1,4})$/.exec(tag)?.[1] ?? null) : null;
  } catch { /* offline or blocked: quiet, tomorrow again */ }
  const cur = read(); // the person may have switched it off meanwhile
  keep(latest ? { ...cur, latest, checked: t, tried: t, failed: false } : { ...cur, tried: t, failed: true });
  return status();
}

export function setOn(on: unknown) {
  if (typeof on !== "boolean") throw new UserError("on: true or false");
  if (forced) throw new UserError("DENSHO_UPDATE_CHECK=off is set where densho runs");
  keep({ ...read(), on });
  return status();
}

/** Called once by the server. Looks every hour whether a day has passed, so a computer that sleeps catches up. */
export function start() {
  if (forced) return;
  const run = () => { check().catch(() => {}); };
  setTimeout(run, 5000);
  setInterval(run, 60 * 60 * 1000);
}
