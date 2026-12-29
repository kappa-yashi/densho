export {};
// End-to-end test: OAuth flow exactly as an MCP client does it, then every tool.
// Usage: DENSHO_URL=http://localhost:8080 DENSHO_TEST_PASSWORD=... bun run scripts/smoke.ts
const BASE = process.env.DENSHO_URL ?? "http://localhost:8080";
const PW = process.env.DENSHO_TEST_PASSWORD!;
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
let fails = 0;
const check = (name: string, cond: unknown, extra?: unknown) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${name}`);
  if (!cond) { fails++; if (extra !== undefined) console.log("     ", extra); }
};
const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");

// 1. unauthenticated call -> 401 with resource_metadata
let r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
check("401 without token", r.status === 401);
check("WWW-Authenticate points to PRM", (r.headers.get("www-authenticate") ?? "").includes("oauth-protected-resource"));

// 2. discovery
const prm = await (await fetch(`${BASE}/.well-known/oauth-protected-resource`)).json() as any;
const as = await (await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json() as any;
check("AS metadata has S256", as.code_challenge_methods_supported?.includes("S256"));

// 3. registration (bad + good)
r = await fetch(as.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ client_name: "evil", redirect_uris: ["https://evil.example/cb"] }) });
check("foreign redirect host rejected", r.status === 400);
const reg = await (await fetch(as.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ client_name: "Claude <test>", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" }) })).json() as any;
check("client registered", typeof reg.client_id === "string");

// 4. authorize
const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
const challenge = b64url(new Bun.CryptoHasher("sha256").update(verifier).digest() as Uint8Array);
const auth = new URL(as.authorization_endpoint);
Object.entries({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge,
  code_challenge_method: "S256", state: "xyz", scope: "densho", resource: prm.resource }).forEach(([k, v]) => auth.searchParams.set(k, v));
const page = await (await fetch(auth)).text();
check("login page escapes client name", page.includes("Claude &lt;test&gt;") && !page.includes("<test>"));
const reqId = /name="req" value="([^"]+)"/.exec(page)?.[1]!;

r = await fetch(`${BASE}/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams({ req: reqId, password: "nope", action: "approve" }) });
check("wrong password -> 401", r.status === 401);
r = await fetch(`${BASE}/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams({ req: reqId, password: PW, action: "approve" }) });
const loc = new URL(r.headers.get("location") ?? "http://x/");
check("redirects to client with code + state + iss", r.status === 302 && loc.origin === "https://claude.ai" && loc.searchParams.get("state") === "xyz" && !!loc.searchParams.get("iss"));
const code = loc.searchParams.get("code")!;

// 5. token
const tokenReq = (p: Record<string, string>) => fetch(as.token_endpoint, { method: "POST", body: new URLSearchParams(p) });
r = await tokenReq({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: "x".repeat(43) });
check("bad PKCE verifier rejected", r.status === 400);
r = await tokenReq({ grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier });
check("code is single-use (burned by failed attempt)", r.status === 400);

// redo authorize to get a fresh code
const page2 = await (await fetch(auth)).text();
const req2 = /name="req" value="([^"]+)"/.exec(page2)?.[1]!;
r = await fetch(`${BASE}/authorize`, { method: "POST", redirect: "manual", body: new URLSearchParams({ req: req2, password: PW, action: "approve" }) });
const code2 = new URL(r.headers.get("location")!).searchParams.get("code")!;
let tok = await (await tokenReq({ grant_type: "authorization_code", code: code2, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier })).json() as any;
check("access + refresh issued", !!tok.access_token && !!tok.refresh_token);

const oldRefresh = tok.refresh_token;
tok = await (await tokenReq({ grant_type: "refresh_token", refresh_token: oldRefresh, client_id: reg.client_id })).json() as any;
check("refresh works", !!tok.access_token);
r = await tokenReq({ grant_type: "refresh_token", refresh_token: oldRefresh, client_id: reg.client_id });
check("old refresh token rotated out", r.status === 400);

// 6. MCP
let id = 0;
const rpc = async (method: string, params?: unknown) => {
  const res = await fetch(`${BASE}/mcp`, { method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${tok.access_token}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) });
  return res.json() as any;
};
const call = async (name: string, args: unknown) => {
  const out = await rpc("tools/call", { name, arguments: args });
  const text = out.result?.content?.[0]?.text ?? "";
  return { isError: !!out.result?.isError, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
};

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0" } });
check("initialize", init.result?.serverInfo?.name === "densho" && init.result.protocolVersion === "2025-06-18");
r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok.access_token}` },
  body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
