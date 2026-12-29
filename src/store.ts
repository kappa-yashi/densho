import { rulesForContext } from "./rules";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { db, now } from "./db";

// "chat" = Claude chat, "code" = Claude Code, "me" = you; any other value is another AI tool by name (codex, cursor…)
export type Source = string;
export type Status = "todo" | "doing" | "blocked" | "done" | "dropped";
export const STATUSES: Status[] = ["todo", "doing", "blocked", "done", "dropped"];
export const SOURCES: Source[] = ["chat", "code", "me"];
const OPEN: Status[] = ["todo", "doing", "blocked"];

export class UserError extends Error {}

const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString() : null);

type TaskRow = {
  id: number; project: string; title: string; body: string; status: Status; priority: number;
  tags: string; depends_on: string; source: Source; created_at: number; updated_at: number; closed_at: number | null; due_date: string | null; estimate_days: number | null;
};

function shapeTask(r: TaskRow) {
  return {
    id: r.id, project: r.project, title: r.title, body: r.body, status: r.status, priority: r.priority,
    tags: JSON.parse(r.tags) as string[], depends_on: JSON.parse(r.depends_on) as number[], source: r.source,
    created_at: iso(r.created_at), updated_at: iso(r.updated_at), closed_at: iso(r.closed_at), due_date: r.due_date ?? null, estimate_days: r.estimate_days ?? null,
  };
}
export type Task = ReturnType<typeof shapeTask>;

// ---------- projects ----------
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function listProjects() {
  const reqs = deleteRequests();
  return db.query(`
    SELECT p.slug, p.name, p.description, p.grp AS "group", p.due_date, p.holidays, p.days_off,
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status IN ('todo','doing','blocked')) AS open_tasks,
      (SELECT COUNT(*) FROM rule_changes c WHERE c.project = p.slug AND c.status = 'pending') AS rule_changes_waiting,
      (SELECT MAX(created_at) FROM sessions s WHERE s.project = p.slug) AS last_session
    FROM projects p ORDER BY p.grp = '', lower(p.grp), p.slug`).all().map((r: any) => ({ ...r, days_off: JSON.parse(r.days_off || "[]"), holidays_in_use: r.holidays || autoHolidays(), last_session: iso(r.last_session), delete_request: reqs[r.slug] ?? null }));
}

export function requireProject(slug: string) {
  const p = db.query("SELECT slug FROM projects WHERE slug = ?").get(slug);
  if (!p) {
    const known = listProjects().map((x) => x.slug).join(", ") || "(none yet)";
    throw new UserError(`Unknown project "${slug}". Known projects: ${known}. Use create_project first.`);
  }
}

const cleanGroup = (g: string) => { const v = g.trim().replace(/\s+/g, " "); if (v.length > 80) throw new UserError("group: at most 80 characters"); return v; };

export function createProject(slug: string, name: string, description = "", group = "", due_date?: string | null) {
  if (!SLUG.test(slug)) throw new UserError("slug must be lowercase letters, digits and dashes (max 63)");
  if (db.query("SELECT 1 FROM projects WHERE slug = ?").get(slug)) throw new UserError(`Project "${slug}" already exists`);
  const grp = cleanGroup(group);
  const due = cleanDue(due_date) ?? null;
  db.query("INSERT INTO projects (slug, name, description, grp, created_at, due_date) VALUES (?, ?, ?, ?, ?, ?)").run(slug, name, description, grp, now(), due);
  return { slug, name, description, group: grp, due_date: due };
}

// Rename a project, change its one-liner or the group (umbrella) it belongs to. The slug never changes.
export function updateProject(slug: string, f: { name?: string; description?: string; group?: string; due_date?: string | null; holidays?: string; days_off?: string[] }) {
  requireProject(slug);
  if (f.name !== undefined) { if (!f.name.trim()) throw new UserError("name cannot be empty"); db.query("UPDATE projects SET name = ? WHERE slug = ?").run(f.name.trim(), slug); }
  if (f.description !== undefined) db.query("UPDATE projects SET description = ? WHERE slug = ?").run(f.description.trim(), slug);
  if (f.group !== undefined) db.query("UPDATE projects SET grp = ? WHERE slug = ?").run(cleanGroup(f.group), slug);
  const due = cleanDue(f.due_date);
  if (due !== undefined) db.query("UPDATE projects SET due_date = ? WHERE slug = ?").run(due, slug);
  if (f.holidays !== undefined) {
    if (f.holidays !== "" && !(HOLIDAY_SETS as readonly string[]).includes(f.holidays)) throw new UserError(`holidays: one of ${HOLIDAY_SETS.join(", ")}, or "" for automatic (from the time zone)`);
    db.query("UPDATE projects SET holidays = ? WHERE slug = ?").run(f.holidays, slug);
  }
  if (f.days_off !== undefined) db.query("UPDATE projects SET days_off = ? WHERE slug = ?").run(JSON.stringify(cleanDaysOff(f.days_off)), slug);
  const r = db.query('SELECT slug, name, description, grp AS "group", due_date, holidays, days_off FROM projects WHERE slug = ?').get(slug) as any;
  r.days_off = JSON.parse(r.days_off); r.holidays_in_use = r.holidays || autoHolidays();
  return r;
}

// ---------- deleting a project ----------
// Only a person can delete a project, in the UI, after two confirmations. An AI can only ask for it:
// the request shows as a red bar on the project until the person deletes it or keeps it.
const delKey = (slug: string) => `delete-request:${slug}`;
export type DeleteRequest = { by: string; reason: string; at: string };

export function projectContents(slug: string) {
  requireProject(slug);
  const n = (sql: string) => (db.query(sql).get(slug) as { n: number }).n;
  return {
    tasks: n("SELECT COUNT(*) AS n FROM tasks WHERE project = ?"),
    open_tasks: n("SELECT COUNT(*) AS n FROM tasks WHERE project = ? AND status IN ('todo','doing','blocked')"),
    decisions: n("SELECT COUNT(*) AS n FROM decisions WHERE project = ?"),
    handoff_versions: n("SELECT COUNT(*) AS n FROM handoffs WHERE project = ?"),
    sessions: n("SELECT COUNT(*) AS n FROM sessions WHERE project = ?"),
    rules_versions: n("SELECT COUNT(*) AS n FROM rules WHERE project = ?"),
  };
}

export function deleteRequests(): Record<string, DeleteRequest> {
  const out: Record<string, DeleteRequest> = {};
  for (const r of db.query("SELECT key, value FROM settings WHERE key LIKE 'delete-request:%'").all() as { key: string; value: string }[]) {
    try { out[r.key.slice("delete-request:".length)] = JSON.parse(r.value); } catch { /* ignore a broken row */ }
  }
  return out;
}

