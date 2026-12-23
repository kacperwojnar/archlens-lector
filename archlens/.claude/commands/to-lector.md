---
description: Send the packs picked on the archlens map ("Explain in Lector") to Lector's inbox
---

Send the pending archlens packs to Lector. Use this when Lector runs as an artifact in the browser; the local
Lector (`python lector/serve.py`) and the installed app take them from the outbox by themselves. Lector's artifact is given by the `LECTOR_ARTIFACT` environment variable (its id or its claude.ai link). If it is not set, ask the user for it.

1. From the archlens folder (the one with `pyproject.toml`) run `.venv\Scripts\archlens outbox`. It prints a JSON list of the
   packs in `~/.archlens/outbox`: `id`, `title`, `focus` (the question), `lang`, `material`, `createdAt`, `repo`.
   If the list is empty, say so and stop: the Lector app may already have taken them.
2. For each pack, with the `mcp__claude-artifacts__db_write` tool (load it with ToolSearch if needed), in Lector's
   artifact: `set` `inbox/archlens-<id>` with `{title, material, focus, lang,
   createdAt: <now, ISO>, status: "new", source: "archlens"}`. One call at a time.
3. Move the sent packs out of the outbox: `.venv\Scripts\archlens outbox --remove <id> <id> ...`.
4. Reply with the titles and Lector's link. An open Lector starts the
   newest lesson by itself; otherwise it is in New → "Waiting for you".
