// Custom colour themes, made in the theme editor and shared by every device (stored in the database).
// Colours only, fixed keys, strict #rrggbb: nothing else ever reaches the stylesheet. Same keys and the same
// export format as the kappayashi.page theme editor, so a theme moves between the two as a .json file.
import { db, now } from "./db";
import { UserError } from "./store";

export const CKEYS = ["bg", "bg2", "panel", "raise", "text", "dim", "line", "primary", "link", "warm", "good"] as const;
export type Theme = { id: string; name: string; colors: Record<(typeof CKEYS)[number], string> };
const HEX6 = /^#[0-9a-f]{6}$/i;
const MAX = 24;

export const cleanName = (s: unknown) => (typeof s === "string" ? s.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 32) : "");
const slug = (n: string) => n.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "custom";

/** A clean theme or an error. Accepts {name, colors} (export format, also kappayashi.page's) or {name, c}. */
export function cleanTheme(o: any): Theme {
  const src = o?.colors ?? o?.c;
  if (!src || typeof src !== "object") throw new UserError("a theme needs colors: { bg, bg2, panel, raise, text, dim, line, primary, link, warm, good }");
  const colors = {} as Theme["colors"];
  for (const k of CKEYS) {
    const v = src[k];
    if (typeof v !== "string" || !HEX6.test(v)) throw new UserError(`colors.${k} must be #rrggbb`);
    colors[k] = v.toLowerCase();
  }
  const name = cleanName(o?.name) || "custom";
  return { id: slug(name), name, colors };
}

export function listThemes(): Theme[] {
  const r = db.query("SELECT value FROM settings WHERE key = 'themes'").get() as { value: string } | null;
  try { return r ? (JSON.parse(r.value) as Theme[]) : []; } catch { return []; }
}
function save(list: Theme[]) {
  db.query("INSERT INTO settings (key, value, updated_at) VALUES ('themes', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .run(JSON.stringify(list), now());
}
/** Add or replace (same name → same id) a theme. */
export function putTheme(o: unknown): Theme {
  const t = cleanTheme(o);
  const list = listThemes();
  const at = list.findIndex((x) => x.id === t.id);
  if (at >= 0) list[at] = t;
  else { if (list.length >= MAX) throw new UserError(`at most ${MAX} themes — delete one first`); list.push(t); }
  save(list);
  return t;
}
export function deleteTheme(id: string) {
  const list = listThemes(), next = list.filter((x) => x.id !== id);
  if (next.length === list.length) throw new UserError(`no theme "${id}"`);
  save(next);
  return { deleted: id };
}
