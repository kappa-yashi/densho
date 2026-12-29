// densho web UI — no framework, no build step. Strict CSP: no inline script/style; dynamic values via CSSOM.
import { md } from "/ui/md.js";
import { renderGraph } from "/ui/graph.js";
import { GUIDE, ABOUT } from "/ui/help.js";
import { cardDrag } from "/ui/drag.js";
import { renderRules } from "/ui/rules.js";
import { logoFromFile, nextState, railTip, stateTitle, tile, tipText } from "/ui/panel.js";
import { LANG, OTHER, _, _msg, _n, chooseLang, settleLang, translatePage } from "/ui/i18n.js";

translatePage();

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const VIEWS = ["board", "list", "graph", "rules", "handoff", "activity", "decisions"];
const STATUSES = ["todo", "doing", "blocked", "done", "dropped"];
// "todo" is how a task is stored; on screen it is "to do" or "waiting" (open dependencies), like the board columns.
function shown(t) {
  if (t.status !== "todo") return t.status;
  const waits = t.waiting_on ? t.waiting_on.length > 0 : (state.ctx?.tasks?.waiting ?? []).some((w) => w.id === t.id);
  return waits ? "waiting" : "ready";
}
const statusName = (s) => (s === "todo" || s === "ready" ? "to do" : s);
// Same list, names and colours as kappayashi.page (src/config/themes.ts). First = default.
const THEMES = {
  "kappa": { name: "kappa.yashi", bg: "#001015", bg2: "#00090d", panel: "#010d11", raise: "#032129", text: "#e4f1f5", dim: "#74a8b7", line: "#002730", primary: "#f36358", link: "#16f6a1", warm: "#9e7335", good: "#5bbd74", scheme: "dark" },
  "outpost": { name: "Outpost", bg: "#111111", bg2: "#0b0b0b", panel: "#0e0e0e", raise: "#2b2b2b", text: "#e8e3d6", dim: "#8b867b", line: "#35322d", primary: "#c83637", link: "#5fc3cf", warm: "#e0b04a", good: "#58b98a", scheme: "dark" },
  "green": { name: "Phosphor Green", bg: "#0a120b", bg2: "#040905", panel: "#0d1a0e", raise: "#122414", text: "#66ff99", dim: "#00aa44", line: "#00441b", primary: "#00ff66", link: "#00ffcc", warm: "#00dd88", good: "#66ff99", scheme: "dark" },
  "amber": { name: "Amber CRT", bg: "#140d04", bg2: "#0a0602", panel: "#1d1306", raise: "#291a08", text: "#ffd066", dim: "#b37b00", line: "#4a3200", primary: "#ffb000", link: "#ffcc00", warm: "#e69d00", good: "#ffd066", scheme: "dark" },
  "cyan": { name: "Cyber Cyan", bg: "#051014", bg2: "#02070a", panel: "#091920", raise: "#0e242e", text: "#70f5ff", dim: "#009cb3", line: "#003d47", primary: "#00f0ff", link: "#ff007f", warm: "#00d5e6", good: "#70f5ff", scheme: "dark" },
  "dracula": { name: "Dracula Synth", bg: "#110e1b", bg2: "#08060e", panel: "#191428", raise: "#221c38", text: "#d6bbfb", dim: "#9175cc", line: "#3b2c59", primary: "#bd93f9", link: "#ff79c6", warm: "#50fa7b", good: "#d6bbfb", scheme: "dark" },
  "mono": { name: "Monochrome", bg: "#0f0f0f", bg2: "#080808", panel: "#191919", raise: "#252525", text: "#eeeeee", dim: "#888888", line: "#333333", primary: "#ffffff", link: "#00e5ff", warm: "#aaaaaa", good: "#eeeeee", scheme: "dark" },
  "cappuccino": { name: "Cappuccino", bg: "#1b1411", bg2: "#0e0a08", panel: "#251c18", raise: "#322620", text: "#f5e6d3", dim: "#a88e79", line: "#4a352c", primary: "#e69a58", link: "#e69a58", warm: "#d4813b", good: "#f5e6d3", scheme: "dark" },
  "nord": { name: "Nord", bg: "#2e3440", bg2: "#242933", panel: "#2a303b", raise: "#3b4252", text: "#d8dee9", dim: "#98a2b7", line: "#434c5e", primary: "#88c0d0", link: "#81a1c1", warm: "#ebcb8b", good: "#a3be8c", scheme: "dark" },
  "tokyo-night": { name: "Tokyo Night", bg: "#1a1b26", bg2: "#14141b", panel: "#16161e", raise: "#292e42", text: "#c0caf5", dim: "#7982a9", line: "#2f334d", primary: "#7aa2f7", link: "#7dcfff", warm: "#e0af68", good: "#9ece6a", scheme: "dark" },
  "tokyo-storm": { name: "Tokyo Night Storm", bg: "#24283b", bg2: "#1f2335", panel: "#20243a", raise: "#2f3549", text: "#c0caf5", dim: "#8c94bc", line: "#3b4261", primary: "#7aa2f7", link: "#7dcfff", warm: "#e0af68", good: "#9ece6a", scheme: "dark" },
  "gruvbox-dark": { name: "Gruvbox Dark", bg: "#282828", bg2: "#1d2021", panel: "#242424", raise: "#3c3836", text: "#ebdbb2", dim: "#a89984", line: "#504945", primary: "#fe8019", link: "#83a598", warm: "#fabd2f", good: "#b8bb26", scheme: "dark" },
  "gruvbox-light": { name: "Gruvbox Light", bg: "#fbf1c7", bg2: "#f2e5bc", panel: "#ebdbb2", raise: "#e6d8b3", text: "#3c3836", dim: "#6a5d52", line: "#bdae93", primary: "#af3a03", link: "#076678", warm: "#84570a", good: "#6b670c", scheme: "light" },
  "electron": { name: "Electron", bg: "#ffffff", bg2: "#f2f2f2", panel: "#e6e6e6", raise: "#c7c6fb", text: "#000000", dim: "#67648f", line: "#001eff", primary: "#0008ff", link: "#474eb3", warm: "#1100ff", good: "#1d1b27", scheme: "light" },
  "electron-dark": { name: "Electron Dark", bg: "#121212", bg2: "#1f1f1f", panel: "#121212", raise: "#00003d", text: "#ffffff", dim: "#a19dcd", line: "#0000ff", primary: "#6b75ff", link: "#717af8", warm: "#7d86ff", good: "#d9d9d9", scheme: "dark" },
  "emerald": { name: "Emerald", bg: "#111111", bg2: "#0b0b0b", panel: "#0e0e0e", raise: "#2b2b2b", text: "#d3e1c1", dim: "#8b867b", line: "#35322d", primary: "#00a313", link: "#dd4646", warm: "#e18f4c", good: "#169a08", scheme: "dark" },
  "pine-forest": { name: "Pine Forest", bg: "#051f1c", bg2: "#040905", panel: "#051f1c", raise: "#0e3a34", text: "#ffffff", dim: "#00a5a8", line: "#1d9083", primary: "#008a7a", link: "#00f5d8", warm: "#179586", good: "#71bcb3", scheme: "dark" },
  "kachi": { name: "Kachi", bg: "#0b0d11", bg2: "#0b0d11", panel: "#0b0d11", raise: "#111419", text: "#ece6d6", dim: "#8f8a7e", line: "#1f2229", primary: "#d43125", link: "#ece6d6", warm: "#c9952e", good: "#4e9a73", scheme: "dark" },
  "softimage": { name: "Softimage XSI", bg: "#908e8d", bg2: "#989493", panel: "#aca8a7", raise: "#bab6b5", text: "#161515", dim: "#383534", line: "#787473", primary: "#729ec0", link: "#14335c", warm: "#473d2a", good: "#2e4a24", scheme: "light", shape: "xsi" },
};

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const state = { projects: [], slug: null, view: "board", ctx: null, tasks: [], focus: { col: 0, row: 0 }, theme: store.get("densho:theme", "kappa"), listFilter: "", listStatus: "open", handoffVersion: null, editing: false, graph: null, graphScope: store.get("densho:graph-scope", "project"), graphFocus: null };

// ---------- helpers ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v; // only used with md() output
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
// who wrote it: Claude's chat and Claude Code by name; other AI tools as they call themselves
const SRC = { densho: "densho", chat: _("Claude chat"), code: "Claude Code", me: _("me") };
const srcName = (s) => SRC[s] ?? s;
// ---------- deadlines: a day, no time. The server says how many days are left (in its time zone). ----------
const MON = _("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec").split(" ");
const WD = _("Sun Mon Tue Wed Thu Fri Sat").split(" ");
const dayLabel = (iso) => { const [y, m, d] = iso.split("-").map(Number); const dt = new Date(Date.UTC(y, m - 1, d)); return `${WD[dt.getUTCDay()]} ${d} ${MON[m - 1]}`; };
const dueText = (t) => t.days_left < 0 ? _`${-t.days_left}d late` : t.days_left === 0 ? _("due today") : t.days_left === 1 ? _("due tomorrow") : _`due ${dayLabel(t.due)}`;
const inherited = (t) => (t.due_from === "plan" || !!t.needed_by) && (!t.due_date || t.due < t.due_date);
function dueChip(t) {
  if (!t.due) return null;
  const cls = t.days_left < 0 ? "over" : t.days_left <= 7 ? "soon" : "later";
  const own = t.due_date ? _` (its own date: ${dayLabel(t.due_date)})` : "";
  const why = t.due_from === "plan" ? _`plan: finish by ${dayLabel(t.due)} so the project ends on time` + own : inherited(t) ? _`needed by #${t.needed_by.id} ${t.needed_by.title}` + own : _`due ${dayLabel(t.due)}`;
  return h("span", { class: `chip due ${cls}${inherited(t) ? " inh" : ""}`, title: why }, inherited(t) ? `${dueText(t)} ↑` : dueText(t));
}
// in a column: the earliest date first, then the rest in their usual order
const byDue = (items) => items.map((t, i) => [t, i]).sort(([a, i], [b, j]) => (a.due && b.due ? (a.due < b.due ? -1 : a.due > b.due ? 1 : i - j) : a.due ? -1 : b.due ? 1 : i - j)).map(([t]) => t);
const ago = (iso) => {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return _("now");
  if (s < 3600) return _`${Math.floor(s / 60)}m`;
  if (s < 86400) return _`${Math.floor(s / 3600)}h`;
  if (s < 86400 * 30) return _`${Math.floor(s / 86400)}d`;
  return iso.slice(0, 10);
};
let toastTimer;
function toast(msg, bad = false, undo = null) {
  const t = $("#toast");
  t.replaceChildren(msg, ...(undo ? [h("button", { type: "button", class: "ghost", onclick: () => { t.classList.remove("on", "act"); undo(); } }, _("Undo"))] : []));
  t.classList.toggle("act", !!undo);
  t.classList.toggle("bad", bad);
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("on", "act"), undo ? 7000 : 2600);
}