export function requestProjectDeletion(slug: string, by: string, reason = "") {
  const contents = projectContents(slug);
  const req: DeleteRequest = { by, reason: reason.trim().slice(0, 500), at: new Date().toISOString() };
  db.query("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .run(delKey(slug), JSON.stringify(req), now());
  return {
    requested: true, project: slug, contents,
    note: "Nothing is deleted yet. The person must confirm it in the densho app: the project shows a red bar with Delete / Keep, and deleting asks twice. Tell them that; you cannot delete it yourself.",
  };
}

export function cancelProjectDeletion(slug: string) {
  requireProject(slug);
  db.query("DELETE FROM settings WHERE key = ?").run(delKey(slug));
  return { cancelled: true, project: slug };
}

// Deletes a project and everything in it, after writing it all to a JSON file in <data folder>/deleted/,
// which `import` can bring back. `confirm` must be the project's slug, typed by the person.
export function deleteProject(slug: string, confirm: string, folder: string) {
  requireProject(slug);
  if (confirm !== slug) throw new UserError(`To delete, type the project's id exactly: ${slug}`);
  const one = (sql: string) => db.query(sql).all(slug);
  const tasks = one("SELECT * FROM tasks WHERE project = ?") as { id: number }[];
  const ids = tasks.map((t) => t.id);
  const notes = ids.length ? db.query(`SELECT * FROM task_notes WHERE task_id IN (${ids.map(() => "?").join(",")})`).all(...ids) : [];
  const saved = {
    densho_export: 1, deleted_project: slug, exported_at: new Date().toISOString(),
    projects: one("SELECT * FROM projects WHERE slug = ?"), tasks, task_notes: notes,
    handoffs: one("SELECT * FROM handoffs WHERE project = ?"), sessions: one("SELECT * FROM sessions WHERE project = ?"),
    decisions: one("SELECT * FROM decisions WHERE project = ?"),
    rules: one("SELECT * FROM rules WHERE project = ?"), rule_changes: one("SELECT * FROM rule_changes WHERE project = ?"),
  };
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${slug}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(saved, null, 1));
  const contents = projectContents(slug);
  db.transaction(() => {
    if (ids.length) db.query(`DELETE FROM task_notes WHERE task_id IN (${ids.map(() => "?").join(",")})`).run(...ids);
    for (const t of ["tasks", "handoffs", "sessions", "decisions", "rules", "rule_changes"]) db.query(`DELETE FROM ${t} WHERE project = ?`).run(slug);
    db.query("DELETE FROM projects WHERE slug = ?").run(slug);
    db.query("DELETE FROM settings WHERE key = ?").run(delKey(slug));
  })();
  return { deleted: true, project: slug, contents, saved_to: file };
}

// Brings back a project saved by deleteProject (the JSON in the "deleted" folder), with the same ids.
export function restoreProject(saved: any) {
  if (!saved || saved.densho_export !== 1 || !Array.isArray(saved.projects) || saved.projects.length !== 1) throw new UserError("not a saved densho project (from the deleted folder)");
  const slug = String(saved.projects[0].slug);
  if (db.query("SELECT 1 FROM projects WHERE slug = ?").get(slug)) throw new UserError(`A project "${slug}" exists already; rename or delete it first`);
  const COLS: Record<string, string[]> = {
    projects: ["slug", "name", "description", "grp", "created_at", "due_date", "holidays", "days_off", "base_rules", "instructions", "premade", "logo", "logo_tone", "logo_bg"],
    tasks: ["id", "project", "title", "body", "status", "priority", "tags", "depends_on", "source", "created_at", "updated_at", "closed_at", "due_date", "estimate_days"],
    task_notes: ["id", "task_id", "body", "source", "created_at"],
    handoffs: ["id", "project", "version", "body", "source", "created_at"],
    sessions: ["id", "project", "source", "summary", "refs", "created_at"],
    decisions: ["id", "project", "title", "body", "source", "created_at"],
    rules: ["id", "project", "version", "body", "title", "source", "created_at"],
    rule_changes: ["id", "project", "title", "context", "before", "after", "why", "pros", "cons", "if_rejected", "source", "status", "question", "answer", "created_at", "decided_at", "version"],
  };
  const count = { projects: 0, tasks: 0, task_notes: 0, handoffs: 0, sessions: 0, decisions: 0, rules: 0, rule_changes: 0 } as Record<keyof typeof COLS & string, number> & { tasks: number; decisions: number; handoffs: number; sessions: number };
  db.transaction(() => {
    for (const [t, cols] of Object.entries(COLS)) {
      const rows = Array.isArray(saved[t]) ? saved[t] : [];
      const q = db.query(`INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`);
      for (const r of rows) q.run(...cols.map((c) => (r[c] === undefined ? (c === "grp" || c === "holidays" || c === "instructions" || c === "logo" ? "" : c === "logo_bg" ? "auto" : c === "days_off" ? "[]" : c === "base_rules" || c === "premade" ? "{}" : null) : r[c])));
      count[t] = rows.length;
    }
  })();
  return { restored: true, project: slug, ...count };
}


// ---------- dates (deadlines) ----------
// A due date is a calendar day, no time. "Today" is the day where densho runs: the computer's time zone,
// or TZ (e.g. Europe/Athens) on a server, so the day doesn't flip at midnight UTC.
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const dayNum = (s: string) => { const m = DAY.exec(s)!; return Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / 86400000; };
export const daysFrom = (from: string, to: string) => dayNum(to) - dayNum(from);
/** undefined = leave as is; null or "" = no due date; otherwise a real calendar day. */
function cleanDue(v: string | null | undefined): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v.trim() === "") return null;
  const s = v.trim(), m = DAY.exec(s);
  if (!m) throw new UserError(`due_date must be a date like 2027-01-15 (got "${s}")`);
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  if (d.getUTCFullYear() !== +m[1]! || d.getUTCMonth() !== +m[2]! - 1 || d.getUTCDate() !== +m[3]!) throw new UserError(`due_date: ${s} is not a real date`);
  return s;
}
/** undefined = leave; null or 0 = none; otherwise work days, in half days (0.5 … 250). */
function cleanEstimate(v: number | null | undefined): number | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === 0) return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0.5 || v > 250) throw new UserError("estimate_days: work days between 0.5 and 250");
  return Math.round(v * 2) / 2;
}
const OPEN_SET = new Set<string>(["todo", "doing", "blocked"]);
type DueRow = { id: number; title: string; status: string; due_date: string | null; depends_on: string };

