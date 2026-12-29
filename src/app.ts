import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { api, cleanupUiSessions } from "./api";
import { asset } from "./assets";
import { config } from "./config";
import "./db";
import { handleMcpBody, isWrite } from "./mcp";
import * as update from "./update";
import * as oauth from "./oauth";
import { CSS } from "./pages";

const app = new Hono();

// Form posts redirect back to the OAuth client, so form-action must allow those hosts.
const formTargets = config.redirectHosts
  .map((h) => (h === "localhost" || h === "127.0.0.1" ? `http://${h}:*` : `https://${h}`))
  .join(" ");

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Frame-Options", "DENY");
  if (config.publicUrl.startsWith("https://")) c.header("Strict-Transport-Security", "max-age=31536000");
  c.header("Content-Security-Policy",
    `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; ` +
    `manifest-src 'self'; worker-src 'self'; form-action 'self' ${formTargets}; frame-ancestors 'none'; base-uri 'none'`);
});

const health = (c: any) => c.json({ ok: true, version: config.version });
app.get("/health", health);
app.get("/healthz", health);
app.get("/static/densho.css", (c) => {
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(CSS, 200, { "Content-Type": "text/css; charset=utf-8" });
});
app.get("/robots.txt", (c) => c.text("User-agent: *\nDisallow: /\n"));

// ---- OAuth discovery + endpoints ----
app.get("/.well-known/oauth-protected-resource", (c) => c.json(oauth.protectedResourceMetadata()));
app.get("/.well-known/oauth-protected-resource/mcp", (c) => c.json(oauth.protectedResourceMetadata()));
app.get("/.well-known/oauth-authorization-server", (c) => c.json(oauth.authServerMetadata()));
app.post("/register", bodyLimit({ maxSize: 16 * 1024 }), oauth.register);
app.get("/authorize", oauth.authorizeGet);
app.post("/authorize", bodyLimit({ maxSize: 8 * 1024 }), oauth.authorizePost);
app.post("/token", bodyLimit({ maxSize: 8 * 1024 }), oauth.token);

// ---- REST API (web UI + hooks) ----
app.use("/api/*", bodyLimit({ maxSize: 1024 * 1024 }));
app.use("/api/*", async (c, next) => { await next(); if (!(c.req.path.startsWith("/api/logo/") && c.res.status === 200 && c.req.method === "GET")) c.header("Cache-Control", "no-store"); });
app.route("/api", api);

// ---- web UI (static, no build step) ----
// served from files embedded in the build (src/assets.ts), so the desktop binary needs no ui/ folder
app.get("*", async (c, next) => asset(c.req.path) ?? next());

// ---- MCP (Streamable HTTP, stateless) ----
app.use("/mcp", async (c, next) => {
  const origin = c.req.header("origin")?.toLowerCase();
  if (origin && !config.allowedOrigins.includes(origin)) return c.json({ error: "origin not allowed" }, 403);
  if (!oauth.verifyBearer(c.req.header("authorization"))) {
    c.header("WWW-Authenticate", oauth.wwwAuthenticate());
    return c.json({ error: "unauthorized" }, 401);
  }
  await next();
});

app.post("/mcp", bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
  let body: unknown;
  try { body = await c.req.json(); }
  catch { return c.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const [status, out] = handleMcpBody(body);
  if (!config.local) logWrites(body);
  if (status === 202) return c.body(null, 202);
  return c.json(out as object, 200);
});
// One line per write in the server's log (docker compose logs densho): when Claude gets no answer, it shows whether the
// call ever got here. Tool and project or task number only, never what was written.
function logWrites(body: unknown) {
  for (const m of (Array.isArray(body) ? body : [body]) as any[]) {
    const name = m?.params?.name, a = m?.params?.arguments;
    if (m?.method !== "tools/call" || !isWrite(name)) continue;
    const what = Number.isInteger(a?.id) ? `#${a.id}` : /^[a-z0-9-]{1,64}$/.test(a?.project ?? a?.slug ?? "") ? (a.project ?? a.slug) : "";
    console.log(`[mcp] ${new Date().toISOString()} ${name} ${what}`.trimEnd());
  }
}
// No server-initiated stream and no sessions in v0.1.
app.on(["GET", "DELETE"], "/mcp", (c) => c.body(null, 405, { Allow: "POST" }));

app.notFound((c) => c.json({ error: "not found" }, 404));
app.onError((e, c) => {
  console.error("[http]", e);
  return c.json({ error: "internal error" }, 500);
});

export { app };

// Start serving (the Docker entry calls this; the desktop binary too, on 127.0.0.1).
export async function serve() {
  if (config.local) { const { applyHost } = await import("./host"); applyHost(); }
  const housekeeping = () => { oauth.cleanup(); cleanupUiSessions(); };
  housekeeping();
  setInterval(housekeeping, 60 * 60 * 1000);
  const server = Bun.serve({ port: config.port, hostname: config.host, fetch: app.fetch });
  update.start();
  console.log(`densho ${config.version} on ${config.host}:${server.port} — ${config.publicUrl}`);
  return server;
}
