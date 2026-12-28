// A project's rules: the standing instructions Claude follows in it, in versions.
// Claude can only PROPOSE a change, one rule at a time, with everything the person needs to judge it (what it says now,
// what it will say, why, for, against, what happens on a no). Only the person, signed in to the app, can accept it.
import { db, now } from "./db";
import { BASE, BASE_NOTE } from "./base-rules";
import { UserError, requireProject as requireRealProject, type Source } from "./store";

/** The base rules, for every project, are kept under this name (not a possible slug). */
export const BASE_ID = "_base";
const requireProject = (p: string) => { if (p !== BASE_ID) requireRealProject(p); };

const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString() : null);
export const MAX_RULES = 60_000;

type Row = {
  id: number; project: string; title: string; context: string; before: string; after: string; why: string; pros: string; cons: string;
  if_rejected: string; source: string; status: "pending" | "accepted" | "rejected" | "withdrawn"; question: string; answer: string;
  created_at: number; decided_at: number | null; version: number | null;
};

export function getRules(project: string) {
  const r = db.query("SELECT version, body, title, source, created_at FROM rules WHERE project = ? ORDER BY version DESC LIMIT 1").get(project) as any;
  return r ? { ...r, created_at: iso(r.created_at) } : null;
}

const count = (text: string, part: string) => { let n = 0; for (let i = text.indexOf(part); i >= 0; i = text.indexOf(part, i + part.length)) n++; return n; };

/** The rules with one change applied, or an error that says what is wrong. before "" = add; after "" = remove. */
function apply(body: string, before: string, after: string): string {
  if (!before) return body.trim() ? `${body.trimEnd()}\n\n${after}` : after;
  const n = count(body, before);
  if (n === 0) throw new UserError("`before` is not in the current rules. Copy the text exactly as get_context gives it (rules.body).");
  if (n > 1) throw new UserError(`\`before\` appears ${n} times in the rules. Include more of the text around it so it is unique.`);
  const i = body.indexOf(before);
  const out = body.slice(0, i) + after + body.slice(i + before.length);
  return after ? out : out.replace(/\n{3,}/g, "\n\n").trim();
}
const fits = (project: string, r: Row) => { try { apply(getRules(project)?.body ?? "", r.before, r.after); return true; } catch { return false; } };

const shape = (r: Row) => ({
  id: r.id, project: r.project, title: r.title, kind: !r.before ? "add" : !r.after ? "remove" : "change",
  context: r.context, before: r.before, after: r.after, why: r.why, pros: JSON.parse(r.pros) as string[], cons: JSON.parse(r.cons) as string[],
  if_rejected: r.if_rejected, source: r.source, status: r.status, ...(r.question ? { question: r.question } : {}), ...(r.answer ? { answer: r.answer } : {}),
  created_at: iso(r.created_at), decided_at: iso(r.decided_at), ...(r.version ? { version: r.version } : {}),
});

const pendingRows = (project: string) => db.query("SELECT * FROM rule_changes WHERE project = ? AND status = 'pending' ORDER BY id").all(project) as Row[];
const row = (id: number) => {
  const r = db.query("SELECT * FROM rule_changes WHERE id = ?").get(id) as Row | null;
  if (!r) throw new UserError(`Rule change ${id} not found`);
  return r;
};

/** For the app: the rules, what waits for an answer, and what was answered before. */
export function rulesPage(project: string) {
  requireProject(project);
  return {
    rules: getRules(project),
    pending: pendingRows(project).map((r) => ({ ...shape(r), outdated: !fits(project, r) })),
    answered: (db.query("SELECT * FROM rule_changes WHERE project = ? AND status IN ('accepted','rejected') ORDER BY decided_at DESC, id DESC LIMIT 30").all(project) as Row[]).map(shape),
    ...(project === BASE_ID ? { suggested: BASE } : { base: getRules(BASE_ID) }),
    versions: db.query("SELECT version, title, source, created_at FROM rules WHERE project = ? ORDER BY version DESC").all(project).map((r: any) => ({ ...r, created_at: iso(r.created_at) })),
  };
}
export function rulesVersion(project: string, version: number) {
  requireProject(project);
  const r = db.query("SELECT version, body, title, source, created_at FROM rules WHERE project = ? AND version = ?").get(project, version) as any;
  if (!r) throw new UserError(`Rules v${version} not found`);
  return { ...r, created_at: iso(r.created_at) };
}

/** For get_context: base rules, the project's own, then what is still open, then what the person refused lately. */
export function rulesForContext(project: string) {
  const base = getRules(BASE_ID), rules = getRules(project);
  const open = pendingRows(project), said_no = db.query("SELECT * FROM rule_changes WHERE project = ? AND status = 'rejected' ORDER BY decided_at DESC, id DESC LIMIT 5").all(project) as Row[];
  return {
    base_rules: base?.body ? { version: base.version, body: base.body, note: BASE_NOTE } : { version: base?.version ?? 0, body: "", note: "No base rules. The person can set them in the densho app (rules → base rules)." },
    rules: rules ?? { version: 0, body: "", note: "This project has no rules of its own yet. When a lasting one comes up, suggest it with propose_rule_change." },
    ...(open.length ? { rule_changes_waiting: open.map((r) => ({ id: r.id, title: r.title, before: r.before, after: r.after, by: r.source,
      ...(r.question ? { person_asks: r.question, note: "The person asked this before deciding. Answer them, and send the change again with propose_rule_change (replaces: this id), with the answer in it." } : { note: "Not in force: the rules above hold until the person accepts it in the densho app." }) })) } : {}),
    ...(said_no.length ? { rule_changes_refused: said_no.map((r) => ({ title: r.title, after: r.after, ...(r.answer ? { person_said: r.answer } : {}), at: iso(r.decided_at) })) } : {}),
  };
}

