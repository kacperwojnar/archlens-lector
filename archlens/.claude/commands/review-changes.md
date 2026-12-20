---
description: Review a change with the architecture map, the blast radius and the rule findings
argument-hint: "[repo path] [worktree | staged | branch | pr <n> | range <base> [<head>]]"
---

Review the changes in: $ARGUMENTS

If no repository is given, ask which one. If no scope is given, use `worktree`. Run every `archlens` command
from the archlens folder with `.venv\Scripts\archlens`, and keep scratch files in your scratchpad.

1. Run `archlens review <repo> --scope <scope> [--pr N | --base A --head B] -o <scratch>/review.md` and read
   the whole pack: findings first, then each changed member with its diff, callers, entry points, messages
   and siblings.
2. Confirm or reject each rule finding by reading the code around it. If the archlens MCP tools are
   registered, use `get_member`, `get_callers`, `get_consumers` and `get_impact` instead of guessing.
3. Review the change along its flows, using the callers, consumers and entry points as the map of what to
   check. Look for behaviour that is missing or wrong, data that is not saved, and contracts that changed.
4. Write the result as notes (`kind: risk`, with `group` from the stored groups when they exist) and store
   them with `archlens notes <repo> --scope ... --set <scratch>/notes.json`.
5. Report the confirmed problems first, each with file:line, why it breaks, and a fix; then what was checked
   and found fine. Do not post anything to GitHub without the user's explicit approval.
