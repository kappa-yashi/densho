// Single-user OAuth 2.1 authorization server for the MCP endpoint:
// RFC 9728 protected-resource metadata, RFC 8414 AS metadata, RFC 7591 dynamic client registration,
// authorization code + PKCE (S256 only), refresh-token rotation. Public clients only.
import { timingSafeEqual } from "node:crypto";
import type { Context } from "hono";
import { config } from "./config";
import { db, now } from "./db";
import { loginPage, messagePage, type Lang } from "./pages";
import { getLang } from "./rules";

const pageLang = (c: Context): Lang => getLang() ?? (/^el\b/i.test(c.req.header("accept-language") ?? "") ? "el" : "en");

const SCOPE = "densho";

// ---------- crypto helpers ----------
const b64url = (buf: Uint8Array) => Buffer.from(buf).toString("base64url");
export const randomToken = (bytes = 32) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256hex = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex");
const s256 = (verifier: string) => b64url(new Bun.CryptoHasher("sha256").update(verifier).digest() as Uint8Array);
function safeEq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- metadata ----------
export const protectedResourceMetadata = () => ({
  resource: config.mcpResource,
  authorization_servers: [config.publicUrl],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ["header"],
  resource_name: "densho",
});

export const authServerMetadata = () => ({
  issuer: config.publicUrl,
  authorization_endpoint: `${config.publicUrl}/authorize`,
  token_endpoint: `${config.publicUrl}/token`,
  registration_endpoint: `${config.publicUrl}/register`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  scopes_supported: [SCOPE],
  authorization_response_iss_parameter_supported: true,
});

export const wwwAuthenticate = () =>
  `Bearer resource_metadata="${config.publicUrl}/.well-known/oauth-protected-resource"`;

// ---------- bearer check (used by /mcp) ----------
export function verifyBearer(header: string | undefined): boolean {
  const m = /^Bearer\s+([A-Za-z0-9._~+/=-]{20,512})$/.exec(header ?? "");
  if (!m) return false;
  const h = sha256hex(m[1]!);
  if (config.apiTokenSha256 && safeEq(h, config.apiTokenSha256)) return true;
  for (const t of config.extraTokenSha256) if (safeEq(h, t)) return true;
  const row = db.query("SELECT client_id FROM oauth_tokens WHERE token_hash = ? AND kind = 'access' AND expires_at > ?").get(h, now()) as { client_id: string } | null;
  if (!row) return false;
  db.query("UPDATE oauth_clients SET last_used_at = ? WHERE client_id = ?").run(now(), row.client_id);
  return true;
}

// ---------- rate limiting for the login form ----------
const fails = new Map<string, { n: number; until: number }>();
let globalFails = { n: 0, until: 0 };
const WINDOW = 15 * 60;
export function limited(ip: string) {
  const t = now();
  const f = fails.get(ip);
  return (f && f.until > t && f.n >= 5) || (globalFails.until > t && globalFails.n >= 20);
}
export function recordFail(ip: string) {
  const t = now();
  const f = fails.get(ip);
  fails.set(ip, f && f.until > t ? { n: f.n + 1, until: f.until } : { n: 1, until: t + WINDOW });
  globalFails = globalFails.until > t ? { n: globalFails.n + 1, until: globalFails.until } : { n: 1, until: t + WINDOW };
}
// Behind a proxy (tailscale serve, cloudflared) the client IP comes from its header; the global cap covers spoofing.
export const clientIp = (c: Context) => c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "direct";