/**
 * Deadlines of one project's open tasks. A task that another open task waits on must be done before that one is due,
 * so it inherits the earlier date ("needed by #N"). conflicts: a task due before something it waits on.
 */
function deadlines(project: string) {
  const rows = db.query("SELECT id, title, status, due_date, depends_on FROM tasks WHERE project = ?").all(project) as DueRow[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const dependents = new Map<number, number[]>();
  for (const r of rows) if (OPEN_SET.has(r.status)) for (const d of JSON.parse(r.depends_on) as number[]) {
    if (!dependents.has(d)) dependents.set(d, []);
    dependents.get(d)!.push(r.id);
  }
  const memo = new Map<number, { due: string | null; via: number | null }>();
  const eff = (id: number, seen = new Set<number>()): { due: string | null; via: number | null } => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return { due: byId.get(id)?.due_date ?? null, via: null }; // cycles are refused on write; be safe anyway
    seen.add(id);
    let best = { due: byId.get(id)?.due_date ?? null, via: null as number | null };
    for (const y of dependents.get(id) ?? []) {
      const e = eff(y, seen);
      if (e.due && (!best.due || e.due < best.due)) best = { due: e.due, via: y };
    }
    memo.set(id, best);
    return best;
  };
  const info = new Map<number, { due: string | null; needed_by: { id: number; title: string; due: string } | null }>();
  for (const r of rows) {
    if (!OPEN_SET.has(r.status)) continue;
    const e = eff(r.id);
    info.set(r.id, { due: e.due, needed_by: e.via !== null && e.due ? { id: e.via, title: byId.get(e.via)!.title, due: e.due } : null });
  }
  const conflicts: { task: number; title: string; due: string; waits_on: number; waits_on_title: string; waits_on_due: string }[] = [];
  for (const r of rows) {
    if (!OPEN_SET.has(r.status) || !r.due_date) continue;
    for (const d of JSON.parse(r.depends_on) as number[]) {
      const x = byId.get(d);
      if (x && OPEN_SET.has(x.status) && x.due_date && x.due_date > r.due_date)
        conflicts.push({ task: r.id, title: r.title, due: r.due_date, waits_on: x.id, waits_on_title: x.title, waits_on_due: x.due_date });
    }
  }
  return { info, conflicts };
}

/** Adds due (the date that counts: own, inherited, or the plan's finish-by), days_left, overdue, needed_by and plan to open tasks. */
function withDue<T extends { id: number; project: string; status: string; due_date: string | null }>(tasks: T[]) {
  const t0 = today();
  const per = new Map<string, { d: ReturnType<typeof deadlines>; p: ReturnType<typeof plan> }>();
  return tasks.map((t) => {
    if (!OPEN_SET.has(t.status)) return t;
    if (!per.has(t.project)) per.set(t.project, { d: deadlines(t.project), p: plan(t.project) });
    const { d, p } = per.get(t.project)!;
    const i = d.info.get(t.id), tp = p?.tasks.get(t.id);
    let due = i?.due ?? null, from: string | null = i?.needed_by ? "needed_by" : t.due_date ? "own" : null;
    // with a project deadline, the plan's finish-by date counts when it is earlier
    // (when its own date is what sets it, keep its own date: the plan only moved it off a weekend)
    if (tp && p!.summary.project_due && tp.set_by !== "own" && (!due || tp.finish_by < due)) { due = tp.finish_by; from = "plan"; }
    const extra = tp ? { plan: tp } : {};
    if (!due) return { ...t, ...extra };
    const days = daysFrom(t0, due);
    return { ...t, ...extra, due, due_from: from, days_left: days, overdue: days < 0, ...(i?.needed_by && from === "needed_by" ? { needed_by: i.needed_by } : {}) };
  });
}

/** Warnings for one task: it is due before something it waits on, or something waiting on it is due earlier. */
export function dueWarnings(id: number) {
  const r = db.query("SELECT project FROM tasks WHERE id = ?").get(id) as { project: string } | null;
  if (!r) return [];
  return deadlines(r.project).conflicts.filter((c) => c.task === id || c.waits_on === id)
    .map((c) => `#${c.task} "${c.title}" is due ${c.due} but waits on #${c.waits_on} "${c.waits_on_title}", due later (${c.waits_on_due}). Move one of the dates.`);
}


// ---------- the plan: a project deadline, Claude's estimates, work days ----------
// Work days are Monday–Friday. Tasks run in parallel where the dependencies allow it, so the critical path decides.
// Claude estimates (estimate_days); densho does the calendar arithmetic, so the dates are exact.
const weekday = (iso: string) => new Date(dayNum(iso) * 86400000).getUTCDay();
const shift = (iso: string, k: number) => { const d = new Date((dayNum(iso) + k) * 86400000); return d.toISOString().slice(0, 10); };

// Public holidays. Greece: the fixed days and the ones that move with Orthodox Easter.
export function orthodoxEaster(y: number) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const m = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
  const julianGap = Math.floor(y / 100) - Math.floor(y / 400) - 2; // 13 days in 1900–2099
  return new Date(Date.UTC(y, m - 1, day) + julianGap * 86400000).toISOString().slice(0, 10);
}
const grCache = new Map<number, Map<string, string>>();
export function greekHolidays(y: number) {
  if (grCache.has(y)) return grCache.get(y)!;
  const e = orthodoxEaster(y), f = (md: string) => `${y}-${md}`;
  const m = new Map<string, string>([
    [f("01-01"), "New Year's Day"], [f("01-06"), "Epiphany"], [shift(e, -48), "Clean Monday"], [f("03-25"), "Independence Day"],
    [shift(e, -2), "Good Friday"], [shift(e, 1), "Easter Monday"], [f("05-01"), "Labour Day"], [shift(e, 50), "Whit Monday"],
    [f("08-15"), "Assumption"], [f("10-28"), "Ochi Day"], [f("12-25"), "Christmas"], [f("12-26"), "Synaxis of the Theotokos"],
  ]);
  grCache.set(y, m); return m;
}
export const HOLIDAY_SETS = ["GR", "none"] as const;
const autoHolidays = () => (timeZone() === "Europe/Athens" ? "GR" : "none");

