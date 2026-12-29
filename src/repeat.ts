// A write whose answer got lost on the way (sleeping laptop, frozen tunnel) may have been written or not, and Claude
// can't tell which. So the same call again, unchanged, is safe: densho finds what it wrote a moment ago and answers with it.
// Never for the person in the app (source "me"): whoever types the same thing twice means it.
import { db } from "./db";
import * as S from "./store";

const WINDOW = 10 * 60; // seconds
const since = () => Math.floor(Date.now() / 1000) - WINDOW;
const person = (source: string) => source === "me";
export const REPEATED = "This is the same call as a moment ago and it was already written. Nothing was added twice.";
const mark = <T extends object>(r: T) => ({ ...r, repeated: REPEATED });

const closed = (s: string) => s === "done" || s === "dropped";
function sameTask(project: string, source: string, t: any, used = new Set<number>()): number | null {
  const rows = db.query("SELECT id, status FROM tasks WHERE project = ? AND source = ? AND title = ? AND body = ? AND created_at >= ? ORDER BY id")
    .all(project, source, t.title, t.body ?? "", since()) as { id: number; status: string }[];
  // finished or dropped since: then the same title again is a new task
  return rows.find((r) => !used.has(r.id) && (!closed(r.status) || r.status === t.status))?.id ?? null;
}

export function createTask(a: any) {
  const id = person(a.source) ? null : sameTask(a.project, a.source, a);
  return id === null ? { id: S.createTask(a).id as number, again: false } : { id, again: true };
}

export function createTasks(a: { project: string; tasks: any[]; source: string }) {
  if (person(a.source)) return S.createTasks(a.project, a.tasks, a.source as any);
  const used = new Set<number>();
  for (const t of a.tasks) {
    const id = sameTask(a.project, a.source, t, used);
    if (id === null) return S.createTasks(a.project, a.tasks, a.source as any); // all or nothing, like the write itself
    used.add(id);
  }
  if (!used.size) return S.createTasks(a.project, a.tasks, a.source as any);
  const ids = [...used];
  return mark({ created: 0, tasks: a.tasks.map((t, i) => ({ ...(t.key !== undefined ? { key: t.key } : {}), id: ids[i]!, title: t.title, status: S.compactTask(ids[i]!).status })) });
}

/** The fields of an update can be set twice without harm; only its note would be written again. */
export function updateTask(a: any) {
  const last = a.note && !person(a.source) ? db.query("SELECT body FROM task_notes WHERE task_id = ? AND source = ? AND created_at >= ? ORDER BY id DESC LIMIT 1").get(a.id, a.source, since()) as { body: string } | null : null;
  const cur = last ? db.query("SELECT status FROM tasks WHERE id = ?").get(a.id) as { status: string } | null : null;
  const again = !!last && (last.body === a.note || last.body.endsWith(` — ${a.note}`)) && (a.status === undefined || a.status === cur?.status);
  S.updateTask(again ? { ...a, note: undefined } : a);
  return again;
}

export function writeHandoff(a: any) {
  const cur = db.query("SELECT version, body, source, created_at FROM handoffs WHERE project = ? ORDER BY version DESC LIMIT 1").get(a.project) as any;
  if (cur && !person(a.source) && cur.body === a.body && cur.source === a.source && cur.created_at >= since()) return mark({ project: a.project, version: cur.version });
  return S.writeHandoff(a.project, a.body, a.source, a.expected_version);
}

export function logSession(a: any) {
  const r = person(a.source) ? null : db.query("SELECT id FROM sessions WHERE project = ? AND source = ? AND summary = ? AND refs = ? AND created_at >= ? ORDER BY id DESC LIMIT 1")
    .get(a.project, a.source, a.summary, JSON.stringify(a.refs ?? []), since()) as { id: number } | null;
  return r ? mark({ id: r.id }) : S.logSession(a.project, a.source, a.summary, a.refs ?? []);
}

export function addDecision(a: any) {
  const r = person(a.source) ? null : db.query("SELECT id FROM decisions WHERE project = ? AND source = ? AND title = ? AND body = ? AND created_at >= ? ORDER BY id DESC LIMIT 1")
    .get(a.project, a.source, a.title, a.body ?? "", since()) as { id: number } | null;
  return r ? mark({ id: r.id }) : S.addDecision(a.project, a.title, a.body ?? "", a.source);
}
export { mark };
