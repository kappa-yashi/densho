// One language for the whole app: English texts stand in the code, Greek ones in lang-el.js under the English text.
//   _("Save")   _`#${id} saved`   _n(3, "{0} task", "{0} tasks")   → a text not in lang-el.js shows in English;
// scripts/lang-check.ts (run by the release) fails when one is missing, so that can't slip through.
// The choice is stored on the server, so every device has it and Claude gets the rules in it. It is kept in this browser
// too: texts are picked while the page loads, before it can ask. Changing it loads the page again.
import { EL, EL_MSG } from "/ui/lang-el.js";

const KEY = "densho:lang";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
const saved = read(KEY);
export const LANG = saved === "el" || saved === "en" ? saved : /^el\b/i.test(navigator.language) ? "el" : "en";
export const OTHER = LANG === "el" ? "en" : "el";
document.documentElement.lang = LANG;

const fill = (s, args) => s.replace(/\{(\d)\}/g, (m, i) => (args[i] === undefined ? m : String(args[i])));
const find = (key) => (LANG === "el" ? EL[key] ?? key : key);
export function _(key, ...args) {
  if (typeof key === "string") return fill(find(key), args);
  return fill(find(key.reduce((s, part, i) => `${s}{${i - 1}}${part}`)), args); // _`…${x}…`
}
export const _n = (n, one, many, ...args) => _(n === 1 ? one : many, n, ...args);

// Messages that come from the server (errors, date warnings) are written in English there, for Claude too.
const patterns = Object.entries(EL_MSG).map(([en, el]) => [new RegExp(`^${en.split(/\{\d\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([\\s\\S]*?)")}$`), el]);
export function _msg(text) {
  if (LANG !== "el" || typeof text !== "string") return text;
  for (const [re, el] of patterns) { const m = re.exec(text); if (m) return fill(el, m.slice(1)); }
  return text;
}

/** Texts and labels that stand in index.html. */
export function translatePage(root = document.body) {
  if (LANG === "en") return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.data.trim(); if (t && EL[t]) n.data = n.data.replace(t, () => EL[t]); }
  for (const el of root.querySelectorAll("[title],[aria-label],[placeholder]"))
    for (const a of ["title", "aria-label", "placeholder"]) { const v = el.getAttribute(a); if (v && EL[v]) el.setAttribute(a, EL[v]); }
}

/** Before signing in only this browser knows the choice; boot() sends it on. */
export function chooseLang(l) { write(KEY, l); write(`${KEY}-new`, "1"); }
/** What the server knows wins, unless the choice was just made here. Returns what to send to the server, or null. */
export function settleLang(server) {
  const fresh = read(`${KEY}-new`) === "1" || !server;
  write(`${KEY}-new`, null);
  if (fresh) { write(KEY, LANG); return server === LANG ? null : LANG; }
  write(KEY, server);
  if (server !== LANG) location.reload();
  return null;
}
