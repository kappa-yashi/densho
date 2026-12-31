import { chromium } from "playwright";
const BASE = process.env.DENSHO_URL ?? "http://localhost:8080";
const out = process.env.SHOTS ?? "/tmp/densho-shots"; (await import("node:fs")).mkdirSync(out, { recursive: true });
const fails = [];
const check = (n, c, x) => { console.log(`${c ? "ok  " : "FAIL"} ${n}`); if (!c) fails.push(n + (x ? ` ${x}` : "")); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } });
const page = await ctx.newPage();
const consoleErr = [];
page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) consoleErr.push(m.text()); });
page.on("pageerror", (e) => consoleErr.push(String(e)));

await page.goto(BASE + "/");
await page.waitForSelector("#login:not([hidden])");
await page.fill("#login-pw", "wrong-one");
await page.click("#login-form button");
await page.waitForFunction(() => document.querySelector("#login-err").textContent.length > 0);
check("wrong password shows error", (await page.textContent("#login-err")).includes("Wrong"));
await page.fill("#login-pw", process.env.DENSHO_TEST_PASSWORD ?? "test-password-123");
await page.click("#login-form button");
await page.waitForSelector("#app:not([hidden]) .col");
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/1-board.png` });
check("board has 5 columns", (await page.locator(".col").count()) === 5);
check("projects listed", (await page.locator("#projects a").count()) >= 2);

// keyboard: move right to 'waiting' column, then back, open with Enter
await page.keyboard.press("j");
await page.keyboard.press("Enter");
await page.waitForSelector("#task-dlg[open]");
const title = await page.inputValue("#f-title");
check("Enter opens focused task", title.length > 0);
await page.fill("#f-note", "checked from UI test");
await page.selectOption("#f-status", "doing");
await page.screenshot({ path: `${out}/2-task.png` });
await page.click("#task-save");
await page.waitForSelector("#task-dlg", { state: "hidden" });
await page.waitForTimeout(400);
check("task moved to doing column", (await page.locator(".col.doing .card-t").count()) >= 1);

// number key sets status on focused card
const firstReady = await page.locator(".col.ready .card-t").first().getAttribute("data-id");
await page.click("#view"); // focus body
await page.keyboard.press("h"); await page.keyboard.press("h"); await page.keyboard.press("h");
const focused = await page.locator(".focused").getAttribute("data-id");
await page.keyboard.press("3");
await page.waitForTimeout(500);
check("key 3 → blocked", (await page.locator(`.col.blocked .card-t[data-id="${focused}"]`).count()) === 1, `focused=${focused} firstReady=${firstReady}`);

// new task via n
await page.keyboard.press("n");
await page.fill("#f-title", "UI created task");
await page.fill("#f-tags", "ui, test");
await page.fill("#f-deps", `#${focused}`);
await page.click("#task-save");
await page.waitForTimeout(400);
check("new task in waiting (depends on blocked)", (await page.locator(".col.waiting .card-t", { hasText: "UI created task" }).count()) === 1);

// list view
await page.keyboard.press("v");
await page.waitForSelector("table.tasks");
await page.fill(".list-tools input", "ui created");
check("list filter", (await page.locator("table.tasks tbody tr").count()) === 1);
await page.screenshot({ path: `${out}/3-list.png` });

// handoff view + edit
await page.goto(BASE + "/#/my-site/handoff");
await page.waitForSelector(".prose h1");
await page.screenshot({ path: `${out}/4-handoff.png` });
await page.click("#view");
await page.keyboard.press("e");
await page.waitForSelector(".handoff textarea");
await page.locator(".handoff textarea").press("End");
await page.locator(".handoff textarea").evaluate((t) => { t.value += "\n\n## Added from UI\n- line"; });
await page.keyboard.press("Control+s");
await page.waitForSelector(".prose h2:has-text('Added from UI')");
check("handoff saved as v2", (await page.textContent(".handoff-bar")).includes("v2"));
await page.click(".hist button:has-text('v1')");
await page.waitForTimeout(300);
check("old version viewable", (await page.textContent(".handoff-bar")).includes("old version"));

// activity
await page.goto(BASE + "/#/my-site/activity");
await page.waitForSelector(".feed li .kind");
check("activity shows note", (await page.locator(".feed .kind.note").count()) >= 1);
await page.screenshot({ path: `${out}/5-activity.png` });

