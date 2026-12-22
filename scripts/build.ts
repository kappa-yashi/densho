// Builds the desktop downloads: one `densho` binary per platform and one Claude Desktop extension (.mcpb) per platform.
//   bun run scripts/build.ts                 every platform (needs to download Bun runtimes the first time)
//   bun run scripts/build.ts linux-x64       just one (names: windows-x64 linux-x64 linux-arm64 macos-x64 macos-arm64)
// Output in dist/: densho-<platform>(.exe), densho-<platform>.mcpb, SHA256SUMS.txt
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { winFlags } from "./winflags";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const dist = join(root, "dist");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const TARGETS: Record<string, { bun: string; os: "win32" | "darwin" | "linux"; exe: string }> = {
  "windows-x64": { bun: "bun-windows-x64", os: "win32", exe: "densho.exe" },
  "linux-x64": { bun: "bun-linux-x64", os: "linux", exe: "densho" },
  "linux-arm64": { bun: "bun-linux-arm64", os: "linux", exe: "densho" },
  "macos-x64": { bun: "bun-darwin-x64", os: "darwin", exe: "densho" },
  "macos-arm64": { bun: "bun-darwin-arm64", os: "darwin", exe: "densho" },
};
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(TARGETS);

// tool list for the manifest, straight from the MCP server
process.env.DENSHO_LOCAL = "1"; process.env.DENSHO_PUBLIC_URL = "http://127.0.0.1"; process.env.DENSHO_DB = ":memory:";
const { toolSummaries } = await import("../src/mcp");

const run = async (cmd: string[], cwd = root) => {
  const p = Bun.spawn(cmd, { cwd, stdout: "inherit", stderr: "inherit" });
  if ((await p.exited) !== 0) throw new Error(`failed: ${cmd.join(" ")}`);
};
mkdirSync(dist, { recursive: true });
const sums: string[] = [];
const sha = (f: string) => new Bun.CryptoHasher("sha256").update(readFileSync(f)).digest("hex");

for (const name of want) {
  const t = TARGETS[name];
  if (!t) { console.error(`unknown platform ${name}`); process.exit(1); }
  const out = join(dist, `densho-${name}${t.os === "win32" ? ".exe" : ""}`);
  console.log(`\n== ${name}`);
  await run(["bun", "build", "--compile", "--minify", `--target=${t.bun}`, ...(t.os === "win32" ? winFlags(process.cwd()) : []), "src/main.ts", "--outfile", out]);
  // Apple Silicon refuses to run unsigned code: sign ad hoc (no Apple account needed); only possible on a Mac
  if (t.os === "darwin" && process.platform === "darwin") await run(["codesign", "--force", "--sign", "-", out]);
  sums.push(`${sha(out)}  ${out.split("/").pop()}`);

  // Claude Desktop extension: the same binary, started as `densho mcp`
  const dir = join(dist, `mcpb-${name}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "server"), { recursive: true });
  copyFileSync(out, join(dir, "server", t.exe));
  copyFileSync(join(root, "ui", "icon-512.png"), join(dir, "icon.png"));
  const manifest = {
    manifest_version: "0.3",
    name: "densho",
    display_name: "densho 伝書",
    version: pkg.version,
    description: "Task + handoff log that Claude chat and Claude Code share: tasks with dependencies, handoffs, decisions.",
    long_description: "densho keeps the state of your projects (open tasks and what they wait on, the latest handoff, decisions, session logs) on your own computer, so every Claude chat and Claude Code session can pick up where the last one stopped. Open the app with the `densho` program to see the board, list and graph.",
    author: { name: "kappa.yashi", url: "https://www.kappayashi.page" },
    repository: { type: "git", url: "https://github.com/kappa-yashi/densho" },
    homepage: "https://github.com/kappa-yashi/densho",
    license: "PolyForm-Noncommercial-1.0.0 with additional terms (see LICENSE.md)",
    icon: "icon.png",
    server: {
      type: "binary",
      entry_point: `server/${t.exe}`,
      mcp_config: { command: `\${__dirname}/server/${t.exe}`, args: ["mcp"] },
    },
    tools: toolSummaries(),
    keywords: ["tasks", "handoff", "claude code", "project", "dependencies"],
    compatibility: { platforms: [t.os] },
  };
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest, null, 2));
  const mcpb = join(dist, `densho-${name}.mcpb`);
  // on Windows "npx" is a .cmd script that Bun.spawn can't start directly; `bun x` runs the same package
  await run(process.platform === "win32" ? ["bun", "x", "@anthropic-ai/mcpb@2", "pack", dir, mcpb] : ["npx", "--yes", "@anthropic-ai/mcpb@2", "pack", dir, mcpb]);
  rmSync(dir, { recursive: true, force: true });
  sums.push(`${sha(mcpb)}  ${mcpb.split("/").pop()}`);
}
writeFileSync(join(dist, "SHA256SUMS.txt"), sums.join("\n") + "\n");
console.log(`\n${sums.length} files in dist/:\n${sums.join("\n")}`);
