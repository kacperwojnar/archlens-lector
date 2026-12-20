---
description: Explain the current change in chat as a short brief, not a monologue
argument-hint: "[repo path] [worktree | staged | branch | pr <n> | range <base> [<head>]]"
---

Explain the change in: $ARGUMENTS

If no repository is given, ask which one. If no scope is given, use `worktree`. Run every `archlens`
command from the archlens folder with `.venv\Scripts\archlens`.

1. Run `archlens explain <repo> --scope <scope> [--pr N | --base A --head B]`.
2. If the brief says the notes are not written yet, run `archlens digest`, write notes in the digest
   format, store them with `archlens notes --set`, and run `archlens explain` again.
3. Reply with that brief only. Keep the headings: goal, now, in order, does not fit, watch.
   Do not add a history of the files, a list of every symbol, or a second summary.
4. If the user asks a narrower question, answer that question in two or three sentences from
   `archlens mcp` or from the model. Do not restart the whole explanation.
5. Offer the map or a Lector lesson only after the brief. Do not post anything to GitHub.
