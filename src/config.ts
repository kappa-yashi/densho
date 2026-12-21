// All runtime settings come from the environment (see .env.example).
// Two ways to run, one codebase: the server (Docker, src/index.ts) and the desktop binary (src/main.ts),
// which sets DENSHO_LOCAL=1 and the rest of these variables before anything else is loaded.
const local = process.env.DENSHO_LOCAL === "1";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
}

const publicUrl = req("DENSHO_PUBLIC_URL").replace(/\/+$/, "");
if (!/^https?:\/\//.test(publicUrl)) throw new Error("DENSHO_PUBLIC_URL must start with http(s)://");

const list = (v: string | undefined, d: string) =>
  (v || d).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export const config: {
  [k: string]: any; local: boolean; host: string; port: number; dbPath: string; publicUrl: string; mcpResource: string; passwordHash: string;
  apiTokenSha256: string; extraTokenSha256: string[]; redirectHosts: string[]; allowedOrigins: string[]; version: string;
} = {
  local,
  host: process.env.DENSHO_HOST ?? (local ? "127.0.0.1" : "0.0.0.0"),
  port: Number(process.env.DENSHO_PORT ?? 8080),
  dbPath: process.env.DENSHO_DB ?? "./data/densho.db",
  publicUrl,
  mcpResource: `${publicUrl}/mcp`,
  // argon2id hash from `bun run cli hash-password` — gates the OAuth login page
  // (desktop: optional — the app signs the browser in with a one-time link instead)
  passwordHash: local ? (process.env.DENSHO_PASSWORD_HASH ?? "") : req("DENSHO_PASSWORD_HASH"),
  // optional static bearer for Claude Code / scripts (from `bun run cli gen-token`); stored as sha256 hex
  apiTokenSha256: (process.env.DENSHO_API_TOKEN_SHA256 ?? "").toLowerCase(),
  // desktop host mode: more accepted tokens (comma-separated sha256 hex) — the token handed to your other devices
  extraTokenSha256: list(process.env.DENSHO_EXTRA_TOKENS_SHA256, ""),
  // OAuth clients may only redirect to these hosts
  redirectHosts: list(process.env.DENSHO_REDIRECT_HOSTS, "claude.ai,claude.com,localhost,127.0.0.1"),
  // browser Origins allowed on /mcp (requests without Origin are allowed: server-to-server)
  allowedOrigins: list(
    process.env.DENSHO_ALLOWED_ORIGINS,
    `https://claude.ai,https://claude.com,${publicUrl}`,
  ),
  accessTtl: 60 * 60, // 1 h
  refreshTtl: 60 * 60 * 24 * 30, // 30 d
  codeTtl: 60, // 1 min
  authReqTtl: 10 * 60, // login form valid 10 min
  maxClients: 100,
  version: "0.5.0",
};