async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    method: opts.method ?? "GET",
    headers: { "X-Densho": "1", ...(opts.body ? { "Content-Type": "application/json" } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  if (res.status === 401 && path !== "/login") { showLogin(); throw new Error("unauthorized"); }
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error(_msg(data?.error ?? `HTTP ${res.status}`));
  return data;
}

// ---------- custom themes (theme editor; stored on the server, so every device has them) ----------
const CKEYS = ["bg", "bg2", "panel", "raise", "text", "dim", "line", "primary", "link", "warm", "good"];
const lumOf = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const contrastOf = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const asTheme = (t) => ({ name: t.name, ...t.colors, scheme: lumOf(t.colors.bg) < 0.18 ? "dark" : "light", custom: true });
function addCustomThemes(list) {
  for (const k of Object.keys(THEMES)) if (k.startsWith("c:")) delete THEMES[k];
  for (const t of list) THEMES[`c:${t.id}`] = asTheme(t);
}
// a custom theme in use is kept in this browser too, so the page has its colours before it signs in
try { const c = JSON.parse(store.get("densho:ctheme", "null")); if (c?.id && c.colors) addCustomThemes([c]); } catch { /* none */ }

function applyTheme(name, preview) {
  const t = preview ?? THEMES[name] ?? THEMES.kappa;
  if (!preview) state.theme = THEMES[name] ? name : "kappa";
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(t)) if (k !== "scheme" && k !== "name" && k !== "shape") root.setProperty(`--${k}`, v);
  // a theme can bring its own shapes as well as colours (Softimage XSI: relief, round corners, dark wells, grid)
  if (t.shape) document.documentElement.dataset.shape = t.shape; else delete document.documentElement.dataset.shape;
  root.setProperty("color-scheme", t.scheme);
  // text on primary-coloured buttons: black or white, whichever has more contrast (like the site's onPrimary)
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const L = lum(t.primary);
  root.setProperty("--on-primary", (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#000000" : "#ffffff");
  $('meta[name="theme-color"]').setAttribute("content", t.bg);
  if (preview) return;
  if (state.projects.length) renderProjects(); // the ground behind a logo depends on the theme
  $("#theme-btn").textContent = _`theme: ${THEMES[state.theme].name}`;
  store.set("densho:theme", state.theme);
  if (state.theme.startsWith("c:")) { const c = THEMES[state.theme]; store.set("densho:ctheme", JSON.stringify({ id: state.theme.slice(2), name: c.name, colors: Object.fromEntries(CKEYS.map((k) => [k, c[k]])) })); }
}
async function loadCustomThemes() {
  try { state.customThemes = await api("/themes"); addCustomThemes(state.customThemes); } catch { state.customThemes = []; }
  if (!THEMES[state.theme]) applyTheme("kappa");
}

// ---------- theme editor ----------
const CLABEL = { bg: _("background"), bg2: _("bars, fields, dialogs"), panel: _("cards, side panel"), raise: _("raised parts (used on kappayashi.page)"), text: _("text"), dim: _("dim text, borders of buttons"), line: _("lines, borders"), primary: _("accent, buttons, focus"), link: _("links, headings h3"), warm: _("headings h2, decisions"), good: _("ok, sessions") };
// the text/background pairs densho draws, with the WCAG AA minimum each needs
const PAIRS = [["text", "bg", 4.5, _("text")], ["text", "panel", 4.5, _("text on cards")], ["text", "bg2", 4.5, _("text in fields")], ["dim", "bg", 4.5, _("dim text")], ["dim", "panel", 4.5, _("dim on cards")],
  ["link", "bg", 4.5, _("links")], ["warm", "bg", 4.5, _("h2 headings")], ["good", "bg", 4.5, _("ok text")], ["primary", "bg", 3, _("accent, focus ring")]];
let th = null; // the theme being edited: { name, colors }
function openThemer() {
  const dlg = $("#themer-dlg");
  const base = $("#th-base");
  base.replaceChildren(...Object.entries(THEMES).map(([k, t]) => h("option", { value: k }, t.custom ? _`${t.name} (yours)` : t.name)));
  base.value = state.theme;
  const fromKey = (k) => { const t = THEMES[k] ?? THEMES.kappa; return { name: t.custom ? t.name : "", colors: Object.fromEntries(CKEYS.map((c) => [c, t[c]])), shape: t.shape }; };
  th = fromKey(state.theme);
  $("#th-grid").replaceChildren(...CKEYS.map((k) => h("label", { class: "th-row" }, h("span", {}, CLABEL[k]),
    h("input", { type: "color", "data-k": k, "aria-label": CLABEL[k] }), h("code", { "data-h": k }, ""))));
  for (const i of $$("#th-grid input")) i.addEventListener("input", () => { th.colors[i.dataset.k] = i.value.toLowerCase(); reflect(); });
  base.onchange = () => { const keep = $("#th-name").value; th = fromKey(base.value); if (!THEMES[base.value]?.custom) th.name = keep; reflect(); note(_`started from ${THEMES[base.value].name}`); };
  reflect(); paintList(); note("");
  dlg.showModal();
}
const note = (m) => { $("#th-note").textContent = m; };
function reflect() {
  for (const i of $$("#th-grid input")) { i.value = th.colors[i.dataset.k]; $(`#th-grid [data-h="${i.dataset.k}"]`).textContent = th.colors[i.dataset.k]; }
  $("#th-name").value = th.name;
  applyTheme(null, { name: th.name || "preview", ...th.colors, shape: th.shape, scheme: lumOf(th.colors.bg) < 0.18 ? "dark" : "light" });
  const bad = PAIRS.filter(([f, b, min]) => contrastOf(th.colors[f], th.colors[b]) < min).map(([f, b, min, where]) => _`${where} ${contrastOf(th.colors[f], th.colors[b]).toFixed(1)}:1 (needs ${min})`);
  const el = $("#th-contrast");
  el.textContent = bad.length ? _`Hard to read (below WCAG AA): ${bad.join(" · ")}` : _("Contrast: every pair is readable (WCAG AA).");
  el.classList.toggle("warn", bad.length > 0);
}
function paintList() {
  const items = state.customThemes ?? [];
  $("#th-list").replaceChildren(...(items.length ? items.map((t) => h("li", {},
    h("span", { class: "th-sw", "aria-hidden": "true" }, ...["bg", "panel", "primary", "link", "warm", "text"].map((k) => { const i = h("i", {}); i.style.background = t.colors[k]; return i; })),
    h("button", { type: "button", class: "ghost th-use", title: _("use this theme"), onclick: () => { applyTheme(`c:${t.id}`); th = { name: t.name, colors: { ...t.colors } }; $("#th-base").value = `c:${t.id}`; reflect(); note(_`using "${t.name}"`); } }, t.name),
    h("button", { type: "button", class: "ghost th-del", "aria-label": _`delete ${t.name}`, onclick: async () => {
      if (!confirm(_`Delete the theme "${t.name}" on every device?`)) return;
      try { await api(`/themes/${encodeURIComponent(t.id)}`, { method: "DELETE" }); if (state.theme === `c:${t.id}`) applyTheme("kappa"); await loadCustomThemes(); paintList(); note(_`deleted "${t.name}"`); } catch (e) { note(e.message); }
    } }, "✕"))) : [h("li", { class: "th-empty" }, _("nothing saved yet"))]));
}
$("#themer-btn").addEventListener("click", openThemer);
$("#th-name").addEventListener("input", (e) => { th.name = e.target.value; });
$("#th-save").addEventListener("click", async () => {
  th.name = th.name.trim() || _("my theme");
  try {
    const t = await api("/themes", { method: "PUT", body: { name: th.name, colors: th.colors } });
    await loadCustomThemes(); applyTheme(`c:${t.id}`); paintList();
    $("#th-base").replaceChildren(...Object.entries(THEMES).map(([k, x]) => h("option", { value: k }, x.custom ? _`${x.name} (yours)` : x.name))); $("#th-base").value = `c:${t.id}`;
    note(_`saved "${t.name}" and switched to it`);
  } catch (e) { note(e.message); }
});
$("#th-revert").addEventListener("click", () => { const k = $("#th-base").value; const t = THEMES[k]; th = { name: t.custom ? t.name : th.name, colors: Object.fromEntries(CKEYS.map((c) => [c, t[c]])), shape: t.shape }; reflect(); note(_("back to the start theme")); });
$("#th-export").addEventListener("click", () => {
  const name = th.name.trim() || _("my theme");
  // same file format as the kappayashi.page theme editor
  const blob = new Blob([JSON.stringify({ kappayashi: "theme", v: 1, name, colors: th.colors }, null, 2)], { type: "application/json" });
  const a = h("a", { href: URL.createObjectURL(blob), download: `ky-theme-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom"}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); note(_("exported"));
});
$("#th-import").addEventListener("change", async (e) => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
  if (f.size > 4096) return note(_("too big for a theme file (max 4 KB)"));
  try {
    const o = JSON.parse(await f.text()), src = o.colors ?? o.c;
    if (!src || CKEYS.some((k) => !/^#[0-9a-f]{6}$/i.test(src[k] ?? ""))) throw new Error();
    th = { name: String(o.name ?? _("imported")).slice(0, 32), colors: Object.fromEntries(CKEYS.map((k) => [k, src[k].toLowerCase()])) };
    reflect(); note(_`imported "${th.name}" — press save to keep it`);
  } catch { note(_("not a theme file (needs the 11 colours as #rrggbb)")); }
});
$("#themer-dlg").addEventListener("close", () => applyTheme(state.theme)); // leaving without saving: back to the theme in use
const nextTheme = () => { const k = Object.keys(THEMES); applyTheme(k[(k.indexOf(state.theme) + 1) % k.length]); };

// ---------- auth ----------
async function showLogin() {
  $("#app").hidden = true;
  $("#login").hidden = false;
  // the desktop app signs in with a one-time link; a password is optional there
  let info = { local: false, password: true };
  try { info = await (await fetch("/api/login", { headers: { "X-Densho": "1" } })).json(); } catch { /* server */ }
  $("#login-local").hidden = !info.local;
  $("#login-pw-wrap").hidden = info.local && !info.password;
  if (!$("#login-pw-wrap").hidden) $("#login-pw").focus();
}
// one-time sign-in link from the desktop app: /#k=<key>
async function linkLogin() {
  const m = /^#k=([A-Za-z0-9_-]{10,200})$/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, "", location.pathname);
  try { await api("/login", { method: "POST", body: { key: m[1] } }); }
  catch (err) { $("#login-err").textContent = err.message; }
}
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#login-err").textContent = "";
  try {
    await api("/login", { method: "POST", body: { password: $("#login-pw").value } });
    $("#login-pw").value = "";
    $("#login").hidden = true;
    await boot();
  } catch (err) { $("#login-err").textContent = err.message; }
});
$("#logout").addEventListener("click", async () => { await api("/logout", { method: "POST" }).catch(() => {}); showLogin(); });

// ---------- routing ----------
function parseHash() {
  const [, slug, view] = location.hash.split("/");
  return { slug: slug ? decodeURIComponent(slug) : null, view: VIEWS.includes(view) ? view : "board" };
}
const go = (slug, view = state.view) => { location.hash = `#/${encodeURIComponent(slug)}/${view}`; };
window.addEventListener("hashchange", () => {
  if (/^#k=/.test(location.hash)) { $("#login").hidden = true; boot(); }
  else if (location.hash === "#setup" && state.local) { history.replaceState(null, "", `#/${state.slug}/${state.view}`); openSetup(); }
  else route();
});

let pendingEdit = false;
async function route() {
  const { slug, view } = parseHash();
  const has = (x) => !!x && state.projects.some((p) => p.slug === x);
  const last = store.get("densho:last");
  const target = has(slug) ? slug : has(last) ? last : state.projects[0]?.slug;
  if (!target) { renderEmpty(); return; }
  if (target !== slug) history.replaceState(null, "", `#/${encodeURIComponent(target)}/${view}`);
  if (target !== state.slug) { state.focus = { col: 0, row: 0 }; state.handoffVersion = null; }
  state.slug = target;
  state.view = view;
  state.editing = pendingEdit && view === "handoff";
  state.rulesEdit = false; state.rulesVersion = null;
  pendingEdit = false;
  store.set("densho:last", target);
  $("#side").classList.remove("open");
  syncMenu();
  renderChrome();
  await load();
}
function editHandoff() {
  if (state.view === "handoff") { state.editing = true; state.handoffVersion = null; render(); }
  else { pendingEdit = true; go(state.slug, "handoff"); }
}

// ---------- data ----------
async function loadProjects() { [state.projects, state.panel] = await Promise.all([api("/projects"), api("/panel").catch(() => ({}))]); renderProjects(); }
async function load() {
  if (!state.slug) return;
  try {
    if (state.view === "list") state.tasks = await api(`/tasks?project=${encodeURIComponent(state.slug)}&status=${state.listStatus}&limit=500`);
    if (state.view === "graph") {
      const grp = state.projects.find((p) => p.slug === state.slug)?.group ?? "";
      if (state.graphScope === "group" && !grp) state.graphScope = "project";
      state.graph = await api(state.graphScope === "all" ? "/graph" : state.graphScope === "group" ? `/graph?group=${encodeURIComponent(grp)}` : `/graph?project=${encodeURIComponent(state.slug)}`);
    }
    if (state.view === "rules") state.rules = await api(`/rules/${encodeURIComponent(state.slug)}`);
    state.ctx = await api(`/context/${encodeURIComponent(state.slug)}`);
    render();
  } catch (e) { if (e.message !== "unauthorized") toast(e.message, true); }
}
async function refresh() { await loadProjects(); await load(); }

// ---------- chrome ----------
const panelColor = () => { const c = getComputedStyle(document.documentElement).getPropertyValue(document.documentElement.dataset.shape === "xsi" ? "--panel" : "--bg2").trim(); return /^#[0-9a-f]{6}$/i.test(c) ? c : "#808080"; };
function renderProjects() {
  const nav = $("#projects");
  // grouped by umbrella (the group set on each project); projects with no group come last
  const groups = [...new Set(state.projects.map((p) => p.group ?? ""))];
  const many = groups.length > 1 || (groups[0] ?? "") !== "";
  nav.replaceChildren(...groups.flatMap((g) => [
    many ? h("div", { class: "pgroup" }, h("span", {}, g || _("no group"))) : null,
    ...state.projects.filter((p) => (p.group ?? "") === g).map((p) =>
      h("a", { href: `#/${encodeURIComponent(p.slug)}/${state.view}`, "aria-current": p.slug === state.slug ? "page" : null, "data-tip": tipText(p, state.panel?.[p.slug]?.late), "aria-label": p.name },
        h("span", { class: "tile-box" }, tile(h, p, state.panel?.[p.slug], panelColor()), p.rule_changes_waiting || p.delete_request || state.panel?.[p.slug]?.late ? h("i", { class: `dot ${p.delete_request || state.panel?.[p.slug]?.late ? "late" : ""}` }) : null),
        h("span", { class: "p-n", title: p.description || null }, p.name), p.delete_request ? h("span", { class: "del-mark", title: _("Asked to delete") }, "✕") : null, p.rule_changes_waiting ? h("span", { class: "rule-mark", title: _("Rule changes wait for your answer") }, `? ${p.rule_changes_waiting}`) : null, h("span", { class: "n" }, p.open_tasks))),
  ].filter(Boolean)));
  paintDelBar(); paintRuleBar(); paintPlanBar();
}
// red bar on a project an AI asked to delete: only the person can delete it (twice), or keep it
function paintDelBar() {
  const bar = $("#del-bar"); if (!bar) return;
  const p = state.projects.find((x) => x.slug === state.slug);
  const r = p?.delete_request;
  bar.hidden = !r;
  if (!r) { bar.replaceChildren(); return; }
  bar.replaceChildren(
    h("span", { class: "del-msg" }, _`${srcName(r.by)} asked to delete this project`, r.reason ? h("span", { class: "del-why" }, ` — ${r.reason}`) : null),
    h("button", { type: "button", class: "danger", onclick: () => openDelete(p.slug) }, _("Delete…")),
    h("button", { type: "button", class: "ghost", onclick: async () => { try { await api(`/projects/${encodeURIComponent(p.slug)}/keep`, { method: "POST" }); await loadProjects(); toast(_("kept · request removed")); } catch (e) { toast(e.message, true); } } }, _("Keep it")));
}
// a rule change waits for an answer: shown over every view of the project except the rules themselves
function paintRuleBar() {
  const bar = $("#rule-bar"); if (!bar) return;
  const n = state.projects.find((x) => x.slug === state.slug)?.rule_changes_waiting ?? 0;
  bar.hidden = !n;
  bar.replaceChildren(...(bar.hidden ? [] : [
    h("span", { class: "del-msg" }, _n(n, "{0} rule change for this project waits for your answer", "{0} rule changes for this project wait for your answer")),
    h("button", { type: "button", class: "primary", onclick: () => { state.rulesJump = true; state.view === "rules" ? render() : go(state.slug, "rules"); } }, _("Read and answer"))]));
}
// the project's deadline and the plan: fits / late / missing estimates (numbers come from the server)
function paintPlanBar() {
  const bar = $("#plan-bar"); if (!bar) return;
  const p = state.projects.find((x) => x.slug === state.slug);
  const pl = state.ctx?.plan && state.ctx?.project?.slug === state.slug ? state.ctx.plan : null;
  if (!p?.due_date && !pl) { bar.hidden = true; bar.replaceChildren(); return; }
  bar.hidden = false;
  const left = pl?.work_days_left;
  const head = p?.due_date ? _`deadline ${dayLabel(p.due_date)}` + (left != null ? ` · ${_n(left, "{0} work day left", "{0} work days left")}` : "") : _("no deadline");
  const calNote = p?.holidays_in_use === "GR" ? _("Greek holidays off") : "";
  const missed = pl?.task_dates_missed?.length ?? 0;
  const state_ = !pl ? "" : pl.fits === false || missed ? "late" : pl.fits === true ? "ok" : "";
  bar.className = `plan-bar ${state_}`;
  const verdict = !pl ? _("add estimates to the tasks (or ask Claude) and densho plans it") :
    pl.fits === false ? `${_n(-pl.spare_work_days, "late by {0} work day", "late by {0} work days")} · ${_`earliest finish ${dayLabel(pl.forecast_finish)}`}` :
    pl.fits === true ? `${_`on track · done by ${dayLabel(pl.forecast_finish)}`} · ${_n(pl.spare_work_days, "{0} work day to spare", "{0} work days to spare")}` :
    _`with these estimates: done by ${dayLabel(pl.forecast_finish)}`;
  bar.replaceChildren(...[
    h("span", { class: "pb-head", title: [calNote, p?.days_off?.length ? _`days off: ${p.days_off.join(", ")}` : ""].filter(Boolean).join(" · ") || null }, head),
    h("span", { class: `pb-verdict${pl?.fits === true ? " ok" : pl?.fits === false ? " late" : ""}` }, verdict),
    pl?.critical_path?.length ? h("span", { class: "pb-crit", title: _("critical path: no slack") }, _`critical: ${pl.critical_path.map((x) => x.split(" ")[0]).join(" → ")}`) : null,
    missed ? h("span", { class: "pb-missed", title: pl.task_dates_missed.join("\n") }, _n(missed, "{0} task date can't be met", "{0} task dates can't be met")) : null,
    pl?.missing_estimates?.length ? h("span", { class: "pb-miss" }, _n(pl.missing_estimates.length, "{0} task without an estimate", "{0} tasks without an estimate")) : null].filter(Boolean)); // a bare null would be written out as the word "null"
}
// two steps: see what goes, then type the project's id
async function openDelete(slug) {
  const p = state.projects.find((x) => x.slug === slug); if (!p) return;
  let c; try { c = await api(`/projects/${encodeURIComponent(slug)}/contents`); } catch (e) { toast(e.message, true); return; }
  const dlg = $("#del-dlg"), body = $("#del-body");
  const n = (k, one, many) => _n(c[k], one, many);
  const step2 = () => {
    const inp = h("input", { id: "del-confirm", autocomplete: "off", spellcheck: "false", "aria-label": _`Type ${slug} to confirm` });
    const go2 = h("button", { type: "button", class: "danger", disabled: true }, _("Delete for good"));
    const err = h("p", { class: "err", role: "alert" });
    inp.addEventListener("input", () => { go2.disabled = inp.value.trim() !== slug; });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter" && !go2.disabled) go2.click(); });
    go2.addEventListener("click", async () => {
      go2.disabled = true;
      try {
        const r = await api(`/projects/${encodeURIComponent(slug)}/delete`, { method: "POST", body: { confirm: inp.value.trim() } });
        dlg.close(); $("#project-dlg").open && $("#project-dlg").close();
        await loadProjects(); await route();
        toast(_`${p.name} deleted · a copy is in ${r.saved_to}`);
      } catch (e) { err.textContent = e.message; go2.disabled = false; }
    });
    body.replaceChildren(
      h("p", { class: "del-step" }, _("Step 2 of 2")),
      h("p", {}, _("To delete it, type the project's id: "), h("code", {}, slug)),
      inp, err,
      h("div", { class: "dlg-actions" }, go2, h("button", { type: "button", class: "ghost", onclick: () => dlg.close() }, _("Cancel"))));
    inp.focus();
  };
  body.replaceChildren(
    h("p", { class: "del-step" }, _("Step 1 of 2")),
    h("p", { class: "del-q" }, _("Delete "), h("b", {}, p.name), _(" and everything in it?")),
    h("ul", { class: "del-list" },
      h("li", {}, _n(c.tasks, "{0} task ({1} open)", "{0} tasks ({1} open)", c.open_tasks)),
      h("li", {}, n("decisions", "{0} decision", "{0} decisions")),
      h("li", {}, _`the rules (${n("rules_versions", "{0} version", "{0} versions")})`),
      h("li", {}, _`the handoff (${n("handoff_versions", "{0} version", "{0} versions")})`),
      h("li", {}, n("sessions", "{0} session in the activity log", "{0} sessions in the activity log"))),
    h("p", { class: "dim" }, _("densho first saves a copy of the project as a JSON file in the “deleted” folder next to its data; densho restore-project <file> brings it back.")),
    h("div", { class: "dlg-actions" }, h("button", { type: "button", class: "danger", onclick: step2 }, _("Continue")), h("button", { type: "button", class: "ghost", onclick: () => dlg.close() }, _("Cancel"))));
  dlg.showModal();
}
function renderChrome() {
  renderProjects();
  const p = state.projects.find((x) => x.slug === state.slug);
  $("#title").replaceChildren(h("span", { class: "pname" }, p?.name ?? ""), p?.description ? h("span", { class: "desc", title: p.description }, p.description) : "");
  document.title = `${p?.name ?? "densho"} · densho`;
  $("#views").replaceChildren(...VIEWS.map((v) => h("a", { href: `#/${encodeURIComponent(state.slug)}/${v}`, "aria-current": v === state.view ? "page" : null }, v)));
}
function renderEmpty() {
  $("#title").textContent = _("No projects yet");
  $("#views").replaceChildren();
  $("#view").replaceChildren(h("p", { class: "dim" }, _("Create a project with “+ project”, or ask Claude to run create_project.")));
}

// ---------- views ----------
function render() {
  paintPlanBar();
  const v = $("#view");
  const fn = { board: renderBoard, list: renderList, graph: graphView, rules: rulesView, handoff: renderHandoff, activity: renderActivity, decisions: renderDecisions }[state.view];
  v.replaceChildren(fn());
  if (state.view === "board" || state.view === "list") paintFocus();
}

function rulesView() {
  if (!state.rules) return h("p", { class: "dim" }, _("loading…"));
  setTimeout(() => { if (state.rulesJump) { state.rulesJump = false; $(".rc")?.scrollIntoView({ block: "start" }); } }, 0);
  return renderRules({ data: state.rules, project: state.projects.find((p) => p.slug === state.slug), state, h, md, api, ago, srcName, toast, refresh, rerender: render });
}

function graphView() {
  if (!state.graph) return h("p", { class: "dim" }, _("loading…"));
  return renderGraph({ data: state.graph, state, h, store, openTask, go, statusName, ago, dueChip, rerender: render,
    onScope: (s) => { state.graphScope = s; store.set("densho:graph-scope", s); load(); } });
}

function boardColumns() {
  const t = state.ctx.tasks;
  return [
    { key: "ready", name: "to do", items: byDue(t.ready) },
    { key: "waiting", name: "waiting", items: byDue(t.waiting) },
    { key: "doing", name: "doing", items: byDue(t.doing) },
    { key: "blocked", name: "blocked", items: byDue(t.blocked) },
    { key: "done", name: "closed", items: state.ctx.recently_closed.map((x) => ({ ...x, closed: true })) },
  ];
}

function card(t) {
  const meta = t.closed
    ? [h("span", {}, `${t.status} ${ago(t.closed_at)}`)]
    : [
        dueChip(t),
        (t.priority ?? 2) <= 1 ? h("span", { class: `chip prio p${t.priority}`, title: t.priority === 0 ? _("priority 0: urgent") : _("priority 1: high") }, `P${t.priority}`) : null,
        h("span", { class: `chip src ${SRC[t.source] ? t.source : "ai"}`, title: _`written by ${srcName(t.source)}` }, srcName(t.source)),
        ...(t.waiting_on ?? []).map((d) => h("span", { class: "chip wait", title: _("waits on") }, `← #${d}`)),
        ...t.tags.map((g) => h("span", { class: "chip" }, g)),
        h("span", { title: t.updated_at }, ago(t.updated_at)),
      ];
  return h("li", { class: `card-t${t.closed ? " closed" : ""}`, "data-id": t.id, tabindex: "-1", onclick: () => openTask(t.id) },
    h("div", {}, h("span", { class: "id" }, `#${t.id}`), t.title),
    h("div", { class: "meta" }, ...meta));
}

// Phones: columns stack as closed sections (FAQ style). By default one open at a time; the "keep open" switch lets
// several stay open. Both remembered per browser. Wider screens ignore all of this.
const phone = () => matchMedia("(max-width: 640px)").matches;
const openCols = new Set((() => { try { return JSON.parse(store.get("densho:cols-open", "[]")); } catch { return []; } })());
let keepOpen = store.get("densho:cols-multi", "0") === "1";
const saveCols = () => store.set("densho:cols-open", JSON.stringify([...openCols]));
function setCol(col, open) {
  col.classList.toggle("open", open);
  col.querySelector(".col-head").setAttribute("aria-expanded", String(open));
  open ? openCols.add(col.dataset.key) : openCols.delete(col.dataset.key);
}
function toggleCol(col) {
  if (!phone()) return;
  const open = !col.classList.contains("open");
  if (open && !keepOpen) for (const other of document.querySelectorAll(".board .col.open")) if (other !== col) setCol(other, false);
  setCol(col, open);
  saveCols();
}
function renderBoard() {
  if (!keepOpen && openCols.size > 1) { const last = [...openCols].pop(); openCols.clear(); openCols.add(last); saveCols(); }
  const sw = h("label", { class: "keep-open" },
    h("input", { type: "checkbox", checked: keepOpen, role: "switch" }), h("span", {}, _("keep sections open")));
  sw.querySelector("input").addEventListener("change", (e) => {
    keepOpen = e.target.checked;
    store.set("densho:cols-multi", keepOpen ? "1" : "0");
    if (!keepOpen) { // back to one-at-a-time: keep only the first open section
      const open = [...document.querySelectorAll(".board .col.open")];
      open.slice(1).forEach((c) => setCol(c, false));
      saveCols();
    }
  });
  return h("div", { class: "board" }, sw, boardColumns().map((c) => {
    const isOpen = openCols.has(c.key);
    const col = h("section", { class: `col ${c.key}${isOpen ? " open" : ""}`, "data-key": c.key });
    const btn = h("button", { type: "button", class: "col-head", "aria-expanded": String(isOpen) },
      h("span", {}, h("span", { class: "chev", "aria-hidden": "true" }, "▸"), c.name), h("span", {}, c.items.length));
    btn.addEventListener("click", () => toggleCol(col));
    col.append(h("h2", {}, btn),
      h("div", { class: "col-body" }, h("ul", { class: "cards" }, c.items.length ? c.items.map(card) : h("li", { class: "empty" }, "—"))));
    return col;
  }));
}

function renderList() {
  const f = state.listFilter.toLowerCase();
  const rows = state.tasks.filter((t) => !f || `${t.id} ${t.title} ${t.tags.join(" ")} ${t.body}`.toLowerCase().includes(f));
  const filter = h("input", { placeholder: _("filter…"), value: state.listFilter, "aria-label": _("Filter tasks") });
  filter.addEventListener("input", () => { state.listFilter = filter.value; const pos = filter.selectionStart; render(); const nf = $(".list-tools input"); nf.focus(); nf.setSelectionRange(pos, pos); });
  const sel = h("select", { "aria-label": _("Status filter") }, ["open", "all", ...STATUSES].map((s) => h("option", { value: s, selected: s === state.listStatus }, s === "todo" ? "to do + waiting" : s === "open" ? _("all open") : s === "all" ? _("all") : s)));
  sel.addEventListener("change", async () => { state.listStatus = sel.value; await load(); });
  return h("div", {},
    h("div", { class: "list-tools" }, filter, sel, h("span", { class: "dim" }, _n(rows.length, "{0} task", "{0} tasks"))),
    h("table", { class: "tasks" },
      h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "p"), h("th", {}, _("status")), h("th", {}, _("title")), h("th", {}, _("due")), h("th", { class: "hide-sm" }, _("tags")), h("th", { class: "hide-sm" }, _("updated")))),
      h("tbody", {}, rows.map((t) => h("tr", { "data-id": t.id, onclick: () => openTask(t.id) },
        h("td", { class: "dim" }, t.id), h("td", {}, t.priority), h("td", {}, h("span", { class: `st ${shown(t)}` }, statusName(shown(t)))),
        h("td", {}, t.title), h("td", {}, dueChip(t) ?? (t.due_date ? h("span", { class: "dim" }, dayLabel(t.due_date)) : "")), h("td", { class: "hide-sm dim" }, t.tags.join(", ")), h("td", { class: "hide-sm dim" }, ago(t.updated_at)))))));
}

function renderHandoff() {
  const cur = state.ctx.handoff;
  const wrap = h("div", { class: "handoff" });
  const left = h("div", {});
  const showing = state.handoffVersion && state.handoffVersion.version !== cur?.version ? state.handoffVersion : cur;
  if (state.editing) {
    const ta = h("textarea", { "aria-label": _("Handoff markdown") });
    ta.value = cur?.body ?? "";
    const err = h("p", { class: "err" });
    const save = async () => {
      try {
        const r = await api(`/handoff/${encodeURIComponent(state.slug)}`, { method: "PUT", body: { body: ta.value, expected_version: cur?.version ?? 0 } });
        state.editing = false;
        toast(_`handoff v${r.version} saved`);
        await load();
      } catch (e) { err.textContent = e.message; }
    };
    ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); save(); } if (e.key === "Escape") { state.editing = false; render(); } });
    left.append(
      h("div", { class: "handoff-bar" }, h("span", { class: "grow" }, _`editing v${cur?.version ?? 0} → v${(cur?.version ?? 0) + 1}  ·  Ctrl+S saves`),
        h("button", { class: "primary", onclick: save }, _("Save")), h("button", { class: "ghost", onclick: () => { state.editing = false; render(); } }, _("Cancel"))),
      ta, err);
    setTimeout(() => ta.focus(), 0);
  } else {
    left.append(
      h("div", { class: "handoff-bar" },
        h("span", { class: "grow" }, showing ? `v${showing.version} · ${srcName(showing.source)} · ${ago(showing.created_at)}${showing !== cur ? _("  (old version)") : ""}` : _("no handoff yet")),
        h("button", { onclick: () => { state.editing = true; state.handoffVersion = null; render(); }, title: "e" }, cur ? _("Edit") : _("Write"))),
      h("article", { class: "prose", html: md(showing?.body ?? "") }));
  }
  const hist = h("aside", { class: "hist" }, h("h3", {}, _("versions")));
  wrap.append(left, hist);
  api(`/handoff/${encodeURIComponent(state.slug)}/history`).then((vs) => {
    for (const v of vs) {
      const active = (state.handoffVersion?.version ?? cur?.version) === v.version;
      hist.append(h("button", { "aria-current": active ? "true" : null, onclick: async () => {
        state.handoffVersion = v.version === cur?.version ? null : await api(`/handoff/${encodeURIComponent(state.slug)}/${v.version}`);
        render();
      } }, `v${v.version} · ${srcName(v.source)} · ${ago(v.created_at)}`));
    }
  }).catch(() => {});
  return wrap;
}

function renderActivity() {
  const list = h("ul", { class: "feed" }, h("li", { class: "dim" }, _("loading…")));
  api(`/feed?project=${encodeURIComponent(state.slug)}&limit=100`).then((items) => {
    list.replaceChildren(...items.map((it) => {
      const what = {
        note: () => [h("a", { href: "#", onclick: (e) => { e.preventDefault(); openTask(it.ref); } }, `#${it.ref} ${it.title}`), h("div", { class: "text" }, it.text)],
        task: () => [h("a", { href: "#", onclick: (e) => { e.preventDefault(); openTask(it.ref); } }, `#${it.ref} ${it.title}`), h("div", { class: "text" }, _("created"))],
        session: () => [h("div", { class: "text" }, it.text)],
        handoff: () => [h("span", {}, `handoff v${it.ref}`)],
        rules: () => [h("a", { href: `#/${encodeURIComponent(it.project)}/rules` }, `rules v${it.ref}`), it.title ? h("div", { class: "text" }, it.title) : null],
        "rule asked": () => [h("a", { href: `#/${encodeURIComponent(it.project)}/rules` }, it.title), h("div", { class: "text" }, it.text)],
        decision: () => [h("span", {}, it.title), it.text ? h("div", { class: "text" }, it.text) : null],
      }[it.kind]();
      return h("li", {}, h("span", { class: "when", title: it.at }, `${ago(it.at)} · ${srcName(it.source)}`), h("span", { class: `kind ${it.kind.replace(" ", "-")}` }, _(it.kind)), h("div", {}, ...what));
    }));
    if (!items.length) list.replaceChildren(h("li", { class: "dim" }, _("nothing yet")));
  }).catch((e) => toast(e.message, true));
  return list;
}

function renderDecisions() {
  const title = h("input", { placeholder: _("decision in one line"), "aria-label": _("Decision") });
  const body = h("textarea", { rows: "3", placeholder: _("why, what was rejected"), "aria-label": _("Why") });
  const add = async () => {
    if (!title.value.trim()) return;
    try {
      await api("/decisions", { method: "POST", body: { project: state.slug, title: title.value.trim(), body: body.value } });
      toast(_("decision recorded"));
      await load();
    } catch (e) { toast(e.message, true); }
  };
  return h("div", { class: "decisions" },
    h("div", { class: "add-decision" }, title, body, h("div", { class: "dlg-actions" }, h("button", { class: "primary", onclick: add }, _("Record decision")))),
    ...state.ctx.decisions.map((d) => h("div", { class: "decision" }, h("div", { class: "t" }, d.title), d.body ? h("div", { class: "b" }, d.body) : null, h("div", { class: "m" }, `${srcName(d.source)} · ${ago(d.created_at)}`))),
    state.ctx.decisions.length ? null : h("p", { class: "dim" }, _("No decisions yet.")));
}

// ---------- task dialog ----------
const dlg = $("#task-dlg");
let editingId = null;
async function openTask(id) {
  editingId = id;
  $("#task-err").textContent = "";
  const f = $("#task-form");
  f.reset(); f.status.querySelector('[value="todo"]').textContent = "to do";
  $("#task-notes").replaceChildren();
  $("#f-due-info").hidden = true; $("#f-due-info").replaceChildren();
  if (id) {
    try {
      const t = await api(`/tasks/${id}`);
      $("#task-head").textContent = _`#${t.id} · ${t.project} · created ${ago(t.created_at)} by ${srcName(t.source)}`;
      f.title.value = t.title; f.status.value = t.status; f.status.querySelector('[value="todo"]').textContent = t.depends_on.some((d) => (state.ctx?.tasks?.waiting ?? []).some((w) => w.id === t.id)) ? "waiting" : "to do"; f.priority.value = String(t.priority);
      f.deps.value = t.depends_on.join(", "); f.tags.value = t.tags.join(", "); f.body.value = t.body;
      f.due.value = t.due_date ?? ""; f.est.value = t.estimate_days ?? "";
      const info = [];
      if (t.due && t.days_left < 0) info.push(_n(-t.days_left, "{0} day late ({1})", "{0} days late ({1})", dayLabel(t.due)));
      if (t.plan) { const sl = t.plan.slack_days; info.push(`${_`plan: start by ${dayLabel(t.plan.start_by)}, finish by ${dayLabel(t.plan.finish_by)}`} · ${sl < 0 ? _n(-sl, "{0} work day behind", "{0} work days behind") : _n(sl, "{0} work day to spare", "{0} work days to spare")}${t.plan.critical ? " · critical path" : ""}${t.plan.estimated ? "" : _(" · no estimate yet (counts as 1 day)")}`); }
      else if (inherited(t)) info.push(_`needed by #${t.needed_by.id} ${t.needed_by.title}, so by ${dayLabel(t.due)}`);
      for (const w of t.warnings ?? []) info.push(_msg(w));
      $("#f-due-info").replaceChildren(...info.map((x) => h("span", {}, x)));
      $("#f-due-info").hidden = !info.length;
      $("#task-notes").replaceChildren(...t.notes.slice().reverse().map((n) => h("p", {}, h("span", { class: "who" }, `${srcName(n.source)} · ${ago(n.created_at)}  `), n.body)));
    } catch (e) { toast(e.message, true); return; }
  } else {
    $("#task-head").textContent = _`new task · ${state.slug}`;
    f.priority.value = "2";
  }
  dlg.showModal();
  f.title.focus();
}
const list = (s) => s.split(",").map((x) => x.trim()).filter(Boolean);
$("#task-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const deps = list(f.deps.value).map((x) => Number(x.replace(/^#/, "")));
  if (deps.some((n) => !Number.isInteger(n))) { $("#task-err").textContent = _("depends on: task numbers, comma separated"); return; }
  const payload = { title: f.title.value.trim(), body: f.body.value, status: f.status.value, priority: Number(f.priority.value), tags: list(f.tags.value), depends_on: deps };
  if (editingId || f.due.value) payload.due_date = f.due.value; // "" clears it
  if (editingId || f.est.value) payload.estimate_days = f.est.value === "" ? 0 : Number(f.est.value); // 0 clears it
  try {
    if (editingId) {
      if (f.note.value.trim()) payload.note = f.note.value.trim();
      const r = await api(`/tasks/${editingId}`, { method: "PATCH", body: payload });
      r?.warnings?.length ? toast(_msg(r.warnings[0]), true) : toast(_`#${editingId} saved`);
    } else {
      const t = await api("/tasks", { method: "POST", body: { ...payload, project: state.slug } });
      t?.warnings?.length ? toast(_msg(t.warnings[0]), true) : toast(_`#${t.id} created`);
    }
    dlg.close();
    await refresh();
  } catch (err) { $("#task-err").textContent = err.message; }
});
for (const b of document.querySelectorAll("[data-close]")) b.addEventListener("click", () => b.closest("dialog").close());

