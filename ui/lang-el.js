// The Greek of the app: English text → Greek text. {0} {1}… are filled in by the code and may change place.
// Left in English on purpose, because Claude uses the same words: task, project, handoff, board, graph, the views, the
// task states, edit, and the names of the rule sections. scripts/lang-check.ts compares this list with the code.
export const EL = {
  // who and when
  "Claude chat": "Claude chat", "me": "εγώ", "now": "τώρα", "{0}m": "{0}λ", "{0}h": "{0}ώ", "{0}d": "{0}μ",
  "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec": "Ιαν Φεβ Μαρ Απρ Μαΐ Ιουν Ιουλ Αυγ Σεπ Οκτ Νοε Δεκ",
  "Sun Mon Tue Wed Thu Fri Sat": "Κυρ Δευ Τρί Τετ Πέμ Παρ Σάβ",

  // common buttons and messages
  "Save": "Αποθήκευση", "save": "αποθήκευση", "Cancel": "Άκυρο", "Close": "Κλείσιμο", "Edit": "Edit", "edit": "edit", "Write": "Γράψε", "Add": "Προσθήκη", "Back": "Πίσω", "Copy": "Αντιγραφή", "copy": "αντιγραφή", "copied": "αντιγράφηκε",
  "Create": "Δημιουργία", "Continue": "Συνέχεια", "Done": "Τέλος", "Later": "Αργότερα", "Undo": "Αναίρεση", "open": "άνοιγμα", "clear": "καθαρισμός", "delete": "διαγραφή", "loading…": "φορτώνει…", "nothing yet": "τίποτα ακόμα",
  "refresh": "ανανέωση", "refreshed": "ανανεώθηκε", "current": "τώρα", "created": "δημιουργήθηκε", "versions": "εκδόσεις", "(optional)": "(προαιρετικό)", "Results": "Αποτελέσματα", "Command": "Εντολή",
  "Save or cancel what you are writing first": "Πρώτα αποθήκευσε ή ακύρωσε αυτό που γράφεις",
  "copy did not work: select the text": "η αντιγραφή δεν έγινε: επίλεξε το κείμενο",

  // sign-in
  "This is the densho on your computer. To sign in, run": "Αυτό είναι το densho στον υπολογιστή σου. Για να μπεις, τρέξε", "densho open": "densho open",
  "(or start densho again): it opens a sign-in link in your browser.": "(ή άνοιξε ξανά το densho): ανοίγει ένα link εισόδου στον browser σου.",
  "Password": "Κωδικός", "Sign in": "Είσοδος", "logout": "έξοδος",

  // side panel and top bar
  "Projects": "Projects", "Views": "Προβολές", "+ project": "+ project", "edit project": "edit project", "Name, one line, group": "Όνομα, περιγραφή, ομάδα",
  "groups": "ομάδες", "Put projects in groups, rename groups": "Βάλε projects σε ομάδες, άλλαξε όνομα σε ομάδες", "no group": "χωρίς ομάδα",
  "theme": "theme", "theme: {0}": "theme: {0}", "Theme (t)": "Theme (t)", "edit theme": "edit theme", "Make your own theme": "Φτιάξε δικό σου theme",
  "setup": "ρυθμίσεις", "Connect Claude, backups, starter data": "Σύνδεση του Claude, backup, παραδείγματα", "? help": "? βοήθεια", "How densho works, keys, credits (?)": "Πώς δουλεύει το densho, πλήκτρα, συντελεστές (?)",
  "Search tasks (s)": "Αναζήτηση tasks (s)", "New task (n)": "Νέο task (n)", "Asked to delete": "Ζητήθηκε διαγραφή", "Rule changes wait for your answer": "Αλλαγές κανόνων περιμένουν την απάντησή σου",
  "No projects yet": "Κανένα project ακόμα", "Create a project with “+ project”, or ask Claude to run create_project.": "Φτιάξε ένα project με το «+ project», ή πες στον Claude να τρέξει create_project.",

  // side panel: logos, minimized
  "More": "Περισσότερα", "Minimize the panel (p)": "Μίκρυνε το πλαϊνό (p)", "Hide the panel (p)": "Κρύψε το πλαϊνό (p)", "Open the panel (p)": "Άνοιξε το πλαϊνό (p)",
  "{0} open task": "{0} ανοιχτό task", "{0} open tasks": "{0} ανοιχτά tasks", "a rule waits for your answer": "ένας κανόνας περιμένει απάντηση", "asked to delete": "ζητήθηκε διαγραφή", "{0} late": "{0} άργησε", "{0} are late": "{0} άργησαν",
  "Logo": "Logo", "(for the side panel)": "(για το πλαϊνό)", "choose a picture": "διάλεξε εικόνα", "remove": "αφαίρεση", "ground": "φόντο", "automatic": "αυτόματο", "light": "ανοιχτό", "dark": "σκούρο",
  "Logos beside the names too, when the panel is open (all projects, on this device)": "Logo και δίπλα στα ονόματα, όταν το πλαϊνό είναι ανοιχτό (σε όλα τα projects, σε αυτή τη συσκευή)",
  "This SVG has parts densho doesn't accept": "Αυτό το SVG έχει μέρη που το densho δεν δέχεται", "This file is not a picture densho can read": "Αυτό το αρχείο δεν είναι εικόνα που διαβάζει το densho", "The file is too big (max 3 MB)": "Το αρχείο είναι πολύ μεγάλο (μέχρι 3 MB)", "SVG, PNG, WebP or JPG, please": "Μόνο SVG, PNG, WebP ή JPG", "The picture is empty": "Η εικόνα είναι άδεια",

  // deadlines and the plan
  "due today": "λήγει σήμερα", "due tomorrow": "λήγει αύριο", "due {0}": "λήγει {0}", "{0}d late": "άργησε {0}μ", " (its own date: {0})": " (δική του ημερομηνία: {0})",
  "plan: finish by {0} so the project ends on time": "πλάνο: να τελειώσει μέχρι {0}, για να βγει το project στην ώρα του", "needed by #{0} {1}": "το περιμένει το #{0} {1}",
  "deadline {0}": "deadline {0}", "no deadline": "χωρίς deadline", "{0} work day left": "μένει {0} εργάσιμη", "{0} work days left": "μένουν {0} εργάσιμες", "Greek holidays off": "εκτός οι ελληνικές αργίες",
  "add estimates to the tasks (or ask Claude) and densho plans it": "βάλε εκτιμήσεις στα tasks (ή πες το στον Claude) και το densho φτιάχνει το πλάνο",
  "late by {0} work day": "{0} εργάσιμη πίσω", "late by {0} work days": "{0} εργάσιμες πίσω", "earliest finish {0}": "τελειώνει το νωρίτερο {0}",
  "on track · done by {0}": "βγαίνει · τελειώνει {0}", "{0} work day to spare": "περισσεύει {0} εργάσιμη", "{0} work days to spare": "περισσεύουν {0} εργάσιμες", "with these estimates: done by {0}": "με αυτές τις εκτιμήσεις: τελειώνει {0}",
  "days off: {0}": "μέρες εκτός: {0}", "critical: {0}": "critical: {0}", "critical path: no slack": "critical path: χωρίς περιθώριο",
  "{0} task date can't be met": "{0} ημερομηνία task δεν βγαίνει", "{0} task dates can't be met": "{0} ημερομηνίες tasks δεν βγαίνουν", "{0} task without an estimate": "{0} task χωρίς εκτίμηση", "{0} tasks without an estimate": "{0} tasks χωρίς εκτίμηση",
  "{0} day late ({1})": "{0} μέρα καθυστέρηση ({1})", "{0} days late ({1})": "{0} μέρες καθυστέρηση ({1})", "plan: start by {0}, finish by {1}": "πλάνο: ξεκίνα μέχρι {0}, τέλειωσε μέχρι {1}",
  "{0} work day behind": "{0} εργάσιμη πίσω", "{0} work days behind": "{0} εργάσιμες πίσω", " · no estimate yet (counts as 1 day)": " · χωρίς εκτίμηση ακόμα (μετράει 1 μέρα)", "needed by #{0} {1}, so by {2}": "το περιμένει το #{0} {1}, άρα μέχρι {2}",

  // board and list
  "keep sections open": "κράτα τις ενότητες ανοιχτές", "priority 0: urgent": "προτεραιότητα 0: επείγον", "priority 1: high": "προτεραιότητα 1: υψηλή", "written by {0}": "το έγραψε: {0}", "waits on": "περιμένει", "waits on #{0}": "περιμένει το #{0}",
  "{0} task": "{0} task", "{0} tasks": "{0} tasks", "{0} open": "{0} ανοιχτά", "all open": "όσα είναι ανοιχτά", "all": "όλα", "filter…": "φίλτρο…", "Filter tasks": "Φίλτρο στα tasks", "Status filter": "Φίλτρο κατάστασης",
  "status": "κατάσταση", "title": "τίτλος", "due": "λήξη", "tags": "tags", "updated": "άλλαξε",

  // a task
  "new task": "νέο task", "new task · {0}": "νέο task · {0}", "#{0} · {1} · created {2} by {3}": "#{0} · {1} · δημιουργήθηκε {2} · {3}", "#{0} saved": "το #{0} αποθηκεύτηκε", "#{0} created": "δημιουργήθηκε το #{0}",
  "Title": "Τίτλος", "Status": "Κατάσταση", "Priority": "Προτεραιότητα", "0 urgent": "0 επείγον", "1 high": "1 υψηλή", "2 normal": "2 κανονική", "3 someday": "3 κάποτε", "Depends on": "Περιμένει τα",
  "infra, later": "infra, αργότερα", "Due": "Λήξη", "Estimate": "Εκτίμηση", "(work days)": "(εργάσιμες)", "e.g. 2": "π.χ. 2", "Details": "Λεπτομέρειες", "Note for the history": "Σημείωση για το ιστορικό",
  "depends on: task numbers, comma separated": "περιμένει τα: αριθμοί από tasks, χωρισμένοι με κόμμα",

  // a project, groups, deleting
  "New project": "Νέο project", "new project": "νέο project", "Edit project · {0}": "Edit project · {0}", "project saved": "το project αποθηκεύτηκε", "Name": "Όνομα", "One line": "Μία γραμμή", "Deadline": "Deadline",
  "(optional: densho plans the tasks back from it, Mon–Fri)": "(προαιρετικό: το densho προγραμματίζει τα tasks από εκεί προς τα πίσω, Δευ–Παρ)", "Public holidays": "Αργίες", "automatic (from the time zone)": "αυτόματα (από τη ζώνη ώρας)", "Greece": "Ελλάδα", "none": "καμία",
  "Days off": "Μέρες εκτός", "(one per line: 2027-08-03 or 2027-08-01..2027-08-20)": "(μία σε κάθε γραμμή: 2027-08-03 ή 2027-08-01..2027-08-20)", "Group": "Ομάδα", "(the umbrella it belongs to, e.g. the Claude app Project)": "(πού ανήκει, π.χ. το Project στο app του Claude)",
  "Groups": "Ομάδες", "Pick a group for each project, or type a new name to make a new group. A group with no projects left disappears. Changes save at once.": "Διάλεξε ομάδα για κάθε project, ή γράψε νέο όνομα για να φτιάξεις ομάδα. Ομάδα χωρίς projects εξαφανίζεται. Οι αλλαγές αποθηκεύονται αμέσως.",
  "Rename group {0}": "Νέο όνομα για την ομάδα {0}", "group renamed to {0}": "η ομάδα λέγεται πια {0}", "group removed": "η ομάδα έφυγε", "Group of {0}": "Ομάδα του {0}", "{0} project": "{0} project", "{0} projects": "{0} projects",
  "Delete project…": "Διαγραφή project…", "Delete project": "Διαγραφή project", "{0} asked to delete this project": "{0}: ζήτησε να διαγραφεί αυτό το project", "Delete…": "Διαγραφή…", "Keep it": "Κράτα το", "kept · request removed": "μένει · το αίτημα αφαιρέθηκε",
  "Step 1 of 2": "Βήμα 1 από 2", "Step 2 of 2": "Βήμα 2 από 2", "Delete ": "Να διαγραφεί το ", " and everything in it?": " με όλα όσα έχει μέσα;",
  "{0} task ({1} open)": "{0} task ({1} ανοιχτό)", "{0} tasks ({1} open)": "{0} tasks ({1} ανοιχτά)", "{0} decision": "{0} απόφαση", "{0} decisions": "{0} αποφάσεις", "{0} version": "{0} έκδοση", "{0} versions": "{0} εκδόσεις",
  "the rules ({0})": "οι κανόνες ({0})", "the handoff ({0})": "το handoff ({0})", "{0} session in the activity log": "{0} συνεδρία στο activity", "{0} sessions in the activity log": "{0} συνεδρίες στο activity",
  "densho first saves a copy of the project as a JSON file in the “deleted” folder next to its data; densho restore-project <file> brings it back.": "Πρώτα το densho κρατάει ένα αντίγραφο του project σε αρχείο JSON, στον φάκελο «deleted» δίπλα στα δεδομένα του· το densho restore-project <file> το φέρνει πίσω.",
  "To delete it, type the project's id: ": "Για να διαγραφεί, γράψε το id του project: ", "Type {0} to confirm": "Γράψε {0} για επιβεβαίωση", "Delete for good": "Οριστική διαγραφή", "{0} deleted · a copy is in {1}": "το {0} διαγράφηκε · αντίγραφο στο {1}",

  // handoff, activity, decisions
  "Handoff markdown": "Κείμενο handoff (markdown)", "handoff v{0} saved": "το handoff v{0} αποθηκεύτηκε", "editing v{0} → v{1}  ·  Ctrl+S saves": "edit v{0} → v{1}  ·  Ctrl+S αποθηκεύει", "  (old version)": "  (παλιά έκδοση)", "no handoff yet": "δεν υπάρχει handoff ακόμα",
  "note": "σημείωση", "task": "task", "session": "συνεδρία", "handoff": "handoff", "rules": "κανόνες", "rule asked": "πρόταση κανόνα", "decision": "απόφαση",
  "Decision": "Απόφαση", "decision in one line": "η απόφαση σε μία γραμμή", "Why": "Γιατί", "why, what was rejected": "γιατί, και τι απορρίφθηκε", "Record decision": "Γράψε την απόφαση", "decision recorded": "η απόφαση γράφτηκε", "No decisions yet.": "Καμία απόφαση ακόμα.",

  // command palette and search
  "go to, new task, theme, search…": "πήγαινε, νέο task, theme, αναζήτηση…", "projects panel: open, minimized, closed": "πλαϊνό με τα projects: ανοιχτό, μικρό, κλειστό", "edit project (name, group)": "edit project (όνομα, ομάδα)", "groups: move projects, rename": "ομάδες: μετακίνηση projects, νέο όνομα",
  "setup: connect Claude, backups, starter data": "ρυθμίσεις (setup): σύνδεση του Claude, backup, παραδείγματα", "help: how densho works (guide)": "βοήθεια (help): πώς δουλεύει το densho", "about densho: credits, licence": "σχετικά με το densho (about): συντελεστές, άδεια",
  "graph: group {0}": "graph: ομάδα {0}", "view: {0}": "προβολή: {0}", "go: {0}": "πήγαινε: {0}", "theme editor: make your own theme": "επεξεργασία theme: φτιάξε δικό σου", "edit handoff": "edit handoff", "rules: read, edit, answer changes": "κανόνες (rules): διάβασε, άλλαξε, απάντησε σε προτάσεις", "pick a theme…": "διάλεξε theme…",
  "Search tasks": "Αναζήτηση tasks", "#107 or words…": "#107 ή λέξεις…", "Task number or words": "Αριθμός task ή λέξεις", "Type a task number (107, #107, #107 #112) or words from the title, text or tags. All projects.": "Γράψε αριθμό task (107, #107, #107 #112) ή λέξεις από τον τίτλο, το κείμενο ή τα tags. Ψάχνει σε όλα τα projects.",
  "No task with that number.": "Δεν υπάρχει task με αυτόν τον αριθμό.", "Nothing found.": "Δεν βρέθηκε τίποτα.", "Show in the graph": "Δείξε το στο graph", "graph": "graph",

  // graph
  "Graph": "Graph", "Layout": "Διάταξη", "Scope": "Τι δείχνει", "Show": "Εμφάνιση", "options ▾": "επιλογές ▾", "no links": "χωρίς συνδέσεις", "this project": "αυτό το project", "all projects": "όλα τα projects", "decisions": "αποφάσεις", "unlinked": "ασύνδετα",
  "Left to right, in the order the work has to happen": "Από αριστερά προς τα δεξιά, με τη σειρά που πρέπει να γίνει η δουλειά", "Free layout, projects as clusters": "Ελεύθερη διάταξη, κάθε project μια συστάδα", "Only this project (plus tasks of other projects it waits on)": "Μόνο αυτό το project (και όσα tasks άλλων περιμένει)",
  "Every project in the group {0}": "Όλα τα projects της ομάδας {0}", "Every project, grouped by their umbrella, links between them included": "Όλα τα projects ανά ομάδα, μαζί με τις μεταξύ τους συνδέσεις", "Decisions as nodes, wired to the tasks they mention (#N)": "Οι αποφάσεις ως κόμβοι, ενωμένες με τα tasks που αναφέρουν (#N)",
  "Also done / dropped tasks with no open link": "Και τα done / dropped tasks χωρίς ανοιχτή σύνδεση", "Tasks with no wires": "Tasks χωρίς συνδέσεις", "The longest chain of open tasks: what decides when this is finished": "Η μεγαλύτερη αλυσίδα ανοιχτών tasks: αυτή ορίζει πότε τελειώνει",
  "Zoom out (−)": "Σμίκρυνση (−)", "Zoom in (+)": "Μεγέθυνση (+)", "Fit (0)": "Να χωράνε όλα (0)", "Reset dragged positions": "Επαναφορά όσων έσυρες", "Graph: drag to pan, pinch or wheel to zoom, tap a node to focus": "Graph: σύρε για μετακίνηση, τσίμπημα ή ροδέλα για ζουμ, πάτα έναν κόμβο για εστίαση",
  "Nothing to show: no open tasks here. Turn on “closed” or pick “all projects”.": "Τίποτα για εμφάνιση: δεν υπάρχουν ανοιχτά tasks εδώ. Άνοιξε το «closed» ή διάλεξε «όλα τα projects».", " · tap a node to focus, tap again to open · drag, pinch, wheel · Esc clears": " · πάτα έναν κόμβο για εστίαση, ξανά για άνοιγμα · σύρσιμο, τσίμπημα, ροδέλα · Esc καθαρίζει",
  "waits on a decision": "περιμένει απόφαση", "finishing it unlocks {0} open task": "αν τελειώσει, ξεκλειδώνει {0} ανοιχτό task", "finishing it unlocks {0} open tasks": "αν τελειώσει, ξεκλειδώνει {0} ανοιχτά tasks", ", unlocks {0}": ", ξεκλειδώνει {0}", "decision {0}": "απόφαση {0}", "decision: {0}": "απόφαση: {0}",
  "leads to {0} task": "οδηγεί σε {0} task", "leads to {0} tasks": "οδηγεί σε {0} tasks", "leads to {0} node": "οδηγεί σε {0} κόμβο", "leads to {0} nodes": "οδηγεί σε {0} κόμβους", "waits on {0} open": "περιμένει {0} ανοιχτά", "nothing open before it": "δεν περιμένει τίποτα",
  "unlocks {0}": "ξεκλειδώνει {0}", "unlocks nothing yet": "δεν ξεκλειδώνει κάτι", "{0} decision behind it": "πίσω του {0} απόφαση", "{0} decisions behind it": "πίσω του {0} αποφάσεις",

  // rules: bar, base rules, instructions for AI
  "{0} rule change for this project waits for your answer": "{0} αλλαγή κανόνα σε αυτό το project περιμένει την απάντησή σου", "{0} rule changes for this project wait for your answer": "{0} αλλαγές κανόνων σε αυτό το project περιμένουν την απάντησή σου", "Read and answer": "Διάβασε και απάντησε",
  "Base Rules": "Base Rules", "{0} of {1} on in this project": "{0} από {1} ανοιχτοί σε αυτό το project",
  "How every AI that works here behaves: Claude or any other. Every project starts with all of them on, and nothing in a chat overrides them. Only you can switch one off or change it, and only for this project. An AI can't.": "Πώς φέρεται κάθε AI που δουλεύει εδώ: ο Claude ή όποια άλλη. Κάθε project ξεκινάει με όλους ανοιχτούς, και τίποτα σε ένα chat δεν τους παρακάμπτει. Μόνο εσύ μπορείς να κλείσεις ή να αλλάξεις κάποιον, και μόνο για αυτό το project. Μια AI δεν μπορεί.",
  "base rule {0}": "βασικός κανόνας {0}", "{0} on in {1}": "{0}: ανοιχτός στο {1}", "{0} off in {1}": "{0}: κλειστός στο {1}", "  · changed by you": "  · τον άλλαξες εσύ", "  · yours": "  · δικός σου", "Edit {0}": "Edit: {0}", "Delete {0}": "Διαγραφή: {0}", "Text of {0}": "Κείμενο: {0}",
  "{0} saved for {1}": "{0}: αποθηκεύτηκε για το {1}", "{0}: the first text again": "{0}: ξανά το αρχικό κείμενο", "first text": "αρχικό κείμενο", "densho's text": "το κείμενο του densho", "your version": "δική σου εκδοχή", "densho's text again": "ξανά το κείμενο του densho",
  "Instructions for AI": "Instructions for AI", "all chats": "όλα τα chat",
  "For every chat. Paste it once where your AI keeps your own instructions. Claude: Settings → the box with your instructions. Claude Code: the file ~/.claude/CLAUDE.md. Other tools: their own box for this. It is one place for all chats, so this text is one for all your projects.": "Για κάθε chat. Το βάζεις μία φορά εκεί που κρατάει η AI σου τις οδηγίες σου. Claude: Settings → το πεδίο με τις οδηγίες σου. Claude Code: το αρχείο ~/.claude/CLAUDE.md. Άλλα εργαλεία: το δικό τους πεδίο. Είναι ένα σημείο για όλα τα chat, οπότε το κείμενο είναι ένα για όλα τα projects σου.",
  "Paste it once in this project's own instructions. Claude: the instructions of its Claude Project, and CLAUDE.md in the repo. Other tools: AGENTS.md in the repo (GEMINI.md for Gemini CLI). It only sends the AI here, so it doesn't get old. Change it as you like, for this project only.": "Το βάζεις μία φορά στις οδηγίες αυτού του project. Claude: στα instructions του Claude Project, και στο CLAUDE.md του repo. Άλλα εργαλεία: στο AGENTS.md του repo (GEMINI.md για το Gemini CLI). Μόνο στέλνει την AI εδώ, οπότε δεν παλιώνει. Άλλαξέ το όπως θέλεις, μόνο για αυτό το project.",
  "Do you already have text there? Add this below it, don't replace it. ": "Έχεις ήδη κείμενο εκεί; Βάλε αυτό από κάτω, όχι στη θέση του. ", "What you have there is probably about how you like the AI to talk to you, and that still holds.": "Αυτό που έχεις μάλλον λέει πώς θέλεις να σου μιλάει η AI, και εξακολουθεί να ισχύει.",
  "Does the Project already have instructions? Don't delete them yet. ": "Το Project έχει ήδη instructions; Μην τα σβήσεις ακόμα. ",
  "First write in a chat there: “Read this project's instructions and propose its rules in densho.” Answer the proposals below, check that nothing is missing, keep a copy of the old text, and only then paste this in its place.": "Πρώτα γράψε σε ένα chat εκεί: «Διάβασε τα instructions του project και πρότεινε τους κανόνες του στο densho.» Απάντησε στις προτάσεις πιο κάτω, κοίτα ότι δεν λείπει κάτι, κράτα αντίγραφο από το παλιό κείμενο, και μόνο τότε βάλε αυτό στη θέση του.",
  "copied · paste it in your AI's own instructions": "αντιγράφηκε · βάλ' το στις οδηγίες της AI σου", "copied · paste it in this project's instructions": "αντιγράφηκε · βάλ' το στα instructions αυτού του project", "selected · press Ctrl+C to copy": "επιλέχθηκε · πάτα Ctrl+C για αντιγραφή",
  "saved · copy it again to your AI, it doesn't change there by itself": "αποθηκεύτηκε · αντέγραψέ το ξανά στην AI σου, εκεί δεν αλλάζει μόνο του",

  // rules: project rules
  "Project Rules": "Project Rules", "the AI proposes, you decide · or write them yourself": "η AI προτείνει, εσύ αποφασίζεις · ή τους γράφεις εσύ", "written for this project": "γραμμένα για αυτό το project",
  "{0} change waits for your answer": "{0} αλλαγή περιμένει την απάντησή σου", "{0} changes wait for your answer": "{0} αλλαγές περιμένουν την απάντησή σου", " · {0} of {1}": " · {0} από {1}",
  "Where we are": "Πού είμαστε", "Now it says": "Τώρα λέει", "It will say": "Θα λέει", "nothing: there is no such rule yet": "τίποτα: δεν υπάρχει τέτοιος κανόνας ακόμα", "nothing: the rule goes away": "τίποτα: ο κανόνας φεύγει", "What gets better": "Τι καλυτερεύει", "What gets worse": "Τι χειροτερεύει", "If you say no": "Αν πεις όχι",
  "Accept the change": "Δέχομαι την αλλαγή", "No, keep it as it is": "Όχι, να μείνει όπως είναι", "Ask first": "Ρώτα πρώτα", "accepted · rules v{0}": "έγινε δεκτή · κανόνες v{0}", "refused · the rules stay as they are": "όχι · οι κανόνες μένουν όπως είναι", "question saved · the AI sees it next time it opens the project": "η ερώτηση γράφτηκε · η AI τη βλέπει όταν ξανανοίξει το project",
  "Your question": "Η ερώτησή σου", "Why not": "Γιατί όχι", "what you want to know before you decide": "τι θέλεις να μάθεις πριν αποφασίσεις", "why not (optional): the AI reads it and won't ask the same again": "γιατί όχι (προαιρετικό): η AI το διαβάζει και δεν ξαναρωτάει το ίδιο", "Send question": "Στείλε την ερώτηση", "Refuse the change": "Αρνούμαι την αλλαγή",
  "You asked: {0}": "Ρώτησες: {0}", "You said: {0}": "Είπες: {0}", "The rules have changed since this was written, so it no longer fits. Refuse it, or ask the AI to propose it again.": "Οι κανόνες άλλαξαν από τότε που γράφτηκε η πρόταση, και δεν ταιριάζει πια. Πες όχι, ή ζήτησε από την AI να την ξαναγράψει.",
  "earlier answers ({0})": "παλιότερες απαντήσεις ({0})", "accepted · v{0}": "δεκτή · v{0}", "refused": "όχι", "Rules markdown": "Κείμενο κανόνων (markdown)", "rules v{0} saved": "οι κανόνες v{0} αποθηκεύτηκαν", "  (old version, not in force)": "  (παλιά έκδοση, δεν ισχύει)", "edited by hand": "γράφτηκε με το χέρι", "no rules yet": "κανένας κανόνας ακόμα", "Bring this back…": "Φέρε αυτήν πίσω…",
  "What holds only in this project: how to work here, what never to touch, what to ask first. Write them here, or ask your AI: “read this project's instructions and documents and propose its rules in densho”. The AI proposes, you accept.": "Ό,τι ισχύει μόνο σε αυτό το project: πώς δουλεύουμε εδώ, τι δεν πειράζεται ποτέ, για τι ρωτάει πρώτα. Γράψε τους εδώ, ή πες στην AI: «διάβασε τα instructions και τα έγγραφα του project και πρότεινε τους κανόνες του στο densho». Η AI προτείνει, εσύ δέχεσαι.",
  "{0} ready rules, all off": "{0} έτοιμοι κανόνες, όλοι κλειστοί", "Rules that proved useful in other projects. Switch on the ones that fit this one: two to four are easier to keep than all of them. Only you can use the switch, and “edit” changes the wording for this project only.": "Κανόνες που φάνηκαν χρήσιμοι σε άλλα projects. Άνοιξε όσους ταιριάζουν εδώ: δύο με τέσσερις τηρούνται πιο εύκολα από όλους μαζί. Τον διακόπτη τον έχεις μόνο εσύ, και το «edit» αλλάζει τη διατύπωση μόνο για αυτό το project.",
  "+ your own": "+ δικός σου", "Your premade rule": "Ο δικός σου έτοιμος κανόνας", "one rule, in one or two sentences": "ένας κανόνας, σε μία ή δύο προτάσεις", "premade rule": "έτοιμος κανόνας", "added to Premade · it is off in every project": "μπήκε στα Premade · είναι κλειστός σε όλα τα projects", "premade rule deleted": "ο έτοιμος κανόνας διαγράφηκε",
  "It is on in {0}. Deleting it takes it away there too.": "Είναι ανοιχτός στα: {0}. Αν τον διαγράψεις, φεύγει και από εκεί.", "Delete it everywhere": "Διαγραφή από παντού", "Keep as premade": "Κράτα τον στα Premade", "Put it in the Premade list, so other projects can switch it on": "Μπαίνει στη λίστα Premade, για να μπορούν να τον ανοίξουν και άλλα projects",

  // theme editor
  "Theme editor": "Επεξεργασία theme", "start from": "ξεκίνα από", "name": "όνομα", "my theme": "το theme μου", "background": "φόντο", "bars, fields, dialogs": "μπάρες, πεδία, παράθυρα", "cards, side panel": "κάρτες, πλαϊνό", "raised parts (used on kappayashi.page)": "υπερυψωμένα (για το kappayashi.page)", "text": "κείμενο", "dim text, borders of buttons": "αχνό κείμενο, περιγράμματα κουμπιών", "lines, borders": "γραμμές, περιγράμματα",
  "accent, buttons, focus": "έμφαση, κουμπιά, εστίαση", "links, headings h3": "links, τίτλοι h3", "headings h2, decisions": "τίτλοι h2, αποφάσεις", "ok, sessions": "οκ, συνεδρίες", "text on cards": "κείμενο σε κάρτες", "text in fields": "κείμενο σε πεδία", "dim text": "αχνό κείμενο", "dim on cards": "αχνό σε κάρτες", "links": "links", "h2 headings": "τίτλοι h2", "ok text": "κείμενο οκ", "accent, focus ring": "έμφαση, πλαίσιο εστίασης",
  "{0} {1}:1 (needs {2})": "{0} {1}:1 (θέλει {2})", "Hard to read (below WCAG AA): {0}": "Δύσκολο στο διάβασμα (κάτω από WCAG AA): {0}", "Contrast: every pair is readable (WCAG AA).": "Αντίθεση: όλα διαβάζονται (WCAG AA).",
  "The six status colours (to do, waiting, doing, blocked, closed, dropped) stay the same in every theme, so they always mean the same thing.": "Τα έξι χρώματα κατάστασης (to do, waiting, doing, blocked, closed, dropped) μένουν ίδια σε κάθε theme, για να σημαίνουν πάντα το ίδιο.",
  "back to the start theme": "πίσω στο αρχικό theme", "export .json": "εξαγωγή .json", "import .json": "εισαγωγή .json", "exported": "έγινε εξαγωγή", "imported": "από αρχείο", "imported \"{0}\" — press save to keep it": "διαβάστηκε το «{0}» · πάτα αποθήκευση για να μείνει", "saved themes · every device sees them": "αποθηκευμένα themes · τα βλέπουν όλες οι συσκευές", "nothing saved yet": "τίποτα αποθηκευμένο ακόμα",
  "{0} (yours)": "{0} (δικό σου)", "started from {0}": "ξεκίνησε από το {0}", "use this theme": "χρήση αυτού του theme", "using \"{0}\"": "σε χρήση το «{0}»", "delete {0}": "διαγραφή {0}", "Delete the theme \"{0}\" on every device?": "Να διαγραφεί το theme «{0}» από όλες τις συσκευές;", "deleted \"{0}\"": "διαγράφηκε το «{0}»", "saved \"{0}\" and switched to it": "το «{0}» αποθηκεύτηκε και είναι σε χρήση",
  "too big for a theme file (max 4 KB)": "πολύ μεγάλο για αρχείο theme (μέχρι 4 KB)", "not a theme file (needs the 11 colours as #rrggbb)": "δεν είναι αρχείο theme (θέλει τα 11 χρώματα ως #rrggbb)",

  // new version, help
  "densho {0} is out · you have {1}": "βγήκε το densho {0} · έχεις το {1}", "What's new": "Τι αλλάζει", "What's new, download": "Τι αλλάζει, κατέβασμα", "How to update": "Πώς ενημερώνω", "Hide this until the next version": "Κρύψε το μέχρι την επόμενη έκδοση", "New version": "Νέα έκδοση", "version {0}": "έκδοση {0}",
  "Help": "Βοήθεια", "guide": "οδηγός", "keys": "πλήκτρα", "about": "σχετικά", "search tasks by number or words": "αναζήτηση tasks με αριθμό ή λέξεις", "command palette": "λίστα εντολών", "move between columns / cards": "μετακίνηση σε στήλες / κάρτες", "open the focused task": "άνοιγμα του επιλεγμένου task",
  "set status: to do · doing · blocked · done · dropped": "κατάσταση: to do · doing · blocked · done · dropped", "next view (board · list · graph · rules · handoff · activity · decisions)": "επόμενη προβολή (board · list · graph · rules · handoff · activity · decisions)", "projects panel: open · minimized · closed": "πλαϊνό: ανοιχτό · μικρό · κλειστό", "previous / next project": "προηγούμενο / επόμενο project", "edit handoff or rules (in their view)": "edit στο handoff ή στους κανόνες (στην προβολή τους)", "next theme": "επόμενο theme", "this help": "αυτή η βοήθεια",

  // setup page (desktop)
  "Set up densho on this computer": "Ρύθμισε το densho σε αυτόν τον υπολογιστή",
  "densho runs on this computer. Connect Claude so chats and Claude Code can read and write it. You can come back here any time: the setup button in the side panel, the tray menu (Connect Claude, backups…) or / then setup.": "Το densho τρέχει σε αυτόν τον υπολογιστή. Σύνδεσε τον Claude, για να το διαβάζουν και να το γράφουν τα chat και το Claude Code. Ξαναγυρίζεις εδώ όποτε θέλεις: από το κουμπί «ρυθμίσεις» στο πλαϊνό, από το μενού στο tray (Σύνδεση του Claude, backup…) ή με / και μετά setup.",
  "connected": "συνδεδεμένο", "not connected": "δεν έχει συνδεθεί", "not checked yet: press Connect": "δεν έχει ελεγχθεί ακόμα: πάτα Σύνδεση", "points to another copy of the densho program: connect again": "δείχνει σε άλλο αντίγραφο του densho: σύνδεσέ το ξανά", "uses another densho (your server?)": "χρησιμοποιεί άλλο densho (τον server σου;)", "uses another densho": "χρησιμοποιεί άλλο densho", "older copy: connect again": "παλιότερο αντίγραφο: σύνδεσέ το ξανά", "not installed": "δεν είναι εγκατεστημένο", "Claude Desktop not found": "δεν βρέθηκε το Claude Desktop", "off": "κλειστό",
  "Connect Claude Code": "Σύνδεση του Claude Code", "Connect Claude Desktop": "Σύνδεση του Claude Desktop", "use this computer's densho instead": "χρήση του densho αυτού του υπολογιστή", "connect": "σύνδεση", "connect again": "ξανά σύνδεση",
  "Adds densho as an MCP server for all your projects, plus two hooks: the project's context at the start of each session, and its commits at the end. In each repo that belongs to a project, add a file ": "Προσθέτει το densho ως MCP server για όλα τα projects σου, και δύο hooks: την κατάσταση του project στην αρχή κάθε session και τα commits του στο τέλος. Σε κάθε repo που ανήκει σε project, βάλε ένα αρχείο ", " with one line: ": " με μία γραμμή: ",
  "The easiest way is the extension: download ": "Ο πιο εύκολος τρόπος είναι το extension: κατέβασε το ", " from the ": " από τη ", "download page": "σελίδα του release", " and double-click it (Claude Desktop → Install). Or let densho add itself to Claude Desktop's settings, then quit and reopen Claude Desktop.": " και κάνε διπλό κλικ (Claude Desktop → Install). Ή άσε το densho να μπει μόνο του στις ρυθμίσεις του Claude Desktop, και μετά κλείσε το Claude Desktop και άνοιξέ το ξανά.",
  "Backups": "Backup", "Backup folder": "Φάκελος για backup", "Once a day densho copies its data into this folder and keeps the last 14 days. A folder that Dropbox, OneDrive or iCloud syncs is a good choice.": "Μία φορά τη μέρα το densho αντιγράφει τα δεδομένα του σε αυτόν τον φάκελο και κρατάει τις τελευταίες 14 μέρες. Ένας φάκελος που συγχρονίζει το Dropbox, το OneDrive ή το iCloud είναι καλή επιλογή.",
  "every day to {0}": "κάθε μέρα στο {0}", ", last {0}": ", τελευταίο {0}", "Save and back up now": "Αποθήκευση και backup τώρα", "Back up here every day": "Backup εδώ κάθε μέρα", "turn off": "κλείσιμο", "backup written: {0}": "το backup γράφτηκε: {0}", "daily backups off": "το ημερήσιο backup έκλεισε",
  "Starter data": "Παραδείγματα", "No projects yet. Add two small example projects to try the board, dependencies and the graph, or create your own with + project.": "Κανένα project ακόμα. Πρόσθεσε δύο μικρά παραδείγματα για να δοκιμάσεις το board, τις εξαρτήσεις και το graph, ή φτιάξε δικό σου με το + project.", "Add two example projects": "Πρόσθεσε δύο παραδείγματα", "already there": "υπάρχουν ήδη", "Data: {0}": "Δεδομένα: {0}",
  "Other AI tools": "Άλλα εργαλεία AI", "extra · {0} connected": "έξτρα · {0} συνδεδεμένα", "densho is made for Claude, and works best there. Other tools that speak MCP can read and write it too; they show up under their own name. Their sessions don't get the project context by themselves the way Claude Code does, so add the note below to the repo's AGENTS.md (GEMINI.md for Gemini CLI).": "Το densho είναι φτιαγμένο για τον Claude, και εκεί δουλεύει καλύτερα. Το διαβάζουν και το γράφουν και άλλα εργαλεία που μιλάνε MCP, με το δικό τους όνομα. Δεν παίρνουν μόνα τους την κατάσταση του project όπως το Claude Code, οπότε βάλε τη σημείωση από κάτω στο AGENTS.md του repo (GEMINI.md για το Gemini CLI).",
  "AGENTS.md note": "Σημείωση για το AGENTS.md", "{0} has a \"densho\" that points somewhere else. Replace it with this computer's densho?": "Το {0} έχει ένα «densho» που δείχνει αλλού. Να μπει στη θέση του το densho αυτού του υπολογιστή;",
  "Your other devices": "Οι άλλες σου συσκευές", "only this computer": "μόνο αυτός ο υπολογιστής", "shared at {0}": "μοιράζεται στο {0}",
  "Optional. Shares this densho over your Tailscale network, so Claude on your other computers and the browser on your phone can use it. Nothing becomes public. (Chats on claude.ai in the browser or the Claude phone app can't reach a Tailscale network, so they don't see it.)": "Προαιρετικό. Μοιράζεται αυτό το densho στο δίκτυο Tailscale σου, για να το χρησιμοποιούν ο Claude στους άλλους υπολογιστές σου και ο browser του κινητού σου. Τίποτα δεν γίνεται δημόσιο. (Τα chat στο claude.ai στον browser και στο app του Claude στο κινητό δεν φτάνουν σε δίκτυο Tailscale, οπότε δεν το βλέπουν.)",
  "Install Tailscale on this computer and your other devices first: ": "Πρώτα εγκατάστησε το Tailscale σε αυτόν τον υπολογιστή και στις άλλες σου συσκευές: ", ". Then open this page again.": ". Μετά άνοιξε ξανά αυτή τη σελίδα.", "https://my-pc.my-tailnet.ts.net": "https://my-pc.my-tailnet.ts.net", "Address on your tailnet": "Διεύθυνση στο tailnet σου",
  "password (leave empty to keep it)": "κωδικός (άφησέ το κενό για να μείνει ο ίδιος)", "password for other devices (12+ characters)": "κωδικός για τις άλλες συσκευές (12+ χαρακτήρες)", "New token for other devices": "Νέο token για άλλες συσκευές", "Share on my Tailscale network": "Μοίρασέ το στο Tailscale μου", "stop sharing": "σταμάτα το μοίρασμα", "sharing stopped; only this computer now": "το μοίρασμα σταμάτησε· τώρα μόνο αυτός ο υπολογιστής",
  "tailscale serve did not work. Run this once yourself, then press the button again:\n  tailscale serve --bg --https=443 {0}\n\n{1}": "Το tailscale serve δεν δούλεψε. Τρέξε αυτό μία φορά εσύ, και μετά πάτα ξανά το κουμπί:\n  tailscale serve --bg --https=443 {0}\n\n{1}",
  "Token for your other devices, shown only now.": "Token για τις άλλες σου συσκευές. Το βλέπεις μόνο τώρα.", " Keep it in your password manager. On another computer:": " Κράτα το στον password manager σου. Σε άλλον υπολογιστή:", "(claude_desktop_config.json, \"mcpServers\"; on Windows \"command\": \"cmd\" and the args start with \"/c\", \"npx\")": "(claude_desktop_config.json, \"mcpServers\"· στα Windows \"command\": \"cmd\" και τα args ξεκινούν με \"/c\", \"npx\")",
  "Hooks (file ~/.densho, with the densho program on that computer)": "Hooks (αρχείο ~/.densho, με το πρόγραμμα densho σε εκείνον τον υπολογιστή)", "Phone or other browser: {0} (sign in with the password)": "Κινητό ή άλλος browser: {0} (μπαίνεις με τον κωδικό)",
};

