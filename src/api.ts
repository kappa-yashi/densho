// REST API for the web UI (cookie session) and for hooks/scripts (bearer token).
import { Hono, type Context } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { config } from "./config";
import { db, now } from "./db";
import { callTool, type ToolResult } from "./mcp";
import * as oauth from "./oauth";
import * as S from "./store";
import * as R from "./rules";
import * as P from "./premade-rules";
import * as U from "./update";
import * as L from "./logo";
import * as T from "./themes";

const COOKIE = "densho_s";
const UI_TTL = 60 * 60 * 24 * 30;
// Secure cookies when the page came over HTTPS (also behind `tailscale serve`, which says so in X-Forwarded-Proto)
// Server: as before, from DENSHO_PUBLIC_URL. Desktop host mode: the tray window comes over http://127.0.0.1, devices over https.
const isHttps = (c: Context) => config.local
  ? c.req.url.startsWith("https://") || c.req.header("x-forwarded-proto") === "https" || !/^(127\.0\.0\.1|localhost)(:|$)/.test(c.req.header("host") ?? "")
  : config.publicUrl.startsWith("https://");

type Vars = { Variables: { via: "cookie" | "bearer" } };
export const api = new Hono<Vars>();

function sessionValid(c: Context) {
  const tok = getCookie(c, COOKIE);
  if (!tok || tok.length > 200) return false;
  return !!db.query("SELECT 1 FROM ui_sessions WHERE token_hash = ? AND expires_at > ?").get(oauth.sha256hex(tok), now());
}

// ---- one-time sign-in links (desktop app only) ----
// The desktop app opens the browser at /#k=<key>; the page posts the key to /login. A key works once, for 2 minutes.
const linkKeys = new Map<string, number>();
export function newLoginKey(): string {
  const k = oauth.randomToken(24);
  linkKeys.set(oauth.sha256hex(k), now() + 120);
  return k;
}
function useLoginKey(k: string): boolean {
  const h = oauth.sha256hex(k), exp = linkKeys.get(h);
  linkKeys.delete(h);
  for (const [x, e] of linkKeys) if (e < now()) linkKeys.delete(x);
  return !!exp && exp >= now();
}

// ---- login / logout (no auth needed) ----
api.get("/login", (c) => c.json({ local: config.local, password: !!config.passwordHash }));
api.post("/login", async (c) => {
  const ip = oauth.clientIp(c);
  if (oauth.limited(ip)) return c.json({ error: "Too many failed attempts. Try again in 15 minutes." }, 429);
  let pw = "", key = "";
  try { const b = (await c.req.json()) as any; pw = String(b?.password ?? ""); key = String(b?.key ?? ""); } catch { /* empty */ }
  const good = config.local && key
    ? key.length < 200 && useLoginKey(key)
    : !!config.passwordHash && pw.length > 0 && pw.length < 1024 && (await Bun.password.verify(pw, config.passwordHash).catch(() => false));
  if (!good) {
    oauth.recordFail(ip);
    console.warn(`[ui] failed login from ${ip}`);
    return c.json({ error: key ? "This sign-in link has expired or was used. Open densho again." : "Wrong password" }, 401);
  }
  const tok = oauth.randomToken(32);
  db.query("INSERT INTO ui_sessions (token_hash, expires_at, created_at, user_agent) VALUES (?, ?, ?, ?)")
    .run(oauth.sha256hex(tok), now() + UI_TTL, now(), (c.req.header("user-agent") ?? "").slice(0, 200));
  setCookie(c, COOKIE, tok, { httpOnly: true, secure: isHttps(c), sameSite: "Strict", path: "/", maxAge: UI_TTL });
  return c.json({ ok: true });
});

api.post("/logout", (c) => {
  const tok = getCookie(c, COOKIE);
  if (tok) db.query("DELETE FROM ui_sessions WHERE token_hash = ?").run(oauth.sha256hex(tok));
  deleteCookie(c, COOKIE, { path: "/", secure: isHttps(c), sameSite: "Strict" });
  return c.json({ ok: true });
});