async function setStatus(id, status) {
  try { await api(`/tasks/${id}`, { method: "PATCH", body: { status } }); toast(`#${id} → ${statusName(status)}`); await refresh(); }
  catch (e) { toast(e.message, true); }
}

// Cards dragged on the board. "to do" and "waiting" are one stored status (todo): which of the two a task shows in
// comes from its dependencies, so a card can only be dropped on the one it would really land in.
const COL_STATUS = { ready: "todo", waiting: "todo", doing: "doing", blocked: "blocked", done: "done" };
const boardTask = (id) => boardColumns().flatMap((c) => c.items).find((t) => t.id === id);
const drag = cardDrag({
  canDrop(id, key) {
    const t = boardTask(id); if (!t) return false;
    if (key !== "ready" && key !== "waiting") return true;
    if (t.closed) return key === "ready"; // its dependencies are not in this list; the message says where it landed
    return (t.waiting_on?.length ? "waiting" : "ready") === key && t.status !== "todo";
  },
  async onDrop(id, key) {
    const was = boardTask(id)?.status, status = COL_STATUS[key];
    if (!was || was === status) return;
    try { await api(`/tasks/${id}`, { method: "PATCH", body: { status } }); await refresh(); }
    catch (e) { toast(e.message, true); return; }
    const now = boardColumns().find((c) => c.items.some((t) => t.id === id));
    toast(`#${id} → ${now?.name ?? statusName(status)}`, false, () => setStatus(id, was));
  },
});

