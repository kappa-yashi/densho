// Premade rules: rules that turned out useful in one project and fit others too. Every project shows them, all off; the
// person switches on what fits, and may change the wording for that project only. An AI gets the text of those that are
// on, and only the titles of the rest, so that it can mention one that fits. It can't switch anything.
// The person can add their own to the list. Stored: per project {on: ids, text: {id: wording}}, and one list of own rules.
import { db, now } from "./db";
import { UserError, requireProject } from "./store";

// ids are stored in projects: never rename one
export const PREMADE: { id: string; en: string; el: string }[] = [
  { id: "release-notes",
    en: "**Every release has a short description.** Have the text ready before it is published: one line per change, saying what people get and not how it was made; what was fixed, how to update, and what needs care. Write it from the changes since the last release, not from memory.",
    el: "**Κάθε release έχει σύντομη περιγραφή.** Έχε το κείμενο έτοιμο πριν δημοσιευτεί: μία γραμμή για κάθε αλλαγή, που λέει τι κερδίζει ο κόσμος και όχι πώς φτιάχτηκε· τι διορθώθηκε, πώς γίνεται η ενημέρωση και τι θέλει προσοχή. Γράψε το από τις αλλαγές μετά το τελευταίο release, όχι από μνήμης." },
  { id: "version-numbers",
    en: "**The first public release is 1.0.0.** Only a beta or pre-release stays below it (0.x, 1.0.0-beta.1), marked as one. A project already public as 0.x without that mark becomes 1.0.0 at its next release. Then: the last number goes up for bug fixes (1.0.1), the middle for new features (1.1.0), and as features add up you reach the next whole version: 1.1.0, 1.2.0 … 1.9.0, 2.0.0. What is ready goes out in one release, with one number. Propose it with the reason in one line; the person decides.",
    el: "**Το πρώτο δημόσιο release είναι το 1.0.0.** Πιο κάτω μένει μόνο beta ή pre-release (0.x, 1.0.0-beta.1), και γράφει ότι είναι. Αν ένα project είναι ήδη δημόσιο με 0.x χωρίς αυτό, γίνεται 1.0.0 στο επόμενο release. Μετά: ο τελευταίος αριθμός ανεβαίνει για διορθώσεις bug (1.0.1), ο μεσαίος για νέα features (1.1.0), και όσο μαζεύονται features φτάνεις στην επόμενη ακέραια έκδοση: 1.1.0, 1.2.0 … 1.9.0, 2.0.0. Ό,τι είναι έτοιμο βγαίνει σε ένα release, με έναν αριθμό. Πρότεινέ τον με τον λόγο σε μία γραμμή· αποφασίζει ο άνθρωπος." },
  { id: "pull-request",
    en: "**Changes go to a branch and a pull request**, never straight to the main branch. The person merges.",
    el: "**Οι αλλαγές πάνε σε branch και pull request**, ποτέ κατευθείαν στο main. Το merge το κάνει ο άνθρωπος." },
  { id: "public-check",
    en: "**Check before anything goes public.** Look through what is about to go out for personal details, names of clients, internal addresses and passwords, and say what you checked.",
    el: "**Έλεγχος πριν βγει κάτι δημόσια.** Ψάξε σε αυτό που θα βγει για προσωπικά στοιχεία, ονόματα πελατών, εσωτερικές διευθύνσεις και κωδικούς, και πες τι έλεγξες." },
  { id: "backup-first",
    en: "**Make a backup before you change a database or a server**, and say how to go back to it.",
    el: "**Κάνε backup πριν αλλάξεις βάση δεδομένων ή server**, και πες πώς γυρίζουμε πίσω." },
  { id: "all-languages",
    en: "**Every text exists in all the project's languages** before it is published.",
    el: "**Κάθε κείμενο υπάρχει σε όλες τις γλώσσες του project** πριν δημοσιευτεί." },
  { id: "show-it",
    en: "**Look at what people will see.** When the appearance changes, check it at the size of a computer and of a phone before you say it is ready, and show a picture.",
    el: "**Κοίτα αυτό που θα δει ο κόσμος.** Όταν αλλάζει η εμφάνιση, έλεγξέ τη σε μέγεθος υπολογιστή και κινητού πριν πεις ότι είναι έτοιμη, και δείξε εικόνα." },
  { id: "docs-together",
    en: "**The docs change together with the feature.** README, help and the site's text are updated in the same work, not later.",
    el: "**Τα κείμενα αλλάζουν μαζί με τη λειτουργία.** Το README, η βοήθεια και το κείμενο του site ενημερώνονται στην ίδια δουλειά, όχι αργότερα." },
  { id: "ask-before-adding",
    en: "**Ask before you add something new to depend on**: a library, a service, an account, a cost.",
    el: "**Ρώτα πριν προσθέσεις κάτι νέο από το οποίο θα εξαρτιόμαστε**: βιβλιοθήκη, υπηρεσία, λογαριασμό, κόστος." },
];
const MAX = 1000, MAX_OWN = 50;