// ---------- redirect URI policy ----------
function redirectAllowed(uri: string): boolean {
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  if (u.hash || u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  if (!config.redirectHosts.includes(host)) return false;
  const loopback = host === "localhost" || host === "127.0.0.1";
  return u.protocol === "https:" || (u.protocol === "http:" && loopback);
}

// ---------- RFC 7591 registration ----------
export async function register(c: Context) {
  let body: any;
  try { body = await c.req.json(); } catch { return c.json({ error: "invalid_client_metadata", error_description: "JSON body required" }, 400); }
  const uris = body?.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0 || uris.length > 10 || !uris.every((u) => typeof u === "string" && redirectAllowed(u)))
    return c.json({ error: "invalid_redirect_uri", error_description: `redirect_uris must be https on: ${config.redirectHosts.join(", ")}` }, 400);
  if (body.token_endpoint_auth_method && body.token_endpoint_auth_method !== "none")
    return c.json({ error: "invalid_client_metadata", error_description: "only public clients (token_endpoint_auth_method=none)" }, 400);
  const count = (db.query("SELECT COUNT(*) AS n FROM oauth_clients").get() as { n: number }).n;
  if (count >= config.maxClients) return c.json({ error: "invalid_client_metadata", error_description: "client limit reached" }, 400);

  const client_id = `densho_${randomToken(18)}`;
  const name = typeof body.client_name === "string" ? body.client_name.slice(0, 100) : "Unnamed client";
  db.query("INSERT INTO oauth_clients (client_id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)").run(client_id, name, JSON.stringify(uris), now());
  return c.json({
    client_id, client_id_issued_at: now(), client_name: name, redirect_uris: uris,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
  }, 201);
}

// ---------- /authorize ----------
type Pending = { client_id: string; client_name: string; redirect_uri: string; state?: string; challenge: string; scope: string; exp: number };
const pending = new Map<string, Pending>();

function getClient(id: string) {
  return db.query("SELECT client_id, name, redirect_uris FROM oauth_clients WHERE client_id = ?").get(id) as
    { client_id: string; name: string; redirect_uris: string } | null;
}

function redirectWith(uri: string, params: Record<string, string | undefined>) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return u.toString();
}

const resourceOk = (r: string | undefined) =>
  !r || [config.mcpResource, config.publicUrl, `${config.publicUrl}/`].includes(r.replace(/\/+$/, "") || r);

export function authorizeGet(c: Context) {
  const q = c.req.query();
  const client = q.client_id ? getClient(q.client_id) : null;
  // Errors before we trust client_id + redirect_uri are shown here, never redirected.
  if (!client) return c.html(messagePage(pageLang(c), "Unknown client", "This client is not registered with densho."), 400);
  if (!q.redirect_uri || !(JSON.parse(client.redirect_uris) as string[]).includes(q.redirect_uri))
    return c.html(messagePage(pageLang(c), "Bad redirect", "redirect_uri does not match the registered client."), 400);

  const fail = (error: string, d: string) => c.redirect(redirectWith(q.redirect_uri!, { error, error_description: d, state: q.state, iss: config.publicUrl }));
  if (q.response_type !== "code") return fail("unsupported_response_type", "response_type must be code");
  if (!q.code_challenge || q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge))
    return fail("invalid_request", "PKCE S256 code_challenge required");
  if (!resourceOk(q.resource)) return fail("invalid_target", "unknown resource");

  for (const [k, v] of pending) if (v.exp < now()) pending.delete(k);
  const id = randomToken(24);
  pending.set(id, {
    client_id: client.client_id, client_name: client.name, redirect_uri: q.redirect_uri, state: q.state,
    challenge: q.code_challenge, scope: SCOPE, exp: now() + config.authReqTtl,
  });
  return c.html(loginPage(pageLang(c), { id, clientName: client.name, redirectHost: new URL(q.redirect_uri).host }));
}

