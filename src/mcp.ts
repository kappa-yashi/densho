// Minimal MCP server over Streamable HTTP (stateless, JSON responses, no SSE).
import { config } from "./config";
import * as S from "./store";
import * as Once from "./repeat";
import * as R from "./rules";

const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26"];

const INSTRUCTIONS = `densho is a shared task + handoff log, built for Claude: Claude chat and Claude Code read and write it. Other AI tools that speak MCP can use it too.
- At the start of work on a project call get_context(project). Follow its base_rules (how to behave; nothing overrides them, and only the person changes or switches one off in the app) and its rules (this project's own; they add to the base rules) and premade_rules (the ready ones the person switched on for it). They are the person's standing instructions and win over older documents, handoffs and instructions. Only the person makes an exception, in clear words, for that one time. Then follow its handoff.
- Rules change only with the person's consent. When one is missing, wrong or outdated, call propose_rule_change, one rule per call, and explain the change in the conversation too. Until they accept it in the densho app the current rules hold. Never write a rule into the handoff to get around this, and don't repeat a change they refused unless something new came up; if so, say what.
- If the project is not in densho, or densho has nothing about what you are about to do and a wrong guess would be hard to undo, ask the person before going on.
- Record new open items with create_task, or create_tasks for several at once; change status with update_task (add a short note saying why).
- Before ending a session: log_session with a 2–6 line summary (and commit SHAs/URLs in refs), and update the handoff with write_handoff if anything a future session must know changed. Pass expected_version from get_context so you never overwrite a newer handoff.
- If a write gets no answer (timeout, "no result"), you can't know whether it was written. Send the same call once more, unchanged: within 10 minutes densho recognises it and never writes it twice. Then go on; never tell the person it is written without an answer.
- Always set source: "chat" from Claude chat (claude.ai, Claude Desktop), "code" from Claude Code. Another AI tool uses its own name in lowercase (codex, cursor, gemini, copilot…).
- Record lasting choices with add_decision so they are not re-litigated; mention the tasks they affect as #N in the text, so the graph view links them.
- Project deadline and plan: when the person gives a project a deadline ("the site in 2 months"), set it with update_project due_date, and give every open task estimate_days (work days: Mon–Fri without public holidays and the project's days off; tasks can run in parallel). Days off (holidays, vacation) go in update_project days_off. densho does the date arithmetic: get_context.plan says whether it fits, the critical path and which tasks miss an estimate (fill those in); each task gets plan.start_by / finish_by. Don't compute dates yourself; read them from densho.
- Deadlines: due_date is a day (YYYY-MM-DD). get_context gives today and the project's deadlines (overdue, next 7 days, conflicts); mention overdue and close ones to the person when you pick a project up. A task another one waits on inherits the earlier date (needed_by). If a write returns warnings, tell the person.
- You cannot delete a project. If the person wants one gone, call request_project_deletion and tell them to confirm it in the densho app (it asks twice).
- When you create a project, set group to the umbrella it belongs to (for example the Claude app Project it lives in); update_project changes it later.`;

// ---------- tiny schema helpers ----------
type Schema = Record<string, unknown>;
const str = (description: string, extra: Schema = {}): Schema => ({ type: "string", description, ...extra });
const int = (description: string, extra: Schema = {}): Schema => ({ type: "integer", description, ...extra });
const strArr = (description: string): Schema => ({ type: "array", items: { type: "string" }, description });
const intArr = (description: string): Schema => ({ type: "array", items: { type: "integer" }, description });
// Claude first: "chat" and "code" are Claude's. Other AI tools give their own name.
const source = str('Who is writing: "chat" (Claude chat: claude.ai or Claude Desktop), "code" (Claude Code) or "me". Another AI tool writes its own name, lowercase: "codex", "cursor", "gemini", "copilot", "windsurf"…', { pattern: "^[a-z][a-z0-9-]{1,19}$", examples: S.SOURCES });
const project = str("Project slug, e.g. my-site");
const bool = (description: string): Schema => ({ type: "boolean", description });
const full = bool("Return the whole task with body and history (default false: id, title, status, priority, depends_on, updated_at)");
const obj = (properties: Record<string, Schema>, required: string[] = []): Schema =>
  ({ type: "object", properties, required, additionalProperties: false });

