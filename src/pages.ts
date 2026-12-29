// Server-rendered pages. No inline scripts or styles (strict CSP); CSS lives at /static/densho.css.
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);

// Greek when the app is in Greek (or, before anybody chose, when the browser is)
const EL: Record<string, string> = {
  "Authorize": "Άδεια", "Grant access": "Άδεια πρόσβασης", "wants to read and write your densho.": "ζητάει να διαβάζει και να γράφει στο densho σου.",
  "After approval you go back to": "Μετά την έγκριση επιστρέφεις στο", "If you did not just start this from Claude, press Deny.": "Αν δεν το ξεκίνησες μόλις τώρα από τον Claude, πάτα Όχι.",
  "Password": "Κωδικός", "Approve": "Εγκρίνω", "Deny": "Όχι", "Wrong password": "Λάθος κωδικός",
  "Unknown client": "Άγνωστη εφαρμογή", "This client is not registered with densho.": "Αυτή η εφαρμογή δεν είναι δηλωμένη στο densho.",
  "Bad redirect": "Λάθος επιστροφή", "redirect_uri does not match the registered client.": "Το redirect_uri δεν ταιριάζει με την εφαρμογή που δηλώθηκε.",
  "Expired": "Έληξε", "This sign-in request expired. Start again from Claude.": "Αυτό το αίτημα εισόδου έληξε. Ξεκίνα ξανά από τον Claude.",
  "Slow down": "Λίγο πιο αργά", "Too many failed attempts. Try again in 15 minutes.": "Πολλές λάθος προσπάθειες. Δοκίμασε ξανά σε 15 λεπτά.",
};
export type Lang = "en" | "el";
const tr = (l: Lang, s: string) => (l === "el" ? EL[s] ?? s : s);

const shell = (l: Lang, title: string, inner: string) => `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)} · densho</title>
<link rel="stylesheet" href="/static/densho.css">
</head><body><main class="card">
<header><span class="kanji">伝書</span><span class="name">densho</span></header>
${inner}
</main></body></html>`;

export function loginPage(l: Lang, o: { id: string; clientName: string; redirectHost: string; error?: string }) {
  const _ = (s: string) => tr(l, s);
  return shell(l, _("Authorize"), `
<h1>${_("Grant access")}</h1>
<p class="who"><b>${esc(o.clientName)}</b> ${_("wants to read and write your densho.")}</p>
<p class="dest">${_("After approval you go back to")} <code>${esc(o.redirectHost)}</code>.
${_("If you did not just start this from Claude, press Deny.")}</p>
${o.error ? `<p class="err" role="alert">${esc(_(o.error))}</p>` : ""}
<form method="post" action="/authorize">
  <input type="hidden" name="req" value="${esc(o.id)}">
  <label for="pw">${_("Password")}</label>
  <input id="pw" name="password" type="password" autocomplete="current-password" autofocus>
  <div class="row">
    <button name="action" value="approve" type="submit">${_("Approve")}</button>
    <button name="action" value="deny" type="submit" class="ghost" formnovalidate>${_("Deny")}</button>
  </div>
</form>`);
}

export const messagePage = (l: Lang, title: string, text: string) =>
  shell(l, tr(l, title), `<h1>${esc(tr(l, title))}</h1><p>${esc(tr(l, text))}</p>`);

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