export async function authorizePost(c: Context) {
  const f = await c.req.parseBody();
  const id = String(f.req ?? "");
  const p = pending.get(id);
  if (!p || p.exp < now()) { pending.delete(id); return c.html(messagePage(pageLang(c), "Expired", "This sign-in request expired. Start again from Claude."), 400); }

  if (f.action === "deny") {
    pending.delete(id);
    return c.redirect(redirectWith(p.redirect_uri, { error: "access_denied", state: p.state, iss: config.publicUrl }));
  }

  const ip = clientIp(c);
  if (limited(ip)) return c.html(messagePage(pageLang(c), "Slow down", "Too many failed attempts. Try again in 15 minutes."), 429);
  const pw = String(f.password ?? "");
  const good = pw.length > 0 && pw.length < 1024 && (await Bun.password.verify(pw, config.passwordHash).catch(() => false));
  if (!good) {
    recordFail(ip);
    console.warn(`[auth] failed login from ${ip}`);
    return c.html(loginPage(pageLang(c), { id, clientName: p.client_name, redirectHost: new URL(p.redirect_uri).host, error: "Wrong password" }), 401);
  }

  pending.delete(id);
  const code = randomToken(32);
  db.query("INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, challenge, scope, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(sha256hex(code), p.client_id, p.redirect_uri, p.challenge, p.scope, now() + config.codeTtl);
  console.log(`[auth] approved client ${p.client_id} (${p.client_name})`);
  return c.redirect(redirectWith(p.redirect_uri, { code, state: p.state, iss: config.publicUrl }));
}

// ---------- /token ----------
function issue(client_id: string, scope: string) {
  const access = randomToken(32), refresh = randomToken(32), t = now();
  const ins = db.query("INSERT INTO oauth_tokens (token_hash, kind, client_id, scope, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)");
  ins.run(sha256hex(access), "access", client_id, scope, t + config.accessTtl, t);
  ins.run(sha256hex(refresh), "refresh", client_id, scope, t + config.refreshTtl, t);
  return { access_token: access, token_type: "Bearer", expires_in: config.accessTtl, refresh_token: refresh, scope };
}

export async function token(c: Context) {
  c.header("Cache-Control", "no-store");
  c.header("Pragma", "no-cache");
  const f = await c.req.parseBody();
  const bad = (error: string, d: string, status: 400 | 401 = 400) => c.json({ error, error_description: d }, status);
  const client_id = String(f.client_id ?? "");
  if (!client_id || !getClient(client_id)) return bad("invalid_client", "unknown client_id", 401);

  if (f.grant_type === "authorization_code") {
    const code = String(f.code ?? ""), verifier = String(f.code_verifier ?? "");
    const h = sha256hex(code);
    const row = db.query("SELECT * FROM oauth_codes WHERE code_hash = ?").get(h) as any;
    db.query("DELETE FROM oauth_codes WHERE code_hash = ?").run(h); // single use, even on failure
    if (!row || row.expires_at < now()) return bad("invalid_grant", "code invalid or expired");
    if (row.client_id !== client_id) return bad("invalid_grant", "code was issued to another client");
    if (row.redirect_uri !== String(f.redirect_uri ?? "")) return bad("invalid_grant", "redirect_uri mismatch");
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || !safeEq(s256(verifier), row.challenge)) return bad("invalid_grant", "PKCE verification failed");
    return c.json(issue(client_id, row.scope));
  }

  if (f.grant_type === "refresh_token") {
    const h = sha256hex(String(f.refresh_token ?? ""));
    const row = db.query("SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'").get(h) as any;
    if (!row || row.expires_at < now() || row.client_id !== client_id) return bad("invalid_grant", "refresh token invalid");
    db.query("DELETE FROM oauth_tokens WHERE token_hash = ?").run(h); // rotation
    return c.json(issue(client_id, row.scope));
  }

  return bad("unsupported_grant_type", "use authorization_code or refresh_token");
}

// ---------- housekeeping ----------
export function cleanup() {
  const t = now();
  db.query("DELETE FROM oauth_codes WHERE expires_at < ?").run(t);
  db.query("DELETE FROM oauth_tokens WHERE expires_at < ?").run(t);
  // clients registered but never used for 7 days, or idle for 90 days with no live tokens
  db.query(`DELETE FROM oauth_clients WHERE
      ((last_used_at IS NULL AND created_at < ?) OR (last_used_at < ?))
      AND client_id NOT IN (SELECT client_id FROM oauth_tokens)`).run(t - 7 * 86400, t - 90 * 86400);
}

export function revokeAll() {
  db.query("DELETE FROM oauth_tokens").run();
  db.query("DELETE FROM oauth_codes").run();
}