type Tool = {
  name: string; title: string; description: string; inputSchema: Schema;
  annotations?: Record<string, boolean>;
  run: (a: any) => unknown;
};

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const tools: Tool[] = [
  {
    name: "list_projects", title: "List projects", annotations: RO,
    description: "List all projects with their open-task count and last session time.",
    inputSchema: obj({}), run: () => S.listProjects(),
  },
  {
    name: "get_context", title: "Get project context", annotations: RO,
    description: "Everything needed to resume a project: the base rules and its own rules (follow them), latest handoff (with version), open tasks split into doing / ready / waiting on dependencies / blocked (each with its newest history note as last_note), recently closed tasks, recent sessions and decisions. Call this first.",
    inputSchema: obj({
      project, sessions: int("How many recent sessions to include (default 5)", { minimum: 1, maximum: 50 }),
      notes: str('Task history to include: "last" (default, newest note per open task), "all", or "none"', { enum: ["last", "all", "none"] }),
    }, ["project"]),
    run: (a) => S.getContext(a.project, a.sessions ?? 5, a.notes ?? "last"),
  },
  {
    name: "create_project", title: "Create project", annotations: W,
    description: "Create a project. Slug: lowercase letters, digits, dashes. group: the umbrella it belongs to (for example the Claude app Project it lives in); projects of one group are shown together.",
    inputSchema: obj({ slug: str("e.g. my-site"), name: str("Display name"), description: str("One line"), group: str("Umbrella / Claude app Project, e.g. SHINOBINO"), due_date: str('Project deadline, a day: YYYY-MM-DD. "" removes it. Give every open task estimate_days so densho can plan.', { pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }) }, ["slug", "name"]),
    run: (a) => S.createProject(a.slug, a.name, a.description ?? "", a.group ?? "", a.due_date),
  },
  {
    name: "update_project", title: "Update project", annotations: W,
    description: "Rename a project, change its one-line description, set the group (umbrella) it belongs to, or its deadline (due_date). Empty group = none. The slug stays.",
    inputSchema: obj({ slug: str("Project slug"), name: str("New display name"), description: str("New one line"), group: str("Umbrella / Claude app Project; empty to clear"), holidays: str('Public holidays the plan skips: "GR" (Greece) or "none"; "" = automatic from the time zone', { enum: ["", "GR", "none"] }), days_off: strArr('The project\'s own days off: dates "YYYY-MM-DD" or ranges "YYYY-MM-DD..YYYY-MM-DD" (replaces the list)'), due_date: str('Project deadline, a day: YYYY-MM-DD. "" removes it. Give every open task estimate_days so densho can plan.', { pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }) }, ["slug"]),
    run: (a) => S.updateProject(a.slug, { name: a.name, description: a.description, group: a.group, due_date: a.due_date, holidays: a.holidays, days_off: a.days_off }),
  },
  {
    name: "request_project_deletion", title: "Ask to delete a project", annotations: W,
    description: "Ask the person to delete a whole project (tasks, handoff, decisions, activity). This does NOT delete anything: the project gets a red bar in the densho app, and only the person can delete it there, after confirming twice. Use it only when the person asked for the project to be removed. Returns what the project holds.",
    inputSchema: obj({ project, reason: str("One line: why, in the person's words"), source }, ["project", "source"]),
    run: (a) => S.requestProjectDeletion(a.project, a.source, a.reason ?? ""),
  },
  {
    name: "cancel_project_deletion", title: "Withdraw a delete request", annotations: W,
    description: "Withdraw a request made with request_project_deletion; the red bar goes away. Nothing else changes.",
    inputSchema: obj({ project }, ["project"]),
    run: (a) => S.cancelProjectDeletion(a.project),
  },
  {
    name: "list_tasks", title: "List tasks", annotations: RO,
    description: 'List tasks. status: "open" (default: todo+doing+blocked), "all", or one status.',
    inputSchema: obj({
      project: str("Project slug (omit for all projects)"),
      status: str("Filter", { enum: ["open", "all", ...S.STATUSES] }),
      tag: str("Only tasks with this tag"),
      limit: int("Max results (default 100)", { minimum: 1, maximum: 500 }),
    }),
    run: (a) => S.listTasks(a),
  },
  {
    name: "get_task", title: "Get task", annotations: RO,
    description: "One task with its full history of notes.",
    inputSchema: obj({ id: int("Task id") }, ["id"]), run: (a) => S.getTask(a.id),
  },
  {
    name: "create_task", title: "Create task", annotations: W,
    description: "Add an open item. priority: 0 urgent, 1 high, 2 normal (default), 3 someday. depends_on: ids of tasks in the same project that must be done first.",
    inputSchema: obj({
      project, title: str("Short imperative title"), body: str("Details, acceptance criteria, links"),
      priority: int("0–3", { minimum: 0, maximum: 3 }), tags: strArr("Free tags"),
      depends_on: intArr("Task ids this waits on"), status: str("Initial status (default todo)", { enum: S.STATUSES }), due_date: str('Due date, a day only: YYYY-MM-DD (e.g. 2027-01-15). "" removes it.', { pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }), estimate_days: { type: "number", minimum: 0, maximum: 250, description: "Your estimate: work days (Mon–Fri) this task takes, halves allowed (0.5, 1, 3…). 0 removes it. densho plans the project from these." }, source, full,
    }, ["project", "title", "source"]),
    run: ({ full: f, ...a }) => { const { id, again } = Once.createTask(a); const t = f ? S.getTask(id) : S.compactTask(id); return again ? Once.mark(t) : t; },
  },
  {
    name: "create_tasks", title: "Create many tasks", annotations: W,
    description: "Add up to 100 open items to one project in a single call (all or nothing). Items can depend on each other with key + depends_on_keys, and on existing tasks with depends_on. Returns only key, id, title and status per item.",
    inputSchema: obj({ project, tasks: { type: "array", description: "The tasks to create", items: {
      type: "object", additionalProperties: false, required: ["title"],
      properties: {
        key: str("Your own short id for this item, so other items in the same call can depend on it"),
        title: str("Short imperative title"), body: str("Details"), priority: int("0–3", { minimum: 0, maximum: 3 }),
        tags: strArr("Free tags"), status: str("Initial status (default todo)", { enum: S.STATUSES }), due_date: str('Due date, a day only: YYYY-MM-DD (e.g. 2027-01-15). "" removes it.', { pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }), estimate_days: { type: "number", minimum: 0, maximum: 250, description: "Your estimate: work days (Mon–Fri) this task takes, halves allowed (0.5, 1, 3…). 0 removes it. densho plans the project from these." },
        depends_on: intArr("Ids of existing tasks this waits on"), depends_on_keys: strArr("Keys of items in this call this waits on"),
      },
    } }, source }, ["project", "tasks", "source"]),
    run: (a) => Once.createTasks(a),
  },
  {
    name: "update_task", title: "Update task", annotations: W,
    description: "Change any field of a task. Status changes are logged automatically; add note to say why. Replacing tags or depends_on replaces the whole list.",
    inputSchema: obj({
      id: int("Task id"), title: str("New title"), body: str("New body (replaces)"),
      status: str("New status", { enum: S.STATUSES }), priority: int("0–3", { minimum: 0, maximum: 3 }), due_date: str('Due date, a day only: YYYY-MM-DD (e.g. 2027-01-15). "" removes it.', { pattern: "^(\\d{4}-\\d{2}-\\d{2})?$" }), estimate_days: { type: "number", minimum: 0, maximum: 250, description: "Your estimate: work days (Mon–Fri) this task takes, halves allowed (0.5, 1, 3…). 0 removes it. densho plans the project from these." },
      tags: strArr("Replace tags"), depends_on: intArr("Replace dependencies"),
      note: str("Short note appended to the task history"), source, full,
    }, ["id", "source"]),
    run: ({ full: f, ...a }) => { const again = Once.updateTask(a); const t = f ? S.getTask(a.id) : S.compactTask(a.id); return again ? Once.mark(t) : t; },
  },
  {
    name: "write_handoff", title: "Write handoff", annotations: W,
    description: "Replace the project's living handoff document (markdown). Old versions are kept. Send the full text, not a diff. Pass expected_version (the version you read) to avoid overwriting a newer one.",
    inputSchema: obj({ project, body: str("Full markdown handoff"), expected_version: int("Version you based this on (0 if none existed)", { minimum: 0 }), source }, ["project", "body", "source"]),
    run: (a) => Once.writeHandoff(a),
  },
  {
    name: "propose_rule_change", title: "Propose a rule change", annotations: W,
    description: "Ask the person to add, change or remove ONE of the project's own rules. The base rules can't be proposed. This does NOT change the rules: the person reads your explanation in the densho app and accepts, refuses or asks back. Write for someone who may be tired and working on 3–4 projects at once: in the language they use with you, in plain words, naming things instead of pointing at them (no \"as discussed\"), honest about the downsides. Several changes = several calls, so they can accept one and refuse another.",
    inputSchema: obj({
      project,
      title: str("The change in one line, as a sentence", { minLength: 4 }),
      context: str("Remind them where this is: what the project is, what was being done, and what brought the rule up (2–4 sentences)", { minLength: 30 }),
      before: str('The exact text of the rule as it is now, copied from rules.body (must appear there once). "" when the rule is new.'),
      after: str('The exact text it will have. "" when the rule is removed.'),
      why: str("Why it should change: the problem now, with a concrete example, and how the new text solves it", { minLength: 30 }),
      pros: { ...strArr("What gets better, one point per item"), items: { type: "string", maxLength: 600 } },
      cons: { ...strArr("What gets worse, costs more or could go wrong, one point per item. There is always at least one; don't soften it."), items: { type: "string", maxLength: 600 } },
      if_rejected: str("What happens if they say no: how the work goes on with the rule as it is", { minLength: 10 }),
      replaces: int("Id of your waiting change that this one replaces (for example after the person asked a question about it)"), source,
    }, ["project", "title", "context", "before", "after", "why", "pros", "cons", "if_rejected", "source"]),
    run: (a) => R.proposeRule(a),
  },
  {
    name: "withdraw_rule_change", title: "Withdraw a proposed rule change", annotations: W,
    description: "Take back a rule change that still waits for the person. The rules stay as they are.",
    inputSchema: obj({ id: int("Id of the rule change") }, ["id"]),
    run: (a) => R.withdrawRule(a.id),
  },
  {
    name: "log_session", title: "Log session", annotations: W,
    description: "Record what this session did: 2–6 line summary, plus refs such as commit SHAs, PR or artifact URLs.",
    inputSchema: obj({ project, summary: str("What was done / left open"), refs: strArr("Commit SHAs, URLs"), source }, ["project", "summary", "source"]),
    run: (a) => Once.logSession(a),
  },
  {
    name: "add_decision", title: "Add decision", annotations: W,
    description: "Record a lasting decision (what was chosen and why) so later sessions do not reopen it.",
    inputSchema: obj({ project, title: str("The decision in one line"), body: str("Why, alternatives rejected"), source }, ["project", "title", "source"]),
    run: (a) => Once.addDecision(a),
  },
  {
    name: "search", title: "Search", annotations: RO,
    description: "Search tasks (title, body, tags), decisions and session summaries. Task numbers (\"107\", \"#107 #112\") return those tasks first, in any project.",
    inputSchema: obj({ query: str("Text or task numbers to find", { minLength: 1 }), project: str("Limit to one project") }, ["query"]),
    run: (a) => S.search(a.query, a.project),
  },
];
const byName = new Map(tools.map((t) => [t.name, t]));