// ---------- project dialog ----------
let editingProject = null;
function openProject(slug) {
  editingProject = slug;
  const f = $("#project-form"); f.reset(); $("#project-err").textContent = "";
  $("#p-groups").replaceChildren(...[...new Set(state.projects.map((p) => p.group).filter(Boolean))].map((g) => h("option", { value: g })));
  const p = slug ? state.projects.find((x) => x.slug === slug) : null;
  $("#project-dlg-title").textContent = p ? _`Edit project · ${p.slug}` : _("New project");
  $("#project-save").textContent = p ? _("Save") : _("Create");
  $("#p-slug").readOnly = !!p;
  $("#p-delete").hidden = !p;
  if (p) { $("#p-slug").value = p.slug; $("#p-name").value = p.name; $("#p-desc").value = p.description ?? ""; $("#p-group").value = p.group ?? ""; $("#p-due").value = p.due_date ?? ""; $("#p-hol").value = p.holidays ?? ""; $("#p-off").value = (p.days_off ?? []).join("\n"); }
  else $("#p-group").value = state.projects.find((x) => x.slug === state.slug)?.group ?? "";
  $("#project-dlg").showModal();
  const has = state.panel?.[slug];
  logoEdit = { was: has?.logo ? has : null, now: undefined, bg: has?.bg ?? "auto" };
  $("#p-logo-bg").value = logoEdit.bg; $("#p-logo-open").checked = store.get("densho:logos-open", "0") === "1";
  paintLogoEdit();
  (p ? $("#p-name") : $("#p-slug")).focus();
}
// the logo is sent only when the project is saved; now: undefined = untouched, null = removed, {png, tone} = new
let logoEdit = null;
function paintLogoEdit() {
  const { was, now, bg } = logoEdit, on = now === undefined ? was : now;
  const p = { slug: editingProject ?? ($("#p-slug").value || "new"), name: $("#p-name").value || $("#p-slug").value || "?" };
  $("#p-logo-tile").replaceChildren(tile(h, p, on ? { ...on, bg, src: on.png ? `data:image/png;base64,${on.png}` : undefined } : null, panelColor()));
  $("#p-logo-del").hidden = !on; $(".p-logo-bg").hidden = !on;
}
$("#p-logo-file").addEventListener("change", async (e) => {
  const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
  $("#project-err").textContent = "";
  try { logoEdit.now = await logoFromFile(f); } catch (err) { $("#project-err").textContent = err.message; }
  paintLogoEdit();
});
$("#p-logo-del").addEventListener("click", () => { logoEdit.now = null; paintLogoEdit(); });
$("#p-logo-bg").addEventListener("change", (e) => { logoEdit.bg = e.target.value; paintLogoEdit(); });
for (const id of ["#p-name", "#p-slug"]) $(id).addEventListener("input", paintLogoEdit);
$("#p-logo-open").addEventListener("change", (e) => { store.set("densho:logos-open", e.target.checked ? "1" : "0"); $("#app").classList.toggle("logos-open", e.target.checked); });
async function saveLogo(slug) {
  const { now, bg, was } = logoEdit, body = {};
  if (now !== undefined) { body.png = now?.png ?? ""; body.tone = now?.tone ?? null; }
  if (bg !== (was?.bg ?? "auto")) body.bg = bg;
  if (Object.keys(body).length) await api(`/logo/${encodeURIComponent(slug)}`, { method: "PUT", body });
}
$("#new-project").addEventListener("click", () => openProject(null));
$("#edit-project").addEventListener("click", () => state.slug && openProject(state.slug));
$("#p-delete").addEventListener("click", () => editingProject && openDelete(editingProject));

