// Rules view: what waits for an answer first, then the rules, their versions and the earlier answers.
// A proposed change is written to be judged on its own: where it is, now / after, why, for, against, what a "no" means.

// Word by word difference of two texts: [kind, text][] with kind "same" | "del" | "ins". null when too long to be useful.
export function wordDiff(a, b) {
  const cut = (s) => s.match(/\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu) ?? []; const A = cut(a), B = cut(b);
  if (!A.length || !B.length || A.length * B.length > 1_000_000) return null;
  const w = B.length + 1, L = new Uint32Array((A.length + 1) * w);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--)
    L[i * w + j] = A[i] === B[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const out = [];
  const put = (k, t) => { const last = out[out.length - 1]; last?.[0] === k ? (last[1] += t) : out.push([k, t]); };
  let i = 0, j = 0, same = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { if (A[i].trim()) same++; put("same", A[i]); i++; j++; }
    else if (j >= B.length || (i < A.length && L[(i + 1) * w + j] >= L[i * w + j + 1])) put("del", A[i++]);
    else put("ins", B[j++]);
  }
  const words = (x) => x.filter((t) => t.trim()).length;
  return same * 3 < Math.min(words(A), words(B)) ? null : out; // almost nothing in common: marks would only confuse
}

export const instructionsFor = (slug) => `This project's rules and current state live in densho (MCP server "densho"), project: ${slug}

Before any work, call densho get_context for "${slug}". Follow its rules, then its handoff, decisions and tasks. If these instructions or older documents disagree with densho, densho wins; tell me about the conflict.

Stop and ask me before you go on if:
- densho is not connected or does not answer
- the project is not there
- densho says nothing about what you are about to do, and a wrong guess would be hard to undo

Never fill the gap from memory or old documents without telling me.

When a rule is missing, wrong or outdated, call propose_rule_change and explain it to me here too: what it says now, what it would say, why, what is good and what is bad about it. Record decisions, tasks and the handoff in densho in the same session.`;