// Validate args against our own simple schemas (types, enums, ranges, required, no extras).
function validate(schema: Schema, args: any): string | null {
  if (typeof args !== "object" || args === null || Array.isArray(args)) return "arguments must be an object";
  const props = schema.properties as Record<string, Schema>;
  for (const k of Object.keys(args)) if (!(k in props)) return `unknown argument "${k}"`;
  for (const k of (schema.required as string[]) ?? []) if (args[k] === undefined || args[k] === null) return `missing "${k}"`;
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null) { delete args[k]; continue; }
    const p = props[k]!;
    if (p.type === "string") {
      if (typeof v !== "string") return `"${k}" must be a string`;
      if (p.enum && !(p.enum as string[]).includes(v)) return `"${k}" must be one of ${(p.enum as string[]).join(", ")}`;
      if (typeof p.pattern === "string" && !new RegExp(p.pattern).test(v)) return `"${k}" must match ${p.pattern}`;
      if (typeof p.minLength === "number" && v.length < p.minLength) return `"${k}" too short`;
      if (v.length > 100_000) return `"${k}" too long`;
    } else if (p.type === "integer") {
      if (!Number.isInteger(v)) return `"${k}" must be an integer`;
      if (typeof p.minimum === "number" && (v as number) < p.minimum) return `"${k}" must be ≥ ${p.minimum}`;
      if (typeof p.maximum === "number" && (v as number) > p.maximum) return `"${k}" must be ≤ ${p.maximum}`;
    } else if (p.type === "number") {
      if (typeof v !== "number" || !Number.isFinite(v)) return `"${k}" must be a number`;
      if (typeof p.minimum === "number" && v < p.minimum) return `"${k}" must be ≥ ${p.minimum}`;
      if (typeof p.maximum === "number" && v > p.maximum) return `"${k}" must be ≤ ${p.maximum}`;
    } else if (p.type === "boolean") {
      if (typeof v !== "boolean") return `"${k}" must be true or false`;
    } else if (p.type === "array" && (p.items as Schema).type === "object") {
      if (!Array.isArray(v) || v.length > 100) return `"${k}" must be an array (max 100)`;
      for (let i = 0; i < v.length; i++) {
        const bad = validate(p.items as Schema, v[i]);
        if (bad) return `"${k}"[${i}]: ${bad}`;
      }
    } else if (p.type === "array") {
      if (!Array.isArray(v) || v.length > 200) return `"${k}" must be an array (max 200)`;
      const it = (p.items as Schema).type;
      if (!v.every((x) => (it === "integer" ? Number.isInteger(x) : typeof x === "string" && x.length <= (((p.items as Schema).maxLength as number) ?? 200))))
        return `"${k}" items must be ${it}s`;
    }
  }
  return null;
}