check("notification -> 202", r.status === 202);
const list = await rpc("tools/list");
check("17 tools listed", list.result?.tools?.length === 17, list.result?.tools?.map((t: any) => t.name));

check("unknown project gives helpful error", (await call("create_task", { project: "nope", title: "x", source: "chat" })).isError);
check("bad enum rejected", (await call("create_task", { project: "x", title: "x", source: "chat", status: "maybe" })).text.includes("must be one of"));
check("bad source name rejected", (await call("create_task", { project: "x", title: "x", source: "Bad Name!" })).text.includes("must match"));
check("create_project", !(await call("create_project", { slug: "demo-site", name: "demo site" })).isError);
{
  const u = await call("update_project", { slug: "demo-site", group: "Demo Group", description: "one line" });
  check("update_project sets the group", !u.isError && u.json?.group === "Demo Group");
  const lp = (await call("list_projects", {})).json;
  check("list_projects shows the group", lp.find((p: any) => p.slug === "demo-site")?.group === "Demo Group");
  check("update_project: unknown slug is an error", (await call("update_project", { slug: "nope-nope", group: "x" })).isError === true);
}
const t1 = (await call("create_task", { project: "demo-site", title: "Set up tunnel", priority: 1, tags: ["infra"], source: "chat" })).json;
const t2 = (await call("create_task", { project: "demo-site", title: "Add connector in claude.ai", depends_on: [t1.id], source: "chat" })).json;
check("task with dependency", t2?.depends_on?.[0] === t1.id);
check("cycle rejected", (await call("update_task", { id: t1.id, depends_on: [t2.id], source: "code" })).text.includes("cycle"));

let ctx = (await call("get_context", { project: "demo-site" })).json;
check("t2 waiting on t1", ctx.tasks.waiting.some((t: any) => t.id === t2.id && t.waiting_on.includes(t1.id)));
await call("update_task", { id: t1.id, status: "done", note: "tunnel up", source: "code" });
ctx = (await call("get_context", { project: "demo-site" })).json;
check("t2 now ready", ctx.tasks.ready.some((t: any) => t.id === t2.id));
check("t1 in recently_closed", ctx.recently_closed.some((t: any) => t.id === t1.id));
const hist = (await call("get_task", { id: t1.id })).json;
check("status change logged in notes", hist.notes[0]?.body.includes("todo → done") && hist.notes[0]?.body.includes("tunnel up"));

