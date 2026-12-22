// Windows file details for `bun build --compile` (icon, name, version, publisher).
// Bun can only write them when it runs on Windows, so on other systems this returns nothing.
import { join } from "node:path";
import pkg from "../package.json";

export function winFlags(root: string): string[] {
  if (process.platform !== "win32") return [];
  const v = String(pkg.version).split("-")[0].split(".").concat(["0", "0", "0"]).slice(0, 4).join(".");
  return [
    `--windows-icon=${join(root, "desktop", "src-tauri", "icons", "icon.ico")}`,
    "--windows-title=densho",
    "--windows-publisher=kappa.yashi",
    `--windows-version=${v}`,
    "--windows-description=densho - task and handoff notebook for Claude",
    "--windows-copyright=(c) kappa.yashi - https://www.kappayashi.page/",
  ];
}