// ---------- groups dialog: move projects between groups, make and rename groups ----------
const groupNames = () => [...new Set(state.projects.map((p) => p.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
async function setGroup(slugs, group) {
  for (const s of slugs) await api(`/projects/${encodeURIComponent(s)}`, { method: "PATCH", body: { group } });
  await loadProjects(); renderChrome(); paintGroups();
  if (state.view === "graph") load();
}
function paintGroups() {
  $("#g-names").replaceChildren(...groupNames().map((g) => h("option", { value: g })));
  const sections = [...groupNames(), ""];
  $("#groups-body").replaceChildren(...sections.map((g) => {
    const members = state.projects.filter((p) => (p.group ?? "") === g);
    if (!members.length && g) return null;
    const head = g
      ? h("div", { class: "g-head" },
          h("input", { class: "g-rename", value: g, "aria-label": _`Rename group ${g}`, maxlength: "80",
            onchange: async (e) => { const v = e.target.value.trim(); if (v === g) return; try { await setGroup(members.map((p) => p.slug), v); toast(v ? _`group renamed to ${v}` : _("group removed")); } catch (err) { toast(err.message, true); } } }),
          h("span", { class: "g-n" }, _n(members.length, "{0} project", "{0} projects")))
      : h("div", { class: "g-head" }, h("span", { class: "g-none" }, _("no group")), h("span", { class: "g-n" }, `${members.length}`));
    return h("section", { class: "g-sec" }, head,
      members.length ? h("ul", { class: "g-list" }, members.map((p) => h("li", {},
        h("span", { class: "g-p" }, p.name),
        h("input", { class: "g-pick", list: "g-names", value: p.group ?? "", placeholder: _("no group"), "aria-label": _`Group of ${p.name}`, maxlength: "80",
          onchange: async (e) => { const v = e.target.value.trim(); if (v === (p.group ?? "")) return; try { await setGroup([p.slug], v); toast(`${p.name} → ${v || _("no group")}`); } catch (err) { toast(err.message, true); } } }))))
      : h("p", { class: "g-empty" }, "—"));
  }));
}
function openGroups() { paintGroups(); $("#groups-dlg").showModal(); }
$("#groups-btn").addEventListener("click", openGroups);
$("#project-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fields = { name: $("#p-name").value.trim(), description: $("#p-desc").value.trim(), group: $("#p-group").value.trim() };
  if (editingProject || $("#p-due").value) fields.due_date = $("#p-due").value; // "" clears it
  fields.holidays = $("#p-hol").value;
  fields.days_off = $("#p-off").value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
  try {
    if (editingProject) {
      await api(`/projects/${encodeURIComponent(editingProject)}`, { method: "PATCH", body: fields });
      await saveLogo(editingProject);
      $("#project-dlg").close();
      await loadProjects(); renderChrome(); await load();
      toast(_("project saved"));
    } else {
      const { holidays, days_off, ...create } = fields;
      const p = await api("/projects", { method: "POST", body: { slug: $("#p-slug").value.trim(), ...create } });
      if (holidays || days_off.length) await api(`/projects/${encodeURIComponent(p.slug)}`, { method: "PATCH", body: { holidays, days_off } });
      await saveLogo(p.slug);
      $("#project-dlg").close();
      await loadProjects();
      go(p.slug, "handoff");
    }
  } catch (err) { $("#project-err").textContent = err.message; }
});

// ---------- focus (keyboard navigation) ----------
function focusables() {
  if (state.view === "board") return [...document.querySelectorAll(".col")].map((c) => [...c.querySelectorAll(".card-t")]);
  if (state.view === "list") return [[...document.querySelectorAll("table.tasks tbody tr")]];
  return [];
}
let kbd = false; // show the focus ring only after the keyboard is used
function paintFocus(scroll = false) {
  document.querySelectorAll(".focused").forEach((el) => el.classList.remove("focused"));
  if (!kbd) return;
  const cols = focusables();
  if (!cols.length) return;
  state.focus.col = Math.max(0, Math.min(state.focus.col, cols.length - 1));
  const col = cols[state.focus.col];
  if (!col.length) return;
  state.focus.row = Math.max(0, Math.min(state.focus.row, col.length - 1));
  const el = col[state.focus.row];
  el.classList.add("focused");
  if (scroll) el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function focusedId() { return Number($(".focused")?.dataset.id) || null; }
function moveFocus(dc, dr) {
  if (!kbd) { kbd = true; paintFocus(true); return; }
  const cols = focusables();
  if (!cols.length) return;
  if (dc) {
    let c = state.focus.col;
    do { c += dc; } while (c >= 0 && c < cols.length && !cols[c].length);
    if (c < 0 || c >= cols.length) return;
    state.focus.col = c;
  }
  state.focus.row += dr;
  paintFocus(true);
}

// ---------- palette ----------
const pal = $("#palette"), palInput = $("#pal-input"), palList = $("#pal-list");
let palItems = [], palSel = 0, palTimer;
function baseCommands() {
  return [
    { label: _("new task"), k: "n", run: () => openTask(null) },
    { label: _("projects panel: open, minimized, closed"), k: "p", run: toggleSide },
    { label: _("new project"), k: "", run: () => openProject(null) },
    { label: _("edit project (name, group)"), k: "", run: () => openProject(state.slug) },
    { label: _("groups: move projects, rename"), k: "", run: openGroups },
    ...(state.local ? [{ label: _("setup: connect Claude, backups, starter data"), k: "", run: openSetup }] : []),
    { label: _("help: how densho works (guide)"), k: "", run: () => openHelp("guide") },
    { label: _("about densho: credits, licence"), k: "", run: () => openHelp("about") },
    ...[...new Set(state.projects.map((p) => p.group).filter(Boolean))].map((g) => ({ label: _`graph: group ${g}`, k: "", run: () => { state.graphScope = "group"; store.set("densho:graph-scope", "group"); const p = state.projects.find((x) => x.group === g); if (p) go(p.slug, "graph"); } })),
    ...VIEWS.map((v) => ({ label: _`view: ${v}`, k: "v", run: () => go(state.slug, v) })),
    ...state.projects.map((p) => ({ label: _`go: ${p.name}`, k: _`${p.open_tasks} open`, run: () => go(p.slug) })),
    ...Object.keys(THEMES).map((t) => ({ theme: t, label: _`theme: ${THEMES[t].custom ? _`${THEMES[t].name} (yours)` : THEMES[t].name}`, k: t === state.theme ? _("current") : "t", run: () => applyTheme(t) })),
    { theme: "", label: _("theme editor: make your own theme"), k: "", run: openThemer },
    { label: _("edit handoff"), k: "e", run: editHandoff },
    { label: _("rules: read, edit, answer changes"), k: "", run: () => go(state.slug, "rules") },
    { label: _("refresh"), k: "r", run: refresh },
    { label: OTHER === "el" ? "γλώσσα: Ελληνικά" : "language: English", k: "", run: switchLang },
    { label: _("logout"), k: "", run: () => $("#logout").click() },
  ];
}
function paintPalette() {
  palList.replaceChildren(...palItems.map((it, i) => {
    const li = h("li", { role: "option", "aria-selected": i === palSel ? "true" : "false", onclick: () => runPal(i) }, h("span", {}, it.label), h("span", { class: "k" }, it.k ?? ""));
    return li;
  }));
  palList.children[palSel]?.scrollIntoView({ block: "nearest" });
}
function filterPalette() {
  const q = palInput.value.trim().toLowerCase();
  const base = baseCommands().filter((c) => (!palOnly || palOnly(c)) && (!q || c.label.toLowerCase().includes(q)));
  palItems = base.slice(0, 30);
  palSel = 0;
  if (palOnly && !q) { const cur = palItems.findIndex((c) => c.theme === state.theme); if (cur >= 0) palSel = cur; }
  paintPalette();
  clearTimeout(palTimer);
  if (q.length >= 2 && !palOnly) palTimer = setTimeout(async () => {
    try {
      const r = await api(`/search?q=${encodeURIComponent(q)}`);
      const hits = r.tasks.map((t) => ({ label: `#${t.id} ${t.title}`, k: `${t.project} · ${statusName(shown(t))}`, run: async () => { if (t.project !== state.slug) go(t.project); openTask(t.id); } }));
      if (palInput.value.trim().toLowerCase() === q) { palItems = [...base.slice(0, 30), ...hits]; paintPalette(); }
    } catch { /* ignore */ }
  }, 180);
}
// only: show just the commands it accepts and search no tasks (the theme button lists themes only)
let palOnly = null;
function openPalette(only = null, placeholder = _("go to, new task, theme, search…")) {
  palOnly = only; palInput.placeholder = placeholder; palInput.value = ""; filterPalette(); pal.showModal(); palInput.focus();
  palList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
}
function runPal(i) { const it = palItems[i]; pal.close(); it?.run(); }
palInput.addEventListener("input", filterPalette);
palInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); palSel = Math.min(palSel + 1, palItems.length - 1); paintPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); palSel = Math.max(palSel - 1, 0); paintPalette(); }
  else if (e.key === "Enter") { e.preventDefault(); runPal(palSel); }
});
pal.addEventListener("click", (e) => { if (e.target === pal) pal.close(); });

