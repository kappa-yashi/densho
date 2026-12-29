// densho graph view: tasks and decisions as nodes, dependencies as wires.
// Two layouts: "flow" (left → right by dependency depth) and "cloud" (force layout, projects as clusters).
// Focus a node to see what it waits on (upstream) and what it unlocks (downstream); every open task shows how many
// open tasks finishing it would unlock; the longest open chain (critical path) is marked.
// Pan / zoom / pinch / fit and node dragging follow the kappayashi.page link graph (src/scripts/graph.ts).
// No libraries; strict CSP: positions and sizes go through CSSOM only.

import { _, _n } from "/ui/i18n.js";

const NS = "http://www.w3.org/2000/svg";
const W = 250, H = 110;            // node box (CSS keeps the same size: .gn)
const COLW = 330, ROWH = 138;      // flow layout grid
const MIN = 0.2, MAX = 2.5;
const OPEN = new Set(["todo", "doing", "blocked"]);
const DAY = 86400000;

export function renderGraph(ctx) {
  const { data, state, h, store, openTask, go, statusName, ago, onScope } = ctx;
  const prefs = (() => { try { return JSON.parse(store.get("densho:graph", "{}")); } catch { return {}; } })();
  const opt = {
    layout: prefs.layout === "cloud" ? "cloud" : "flow",
    closed: !!prefs.closed, decisions: prefs.decisions !== false, unlinked: prefs.unlinked !== false, crit: prefs.crit !== false,
  };
  const all = state.graphScope !== "project"; // more than one project on screen
  const myGroup = state.projects.find((p) => p.slug === state.slug)?.group ?? "";
  const saveOpt = () => store.set("densho:graph", JSON.stringify(opt));
  const posKey = `densho:graph-pos:${state.graphScope === "all" ? "*" : state.graphScope === "group" ? `g:${myGroup}` : state.slug}:${opt.layout}`;
  let pos = (() => { try { return JSON.parse(store.get(posKey, "{}")); } catch { return {}; } })();
  const projName = (slug) => state.projects.find((p) => p.slug === slug)?.name ?? slug;

  // ---------- model ----------
  const T = new Map(data.tasks.map((t) => [t.id, t]));
  const kids = new Map(); // id -> tasks that depend on it
  for (const t of data.tasks) for (const d of t.depends_on) if (T.has(d)) { if (!kids.has(d)) kids.set(d, []); kids.get(d).push(t.id); }
  const isOpen = (t) => OPEN.has(t.status);
  const key = (t) => (t.status === "todo" ? (t.waiting_on?.length ? "waiting" : "ready") : t.status);

  // "unlocks N": open tasks downstream (transitively) of each task
  const unlocks = new Map();
  for (const t of data.tasks) {
    const seen = new Set(), st = [...(kids.get(t.id) ?? [])];
    while (st.length) { const x = st.pop(); if (seen.has(x)) continue; seen.add(x); st.push(...(kids.get(x) ?? [])); }
    unlocks.set(t.id, [...seen].filter((x) => isOpen(T.get(x))).length);
  }
  // critical path: the longest chain of open tasks along open dependencies
  const crit = new Set(), critEdges = new Set();
  {
    const memo = new Map(), from = new Map(), busy = new Set();
    const len = (id) => {
      if (memo.has(id)) return memo.get(id);
      if (busy.has(id)) return 0; // a cycle: stop here
      busy.add(id);
      let best = 0, via = null;
      for (const d of T.get(id).depends_on) { const p = T.get(d); if (p && isOpen(p)) { const l = len(d); if (l > best) { best = l; via = d; } } }
      busy.delete(id); memo.set(id, best + 1); from.set(id, via);
      return best + 1;
    };
    let end = null, top = 0;
    for (const t of data.tasks) if (isOpen(t)) { const l = len(t.id); if (l > top) { top = l; end = t.id; } }
    if (top >= 3) for (let x = end; x != null; x = from.get(x)) { crit.add(x); const p = from.get(x); if (p != null) critEdges.add(`${p}>${x}`); }
  }

  // what is shown: open tasks; closed ones only when "closed" is on or they touch an open task
  const touchesOpen = (t) => t.depends_on.some((d) => T.has(d) && isOpen(T.get(d))) || (kids.get(t.id) ?? []).some((k) => isOpen(T.get(k)));
  const showTask = (t) => isOpen(t) || opt.closed || touchesOpen(t);
  const nodes = [];
  for (const t of data.tasks) if (showTask(t)) nodes.push({ id: `t${t.id}`, kind: "task", t });
  const shownIds = new Set(nodes.map((n) => n.t.id));
  if (opt.decisions) for (const d of data.decisions) {
    const refs = d.refs.filter((r) => shownIds.has(r));
    if (refs.length) nodes.push({ id: `d${d.id}`, kind: "decision", d, refs });
  }
  const edges = [];
  for (const n of nodes) {
    if (n.kind === "task") for (const d of n.t.depends_on) if (shownIds.has(d)) edges.push({ a: `t${d}`, b: n.id, kind: isOpen(T.get(d)) ? "live" : "past", crit: critEdges.has(`${d}>${n.t.id}`) });
    if (n.kind === "decision") for (const r of n.refs) edges.push({ a: n.id, b: `t${r}`, kind: "dec", crit: false });
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const linked = new Set(edges.flatMap((e) => [e.a, e.b]));
  if (!opt.unlinked) for (let i = nodes.length - 1; i >= 0; i--) if (!linked.has(nodes[i].id)) { byId.delete(nodes[i].id); nodes.splice(i, 1); }
  const preds = new Map(nodes.map((n) => [n.id, []])), succs = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) { preds.get(e.b).push(e.a); succs.get(e.a).push(e.b); }

  // ---------- layouts ----------
  // group (umbrella) of a node: the group of its project; "" = none
  const groupOf = (slug) => state.projects.find((p) => p.slug === slug)?.group ?? "";
  const projOfNode = (x) => (x.kind === "task" ? x.t.project : x.d.project);
  const gOf = (x) => groupOf(projOfNode(x));
  const groups = [...new Set(nodes.map(gOf))].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b));
  const banded = groups.length > 1;

  function flowFor(list) {
    const P = {}, inSet = new Set(list.map((n) => n.id));
    const pr = (id) => preds.get(id).filter((x) => inSet.has(x)), su = (id) => succs.get(id).filter((x) => inSet.has(x));
    const layer = new Map(), busy = new Set();
    const L = (id) => {
      if (layer.has(id)) return layer.get(id);
      if (busy.has(id)) return 0;
      busy.add(id);
      let l = 0; for (const p of pr(id)) l = Math.max(l, L(p) + 1);
      busy.delete(id); layer.set(id, l); return l;
    };
    const flow = list.filter((n) => linked.has(n.id)), loose = list.filter((n) => !linked.has(n.id));
    for (const n of flow) L(n.id);
    // decisions sit one column before the first task they lead to
    for (const n of flow) if (n.kind === "decision") { const ls = su(n.id).map((x) => layer.get(x)); if (ls.length) layer.set(n.id, Math.max(0, Math.min(...ls) - 1)); }
    const cols = [];
    for (const n of flow) (cols[layer.get(n.id)] ??= []).push(n.id);
    for (let i = 0; i < cols.length; i++) cols[i] ??= [];
    const order = (n) => { const x = byId.get(n); return x.kind === "task" ? `${x.t.project}:${String(x.t.id).padStart(6, "0")}` : `${x.d.project}:${String(x.d.id).padStart(6, "0")}`; };
    cols.forEach((c) => c.sort((a, b) => order(a).localeCompare(order(b))));
    // barycentre sweeps to untangle the wires
    const idx = new Map();
    const reindex = () => cols.forEach((c) => c.forEach((id, i) => idx.set(id, i)));
    reindex();
    for (let sweep = 0; sweep < 6; sweep++) {
      const down = sweep % 2 === 0;
      const seq = down ? cols.map((_, i) => i).slice(1) : cols.map((_, i) => i).reverse().slice(1);
      for (const ci of seq) {
        const nb = (id) => (down ? pr : su)(id).filter((x) => idx.has(x));
        const bc = new Map(cols[ci].map((id) => { const ns = nb(id); return [id, ns.length ? ns.reduce((s, x) => s + idx.get(x), 0) / ns.length : idx.get(id)]; }));
        cols[ci].sort((a, b) => bc.get(a) - bc.get(b));
        reindex();
      }
    }
    const tall = Math.max(0, ...cols.map((c) => c.length));
    cols.forEach((c, ci) => { const off = ((tall - c.length) * ROWH) / 2; c.forEach((id, ri) => { P[id] = [ci * COLW, off + ri * ROWH]; }); });
    // tasks with no wires: a tidy block to the right
    const x0 = cols.length ? cols.length * COLW + 90 : 0, per = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(loose.length / 2))));
    loose.sort((a, b) => order(a.id).localeCompare(order(b.id)));
    loose.forEach((n, i) => { P[n.id] = [x0 + (i % per) * (W + 30), Math.floor(i / per) * ROWH]; });
    const hgt = Math.max(tall, Math.ceil(loose.length / per)) * ROWH;
    return { P, loose: loose.length ? x0 : null, h: hgt };
  }
  function flowLayout() {
    if (!banded) { const r = flowFor(nodes); return { P: r.P, labels: r.loose != null ? [{ x: r.loose, y: -34, text: _("no links") }] : [] }; }
    // one band per group, stacked top to bottom; wires between groups cross the bands
    const P = {}, labels = [];
    let y = 0;
    for (const g of groups) {
      const r = flowFor(nodes.filter((n) => gOf(n) === g));
      for (const [id, p] of Object.entries(r.P)) P[id] = [p[0], p[1] + y + 40];
      if (r.loose != null) labels.push({ x: r.loose, y: y + 6, text: _("no links") });
      y += r.h + 40 + 110;
    }
    return { P, labels };
  }

  function cloudLayout() {
    // Fruchterman–Reingold (as on kappayashi.page) plus a pull towards each project's own centre
    const n = nodes.length, ids = nodes.map((x) => x.id), ix = new Map(ids.map((s, i) => [s, i]));
    let h1 = 2166136261; const rand = () => ((h1 = Math.imul(h1 ^ (h1 >>> 15), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)) >>> 0) / 4294967296;
    // each group gets a centre on a big ring, each project a centre on a small ring around its group's
    const projOf = projOfNode;
    const projs = [...new Set(nodes.map(projOf))].sort((a, b) => groupOf(a).localeCompare(groupOf(b)) || a.localeCompare(b)), pc = new Map(projs.map((p, i) => [p, i]));
    const Lk = 210;
    const RG = groups.length > 1 ? Lk * 3.2 * Math.sqrt(groups.length) : 0;
    const gHome = new Map(groups.map((g, i) => [g, { x: Math.cos((i / groups.length) * 6.283) * RG * 1.3, y: Math.sin((i / groups.length) * 6.283) * RG * 0.8 }]));
    const home = projs.map((p) => {
      const g = groupOf(p), mates = projs.filter((q) => groupOf(q) === g), i = mates.indexOf(p), c = gHome.get(g), r = mates.length > 1 ? Lk * 1.6 * Math.sqrt(mates.length) : 0;
      return { x: c.x + Math.cos((i / mates.length) * 6.283) * r, y: c.y + Math.sin((i / mates.length) * 6.283) * r * 0.7 };
    });
    const P = nodes.map((x, i) => { const c = home[pc.get(projOf(x))]; return { x: c.x + Math.cos(i) * Lk + rand() * 60, y: c.y + Math.sin(i) * Lk * 0.7 + rand() * 60 }; });
    const iters = n > 220 ? 160 : 320;
    for (let it = 0, t = Lk; it < iters; it++, t *= 0.985) {
      const d = P.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        let dx = (P[i].x - P[j].x) / 1.8, dy = P[i].y - P[j].y; const dist = Math.max(1, Math.hypot(dx, dy));
        if (dist > Lk * 4) continue;
        dx /= dist; dy /= dist; const f = (Lk * Lk) / dist; d[i].x += dx * f; d[i].y += dy * f; d[j].x -= dx * f; d[j].y -= dy * f;
      }
      for (const e of edges) {
        const i = ix.get(e.a), j = ix.get(e.b); let dx = (P[i].x - P[j].x) / 1.8, dy = P[i].y - P[j].y;
        const dist = Math.max(1, Math.hypot(dx, dy)), f = (dist * dist) / Lk; dx /= dist; dy /= dist;
        d[i].x -= dx * f; d[i].y -= dy * f; d[j].x += dx * f; d[j].y += dy * f;
      }
      for (let i = 0; i < n; i++) { const c = home[pc.get(projOf(nodes[i]))]; d[i].x -= (P[i].x - c.x) * 1.4; d[i].y -= (P[i].y - c.y) * 1.4; }
      for (let i = 0; i < n; i++) { const m = Math.max(1, Math.hypot(d[i].x, d[i].y)); P[i].x += (d[i].x / m) * Math.min(m, t) * 1.8; P[i].y += (d[i].y / m) * Math.min(m, t); }
    }
    const GX = W + 40, GY = H + 40; // no overlaps
    for (let it = 0; it < 220; it++) {
      let moved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, ox = GX - Math.abs(dx), oy = GY - Math.abs(dy);
        if (ox > 0 && oy > 0) { moved = true; if (ox < oy) { const s = ((dx >= 0 ? 1 : -1) * ox) / 2; P[i].x -= s; P[j].x += s; } else { const s = ((dy >= 0 ? 1 : -1) * oy) / 2; P[i].y -= s; P[j].y += s; } }
      }
      if (!moved) break;
    }
    const mx = Math.min(...P.map((p) => p.x)), my = Math.min(...P.map((p) => p.y));
    return { P: Object.fromEntries(ids.map((id, i) => [id, [Math.round(P[i].x - mx), Math.round(P[i].y - my)]])), labels: [] };
  }

  // ---------- DOM ----------
  const btn = (label, on, title, fn) => h("button", { type: "button", class: "gb", "aria-pressed": on == null ? null : String(on), title, onclick: fn }, label);
  const redo = () => { saveOpt(); ctx.rerender(); };
  const zout = h("output", { class: "gz" }, "100%");
  const bar = h("div", { class: "gbar", role: "toolbar", "aria-label": _("Graph") },
    h("span", { class: "ggrp", role: "group", "aria-label": _("Layout") },
      btn("flow", opt.layout === "flow", _("Left to right, in the order the work has to happen"), () => { opt.layout = "flow"; redo(); }),
      btn("cloud", opt.layout === "cloud", _("Free layout, projects as clusters"), () => { opt.layout = "cloud"; redo(); })),
    h("button", { type: "button", class: "gb gmore", "aria-expanded": "false", onclick: (e) => { const on = bar.classList.toggle("more"); e.currentTarget.setAttribute("aria-expanded", String(on)); } }, _("options ▾")),
    h("span", { class: "ggrp gopt", role: "group", "aria-label": _("Scope") },
      btn(_("this project"), state.graphScope === "project", _("Only this project (plus tasks of other projects it waits on)"), () => onScope("project")),
      myGroup ? btn(myGroup, state.graphScope === "group", _`Every project in the group ${myGroup}`, () => onScope("group")) : null,
      btn(_("all projects"), state.graphScope === "all", _("Every project, grouped by their umbrella, links between them included"), () => onScope("all"))),
    h("span", { class: "ggrp gopt", role: "group", "aria-label": _("Show") },
      btn(_("decisions"), opt.decisions, _("Decisions as nodes, wired to the tasks they mention (#N)"), () => { opt.decisions = !opt.decisions; redo(); }),
      btn("closed", opt.closed, _("Also done / dropped tasks with no open link"), () => { opt.closed = !opt.closed; redo(); }),
      btn(_("unlinked"), opt.unlinked, _("Tasks with no wires"), () => { opt.unlinked = !opt.unlinked; redo(); }),
      btn("critical path", opt.crit, _("The longest chain of open tasks: what decides when this is finished"), () => { opt.crit = !opt.crit; redo(); })),
    h("span", { class: "gctl" },
      btn("−", null, _("Zoom out (−)"), () => zoomAt(0.8, ...centre())), zout,
      btn("+", null, _("Zoom in (+)"), () => zoomAt(1.25, ...centre())),
      btn("⤢", null, _("Fit (0)"), () => fit(strongSet())),
      btn("↺", null, _("Reset dragged positions"), () => { pos = {}; store.set(posKey, "{}"); place(); wires(); fit(strongSet()); })));
  const stage = h("div", { class: "gstage", tabindex: "0", "aria-label": _("Graph: drag to pan, pinch or wheel to zoom, tap a node to focus") });
  const world = h("div", { class: "gworld" });
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "gwires"); svg.setAttribute("aria-hidden", "true");
  world.append(svg);
  const info = h("div", { class: "ginfo", hidden: true });
  stage.append(world, info);
  const empty = !nodes.length;
  const legend = h("p", { class: "ghint" }, empty
    ? _("Nothing to show: no open tasks here. Turn on “closed” or pick “all projects”.")
    : [_n(nodes.filter((n) => n.kind === "task").length, "{0} task", "{0} tasks"), _n(nodes.filter((n) => n.kind === "decision").length, "{0} decision", "{0} decisions")].join(" · "),
    empty ? null : h("span", { class: "ghow" }, _(" · tap a node to focus, tap again to open · drag, pinch, wheel · Esc clears")));
  const root = h("div", { class: "graph" }, bar, legend, stage);

  const els = new Map();
  const now = Date.now();
  for (const n of nodes) {
    let el;
    if (n.kind === "task") {
      const t = n.t, k = key(t), u = unlocks.get(t.id);
      const age = (now - new Date(t.updated_at).getTime()) / DAY;
      const cls = ["gn", k, t.external ? "ext" : "", isOpen(t) && age > 45 ? "stale2" : isOpen(t) && age > 14 ? "stale1" : "", opt.crit && crit.has(t.id) ? "crit" : "", t.overdue && isOpen(t) ? "late" : "", t.tags.includes("decision") && isOpen(t) ? "await" : ""].filter(Boolean).join(" ");
      el = h("div", { class: cls, "data-id": n.id, tabindex: "-1", role: "button", "aria-label": `#${t.id} ${t.title}, ${statusName(k)}${u ? _`, unlocks ${u}` : ""}` },
        h("div", { class: "gn-h" }, h("span", { class: "gn-id" }, `#${t.id}`), h("span", { class: `gn-st ${k}` }, statusName(k)),
          t.tags.includes("decision") && isOpen(t) ? h("span", { class: "gn-await", title: _("waits on a decision") }, _("decision")) : null,
          u ? h("span", { class: "gn-u", title: _n(u, "finishing it unlocks {0} open task", "finishing it unlocks {0} open tasks") }, `▸ ${u}`) : null),
        h("div", { class: "gn-t" }, t.title),
        h("div", { class: "gn-m" }, (all || t.external) ? h("span", { class: "gn-p" }, projName(t.project)) : null, ctx.dueChip?.(t) ?? null, h("span", {}, ago(t.updated_at))));
    } else {
      const d = n.d;
      el = h("div", { class: "gn dec", "data-id": n.id, tabindex: "-1", role: "button", "aria-label": _`decision ${d.title}` },
        h("div", { class: "gn-h" }, h("span", { class: "gn-dia", "aria-hidden": "true" }), h("span", { class: "gn-id" }, _("decision")), h("span", { class: "gn-u", title: _n(n.refs.length, "leads to {0} task", "leads to {0} tasks") }, `→ ${n.refs.length}`)),
        h("div", { class: "gn-t" }, d.title),
        h("div", { class: "gn-m" }, all ? h("span", { class: "gn-p" }, projName(d.project)) : null, h("span", {}, ago(d.created_at))));
    }
    el.addEventListener("dragstart", (e) => e.preventDefault());
    els.set(n.id, el); world.append(el);
  }

  // ---------- placing, wires ----------
  const lay = empty ? { P: {} } : opt.layout === "flow" ? flowLayout() : cloudLayout();
  const P = (id) => pos[id] ?? lay.P[id];
  function place() { for (const [id, el] of els) { const p = P(id); el.style.left = `${p[0]}px`; el.style.top = `${p[1]}px`; } }
  place();
  for (const l of lay.labels ?? []) { const lbl = h("div", { class: "gloose" }, l.text); lbl.style.left = `${l.x}px`; lbl.style.top = `${l.y}px`; world.prepend(lbl); }
  // group bands: a frame around each group's nodes, redrawn whenever nodes move
  const bandEls = new Map();
  if (banded) for (const g of groups) { const el = h("div", { class: "gband" }, h("span", { class: "gband-l" }, g || _("no group"))); bandEls.set(g, el); world.prepend(el); }
  function bands() {
    for (const [g, el] of bandEls) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [id] of els) { if (gOf(byId.get(id)) !== g) continue; const p = P(id); x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0] + W); y1 = Math.max(y1, p[1] + H); }
      if (x0 === Infinity) { el.hidden = true; continue; }
      el.style.left = `${x0 - 28}px`; el.style.top = `${y0 - 28}px`; el.style.width = `${x1 - x0 + 56}px`; el.style.height = `${y1 - y0 + 56}px`;
    }
  }

  const paths = [];
  function wires() {
    let x1m = 0, y1m = 0;
    for (const id of els.keys()) { const p = P(id); x1m = Math.max(x1m, p[0] + W); y1m = Math.max(y1m, p[1] + H); }
    svg.setAttribute("width", String(x1m + 200)); svg.setAttribute("height", String(y1m + 200));
    svg.replaceChildren(); paths.length = 0; bands();
    for (const e of edges) {
      if (!els.has(e.a) || !els.has(e.b)) continue;
      const A = P(e.a), B = P(e.b);
      // out of the right side of the earlier node, into the left side of the later one
      const ax = A[0] + W, ay = A[1] + H / 2, by = B[1] + H / 2;
      let d, ex, ey, tx, ty;
      if (opt.layout === "flow" || B[0] > ax + 24) {
        // flow: out of the right side, into the left side (a node behind gets an S-shaped loop)
        const bx = B[0], c = Math.max(70, Math.abs(bx - ax) * 0.5) + (bx < ax + 24 ? Math.abs(by - ay) * 0.2 : 0);
        d = `M${ax},${ay} C${ax + c},${ay} ${bx - c},${by} ${bx},${by}`; ex = bx; ey = by; tx = bx - c; ty = by;
      } else {
        // cloud: centre to centre, cut at both box edges, slightly bent
        const ca = [A[0] + W / 2, A[1] + H / 2], cb = [B[0] + W / 2, B[1] + H / 2];
        const cut = (c, o) => { const dx = o[0] - c[0], dy = o[1] - c[1]; const s = Math.min(Math.abs((W / 2 + 4) / (dx || 1e-9)), Math.abs((H / 2 + 4) / (dy || 1e-9)), 1); return [c[0] + dx * s, c[1] + dy * s]; };
        const s0 = cut(ca, cb), e0 = cut(cb, ca), mx = (s0[0] + e0[0]) / 2, my = (s0[1] + e0[1]) / 2;
        const nx = -(e0[1] - s0[1]) * 0.12, ny = (e0[0] - s0[0]) * 0.12;
        d = `M${s0[0]},${s0[1]} Q${mx + nx},${my + ny} ${e0[0]},${e0[1]}`; ex = e0[0]; ey = e0[1]; tx = mx + nx; ty = my + ny;
      }
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", `gw ${e.kind}${e.crit && opt.crit ? " crit" : ""}`);
      const p = document.createElementNS(NS, "path"); p.setAttribute("d", d);
      // arrow head along the end tangent
      const ang = Math.atan2(ey - ty, ex - tx), s = 9;
      const ah = document.createElementNS(NS, "path");
      ah.setAttribute("d", `M${ex},${ey} L${ex - s * Math.cos(ang - 0.45)},${ey - s * Math.sin(ang - 0.45)} L${ex - s * Math.cos(ang + 0.45)},${ey - s * Math.sin(ang + 0.45)} Z`);
      ah.setAttribute("class", "head");
      g.append(p, ah); svg.append(g); paths.push({ g, a: e.a, b: e.b });
    }
    paint();
  }

  // ---------- focus ----------
  let focus = state.graphFocus && els.has(`t${state.graphFocus}`) ? `t${state.graphFocus}` : "";
  state.graphFocus = null;
  const walk = (start, next) => { const seen = new Set(), st = [start]; while (st.length) { const x = st.pop(); for (const y of next.get(x) ?? []) if (!seen.has(y)) { seen.add(y); st.push(y); } } return seen; };
  let up = new Set(), down = new Set();
  function strongSet() { return focus ? new Set([focus, ...up, ...down]) : new Set(els.keys()); }
  function paint() {
    up = focus ? walk(focus, preds) : new Set(); down = focus ? walk(focus, succs) : new Set();
    const s = strongSet();
    for (const [id, el] of els) { el.classList.toggle("dim", !s.has(id)); el.classList.toggle("focus", id === focus); el.classList.toggle("up", up.has(id)); el.classList.toggle("down", down.has(id)); }
    for (const p of paths) p.g.classList.toggle("dim", !(s.has(p.a) && s.has(p.b)));
    showInfo();
  }
  function showInfo() {
    if (!focus) { info.hidden = true; return; }
    const n = byId.get(focus);
    const parts = [];
    if (n.kind === "task") {
      const t = n.t, u = unlocks.get(t.id);
      const waits = [...up].filter((x) => byId.get(x)?.kind === "task" && isOpen(byId.get(x).t)).length;
      const decs = [...up].filter((x) => byId.get(x)?.kind === "decision").length;
      parts.push(h("span", { class: `gn-st ${key(t)}` }, statusName(key(t))),
        h("span", { class: "gi-t" }, `#${t.id} ${t.title}`),
        h("span", { class: "gi-m" }, [all || t.external ? projName(t.project).toUpperCase() : null, waits ? _`waits on ${waits} open` : _("nothing open before it"), u ? _`unlocks ${u}` : _("unlocks nothing yet"), decs ? _n(decs, "{0} decision behind it", "{0} decisions behind it") : null].filter(Boolean).join(" · ")),
        h("button", { type: "button", class: "primary small", onclick: () => openTask(t.id) }, _("open")));
    } else {
      parts.push(h("span", { class: "gi-t" }, _`decision: ${n.d.title}`), h("span", { class: "gi-m" }, _n(down.size, "leads to {0} node", "leads to {0} nodes")),
        h("button", { type: "button", class: "primary small", onclick: () => go(n.d.project, "decisions") }, _("decisions")));
    }
    parts.push(h("button", { type: "button", class: "ghost small", onclick: () => setFocus("") }, _("clear")));
    info.replaceChildren(...parts); info.hidden = false;
  }
  function setFocus(id) { focus = id; paint(); fit(strongSet()); }

  // ---------- view: pan / zoom / fit ----------
  const v = { x: 0, y: 0, k: 1 };
  const apply = () => { world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`; world.style.setProperty("--inv", String(Math.max(1, Math.min(4, 1 / v.k)))); zout.value = `${Math.round(v.k * 100)}%`; };
  function bounds(only) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of els.keys()) { if (only && only.size && !only.has(id)) continue; const p = P(id); x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0] + W); y1 = Math.max(y1, p[1] + H); }
    if (x0 === Infinity) return { x0: 0, y0: 0, x1: W, y1: H };
    return banded && !(only && only.size && only.size < els.size) ? { x0: x0 - 30, y0: y0 - 90, x1: x1 + 30, y1: y1 + 30 } : { x0, y0, x1, y1 };
  }
  function fit(only) {
    const r = stage.getBoundingClientRect(); if (!r.width) return;
    const b = bounds(only), pad = 30, w = b.x1 - b.x0, hh = b.y1 - b.y0;
    v.k = Math.min(1.1, Math.max(MIN, Math.min((r.width - pad * 2) / w, (r.height - pad * 2 - (focus ? 60 : 0)) / hh)));
    v.x = (r.width - w * v.k) / 2 - b.x0 * v.k; v.y = (r.height - (focus ? 60 : 0) - hh * v.k) / 2 - b.y0 * v.k; apply();
  }
  function zoomAt(f, cx, cy) { const k = Math.min(MAX, Math.max(MIN, v.k * f)); if (k === v.k) return; v.x = cx - ((cx - v.x) * k) / v.k; v.y = cy - ((cy - v.y) * k) / v.k; v.k = k; apply(); }
  const centre = () => { const r = stage.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };

  const pts = new Map(); let moved = 0, pinch = 0, grab = null;
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".ginfo")) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
    grab = pts.size === 1 ? e.target.closest(".gn") : null;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); grab = null; }
  });
  stage.addEventListener("pointermove", (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 2) {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = stage.getBoundingClientRect();
      if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); pinch = d; moved = 99; return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 5) {
      if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId);
      stage.classList.add("drag");
      if (grab) { const id = grab.dataset.id, q = P(id); pos[id] = [q[0] + dx / v.k, q[1] + dy / v.k]; grab.style.left = `${pos[id][0]}px`; grab.style.top = `${pos[id][1]}px`; grab.classList.add("grab"); wires(); }
      else { v.x += dx; v.y += dy; apply(); }
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const lift = (e) => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    if (!pts.size) { stage.classList.remove("drag"); if (grab && moved > 5) store.set(posKey, JSON.stringify(pos)); grab?.classList.remove("grab"); grab = null; }
  };
  stage.addEventListener("pointerup", lift); stage.addEventListener("pointercancel", lift);
  stage.addEventListener("click", (e) => {
    if (moved > 5) { moved = 0; return; }
    if (e.target.closest(".ginfo")) return;
    const n = e.target.closest(".gn");
    if (!n) { if (focus) setFocus(""); return; }
    const id = n.dataset.id;
    if (id === focus && byId.get(id).kind === "task") openTask(byId.get(id).t.id); else setFocus(id);
  });
  stage.addEventListener("wheel", (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    const k = e.key;
    if (k === "Escape" && focus) { e.preventDefault(); e.stopPropagation(); setFocus(""); }
    else if (k === "+" || k === "=") { e.preventDefault(); zoomAt(1.25, ...centre()); }
    else if (k === "-" || k === "_") { e.preventDefault(); zoomAt(0.8, ...centre()); }
    else if (k === "0") { e.preventDefault(); fit(strongSet()); }
    else if (k.startsWith("Arrow")) { e.preventDefault(); e.stopPropagation(); const s = 60; if (k === "ArrowLeft") v.x += s; if (k === "ArrowRight") v.x -= s; if (k === "ArrowUp") v.y += s; if (k === "ArrowDown") v.y -= s; apply(); }
  });

  // the stage fills the screen under the toolbar
  function fill() {
    const top = stage.getBoundingClientRect().top + (document.scrollingElement?.scrollTop ?? 0);
    stage.style.height = `${Math.max(320, Math.round(innerHeight - top - 12))}px`;
  }
  let first = true;
  const ro = new ResizeObserver(() => { if (!root.isConnected) { ro.disconnect(); return; } fill(); if (first && stage.getBoundingClientRect().width) { first = false; wires(); fit(strongSet()); } });
  ro.observe(root);
  return root;
}
