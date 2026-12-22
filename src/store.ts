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
  tags: string; depends_on: string; source: Source; created_at: number; updated_at: number; closed_at: number | null;
};

function shapeTask(r: TaskRow) {
  return {
    id: r.id, project: r.project, title: r.title, body: r.body, status: r.status, priority: r.priority,
    tags: JSON.parse(r.tags) as string[], depends_on: JSON.parse(r.depends_on) as number[], source: r.source,
    created_at: iso(r.created_at), updated_at: iso(r.updated_at), closed_at: iso(r.closed_at),
  };
}
export type Task = ReturnType<typeof shapeTask>;

// ---------- projects ----------
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

export function listProjects() {
  const reqs = deleteRequests();
  return db.query(`
    SELECT p.slug, p.name, p.description, p.grp AS "group",
      (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status IN ('todo','doing','blocked')) AS open_tasks,
      (SELECT MAX(created_at) FROM sessions s WHERE s.project = p.slug) AS last_session
    FROM projects p ORDER BY p.grp = '', lower(p.grp), p.slug`).all().map((r: any) => ({ ...r, last_session: iso(r.last_session), delete_request: reqs[r.slug] ?? null }));
}

export function requireProject(slug: string) {
  const p = db.query("SELECT slug FROM projects WHERE slug = ?").get(slug);
  if (!p) {
    const known = listProjects().map((x) => x.slug).join(", ") || "(none yet)";
    throw new UserError(`Unknown project "${slug}". Known projects: ${known}. Use create_project first.`);
  }
}

const cleanGroup = (g: string) => { const v = g.trim().replace(/\s+/g, " "); if (v.length > 80) throw new UserError("group: at most 80 characters"); return v; };

export function createProject(slug: string, name: string, description = "", group = "") {
  if (!SLUG.test(slug)) throw new UserError("slug must be lowercase letters, digits and dashes (max 63)");
  if (db.query("SELECT 1 FROM projects WHERE slug = ?").get(slug)) throw new UserError(`Project "${slug}" already exists`);
  const grp = cleanGroup(group);
  db.query("INSERT INTO projects (slug, name, description, grp, created_at) VALUES (?, ?, ?, ?, ?)").run(slug, name, description, grp, now());
  return { slug, name, description, group: grp };
}

// Rename a project, change its one-liner or the group (umbrella) it belongs to. The slug never changes.
export function updateProject(slug: string, f: { name?: string; description?: string; group?: string }) {
  requireProject(slug);
  if (f.name !== undefined) { if (!f.name.trim()) throw new UserError("name cannot be empty"); db.query("UPDATE projects SET name = ? WHERE slug = ?").run(f.name.trim(), slug); }
  if (f.description !== undefined) db.query("UPDATE projects SET description = ? WHERE slug = ?").run(f.description.trim(), slug);
  if (f.group !== undefined) db.query("UPDATE projects SET grp = ? WHERE slug = ?").run(cleanGroup(f.group), slug);
  const r = db.query('SELECT slug, name, description, grp AS "group" FROM projects WHERE slug = ?').get(slug);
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
  };
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${slug}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(file, JSON.stringify(saved, null, 1));
  const contents = projectContents(slug);
  db.transaction(() => {
    if (ids.length) db.query(`DELETE FROM task_notes WHERE task_id IN (${ids.map(() => "?").join(",")})`).run(...ids);
    for (const t of ["tasks", "handoffs", "sessions", "decisions"]) db.query(`DELETE FROM ${t} WHERE project = ?`).run(slug);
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
    projects: ["slug", "name", "description", "grp", "created_at"],
    tasks: ["id", "project", "title", "body", "status", "priority", "tags", "depends_on", "source", "created_at", "updated_at", "closed_at"],
    task_notes: ["id", "task_id", "body", "source", "created_at"],
    handoffs: ["id", "project", "version", "body", "source", "created_at"],
    sessions: ["id", "project", "source", "summary", "refs", "created_at"],
    decisions: ["id", "project", "title", "body", "source", "created_at"],
  };
  const count = { projects: 0, tasks: 0, task_notes: 0, handoffs: 0, sessions: 0, decisions: 0 } as Record<keyof typeof COLS & string, number> & { tasks: number; decisions: number; handoffs: number; sessions: number };
  db.transaction(() => {
    for (const [t, cols] of Object.entries(COLS)) {
      const rows = Array.isArray(saved[t]) ? saved[t] : [];
      const q = db.query(`INSERT INTO ${t} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`);
      for (const r of rows) q.run(...cols.map((c) => (r[c] === undefined ? (c === "grp" ? "" : null) : r[c])));
      count[t] = rows.length;
    }
  })();
  return { restored: true, project: slug, ...count };
}