/** Days off: single days or ranges "2027-08-01..2027-08-20"; up to 100 entries, a range at most a year. */
function cleanDaysOff(v: unknown): string[] {
  if (!Array.isArray(v)) throw new UserError("days_off: a list of dates (YYYY-MM-DD) or ranges (YYYY-MM-DD..YYYY-MM-DD)");
  if (v.length > 100) throw new UserError("days_off: at most 100 entries");
  return v.map((x) => String(x).trim()).filter(Boolean).map((x) => {
    const [a, b] = x.split("..").map((y) => y.trim());
    const A = cleanDue(a), B = b === undefined ? A : cleanDue(b);
    if (!A || !B) throw new UserError(`days_off: "${x}" is not a date or a range`);
    if (B < A) throw new UserError(`days_off: "${x}" ends before it starts`);
    if (daysFrom(A, B) > 366) throw new UserError(`days_off: "${x}" is longer than a year`);
    return A === B ? A : `${A}..${B}`;
  });
}

type Calendar = { holidays: "GR" | "none"; auto: boolean; off: Set<string>; isWork: (iso: string) => boolean; why: (iso: string) => string | null };
function calendarFor(project: string): Calendar {
  const r = db.query("SELECT holidays, days_off FROM projects WHERE slug = ?").get(project) as { holidays: string; days_off: string } | null;
  const auto = !r?.holidays;
  const holidays = (auto ? autoHolidays() : r!.holidays) as "GR" | "none";
  const off = new Set<string>();
  for (const x of JSON.parse(r?.days_off || "[]") as string[]) {
    const [a, b] = x.split("..");
    for (let d = a!; d <= (b ?? a)!; d = shift(d, 1)) off.add(d);
  }
  const why = (iso: string) => {
    const w = weekday(iso);
    if (w === 0 || w === 6) return "weekend";
    if (holidays === "GR") { const n = greekHolidays(+iso.slice(0, 4)).get(iso); if (n) return n; }
    return off.has(iso) ? "day off" : null;
  };
  return { holidays, auto, off, isWork: (iso) => why(iso) === null, why };
}
/** The work day that counts as day 1: today if it is one, else the next. */
function firstWorkDay(t0: string, isWork: (iso: string) => boolean) { let d = t0; while (!isWork(d)) d = shift(d, 1); return d; }
/** Nth work day from day 1 (n = 1 is day 1). n ≤ 0 counts back: 0 = the work day before day 1. */
function workDay(day1: string, n: number, isWork: (iso: string) => boolean) {
  let d = day1, k = n;
  if (k >= 1) { while (k > 1) { d = shift(d, 1); if (isWork(d)) k--; } return d; }
  while (k <= 0) { d = shift(d, -1); if (isWork(d)) k++; }
  return d;
}
/** How many work days from day 1 up to the end of `iso` (negative when it is already past). */
function workIndex(day1: string, iso: string, isWork: (iso: string) => boolean) {
  let n = 0;
  if (iso >= day1) { for (let d = day1; d <= iso; d = shift(d, 1)) if (isWork(d)) n++; return n; }
  for (let d = shift(day1, -1); d > iso; d = shift(d, -1)) if (isWork(d)) n--;
  return n;
}
const r1 = (x: number) => Math.round(x * 10) / 10;
const wd = (x: number) => `${r1(x)} work day${r1(x) === 1 ? "" : "s"}`;

export type TaskPlan = { estimate: number; estimated: boolean; start_by: string; finish_by: string; earliest_finish: string; slack_days: number; critical: boolean; set_by: "own" | "dependents" | "project" };
export function plan(project: string) {
  const p = db.query("SELECT due_date FROM projects WHERE slug = ?").get(project) as { due_date: string | null } | null;
  const rows = db.query(`SELECT id, title, status, due_date, depends_on, estimate_days FROM tasks WHERE project = ? AND status IN ('todo','doing','blocked') ORDER BY id`).all(project) as (DueRow & { estimate_days: number | null })[];
  if (!rows.length || (!p?.due_date && !rows.some((r) => r.estimate_days))) return null; // nothing to plan
  const cal = calendarFor(project), W_ = cal.isWork;
  const t0 = today(), day1 = firstWorkDay(t0, W_);
  const wIdx = (iso: string): number => workIndex(day1, iso, W_), wDay = (n: number): string => workDay(day1, n, W_);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const deps = new Map(rows.map((r) => [r.id, (JSON.parse(r.depends_on) as number[]).filter((d) => byId.has(d))]));
  const dependents = new Map<number, number[]>(rows.map((r) => [r.id, []]));
  for (const [id, ds] of deps) for (const d of ds) dependents.get(d)!.push(id);
  const dur = (id: number) => byId.get(id)!.estimate_days ?? 1;
  // forward: the earliest each task can finish, starting today (0 = start of day 1)
  const ef = new Map<number, number>();
  const EF = (id: number, seen = new Set<number>()): number => {
    if (ef.has(id)) return ef.get(id)!;
    if (seen.has(id)) return dur(id); seen.add(id);
    const v = Math.max(0, ...deps.get(id)!.map((d) => EF(d, seen))) + dur(id);
    ef.set(id, v); return v;
  };
  for (const r of rows) EF(r.id);
  const finish = Math.max(...ef.values());
  const W = p?.due_date ? wIdx(p.due_date) : null;
  // backward: the latest each task may finish so that what waits on it, its own date and the project date still hold
  const target = W ?? finish;
  const lf = new Map<number, number>();
  const bind = new Map<number, "own" | "dependents" | "project">();
  const LF = (id: number, seen = new Set<number>()): number => {
    if (lf.has(id)) return lf.get(id)!;
    if (seen.has(id)) return target; seen.add(id);
    const own = byId.get(id)!.due_date;
    const ownIdx = own ? wIdx(own) : Infinity;
    const fromDeps = Math.min(Infinity, ...dependents.get(id)!.map((y) => LF(y, seen) - dur(y)));
    const v = Math.min(target, ownIdx, fromDeps);
    // what sets the date: its own date, what waits on it, or the project deadline
    bind.set(id, v === ownIdx && ownIdx <= fromDeps ? "own" : v === fromDeps ? "dependents" : "project");
    lf.set(id, v); return v;
  };
  for (const r of rows) LF(r.id);
  const slack = (id: number) => LF(id) - ef.get(id)!;
  const minSlack = Math.min(...rows.map((r) => slack(r.id)));
  const tasks = new Map<number, TaskPlan>();
  for (const r of rows) {
    const d = dur(r.id), l = LF(r.id);
    tasks.set(r.id, {
      estimate: d, estimated: r.estimate_days != null,
      start_by: wDay(Math.floor(l - d) + 1), finish_by: wDay(Math.ceil(l)),
      earliest_finish: wDay(Math.ceil(ef.get(r.id)!)), slack_days: r1(slack(r.id)), critical: Math.abs(slack(r.id) - minSlack) < 1e-9, set_by: bind.get(r.id)!,
    });
  }
  const critical = rows.filter((r) => tasks.get(r.id)!.critical).sort((a, b) => ef.get(a.id)! - ef.get(b.id)!);
  const missing = rows.filter((r) => r.estimate_days == null).map((r) => ({ id: r.id, title: r.title }));
  // a task's own date that can't be met, even if the project as a whole fits
  const missed = rows.filter((r) => r.due_date && ef.get(r.id)! > wIdx(r.due_date))
    .map((r) => `#${r.id} ${r.title}: its date is ${r.due_date}, earliest finish ${wDay(Math.ceil(ef.get(r.id)!))} (${wd(ef.get(r.id)! - wIdx(r.due_date!))} short)`);
  const forecast = wDay(Math.ceil(finish));
  let verdict: string;
  if (W === null) verdict = `no project deadline; with these estimates it can be done by ${forecast}`;
  else if (finish <= W) verdict = `on track: done by ${forecast}, ${wd(W - finish)} to spare before ${p!.due_date}`;
  else verdict = `late: needs ${wd(finish - W)} more than there are before ${p!.due_date} (earliest finish ${forecast})`;
  if (missed.length) verdict += `; but ${missed.length} task date${missed.length === 1 ? "" : "s"} can't be met`;
  return {
    summary: {
      project_due: p?.due_date ?? null, today: t0, work_days_left: W, forecast_finish: forecast, verdict,
      ...(W !== null ? { fits: finish <= W, spare_work_days: r1(W - finish) } : {}),
      critical_path: critical.map((r) => `#${r.id} ${r.title}`),
      ...(missed.length ? { task_dates_missed: missed } : {}),
      ...(missing.length ? { missing_estimates: missing, note: `${missing.length} open task(s) have no estimate and count as 1 work day: set estimate_days on them (update_task) so the plan is real.` } : {}),
      work_days: `Mon–Fri${cal.holidays === "GR" ? ", without Greek public holidays" : ""}${cal.off.size ? ", without the project's days off" : ""}`,
      ...(() => { // weekdays off between today and the deadline (or the forecast), so Claude can mention them
        const end = p?.due_date && p.due_date > forecast ? p.due_date : forecast, out: string[] = [];
        for (let d = t0; d <= end && out.length < 30; d = shift(d, 1)) { const w = cal.why(d); if (w && w !== "weekend") out.push(`${d} ${w}`); }
        return out.length ? { days_off_ahead: out } : {};
      })(),
    },
    tasks,
  };
}

