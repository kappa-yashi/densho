// The side panel: open, minimized (a strip of project logos) or closed; and turning a picked file into a logo.
import { _, _n } from "/ui/i18n.js";

// ---------- a logo from a file ----------
const SIDE = 192, MAX_FILE = 3_000_000;
const dataUrl = (text) => { const b = new TextEncoder().encode(text); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return `data:image/svg+xml;base64,${btoa(s)}`; };
// Nothing of the SVG is kept, only its picture. It is still cleaned before it is drawn: only drawing elements, no
// scripts, no handlers, no links to anywhere outside the file.
const SVG_OK = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask", "use", "symbol", "title", "desc", "style", "text", "tspan"]);
export function cleanSvg(text) {
  if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(text)) throw new Error(_("This SVG has parts densho doesn't accept"));
  text = text.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, ""); // before it is even read
  const doc = new DOMParser().parseFromString(text, "image/svg+xml"), root = doc.documentElement;
  if (doc.querySelector("parsererror") || root.localName !== "svg") throw new Error(_("This file is not a picture densho can read"));
  for (const el of [root, ...root.querySelectorAll("*")]) {
    if (!SVG_OK.has(el.localName.toLowerCase()) || (el.namespaceURI !== "http://www.w3.org/2000/svg")) { el.remove(); continue; }
    if (el.localName === "style" && /@import|url\(\s*["']?(?!#)|expression|javascript:/i.test(el.textContent)) { el.remove(); continue; }
    for (const a of [...el.attributes]) {
      const n = a.localName.toLowerCase(), v = a.value;
      if (n.startsWith("on") || (n === "href" && !v.trim().startsWith("#")) || /javascript:|url\(\s*["']?(?!#)/i.test(v)) el.removeAttributeNode(a);
    }
  }
  if (!root.getAttribute("viewBox") && parseFloat(root.getAttribute("width")) && parseFloat(root.getAttribute("height"))) root.setAttribute("viewBox", `0 0 ${parseFloat(root.getAttribute("width"))} ${parseFloat(root.getAttribute("height"))}`);
  const box = (root.getAttribute("viewBox") ?? "0 0 1 1").trim().split(/[\s,]+/).map(Number), k = 1024 / Math.max(box[2] || 1, box[3] || 1);
  root.setAttribute("width", String((box[2] || 1) * k)); root.setAttribute("height", String((box[3] || 1) * k));
  return new XMLSerializer().serializeToString(doc);
}
/** → { png: base64, tone } · tone: how light the picture is (0–1), null when it brings its own background. */
export async function logoFromFile(file) {
  if (file.size > MAX_FILE) throw new Error(_("The file is too big (max 3 MB)"));
  const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  if (!svg && !["image/png", "image/webp", "image/jpeg"].includes(file.type)) throw new Error(_("SVG, PNG, WebP or JPG, please"));
  const url = svg ? dataUrl(cleanSvg(await file.text())) : await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error(_("This file is not a picture densho can read"))); img.src = url; });
  if (!img.naturalWidth || img.naturalWidth * img.naturalHeight > 60e6) throw new Error(_("This file is not a picture densho can read"));
  // empty edges off first, so that every logo fills its square alike
  const first = 384, k = Math.min(first / img.naturalWidth, first / img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = (a, b) => { const c = document.createElement("canvas"); c.width = a; c.height = b; return c; };
  const c1 = canvas(w, h), g1 = c1.getContext("2d", { willReadFrequently: true }); g1.imageSmoothingQuality = "high"; g1.drawImage(img, 0, 0, w, h);
  const px = g1.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, sum = 0, seen = 0, solid = 0;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = px[i + 3]; if (a < 12) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (a > 250) solid++;
    sum += (0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2])) * a; seen += a;
  }
  if (x1 < 0) throw new Error(_("The picture is empty"));
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = SIDE / Math.max(bw, bh), c2 = canvas(SIDE, SIDE), g2 = c2.getContext("2d"); g2.imageSmoothingQuality = "high";
  g2.drawImage(c1, x0, y0, bw, bh, (SIDE - bw * s) / 2, (SIDE - bh * s) / 2, bw * s, bh * s);
  const own = solid / (bw * bh) > 0.97 && Math.abs(bw - bh) < 0.06 * Math.max(bw, bh);
  return { png: c2.toDataURL("image/png").split(",")[1], tone: own ? null : Math.round((sum / seen) * 1000) / 1000 };
}

// ---------- the square: logo or two letters ----------
const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export function letters(name) {
  const w = name.normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? ["?"];
  return (w.length > 1 ? w[0][0] + w[1][0] : [...w[0]].slice(0, 2).join("")).toUpperCase();
}
const hue = (slug) => { let n = 7; for (const c of slug) n = (n * 31 + c.codePointAt(0)) >>> 0; return (n * 137.508) % 360; };
/** info: {logo, tone, bg} from /api/panel, or {src, tone, bg} for a preview */
export function tile(h, project, info, panelColor) {
  const src = info?.src ?? (info?.logo ? `/api/logo/${encodeURIComponent(project.slug)}?v=${info.logo}` : null);
  if (!src) { const el = h("span", { class: "tile letters", "aria-hidden": "true" }, letters(project.name)); el.style.setProperty("--hue", hue(project.slug).toFixed(0)); return el; }
  let bg = info.bg ?? "auto";
  // auto: only a logo that would sink into the panel gets a ground of its own
  if (bg === "auto") bg = info.tone === null || info.tone === undefined || ratio(info.tone, lum(panelColor)) >= 2.6 ? "none" : info.tone > 0.35 ? "dark" : "light";
  return h("span", { class: `tile pic on-${bg}`, "aria-hidden": "true" }, h("img", { src, alt: "", draggable: "false", decoding: "async" }));
}

// ---------- three states, one button ----------
const NEXT = { open: "mini", mini: "closed", closed: "open" };
export const nextState = (s) => NEXT[s] ?? "open";
export const stateTitle = (next) => (next === "mini" ? _("Minimize the panel (p)") : next === "closed" ? _("Hide the panel (p)") : _("Open the panel (p)"));

/** The name beside a square of the strip: at once, not after the browser's delay. */
export function railTip(side) {
  const tip = document.querySelector("#rail-tip");
  const show = (e) => {
    const a = e.target.closest?.("[data-tip]"); if (!a || !side.parentElement.classList.contains("side-mini")) return hide();
    const r = a.getBoundingClientRect(); tip.textContent = a.dataset.tip; tip.hidden = false;
    tip.style.left = `${r.right + 8}px`; tip.style.top = `${r.top + r.height / 2}px`;
  };
  const hide = () => { tip.hidden = true; };
  side.addEventListener("pointerover", show); side.addEventListener("focusin", show);
  side.addEventListener("pointerleave", hide); side.addEventListener("focusout", hide); side.addEventListener("click", hide);
  return hide;
}
export const tipText = (p, late) => [p.name, _n(p.open_tasks, "{0} open task", "{0} open tasks"), p.rule_changes_waiting ? _("a rule waits for your answer") : "", p.delete_request ? _("asked to delete") : "", late ? _n(late, "{0} late", "{0} are late") : ""].filter(Boolean).join(" · ");