// ---------- tasks ----------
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
  depends_on?: number[]; status?: Status; source: Source;
}) {
  requireProject(a.project);
  const deps = [...new Set(a.depends_on ?? [])];
  checkDeps(a.project, deps);
  const t = now();
  const status = a.status ?? "todo";
  const res = db.query(`INSERT INTO tasks (project, title, body, status, priority, tags, depends_on, source, created_at, updated_at, closed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    a.project, a.title, a.body ?? "", status, a.priority ?? 2, JSON.stringify(a.tags ?? []), JSON.stringify(deps),
    a.source, t, t, status === "done" || status === "dropped" ? t : null,
  );
  return shapeTask(getTaskRow(Number(res.lastInsertRowid)));
}

export function updateTask(a: {
  id: number; source: Source; title?: string; body?: string; status?: Status; priority?: number;
  tags?: string[]; depends_on?: number[]; note?: string;
}) {
  const cur = getTaskRow(a.id);
  const deps = a.depends_on ? [...new Set(a.depends_on)] : undefined;
  if (deps) checkDeps(cur.project, deps, cur.id);
  const status = a.status ?? cur.status;
  const t = now();
  const closing = status === "done" || status === "dropped";
  db.transaction(() => {
    db.query(`UPDATE tasks SET title = ?, body = ?, status = ?, priority = ?, tags = ?, depends_on = ?, updated_at = ?, closed_at = ? WHERE id = ?`).run(
      a.title ?? cur.title, a.body ?? cur.body, status, a.priority ?? cur.priority,
      a.tags ? JSON.stringify(a.tags) : cur.tags, deps ? JSON.stringify(deps) : cur.depends_on, t,
      closing ? (cur.closed_at ?? t) : null, cur.id,
    );
    const changes: string[] = [];
    if (a.status && a.status !== cur.status) changes.push(`status ${cur.status} → ${a.status}`);
    const text = [changes.join("; "), a.note ?? ""].filter(Boolean).join(" — ");
    if (text) db.query("INSERT INTO task_notes (task_id, body, source, created_at) VALUES (?, ?, ?, ?)").run(cur.id, text, a.source, t);
  })();
  return getTask(cur.id);
}

/** Short answer for writes: enough to confirm and to reference, without body or history. */
export function compactTask(id: number) {
  const r = db.query("SELECT id, project, title, status, priority, depends_on, updated_at FROM tasks WHERE id = ?").get(id) as any;
  if (!r) throw new UserError(`Task #${id} not found`);
  return { id: r.id, project: r.project, title: r.title, status: r.status, priority: r.priority, depends_on: JSON.parse(r.depends_on), updated_at: iso(r.updated_at) };
}

type BatchItem = { key?: string; title: string; body?: string; priority?: number; tags?: string[]; status?: Status; depends_on?: number[]; depends_on_keys?: string[] };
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
      const t = createTask({ project, title: it.title, body: it.body, priority: it.priority, tags: it.tags, status: it.status, depends_on: it.depends_on, source });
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
  return { created: out.length, tasks: out };
}

export function getTask(id: number) {
  const task = shapeTask(getTaskRow(id));
  const notes = db.query("SELECT body, source, created_at FROM task_notes WHERE task_id = ? ORDER BY id").all(id)
    .map((n: any) => ({ ...n, created_at: iso(n.created_at) }));
  return { ...task, notes };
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
  return (db.query(sql).all(...args) as TaskRow[]).map(shapeTask);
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
  const p = db.query("SELECT slug, name, description FROM projects WHERE slug = ?").get(project);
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
  return {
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
    tasks: withReadiness(tasks).map((t) => ({ ...t, body: undefined, notes: undefined })),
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
  const args = project ? [project, project, project, project, project, limit] : [limit];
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
    ) ORDER BY at DESC LIMIT ?`;
  const a = project ? args : [limit];
  return db.query(sql).all(...a).map((r: any) => ({ ...r, at: iso(r.at) }));
}

const line = (t: { id: number; title: string; priority: number; tags: string[] }) =>
  `- #${t.id} ${t.title}${t.priority <= 1 ? ` (P${t.priority})` : ""}${t.tags.length ? ` [${t.tags.join(", ")}]` : ""}`;

export function contextMarkdown(project: string) {
  const c = getContext(project, 3);
  const out: string[] = [`# densho context: ${project}`, ""];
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