// What the server says to the person, by its English text. Messages only an AI can get are not here.
export const EL_MSG = {
  "This is not a picture densho can use": "Αυτή δεν είναι εικόνα που μπορεί να χρησιμοποιήσει το densho",
  "The logo is too big": "Το logo είναι πολύ μεγάλο",
  "Wrong password": "Λάθος κωδικός",
  "Too many failed attempts. Try again in 15 minutes.": "Πολλές λάθος προσπάθειες. Δοκίμασε ξανά σε 15 λεπτά.",
  "This sign-in link has expired or was used. Open densho again.": "Αυτό το link εισόδου έληξε ή χρησιμοποιήθηκε. Άνοιξε ξανά το densho.",
  "group: at most 80 characters": "ομάδα: μέχρι 80 χαρακτήρες",
  "slug must be lowercase letters, digits and dashes (max 63)": "slug: μικρά λατινικά γράμματα, αριθμοί και παύλες (μέχρι 63)",
  "Project \"{0}\" already exists": "Υπάρχει ήδη project «{0}»",
  "name cannot be empty": "το όνομα δεν μπορεί να είναι κενό",
  "To delete, type the project's id exactly: {0}": "Για να διαγραφεί, γράψε ακριβώς το id του project: {0}",
  "due_date must be a date like 2027-01-15 (got \"{0}\")": "η λήξη πρέπει να είναι ημερομηνία, π.χ. 2027-01-15 (δόθηκε «{0}»)",
  "due_date: {0} is not a real date": "λήξη: η {0} δεν υπάρχει στο ημερολόγιο",
  "estimate_days: work days between 0.5 and 250": "εκτίμηση: εργάσιμες από 0,5 μέχρι 250",
  "days_off: at most 100 entries": "μέρες εκτός: μέχρι 100 γραμμές",
  "days_off: \"{0}\" is not a date or a range": "μέρες εκτός: το «{0}» δεν είναι ημερομηνία ή διάστημα",
  "days_off: \"{0}\" ends before it starts": "μέρες εκτός: το «{0}» τελειώνει πριν αρχίσει",
  "days_off: \"{0}\" is longer than a year": "μέρες εκτός: το «{0}» είναι πάνω από έναν χρόνο",
  "Task #{0} not found": "Δεν βρέθηκε το task #{0}",
  "A task cannot depend on itself": "Ένα task δεν μπορεί να περιμένει τον εαυτό του",
  "depends_on: task #{0} not found": "περιμένει τα: δεν βρέθηκε το task #{0}",
  "depends_on: task #{0} belongs to project \"{1}\"": "περιμένει τα: το task #{0} ανήκει στο project «{1}»",
  "depends_on would create a cycle": "περιμένει τα: θα γινόταν κύκλος, το ένα θα περίμενε το άλλο",
  "Handoff changed since you read it (now v{0}, you expected v{1}). Re-read with get_context and merge.": "Το handoff άλλαξε από τότε που το άνοιξες (τώρα v{0}, εσύ είχες v{1}). Αντέγραψε το κείμενό σου, άκυρο, και ξανά edit.",
  "#{0} \"{1}\" is due {2} but waits on #{3} \"{4}\", due later ({5}). Move one of the dates.": "Το #{0} «{1}» λήγει {2} αλλά περιμένει το #{3} «{4}», που λήγει αργότερα ({5}). Μετακίνησε μία από τις δύο ημερομηνίες.",
  "A base rule: at most 1000 characters. Longer ones belong in the project's rules.": "Βασικός κανόνας: μέχρι 1000 χαρακτήρες. Οι μεγαλύτεροι ανήκουν στους κανόνες του project.",
  "text: at most 20000 characters": "κείμενο: μέχρι 20000 χαρακτήρες",
  "rules: at most {0} characters": "κανόνες: μέχρι {0} χαρακτήρες",
  "This change is already {0}": "Αυτή η αλλαγή έχει ήδη απαντηθεί ({0})",
  "Write what you want to know": "Γράψε τι θέλεις να μάθεις",
  "The rules have changed since this was written, so it no longer fits. Say no, or ask the AI to propose it again.": "Οι κανόνες άλλαξαν από τότε που γράφτηκε η πρόταση, και δεν ταιριάζει πια. Πες όχι, ή ζήτησε από την AI να την ξαναγράψει.",
  "The rules changed since you opened them (now v{0}). Copy your text, cancel and edit again.": "Οι κανόνες άλλαξαν από τότε που τους άνοιξες (τώρα v{0}). Αντέγραψε το κείμενό σου, άκυρο, και ξανά edit.",
  "Nothing changed": "Δεν άλλαξε τίποτα",
  "at most {0} themes — delete one first": "μέχρι {0} themes: διάγραψε πρώτα ένα",
  "A premade rule: at most {0} characters. Longer ones belong in the project's instructions.": "Έτοιμος κανόνας: μέχρι {0} χαρακτήρες. Οι μεγαλύτεροι ανήκουν στα Instructions του project.",
  "Write the rule": "Γράψε τον κανόνα",
  "This rule is already in the list": "Αυτός ο κανόνας υπάρχει ήδη στη λίστα",
  "At most {0} rules of your own": "Μέχρι {0} δικούς σου κανόνες",
  "folder path too long": "η διαδρομή του φακέλου είναι πολύ μεγάλη",
  "The address must look like https://my-pc.my-tailnet.ts.net": "Η διεύθυνση πρέπει να μοιάζει με https://my-pc.my-tailnet.ts.net",
  "Choose a password for the sign-in page on your other devices (at least 12 characters).": "Διάλεξε κωδικό για την είσοδο από τις άλλες σου συσκευές (τουλάχιστον 12 χαρακτήρες).",
  "The password needs at least 12 characters.": "Ο κωδικός θέλει τουλάχιστον 12 χαρακτήρες.",
};
