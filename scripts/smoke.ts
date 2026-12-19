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
check("11 tools listed", list.result?.tools?.length === 11, list.result?.tools?.map((t: any) => t.name));

check("unknown project gives helpful error", (await call("create_task", { project: "nope", title: "x", source: "chat" })).isError);
check("bad enum rejected", (await call("create_task", { project: "x", title: "x", source: "robot" })).text.includes("must be one of"));
check("create_project", !(await call("create_project", { slug: "demo-site", name: "demo site" })).isError);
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
check("context has handoff/session/decision", ctx.handoff?.version === 1 && ctx.recent_sessions.length === 1 && ctx.decisions.length === 1);
check("search", (await call("search", { query: "tunnel" })).json?.tasks?.length >= 1);
check("list_projects counts open", (await call("list_projects", {})).json?.[0]?.open_tasks === 1);

r = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", authorization: `Bearer ${tok.access_token}` }, body: "{}" });
check("foreign Origin rejected", r.status === 403);

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
