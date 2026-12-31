// In-app guide, English and Greek (rendered with md.js). Keep both in step when something changes.
export const GUIDE = {
  en: `## What densho is

densho (伝書, "written transmission") is a shared notebook for your projects that you and Claude both read and write: Claude chat, Claude Code, and you in this app. A new chat or Claude Code session asks densho where things stand and goes on from there, so you don't explain it all again.

Each project keeps:
- **rules**: what every AI must always follow there; only you change them;
- **tasks**, with what each one waits on (dependencies);
- a **handoff**: one text, "where we are", in versions, so no chat overwrites another's;
- **decisions**: what was chosen and why;
- **sessions**: what each Claude session did, with its commits.

## The views

- **board**: columns by status. Drag a card to another column to change its status; *Undo* takes it back. On a touch screen hold the card first. *waiting* fills by itself from what a task waits on. On a phone the columns fold: tap one to open it.
- **list**: every task in a table; filter by status or words.
- **graph**: tasks and decisions as nodes, arrows for "waits on". *flow* lays them out in the order the work has to happen, *cloud* groups them freely. Tap a node to see what it waits on and what it unlocks; tap again to open it. **▸ N** = how many open tasks finishing it would unlock. The *critical path* is the longest chain of open tasks: it decides when the project is done. Show one project, its group, or everything.
- **handoff**: the "where we are" text, with its versions.
- **activity**: everything that changed, newest first.
- **decisions**: the project's decisions.

## Rules

The rules page of a project has three parts.

**1. Base Rules**: how every AI that works in the project behaves, Claude or any other. Every project has all eight on from its creation. Each has a switch and an *edit* button, for this project only, and **only you can use them**: the AI can't switch one off, change it or even propose it. Nothing in a chat overrides them; for a single exception you say so in clear words, for that one time. The AI gets them in the language you chose for densho. The AI gets them in full each time it opens a project, and a one-line reminder each time it writes in densho, because in a long chat instructions fade.

**2. Instructions for AI**: the text that sends the AI to densho. densho has a ready one; *Edit* changes it for this project, *Copy* takes it to the AI.

**3. Project Rules**: what holds only in this project. It has two parts: **Instructions**, the text written for this project, and **Premade**, ready rules with a switch.

**Premade** rules proved useful in other projects: a description for every release, how to number the versions, a backup before a database changes, and so on. They are all off; switch on the ones that fit this project. *edit* changes the wording for this project only, and *+ your own* adds a rule that every project can switch on. The AI gets the ones that are on; of the rest it sees only the titles, so it can tell you when one would help. Only you can use the switch.

**Instructions** are what the AI must always follow there. It reads them first, every time it opens the project, in chat and in Claude Code. You write them in the **rules** view, or the AI proposes them.

**The AI can't change a project's rule either.** It proposes one change at a time, and the project shows a bar until you answer. The proposal says which project it is and where you were, what the rule says **now** and what it **will say** (the changed words are marked), **why**, what gets better, what gets worse, and what happens if you say no. You can **accept**, **refuse** (with a reason, so it isn't asked again) or **ask first**: the AI sees your question the next time it opens the project, and comes back with the answer. Until you accept, the old rule holds. There is no hurry: a change waits as long as you like.

Every version is kept, and *Bring this back* returns to an older one.

**Why the text for the instructions is so short**: an AI can't edit the instructions you gave it in its own app, so they get old. *Copy* gives you a short text to paste there once; it only sends the AI to densho. It is an instruction, not a lock: the AI will nearly always follow it.

**Set it up, once per project. If the Claude Project already has instructions, don't delete them yet**: they may hold rules that exist nowhere else.
1. In a chat of that Project write: "Read this project's instructions and propose its rules in densho." (For a repo's CLAUDE.md, the same in Claude Code.)
2. Answer the proposals in the rules view, and check that nothing you need is missing.
3. Keep a copy of the old instructions, then paste the *Copy* text in their place.
4. In a new chat ask "what are this project's rules?": the AI should answer from densho.

**For all your other chats** (*Instructions for AI → all chats*): one text for every chat, also outside a Claude Project. Paste it where your AI keeps your own instructions (in Claude: *Settings*, the box with your instructions), **below** what you already have, not in its place. For Claude Code it goes in \`~/.claude/CLAUDE.md\`.

**Another AI tool** (Codex, Cursor, Gemini CLI…): the project's text goes in the repo's \`AGENTS.md\` (\`GEMINI.md\` for Gemini CLI). The rules are the same for all of them.

## Statuses and colours

The colours are the same in every theme, so they always mean the same thing.
- **to do** (blue): nothing open before it; it can start now.
- **waiting** (orange): it waits on another task that is not done yet.
- **doing** (purple): someone is on it.
- **blocked** (red): stuck on something outside the tasks.
- **closed** (green): done. **dropped** (grey): not going to happen.

To do and waiting are the same stored state ("todo"); densho shows which one it is from the dependencies.

## Finding things

- **search** (key **s**): a task number (\`107\`, \`#107\`, \`#107 #112\`) shows that task first, then the tasks that wait on it or mention it; words search titles, text and tags in every project. *graph* on a result opens it in the graph.
- **command palette** (key **/**): every action, project and theme by name.

## Deadlines

A task can have a **due date** (a day, no time): the *Due* field in the task. Cards show it: red when it is late, orange within 7 days. In each column the earliest date comes first. A task that another one waits on **inherits** the earlier date (a dashed chip with ↑: "needed by #N"). densho warns when a task is due before something it waits on. Every change of a date stays in the task's history.

Claude sees today's date and the project's late and close tasks every time it picks the project up. The day counts in your computer's time zone (on a server: \`TZ\`, e.g. Europe/Athens).

## Project deadline and plan

Give a project a **deadline** (*edit project → Deadline*, or tell Claude: "the site has to be ready by 28 Feb"). Claude gives each task an **estimate** in work days, and densho works out the plan, counting Monday to Friday, with independent tasks running in parallel: when each task has to start and finish, how many days of slack it has, the **critical path**, and whether the whole thing **fits**. A bar over the project shows it: *on track, N work days to spare* or *late by N work days*. The plan's dates show on the cards (dashed, ↑) and move by themselves when a task closes or an estimate changes. Your own dates stay as you set them.

The plan skips **public holidays** (Greece: the fixed days and the ones that move with Orthodox Easter; set per project, automatic means Greece when the time zone is Europe/Athens) and the project's **days off** (*edit project*: one per line, a day or a range like 2027-08-01..2027-08-20).

## The side panel

The button at the top left (key **p**) goes through three states in turn, and its icon shows the next one: **open** with names, **minimized** with one square per project, **closed**. In the minimized panel a dot on a square means that the project needs you: orange when a rule waits for your answer, red when a task is late or somebody asked to delete the project. *···* at the bottom has the rest of the buttons.

Give a project a **logo** in *edit project* (SVG, PNG, WebP or JPG); without one it shows two letters. densho keeps only a small picture of it, never the file. If the logo is hard to see in your theme, choose the *ground* behind it. The same place has a switch that shows logos in the open panel too.

## Language

The **ΕΛ** button at the bottom of the side panel turns all of densho to Greek, and then says **EN** to turn it back. It holds on all your devices, and Claude gets the base rules and the premade rules in the same language. Rules you changed stay as you wrote them, and so do tasks and handoffs. A few words stay English in Greek too (task, project, board, handoff, the statuses), because Claude uses the same ones.

## Projects and groups

Projects can belong to a **group**, for example the Claude Project they live in. *groups* in the projects panel moves projects between groups and renames them; *edit project* changes one project. The graph can show a whole group.

**Deleting a project** (tasks, handoff, decisions, activity): *edit project → Delete project…*, then confirm twice (the second time by typing the project's id). densho first saves a copy in the *deleted* folder next to its data; \`densho restore-project <file>\` brings it back. Claude can't delete a project: it can only ask, and the project gets a red bar where you choose *Delete…* or *Keep it*.

## Themes

19 ready-made themes, and **edit theme** to make your own: start from any theme, change the 11 colours, and densho checks that the text stays readable (WCAG AA). Your themes are kept on the server, so every device has them. *export / import .json* uses the same file as the kappayashi.page theme editor.

**Softimage XSI** brings its own shapes as well as colours: warm greys on a 24px grid, one pixel of relief, dark fields to type in, round corners. Its status colours are the same five, a little muted.

## Claude

Claude reaches densho through **MCP**. In a chat or session, ask for what you want ("show me the open tasks in densho", "add a task…", "what is #107 waiting on?").
- **Claude Code** also gets each project's context at the start of a session and logs its commits at the end (hooks). In each repo add a file \`.densho\` with one line: \`project=<slug>\`.
- **Claude Desktop and Claude Code** connect with one button on the setup page (desktop app), or \`densho connect\`.

## Other AI tools (extra)

densho is made for Claude. Other tools that speak MCP can use it too, under their own name: ChatGPT desktop / Codex, Cursor, Gemini CLI, VS Code (Copilot), Windsurf. Connect them on the setup page or with \`densho connect <tool>\`, and put the densho note in the repo's AGENTS.md (\`densho agents-md <slug>\`), because they don't get the project context by themselves.

## Desktop app

- It runs on your computer and stays in the **tray**: closing the window keeps it running; *Quit densho* in the tray stops it; *Start with the computer* is a tick there.
- The **setup page** (opens the first time; later from the **setup** button in the side panel, the tray or the palette): connect Claude, pick a folder for **daily backups** (the last 14 days are kept), add example projects.
- **Your other devices**: optional. Shares this densho over your Tailscale network with a password and a token, so your other computers and your phone's browser can use it. Nothing becomes public.
- Chats on claude.ai in the browser and in the Claude phone app can't reach a densho on your computer or your Tailscale network.

## New version

When a new version is out, a bar at the top of the app says so, with a link to what changed. densho never installs it by itself. *Later* hides the bar until the next version. The switch is in *Help → about*.

- **Desktop app**: make a backup, quit densho from the tray, install the new version over the old one, start it. Your data stays. Then quit Claude Desktop completely and open it again.
- **Your own server**: in densho's folder, \`scripts/backup.sh\`, then \`git pull\`, then \`docker compose up -d --build\`.

## Your data

Everything is in one SQLite file on your computer or your server: \`densho where\` shows the folder. \`densho backup <file.db>\` makes a copy at any time; \`densho restore <file.db>\` puts one back (quit densho first). No accounts, no tracking, no cloud. The only thing densho asks the internet by itself is the number of the latest version, once a day; it sends nothing about you, and you can switch it off. What Claude reads from densho does become part of that conversation, so don't keep passwords or tokens here.`,

  el: `## Τι είναι το densho

Το densho (伝書, «γραπτή παράδοση») είναι ένα κοινό σημειωματάριο για τα projects σου, που το διαβάζετε και το γράφετε εσύ και ο Claude: τα chat του Claude, το Claude Code κι εσύ σε αυτό το app. Ένα νέο chat ή session του Claude Code ρωτάει το densho πού βρίσκονται τα πράγματα και συνεχίζει από εκεί, χωρίς να τα εξηγείς ξανά.

Κάθε project κρατάει:
- **κανόνες**: τι πρέπει να τηρεί πάντα εκεί κάθε AI· τους αλλάζεις μόνο εσύ·
- **tasks**, με το τι περιμένει το καθένα (εξαρτήσεις)·
- ένα **handoff**: ένα κείμενο «πού είμαστε», σε εκδόσεις, ώστε κανένα chat να μη σβήνει ό,τι έγραψε άλλο·
- **αποφάσεις**: τι διαλέξαμε και γιατί·
- **συνεδρίες**: τι έκανε κάθε session του Claude, με τα commits του.

## Οι προβολές

- **board**: στήλες ανά κατάσταση. Σύρε μια κάρτα σε άλλη στήλη για να αλλάξει κατάσταση· η *Αναίρεση* την επιστρέφει. Σε οθόνη αφής κράτα πρώτα την κάρτα πατημένη. Το *waiting* γεμίζει μόνο του, από το τι περιμένει κάθε task. Στο κινητό οι στήλες κλείνουν: πατάς μία για να ανοίξει.
- **list**: όλα τα tasks σε πίνακα, με φίλτρο κατάστασης ή λέξεων.
- **graph**: τα tasks και οι αποφάσεις ως κόμβοι, με βέλη για το «περιμένει». Το *flow* τα βάζει με τη σειρά που πρέπει να γίνουν, το *cloud* τα αφήνει να ομαδοποιηθούν ελεύθερα. Πατάς έναν κόμβο για να δεις τι περιμένει και τι ξεκλειδώνει· πατάς ξανά για να ανοίξει. **▸ N** = πόσα ανοιχτά tasks ξεκλειδώνει αν τελειώσει. Το *critical path* είναι η μεγαλύτερη αλυσίδα ανοιχτών tasks: αυτή καθορίζει πότε τελειώνει το project. Δείχνει ένα project, την ομάδα του ή τα πάντα.
- **handoff**: το κείμενο «πού είμαστε», με τις εκδόσεις του.
- **activity**: ό,τι άλλαξε, το νεότερο πρώτο.
- **decisions**: οι αποφάσεις του project.

## Κανόνες

Η σελίδα rules ενός project έχει τρία μέρη.

**1. Base Rules (βασικοί κανόνες)**: πώς φέρεται κάθε AI που δουλεύει στο project, ο Claude ή όποια άλλη. Κάθε project τους έχει και τους οκτώ ενεργούς από τη δημιουργία του. Ο καθένας έχει διακόπτη και κουμπί *edit*, μόνο για αυτό το project, και **τα χρησιμοποιείς μόνο εσύ**: η AI δεν μπορεί να τον κλείσει, να τον αλλάξει, ούτε να το προτείνει. Τίποτα σε ένα chat δεν τους παρακάμπτει· για μία εξαίρεση το λες εσύ, με καθαρά λόγια, για εκείνη τη φορά. Τους παίρνει στη γλώσσα που έχεις διαλέξει για το densho. Η AI τους παίρνει ολόκληρους κάθε φορά που ανοίγει ένα project, και μια υπενθύμιση μίας γραμμής κάθε φορά που γράφει στο densho, γιατί σε μεγάλο chat οι οδηγίες ξεθωριάζουν.

**2. Instructions for AI**: το κείμενο που στέλνει την AI στο densho. Υπάρχει ένα έτοιμο· με το *Edit* το προσαρμόζεις σε αυτό το project, με την *Αντιγραφή* το πας στην AI.

**3. Project Rules**: ό,τι ισχύει μόνο σε αυτό το project. Έχει δύο μέρη: τα **Instructions**, το κείμενο που γράφεται για αυτό το project, και τα **Premade**, έτοιμους κανόνες με διακόπτη.

Τα **Premade** είναι κανόνες που φάνηκαν χρήσιμοι σε άλλα projects: περιγραφή σε κάθε release, πώς αριθμούνται οι εκδόσεις, backup πριν αλλάξει μια βάση δεδομένων και άλλοι. Είναι όλοι κλειστοί· ανοίγεις όσους ταιριάζουν στο project. Το *edit* αλλάζει τη διατύπωση μόνο για αυτό το project, και το *+ δικός σου* προσθέτει έναν κανόνα που μπορεί να ανοίξει κάθε project. Η AI παίρνει όσους είναι ανοιχτοί· από τους υπόλοιπους βλέπει μόνο τους τίτλους, για να σου πει αν κάποιος θα βοηθούσε. Τον διακόπτη τον έχεις μόνο εσύ.

Τα **Instructions** είναι ό,τι πρέπει να τηρεί πάντα εκεί η AI. Τα διαβάζει πρώτα, κάθε φορά που ανοίγει το project, στο chat και στο Claude Code. Τα γράφεις εσύ στην προβολή **rules** ή τα προτείνει η AI.

**Ούτε κανόνα ενός project μπορεί να αλλάξει η AI.** Προτείνει μία αλλαγή τη φορά, και το project δείχνει μια μπάρα μέχρι να απαντήσεις. Η πρόταση λέει ποιο project είναι και πού είχατε μείνει, τι λέει ο κανόνας **τώρα** και τι **θα λέει** (με σημαδεμένες τις λέξεις που αλλάζουν), **γιατί**, τι καλυτερεύει, τι χειροτερεύει και τι γίνεται αν πεις όχι. Μπορείς να **δεχτείς**, να **αρνηθείς** (με λόγο, για να μη σε ξαναρωτήσει) ή να **ρωτήσεις πρώτα**: η AI βλέπει την ερώτησή σου την επόμενη φορά που ανοίγει το project και επιστρέφει με την απάντηση. Μέχρι να δεχτείς ισχύει ο παλιός κανόνας. Δεν υπάρχει βιασύνη: η πρόταση περιμένει όσο θέλεις.

Κρατιούνται όλες οι εκδόσεις, και το *Φέρε αυτήν πίσω* γυρίζει σε παλιότερη.

**Γιατί το κείμενο στα instructions είναι τόσο μικρό**: μια AI δεν μπορεί να αλλάξει τις οδηγίες που της έχεις δώσει στο δικό της app, οπότε παλιώνουν. Η *Αντιγραφή* σου δίνει ένα μικρό κείμενο που το βάζεις εκεί μία φορά και στέλνει την AI στο densho. Είναι οδηγία, όχι κλειδαριά: η AI θα την ακολουθεί σχεδόν πάντα.

**Στήσιμο, μία φορά ανά project. Αν το Claude Project έχει ήδη instructions, μην τα σβήσεις ακόμα**: μπορεί να έχουν κανόνες που δεν υπάρχουν πουθενά αλλού.
1. Σε ένα chat εκείνου του Project γράψε: «διάβασε τα instructions του project και πρότεινε τα rules του στο densho». (Για το CLAUDE.md ενός repo, το ίδιο στο Claude Code.)
2. Απάντησε στις προτάσεις στο rules και κοίτα ότι δεν λείπει κάτι που χρειάζεσαι.
3. Κράτα ένα αντίγραφο από τα παλιά instructions και μετά βάλε στη θέση τους το κείμενο της *Αντιγραφής*.
4. Σε νέο chat ρώτα «ποιοι είναι οι κανόνες του project;»: η AI πρέπει να απαντήσει από το densho.

**Για όλα τα υπόλοιπα chat** (*Instructions for AI → όλα τα chat*): ένα κείμενο για όλα τα chat, και έξω από Claude Project. Το βάζεις εκεί που κρατάει η AI σου τις οδηγίες σου (στον Claude: *Settings*, το πεδίο με τις οδηγίες σου), **κάτω** από ό,τι έχεις ήδη, όχι στη θέση του. Για το Claude Code μπαίνει στο \`~/.claude/CLAUDE.md\`.

**Άλλο εργαλείο AI** (Codex, Cursor, Gemini CLI…): το κείμενο του project μπαίνει στο \`AGENTS.md\` του repo (\`GEMINI.md\` για το Gemini CLI). Οι κανόνες είναι ίδιοι για όλα.

## Καταστάσεις και χρώματα

Τα χρώματα είναι ίδια σε κάθε theme, για να σημαίνουν πάντα το ίδιο.
- **to do** (μπλε): δεν περιμένει τίποτα ανοιχτό· μπορεί να ξεκινήσει τώρα.
- **waiting** (πορτοκαλί): περιμένει άλλο task που δεν έχει τελειώσει.
- **doing** (μωβ): το δουλεύει κάποιος.
- **blocked** (κόκκινο): κόλλησε σε κάτι έξω από τα tasks.
- **closed** (πράσινο): τελείωσε. **dropped** (γκρι): δεν θα γίνει.

Το to do και το waiting αποθηκεύονται με τον ίδιο τρόπο («todo»)· το densho δείχνει ποιο είναι από τις εξαρτήσεις.

## Εύρεση

- **αναζήτηση** (πλήκτρο **s**): με αριθμό task (\`107\`, \`#107\`, \`#107 #112\`) δείχνει πρώτα αυτό και μετά όσα το περιμένουν ή το αναφέρουν· με λέξεις ψάχνει τίτλους, κείμενο και tags σε όλα τα projects. Το *graph* σε ένα αποτέλεσμα το ανοίγει στον γράφο.
- **λίστα εντολών** (πλήκτρο **/**): κάθε ενέργεια, project και theme με το όνομά του.

## Προθεσμίες

Ένα task μπορεί να έχει **ημερομηνία λήξης** (μέρα, χωρίς ώρα): το πεδίο *Λήξη* στο task. Φαίνεται στις κάρτες: κόκκινο όταν αργεί, πορτοκαλί μέσα σε 7 μέρες. Σε κάθε στήλη πάει πρώτο ό,τι λήγει νωρίτερα. Ένα task που το περιμένει άλλο **κληρονομεί** την πιο κοντινή ημερομηνία (διακεκομμένο με ↑: «χρειάζεται για το #N»). Το densho προειδοποιεί όταν ένα task λήγει πριν από κάτι που περιμένει. Κάθε μετάθεση ημερομηνίας μένει στο ιστορικό του task.

Ο Claude βλέπει τη σημερινή ημερομηνία και τα εκπρόθεσμα ή κοντινά tasks κάθε φορά που πιάνει το project. Η μέρα μετράει στη ζώνη ώρας του υπολογιστή σου (σε server: \`TZ\`, π.χ. Europe/Athens).

## Προθεσμία project και πλάνο

Δώσε στο project **προθεσμία** (*edit project → Deadline*, ή πες στον Claude «το site πρέπει να είναι έτοιμο ως τις 28/2»). Ο Claude δίνει σε κάθε task μια **εκτίμηση** σε εργάσιμες, και το densho βγάζει το πλάνο: μετράει Δευτέρα με Παρασκευή, και όσα tasks δεν εξαρτώνται το ένα από το άλλο τρέχουν παράλληλα. Δείχνει πότε πρέπει να ξεκινήσει και να τελειώσει κάθε task, πόσο περιθώριο έχει, το **critical path** και αν **βγαίνει** το σύνολο. Μια μπάρα πάνω από το project το λέει: *βγαίνει, περισσεύουν N εργάσιμες* ή *N εργάσιμες πίσω*. Οι ημερομηνίες του πλάνου φαίνονται στις κάρτες (διακεκομμένες, ↑) και μετακινούνται μόνες τους όταν κλείνει ένα task ή αλλάζει μια εκτίμηση. Οι δικές σου ημερομηνίες μένουν όπως τις έβαλες.

Το πλάνο παραλείπει τις **αργίες** (Ελλάδα: οι σταθερές και όσες ακολουθούν το ορθόδοξο Πάσχα· ρυθμίζεται ανά project, και το «αυτόματα» σημαίνει Ελλάδα όταν η ζώνη ώρας είναι Europe/Athens) και τις **μέρες εκτός** του project (*edit project*: μία ανά γραμμή, μέρα ή διάστημα όπως 2027-08-01..2027-08-20).

## Το πλαϊνό

Το κουμπί πάνω αριστερά (πλήκτρο **p**) περνάει με τη σειρά από τρεις καταστάσεις, και το εικονίδιό του δείχνει την επόμενη: **ανοιχτό** με ονόματα, **μικρό** με ένα τετράγωνο για κάθε project, **κλειστό**. Στο μικρό, μια κουκκίδα σημαίνει ότι το project σε χρειάζεται: πορτοκαλί όταν ένας κανόνας περιμένει απάντηση, κόκκινη όταν άργησε ένα task ή ζητήθηκε διαγραφή. Το *···* κάτω έχει τα υπόλοιπα κουμπιά.

Στο *edit project* βάζεις **logo** (SVG, PNG, WebP ή JPG)· χωρίς logo φαίνονται δύο γράμματα. Το densho κρατάει μόνο μια μικρή εικόνα του, ποτέ το αρχείο. Αν δεν φαίνεται καλά στο theme σου, διάλεξε το *φόντο* πίσω του. Στο ίδιο σημείο υπάρχει διακόπτης που δείχνει τα logo και στο ανοιχτό πλαϊνό.

## Γλώσσα

Το κουμπί **EN** κάτω στο πλαϊνό γυρίζει όλο το densho στα αγγλικά, και μετά γράφει **ΕΛ** για να γυρίσεις πίσω. Ισχύει σε όλες τις συσκευές σου, και ο Claude παίρνει τους βασικούς και τους έτοιμους κανόνες στην ίδια γλώσσα. Όσους έχεις αλλάξει εσύ μένουν όπως τους έγραψες, το ίδιο και τα tasks και τα handoff. Μερικές λέξεις μένουν αγγλικές επίτηδες (task, project, board, handoff, edit, οι καταστάσεις), γιατί τις ίδιες χρησιμοποιεί και ο Claude.

## Projects και ομάδες

Ένα project μπορεί να ανήκει σε **ομάδα**, π.χ. το Project του Claude όπου ζει. Το *ομάδες* στο πλαϊνό μετακινεί projects ανάμεσα σε ομάδες και τις μετονομάζει· το *edit project* αλλάζει ένα project. Το graph μπορεί να δείξει ολόκληρη ομάδα.

**Σβήσιμο project** (tasks, handoff, αποφάσεις, activity): *edit project → Διαγραφή project…* και επιβεβαίωση δύο φορές (τη δεύτερη γράφεις το id του project). Πριν σβήσει, το densho κρατάει αντίγραφο στον φάκελο *deleted* δίπλα στα δεδομένα του· το \`densho restore-project <αρχείο>\` το φέρνει πίσω. Ο Claude δεν μπορεί να σβήσει project: μπορεί μόνο να το ζητήσει, και στο project εμφανίζεται κόκκινη μπάρα όπου διαλέγεις *Διαγραφή…* ή *Κράτα το*.

## Themes

19 έτοιμα themes, και το **edit theme** για να φτιάξεις δικό σου: ξεκινάς από οποιοδήποτε, αλλάζεις τα 11 χρώματα, και το densho ελέγχει ότι το κείμενο διαβάζεται (WCAG AA). Τα δικά σου themes μένουν στον server, οπότε τα έχει κάθε συσκευή. Το *εξαγωγή / εισαγωγή .json* χρησιμοποιεί το ίδιο αρχείο με τον theme editor του kappayashi.page.

Το **Softimage XSI** φέρνει και δικά του σχήματα, όχι μόνο χρώματα: ζεστά γκρι σε πλέγμα 24px, ένα pixel ανάγλυφο, σκούρα πεδία για γράψιμο, στρογγυλές γωνίες. Τα χρώματα κατάστασης είναι τα ίδια πέντε, λίγο πιο σβηστά.

## Claude

Ο Claude φτάνει στο densho μέσω **MCP**. Σε ένα chat ή session ζητάς ό,τι θες («δείξε μου τα ανοιχτά tasks στο densho», «πρόσθεσε ένα task…», «τι περιμένει το #107;»).
- Το **Claude Code** παίρνει επιπλέον την κατάσταση του project στην αρχή κάθε session και καταγράφει τα commits του στο τέλος (hooks). Σε κάθε repo βάζεις ένα αρχείο \`.densho\` με μία γραμμή: \`project=<slug>\`.
- Το **Claude Desktop και το Claude Code** συνδέονται με ένα κουμπί στη σελίδα ρυθμίσεων (desktop app), ή με \`densho connect\`.

## Άλλα AI (έξτρα)

Το densho είναι φτιαγμένο για τον Claude. Και άλλα εργαλεία που μιλάνε MCP μπορούν να το χρησιμοποιούν, με το δικό τους όνομα: ChatGPT desktop / Codex, Cursor, Gemini CLI, VS Code (Copilot), Windsurf. Τα συνδέεις στη σελίδα ρυθμίσεων ή με \`densho connect <εργαλείο>\`, και βάζεις τη σημείωση του densho στο AGENTS.md του repo (\`densho agents-md <slug>\`), γιατί δεν παίρνουν μόνα τους την κατάσταση του project.

## Desktop app

- Τρέχει στον υπολογιστή σου και μένει στο **tray**: αν κλείσεις το παράθυρο συνεχίζει να τρέχει· το *Κλείσιμο του densho* στο tray το σταματάει· το *Να ξεκινάει με τον υπολογιστή* είναι ένα τικ εκεί.
- Η **σελίδα ρυθμίσεων** (ανοίγει την πρώτη φορά· μετά από το κουμπί **ρυθμίσεις** στο πλαϊνό, το tray ή τη λίστα εντολών): σύνδεση του Claude, φάκελος για **ημερήσιο backup** (κρατάει 14 μέρες), παραδείγματα projects.
- **Οι άλλες σου συσκευές**: προαιρετικό. Μοιράζεται αυτό το densho στο δίκτυο Tailscale σου με κωδικό και token, ώστε οι άλλοι υπολογιστές σου και ο browser του κινητού να το χρησιμοποιούν. Τίποτα δεν γίνεται δημόσιο.
- Τα chat στο claude.ai στον browser και στο app του Claude στο κινητό δεν φτάνουν σε densho που τρέχει στον υπολογιστή σου ή στο Tailscale σου.

## Νέα έκδοση

Όταν βγει νέα έκδοση, το λέει μια μπάρα στην κορυφή του app, με link στο τι αλλάζει. Το densho δεν την εγκαθιστά ποτέ μόνο του. Το *Αργότερα* κρύβει την μπάρα μέχρι την επόμενη έκδοση. Ο διακόπτης είναι στο *βοήθεια → σχετικά*.

- **Desktop app**: κάνε ένα backup, κλείσε το densho από το tray, εγκατάστησε τη νέα έκδοση πάνω στην παλιά και άνοιξέ το. Τα δεδομένα σου μένουν. Μετά κλείσε εντελώς το Claude Desktop και άνοιξέ το ξανά.
- **Δικός σου server**: στον φάκελο του densho, \`scripts/backup.sh\`, μετά \`git pull\`, μετά \`docker compose up -d --build\`.

## Τα δεδομένα σου

Όλα είναι σε ένα αρχείο SQLite στον υπολογιστή ή στον server σου: το \`densho where\` δείχνει τον φάκελο. Το \`densho backup <file.db>\` κάνει αντίγραφο οποιαδήποτε στιγμή· το \`densho restore <file.db>\` το επαναφέρει (κλείσε πρώτα το densho). Χωρίς λογαριασμούς, χωρίς tracking, χωρίς cloud. Το μόνο που ρωτάει το densho μόνο του στο internet είναι ο αριθμός της τελευταίας έκδοσης, μία φορά τη μέρα· δεν στέλνει τίποτα για εσένα, και κλείνει. Ό,τι διαβάζει όμως ο Claude από το densho μπαίνει σε εκείνη τη συνομιλία, οπότε μη βάζεις εδώ κωδικούς ή tokens.`,
};