type Kept = { on: string[]; text: Record<string, string> };
type Own = { id: string; text: string };
const kept = (project: string): Kept => { const k = JSON.parse((db.query("SELECT premade AS p FROM projects WHERE slug = ?").get(project) as { p: string } | null)?.p || "{}"); return { on: k.on ?? [], text: k.text ?? {} }; };
const save = (project: string, k: Kept) => db.query("UPDATE projects SET premade = ? WHERE slug = ?").run(JSON.stringify(k), project);
// `last` only grows: a deleted id never comes back as another rule in a project restored from its copy
const ownAll = (): { last: number; list: Own[] } => { const r = db.query("SELECT value FROM settings WHERE key = 'premade-own'").get() as { value: string } | null; return r ? JSON.parse(r.value) : { last: 0, list: [] }; };
const ownList = () => ownAll().list;
const saveOwn = (last: number, list: Own[]) => db.query("INSERT INTO settings (key, value, updated_at) VALUES ('premade-own', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(JSON.stringify({ last, list }), now());

function clean(text: unknown): string {
  if (typeof text !== "string") throw new UserError("text: the rule");
  const t = text.trim().replace(/^[-*]\s+/, "").replace(/\s*\n\s*/g, " "); // one rule, one line
  if (t.length > MAX) throw new UserError(`A premade rule: at most ${MAX} characters. Longer ones belong in the project's instructions.`);
  return t;
}

export function premade(project: string, lang: "en" | "el") {
  const k = kept(project);
  const all = [...PREMADE.map((r) => ({ id: r.id, text: r[lang], own: false })), ...ownList().map((r) => ({ ...r, own: true }))];
  return all.map((r) => ({ id: r.id, own: r.own, on: k.on.includes(r.id), text: k.text[r.id] ?? r.text, edited: r.id in k.text }));
}

export function setPremade(project: string, id: unknown, on: unknown, text: unknown) {
  requireProject(project);
  const built = PREMADE.find((r) => r.id === id), own = ownList().find((r) => r.id === id);
  if (!built && !own) throw new UserError("No such premade rule");
  const i = id as string, k = kept(project);
  if (on !== undefined) {
    if (typeof on !== "boolean") throw new UserError("on: true or false");
    k.on = on ? [...new Set([...k.on, i])] : k.on.filter((x) => x !== i);
  }
  if (text !== undefined) {
    const t = clean(text);
    if (!t || t === built?.en || t === built?.el || t === own?.text) delete k.text[i]; else k.text[i] = t; // empty = the first wording again
  }
  save(project, k);
  return { id: i };
}

/** The person's own rule, off in every project until it is switched on there. */
export function addPremade(text: unknown) {
  const t = clean(text), l = ownList();
  if (t.length < 4) throw new UserError("Write the rule");
  if (l.some((r) => r.text === t) || PREMADE.some((r) => r.en === t || r.el === t)) throw new UserError("This rule is already in the list");
  if (l.length >= MAX_OWN) throw new UserError(`At most ${MAX_OWN} rules of your own`);
  const n = ownAll().last + 1, id = `own-${n}`;
  saveOwn(n, [...l, { id, text: t }]);
  return { id };
}
const usedIn = (id: string) => (db.query("SELECT slug, name FROM projects ORDER BY slug").all() as { slug: string; name: string }[]).filter((p) => kept(p.slug).on.includes(id)).map((p) => p.name);
export function removePremade(id: string, sure: boolean) {
  if (!ownList().some((r) => r.id === id)) throw new UserError("Only rules you added can be deleted");
  const used = usedIn(id);
  if (used.length && !sure) return { deleted: false, on_in: used };
  db.transaction(() => {
    saveOwn(ownAll().last, ownList().filter((r) => r.id !== id));
    for (const { slug } of db.query("SELECT slug FROM projects").all() as { slug: string }[]) {
      const k = kept(slug); if (!k.on.includes(id) && !(id in k.text)) continue;
      delete k.text[id]; save(slug, { on: k.on.filter((x) => x !== id), text: k.text });
    }
  })();
  return { deleted: true, on_in: used };
}

const title = (t: string) => (/^\*\*(.+?)\*\*/.exec(t)?.[1] ?? t).replace(/[.:,]$/, "").slice(0, 90);
/** For get_context: the ones that are on in full, of the rest only the titles. */
export function premadeForContext(project: string, lang: "en" | "el") {
  const all = premade(project, lang), on = all.filter((r) => r.on), off = all.filter((r) => !r.on);
  return {
    body: on.map((r) => `- ${r.text}`).join("\n"),
    note: `${on.length ? "In force in this project, like its other rules. " : "None is on in this project. "}Only the person switches one on or off, in the densho app (project → rules → Premade); propose_rule_change can't. If one that is off would clearly help, say so once in the conversation.`,
    ...(off.length ? { off: off.map((r) => title(r.text)) } : {}),
  };
}
