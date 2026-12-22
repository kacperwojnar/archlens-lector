# archlens + Lector

Two tools for understanding code quickly, built to work together:

- **[archlens](archlens/)** draws any repository as an interactive architecture map: modules, namespaces, types
  with their members and bodies, calls, messages and inheritance. It lays a change on top of the map: your
  uncommitted work, a branch or a pull request. It splits the change into groups, answers architecture
  questions through an MCP server, writes a short explanation for chat, and writes a review pack with the blast radius and rule findings. An AI
  reviewer explains the change place by place on the map: what changed, the changed lines, and why.
- **[Lector](lector/)** turns a topic, a piece of code, a diff, a whole project or a chat into a **narrated, visual
  lesson**: slides with a simple diagram, short bullets and code, read aloud by a narrator while the part being
  explained lights up on screen. It is tuned for .NET engineers learning AI and machine learning, and it works well
  on AR glasses (the black background is transparent there). Opened from its local server, it also shows your
  **conversations with Claude Code and Cursor live**, and explains any reply you choose as a scene in an imagined
  place: [conversations with agents](lector/README.md#conversations-with-agents-live).

archlens answers *where* and *what changed*. Lector answers *how it works and why*, out loud. Pick anything on the
archlens map, ask a question by voice, and Lector starts a lesson about exactly those pieces.

![archlens: the whole project map with the change explained place by place](docs/images/archlens-explained-changes.jpg)

![Lector: a narrated slide; the diagram part and the bullet being read light up together](docs/images/lector-slide.jpg)

## How they fit together

```mermaid
flowchart LR
    repo[("Git repository<br/>working tree · branch · PR")] --> archlens["archlens<br/>map + change overlay"]
    archlens -- "/explain-changes:<br/>exact atlas + CHANGES card" --> db[("Lector's database")]
    archlens -- "Ask Lector:<br/>picked cards, members, connections" --> outbox[["~/.archlens/outbox"]]
    outbox -- "watched by the<br/>Lector desktop app" --> lector["Lector<br/>narrated lessons"]
    outbox -- "/to-lector in Claude Code" --> db
    chat["any Claude chat"] -- "/tolearn" --> db
    db --> lector
```

| from | to | how | what arrives in Lector |
| --- | --- | --- | --- |
| archlens | Lector | `/explain-changes` in Claude Code | the project's **exact atlas** (areas from real modules, entry points with their real file and line, flows from real calls and messages, the files every request passes through) and a **CHANGES** card with the explained change and a "Lesson about this change ▶" button |
| archlens | Lector | **Ask Lector** on the map (text or voice) | a pack with the code of what you picked, how the pieces connect and what the change did to them; the installed Lector app starts the lesson within two seconds |
| Claude Code, Cursor | Lector | `python lector/serve.py` | the conversation as it happens; **Explain this** on a reply, a paragraph or selected words |
| any chat | Lector | `/tolearn` | the chat's question, conclusions and key code, as a lesson waiting in the inbox |

## Screens

All screenshots show a small demo shop (an ASP.NET Core API, a MassTransit worker and a Next.js page) with one
uncommitted change laid over it: customers can cancel an order, and the worker refunds it.

| archlens | Lector |
| --- | --- |
| ![Map: modules, namespaces and type cards with their members](docs/images/archlens-map.jpg) | ![A slide with C# code and the live picture for the sentence being read](docs/images/lector-code-slide.jpg) |
| Map: modules → namespaces → type cards; every member is listed, changed ones are coloured. | Code slides: the code beside the bullets, with the diagram and a live picture under them. |
| ![Inspector: the new endpoint with its body, what it publishes, calls and callers](docs/images/archlens-inspector.jpg) | ![The project atlas from archlens with the explained change](docs/images/lector-project-changes.jpg) |
| Inspector: every member opens to its body or its diff, with what it calls and who calls it. | The project atlas from archlens, with the CHANGES card and a lesson about the change. |
| ![Flow: from the cancel endpoint through a message to the worker and the refund](docs/images/archlens-flow.jpg) | ![Entry points with Trace, glossary and patterns](docs/images/lector-project-atlas.jpg) |
| Flow: a call graph that crosses message hops (publish → consume). | Entry points with **Trace ▶** along the real path, a glossary and the patterns found. |
| ![Ask Lector: two connections and a type picked, with a question](docs/images/archlens-ask-lector.jpg) | ![Moving pictures: ready scenes of mechanisms playing, each with a lesson button](docs/images/lector-moving-pictures.jpg) |
| Ask Lector: pick connections (arrows), cards and members, then ask by text or voice. | Moving pictures: 43 ready scenes (cache-aside, circuit breaker, outbox, RAG…); lessons also compose their own. |

## Quick start

**archlens** (Python 3.10+, git):

```powershell
cd archlens
py -m venv .venv
.venv\Scripts\python -m pip install -e .
.venv\Scripts\archlens serve C:\path\to\repo
```

Then open <http://127.0.0.1:7317> and pick a scope: uncommitted changes, staged, branch vs default, a pull request
or any range. See [archlens/README.md](archlens/README.md).

**Lector** is a single HTML page that runs as a Claude artifact (claude.ai or the Claude desktop app): Claude writes
the lessons and reads them aloud, within your Claude plan. `python lector/serve.py` opens the same page locally,
on your live conversations with agents, and
**Usage** can send those lessons to the Cursor plan instead, on Grok 4.7 low with a 256k context. See
[lector/README.md](lector/README.md) for how to publish your own copy and install the `/tolearn` skill.

## Repository layout

```
archlens/                 the map: Python backend (tree-sitter, git) + vanilla JS viewer (ELK layout)
  archlens/               package: language extractors, git scopes, analyzer, notes, Lector bridge, server
  archlens/web/           the viewer: index.html, app.js, app.css, looks.css, press.js (the figures and inks of the
                          Collage look, also copied into Lector), vendored ELK
  tests/                  pytest suite
  .claude/commands/       /explain-changes and /to-lector for Claude Code
lector/
  index.html              the whole Lector app (one file, published as a Claude artifact)
  sync_press.py           copies press.js into index.html after an edit
  serve.py                local server: choose Claude or Cursor as the usage source
  chats.py, live.py       read conversations from Claude Code and Cursor, and stream the open one
  tolearn/                the /tolearn skill as a Claude plugin
docs/images/              screenshots used in the READMEs
```

## Design principles

- **A ready picture, not a puzzle.** The first thing archlens shows for a change is the whole project with every
  changed place numbered and explained in a readable callout, plus arrows that follow the story across modules.
  Clicking around is for going deeper, not for finding out what happened.
- **Exact where possible, a model only where needed.** archlens parses code with tree-sitter and resolves calls,
  messages and inheritance itself. Lector gets that exact map, so a model only writes prose and lessons, never
  guesses which files a request passes through.
- **Simple pictures that match the words.** Lector's diagrams are flat boxes and arrows, one part per bullet, and
  the narration lights up exactly the part and the words it is about.
- **Code first, games optional.** Lector's learning games (guessing first, predictions, recall questions, spaced
  review) follow well-studied effects, but they can all be switched off: the main job is understanding code.
- **Your data stays yours.** Lector keeps lessons in a database only you can read, keeps project code in the
  browser, and sends only an outline and the parts you open to the model.

## Status

Both are working tools, tested on real projects (C#, TypeScript, Python). archlens has a pytest suite.
Lector is a single page with no build step. archlens reads code syntactically with tree-sitter, not with a
compiler: calls through dynamic dispatch or into frameworks are listed as external.

## Licenses

archlens vendors [ELK](https://eclipse.dev/elk/) (elkjs 0.10.0, EPL-2.0); its license is in
`archlens/archlens/web/vendor/ELK-LICENSE.md`. Lector loads DOMPurify and Google Fonts from CDNs;
archlens loads Google Fonts in its Collage look only. No license has
been chosen yet for the rest of this repository.