// ---------- search (task numbers or words, all projects) ----------
const sDlg = $("#search"), sInput = $("#search-input"), sList = $("#search-list"), sHint = $("#search-hint");
const HINT = sHint.textContent;
let sItems = [], sSel = 0, sTimer, sSeq = 0;
function paintSearch() {
  sList.replaceChildren(...sItems.map((t, i) => {
    const st = shown(t);
    const proj = state.projects.find((p) => p.slug === t.project)?.name ?? t.project;
    return h("li", { role: "option", class: st, "aria-selected": i === sSel ? "true" : "false", onclick: () => pickSearch(i) },
      h("div", { class: "r-t" }, h("span", { class: "id" }, `#${t.id}`), t.title,
        h("button", { type: "button", class: "ghost small r-g", title: _("Show in the graph"), onclick: (e) => { e.stopPropagation(); sDlg.close(); state.graphFocus = t.id; const gOf = (s) => state.projects.find((p) => p.slug === s)?.group ?? ""; if (state.graphScope === "group" && gOf(t.project) !== gOf(state.slug)) state.graphScope = "project"; go(t.project, "graph"); if (t.project === state.slug && state.view === "graph") load(); } }, _("graph"))),
      h("div", { class: "r-m" }, h("span", { class: `st ${st}` }, statusName(st)), h("span", { class: "r-proj" }, proj),
        ...(t.waiting_on ?? []).map((d) => h("span", {}, _`waits on #${d}`)), h("span", { title: t.updated_at }, ago(t.updated_at))));
  }));
  sList.children[sSel]?.scrollIntoView({ block: "nearest" });
}
function runSearch() {
  const q = sInput.value.trim();
  clearTimeout(sTimer);
  if (!q) { sItems = []; sHint.textContent = HINT; paintSearch(); return; }
  const numeric = /^[\s,#\d]+$/.test(q);
  if (!numeric && q.length < 2) return;
  const seq = ++sSeq;
  sTimer = setTimeout(async () => {
    try {
      const r = await api(`/search?q=${encodeURIComponent(q)}`);
      if (seq !== sSeq) return;
      sItems = r.tasks; sSel = 0;
      sHint.textContent = sItems.length ? "" : numeric ? _("No task with that number.") : _("Nothing found.");
      paintSearch();
    } catch (e) { sHint.textContent = e.message; }
  }, numeric ? 60 : 180);
}
function openSearch() { sInput.value = ""; runSearch(); sDlg.showModal(); sInput.focus(); }
async function pickSearch(i) {
  const t = sItems[i]; if (!t) return;
  sDlg.close();
  if (t.project !== state.slug) await go(t.project);
  openTask(t.id);
}
sInput.addEventListener("input", runSearch);
sInput.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); sSel = Math.min(sSel + 1, sItems.length - 1); paintSearch(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); sSel = Math.max(sSel - 1, 0); paintSearch(); }
  else if (e.key === "Enter") { e.preventDefault(); pickSearch(sSel); }
});
sDlg.addEventListener("click", (e) => { if (e.target === sDlg) sDlg.close(); });
$("#search-btn").addEventListener("click", openSearch);

// ---------- keys ----------
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) return;
  if ($("#app").hidden) return;
  const k = e.key;
  const idx = state.projects.findIndex((p) => p.slug === state.slug);
  const actions = {
    "/": openPalette, s: openSearch, "?": () => openHelp("keys"), p: toggleSide, n: () => openTask(null), t: nextTheme, r: () => refresh().then(() => toast(_("refreshed"))),
    v: () => go(state.slug, VIEWS[(VIEWS.indexOf(state.view) + 1) % VIEWS.length]),
    "[": () => idx > 0 && go(state.projects[idx - 1].slug), "]": () => idx < state.projects.length - 1 && go(state.projects[idx + 1].slug),
    h: () => moveFocus(-1, 0), l: () => moveFocus(1, 0), j: () => moveFocus(0, 1), k: () => moveFocus(0, -1),
    ArrowLeft: () => moveFocus(-1, 0), ArrowRight: () => moveFocus(1, 0), ArrowDown: () => moveFocus(0, 1), ArrowUp: () => moveFocus(0, -1),
    Enter: () => focusedId() && openTask(focusedId()),
    e: () => { if (state.view === "handoff") editHandoff(); else if (state.view === "rules") { state.rulesEdit = true; state.rulesVersion = null; render(); } },
  };
  if (/^[1-5]$/.test(k) && focusedId() && (state.view === "board" || state.view === "list")) { e.preventDefault(); setStatus(focusedId(), STATUSES[+k - 1]); return; }
  if (state.view !== "board" && state.view !== "list" && /^(h|j|k|l|Arrow\w+|Enter)$/.test(k)) return;
  const fn = actions[k];
  if (fn) { e.preventDefault(); fn(); }
});