// ---------- tasks ----------
export const projectOfTask = (id: number) => (db.query("SELECT project FROM tasks WHERE id = ?").get(id) as { project: string } | null)?.project ?? null;
function getTaskRow(id: number) {
  const r = db.query("SELECT * FROM tasks WHERE id = ?").get(id) as TaskRow | null;
  if (!r) throw new UserError(`Task #${id} not found`);
  return r;
}

function checkDeps(project: string, deps: number[], selfId?: number) {
  for (const d of deps) {
    if (d === selfId) throw new UserError("A task cannot depend on itself");
    const r = db.query("SELECT project FROM tasks WHERE id = ?").get(d) as { project: string } | null;
    if (!r) throw new UserError(`depends_on: task #${d} not found`);
    if (r.project !== project) throw new UserError(`depends_on: task #${d} belongs to project "${r.project}"`);
  }
  if (selfId !== undefined) {
    // reject cycles: walk deps of deps, fail if we reach selfId
    const seen = new Set<number>();
    const stack = [...deps];
    while (stack.length) {
      const id = stack.pop()!;
      if (id === selfId) throw new UserError("depends_on would create a cycle");
      if (seen.has(id)) continue;
      seen.add(id);
      const r = db.query("SELECT depends_on FROM tasks WHERE id = ?").get(id) as { depends_on: string } | null;
      if (r) stack.push(...(JSON.parse(r.depends_on) as number[]));
    }
  }
}

