## densho (shared task + handoff log)

This repo is densho project `<slug>` (see `.densho`). The SessionStart hook already put its context above.
- Track open items as densho tasks (`create_task` / `update_task`, `source: "code"`); add a short `note` when you change a status.
- Respect `depends_on`: don't start a task whose dependencies are still open without saying so.
- Before you finish: `log_session` with a 2–6 line summary and the commit SHAs in `refs`.
- If anything a future session must know changed, `write_handoff` with the full text and `expected_version` from the context. If it says the handoff changed meanwhile, re-read with `get_context` and merge.
- Record lasting choices with `add_decision`.
