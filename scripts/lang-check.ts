// Every text of the app exists in Greek too. Fails when one is missing, no longer used, or written without _( ).
// Usage: bun run scripts/lang-check.ts [--list]
// @ts-ignore plain JavaScript of the app
import { EL as el, EL_MSG as elMsg } from "../ui/lang-el.js";
import { readFileSync, readdirSync } from "node:fs";

const EL: Record<string, string> = el, EL_MSG: Record<string, string> = elMsg;
const root = `${import.meta.dir}/..`, read = (f: string) => readFileSync(`${root}/${f}`, "utf8");
// the same in both languages: names, and the words Claude and the person share (task states, views, the rule sections)
const SAME = new Set(["densho", "to do", "doing", "blocked", "done", "dropped", "Tags", "Slug", "my-site", "Enter", "h j k l", "Instructions", "Premade"]);
const OK = new Set<string>(["Claude Code", "Claude Desktop", " · critical path", "Change to English", "tailscale serve: ok\\n${r.serve.out}", "Bearer ${hostToken.token}"]);
const used = new Map<string, string>(), loose: string[] = [];
const unq = (s: string) => JSON.parse(`"${s.replace(/\\'/g, "'").replace(/(?<!\\)"/g, '\\"')}"`) as string;

/** _`…`: the text between the ${ }, which become {0}, {1}… */
function template(src: string, at: number): [string, number] {
  let out = "", n = 0, i = at;
  while (src[i] !== "`") {
    if (src[i] === "$" && src[i + 1] === "{") {
      let depth = 1; i += 2;
      while (depth) {
        if (src[i] === "`") i = template(src, i + 1)[1]; else if (src[i] === '"') { i++; while (src[i] !== '"') i += src[i] === "\\" ? 2 : 1; }
        else if (src[i] === "{") depth++; else if (src[i] === "}") depth--;
        i++;
      }
      out += `{${n++}}`;
    } else { if (src[i] === "\\") { out += src[i + 1] === "n" ? "\n" : src[i + 1]; i += 2; } else out += src[i++]; }
  }
  return [out, i];
}
const files = readdirSync(`${root}/ui`).filter((f) => f.endsWith(".js") && !["i18n.js", "lang-el.js", "help.js", "sw.js", "md.js"].includes(f));
for (const f of files) {
  const src = read(`ui/${f}`);
  for (const m of src.matchAll(/\b_\(("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) used.set(unq(m[1]!.slice(1, -1)), f);
  for (const m of src.matchAll(/\b_n\([^"]*?"((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"/g)) { used.set(unq(m[1]!), f); used.set(unq(m[2]!), f); }
  for (const m of src.matchAll(/\bn\("\w+", "(\{0\}[^"]*)", "(\{0\}[^"]*)"\)/g)) { used.set(m[1]!, f); used.set(m[2]!, f); }
  for (const m of src.matchAll(/\b_`/g)) used.set(template(src, m.index + 2)[0], f);
  // words for people in the places where they reach the screen, without _( )
  src.split("\n").forEach((raw, i) => {
    const l = raw.replace(/\bclass: (?:"[^"]*"|`(?:[^`$]|\$\{(?:[^{}`]|`[^`]*`)*\})*`)/g, "class: 0");
    if (/^\s*(\/\/|\*)|UPDATE_TEXT|^\s+(en|el): \{ label|^\s+"[a-z-]+": \{ name:/.test(l)) return;
    for (const m of l.matchAll(/(?:\}, |\btitle: |placeholder: |"aria-label": |toast\(|note\(|textContent = |confirm\(|[?:] )(["`])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
      const t = m[2]!.replace(/\$\{[^}]*\}/g, "");
      if (/[a-z]{3,} [a-z]{2,}|^[A-Z][a-z]{2,}/.test(t) && !OK.has(m[2]!) && !m[2]!.includes("${_")) loose.push(`${f}:${i + 1}: ${m[2]}`);
    }
  });
}
for (const k of ["note", "task", "session", "handoff", "rules", "rule asked", "decision", "e.g. 2"]) used.set(k, "feed, list");
const html = read("ui/index.html").replace(/<svg.*?<\/svg>|<head>.*?<\/head>|<!--.*?-->/gs, "");
for (const m of html.matchAll(/>([^<>]+)</g)) { const t = m[1]!.trim().replace(/&amp;/g, "&"); if (/[A-Za-z]{2}/.test(t)) used.set(t, "index.html"); }
for (const m of html.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)) if (/[A-Za-z]{2}/.test(m[1]!)) used.set(m[1]!, "index.html");

const missing = [...used].filter(([k]) => !(k in EL) && !SAME.has(k)), unusedKeys = Object.keys(EL).filter((k) => !used.has(k));
const holes = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();
const broken = [...Object.entries(EL), ...Object.entries(EL_MSG)].filter(([k, v]) => holes(k) !== holes(v as string)).map(([k]) => k);
// messages: each one must still be written somewhere on the server
const server = readdirSync(`${root}/src`).filter((f) => f.endsWith(".ts")).map((f) => read(`src/${f}`)).join("\n");
const gone = Object.keys(EL_MSG).filter((k) => !k.split(/\{\d\}/).every((part) => part.length < 4 || server.includes(part)));
if (process.argv.includes("--list")) for (const [k, f] of missing) console.log(JSON.stringify(k) + "  // " + f);
const say = (what: string, list: string[]) => { if (list.length) console.log(`FAIL ${what}:\n${list.map((x) => `  ${x}`).join("\n")}`); return list.length; };
const bad = say("no Greek text (ui/lang-el.js)", missing.map(([k, f]) => `${f}: ${k}`)) + say("Greek text nobody uses", unusedKeys) + say("other {0} {1} in the Greek text", broken) + say("server message that no longer exists", gone) + say("text without _( )", loose);
console.log(bad ? `\n${bad} FAILED` : `ok   ${used.size} texts, all in Greek`); process.exit(bad ? 1 : 0);