export const ABOUT = {
  en: `## densho 伝書

**by kappa.yashi** — a project of the [kappa.yashi](https://www.kappayashi.page/) underground fanzine.

Made for Claude: Claude chat and Claude Code share it with you.

## Licence

Free to use, change and share for noncommercial purposes, under the PolyForm Noncommercial License 1.0.0 with additional terms:
- **credit**: keep "densho by kappa.yashi" with a link to https://www.kappayashi.page/ where users see it;
- **no rebranding**: not under another name or brand, and not as your own work, without written permission;
- **share what you add**: a changed version you distribute is free for everyone, with its source, under the same terms;
- **no selling**: anything commercial needs a separate licence from kappa.yashi.

The full licence is LICENSE.md in the repository: https://github.com/kappa-yashi/densho

## Built with

Bun, Hono and SQLite; Tauri for the desktop app; the Model Context Protocol (MCP). Font: JetBrains Mono, SIL Open Font License 1.1 (/ui/fonts/OFL.txt). Thank you to their makers.`,

  el: `## densho 伝書

**από τον kappa.yashi** — ένα project του underground fanzine [kappa.yashi](https://www.kappayashi.page/).

Φτιαγμένο για τον Claude: τα chat του Claude και το Claude Code το μοιράζονται μαζί σου.

## Άδεια

Ελεύθερο για μη εμπορική χρήση, αλλαγές και διανομή, με την PolyForm Noncommercial License 1.0.0 και επιπλέον όρους:
- **αναφορά**: «densho by kappa.yashi» με link στο https://www.kappayashi.page/ εκεί που το βλέπουν οι χρήστες·
- **όχι rebranding**: όχι με άλλο όνομα ή brand, ούτε ως δική σου δουλειά, χωρίς γραπτή άδεια·
- **ό,τι προσθέτεις, για όλους**: μια αλλαγμένη έκδοση που διανέμεις μένει δωρεάν για όλους, με τον κώδικά της και τους ίδιους όρους·
- **όχι πώληση**: για οτιδήποτε εμπορικό χρειάζεται ξεχωριστή άδεια από τον kappa.yashi.

Ο πλήρης όρος είναι το LICENSE.md στο repository: https://github.com/kappa-yashi/densho

## Φτιαγμένο με

Bun, Hono και SQLite· Tauri για το desktop app· το Model Context Protocol (MCP). Γραμματοσειρά: JetBrains Mono, SIL Open Font License 1.1 (/ui/fonts/OFL.txt). Ευχαριστούμε τους δημιουργούς τους.`,
};
