export {};
// Admin helpers. Run inside the container: docker compose exec densho bun run cli <command>
const cmd = process.argv[2];

async function readSecret(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  for await (const line of console) return line.trim();
  return "";
}

switch (cmd) {
  case "hash-password": {
    const pw = await readSecret("New password (min 12 chars): ");
    if (pw.length < 12) { console.error("Too short."); process.exit(1); }
    const hash = await Bun.password.hash(pw, { algorithm: "argon2id" });
    console.log("\nPut this in .env as DENSHO_PASSWORD_HASH (keep the single quotes):");
    console.log(`DENSHO_PASSWORD_HASH='${hash}'`);
    break;
  }
  case "gen-token": {
    const tok = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const sha = new Bun.CryptoHasher("sha256").update(tok).digest("hex");
    console.log("Token for Claude Code (save it in your password manager, it is shown once):");
    console.log("DENSHO_TOKEN=" + tok);
    console.log("\nPut this in .env on the server:\nDENSHO_API_TOKEN_SHA256=" + sha);
    break;
  }
  case "revoke-all": {
    process.env.DENSHO_PUBLIC_URL ??= "http://localhost";
    const { revokeAll } = await import("./oauth");
    revokeAll();
    console.log("All OAuth access/refresh tokens revoked. Claude will ask you to sign in again.");
    break;
  }
  case "import": {
    const file = process.argv[3];
    if (!file) { console.error("Usage: bun run cli import <seed.json>"); process.exit(1); }
    const { importSeed } = await import("./seed");
    const report = importSeed(file);
    console.log(report.length ? report.join("\n") : "Nothing new to import.");
    break;
  }
  case "backup": {
    // Consistent copy of the live database (safe while the app runs). Written to a temp file, then renamed.
    const file = process.argv[3];
    if (!file) { console.error("Usage: bun run cli backup <file.db>"); process.exit(1); }
    process.env.DENSHO_PUBLIC_URL ??= "http://localhost";
    const { db } = await import("./db");
    const { renameSync, rmSync } = await import("node:fs");
    const tmp = `${file}.tmp`;
    rmSync(tmp, { force: true });
    db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
    renameSync(tmp, file);
    console.log(`backup written: ${file}`);
    break;
  }
  case "export": {
    // Everything readable as one JSON file (no login sessions or tokens), for keeping outside the server.
    const file = process.argv[3];
    if (!file) { console.error("Usage: bun run cli export <file.json>"); process.exit(1); }
    process.env.DENSHO_PUBLIC_URL ??= "http://localhost";
    const { db } = await import("./db");
    const all = (t: string) => db.query(`SELECT * FROM ${t}`).all();
    const out = {
      densho_export: 1, exported_at: new Date().toISOString(),
      projects: all("projects"), tasks: all("tasks"), task_notes: all("task_notes"),
      handoffs: all("handoffs"), sessions: all("sessions"), decisions: all("decisions"),
    };
    await Bun.write(file, JSON.stringify(out, null, 1));
    console.log(`export written: ${file} (${out.tasks.length} tasks, ${out.projects.length} projects)`);
    break;
  }
  default:
    console.log("Commands: hash-password | gen-token | revoke-all | import <seed.json> | backup <file.db> | export <file.json>");
}
