// The web UI files. Imported "as files" so `bun build --compile` puts them inside the binary;
// when run from source they are just paths into ui/.
import appCss from "../ui/app.css" with { type: "file" };
import appJs from "../ui/app.js" with { type: "file" };
import graphJs from "../ui/graph.js" with { type: "file" };
import mdJs from "../ui/md.js" with { type: "file" };
import helpJs from "../ui/help.js" with { type: "file" };
import indexHtml from "../ui/index.html" with { type: "file" };
import manifest from "../ui/manifest.webmanifest" with { type: "file" };
import swJs from "../ui/sw.js" with { type: "file" };
import icon32 from "../ui/icon-32.png" with { type: "file" };
import icon180 from "../ui/icon-180.png" with { type: "file" };
import icon192 from "../ui/icon-192.png" with { type: "file" };
import icon512 from "../ui/icon-512.png" with { type: "file" };
import icon512m from "../ui/icon-512-maskable.png" with { type: "file" };

const TYPES: Record<string, string> = {
  css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", html: "text/html; charset=utf-8",
  webmanifest: "application/manifest+json", png: "image/png",
};

// served path → embedded file
export const ASSETS: Record<string, string> = {
  "/": indexHtml,
  "/sw.js": swJs,
  "/manifest.webmanifest": manifest,
  "/ui/index.html": indexHtml,
  "/ui/app.css": appCss,
  "/ui/app.js": appJs,
  "/ui/graph.js": graphJs,
  "/ui/md.js": mdJs,
  "/ui/help.js": helpJs,
  "/ui/sw.js": swJs,
  "/ui/manifest.webmanifest": manifest,
  "/ui/icon-32.png": icon32,
  "/ui/icon-180.png": icon180,
  "/ui/icon-192.png": icon192,
  "/ui/icon-512.png": icon512,
  "/ui/icon-512-maskable.png": icon512m,
};

export function asset(path: string): Response | null {
  const f = ASSETS[path];
  if (!f) return null;
  const ext = path === "/" ? "html" : path.split(".").pop()!;
  return new Response(Bun.file(f), { headers: { "Content-Type": TYPES[ext] ?? "application/octet-stream", "Cache-Control": "no-cache" } });
}