// ---------- misc chrome ----------
$("#theme-btn").addEventListener("click", () => openPalette((c) => c.theme !== undefined, _("pick a theme…")));
$("#help-btn").addEventListener("click", () => openHelp("guide"));
$("#setup-btn").addEventListener("click", () => openSetup());

// ---------- a new version is out ----------
// the server asks GitHub once a day (src/update.ts); here only the notice, and the switch in Help → About
async function loadUpdate() {
  state.update = await api("/update").catch(() => null);
  paintUpdateBar();
}
function paintUpdateBar() {
  const bar = $("#update-bar"), u = state.update;
  bar.hidden = !u?.newer || store.get("densho:update-later", "") === u.latest;
  bar.replaceChildren(...(bar.hidden ? [] : [
    h("span", { class: "del-msg" }, _`densho ${u.latest} is out · you have ${u.version}`),
    h("a", { class: "btn-link", href: u.url, target: "_blank", rel: "noopener" }, state.local ? _("What's new, download") : _("What's new")),
    h("button", { type: "button", class: "ghost", onclick: () => openHelp("guide", _("New version")) }, _("How to update")),
    h("button", { type: "button", class: "ghost", title: _("Hide this until the next version"), onclick: () => { store.set("densho:update-later", u.latest); paintUpdateBar(); } }, _("Later"))]));
}
const UPDATE_TEXT = {
  en: { label: "Tell me when a new version is out", why: "Once a day densho asks GitHub for the number of the latest release. It sends nothing about you or your projects, and it never installs anything by itself.", ask: "Check now", locked: "Switched off where densho runs (DENSHO_UPDATE_CHECK=off).", latest: "You have the latest version.", none: "Not checked yet.", failed: "GitHub did not answer. densho tries again tomorrow.", out: (v) => `Version ${v} is out:`, link: "what's new" },
  el: { label: "Πες μου όταν βγει νέα έκδοση", why: "Μία φορά τη μέρα το densho ρωτάει το GitHub ποιος είναι ο αριθμός της τελευταίας έκδοσης. Δεν στέλνει τίποτα για εσένα ή τα projects σου, και δεν εγκαθιστά ποτέ κάτι μόνο του.", ask: "Έλεγχος τώρα", locked: "Κλειστό εκεί που τρέχει το densho (DENSHO_UPDATE_CHECK=off).", latest: "Έχεις την τελευταία έκδοση.", none: "Δεν έχει γίνει έλεγχος ακόμα.", failed: "Το GitHub δεν απάντησε. Το densho ξαναδοκιμάζει αύριο.", out: (v) => `Βγήκε η έκδοση ${v}:`, link: "τι αλλάζει" },
};
function updateBox() {
  const u = state.update, t = UPDATE_TEXT[LANG];
  if (!u) return "";
  const change = async (path, method, body) => { try { state.update = await api(path, { method, body }); } catch (e) { toast(e.message, true); } paintUpdateBar(); paintHelp(); $("#update-on")?.focus(); };
  const says = u.locked ? t.locked : !u.on ? "" : u.newer ? t.out(u.latest) : u.failed ? t.failed : u.checked_at ? t.latest : t.none;
  return h("div", { class: "update-box" },
    h("label", {}, h("input", { type: "checkbox", role: "switch", class: "br-sw", id: "update-on", checked: u.on, disabled: u.locked || null, onchange: (e) => change("/update", "PUT", { on: e.target.checked }) }), t.label),
    h("p", {}, t.why),
    h("p", { class: "update-says", role: "status" }, says, u.newer ? h("a", { href: u.url, target: "_blank", rel: "noopener" }, ` ${t.link}`) : null, u.on ? h("button", { type: "button", onclick: () => change("/update/check", "POST") }, t.ask) : null));
}

// ---------- language: the buttons show the one you would go to, in that language ----------
async function switchLang() {
  if (!$("#app").hidden) {
    if (state.editing || state.rulesEdit || document.querySelector(".rc-reply, .br-edit, .ins-edit")) { toast(_("Save or cancel what you are writing first"), true); return; }
    try { await api("/lang", { method: "PUT", body: { lang: OTHER } }); } catch (e) { toast(e.message, true); return; }
  }
  chooseLang(OTHER); location.reload();
}
for (const b of $$(".lang-btn")) {
  b.textContent = OTHER === "el" ? "ΕΛ" : "EN"; b.lang = OTHER; b.title = OTHER === "el" ? "Αλλαγή σε ελληνικά" : "Change to English"; b.setAttribute("aria-label", b.title);
  b.addEventListener("click", switchLang);
}

// ---------- help: guide, keys, about ----------
let helpTab = "guide";
function paintHelp() {
  $("#help-guide").innerHTML = md(GUIDE[LANG]);
  $("#help-about").innerHTML = md(ABOUT[LANG]) + `<p class="help-ver">${_`version ${state.version ?? ""}`}</p>`;
  $("#help-about").append(updateBox());
  for (const b of $$("#help [data-tab]")) { b.setAttribute("aria-selected", String(b.dataset.tab === helpTab)); $(`#help-${b.dataset.tab}`).hidden = b.dataset.tab !== helpTab; }
}
function openHelp(tab = "guide", heading = "") {
  helpTab = tab; paintHelp(); if (!$("#help").open) $("#help").showModal();
  const box = $(`#help-${helpTab}`); box.scrollTop = 0;
  if (heading) [...box.querySelectorAll("h2, h3, h4")].find((x) => x.textContent.trim() === heading)?.scrollIntoView();
}
for (const b of $$("#help [data-tab]")) b.addEventListener("click", () => { helpTab = b.dataset.tab; paintHelp(); });
$("#new-task").addEventListener("click", () => openTask(null));
// Projects panel. Phones and tablets: an overlay. Wider: open, minimized (logos) or closed, in turn; remembered here.
const mobile = () => matchMedia("(max-width: 900px)").matches;
const side = $("#side"), hideTip = railTip(side);
let sideState = ["open", "mini", "closed"].includes(store.get("densho:side")) ? store.get("densho:side") : "closed";
function syncMenu() {
  const b = $("#menu-btn"), next = mobile() ? (side.classList.contains("open") ? "closed" : "open") : nextState(sideState);
  b.dataset.next = next; b.title = stateTitle(next); b.setAttribute("aria-label", b.title); // the icon shows where the next press goes
  b.setAttribute("aria-expanded", String(mobile() ? side.classList.contains("open") : sideState !== "closed"));
}
function paintSide() {
  $("#app").classList.toggle("side-mini", sideState === "mini"); $("#app").classList.toggle("side-closed", sideState === "closed");
  syncMenu(); hideTip(); closeRailMenu();
}
function toggleSide() {
  if (mobile()) { side.classList.toggle("open"); syncMenu(); return; }
  $("#app").classList.add("side-moves"); // only a press moves smoothly, not the first paint or a resize
  sideState = nextState(sideState); store.set("densho:side", sideState); paintSide();
}
// minimized: the buttons of the open panel, in a small menu
const railMenu = $("#rail-menu");
function closeRailMenu() { railMenu.hidden = true; $("#rail-more").setAttribute("aria-expanded", "false"); }
$("#rail-more").addEventListener("click", (e) => {
  e.stopPropagation(); hideTip();
  if (!railMenu.hidden) { closeRailMenu(); return; }
  const real = ["#edit-project", "#groups-btn", "#theme-btn", "#themer-btn", ".side .lang-btn", "#setup-btn", "#help-btn", "#logout"].map((q) => $(q)).filter((b) => !b.hidden);
  railMenu.replaceChildren(...real.map((b) => h("button", { type: "button", class: "ghost", role: "menuitem", title: b.title || null, onclick: () => { closeRailMenu(); b.click(); } }, b.classList.contains("lang-btn") ? b.title : b.textContent)));
  const r = $("#rail-more").getBoundingClientRect();
  railMenu.hidden = false; railMenu.style.left = `${side.getBoundingClientRect().right + 8}px`; railMenu.style.bottom = `${Math.max(8, innerHeight - r.bottom)}px`;
  $("#rail-more").setAttribute("aria-expanded", "true"); railMenu.firstChild.focus();
});
railMenu.addEventListener("keydown", (e) => {
  const all = [...railMenu.children], i = all.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); closeRailMenu(); $("#rail-more").focus(); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[(i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length].focus(); }
  e.stopPropagation();
});
document.addEventListener("click", (e) => { if (!railMenu.hidden && !railMenu.contains(e.target)) closeRailMenu(); });
$("#rail-new").addEventListener("click", () => openProject(null));
$("#app").classList.toggle("logos-open", store.get("densho:logos-open", "0") === "1");
paintSide();
$("#menu-btn").addEventListener("click", toggleSide);
matchMedia("(max-width: 900px)").addEventListener("change", () => { $("#app").classList.remove("side-moves"); syncMenu(); });
document.addEventListener("click", (e) => { if (side.classList.contains("open") && !side.contains(e.target) && !e.target.closest("#menu-btn")) { side.classList.remove("open"); syncMenu(); } });

// live-ish: refresh when the tab comes back and every 45 s while visible (chat and Code write here too)
// never while something is being written
const idle = () => !document.hidden && !drag.active() && !$("#app").hidden && !document.querySelector("dialog[open], .rc-reply, .br-edit, .ins-edit") && !state.editing && !state.rulesEdit;
document.addEventListener("visibilitychange", () => { if (idle()) refresh(); });
setInterval(() => { if (idle()) refresh(); }, 45000);

// ---------- boot ----------
async function boot() {
  await linkLogin();
  let me;
  try { me = await api("/me"); } catch { return; }
  state.local = !!me.local;
  $("#setup-btn").hidden = !state.local; // the setup page exists only in the desktop app / program
  state.version = me.version;
  const tell = settleLang(me.lang);
  if (tell) api("/lang", { method: "PUT", body: { lang: tell } }).catch(() => {});
  loadUpdate(); setTimeout(loadUpdate, 20e3); setInterval(loadUpdate, 60 * 60e3); // not awaited: the board never waits for it
  await loadCustomThemes();
  const wantSetup = location.hash === "#setup";
  if (wantSetup) history.replaceState(null, "", location.pathname);
  $("#app").hidden = false;
  await loadProjects();
  await route();
  // desktop program: the setup page opens by itself until it is marked done; #setup opens it any time
  if (state.local) {
    if (wantSetup) openSetup();
    else api("/local/setup").then((s) => { if (!s.setupDone) openSetup(s); }).catch(() => {});
  }
}

