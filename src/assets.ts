// The web UI files. Imported "as files" so `bun build --compile` puts them inside the binary;
// when run from source they are just paths into ui/.
import appCss from "../ui/app.css" with { type: "file" };
import appJs from "../ui/app.js" with { type: "file" };
import graphJs from "../ui/graph.js" with { type: "file" };
import rulesJs from "../ui/rules.js" with { type: "file" };
import i18nJs from "../ui/i18n.js" with { type: "file" };
import langElJs from "../ui/lang-el.js" with { type: "file" };
import panelJs from "../ui/panel.js" with { type: "file" };
import dragJs from "../ui/drag.js" with { type: "file" };
import mdJs from "../ui/md.js" with { type: "file" };
import helpJs from "../ui/help.js" with { type: "file" };
import indexHtml from "../ui/index.html" with { type: "file" };
import manifest from "../ui/manifest.webmanifest" with { type: "file" };
import swJs from "../ui/sw.js" with { type: "file" };
import f_latin_normal from "../ui/fonts/jetbrains-mono-latin-wght-normal.woff2" with { type: "file" };
import f_latin_ext_normal from "../ui/fonts/jetbrains-mono-latin-ext-wght-normal.woff2" with { type: "file" };
import f_greek_normal from "../ui/fonts/jetbrains-mono-greek-wght-normal.woff2" with { type: "file" };
import f_latin_italic from "../ui/fonts/jetbrains-mono-latin-wght-italic.woff2" with { type: "file" };
import f_greek_italic from "../ui/fonts/jetbrains-mono-greek-wght-italic.woff2" with { type: "file" };
import fontLicence from "../ui/fonts/OFL.txt" with { type: "file" };
import icon32 from "../ui/icon-32.png" with { type: "file" };
import icon180 from "../ui/icon-180.png" with { type: "file" };
import icon192 from "../ui/icon-192.png" with { type: "file" };
import icon512 from "../ui/icon-512.png" with { type: "file" };
import icon512m from "../ui/icon-512-maskable.png" with { type: "file" };

const TYPES: Record<string, string> = {
  css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", html: "text/html; charset=utf-8",
  webmanifest: "application/manifest+json", png: "image/png", woff2: "font/woff2", txt: "text/plain; charset=utf-8",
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
  "/ui/rules.js": rulesJs,
  "/ui/drag.js": dragJs,
  "/ui/panel.js": panelJs,
  "/ui/i18n.js": i18nJs,
  "/ui/lang-el.js": langElJs,
  "/ui/md.js": mdJs,
  "/ui/help.js": helpJs,
  "/ui/sw.js": swJs,
  "/ui/manifest.webmanifest": manifest,
  "/ui/fonts/jetbrains-mono-latin-wght-normal.woff2": f_latin_normal,
  "/ui/fonts/jetbrains-mono-latin-ext-wght-normal.woff2": f_latin_ext_normal,
  "/ui/fonts/jetbrains-mono-greek-wght-normal.woff2": f_greek_normal,
  "/ui/fonts/jetbrains-mono-latin-wght-italic.woff2": f_latin_italic,
  "/ui/fonts/jetbrains-mono-greek-wght-italic.woff2": f_greek_italic,
  "/ui/fonts/OFL.txt": fontLicence,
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
