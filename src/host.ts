// Desktop host mode: this computer's densho shared with your other devices over Tailscale.
// `tailscale serve` puts https://<this-pc>.<tailnet>.ts.net in front of 127.0.0.1:<port>; nothing is public.
// Turning it on needs a password (for the sign-in page on other devices) and makes a token for Claude on other PCs.
// Settings take effect at once (config is read per request), no restart.
import { existsSync } from "node:fs";
import { config } from "./config";
import { readLocal, updateLocal, type Local } from "./local";
import { randomToken, sha256hex } from "./oauth";

export function applyHost(l: Local = readLocal()) {
  const base = `http://127.0.0.1:${l.port}`;
  config.publicUrl = l.hostUrl || base;
  config.mcpResource = `${config.publicUrl}/mcp`;
  config.allowedOrigins = [...new Set(["https://claude.ai", "https://claude.com", base, ...(l.hostUrl ? [l.hostUrl] : [])])];
  config.extraTokenSha256 = l.hostTokenSha ? [l.hostTokenSha] : [];
  if (l.passwordHash) config.passwordHash = l.passwordHash;
}

function tailscaleBin(): string | null {
  const w = Bun.which("tailscale");
  if (w) return w;
  for (const p of ["/Applications/Tailscale.app/Contents/MacOS/Tailscale", "C:\\Program Files\\Tailscale\\tailscale.exe"]) if (existsSync(p)) return p;
  return null;
}
async function ts(args: string[]) {
  const bin = tailscaleBin();
  if (!bin) return { ok: false, out: "Tailscale was not found on this computer." };
  try {
    const p = Bun.spawn([bin, ...args], { stdout: "pipe", stderr: "pipe" });
    const out = ((await new Response(p.stdout).text()) + (await new Response(p.stderr).text())).trim();
    return { ok: (await p.exited) === 0, out };
  } catch (e: any) { return { ok: false, out: String(e?.message ?? e) }; }
}

export async function hostInfo() {
  const l = readLocal();
  const st = await ts(["status", "--json"]);
  let dns = "";
  if (st.ok) { try { dns = String(JSON.parse(st.out)?.Self?.DNSName ?? "").replace(/\.$/, ""); } catch { /* old tailscale */ } }
  return { on: !!l.hostUrl, url: l.hostUrl ?? "", tailscale: !!tailscaleBin(), running: st.ok, suggested: dns ? `https://${dns}` : "", password: !!l.passwordHash };
}

export async function hostOn(url: string, password: string) {
  url = url.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url)) throw new Error("The address must look like https://my-pc.my-tailnet.ts.net");
  const l = readLocal();
  if (!password && !l.passwordHash) throw new Error("Choose a password for the sign-in page on your other devices (at least 12 characters).");
  if (password && password.length < 12) throw new Error("The password needs at least 12 characters.");
  const token = randomToken(32);
  const hash = password ? await Bun.password.hash(password, { algorithm: "argon2id" }) : l.passwordHash!;
  const serve = await ts(["serve", "--bg", "--https=443", `http://127.0.0.1:${l.port}`]);
  const next = updateLocal((x) => { x.hostUrl = url; x.hostTokenSha = sha256hex(token); x.passwordHash = hash; });
  applyHost(next);
  return { url, token, serve };
}

export async function hostOff() {
  const serve = await ts(["serve", "--https=443", "off"]);
  const next = updateLocal((x) => { delete x.hostUrl; delete x.hostTokenSha; });
  applyHost(next);
  return { serve };
}
