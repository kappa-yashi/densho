// Drag a card to another column of the board. Pointer events, not HTML5 drag and drop: that one has no touch support
// and the desktop window catches it on Windows. Mouse: press and move. Finger: hold, then move (a plain swipe scrolls).
const HOLD = 350, MOVE = 6, EDGE = 70;

/** canDrop(card, column key) → bool · onDrop(id, column key) · returns { active() } */
export function cardDrag({ canDrop, onDrop }) {
  let d = null; // { card, id, from, x, y, dx, dy, pid, touch, on, ghost, over, timer, raf }
  let swallow = false; // the click that follows a drag must not open the task

  // columns side by side end where their cards end, so the empty space under a column counts as the column
  function colAt(x, y) {
    const hit = document.elementFromPoint(x, y)?.closest(".board .col");
    if (hit) return hit;
    const b = document.querySelector(".board")?.getBoundingClientRect();
    if (!b || y < b.top || x < b.left || x > b.right) return null;
    const cols = [...document.querySelectorAll(".board .col")].map((c) => [c, c.getBoundingClientRect()]);
    if (cols.length < 2 || cols[0][1].top !== cols[1][1].top) return null; // stacked, on a phone
    return cols.find(([, r]) => x >= r.left && x <= r.right)?.[0] ?? null;
  }
  function begin() {
    if (!d || d.on) return;
    clearTimeout(d.timer);
    d.on = true;
    const r = d.card.getBoundingClientRect();
    d.dx = d.x - r.left; d.dy = d.touch ? r.height + 18 : d.y - r.top; // above the finger, so the target stays in view
    const g = d.card.cloneNode(true);
    g.removeAttribute("data-id"); g.setAttribute("aria-hidden", "true"); g.classList.add("drag-ghost"); g.classList.remove("focused");
    g.style.width = `${r.width}px`; g.style.setProperty("--s", getComputedStyle(d.card).getPropertyValue("--s"));
    document.body.append(g); d.ghost = g;
    d.card.classList.add("dragging");
    document.documentElement.classList.add("is-dragging");
    for (const c of document.querySelectorAll(".board .col")) if (c !== d.from) c.classList.add(canDrop(d.id, c.dataset.key) ? "can-drop" : "no-drop");
    if (d.touch) navigator.vibrate?.(15);
    move(d.x, d.y);
    d.raf = requestAnimationFrame(scroll);
  }
  function move(x, y) {
    d.x = x; d.y = y;
    d.ghost.style.transform = `translate(${x - d.dx}px, ${y - d.dy}px)`;
    const c = colAt(x, y), over = c?.classList.contains("can-drop") ? c : null;
    if (over !== d.over) { d.over?.classList.remove("over"); over?.classList.add("over"); d.over = over; }
  }
  // near an edge the board scrolls: sideways on a narrow window, up and down on a phone, and inside a long column
  function scroll() {
    if (!d?.on) return;
    const pull = (p, a, b) => (p < a + EDGE ? (p - a - EDGE) / 6 : p > b - EDGE ? (p - b + EDGE) / 6 : 0);
    const clamp = (v) => Math.max(-14, Math.min(14, v));
    const b = document.querySelector(".board");
    if (b) { const r = b.getBoundingClientRect(); b.scrollLeft += clamp(pull(d.x, Math.max(0, r.left), Math.min(innerWidth, r.right))); }
    if (document.scrollingElement.scrollHeight > innerHeight + 1) scrollBy(0, clamp(pull(d.y, 0, innerHeight)));
    move(d.x, d.y);
    d.raf = requestAnimationFrame(scroll);
  }
  function end(drop) {
    if (!d) return;
    const { on, id, over, card, ghost, timer, raf } = d;
    clearTimeout(timer); cancelAnimationFrame(raf);
    d = null;
    if (!on) return;
    ghost.remove(); card.classList.remove("dragging");
    document.documentElement.classList.remove("is-dragging");
    for (const c of document.querySelectorAll(".board .col")) c.classList.remove("can-drop", "no-drop", "over");
    swallow = true; setTimeout(() => { swallow = false; }, 0);
    if (drop && over) onDrop(id, over.dataset.key);
  }

  document.addEventListener("pointerdown", (e) => {
    if (d) { end(false); return; } // a second finger cancels
    const card = e.target.closest?.(".board .card-t[data-id]");
    if (!card || e.button !== 0 || !e.isPrimary) return;
    d = { card, id: Number(card.dataset.id), from: card.closest(".col"), x: e.clientX, y: e.clientY, pid: e.pointerId, touch: e.pointerType === "touch", on: false, over: null };
    if (d.touch) d.timer = setTimeout(begin, HOLD);
  });
  document.addEventListener("pointermove", (e) => {
    if (!d || e.pointerId !== d.pid) return;
    if (d.on) { move(e.clientX, e.clientY); return; }
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < (d.touch ? 10 : MOVE)) return;
    if (d.touch) { end(false); return; } // moved before the hold: it is a scroll
    begin(); move(e.clientX, e.clientY);
  });
  document.addEventListener("pointerup", (e) => { if (d && e.pointerId === d.pid) end(true); });
  document.addEventListener("pointercancel", (e) => { if (d && e.pointerId === d.pid) end(false); });
  document.addEventListener("touchmove", (e) => { if (d?.on) e.preventDefault(); }, { passive: false }); // the page stays still
  document.addEventListener("contextmenu", (e) => { if (d?.touch) e.preventDefault(); }); // Android opens one on a long press
  document.addEventListener("selectstart", (e) => { if (d) e.preventDefault(); });
  document.addEventListener("dragstart", (e) => { if (d) e.preventDefault(); });
  document.addEventListener("click", (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
  document.addEventListener("keydown", (e) => { if (d?.on && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(false); } }, true);
  addEventListener("blur", () => end(false));
  return { active: () => !!d?.on };
}