// ---------- setup page (desktop program only) ----------
const RELEASES = "https://github.com/kappa-yashi/densho/releases/latest";
async function openSetup(pre) {
  const dlg = $("#setup-dlg");
  let s = pre ?? await api("/local/setup").catch((e) => { toast(e.message, true); return null; });
  if (!s) return;
  let host = await api("/local/host").catch(() => null);
  let hostToken = null; // shown once, right after it is made
  const logBox = () => h("pre", { class: "setup-log", hidden: true });
  const run = async (btn, box, fn) => {
    btn.disabled = true;
    try { const r = await fn(); box.textContent = r; box.hidden = !r; } catch (e) { box.textContent = e.message; box.hidden = false; }
    btn.disabled = false;
    s = await api("/local/setup").catch(() => s); host = await api("/local/host").catch(() => host); paint(false);
  };
  const st = (ok, text) => h("span", { class: `setup-st ${ok ? "ok" : ""}` }, ok ? `✓ ${text}` : text);
  const logs = { code: logBox(), desktop: logBox(), backup: logBox(), sample: logBox(), host: logBox(), others: logBox() };
  let openOthers = false;
  function paint(first = true) {
    const c = s.claude;
    const stale = st(false, _("points to another copy of the densho program: connect again"));
    const codeState = c.code.mcp === "this" && c.code.hooks ? st(true, _("connected")) : c.code.mcp === "other" ? st(false, _("uses another densho (your server?)")) : c.code.mcp === "stale" ? stale : c.code.mcp === "unknown" ? st(false, _("not checked yet: press Connect")) : st(false, _("not connected"));
    const deskState = !c.desktop.found ? st(false, _("Claude Desktop not found")) : c.desktop.mcp === "this" ? st(true, _("connected")) : c.desktop.mcp === "other" ? st(false, _("uses another densho (your server?)")) : c.desktop.mcp === "stale" ? stale : st(false, _("not connected"));
    const codeBtn = h("button", { type: "button", class: "primary", onclick: (e) => run(e.currentTarget, logs.code, async () => (await api("/local/connect", { method: "POST", body: { what: "code" } })).log) }, _("Connect Claude Code"));
    const codeRep = c.code.mcp === "other" ? h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.code, async () => (await api("/local/connect", { method: "POST", body: { what: "code", replace: true } })).log) }, _("use this computer's densho instead")) : null;
    const deskBtn = h("button", { type: "button", class: "primary", disabled: !c.desktop.found || null, onclick: (e) => run(e.currentTarget, logs.desktop, async () => (await api("/local/connect", { method: "POST", body: { what: "desktop" } })).log) }, _("Connect Claude Desktop"));
    const deskRep = c.desktop.mcp === "other" ? h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.desktop, async () => (await api("/local/connect", { method: "POST", body: { what: "desktop", replace: true } })).log) }, _("use this computer's densho instead")) : null;
    const dirIn = h("input", { id: "setup-dir", value: s.backup.dir || s.backup.suggested, "aria-label": _("Backup folder"), autocomplete: "off" });
    const backBtn = h("button", { type: "button", class: "primary", onclick: (e) => run(e.currentTarget, logs.backup, async () => { const r = await api("/local/backup", { method: "POST", body: { dir: dirIn.value } }); return _`backup written: ${r.file}`; }) }, s.backup.dir ? _("Save and back up now") : _("Back up here every day"));
    const backOff = s.backup.dir ? h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.backup, async () => { await api("/local/backup", { method: "POST", body: { dir: "" } }); return _("daily backups off"); }) }, _("turn off")) : null;
    const sampleBtn = h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.sample, async () => { const r = await api("/local/sample", { method: "POST" }); await loadProjects(); renderChrome(); await route(); return r.report.join("\n") || _("already there"); }) }, _("Add two example projects"));
    $("#setup-body").replaceChildren(...[
      h("p", { class: "setup-intro" }, _("densho runs on this computer. Connect Claude so chats and Claude Code can read and write it. You can come back here any time: the setup button in the side panel, the tray menu (Connect Claude, backups…) or / then setup.")),
      h("section", { class: "setup-sec" }, h("h3", {}, "Claude Code"), codeState,
        h("p", {}, _("Adds densho as an MCP server for all your projects, plus two hooks: the project's context at the start of each session, and its commits at the end. In each repo that belongs to a project, add a file "), h("code", {}, ".densho"), _(" with one line: "), h("code", {}, "project=<slug>"), "."),
        h("div", { class: "setup-acts" }, codeBtn, codeRep), logs.code),
      h("section", { class: "setup-sec" }, h("h3", {}, "Claude Desktop"), deskState,
        h("p", {}, _("The easiest way is the extension: download "), h("code", {}, "densho-…mcpb"), _(" from the "), h("a", { href: RELEASES, target: "_blank", rel: "noopener" }, _("download page")), _(" and double-click it (Claude Desktop → Install). Or let densho add itself to Claude Desktop's settings, then quit and reopen Claude Desktop.")),
        h("div", { class: "setup-acts" }, deskBtn, deskRep), logs.desktop),
      h("section", { class: "setup-sec" }, h("h3", {}, _("Backups")), s.backup.dir ? st(true, _`every day to ${s.backup.dir}` + (s.backup.last ? _`, last ${ago(s.backup.last)}` : "")) : st(false, _("off")),
        h("p", {}, _("Once a day densho copies its data into this folder and keeps the last 14 days. A folder that Dropbox, OneDrive or iCloud syncs is a good choice.")),
        h("div", { class: "setup-acts setup-dir" }, dirIn, backBtn, backOff), logs.backup),
      othersSection(),
      hostSection(),
      s.projects ? null : h("section", { class: "setup-sec" }, h("h3", {}, _("Starter data")),
        h("p", {}, _("No projects yet. Add two small example projects to try the board, dependencies and the graph, or create your own with + project.")),
        h("div", { class: "setup-acts" }, sampleBtn), logs.sample),
      h("footer", { class: "setup-foot" }, h("span", { class: "dim" }, _`Data: ${s.dataDir}`),
        h("button", { type: "button", class: "primary", onclick: async () => { await api("/local/setup-done", { method: "POST" }).catch(() => {}); dlg.close(); } }, _("Done"))),
    ].filter(Boolean));
    if (first) { for (const l of Object.values(logs)) { l.textContent = ""; l.hidden = true; } }
  }
  // other AI tools: extra, after Claude; folded away until opened
  function othersSection() {
    const list = s.claude.others ?? [];
    const state = (o) => !o.found ? st(false, _("not installed")) : o.mcp === "this" ? st(true, _("connected")) : o.mcp === "other" ? st(false, _("uses another densho")) : o.mcp === "stale" ? st(false, _("older copy: connect again")) : st(false, _("not connected"));
    const copy = h("button", { type: "button", class: "ghost", onclick: async (e) => { try { await navigator.clipboard.writeText(s.agentsMd); e.currentTarget.textContent = _("copied"); } catch { toast(_("copy did not work: select the text"), true); } } }, _("copy"));
    const det = h("details", { class: "setup-others" },
      h("summary", {}, h("h3", {}, _("Other AI tools")), h("span", { class: "setup-st" }, _`extra · ${list.filter((o) => o.mcp === "this").length} connected`)),
      h("p", {}, _("densho is made for Claude, and works best there. Other tools that speak MCP can read and write it too; they show up under their own name. Their sessions don't get the project context by themselves the way Claude Code does, so add the note below to the repo's AGENTS.md (GEMINI.md for Gemini CLI).")),
      h("ul", { class: "setup-tools" }, list.map((o) => h("li", {}, h("span", { class: "setup-tool" }, o.label), state(o),
        o.found ? h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.others, async () => (await api("/local/connect", { method: "POST", body: { what: o.id, replace: o.mcp === "other" ? confirm(_`${o.label} has a "densho" that points somewhere else. Replace it with this computer's densho?`) : false } })).log) }, o.mcp === "this" ? _("connect again") : _("connect")) : null))),
      logs.others,
      h("div", { class: "setup-acts" }, h("strong", {}, _("AGENTS.md note")), copy),
      h("pre", { class: "setup-log" }, s.agentsMd));
    if (openOthers) det.open = true;
    det.addEventListener("toggle", () => { openOthers = det.open; });
    return h("section", { class: "setup-sec" }, det);
  }
  function hostSection() {
    if (!host) return null;
    const head = [h("h3", {}, _("Your other devices")), host.on ? st(true, _`shared at ${host.url}`) : st(false, _("only this computer"))];
    const why = h("p", {}, _("Optional. Shares this densho over your Tailscale network, so Claude on your other computers and the browser on your phone can use it. Nothing becomes public. (Chats on claude.ai in the browser or the Claude phone app can't reach a Tailscale network, so they don't see it.)"));
    if (!host.tailscale) return h("section", { class: "setup-sec" }, ...head, why, h("p", {}, _("Install Tailscale on this computer and your other devices first: "), h("a", { href: "https://tailscale.com/download", target: "_blank", rel: "noopener" }, "tailscale.com/download"), _(". Then open this page again.")));
    const urlIn = h("input", { value: host.url || host.suggested, placeholder: _("https://my-pc.my-tailnet.ts.net"), "aria-label": _("Address on your tailnet"), autocomplete: "off" });
    const pwIn = h("input", { type: "password", placeholder: host.password ? _("password (leave empty to keep it)") : _("password for other devices (12+ characters)"), "aria-label": _("Password"), autocomplete: "new-password" });
    const on = h("button", { type: "button", class: "primary", onclick: (e) => run(e.currentTarget, logs.host, async () => {
      const r = await api("/local/host", { method: "POST", body: { on: true, url: urlIn.value, password: pwIn.value } });
      hostToken = { url: r.url, token: r.token };
      return r.serve.ok ? `tailscale serve: ok\n${r.serve.out}` : _`tailscale serve did not work. Run this once yourself, then press the button again:\n  tailscale serve --bg --https=443 ${location.origin}\n\n${r.serve.out}`;
    }) }, host.on ? _("New token for other devices") : _("Share on my Tailscale network"));
    const off = host.on ? h("button", { type: "button", class: "ghost", onclick: (e) => run(e.currentTarget, logs.host, async () => { await api("/local/host", { method: "POST", body: { on: false } }); hostToken = null; return _("sharing stopped; only this computer now"); }) }, _("stop sharing")) : null;
    const tok = hostToken ? h("div", { class: "setup-token" },
      h("p", {}, h("strong", {}, _("Token for your other devices, shown only now.")), _(" Keep it in your password manager. On another computer:")),
      h("pre", { class: "setup-log" },
        `Claude Code:\n  claude mcp add --transport http --scope user densho ${hostToken.url}/mcp --header "Authorization: Bearer ${hostToken.token}"\n\n` +
        `Claude Desktop ${_('(claude_desktop_config.json, "mcpServers"; on Windows "command": "cmd" and the args start with "/c", "npx")')}:\n  "densho": { "command": "npx", "args": ["-y", "mcp-remote", "${hostToken.url}/mcp", "--header", "Authorization:\${DENSHO_AUTH}"],\n              "env": { "DENSHO_AUTH": "Bearer ${hostToken.token}" } }\n\n` +
        `${_("Hooks (file ~/.densho, with the densho program on that computer)")}:\n  DENSHO_URL=${hostToken.url}\n  DENSHO_TOKEN=${hostToken.token}\n\n` +
        _`Phone or other browser: ${hostToken.url} (sign in with the password)`)) : null;
    return h("section", { class: "setup-sec" }, ...head, why,
      h("div", { class: "setup-acts setup-dir" }, urlIn), h("div", { class: "setup-acts setup-dir" }, pwIn, on, off), logs.host, tok);
  }
  paint();
  if (!dlg.open) dlg.showModal();
}
applyTheme(state.theme);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
boot();
