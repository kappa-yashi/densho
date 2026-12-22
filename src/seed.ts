// Idempotent import of starter data: re-running only adds what is missing.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { db } from "./db";
import * as S from "./store";

type SeedTask = { key: string; title: string; body?: string; priority?: number; tags?: string[]; status?: S.Status; depends?: string[]; due?: string };
type SeedProject = {
  slug: string; name: string; description?: string; group?: string; handoff?: string;
  decisions?: { title: string; body?: string }[]; tasks?: SeedTask[];
};

export function importSeed(file: string) {
  const seed = JSON.parse(readFileSync(file, "utf8")) as { projects: SeedProject[] };
  const base = dirname(file);
  return importSeedData(seed, (name) => { const path = join(base, name); return existsSync(path) ? readFileSync(path, "utf8") : null; });
}

// the same, from data already in memory (the desktop program's built-in sample)
export function importSeedData(seed: { projects: SeedProject[] }, readHandoff: (name: string) => string | null) {
  const report: string[] = [];

  db.transaction(() => {
    for (const p of seed.projects) {
      const exists = db.query("SELECT 1 FROM projects WHERE slug = ?").get(p.slug);
      if (!exists) { S.createProject(p.slug, p.name, p.description ?? "", p.group ?? ""); report.push(`+ project ${p.slug}`); }
      else if (p.group && !(db.query("SELECT grp FROM projects WHERE slug = ?").get(p.slug) as any)?.grp) { S.updateProject(p.slug, { group: p.group }); report.push(`  ~ ${p.slug} group ${p.group}`); }

      if (p.handoff && !S.getHandoff(p.slug)) {
        const text = readHandoff(p.handoff);
        if (text != null) { S.writeHandoff(p.slug, text, "chat", 0); report.push(`  + handoff`); }
      }

      for (const d of p.decisions ?? []) {
        if (!db.query("SELECT 1 FROM decisions WHERE project = ? AND title = ?").get(p.slug, d.title)) {
          S.addDecision(p.slug, d.title, d.body ?? "", "chat");
          report.push(`  + decision: ${d.title}`);
        }
      }

      // first pass: create tasks (or find existing by title), second pass: wire dependencies
      const ids = new Map<string, number>();
      const fresh = new Set<string>();
      for (const t of p.tasks ?? []) {
        const row = db.query("SELECT id FROM tasks WHERE project = ? AND title = ?").get(p.slug, t.title) as { id: number } | null;
        if (row) { ids.set(t.key, row.id); continue; }
        const created = S.createTask({ project: p.slug, title: t.title, body: t.body, priority: t.priority, tags: t.tags, status: t.status, due_date: t.due, source: "chat" });
        ids.set(t.key, created.id);
        fresh.add(t.key);
        report.push(`  + task #${created.id} ${t.title}`);
      }
      for (const t of p.tasks ?? []) {
        if (!fresh.has(t.key) || !t.depends?.length) continue;
        const deps = t.depends.map((k) => {
          const id = ids.get(k);
          if (!id) throw new Error(`${p.slug}: task "${t.key}" depends on unknown key "${k}"`);
          return id;
        });
        S.updateTask({ id: ids.get(t.key)!, depends_on: deps, source: "chat" });
      }
    }
  })();
  return report;
}
