---
name: "tolearn"
description: "Send the topic of the current chat (its question, conclusions and key code) to the Lector learning app as a new lesson. Use when the user types /tolearn or asks to send this chat or topic to Lector."
---

# /tolearn: send this chat's topic to Lector

Lector is the user's learning app (a Claude artifact). It turns an item in its inbox into a narrated visual lesson
about the topic of the chat: the question, its answer and the reasons, with the code as evidence. Your job is to
write that item. Do not explain the topic here.

Before installing this skill, replace `<LECTOR_ARTIFACT_ID>` and `<LECTOR_LINK>` below with your own Lector
artifact's id and link.

## 1. Work out the topic
- The topic is the main question the user asked in this chat and what the conversation concluded.
- Text the user typed after the command (for example `/tolearn the retry part`) is the focus: use it to choose
  which part of the chat to send.

## 2. Build the item
- `title`: the topic as a short phrase or question in the chat's language, at most 70 characters. Example:
  `Retries in the order service: where, how and why`.
- `focus`: what the user wants to understand, in their own words if they gave any; otherwise the chat's main
  question in one sentence. Never leave it empty.
- `material`: plain text, at most about 30,000 characters:
  1. A `// Topic: ...` line, then a `// Question: ...` line with the main question.
  2. 4 to 10 `// ` lines with what the chat found: facts, decisions, conclusions, trade-offs, and any gaps, bugs or
     open questions. Only things said in the chat.
  3. The key code the chat discussed, each file introduced by a `// File: path` line. Include only the relevant
     parts and mark cuts with `// ...`. If the chat had no code, the notes alone are the material.
  - Never include secrets (API keys, passwords, tokens, connection strings): replace each with `<secret>`.
- `lang`: the chat's language as a two-letter code, for example `en`.

## 3. Write it to Lector's inbox
Use the artifacts database write tool (`db_write`; if it is deferred, load it first with tool search). If it is
missing from your tools, go straight to step 5.
- slug: `<LECTOR_ARTIFACT_ID>`
- one op: `set`, path `inbox/<id>`. The id is a short slug of the title plus the date and time: lowercase letters,
  digits and hyphens, for example `order-retries-20261213-1912`.
- data: `{"title": ..., "focus": ..., "material": ..., "lang": ..., "createdAt": <current time, ISO 8601 UTC>, "status": "new"}`
- Get the current time from a time tool if you have one. Otherwise use your best estimate: the item still
  arrives, it just won't start by itself.

## 4. Reply
Reply with one short line in the chat's language and the link `<LECTOR_LINK>`. Say that the lesson starts by
itself if Lector is opened within 15 minutes; otherwise it waits on the "From chat" bar.

## 5. When the database tool is not available
This happens in Claude Code, for example. Say so in one line. Then give the material from step 2 as one
ready-to-copy block, so the user can paste it into Lector's "Explain code" panel.
