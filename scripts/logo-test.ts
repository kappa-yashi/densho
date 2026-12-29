// Checks that a stored logo is only pixels, whatever is sent. Usage: bun run scripts/logo-test.ts
import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { crc32, deflateSync } from "node:zlib";
process.env.DENSHO_DB = join(mkdtempSync(join(tmpdir(), "densho-logo-")), "t.db"); process.env.DENSHO_PUBLIC_URL = "http://localhost:8080"; process.env.DENSHO_PASSWORD_HASH = "x";
const { cleanPng } = await import("../src/logo");
let fails = 0; const check = (n: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}`); if (!ok) fails++; };
const no = (n: string, b: Buffer) => check(n, (() => { try { cleanPng(b); return false; } catch { return true; } })());
const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const SIG = Buffer.from("89504e470d0a1a0a", "hex");
const head = (w: number, h: number, type = 6) => { const b = Buffer.alloc(13); b.writeUInt32BE(w, 0); b.writeUInt32BE(h, 4); b[8] = 8; b[9] = type; return chunk("IHDR", b); };
const px = (w: number, h: number) => chunk("IDAT", deflateSync(Buffer.alloc(h * (1 + w * 4)))), end = chunk("IEND", Buffer.alloc(0));
const good = Buffer.concat([SIG, head(8, 8), px(8, 8), end]);
check("a plain picture stays as it is", cleanPng(good).equals(good));
const evil = Buffer.from("<script>alert(1)</script>");
const out = cleanPng(Buffer.concat([SIG, head(8, 8), chunk("tEXt", evil), chunk("eXIf", evil), px(8, 8), end, evil]));
check("text, metadata and anything after the end are gone", out.equals(good) && !out.includes("script"));
no("an SVG is refused", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>")); no("a file that only starts like a PNG", Buffer.concat([SIG, evil])); no("a broken checksum", Buffer.from(good.map((x, i) => (i === 20 ? x ^ 1 : x))));
no("too large", Buffer.concat([SIG, head(5000, 5000), px(8, 8), end])); no("pixels that don't match the size", Buffer.concat([SIG, head(64, 64), px(8, 8), end]));
no("a picture that unpacks to far more than its size", Buffer.concat([SIG, head(8, 8), chunk("IDAT", deflateSync(Buffer.alloc(50_000_000))), end])); no("cut in the middle", good.subarray(0, good.length - 6)); no("empty", Buffer.alloc(0));
console.log(fails ? `\n${fails} FAILED` : "\nall passed"); process.exit(fails ? 1 : 0);