// palette search
await page.click("#view");
await page.keyboard.press("/");
await page.fill("#pal-input", "hook");
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/6-palette.png` });
check("palette finds tasks across projects", (await page.locator("#pal-list li", { hasText: "#" }).count()) >= 1);
await page.keyboard.press("Escape");

// theme
await page.keyboard.press("t");
check("theme switch via CSSOM", (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--primary").trim())) === "#c83637");
await page.keyboard.press("t"); await page.keyboard.press("t"); await page.keyboard.press("t"); await page.keyboard.press("t");

// rules: write them, then answer a proposed change
await page.goto(BASE + "/#/my-site/rules");
await page.waitForSelector(".rules-empty");
await page.click(".handoff-bar button");
await page.fill(".handoff textarea", "Ask before deploying.\n\nKeep every page under 200 KB.");
await page.click(".handoff-bar .primary");
await page.waitForSelector(".rules .prose");
check("rules saved as v1", (await page.textContent(".handoff-bar")).includes("v1"));
check("base rules: all 8 on by default", (await page.locator(".br-sw:checked").count()) === 8);
await page.click("#br-4"); await page.waitForSelector(".br.off");
check("base rules: a switch turns one off", (await page.textContent(".sec-note")).includes("7 of 8"));
await page.click("#br-4"); await page.waitForSelector(".br.off", { state: "detached" });
check("base rules in English", (await page.textContent(".br-list")).includes("guess"));
await page.click("section[aria-label^=Instructions] button:has-text('Edit')");
await page.fill(".ins-edit textarea", "My own text for my-site."); await page.click(".ins-edit .primary");
await page.waitForSelector(".ins-text:has-text('My own text')");
await page.click(".rule-tabs button:has-text('all chats')"); await page.waitForSelector(".ins-text:has-text('list_projects')");
await page.click(".rule-tabs button:has-text('this project')"); await page.waitForSelector(".ins-text:has-text('My own text')");
check("instructions: edited for this project, the all-chats text untouched", true);
check("premade: folded, all off", (await page.textContent(".pm > summary")).includes("all off") && !(await page.locator("#pm-release-notes").isVisible()));
await page.click(".pm > summary"); await page.click("#pm-release-notes"); await page.waitForSelector(".pm > summary:has-text('1 of 9 on')");
check("premade: a switch turns one on, the list stays open", await page.locator("#pm-release-notes").isChecked() && await page.locator("#pm-show-it").isVisible());
await page.click(".pm-add button"); await page.fill(".pm-add textarea", "Name every file in lowercase."); await page.click(".pm-add .primary");
await page.waitForSelector(".pm .br-text:has-text('lowercase')"); check("premade: your own is added, off", !(await page.locator("#pm-own-1").isChecked()));
await page.click(".pm .br:has(#pm-own-1) button:has-text('delete')"); await page.waitForSelector("#pm-own-1", { state: "detached" }); check("premade: your own can be deleted", true);
await page.click("#pm-release-notes"); await page.waitForSelector(".pm > summary:has-text('all off')");
if (process.env.DENSHO_TEST_PROPOSE) {
  const { execSync } = await import("node:child_process");
  execSync(process.env.DENSHO_TEST_PROPOSE);
  await page.goto(BASE + "/#/my-site/board");
  await page.reload(); await page.waitForSelector("#rule-bar:not([hidden])");
  check("board: bar says a rule change waits", (await page.textContent("#rule-bar")).includes("1 rule change"));
  await page.screenshot({ path: `${out}/13-rule-bar.png` });
  await page.click("#rule-bar button");
  await page.waitForSelector(".rc");
  check("rule change: the changed words are marked", (await page.locator(".rc ins").count()) >= 1);
  await page.screenshot({ path: `${out}/14-rule-change.png`, fullPage: true });
  await page.click(".rc-acts .primary");
  await page.waitForSelector(".rc", { state: "detached" });
  check("rule change accepted → v2", (await page.textContent(".handoff-bar")).includes("v2"));
}

// decisions
await page.goto(BASE + "/#/my-site/decisions");
await page.waitForSelector(".decision");
await page.screenshot({ path: `${out}/7-decisions.png` });

// CSRF: cookie request without X-Densho is refused
const csrf = await page.evaluate(async () => (await fetch("/api/tasks/1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"status":"done"}' })).status);
check("cookie write without X-Densho → 403", csrf === 403);

// mobile
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, storageState: await ctx.storageState() });
const mp = await m.newPage();
mp.on("pageerror", (e) => consoleErr.push("mobile: " + e));
await mp.goto(BASE + "/#/my-site/board");
await mp.waitForSelector(".col");
await mp.waitForTimeout(300);
await mp.screenshot({ path: `${out}/8-mobile-board.png` });
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check("mobile: no page-level horizontal overflow", !overflow);
await mp.click("#menu-btn");
await mp.waitForTimeout(300);
await mp.screenshot({ path: `${out}/9-mobile-menu.png` });
await mp.goto(BASE + "/#/my-site/handoff");
await mp.waitForSelector(".prose h1");
await mp.screenshot({ path: `${out}/10-mobile-handoff.png`, fullPage: false });

await mp.goto(BASE + "/#/my-site/graph");
await mp.waitForTimeout(800);
check("mobile: graph shows nodes", (await mp.locator(".gn").count()) >= 1);
await mp.screenshot({ path: `${out}/11-mobile-graph.png` });
await page.goto(BASE + "/#/my-site/graph");
await page.waitForSelector(".gn");
await page.waitForTimeout(500);
const gNode = await page.locator(".gn").first().getAttribute("data-id");
await page.click(`.gn[data-id="${gNode}"]`);
await page.waitForTimeout(300);
check("graph: tap focuses a node", (await page.locator(".gn.focus").count()) === 1 && !(await page.locator(".ginfo").isHidden()));
await page.click(".gb:has-text('cloud')");
await page.waitForTimeout(500);
check("graph: cloud layout", (await page.locator(".gn").count()) >= 1);
await page.screenshot({ path: `${out}/12-graph.png` });

// a project with a deadline where every open task has an estimate: the plan bar has nothing more to say
await page.evaluate(async () => {
  const call = (path, method, body) => fetch(`/api${path}`, { method, headers: { "X-Densho": "1", "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).then((r) => r.json());
  const d = new Date(); d.setDate(d.getDate() + 120);
  await call("/projects/my-site", "PATCH", { due_date: d.toISOString().slice(0, 10) });
  const c = await call("/context/my-site", "GET");
  for (const t of Object.values(c.tasks).flat()) if (t?.id) await call(`/tasks/${t.id}`, "PATCH", { estimate_days: 1 });
});
check("the person may add the same task twice", await page.evaluate(async () => {
  const add = () => fetch("/api/tasks", { method: "POST", headers: { "X-Densho": "1", "Content-Type": "application/json" }, body: JSON.stringify({ project: "my-site", title: "buy paper", estimate_days: 1 }) }).then((r) => r.json());
  const a = await add(), b = await add(); return !!a.id && !!b.id && a.id !== b.id;
}));
for (const v of ["board", "list", "graph", "rules", "handoff", "activity", "decisions"]) {
  await page.goto(BASE + `/#/my-site/${v}`); await page.reload(); await page.waitForTimeout(600);
  const words = await page.locator(".main").innerText();
  check(`${v}: no "null" or "undefined" on the page, plan bar shown`, !/null|undefined/.test(words) && /deadline/.test(words), words.slice(0, 300));
}

