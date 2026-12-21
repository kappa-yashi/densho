// MCP over stdio for the desktop binary: Claude Desktop / Claude Code start `densho mcp` themselves and talk to it
// through stdin/stdout, one JSON-RPC message per line. No network and no token: only programs this user runs can
// reach it. Same tools and the same database as the app (SQLite WAL, so the app may be open at the same time).
import { handleMcpBody } from "./mcp";

export async function runStdio() {
  const out = (m: unknown) => process.stdout.write(JSON.stringify(m) + "\n");
  const dec = new TextDecoder();
  let buf = "";
  for await (const chunk of Bun.stdin.stream()) {
    buf += dec.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg: unknown;
      try { msg = JSON.parse(line); } catch { out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); continue; }
      try {
        const [, res] = handleMcpBody(msg);
        if (res) out(res);
      } catch (e) {
        console.error("[densho mcp]", e);
        const id = (msg as any)?.id ?? null;
        if (id !== null) out({ jsonrpc: "2.0", id, error: { code: -32603, message: "Internal error" } });
      }
    }
  }
}
