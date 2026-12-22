// Builds the densho program for the tray app (desktop/), named the way Tauri expects a sidecar:
// desktop/src-tauri/binaries/densho-<rust target triple>(.exe). Default: this machine's triple.
//   bun run scripts/sidecar.ts [triple]
import { mkdirSync } from "node:fs";
import { winFlags } from "./winflags";
import { join } from "node:path";

const BUN: Record<string, string> = {
  "x86_64-pc-windows-msvc": "bun-windows-x64",
  "x86_64-unknown-linux-gnu": "bun-linux-x64",
  "aarch64-unknown-linux-gnu": "bun-linux-arm64",
  "x86_64-apple-darwin": "bun-darwin-x64",
  "aarch64-apple-darwin": "bun-darwin-arm64",
};
const root = join(import.meta.dir, "..");
let triple = process.argv[2];
if (!triple) {
  const p = Bun.spawnSync(["rustc", "-vV"]);
  triple = /host:\s*(\S+)/.exec(p.stdout.toString())?.[1] ?? "";
}
const target = BUN[triple];
if (!target) { console.error(`no Bun target for ${triple}`); process.exit(1); }
const dir = join(root, "desktop", "src-tauri", "binaries");
mkdirSync(dir, { recursive: true });
const out = join(dir, `densho-${triple}${triple.includes("windows") ? ".exe" : ""}`);
const r = Bun.spawnSync(["bun", "build", "--compile", "--minify", `--target=${target}`, ...(triple.includes("windows") ? winFlags(root) : []), "src/main.ts", "--outfile", out], { cwd: root, stdout: "inherit", stderr: "inherit" });
if (r.exitCode !== 0) process.exit(1);
if (triple.includes("apple") && process.platform === "darwin") Bun.spawnSync(["codesign", "--force", "--sign", "-", out], { stdout: "inherit", stderr: "inherit" });
console.log(`sidecar: ${out}`);
