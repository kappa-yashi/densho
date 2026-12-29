// Checks the "new version" notice against a made-up GitHub. Usage: bun run scripts/update-test.ts
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let answer: () => Response = () => new Response("", { status: 500 }), asked = 0, sent = "";
const gh = Bun.serve({ port: 0, fetch: (q) => { asked++; sent = q.url + [...q.headers.keys()].sort(); return answer(); } });
process.env.DENSHO_UPDATE_API = `http://localhost:${gh.port}/latest`;
process.env.DENSHO_DB = join(mkdtempSync(join(tmpdir(), "densho-update-")), "t.db");
process.env.DENSHO_PUBLIC_URL = "http://localhost:8080"; process.env.DENSHO_PASSWORD_HASH = "x";
const U = await import("../src/update"); const { config } = await import("../src/config"); const { db } = await import("../src/db");

let fails = 0;
const check = (name: string, ok: boolean, extra: unknown = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : " " + JSON.stringify(extra)}`); if (!ok) fails++; };
const tag = (t: unknown) => () => Response.json({ tag_name: t, html_url: "https://evil.example/" });
const [x, y, z] = config.version.split(".").map(Number) as [number, number, number];

check("compares numbers, not letters", U.newer("0.10.0", "0.9.9") && !U.newer("0.7.2", "0.7.2") && !U.newer("0.6.9", "0.7.0") && U.newer("1.0.0", "0.99.99"));
check("before the first check: quiet", !U.status().newer && U.status().checked_at === null);
let s = await U.check(); check("GitHub down: no notice, marked failed", !s.newer && s.failed);
answer = tag(`v${x}.${y}.${z + 1}`); const n = asked;
await U.check(); check("asks once a day", asked === n);
s = await U.check(true); check("a newer version shows", s.newer && s.latest === `${x}.${y}.${z + 1}` && !s.failed, s);
check("the link is ours, not from the answer", s.url === `https://github.com/kappa-yashi/densho/releases/tag/v${x}.${y}.${z + 1}`, s.url);
check("the request carries only ordinary headers", !/version|project|cookie|authorization/i.test(sent), sent);
answer = tag("<script>alert(1)</script>"); s = await U.check(true); check("a strange answer is ignored", s.latest === `${x}.${y}.${z + 1}` && s.failed, s);
answer = tag(`v${config.version}`); s = await U.check(true); check("same version: no notice", !s.newer && !s.failed);
answer = tag("v0.0.1"); s = await U.check(true); check("older version: no notice", !s.newer);
answer = tag("v99.0.0"); U.setOn(false); const m = asked;
check("switched off: refuses a manual check", await U.check(true).then(() => false, () => true));
await U.check(); check("switched off: asks nobody", asked === m && !U.status().newer);
U.setOn(true); db.query("UPDATE settings SET value = json_set(value, '$.tried', json_extract(value, '$.tried') - 90000) WHERE key = 'update-check'").run();
s = await U.check(); check("on again, a day later: asks", asked === m + 1 && s.newer);
gh.stop(true);
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