check("handoff v1", (await call("write_handoff", { project: "demo-site", body: "# v1", expected_version: 0, source: "chat" })).json?.version === 1);
check("stale handoff write rejected", (await call("write_handoff", { project: "demo-site", body: "# stale", expected_version: 0, source: "code" })).isError);
await call("log_session", { project: "demo-site", summary: "smoke test", refs: ["abc123"], source: "code" });
await call("add_decision", { project: "demo-site", title: "SQLite on the server, backups on the NAS", source: "chat" });
ctx = (await call("get_context", { project: "demo-site" })).json;
// compact vs full write answers
const compact = (await call("update_task", { id: t2.id, note: "compact check", source: "code" })).json;
check("update_task answers compact by default", compact && compact.id === t2.id && compact.body === undefined && compact.notes === undefined);
const fullT = (await call("update_task", { id: t2.id, note: "full check", source: "code", full: true })).json;
check("full: true gives body + notes", Array.isArray(fullT?.notes) && fullT.notes.length >= 2);
check("bad boolean rejected", (await call("update_task", { id: t2.id, source: "code", full: "yes" })).text.includes("true or false"));
// notes inside get_context
let c2 = (await call("get_context", { project: "demo-site" })).json;
const t2c = [...c2.tasks.ready, ...c2.tasks.waiting].find((t: any) => t.id === t2.id);
check("get_context carries last_note", t2c?.last_note?.body === "full check" && t2c.notes === undefined);
c2 = (await call("get_context", { project: "demo-site", notes: "all" })).json;
check("notes: all gives the whole history", [...c2.tasks.ready, ...c2.tasks.waiting].find((t: any) => t.id === t2.id)?.notes?.length >= 2);
// batch create with dependencies inside the batch
const batch = (await call("create_tasks", { project: "demo-site", source: "code", tasks: [
  { key: "a", title: "Batch A", priority: 1 },
  { key: "b", title: "Batch B", depends_on_keys: ["a"] },
  { title: "Batch C", depends_on: [t2.id], depends_on_keys: ["a", "b"] },
] })).json;
check("create_tasks creates all", batch?.created === 3 && batch.tasks[0].key === "a");
const bId = batch.tasks[1].id, cId = batch.tasks[2].id, aId = batch.tasks[0].id;
const cT = (await call("get_task", { id: cId })).json;
check("batch deps by key and id", cT.depends_on.includes(aId) && cT.depends_on.includes(bId) && cT.depends_on.includes(t2.id));
const before = (await call("list_tasks", { project: "demo-site", status: "all" })).json.length;
const badBatch = await call("create_tasks", { project: "demo-site", source: "code", tasks: [{ key: "x", title: "ok one" }, { title: "bad", depends_on_keys: ["nope"] }] });
const after = (await call("list_tasks", { project: "demo-site", status: "all" })).json.length;
check("bad batch rolls back entirely", badBatch.isError && before === after);
check("batch item validation", (await call("create_tasks", { project: "demo-site", source: "code", tasks: [{ title: 5 }] })).text.includes('"tasks"[0]'));
check("context has handoff/session/decision", ctx.handoff?.version === 1 && ctx.recent_sessions.length === 1 && ctx.decisions.length === 1);
check("search", (await call("search", { query: "tunnel" })).json?.tasks?.length >= 1);
{
  const all = (await call("search", { query: "tunnel" })).json.tasks;
  const n = all[0].id;
  const r = (await call("search", { query: `#${n}` })).json.tasks;
  check("search by number: that task first", r[0]?.id === n && Array.isArray(r[0].waiting_on));
  check("search by unknown number: empty", (await call("search", { query: "987654" })).json.tasks.length === 0);
}
check("list_projects counts open", (await call("list_projects", {})).json?.[0]?.open_tasks === 4);
{
  const t = (await call("create_task", { project: "demo-site", title: "from codex", source: "codex" })).json;
  check("another AI tool can write under its own name", t?.id > 0);
  await call("update_task", { id: t.id, source: "codex", status: "dropped", note: "smoke test only" });
}