// ---- auth for everything else ----
api.use("*", async (c, next) => {
  if (oauth.verifyBearer(c.req.header("authorization"))) { c.set("via", "bearer"); return next(); }
  if (sessionValid(c)) {
    // CSRF: cookie requests that change state must carry our header (cross-site forms cannot set it)
    if (c.req.method !== "GET" && c.req.header("x-densho") !== "1") return c.json({ error: "missing X-Densho header" }, 403);
    c.set("via", "cookie");
    return next();
  }
  return c.json({ error: "unauthorized" }, 401);
});

const send = (c: Context, r: ToolResult) => (r.ok ? c.json(r.data as object) : c.json({ error: r.error }, r.status));
const body = async (c: Context) => { try { return (await c.req.json()) as Record<string, unknown>; } catch { return {}; } };
// UI writes come from the person at the keyboard ("me"); bearer callers (hooks) say who they are, default "code"
const src = (c: Context<Vars>, b: Record<string, unknown>) => (b.source as string) ?? (c.get("via") === "cookie" ? "me" : "code");
const wrap = (c: Context, fn: () => unknown) => {
  try { return c.json(fn() as object); }
  catch (e) {
    if (e instanceof S.UserError) return c.json({ error: e.message }, /not found/i.test(e.message) ? 404 : 400);
    throw e;
  }
};
const intParam = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : NaN);