// dragging cards between columns
{
  await page.goto(BASE + "/#/my-site/board"); await page.reload(); await page.waitForSelector(".card-t[data-id]");
  const inCol = (id) => page.locator(`.card-t[data-id="${id}"]`).evaluate((e) => e.closest(".col").dataset.key);
  const dragTo = async (id, key, drop = true) => {
    const c = await page.locator(`.card-t[data-id="${id}"]`).boundingBox(), t = await page.locator(`.col[data-key="${key}"] .col-head`).boundingBox();
    await page.mouse.move(c.x + 20, c.y + 12); await page.mouse.down(); await page.mouse.move(c.x + 40, c.y + 20); await page.mouse.move(t.x + 40, t.y + 12, { steps: 6 });
    if (drop) { await page.mouse.up(); await page.waitForTimeout(500); }
  };
  const id = await page.locator('.col[data-key="ready"] .card-t').first().getAttribute("data-id");
  const waits = await page.locator('.col[data-key="waiting"] .card-t').first().getAttribute("data-id");
  await dragTo(id, "doing"); check("drag: to do → doing", (await inCol(id)) === "doing");
  check("drag: does not open the task", !(await page.locator("dialog[open]").count()));
  await page.click("#toast button"); await page.waitForTimeout(500); check("drag: undo", (await inCol(id)) === "ready");
  {
    const c = await page.locator(`.card-t[data-id="${id}"]`).boundingBox(), t = await page.locator('.col[data-key="blocked"]').boundingBox();
    await page.mouse.move(c.x + 20, c.y + 12); await page.mouse.down(); await page.mouse.move(c.x + 40, c.y + 20); await page.mouse.move(t.x + 40, t.y + t.height + 120, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(500);
    check("drag: the space under a short column counts", (await inCol(id)) === "blocked"); await dragTo(id, "ready");
  }
  await dragTo(id, "waiting"); check("drag: waiting refuses a task that waits on nothing", (await inCol(id)) === "ready");
  await dragTo(waits, "ready"); check("drag: a waiting task can't be dropped on to do", (await inCol(waits)) === "waiting");
  await dragTo(id, "blocked", false); await page.keyboard.press("Escape"); await page.mouse.up(); await page.waitForTimeout(300);
  check("drag: Escape cancels, nothing left behind", (await inCol(id)) === "ready" && !(await page.locator(".drag-ghost, .can-drop, .is-dragging").count()));
  await dragTo(id, "done"); check("drag: to closed", (await inCol(id)) === "done");
  await dragTo(id, "ready"); check("drag: closed back to to do", (await inCol(id)) === "ready");
  await page.click(`.card-t[data-id="${id}"]`); await page.waitForTimeout(300); check("a plain click still opens the task", (await page.locator("dialog[open]").count()) === 1);
  await page.keyboard.press("Escape");
}

// the side panel: open → minimized → closed; and a project's logo
{
  await page.goto(BASE + "/#/my-site/board"); await page.waitForSelector(".col");
  const width = () => page.evaluate(() => Math.round(document.querySelector("#side").getBoundingClientRect().width));
  const press = async () => { await page.click("#menu-btn"); await page.waitForTimeout(450); return width(); };
  for (let i = 0; i < 3 && (await page.getAttribute("#menu-btn", "data-next")) !== "mini"; i++) await press();
  const [a, b, c] = [await press(), await press(), await press()];
  check("panel: minimized, closed, open again", a === 64 && b === 0 && c === 240, `${a} ${b} ${c}`);
  await press(); await page.reload(); await page.waitForSelector(".col"); check("panel: remembered, and the button says what comes next", (await width()) === 64 && (await page.getAttribute("#menu-btn", "data-next")) === "closed");
  check("panel: letters when there is no logo", (await page.textContent('.projects a[href*="/my-site/"] .tile')) === "MS");
  await page.click("#rail-more"); await page.click("#rail-menu button:has-text('edit project')");
  const evil = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="window.PWNED=1"><script>window.PWNED=1</script><image href="https://evil.example/a.png" width="5" height="5"/><circle cx="5" cy="5" r="4" fill="#c33" onclick="window.PWNED=1"/></svg>`;
  const outside = []; page.on("request", (r) => { if (/evil/.test(r.url())) outside.push(r.url()); });
  await page.setInputFiles("#p-logo-file", { name: "logo.svg", mimeType: "image/svg+xml", buffer: Buffer.from(evil) }); await page.waitForSelector("#p-logo-tile img");
  await page.click("#project-save"); await page.waitForSelector('.projects a[href*="/my-site/"] .tile img');
  const got = await page.evaluate(async () => { const r = await fetch(document.querySelector('.projects a[href*="/my-site/"] img').src); return { type: r.headers.get("content-type"), text: await r.text(), pwned: !!window.PWNED }; });
  check("logo: an SVG is stored as clean PNG, nothing ran, nothing was fetched", got.type === "image/png" && !/script|svg|evil/i.test(got.text) && !got.pwned && !outside.length);
  const raw = await page.evaluate((s) => fetch("/api/logo/my-site", { method: "PUT", headers: { "X-Densho": "1", "Content-Type": "application/json" }, body: JSON.stringify({ png: btoa(s) }) }).then((r) => r.status), evil);
  check("logo: the server refuses an SVG sent to it directly", raw === 400);
  await page.click("#rail-more"); await page.click("#rail-menu button:has-text('edit project')"); await page.click("#p-logo-del"); await page.click("#project-save"); await page.waitForSelector('.projects a[href*="/my-site/"] .tile.letters'); check("logo: removed again", true);
  await press(); await press();
}

// the whole app in Greek: one button that shows the language you would go to
{
  const btn = page.locator(".side .lang-btn");
  await page.goto(BASE + "/#/my-site/board"); await page.reload(); await page.waitForSelector(".col");
  if (!(await btn.isVisible())) await page.click("#menu-btn");
  check("language: in English the button says ΕΛ", (await btn.textContent()) === "ΕΛ");
  await btn.click(); await page.waitForFunction(() => document.documentElement.lang === "el" && document.querySelector(".col"));
  check("language: in Greek it says EN", (await btn.textContent()) === "EN");
  // English that may stay: names, terms shared with Claude, and what people wrote themselves (left out by selector)
  const OK = /\b(instructions for ai|densho|claude|code|chat|desktop|app|kappa|yashi|task|tasks|project|projects|board|list|graph|rules|handoff|activity|decisions?|to|do|waiting|doing|blocked|closed|done|dropped|base|instructions|premade|for|the|theme|themes|deadline|markdown|tags|slug|id|critical|path|flow|cloud|markdown|github|esc|ctrl|en|settings|repo|commit|link|links|merge|branch|pull|request|readme|release|site|main|backup|server|tokens?|private|get_context|list_projects|propose_rule_change|mcp|md|wcag|aa|json|rrggbb|kb|deleted|file|restore|softimage|xsi|editor|logo|edit|my|svg|png|webp|jpg)\b/gi;
  const left = () => page.evaluate(() => {
    const skip = "script, style, svg, pre, code, .logo-mark, #projects, #title, .card-t > div:first-child, .card-t .meta .chip:not(.due):not(.wait):not(.prio), .prose, .gn-t, .gi-t, .gn .gn-id, .rc, .rc-old, .decision, .feed .text, .feed a, .feed li > div, table.tasks td, #task-notes, #th-base, .th-use, .kd, #help-guide, #help-about, .rv-title, .lang-btn, .tile, option";
    const out = [];
    const w = document.createTreeWalker(document.querySelector("dialog[open]") ?? document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement; if (e && !e.closest(skip) && e.checkVisibility()) out.push(n.data.trim()); }
    for (const e of (document.querySelector("dialog[open]") ?? document.body).querySelectorAll("[placeholder],[title],[aria-label]")) if (!e.closest(skip) && e.checkVisibility()) for (const a of ["placeholder", "title", "aria-label"]) if (e.getAttribute(a)) out.push(e.getAttribute(a));
    return out;
  }).then((l) => [...new Set(l)].filter((x) => /[A-Za-z]{2,}/.test(x.replace(OK, "").replace(/https?:\S+|[\w-]*\d[\w-]*|~?\/?[\w./-]*\.\w+|my-site|v\d+/g, "")) && !/[Α-Ωα-ωά-ώ]/.test(x) && !/^(theme: |#\d+ |my.site$|side quest$|Enter$)/.test(x)));
  const says = async (where) => { const l = await left(); check(`Greek: ${where} ${l.length ? JSON.stringify(l) : ""}`, !l.length); };
  for (const v of ["board", "list", "graph", "rules", "handoff", "activity", "decisions"]) { await page.goto(BASE + `/#/my-site/${v}`); await page.waitForTimeout(500); if (v === "rules") await page.click(".pm > summary"); await says(v); await page.screenshot({ path: `${out}/el-${v}.png` }); }
  check("Greek: the base rules too", (await page.goto(BASE + "/#/my-site/rules"), await page.waitForSelector(".br-list"), (await page.textContent(".br-list")).includes("Μη μαντεύεις")));
  for (const [where, open] of [["new task", () => page.click("#new-task")], ["search", () => page.click("#search-btn")], ["edit project", () => page.click("#edit-project")], ["groups", () => page.click("#groups-btn")], ["theme editor", () => page.click("#themer-btn")], ["help: keys", () => page.keyboard.press("?")], ["commands", () => page.keyboard.press("/")]]) {
    await open(); await page.waitForTimeout(300); await says(where); await page.screenshot({ path: `${out}/el-${where.replace(/\W+/g, "-")}.png` }); await page.keyboard.press("Escape"); await page.waitForTimeout(150);
  }
  await page.click("#edit-project"); await page.fill("#p-name", " "); await page.click("#project-save"); await page.waitForTimeout(300);
  check("Greek: a server message too", (await page.textContent("#project-err")).includes("κενό"), await page.textContent("#project-err")); await page.keyboard.press("Escape");
  const c2 = await browser.newContext({ locale: "en-US" }); const p2 = await c2.newPage(); await p2.goto(BASE + "/"); await p2.fill("#login-pw", process.env.DENSHO_TEST_PASSWORD ?? "test-password-123"); await p2.keyboard.press("Enter");
  await p2.waitForFunction(() => document.documentElement.lang === "el" && document.querySelector(".col")); check("language: another device follows", true); await c2.close();
  await page.goto(BASE + "/#/my-site/board"); await page.waitForSelector(".col");
  await btn.click(); await page.waitForFunction(() => document.documentElement.lang === "en" && document.querySelector(".col")); check("language: and back to English", (await btn.textContent()) === "ΕΛ");
}

check("no console / CSP errors", consoleErr.length === 0, consoleErr.join(" | "));
await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED:\n- ${fails.join("\n- ")}` : "\nall passed");