export function renderRules({ data, project, state, h, md, api, ago, srcName, toast, refresh, rerender }) {
  const slug = project.slug, cur = data.rules;
  const enc = encodeURIComponent(slug);

  const texts = (c) => {
    const d = c.kind === "change" ? wordDiff(c.before, c.after) : null;
    const side = (drop, tag, full) => h("div", { class: "rc-text" }, d ? d.filter(([k]) => k !== drop).map(([k, t]) => (k === "same" ? t : h(tag, {}, t))) : full);
    return h("div", { class: "rc-sides" },
      h("section", { class: "rc-side now" }, h("h4", {}, "Now it says"), c.before ? side("ins", "del", c.before) : h("div", { class: "rc-text none" }, "nothing: there is no such rule yet")),
      h("section", { class: "rc-side then" }, h("h4", {}, "It will say"), c.after ? side("del", "ins", c.after) : h("div", { class: "rc-text none" }, "nothing: the rule goes away")));
  };
  const reasons = (c) => [
    h("section", { class: "rc-part" }, h("h4", {}, "Why"), h("p", {}, c.why)),
    h("div", { class: "rc-sides" },
      h("section", { class: "rc-part pro" }, h("h4", {}, "What gets better"), h("ul", {}, c.pros.map((x) => h("li", {}, x)))),
      h("section", { class: "rc-part con" }, h("h4", {}, "What gets worse"), h("ul", {}, c.cons.map((x) => h("li", {}, x))))),
  ];

  const pending = (c, i) => {
    const err = h("p", { class: "err", role: "alert" });
    const send = async (answer, text = "") => {
      try {
        const r = await api(`/rule-changes/${c.id}`, { method: "POST", body: { answer, text } });
        toast(r.accepted ? `accepted · rules v${r.version}` : r.rejected ? "refused · the rules stay as they are" : "question saved · Claude sees it next time it opens the project");
        box.querySelector(".rc-reply")?.remove();
        await refresh();
      } catch (e) { err.textContent = e.message; }
    };
    const slot = h("div", {});
    const reply = (kind) => {
      const ta = h("textarea", { rows: "3", "aria-label": kind === "ask" ? "Your question" : "Why not", placeholder: kind === "ask" ? "what you want to know before you decide" : "why not (optional): Claude reads it and won't ask the same again" });
      ta.value = kind === "ask" ? c.question ?? "" : "";
      slot.replaceChildren(h("div", { class: "rc-reply" }, ta, h("div", { class: "dlg-actions" },
        h("button", { type: "button", class: "primary", onclick: () => send(kind, ta.value) }, kind === "ask" ? "Send question" : "Refuse the change"),
        h("button", { type: "button", class: "ghost", onclick: () => slot.replaceChildren() }, "Back"))));
      ta.focus();
    };
    const box = h("article", { class: "rc", "data-id": c.id },
      h("div", { class: "rc-top" }, h("span", { class: "rc-project" }, project.name), h("span", { class: "rc-meta" }, `${srcName(c.source)} · ${ago(c.created_at)}${data.pending.length > 1 ? ` · ${i + 1} of ${data.pending.length}` : ""}`)),
      h("h3", { class: "rc-title" }, c.title),
      h("section", { class: "rc-part" }, h("h4", {}, "Where we are"), h("p", {}, c.context)),
      texts(c), ...reasons(c),
      h("section", { class: "rc-part" }, h("h4", {}, "If you say no"), h("p", {}, c.if_rejected)),
      c.question ? h("p", { class: "rc-asked" }, `You asked: ${c.question}`) : null,
      c.outdated ? h("p", { class: "rc-asked" }, "The rules have changed since this was written, so it no longer fits. Refuse it, or ask Claude to propose it again.") : null,
      err,
      h("div", { class: "rc-acts" },
        h("button", { type: "button", class: "primary", disabled: c.outdated || null, onclick: () => send("accept") }, "Accept the change"),
        h("button", { type: "button", onclick: () => reply("reject") }, "No, keep it as it is"),
        h("button", { type: "button", onclick: () => reply("ask") }, "Ask first")),
      slot);
    return box;
  };

  const showing = state.rulesVersion ?? cur;
  let main;
  if (state.rulesEdit) {
    const ta = h("textarea", { "aria-label": "Rules markdown" });
    ta.value = state.rulesDraft ?? cur?.body ?? "";
    const base = state.rulesDraft ? state.rulesDraftBase : cur?.version ?? 0;
    const err = h("p", { class: "err", role: "alert" });
    const done = () => { state.rulesEdit = false; state.rulesDraft = null; state.rulesVersion = null; };
    const save = async () => {
      try { const r = await api(`/rules/${enc}`, { method: "PUT", body: { body: ta.value, expected_version: base } }); done(); toast(`rules v${r.version} saved`); await refresh(); }
      catch (e) { err.textContent = e.message; }
    };
    ta.addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); save(); } });
    main = [h("div", { class: "handoff-bar" }, h("span", { class: "grow" }, `editing v${base} → v${base + 1}  ·  Ctrl+S saves`),
      h("button", { type: "button", class: "primary", onclick: save }, "Save"), h("button", { type: "button", class: "ghost", onclick: () => { done(); rerender(); } }, "Cancel")), ta, err];
    setTimeout(() => ta.focus(), 0);
  } else {
    const old = showing && showing.version !== cur?.version;
    main = [
      h("div", { class: "handoff-bar" },
        h("span", { class: "grow" }, showing ? `rules v${showing.version} · ${srcName(showing.source)} · ${ago(showing.created_at)}${old ? "  (old version, not in force)" : ""}` : "no rules yet"),
        old ? h("button", { type: "button", onclick: () => { state.rulesDraft = showing.body; state.rulesDraftBase = cur.version; state.rulesEdit = true; rerender(); } }, "Bring this back…") : null,
        h("button", { type: "button", title: "e", onclick: () => { state.rulesDraft = null; state.rulesEdit = true; state.rulesVersion = null; rerender(); } }, cur ? "Edit" : "Write")),
      showing?.body ? h("article", { class: "prose", html: md(showing.body) })
        : h("p", { class: "rules-empty" }, "Rules are what Claude must always follow in this project: how to work, what never to touch, what to ask first. Write them here, or ask Claude: “read this project's instructions and documents and propose its rules in densho”. Claude proposes, you accept."),
    ];
  }

  const hist = h("aside", { class: "hist" }, h("h3", {}, "versions"), data.versions.map((v) => h("button", { type: "button", "aria-current": (showing?.version === v.version) ? "true" : null, onclick: async () => {
    if (state.rulesEdit) return;
    state.rulesVersion = v.version === cur?.version ? null : await api(`/rules/${enc}/${v.version}`); rerender();
  } }, `v${v.version} · ${srcName(v.source)} · ${ago(v.created_at)}`, v.title ? h("span", { class: "rv-title" }, v.title) : null)));

  const text = instructionsFor(slug);
  const pre = h("pre", { class: "ins-text", tabindex: "0" }, text);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast("copied · paste it in the Claude Project's instructions"); }
    catch { const r = document.createRange(); r.selectNodeContents(pre); getSelection().removeAllRanges(); getSelection().addRange(r); toast("selected · press Ctrl+C to copy"); }
  };
  return h("div", { class: "rules" },
    data.pending.length ? h("section", { class: "rc-list", "aria-label": "Waiting for your answer" }, data.pending.map(pending)) : null,
    h("div", { class: "handoff" }, h("div", {}, main), hist),
    data.answered.length ? h("details", { class: "rc-old" }, h("summary", {}, `earlier answers (${data.answered.length})`),
      data.answered.map((c) => h("details", { class: "rc-done" },
        h("summary", {}, h("span", { class: `rc-st ${c.status}` }, c.status === "accepted" ? `accepted · v${c.version}` : "refused"), ` ${c.title} `, h("span", { class: "rc-meta" }, ago(c.decided_at))),
        texts(c), reasons(c), c.answer ? h("p", { class: "rc-asked" }, `You said: ${c.answer}`) : null))) : null,
    h("details", { class: "rc-old ins" }, h("summary", {}, "instructions for the Claude Project"),
      h("p", { class: "ins-hint" }, "Paste this once in the Claude Project's instructions (and in CLAUDE.md if the repo has one). It only points here, so it never gets old: the rules themselves live on this page."),
      h("p", { class: "ins-warn" }, h("b", {}, "Does the Project already have instructions? Don't delete them yet. "), "First write in a chat there: “Read this project's instructions and propose its rules in densho.” Answer the proposals here, check that nothing is missing, keep a copy of the old text, and only then paste this in its place."),
      h("div", { class: "dlg-actions" }, h("button", { type: "button", class: "primary", onclick: copy }, "Copy")), pre));
}
