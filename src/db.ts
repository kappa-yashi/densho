import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { config } from "./config";

// ":memory:" (tests, builds) has no folder; Bun on Windows throws EEXIST for mkdir(".")
if (config.dbPath !== ":memory:" && dirname(config.dbPath) !== ".") mkdirSync(dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath, { create: true, strict: true });
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");

// Ordered migrations. Never edit an applied one; append a new entry.
// An entry starting with "-- fk-off" rebuilds a table: it runs with foreign keys off (checked afterwards),
// so dropping the old table does not cascade into the rows that point at it.
const migrations: string[] = [
  `
  CREATE TABLE projects (
    slug        TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  INTEGER NOT NULL
  );
  CREATE TABLE tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    project     TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','blocked','done','dropped')),
    priority    INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 0 AND 3),
    tags        TEXT NOT NULL DEFAULT '[]',
    depends_on  TEXT NOT NULL DEFAULT '[]',
    source      TEXT NOT NULL DEFAULT 'me' CHECK (source IN ('chat','code','me')),
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    closed_at   INTEGER
  );
  CREATE INDEX tasks_project_status ON tasks(project, status);
  CREATE TABLE task_notes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id    INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    body       TEXT NOT NULL,
    source     TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE handoffs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project    TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    version    INTEGER NOT NULL,
    body       TEXT NOT NULL,
    source     TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE (project, version)
  );
  CREATE TABLE sessions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project    TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    source     TEXT NOT NULL,
    summary    TEXT NOT NULL,
    refs       TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_project ON sessions(project, created_at);
  CREATE TABLE decisions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project    TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    title      TEXT NOT NULL,
    body       TEXT NOT NULL DEFAULT '',
    source     TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE oauth_clients (
    client_id     TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    redirect_uris TEXT NOT NULL,
    created_at    INTEGER NOT NULL,
    last_used_at  INTEGER
  );
  CREATE TABLE oauth_codes (
    code_hash    TEXT PRIMARY KEY,
    client_id    TEXT NOT NULL,
    redirect_uri TEXT NOT NULL,
    challenge    TEXT NOT NULL,
    scope        TEXT NOT NULL,
    expires_at   INTEGER NOT NULL
  );
  CREATE TABLE oauth_tokens (
    token_hash TEXT PRIMARY KEY,
    kind       TEXT NOT NULL CHECK (kind IN ('access','refresh')),
    client_id  TEXT NOT NULL,
    scope      TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  `
  CREATE TABLE ui_sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    user_agent TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX task_notes_created ON task_notes(created_at);
  `,
  `
  -- group: the umbrella a project belongs to (e.g. the Claude app Project it lives in); '' = none
  ALTER TABLE projects ADD COLUMN grp TEXT NOT NULL DEFAULT '';
  `,
  `
  -- small app-wide settings shared by every device (custom themes, …): key → JSON
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL);
  `,
  `-- fk-off
  -- who wrote a task: "chat" (Claude chat), "code" (Claude Code), "me", or another AI tool by name (codex, cursor…)
  CREATE TABLE tasks_new (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    project     TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','blocked','done','dropped')),
    priority    INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 0 AND 3),
    tags        TEXT NOT NULL DEFAULT '[]',
    depends_on  TEXT NOT NULL DEFAULT '[]',
    source      TEXT NOT NULL DEFAULT 'me' CHECK (length(source) BETWEEN 2 AND 20 AND source NOT GLOB '*[^a-z0-9-]*'),
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL,
    closed_at   INTEGER
  );
  INSERT INTO tasks_new SELECT id, project, title, body, status, priority, tags, depends_on, source, created_at, updated_at, closed_at FROM tasks;
  DROP TABLE tasks;
  ALTER TABLE tasks_new RENAME TO tasks;
  CREATE INDEX tasks_project_status ON tasks(project, status);
  `,
  // 6: deadlines. A date only (YYYY-MM-DD), no time; null = none.
  `ALTER TABLE tasks ADD COLUMN due_date TEXT;`,
  // 7: a project's deadline, and how many work days a task takes (Claude's estimate), for the plan
  `ALTER TABLE projects ADD COLUMN due_date TEXT; ALTER TABLE tasks ADD COLUMN estimate_days REAL;`,
  // 8: which public holidays the plan skips ('' = from the time zone, 'GR', 'none') and the project's own days off
  `ALTER TABLE projects ADD COLUMN holidays TEXT NOT NULL DEFAULT ''; ALTER TABLE projects ADD COLUMN days_off TEXT NOT NULL DEFAULT '[]';`,
  // 9: a project's rules (versions) and the changes Claude proposes to them; only the person accepts one
  `CREATE TABLE rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE, version INTEGER NOT NULL,
    body TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE (project, version)
  );
  CREATE TABLE rule_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL REFERENCES projects(slug) ON UPDATE CASCADE,
    title TEXT NOT NULL, context TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, why TEXT NOT NULL, pros TEXT NOT NULL, cons TEXT NOT NULL,
    if_rejected TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','withdrawn')),
    question TEXT NOT NULL DEFAULT '', answer TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, decided_at INTEGER, version INTEGER
  );
  CREATE INDEX rule_changes_project ON rule_changes(project, status);`,
  // 10: rules without a foreign key (they were once also kept for "all projects")
  `CREATE TABLE rules_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, version INTEGER NOT NULL,
    body TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', source TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE (project, version)
  );
  INSERT INTO rules_new SELECT id, project, version, body, title, source, created_at FROM rules;
  DROP TABLE rules; ALTER TABLE rules_new RENAME TO rules;
  CREATE TABLE rule_changes_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL,
    title TEXT NOT NULL, context TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, why TEXT NOT NULL, pros TEXT NOT NULL, cons TEXT NOT NULL,
    if_rejected TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('pending','accepted','rejected','withdrawn')),
    question TEXT NOT NULL DEFAULT '', answer TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, decided_at INTEGER, version INTEGER
  );
  INSERT INTO rule_changes_new SELECT id, project, title, context, before, after, why, pros, cons, if_rejected, source, status, question, answer, created_at, decided_at, version FROM rule_changes;
  DROP TABLE rule_changes; ALTER TABLE rule_changes_new RENAME TO rule_changes;
  CREATE INDEX rule_changes_project ON rule_changes(project, status);`,
  // 11: per project: base rules switched off or reworded ({"off":[3],"text":{"4":"…"}}; {} = all on, as densho has them), and
  //     the person's own version of the text for the Claude Project ('' = densho's)
  `ALTER TABLE projects ADD COLUMN base_rules TEXT NOT NULL DEFAULT '{}'; ALTER TABLE projects ADD COLUMN instructions TEXT NOT NULL DEFAULT '';`,
  // 12: the premade rules a project has switched on, and its own wording of them
  `ALTER TABLE projects ADD COLUMN premade TEXT NOT NULL DEFAULT '{}';`,
  // 13: a project's logo (a small PNG, base64), how light it is, and the ground behind it
  `ALTER TABLE projects ADD COLUMN logo TEXT NOT NULL DEFAULT ''; ALTER TABLE projects ADD COLUMN logo_tone REAL; ALTER TABLE projects ADD COLUMN logo_bg TEXT NOT NULL DEFAULT 'auto';`,
];

db.exec("CREATE TABLE IF NOT EXISTS _migrations (n INTEGER PRIMARY KEY, at INTEGER NOT NULL)");
const applied = (db.query("SELECT COALESCE(MAX(n), 0) AS n FROM _migrations").get() as { n: number }).n;
for (let i = applied; i < migrations.length; i++) {
  const fkOff = migrations[i]!.trimStart().startsWith("-- fk-off");
  if (fkOff) db.exec("PRAGMA foreign_keys = OFF");
  try {
    db.transaction(() => {
      db.exec(migrations[i]!);
      if (fkOff) {
        const bad = db.query("PRAGMA foreign_key_check").all();
        if (bad.length) throw new Error(`migration ${i + 1}: foreign key check failed: ${JSON.stringify(bad).slice(0, 300)}`);
      }
      db.query("INSERT INTO _migrations (n, at) VALUES (?, ?)").run(i + 1, Date.now());
    })();
  } finally {
    if (fkOff) db.exec("PRAGMA foreign_keys = ON");
  }
}

export const now = () => Math.floor(Date.now() / 1000);