export function proposeRule(a: { project: string; title: string; context: string; before: string; after: string; why: string; pros: string[]; cons: string[]; if_rejected: string; source: Source; replaces?: number }) {
  if (a.project === BASE_ID) throw new UserError("The base rules can't be changed or proposed by an AI. Only the person changes them, by hand in the densho app. A rule for one project can add to them, not loosen them.");
  requireProject(a.project);
  const t = (k: "title" | "context" | "why" | "if_rejected", min: number, max: number) => {
    const v = a[k].trim();
    if (v.length < min) throw new UserError(`${k}: too short. The person decides from this text alone; write it so that someone tired, with other projects in mind, understands it.`);
    if (v.length > max) throw new UserError(`${k}: at most ${max} characters`);
    return v;
  };
  const items = (k: "pros" | "cons") => {
    const v = a[k].map((x) => x.trim()).filter(Boolean);
    if (!v.length || v.some((x) => x.length < 8)) throw new UserError(`${k}: at least one real point, in a full phrase. Every change has something for it and something against it.`);
    return v;
  };
  const before = a.before.trim(), after = a.after.trim();
  if (!before && !after) throw new UserError("Give `after` (a new rule), or `before` and `after` (a change), or `before` alone (a removal)");
  if (before === after) throw new UserError("`before` and `after` are the same");
  const f = { title: t("title", 4, 160), context: t("context", 30, 1500), why: t("why", 30, 3000), if_rejected: t("if_rejected", 10, 1500), pros: items("pros"), cons: items("cons") };
  const next = apply(getRules(a.project)?.body ?? "", before, after);
  if (next.length > MAX_RULES) throw new UserError(`The rules would be ${next.length} characters; the limit is ${MAX_RULES}`);
  const open = pendingRows(a.project);
  if (a.replaces !== undefined && !open.some((r) => r.id === a.replaces)) throw new UserError(`replaces: rule change ${a.replaces} is not waiting in ${a.project}`);
  const same = open.find((r) => r.id !== a.replaces && r.before === before && r.after === after);
  if (same) throw new UserError(`The same change is already waiting for the person (id ${same.id})`);
  if (open.length - (a.replaces !== undefined ? 1 : 0) >= 10) throw new UserError("10 rule changes already wait for the person in this project. Let them answer those first.");
  const id = db.transaction(() => {
    if (a.replaces !== undefined) db.query("UPDATE rule_changes SET status = 'withdrawn', decided_at = ? WHERE id = ?").run(now(), a.replaces);
    return Number(db.query(`INSERT INTO rule_changes (project, title, context, before, after, why, pros, cons, if_rejected, source, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`).run(a.project, f.title, f.context, before, after, f.why, JSON.stringify(f.pros), JSON.stringify(f.cons), f.if_rejected, a.source, now()).lastInsertRowid);
  })();
  return {
    id, project: a.project, status: "waiting for the person",
    note: "Nothing has changed yet; keep following the current rules. Now explain it to the person in this conversation too, in their language: which project, what the rule says now, what it would say, why, what is good and what is bad about it, and what happens if they say no. Then tell them to answer in the densho app (project → rules). You cannot accept it for them, even if they say yes here.",
  };
}

export function withdrawRule(id: number) {
  const r = row(id);
  if (r.status !== "pending") throw new UserError(`Rule change ${id} is already ${r.status}`);
  db.query("UPDATE rule_changes SET status = 'withdrawn', decided_at = ? WHERE id = ?").run(now(), id);
  return { withdrawn: true, id };
}

// ---- the person only (the API lets a signed-in browser session through, never a token) ----
const insert = (project: string, body: string, title: string, source: string) => {
  const version = (getRules(project)?.version ?? 0) + 1;
  db.query("INSERT INTO rules (project, version, body, title, source, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(project, version, body, title, source, now());
  return version;
};
export function answerRule(id: number, what: unknown, text = "") {
  const r = row(id), note = String(text ?? "").trim().slice(0, 2000);
  if (r.status !== "pending") throw new UserError(`This change is already ${r.status}`);
  if (what === "ask") {
    if (!note) throw new UserError("Write what you want to know");
    db.query("UPDATE rule_changes SET question = ? WHERE id = ?").run(note, id);
    return { id, asked: true };
  }
  if (what === "reject") {
    db.query("UPDATE rule_changes SET status = 'rejected', answer = ?, decided_at = ? WHERE id = ?").run(note, now(), id);
    return { id, rejected: true };
  }
  if (what !== "accept") throw new UserError("answer: accept, reject or ask");
  let body: string;
  try { body = apply(getRules(r.project)?.body ?? "", r.before, r.after); }
  catch { throw new UserError("The rules have changed since this was written, so it no longer fits. Say no, or ask Claude to propose it again."); }
  return db.transaction(() => {
    const version = insert(r.project, body, r.title, r.source);
    db.query("UPDATE rule_changes SET status = 'accepted', answer = ?, decided_at = ?, version = ? WHERE id = ?").run(note, now(), version, id);
    return { id, accepted: true, version };
  })();
}
export function writeRules(project: string, body: unknown, expected: unknown) {
  requireProject(project);
  if (typeof body !== "string") throw new UserError("body: the text of the rules");
  if (body.length > MAX_RULES) throw new UserError(`rules: at most ${MAX_RULES} characters`);
  const cur = getRules(project);
  if (expected !== (cur?.version ?? 0)) throw new UserError(`The rules changed since you opened them (now v${cur?.version ?? 0}). Copy your text, cancel and edit again.`);
  if ((cur?.body ?? "") === body.trim()) throw new UserError("Nothing changed");
  return { project, version: insert(project, body.trim(), "edited by hand", "me") };
}