export function createTask(a: {
  project: string; title: string; body?: string; priority?: number; tags?: string[];
  depends_on?: number[]; status?: Status; source: Source; due_date?: string | null; estimate_days?: number | null;
}) {
  requireProject(a.project);
  const due = cleanDue(a.due_date) ?? null;
  const est = cleanEstimate(a.estimate_days) ?? null;
  const deps = [...new Set(a.depends_on ?? [])];
  checkDeps(a.project, deps);
  const t = now();
  const status = a.status ?? "todo";
  const res = db.query(`INSERT INTO tasks (project, title, body, status, priority, tags, depends_on, source, created_at, updated_at, closed_at, due_date, estimate_days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    a.project, a.title, a.body ?? "", status, a.priority ?? 2, JSON.stringify(a.tags ?? []), JSON.stringify(deps),
    a.source, t, t, status === "done" || status === "dropped" ? t : null, due, est,
  );
  return shapeTask(getTaskRow(Number(res.lastInsertRowid)));
}

export function updateTask(a: {
  id: number; source: Source; title?: string; body?: string; status?: Status; priority?: number;
  tags?: string[]; depends_on?: number[]; note?: string; due_date?: string | null; estimate_days?: number | null;
}) {
  const cur = getTaskRow(a.id);
  const due = cleanDue(a.due_date);
  const est = cleanEstimate(a.estimate_days);
  const deps = a.depends_on ? [...new Set(a.depends_on)] : undefined;
  if (deps) checkDeps(cur.project, deps, cur.id);
  const status = a.status ?? cur.status;
  const t = now();
  const closing = status === "done" || status === "dropped";
  db.transaction(() => {
    db.query(`UPDATE tasks SET title = ?, body = ?, status = ?, priority = ?, tags = ?, depends_on = ?, updated_at = ?, closed_at = ?, due_date = ?, estimate_days = ? WHERE id = ?`).run(
      a.title ?? cur.title, a.body ?? cur.body, status, a.priority ?? cur.priority,
      a.tags ? JSON.stringify(a.tags) : cur.tags, deps ? JSON.stringify(deps) : cur.depends_on, t,
      closing ? (cur.closed_at ?? t) : null, due === undefined ? cur.due_date : due, est === undefined ? cur.estimate_days : est, cur.id,
    );
    const changes: string[] = [];
    if (a.status && a.status !== cur.status) changes.push(`status ${cur.status} → ${a.status}`);
    // every move of a date stays in the history, so dates that keep slipping show
    if (due !== undefined && due !== (cur.due_date ?? null)) changes.push(`due ${cur.due_date ?? "none"} → ${due ?? "none"}`);
    if (est !== undefined && est !== (cur.estimate_days ?? null)) changes.push(`estimate ${cur.estimate_days ?? "none"} → ${est ?? "none"} work days`);
    const text = [changes.join("; "), a.note ?? ""].filter(Boolean).join(" — ");
    if (text) db.query("INSERT INTO task_notes (task_id, body, source, created_at) VALUES (?, ?, ?, ?)").run(cur.id, text, a.source, t);
  })();
  return getTask(cur.id);
}

/** Short answer for writes: enough to confirm and to reference, without body or history. */
export function compactTask(id: number) {
  const r = db.query("SELECT id, project, title, status, priority, depends_on, updated_at, due_date, estimate_days FROM tasks WHERE id = ?").get(id) as any;
  if (!r) throw new UserError(`Task #${id} not found`);
  const warnings = dueWarnings(id);
  return { id: r.id, project: r.project, title: r.title, status: r.status, priority: r.priority, depends_on: JSON.parse(r.depends_on), updated_at: iso(r.updated_at),
    ...(r.due_date ? { due_date: r.due_date } : {}), ...(r.estimate_days != null ? { estimate_days: r.estimate_days } : {}), ...(warnings.length ? { warnings } : {}) };
}

type BatchItem = { key?: string; title: string; body?: string; priority?: number; tags?: string[]; status?: Status; depends_on?: number[]; depends_on_keys?: string[]; due_date?: string | null; estimate_days?: number | null };
/** Create many tasks in one project at once. All or nothing. Items may depend on each other through `key`. */
export function createTasks(project: string, items: BatchItem[], source: Source) {
  requireProject(project);
  if (!items.length) throw new UserError("tasks is empty");
  if (items.length > 100) throw new UserError("at most 100 tasks per call");
  const keys = new Map<string, number>();
  const out: { key?: string; id: number; title: string; status: Status }[] = [];
  db.transaction(() => {
    for (const it of items) {
      if (it.key !== undefined && keys.has(it.key)) throw new UserError(`duplicate key "${it.key}"`);
      const t = createTask({ project, title: it.title, body: it.body, priority: it.priority, tags: it.tags, status: it.status, depends_on: it.depends_on, due_date: it.due_date, estimate_days: it.estimate_days, source });
      if (it.key !== undefined) keys.set(it.key, t.id);
      out.push({ ...(it.key !== undefined ? { key: it.key } : {}), id: t.id, title: t.title, status: t.status });
    }
    items.forEach((it, i) => {
      if (!it.depends_on_keys?.length) return;
      const extra = it.depends_on_keys.map((k) => {
        const id = keys.get(k);
        if (id === undefined) throw new UserError(`task "${it.title}": depends_on_keys has unknown key "${k}"`);
        return id;
      });
      updateTask({ id: out[i]!.id, depends_on: [...new Set([...(it.depends_on ?? []), ...extra])], source });
    });
  })();
  const warnings = [...new Set(out.flatMap((o) => dueWarnings(o.id)))];
  return { created: out.length, tasks: out, ...(warnings.length ? { warnings } : {}) };
}

export function getTask(id: number) {
  const task = withDue([shapeTask(getTaskRow(id))])[0]!;
  const notes = db.query("SELECT body, source, created_at FROM task_notes WHERE task_id = ? ORDER BY id").all(id)
    .map((n: any) => ({ ...n, created_at: iso(n.created_at) }));
  const warnings = dueWarnings(id);
  return { ...task, notes, ...(warnings.length ? { warnings } : {}) };
}

export function listTasks(f: { project?: string; status?: Status | "open" | "all"; tag?: string; limit?: number }) {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (f.project) { requireProject(f.project); where.push("project = ?"); args.push(f.project); }
  const st = f.status ?? "open";
  if (st === "open") where.push(`status IN ('todo','doing','blocked')`);
  else if (st !== "all") { where.push("status = ?"); args.push(st); }
  if (f.tag) { where.push("EXISTS (SELECT 1 FROM json_each(tasks.tags) WHERE value = ?)"); args.push(f.tag); }
  const sql = `SELECT * FROM tasks ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY CASE status WHEN 'doing' THEN 0 WHEN 'blocked' THEN 1 WHEN 'todo' THEN 2 ELSE 3 END, priority, id
    LIMIT ?`;
  args.push(Math.min(f.limit ?? 100, 500));
  return withDue((db.query(sql).all(...args) as TaskRow[]).map(shapeTask));
}

// open tasks split by whether their dependencies are finished
function withReadiness(tasks: Task[]) {
  const statusOf = new Map<number, Status>();
  const lookup = db.query("SELECT status FROM tasks WHERE id = ?");
  const st = (id: number) => {
    if (!statusOf.has(id)) statusOf.set(id, ((lookup.get(id) as { status: Status } | null)?.status ?? "done"));
    return statusOf.get(id)!;
  };
  return tasks.map((t) => {
    const waiting_on = t.depends_on.filter((d) => st(d) !== "done" && st(d) !== "dropped");
    return { ...t, waiting_on };
  });
}

// ---------- handoff / sessions / decisions ----------
export function getHandoff(project: string) {
  const r = db.query("SELECT version, body, source, created_at FROM handoffs WHERE project = ? ORDER BY version DESC LIMIT 1").get(project) as any;
  return r ? { ...r, created_at: iso(r.created_at) } : null;
}

export function writeHandoff(project: string, body: string, source: Source, expectedVersion?: number) {
  requireProject(project);
  const cur = getHandoff(project);
  const curV = cur?.version ?? 0;
  if (expectedVersion !== undefined && expectedVersion !== curV)
    throw new UserError(`Handoff changed since you read it (now v${curV}, you expected v${expectedVersion}). Re-read with get_context and merge.`);
  db.query("INSERT INTO handoffs (project, version, body, source, created_at) VALUES (?, ?, ?, ?, ?)").run(project, curV + 1, body, source, now());
  return { project, version: curV + 1 };
}

export function logSession(project: string, source: Source, summary: string, refs: string[] = []) {
  requireProject(project);
  const r = db.query("INSERT INTO sessions (project, source, summary, refs, created_at) VALUES (?, ?, ?, ?, ?)").run(project, source, summary, JSON.stringify(refs), now());
  return { id: Number(r.lastInsertRowid) };
}

export function addDecision(project: string, title: string, body: string, source: Source) {
  requireProject(project);
  const r = db.query("INSERT INTO decisions (project, title, body, source, created_at) VALUES (?, ?, ?, ?, ?)").run(project, title, body, source, now());
  return { id: Number(r.lastInsertRowid) };
}

export type NotesMode = "none" | "last" | "all";
export function getContext(project: string, sessions = 5, notes: NotesMode = "last") {
  requireProject(project);
  const p = db.query("SELECT slug, name, description, due_date FROM projects WHERE slug = ?").get(project);
  let open: any[] = withReadiness(listTasks({ project, status: "open", limit: 200 }));
  if (notes !== "none" && open.length) {
    // one query for the history of every open task; "last" keeps only the newest note per task
    const rows = db.query(`SELECT n.task_id, n.body, n.source, n.created_at FROM task_notes n JOIN tasks t ON t.id = n.task_id
      WHERE t.project = ? AND t.status IN ('todo','doing','blocked') ORDER BY n.id`).all(project) as any[];
    const by = new Map<number, { body: string; source: string; at: string | null }[]>();
    for (const r of rows) {
      const list = by.get(r.task_id) ?? [];
      list.push({ body: r.body, source: r.source, at: iso(r.created_at) });
      by.set(r.task_id, list);
    }
    open = open.map((t) => {
      const list = by.get(t.id);
      if (!list) return t;
      return notes === "all" ? { ...t, notes: list } : { ...t, last_note: list[list.length - 1] };
    });
  }
  const recent = db.query("SELECT id, source, summary, refs, created_at FROM sessions WHERE project = ? ORDER BY id DESC LIMIT ?")
    .all(project, sessions).map((s: any) => ({ ...s, refs: JSON.parse(s.refs), created_at: iso(s.created_at) }));
  const decisions = db.query("SELECT id, title, body, source, created_at FROM decisions WHERE project = ? ORDER BY id DESC LIMIT 15")
    .all(project).map((d: any) => ({ ...d, created_at: iso(d.created_at) }));
  const recentlyDone = db.query(`SELECT id, title, status, closed_at FROM tasks WHERE project = ? AND status IN ('done','dropped')
    ORDER BY closed_at DESC LIMIT 10`).all(project).map((d: any) => ({ ...d, closed_at: iso(d.closed_at) }));
  // deadlines first, so a session that picks the project up sees what is late or close before anything else
  const t0 = today();
  const brief = (t: any) => ({ id: t.id, title: t.title, status: t.status, due: t.due, days_left: t.days_left,
    ...(t.needed_by ? { needed_by: `#${t.needed_by.id} ${t.needed_by.title}`, own_due: t.due_date } : {}), ...(t.due_from === "plan" ? { from: "plan", own_due: t.due_date } : {}) });
  const dated = open.filter((t: any) => t.due).sort((x: any, y: any) => (x.due < y.due ? -1 : x.due > y.due ? 1 : x.id - y.id));
  const conflicts = deadlines(project).conflicts;
  const pl = plan(project);
  return {
    ...rulesForContext(project),
    today: t0, time_zone: timeZone(),
    ...(pl ? { plan: pl.summary } : {}),
    deadlines: {
      overdue: dated.filter((t: any) => t.days_left < 0).map(brief),
      next_7_days: dated.filter((t: any) => t.days_left >= 0 && t.days_left <= 7).map(brief),
      ...(conflicts.length ? { conflicts: conflicts.map((c) => `#${c.task} "${c.title}" is due ${c.due} but waits on #${c.waits_on} "${c.waits_on_title}", due ${c.waits_on_due}`) } : {}),
    },
    project: p,
    handoff: getHandoff(project),
    tasks: {
      doing: open.filter((t) => t.status === "doing"),
      ready: open.filter((t) => t.status === "todo" && t.waiting_on.length === 0),
      waiting: open.filter((t) => t.status === "todo" && t.waiting_on.length > 0),
      blocked: open.filter((t) => t.status === "blocked"),
    },
    recently_closed: recentlyDone,
    recent_sessions: recent,
    decisions,
  };
}

export function search(q: string, project?: string) {
  if (project) requireProject(project);
  const like = `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
  const pf = project ? "AND project = ?" : "";
  const a = project ? [like, like, like, project] : [like, like, like];
  // "107", "#107" or "#107 #112": those tasks by number first, then the text matches.
  const ids = /^[\s,#\d]+$/.test(q) ? [...new Set((q.match(/\d+/g) ?? []).map(Number))].slice(0, 30) : [];
  const byId = ids.map((id) => db.query(`SELECT * FROM tasks WHERE id = ? ${pf}`).get(...(project ? [id, project] : [id])) as TaskRow | null).filter((r): r is TaskRow => !!r);
  // For numbers, the rest are tasks that wait on them or mention "#107"; for words, title/body/tags matches.
  const text = ids.length
    ? ids.flatMap((id) => (db.query(`SELECT * FROM tasks WHERE (title LIKE ? OR body LIKE ? OR depends_on LIKE ?) ${pf} ORDER BY id DESC LIMIT 60`)
        .all(...[`%#${id}%`, `%#${id}%`, `%${id}%`, ...(project ? [project] : [])]) as TaskRow[])
        .filter((r) => !ids.includes(r.id) && (shapeTask(r).depends_on.includes(id) || new RegExp(`#${id}(?!\\d)`).test(`${r.title} ${r.body}`))))
        .filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
    : (db.query(`SELECT * FROM tasks WHERE (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\') ${pf} ORDER BY id DESC LIMIT 30`).all(...a) as TaskRow[]);
  const ta = project ? [like, like, project] : [like, like];
  return {
    tasks: withReadiness([...byId, ...text].slice(0, 30).map(shapeTask)),
    decisions: db.query(`SELECT id, project, title, body FROM decisions WHERE (title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\') ${pf} ORDER BY id DESC LIMIT 20`).all(...ta),
    sessions: db.query(`SELECT id, project, source, summary FROM sessions WHERE (summary LIKE ? ESCAPE '\\' OR refs LIKE ? ESCAPE '\\') ${pf} ORDER BY id DESC LIMIT 20`).all(...ta),
  };
}