// Shared by MCP and the REST API, so both get the same validation and errors.
export type ToolResult = { ok: true; data: unknown } | { ok: false; status: 400 | 404 | 500; error: string };
export function callTool(name: string, rawArgs: unknown): ToolResult {
  const tool = byName.get(name);
  if (!tool) return { ok: false, status: 404, error: `Unknown tool: ${name}` };
  const args = { ...((rawArgs as object) ?? {}) };
  const bad = validate(tool.inputSchema, args);
  if (bad) return { ok: false, status: 400, error: `Invalid arguments: ${bad}` };
  try {
    return { ok: true, data: tool.run(args) };
  } catch (e) {
    if (e instanceof S.UserError) return { ok: false, status: /not found/i.test(e.message) ? 404 : 400, error: e.message };
    console.error(`[tool] ${name} failed`, e);
    return { ok: false, status: 500, error: "Internal error (see server log)" };
  }
}

// Instructions given once fade in a long conversation, so every write brings the base rules back in one line.
function remind(a: any) {
  const slug = a?.project ?? a?.slug ?? (Number.isInteger(a?.id) ? S.projectOfTask(a.id) : null);
  const text = R.reminder(typeof slug === "string" ? slug : null);
  return text ? [{ type: "text", text }] : [];
}

// ---------- JSON-RPC ----------
type Msg = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const ok = (id: Msg["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const err = (id: Msg["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function handle(m: Msg): object | null {
  if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") return err(m?.id, -32600, "Invalid Request");
  const isNotification = m.id === undefined;
  if (isNotification) return null; // notifications/initialized, cancelled, etc.

  switch (m.method) {
    case "initialize": {
      const asked = m.params?.protocolVersion;
      return ok(m.id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "densho", title: "densho 伝書", version: config.version },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(m.id, {});
    case "tools/list":
      return ok(m.id, { tools: tools.map(({ run, ...t }) => t) });
    case "tools/call": {
      if (!byName.has(m.params?.name)) return err(m.id, -32602, `Unknown tool: ${m.params?.name}`);
      const r = callTool(m.params.name, m.params?.arguments);
      return r.ok
        ? ok(m.id, { content: [{ type: "text", text: JSON.stringify(r.data, null, 2) }, ...(byName.get(m.params.name)!.annotations?.readOnlyHint ? [] : remind(m.params.arguments))] })
        : ok(m.id, { content: [{ type: "text", text: r.error }], isError: true });
    }
    case "resources/list": return ok(m.id, { resources: [] });
    case "prompts/list": return ok(m.id, { prompts: [] });
    default:
      return err(m.id, -32601, `Method not found: ${m.method}`);
  }
}

// Returns [status, body|null]
export function handleMcpBody(body: unknown): [number, unknown] {
  if (Array.isArray(body)) {
    const out = body.map((m) => handle(m)).filter(Boolean);
    return out.length ? [200, out] : [202, null];
  }
  const out = handle(body as Msg);
  return out ? [200, out] : [202, null];
}

export const isWrite = (name: unknown) => typeof name === "string" && byName.has(name) && !byName.get(name)!.annotations?.readOnlyHint;

// name + first sentence of each tool, for the Claude Desktop extension manifest (scripts/build.ts)
export const toolSummaries = () => tools.map((t) => ({ name: t.name, description: t.description.split(/(?<=\.)\s/)[0]! }));
