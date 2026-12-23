---
description: Explain a repository's changes on the archlens map and send them to Lector as an exact atlas and a narrated lesson
argument-hint: "[repo path] [worktree | staged | branch | pr <n> | range <base> [<head>]]"
---

Explain the changes in: $ARGUMENTS

If no repository is given, ask which one. If no scope is given, use `worktree` (uncommitted changes). Run every
`archlens` command from the archlens folder (the one with `pyproject.toml`) with `.venv\Scripts\archlens`, and keep
scratch files in your scratchpad, never in the analyzed repository.

1. **Read the change.** Run `archlens digest <repo> --scope <scope> [--pr N | --base A --head B] -o <scratch>/change.md`
   and `archlens groups <repo> --scope <scope> -o <scratch>/groups.json`. Read all of the digest: the goal, the
   clusters, every changed type and member with its diff, what it calls, the messages it publishes and who
   consumes them, and who calls it.

2. **Write the explanations** as the JSON described at the end of the digest. Write in English (`"lang": "en"`)
   unless the user asks otherwise. First set `goal` to one sentence and split the clusters into `groups`:
   which serve the goal, which support it, and which should be their own PR (`fitsGoal`, `suggestSplit`, `why`).
   Then write notes pinned to a place (`targets` are ids from the digest). Each note says in plain words what
   changed there, what that place does now compared with before, and why, or what a reviewer should watch out
   for, and names its `group`. In `code`, put the one to three changed lines that prove the point, the most
   telling first. Order: the flow from its entry point to its effect, then risks you found (real ones only:
   behaviour that is missing or wrong, data that is not saved, contracts that changed), then pure refactors,
   kept short. Add `links` between consecutive steps of the flow. Read the actual diff before you claim anything.

3. **Put them on the map.** `archlens notes <repo> --scope ... --set <scratch>/notes.json`. The page at
   http://127.0.0.1:7317 picks them up within a few seconds when it shows this repository. If `archlens serve` is
   not running, start `archlens serve <repo>` in the background and give the user the address it prints; if the page
   shows another repository, it is chosen under **Project** at the top left.

4. **Write the grouped description.** `archlens describe <repo> --scope ... -o <scratch>/pr.md`. Do not post it
   to GitHub unless the user asks; if they do, show the text first and wait for an explicit yes.

5. **Say it in chat.** Reply with `archlens explain` only: goal, what is possible now, the steps in order,
   work that does not fit, and what to watch. Do not replace that brief with a long monologue.

6. **Send them to Lector**. Lector's artifact is given by the `LECTOR_ARTIFACT` environment variable (its id or its claude.ai link). If it is not set, ask the user for it.
   Use the `mcp__claude-artifacts__db_*` tools (load them with ToolSearch if needed):
   - `db_query` the `projects` collection for documents whose `name` is the repository's folder name. If one
     exists, write its `data` to `<scratch>/existing.json` (its `atlas` holds prose Lector's model wrote earlier,
     which archlens keeps) and note its id and version.
   - `archlens lector <repo> --scope ... --existing <scratch>/existing.json -o <scratch>/project.json --inbox <scratch>/inbox.json`
     (leave out `--existing` when there is no project yet).
   - `db_write`: `set` `projects/<id>` with the content of `project.json`, with `ifVersion` from the query; for
     a new project use the id `p-<folder>-archlens`. Then `set` `inbox/archlens-<folder>-<yyyymmdd-hhmm>` with
     the content of `inbox.json`. One `db_write` call at a time.

7. **Report** with the brief from step 5, then where to look:
   - the map with the explanations, where ▶ in the story panel (or the P key) plays them with a narrator;
   - Lector → Projects → the project: the CHANGES card, with the "Lesson about this change ▶" button, and an
     exact Trace ▶ for every entry point;
   - Lector → New: the same lesson, waiting under "Waiting for you".