// ---------- graph ----------
// Everything the graph view needs: tasks (all statuses) of one project or of all, plus tasks of other projects that
// they depend on (marked external), and decisions with the task numbers they mention (#107).
export function graph(project?: string, group?: string) {
  if (project) requireProject(project);
  const inGroup = group !== undefined ? (db.query("SELECT slug FROM projects WHERE grp = ?").all(group) as { slug: string }[]).map((r) => r.slug) : null;
  const sel = project ? [project] : inGroup;
  const ph = sel ? sel.map(() => "?").join(",") || "NULL" : "";
  const rows = (sel
    ? db.query(`SELECT * FROM tasks WHERE project IN (${ph}) ORDER BY id LIMIT 3000`).all(...sel)
    : db.query("SELECT * FROM tasks ORDER BY id LIMIT 3000").all()) as TaskRow[];
  const tasks: (Task & { external?: boolean })[] = rows.map(shapeTask);
  const have = new Set(tasks.map((t) => t.id));
  for (const t of [...tasks]) for (const d of t.depends_on) if (!have.has(d)) {
    const r = db.query("SELECT * FROM tasks WHERE id = ?").get(d) as TaskRow | null;
    if (r) { tasks.push({ ...shapeTask(r), external: true }); have.add(d); }
  }
  const decisions = (sel
    ? db.query(`SELECT id, project, title, body, source, created_at FROM decisions WHERE project IN (${ph}) ORDER BY id`).all(...sel)
    : db.query("SELECT id, project, title, body, source, created_at FROM decisions ORDER BY id").all()) as any[];
  return {
    tasks: withDue(withReadiness(tasks)).map((t) => ({ ...t, body: undefined, notes: undefined })),
    decisions: decisions.map((d) => ({
      id: d.id, project: d.project, title: d.title, source: d.source, created_at: iso(d.created_at),
      refs: [...new Set([...`${d.title} ${d.body}`.matchAll(/#(\d+)/g)].map((m) => Number(m[1])))].filter((n) => have.has(n)),
    })),
  };
}

// ---------- history / feed / markdown context ----------
export function handoffHistory(project: string) {
  requireProject(project);
  return db.query("SELECT version, source, created_at, length(body) AS size FROM handoffs WHERE project = ? ORDER BY version DESC LIMIT 100")
    .all(project).map((r: any) => ({ ...r, created_at: iso(r.created_at) }));
}

export function handoffVersion(project: string, version: number) {
  requireProject(project);
  const r = db.query("SELECT version, body, source, created_at FROM handoffs WHERE project = ? AND version = ?").get(project, version) as any;
  if (!r) throw new UserError(`Handoff v${version} not found`);
  return { ...r, created_at: iso(r.created_at) };
}

// Everything that happened, newest first: task notes, new tasks, sessions, handoff versions, decisions.
export function feed(project?: string, limit = 60) {
  if (project) requireProject(project);
  const pf = project ? "WHERE project = ?" : "";
  const args = project ? [project, project, project, project, project, project, project, limit] : [limit];
  const sql = `
    SELECT * FROM (
      SELECT 'note' AS kind, t.project, n.created_at AS at, n.source, t.id AS ref, t.title AS title, n.body AS text
        FROM task_notes n JOIN tasks t ON t.id = n.task_id ${project ? "WHERE t.project = ?" : ""}
      UNION ALL
      SELECT 'task', project, created_at, source, id, title, '' FROM tasks ${pf}
      UNION ALL
      SELECT 'session', project, created_at, source, id, '', summary FROM sessions ${pf}
      UNION ALL
      SELECT 'handoff', project, created_at, source, version, '', '' FROM handoffs ${pf}
      UNION ALL
      SELECT 'decision', project, created_at, source, id, title, body FROM decisions ${pf}
      UNION ALL
      SELECT 'rules', project, created_at, source, version, title, '' FROM rules ${pf}
      UNION ALL
      SELECT 'rule asked', project, created_at, source, id, title, why FROM rule_changes ${pf}
    ) ORDER BY at DESC LIMIT ?`;
  const a = project ? args : [limit];
  return db.query(sql).all(...a).map((r: any) => ({ ...r, at: iso(r.at) }));
}

const line = (t: { id: number; title: string; priority: number; tags: string[] }) =>
  `- #${t.id} ${t.title}${t.priority <= 1 ? ` (P${t.priority})` : ""}${t.tags.length ? ` [${t.tags.join(", ")}]` : ""}`;

export function contextMarkdown(project: string) {
  const c = getContext(project, 3);
  const out: string[] = [`# densho context: ${project}`, ""];
  // rules first: Claude Code may cut a long session-start text, and these must survive
  out.push("## Base rules", "", ...(c.base_rules.body ? [c.base_rules.body, ""] : []), c.base_rules.note, "");
  out.push(c.rules.version ? `## Rules (v${c.rules.version}) — this project's own; they add to the base rules, never loosen them\n\n${c.rules.body.trim()}` : `## Rules\n\n${c.rules.note}`, "");
  out.push("## Premade rules", "", ...(c.premade_rules.body ? [c.premade_rules.body, ""] : []), c.premade_rules.note, ...(c.premade_rules.off ? [`Off: ${c.premade_rules.off.join(" · ")}`] : []), "");
  if (c.rule_changes_waiting) out.push("## Rule changes waiting for the person (not in force)", ...c.rule_changes_waiting.map((r: any) => `- [${r.id}] ${r.title}${r.person_asks ? `\n  The person asks: ${r.person_asks} → answer, then propose_rule_change with replaces ${r.id}` : ""}`), "");
  if (c.rule_changes_refused) out.push("## Rule changes the person refused (don't propose them again)", ...c.rule_changes_refused.map((r: any) => `- ${r.title}${r.person_said ? `: ${r.person_said}` : ""}`), "");
  out.push(c.handoff ? `## Handoff (v${c.handoff.version}, ${c.handoff.created_at})\n\n${c.handoff.body.trim()}` : "## Handoff\n\n(none yet)");
  const sec = (name: string, list: any[], extra = (_: any) => "") => {
    if (!list.length) return;
    out.push("", `## ${name}`, ...list.map((t) => line(t) + extra(t)));
  };
  sec("Doing", c.tasks.doing);
  sec("Ready", c.tasks.ready);
  sec("Blocked", c.tasks.blocked);
  sec("Waiting on dependencies", c.tasks.waiting, (t) => ` ← waits on ${t.waiting_on.map((i: number) => "#" + i).join(", ")}`);
  if (c.recent_sessions.length) {
    out.push("", "## Recent sessions");
    for (const s of c.recent_sessions) out.push(`- ${s.created_at} (${s.source}): ${s.summary.replace(/\n+/g, " ")}`);
  }
  out.push("", `Use the densho MCP tools to update tasks (source "code"), log_session before you finish, write_handoff with expected_version ${c.handoff?.version ?? 0}.`);
  return out.join("\n");
}