api.get("/me", (c) => c.json({ ok: true, via: c.get("via"), version: config.version, local: config.local, lang: R.getLang() }));
// the side panel: logos are kept as clean PNG (src/logo.ts), and only the person sets one
api.get("/panel", (c) => c.json(L.panel(S.today())));
api.get("/logo/:p", (c) => {
  const png = L.getLogo(c.req.param("p"));
  if (!png) return c.json({ error: "not found" }, 404);
  return c.body(new Uint8Array(png), 200, { "Content-Type": "image/png", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline; filename=logo.png", "Cache-Control": "private, max-age=31536000, immutable" });
});
api.put("/logo/:p", async (c) => { if (c.get("via") !== "cookie") return c.json({ error: "only a person signed in to the densho app can change this" }, 403); const b = await body(c); return wrap(c, () => L.setLogo(c.req.param("p"), b.png, b.tone, b.bg)); });
// new version: only the person switches the check on or off, or asks now
api.get("/update", (c) => c.json(U.status()));
api.put("/update", async (c) => { if (c.get("via") !== "cookie") return c.json({ error: "only a person signed in to the densho app can change this" }, 403); const b = await body(c); return wrap(c, () => U.setOn(b.on)); });
api.post("/update/check", async (c) => {
  if (c.get("via") !== "cookie") return c.json({ error: "only a person signed in to the densho app can ask" }, 403);
  try { return c.json(await U.check(true)); } catch (e) { if (e instanceof S.UserError) return c.json({ error: e.message }, 400); throw e; }
});
// desktop: a second `densho` start asks the running one for a fresh sign-in link (needs the local token)
api.post("/local/link", (c) => (config.local && c.get("via") === "bearer" ? c.json({ key: newLoginKey() }) : c.json({ error: "not found" }, 404)));

// ---- desktop setup page: connect Claude, starter data, daily backups (desktop program only) ----
api.use("/local/*", async (c, next) => (config.local ? next() : c.json({ error: "not found" }, 404)));
api.get("/local/setup", async (c) => {
  const { readLocal, dataDir } = await import("./local");
  const { connectStatus } = await import("./connect");
  const { homedir } = await import("node:os");
  const { join } = await import("node:path");
  const l = readLocal();
  return c.json({
    dataDir: dataDir(), setupDone: !!l.setupDone,
    backup: { dir: l.backupDir ?? "", last: l.lastBackup ? new Date(l.lastBackup * 1000).toISOString() : null, suggested: join(homedir(), "Documents", "densho-backups") },
    projects: (db.query("SELECT COUNT(*) AS n FROM projects").get() as { n: number }).n,
    claude: await connectStatus(),
    agentsMd: (await import("./connect")).agentsSnippet(),
    platform: process.platform,
  });
});
api.post("/local/connect", async (c) => {
  const b = await body(c);
  const w = String(b.what ?? ""), what = ["code", "desktop", "codex", "cursor", "gemini", "vscode", "windsurf"].includes(w) ? w : "code";
  const { connectCapture } = await import("./connect");
  return c.json({ log: await connectCapture(what, b.replace === true) });
});
api.post("/local/sample", async (c) => {
  const { importSample } = await import("./sample");
  return c.json({ report: await importSample() });
});
api.post("/local/backup", async (c) => {
  const b = await body(c);
  const dir = String(b.dir ?? "").trim();
  const { updateLocal } = await import("./local");
  if (!dir) { updateLocal((l) => { delete l.backupDir; }); return c.json({ dir: "" }); }
  if (dir.length > 500) return c.json({ error: "folder path too long" }, 400);
  const { dailyBackup } = await import("./backup");
  try {
    const file = dailyBackup(dir);
    updateLocal((l) => { l.backupDir = dir; l.lastBackup = now(); });
    return c.json({ dir, file });
  } catch (e: any) { return c.json({ error: `Could not write there: ${e?.message ?? e}` }, 400); }
});
api.get("/local/host", async (c) => { const { hostInfo } = await import("./host"); return c.json(await hostInfo()); });
api.post("/local/host", async (c) => {
  const b = await body(c);
  const h = await import("./host");
  try { return c.json(b.on ? await h.hostOn(String(b.url ?? ""), String(b.password ?? "")) : await h.hostOff()); }
  catch (e: any) { return c.json({ error: e?.message ?? String(e) }, 400); }
});
api.post("/local/setup-done", async (c) => {
  const { updateLocal } = await import("./local");
  updateLocal((l) => { l.setupDone = true; });
  return c.json({ ok: true });
});

api.get("/projects", (c) => send(c, callTool("list_projects", {})));
api.post("/projects", async (c) => send(c, callTool("create_project", await body(c))));
api.patch("/projects/:slug", async (c) => send(c, callTool("update_project", { ...(await body(c)), slug: c.req.param("slug") })));
// Deleting is for the person at the keyboard only: a signed-in UI session, never an API token (hooks, AI tools).
api.get("/projects/:slug/contents", (c) => wrap(c, () => S.projectContents(c.req.param("slug"))));
api.post("/projects/:slug/keep", (c) => wrap(c, () => S.cancelProjectDeletion(c.req.param("slug"))));
api.post("/projects/:slug/delete", async (c) => {
  if (c.get("via") !== "cookie") return c.json({ error: "only a person signed in to the densho app can delete a project" }, 403);
  const b = await body(c);
  const { dirname, join } = await import("node:path");
  const folder = config.dbPath === ":memory:" ? join(process.cwd(), "deleted") : join(dirname(config.dbPath), "deleted");
  return wrap(c, () => S.deleteProject(c.req.param("slug"), String(b.confirm ?? ""), folder));
});

api.get("/context/:p", (c) => {
  if (c.req.query("format") === "md") {
    try { return c.text(S.contextMarkdown(c.req.param("p"))); }
    catch (e) { if (e instanceof S.UserError) return c.text(e.message, 404); throw e; }
  }
  return send(c, callTool("get_context", { project: c.req.param("p") }));
});

api.get("/tasks", (c) => {
  const q = c.req.query();
  const args: Record<string, unknown> = {};
  if (q.project) args.project = q.project;
  if (q.status) args.status = q.status;
  if (q.tag) args.tag = q.tag;
  if (q.limit) args.limit = Number(q.limit);
  return send(c, callTool("list_tasks", args));
});
api.get("/tasks/:id", (c) => send(c, callTool("get_task", { id: intParam(c.req.param("id")) })));
api.post("/tasks", async (c) => { const b = await body(c); return send(c, callTool("create_task", { ...b, source: src(c, b) })); });
api.patch("/tasks/:id", async (c) => {
  const b = await body(c);
  return send(c, callTool("update_task", { ...b, id: intParam(c.req.param("id")), source: src(c, b) }));
});

api.get("/handoff/:p/history", (c) => wrap(c, () => S.handoffHistory(c.req.param("p"))));
api.get("/handoff/:p/:v", (c) => wrap(c, () => S.handoffVersion(c.req.param("p"), intParam(c.req.param("v")))));
api.put("/handoff/:p", async (c) => {
  const b = await body(c);
  return send(c, callTool("write_handoff", { ...b, project: c.req.param("p"), source: src(c, b) }));
});

// Rules: anyone signed in or with a token can read them; only the person in the app writes them or answers a proposed change.
const personOnly = (c: Context<Vars>) => (c.get("via") === "cookie" ? null : c.json({ error: "only a person signed in to the densho app can change a project's rules" }, 403));
api.get("/rules/:p", (c) => wrap(c, () => R.rulesPage(c.req.param("p"))));
api.get("/rules/:p/:v", (c) => wrap(c, () => R.rulesVersion(c.req.param("p"), intParam(c.req.param("v")))));
api.put("/rules/:p", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => R.writeRules(c.req.param("p"), b.body, b.expected_version)); });
api.put("/base-rules/:p", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => R.setBaseRule(c.req.param("p"), b.n, b.on, b.text)); });
api.put("/premade/:p", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => P.setPremade(c.req.param("p"), b.id, b.on, b.text)); });
api.post("/premade", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => P.addPremade(b.text)); });
api.post("/premade/:id/delete", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => P.removePremade(c.req.param("id"), b.sure === true)); });
api.put("/lang", async (c) => { if (c.get("via") !== "cookie") return c.json({ error: "only a person signed in to the densho app can change this" }, 403); const b = await body(c); return wrap(c, () => R.setLang(b.lang)); });
api.put("/instructions/:p", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => R.setInstructions(c.req.param("p"), b.all === true, b.text)); });
api.post("/rule-changes/:id", async (c) => { const no = personOnly(c); if (no) return no; const b = await body(c); return wrap(c, () => R.answerRule(intParam(c.req.param("id")), b.answer, String(b.text ?? ""))); });

api.post("/sessions", async (c) => { const b = await body(c); return send(c, callTool("log_session", { ...b, source: src(c, b) })); });
api.post("/decisions", async (c) => { const b = await body(c); return send(c, callTool("add_decision", { ...b, source: src(c, b) })); });
api.get("/decisions/:p", (c) => wrap(c, () => S.getContext(c.req.param("p")).decisions));

api.get("/search", (c) => {
  const q = c.req.query();
  return send(c, callTool("search", { query: q.q ?? "", ...(q.project ? { project: q.project } : {}) }));
});

api.get("/graph", (c) => wrap(c, () => S.graph(c.req.query("project") || undefined, c.req.query("group"))));
api.get("/themes", (c) => wrap(c, () => T.listThemes()));
api.put("/themes", async (c) => { const b = await body(c); return wrap(c, () => T.putTheme(b)); });
api.delete("/themes/:id", (c) => wrap(c, () => T.deleteTheme(c.req.param("id"))));
api.get("/feed", (c) => wrap(c, () => S.feed(c.req.query("project") || undefined, Math.min(Number(c.req.query("limit") ?? 60) || 60, 200))));

export function cleanupUiSessions() {
  db.query("DELETE FROM ui_sessions WHERE expires_at < ?").run(now());
}
