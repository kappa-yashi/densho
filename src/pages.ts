// Server-rendered pages. No inline scripts or styles (strict CSP); CSS lives at /static/densho.css.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

const shell = (title: string, inner: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · densho</title>
<link rel="stylesheet" href="/static/densho.css">
</head><body><main class="card">
<header><span class="kanji">伝書</span><span class="name">densho</span></header>
${inner}
</main></body></html>`;

export function loginPage(o: { id: string; clientName: string; redirectHost: string; error?: string }) {
  return shell("Authorize", `
<h1>Grant access</h1>
<p class="who"><b>${esc(o.clientName)}</b> wants to read and write your densho.</p>
<p class="dest">After approval you go back to <code>${esc(o.redirectHost)}</code>.
If you did not just start this from Claude, press Deny.</p>
${o.error ? `<p class="err" role="alert">${esc(o.error)}</p>` : ""}
<form method="post" action="/authorize">
  <input type="hidden" name="req" value="${esc(o.id)}">
  <label for="pw">Password</label>
  <input id="pw" name="password" type="password" autocomplete="current-password" autofocus>
  <div class="row">
    <button name="action" value="approve" type="submit">Approve</button>
    <button name="action" value="deny" type="submit" class="ghost" formnovalidate>Deny</button>
  </div>
</form>`);
}

export const messagePage = (title: string, text: string) =>
  shell(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>`);

export const CSS = `:root{color-scheme:dark;--bg:#0b0d0c;--fg:#d7e0d9;--dim:#7d8a81;--acc:#7fe3a6;--err:#ff6b6b;--line:#1f2622}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 ui-monospace,"JetBrains Mono",Menlo,Consolas,monospace;padding:1rem}
.card{width:100%;max-width:26rem;border:1px solid var(--line);padding:1.5rem;background:#0f1211}
header{display:flex;gap:.6rem;align-items:baseline;margin-bottom:1rem;color:var(--acc)}
.kanji{font-size:1.6rem}.name{letter-spacing:.2em;text-transform:uppercase;font-size:.9rem}
h1{font-size:1.15rem;margin:.2rem 0 .8rem}p{margin:.5rem 0}.dest{color:var(--dim);font-size:.9rem}
code{color:var(--acc)}.err{color:var(--err)}
label{display:block;margin-top:1rem;font-size:.9rem;color:var(--dim)}
input[type=password]{width:100%;margin-top:.3rem;padding:.6rem;background:#070908;border:1px solid var(--line);color:var(--fg);font:inherit}
input:focus-visible,button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.row{display:flex;gap:.6rem;margin-top:1rem}
button{flex:1;padding:.65rem;font:inherit;cursor:pointer;background:var(--acc);color:#06120b;border:1px solid var(--acc)}
button.ghost{background:transparent;color:var(--fg);border-color:var(--line)}`;