{
  // deadlines: a day only; late and close ones in get_context; a task another waits on inherits the earlier date
  const day = (k: number) => { const d = new Date(Date.now() + k * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const a = (await call("create_task", { project: "demo-site", title: "dl first", source: "chat" })).json;
  const b = (await call("create_task", { project: "demo-site", title: "dl second", depends_on: [a.id], due_date: day(2), source: "chat" })).json;
  check("due_date stored", b?.due_date === day(2));
  const late = (await call("create_task", { project: "demo-site", title: "dl late", due_date: day(-3), source: "chat" })).json;
  const c = (await call("create_task", { project: "demo-site", title: "dl third", depends_on: [b.id], due_date: day(1), source: "chat" })).json;
  check("warning: due before what it waits on", Array.isArray(c?.warnings) && c.warnings.length === 1);
  check("bad date refused", (await call("create_task", { project: "demo-site", title: "x", due_date: "2027-02-30", source: "chat" })).isError === true);
  const ctx = (await call("get_context", { project: "demo-site" })).json;
  check("get_context has today", /^\d{4}-\d{2}-\d{2}$/.test(ctx?.today ?? ""));
  check("overdue listed", ctx?.deadlines?.overdue?.some((t: any) => t.id === late.id && t.days_left === -3));
  check("inherited date in the next 7 days", ctx?.deadlines?.next_7_days?.some((t: any) => t.id === a.id && t.due === day(1)));
  await call("update_task", { id: b.id, due_date: "", source: "chat" });
  const hist = (await call("get_task", { id: b.id })).json;
  check("date change in the history", hist?.due_date === null && hist?.notes?.some((n: any) => n.body.includes(`due ${day(2)} → none`)));
  for (const t of [a, b, late, c]) await call("update_task", { id: t.id, status: "dropped", source: "chat", note: "smoke test only" });
}
{
  // the plan: a project deadline + estimates → whether it fits, the critical path, dates per task
  await call("create_project", { slug: "plan-demo", name: "plan demo", due_date: "2099-12-31" });
  const x = (await call("create_task", { project: "plan-demo", title: "first", estimate_days: 3, source: "chat" })).json;
  const y = (await call("create_task", { project: "plan-demo", title: "second", estimate_days: 2, depends_on: [x.id], source: "chat" })).json;
  await call("create_task", { project: "plan-demo", title: "side", source: "chat" });
  let pc = (await call("get_context", { project: "plan-demo" })).json;
  check("plan: fits a far deadline", pc?.plan?.fits === true);
  check("plan: critical path first → second", pc?.plan?.critical_path?.[0]?.startsWith(`#${x.id}`) && pc.plan.critical_path.some((c: string) => c.startsWith(`#${y.id}`)));
  check("plan: missing estimate reported", pc?.plan?.missing_estimates?.length === 1);
  check("plan: tasks get start/finish dates", !!pc?.tasks?.ready?.[0]?.plan?.finish_by);
  const d = new Date(Date.now() + 86400000); const tomorrow = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  await call("update_project", { slug: "plan-demo", due_date: tomorrow });
  pc = (await call("get_context", { project: "plan-demo" })).json;
  check("plan: a deadline too close is late", pc?.plan?.fits === false && /^late/.test(pc.plan.verdict));
  check("estimate must be sane", (await call("update_task", { id: x.id, estimate_days: 999, source: "chat" })).isError === true);
  // holidays and days off: Greek holidays come off the work days, the project's days off too
  await call("update_project", { slug: "plan-demo", due_date: "2099-12-31", holidays: "none" });
  const w0 = (await call("get_context", { project: "plan-demo" })).json?.plan?.work_days_left;
  const up = (await call("update_project", { slug: "plan-demo", holidays: "GR", days_off: ["2099-08-03..2099-08-07"] })).json;
  check("days off stored", up?.days_off?.[0] === "2099-08-03..2099-08-07" && up?.holidays_in_use === "GR");
  const pl2 = (await call("get_context", { project: "plan-demo" })).json?.plan;
  check("holidays and days off take work days away", pl2?.work_days_left < w0 - 5);
  check("days off ahead are listed", pl2?.days_off_ahead?.some((d: string) => /Christmas|Epiphany|Easter|New Year/.test(d)));
  check("a backwards range is refused", (await call("update_project", { slug: "plan-demo", days_off: ["2099-02-10..2099-02-01"] })).isError === true);
}
{
  // rules: an AI proposes with a full explanation; a token can't accept or write; the current rules hold until a person answers
  const p = "demo-site", bearer = { "content-type": "application/json", authorization: `Bearer ${tok.access_token}` };
  const good = { project: p, title: "Ask before deploying", context: "This is the demo site. We were about to publish it and no rule says who decides.", before: "", after: "Always ask before deploying.", why: "A deploy is public and hard to take back, for example a half-finished price list.", pros: ["Nothing goes public by surprise"], cons: ["One more question before each deploy"], if_rejected: "Claude keeps deciding case by case.", source: "chat" };
  check("no rules yet is said", (await call("get_context", { project: p })).json?.rules?.version === 0);
  check("a proposal without downsides is refused", (await call("propose_rule_change", { ...good, cons: [] })).isError === true);
  check("a proposal with a thin why is refused", (await call("propose_rule_change", { ...good, why: "better" })).isError === true);
  check("a change of text that is not there is refused", (await call("propose_rule_change", { ...good, before: "no such rule" })).isError === true);
  const pr = (await call("propose_rule_change", good)).json;
  check("AI can propose a rule", pr?.id > 0 && /cannot accept/.test(pr.note));
  check("the same proposal twice is refused", (await call("propose_rule_change", good)).isError === true);
  const c1 = (await call("get_context", { project: p })).json;
  check("a proposed rule is not in force", c1?.rules?.version === 0 && c1?.rule_changes_waiting?.length === 1);
  r = await fetch(`${BASE}/api/rule-changes/${pr.id}`, { method: "POST", headers: bearer, body: JSON.stringify({ answer: "accept" }) });
  check("a token cannot accept a rule", r.status === 403);
  r = await fetch(`${BASE}/api/rules/${p}`, { method: "PUT", headers: bearer, body: JSON.stringify({ body: "x", expected_version: 0 }) });
  check("a token cannot write rules", r.status === 403);

  const lg = await fetch(`${BASE}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: PW }) });
  const me = { "content-type": "application/json", "x-densho": "1", cookie: (lg.headers.get("set-cookie") ?? "").split(";")[0]! };
  const answer = async (id: number, b: unknown) => (await fetch(`${BASE}/api/rule-changes/${id}`, { method: "POST", headers: me, body: JSON.stringify(b) })).json() as any;
  await answer(pr.id, { answer: "ask", text: "Also for previews?" });
  check("the person's question reaches the AI", (await call("get_context", { project: p })).json?.rule_changes_waiting?.[0]?.person_asks === "Also for previews?");
  const pr2 = (await call("propose_rule_change", { ...good, after: "Always ask before deploying to the public site; previews are free. $& stays.", replaces: pr.id })).json;
  check("the person accepts", (await answer(pr2.id, { answer: "accept" })).version === 1);
  const c2 = (await call("get_context", { project: p })).json;
  check("the accepted rule is in force, text untouched", c2?.rules?.version === 1 && c2.rules.body.endsWith("$& stays.") && !c2.rule_changes_waiting);
  const a = (await call("propose_rule_change", { ...good, title: "Shorter wording", before: "previews are free", after: "previews are free $1" })).json;
  const b = (await call("propose_rule_change", { ...good, title: "Drop the previews part", before: "; previews are free", after: ";" })).json;
  await answer(b.id, { answer: "accept" });
  check("a proposal that no longer fits can't be accepted", /no longer fits/.test((await answer(a.id, { answer: "accept" })).error ?? ""));
  await answer(a.id, { answer: "reject", text: "leave the wording alone" });
  const c3 = (await call("get_context", { project: p })).json;
  check("a refusal and its reason reach the AI", c3?.rules?.version === 2 && c3.rule_changes_refused?.[0]?.person_said === "leave the wording alone");
  // base rules: on in every project from its creation; only the person switches one off or rewords it, per project
  const ctx = async (x: string) => (await call("get_context", { project: x })).json;
  check("base rules are on in every project", (c3?.base_rules?.body.match(/^\d\. /gm) ?? []).length === 8 && /Nothing overrides/.test(c3.base_rules.note) && (await ctx("plan-demo")).base_rules.body.includes("8. "));
  const putMe = async (path: string, b: unknown, h: Record<string, string> = me) => fetch(`${BASE}/api${path}`, { method: "PUT", headers: h, body: JSON.stringify(b) });
  for (const [path, b] of [[`/base-rules/${p}`, { n: 4, on: false }], [`/base-rules/${p}`, { n: 4, text: "x" }], ["/base-rules-lang", { lang: "el" }], [`/instructions/${p}`, { text: "x" }]] as const)
    check(`a token can't write ${path} ${JSON.stringify(b)}`, (await putMe(path, b, bearer)).status === 403);
  await putMe(`/base-rules/${p}`, { n: 4, on: false }); await putMe(`/base-rules/${p}`, { n: 2, text: "Deploy only on Mondays." });
  const c4 = await ctx(p);
  check("the person switches one off and rewords one", c4.base_rules.switched_off?.[0] === 4 && !/^4\. /m.test(c4.base_rules.body) && c4.base_rules.body.includes("2. Deploy only on Mondays."));
  check("only in that project", /^4\. /m.test((await ctx("plan-demo")).base_rules.body) && !(await ctx("plan-demo")).base_rules.body.includes("Mondays"));
  const wrote = await rpc("tools/call", { name: "log_session", arguments: { project: p, summary: "reminder test", source: "chat" } });
  const readOnly = await rpc("tools/call", { name: "list_projects", arguments: {} });
  const rem = wrote.result?.content?.[1]?.text ?? "";
  check("a write brings a reminder of the rules that are on, a read does not", /densho reminder/.test(rem) && !/only what was asked/.test(rem) && readOnly.result?.content?.length === 1);
  await putMe(`/base-rules/${p}`, { n: 4, on: true }); await putMe(`/base-rules/${p}`, { n: 2, text: "" });
  check("and back to densho's text", (await ctx(p)).base_rules.body === (await ctx("plan-demo")).base_rules.body);
  // premade rules: the same list everywhere, all off; only the person switches one on, per project
  const c5 = await ctx(p);
  check("premade: all off, Claude sees only titles", c5.premade_rules.body === "" && c5.premade_rules.off.length === 8 && !JSON.stringify(c5.premade_rules).includes("not from memory"));
  for (const [m, path, b] of [["PUT", `/premade/${p}`, { id: "backup-first", on: true }], ["POST", "/premade", { text: "a rule of mine" }], ["POST", "/premade/own-1/delete", { sure: true }]] as const)
    check(`a token can't ${m} ${path}`, (await fetch(`${BASE}/api${path}`, { method: m, headers: bearer, body: JSON.stringify(b) })).status === 403);
  const postMe = async (path: string, b: unknown) => { const x = await fetch(`${BASE}/api${path}`, { method: "POST", headers: me, body: JSON.stringify(b) }); return { status: x.status, ...(await x.json() as any) }; };
  await putMe(`/premade/${p}`, { id: "backup-first", on: true });
  const mine = await postMe("/premade", { text: "- Name every file\nin lowercase." });
  await putMe(`/premade/${p}`, { id: mine.id, on: true }); await putMe(`/premade/${p}`, { id: "backup-first", text: "Backup first, to the second disk." });
  const c6 = await ctx(p);
  check("premade: the ones switched on reach Claude, with the project's wording", c6.premade_rules.body === "- Backup first, to the second disk.\n- Name every file in lowercase." && c6.premade_rules.off.length === 7, JSON.stringify(c6.premade_rules));
  check("premade: another project is untouched", (await ctx("plan-demo")).premade_rules.body === "" && (await ctx("plan-demo")).premade_rules.off.length === 9);
  check("premade: the same rule twice is refused", (await postMe("/premade", { text: "Name every file in lowercase." })).status === 400);
  check("premade: a ready one can't be deleted", (await postMe("/premade/backup-first/delete", { sure: true })).status === 400);
  const del1 = await postMe(`/premade/${mine.id}/delete`, {});
  check("premade: deleting one in use asks first", del1.deleted === false && del1.on_in.length === 1 && (await ctx(p)).premade_rules.body.includes("lowercase"));
  await postMe(`/premade/${mine.id}/delete`, { sure: true });
  check("premade: then it is gone everywhere, and its id is not used again", !(await ctx(p)).premade_rules.body.includes("lowercase") && (await postMe("/premade", { text: "another one of mine" })).id !== mine.id);
  const mdp = await (await fetch(`${BASE}/api/context/${p}?format=md`, { headers: bearer })).text();
  check("premade: Claude Code gets them too", mdp.includes("## Premade rules") && mdp.includes("Backup first, to the second disk."), mdp.slice(0, 200));

  await putMe(`/instructions/${p}`, { text: "my own text" });
  const ins = await (await fetch(`${BASE}/api/rules/${p}`, { headers: me })).json() as any, ins2 = await (await fetch(`${BASE}/api/rules/plan-demo`, { headers: me })).json() as any;
  check("instructions are edited per project", ins.instructions.project === "my own text" && ins2.instructions.project === "");
  const md = await (await fetch(`${BASE}/api/context/${p}?format=md`, { headers: bearer })).text();
  check("Claude Code gets the rules before the handoff", md.indexOf("## Base rules") > 0 && md.indexOf("## Base rules") < md.indexOf("## Rules (v2)") && md.indexOf("## Rules (v2)") < md.indexOf("## Handoff"));
}
{
  // deleting: an AI can only ask; an API token cannot delete; the project stays until a person deletes it in the app
  const q = (await call("request_project_deletion", { project: "demo-site", reason: "smoke test", source: "chat" })).json;
  check("AI can ask to delete a project", q?.requested === true && q?.contents?.tasks > 0);
  check("the request shows on the project", (await call("list_projects", {})).json?.find((p: any) => p.slug === "demo-site")?.delete_request?.by === "chat");
  r = await fetch(`${BASE}/api/projects/demo-site/delete`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok.access_token}` }, body: JSON.stringify({ confirm: "demo-site" }) });
  check("a token cannot delete a project", r.status === 403);
  check("project still there", (await call("list_projects", {})).json?.some((p: any) => p.slug === "demo-site"));
  check("AI can withdraw the request", (await call("cancel_project_deletion", { project: "demo-site" })).json?.cancelled === true);
}

// the same write sent again because its answer got lost: written once
{
  const P = "demo-site";
  const task = { project: P, title: "sent twice", body: "same text", source: "chat" };
  const a = (await call("create_task", task)).json, b = (await call("create_task", task)).json;
  check("repeated create_task: one task, says so", a.id === b.id && !a.repeated && !!b.repeated, JSON.stringify(b));
  check("same title, other text: a new task", (await call("create_task", { ...task, body: "other text" })).json.id !== a.id);
  const u = { id: a.id, status: "doing", note: "started", source: "chat" };
  await call("update_task", u); const u2 = (await call("update_task", u)).json;
  check("repeated update_task: one note", !!u2.repeated && (await call("get_task", { id: a.id })).json.notes.length === 1);
  await call("update_task", { ...u, status: "todo" });
  check("the same note with another status is a new note", (await call("get_task", { id: a.id })).json.notes.length === 2);
  await call("update_task", { id: a.id, status: "done", source: "chat" });
  const c = (await call("create_task", task)).json;
  check("after it is done, the same task again is a new one", c.id !== a.id && !c.repeated);
  const batch = { project: P, source: "chat", tasks: [{ key: "x", title: "twin" }, { key: "y", title: "twin" }, { key: "z", title: "third", depends_on_keys: ["x"] }] };
  const b1 = (await call("create_tasks", batch)).json, b2 = (await call("create_tasks", batch)).json;
  check("repeated create_tasks: same ids, twins kept apart", b1.created === 3 && b2.created === 0 && JSON.stringify(b1.tasks.map((t: any) => t.id)) === JSON.stringify(b2.tasks.map((t: any) => t.id)), JSON.stringify(b2));
  const d = { project: P, title: "one decision", body: "why", source: "chat" }, l = { project: P, summary: "one session", refs: ["r1"], source: "chat" };
  check("repeated add_decision", (await call("add_decision", d)).json.id === (await call("add_decision", d)).json.id);
  check("repeated log_session", (await call("log_session", l)).json.id === (await call("log_session", l)).json.id);
  const v = (await call("get_context", { project: P })).json.handoff.version;
  const w = { project: P, body: "# sent twice", expected_version: v, source: "chat" };
  const w1 = (await call("write_handoff", w)).json, w2 = await call("write_handoff", w);
  check("repeated write_handoff: same version, no conflict", !w2.isError && w1.version === v + 1 && w2.json.version === w1.version);
  check("a different handoff on an old version is still refused", (await call("write_handoff", { ...w, body: "# other" })).isError === true);
}

for (const [m, path] of [["PUT", "update"], ["POST", "update/check"]] as const) {
  r = await fetch(`${BASE}/api/${path}`, { method: m, headers: { "content-type": "application/json", authorization: `Bearer ${tok.access_token}` }, body: JSON.stringify({ on: false }) });
  check(`a token cannot ${m} /api/${path}`, r.status === 403);
}

r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", authorization: `Bearer ${tok.access_token}` }, body: "{}" });
check("foreign Origin rejected", r.status === 403);

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
