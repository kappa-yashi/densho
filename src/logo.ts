// A project's logo for the side panel. Only a small PNG is ever stored. The app draws whatever the person picks (SVG too)
// on a canvas and sends the pixels; here the file is taken apart and built again from its picture data alone, so nothing
// else gets in: no SVG, no scripts, no metadata, no text chunks, nothing after the end of the picture.
import { crc32, inflateSync } from "node:zlib";
import { db } from "./db";
import { UserError, requireProject } from "./store";

const MAX_SIDE = 256, MAX_BYTES = 300_000;
const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const bad = () => new UserError("This is not a picture densho can use");

export function cleanPng(file: Buffer): Buffer {
  if (file.length > MAX_BYTES) throw new UserError("The logo is too big");
  if (!file.subarray(0, 8).equals(SIG)) throw bad();
  let at = 8, w = 0, h = 0, ended = false;
  const data: Buffer[] = [];
  let head: Buffer | null = null;
  while (at + 12 <= file.length && !ended) {
    const len = file.readUInt32BE(at), end = at + 12 + len;
    if (end > file.length) throw bad();
    const type = file.toString("latin1", at + 4, at + 8), body = file.subarray(at + 8, at + 8 + len);
    if (crc32(file.subarray(at + 4, at + 8 + len)) !== file.readUInt32BE(at + 8 + len)) throw bad();
    if (!head) {
      if (type !== "IHDR" || len !== 13) throw bad();
      w = body.readUInt32BE(0); h = body.readUInt32BE(4);
      // what a canvas writes: 8 bits per colour, RGBA or RGB, not interlaced
      if (!w || !h || w > MAX_SIDE || h > MAX_SIDE || body[8] !== 8 || (body[9] !== 6 && body[9] !== 2) || body[10] !== 0 || body[11] !== 0 || body[12] !== 0) throw bad();
      head = Buffer.from(body);
    } else if (type === "IDAT") data.push(body);
    else if (type === "IEND") ended = true;
    at = end; // every other chunk is left out
  }
  if (!head || !ended || !data.length) throw bad();
  const packed = Buffer.concat(data), row = 1 + w * (head[9] === 6 ? 4 : 3);
  let px: Buffer;
  try { px = inflateSync(packed, { maxOutputLength: h * row }); } catch { throw bad(); }
  if (px.length !== h * row) throw bad();
  for (let y = 0; y < h; y++) if (px[y * row]! > 4) throw bad();
  const chunk = (type: string, body: Buffer) => {
    const b = Buffer.alloc(12 + body.length);
    b.writeUInt32BE(body.length, 0); b.write(type, 4, "latin1"); body.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + body.length)), 8 + body.length);
    return b;
  };
  return Buffer.concat([SIG, chunk("IHDR", head), chunk("IDAT", packed), chunk("IEND", Buffer.alloc(0))]);
}

const BG = ["auto", "light", "dark", "none"];
/** png: base64, "" removes it, undefined leaves it. tone: how light its pixels are (0–1), null when it fills its square. */
export function setLogo(project: string, png: unknown, tone: unknown, bg: unknown) {
  requireProject(project);
  if (bg !== undefined && !BG.includes(bg as string)) throw new UserError("bg: auto, light, dark or none");
  if (png !== undefined) {
    if (typeof png !== "string" || png.length > MAX_BYTES * 1.4) throw new UserError("The logo is too big");
    if (png && !/^[A-Za-z0-9+/]+={0,2}$/.test(png)) throw bad();
    if (tone !== null && tone !== undefined && !(typeof tone === "number" && tone >= 0 && tone <= 1)) throw new UserError("tone: 0 to 1");
    const clean = png ? cleanPng(Buffer.from(png, "base64")).toString("base64") : "";
    db.query("UPDATE projects SET logo = ?, logo_tone = ? WHERE slug = ?").run(clean, clean ? ((tone as number) ?? null) : null, project);
  }
  if (bg !== undefined) db.query("UPDATE projects SET logo_bg = ? WHERE slug = ?").run(bg as string, project);
  return { project };
}
export function getLogo(project: string): Buffer | null {
  const r = db.query("SELECT logo FROM projects WHERE slug = ?").get(project) as { logo: string } | null;
  // cleaned on the way out too: a project may have come back from a file
  try { return r?.logo ? cleanPng(Buffer.from(r.logo, "base64")) : null; } catch { return null; }
}
/** What the side panel needs and an AI doesn't: the logos and how many tasks are past their own date. */
export function panel(today: string) {
  const rows = db.query(`SELECT slug, logo, logo_tone AS tone, logo_bg AS bg,
    (SELECT COUNT(*) FROM tasks t WHERE t.project = p.slug AND t.status IN ('todo','doing','blocked') AND t.due_date < ?) AS late FROM projects p`).all(today) as any[];
  return Object.fromEntries(rows.map((r) => [r.slug, { late: r.late, bg: r.bg, tone: r.tone, logo: r.logo ? Bun.hash(r.logo).toString(36) : null }]));
}
