![archlens + Lector: a map of your code, and a narrated lesson about any part of it](docs/images/cover.gif)

# archlens + Lector

Two tools for understanding code quickly, built to work together:

- **[archlens](archlens/)** draws any repository as a map you can walk through, and lays a change on top of it:
  your uncommitted work, a branch or a pull request. It answers *where* and *what changed*.
- **[Lector](lector/)** turns a topic, a piece of code, a diff, a whole project or a chat into a narrated lesson with
  moving pictures. It answers *how it works* and *why*, out loud. It also follows your **conversations with Claude Code
  and Cursor live** and explains any reply you choose as a scene in an imagined place.

Pick anything on the map, ask a question by voice, and Lector starts a lesson about exactly those pieces.

Both share one look, **Collage**: cream paper, black engraving and flat grainy inks. Every picture in it is drawn and
animated in code. [How the look works](docs/collage.md).

## Lector: lessons with pictures that move

![Six moving pictures: a queue on a belt, one message sent to three places, a race between cache and database, a gate that checks a token, an agent loop, and JSON turning into an object](docs/images/moving-pictures.gif)

While the narrator speaks, a small picture plays what the sentence says: a queue drains, a token is refused, a cache
wins the race. There are 140 ready mechanisms and 20 general forms, and more than 250,000 ways to print each scene, so
slides rarely look alike.

![A slide: the title and bullets on the left, the printed diagram on the right, the narration under it](docs/images/lector-slide.jpg)

- **Lessons** from a topic, pasted code, dropped files or a `git diff`, in English or Polish, 3 to 20 slides long.
- **Word by word**: the part of the diagram, the bullet, the exact words and the code line light up as they are read.
- **Go deeper**: select any phrase or label for a quick answer or a new branch. Every branch grows a topic tree.
- **Projects**: an atlas of a whole application, with entry points you can trace through the code.
- **Chats**: `/tolearn` sends a chat to Lector as a lesson.
- **Your plan**: lessons run on your Claude plan or your Cursor plan.
- **Learning games**, all optional: guess first, predictions, recall questions, spaced review.

## Lector: your conversation with an agent, live

![The agent's reply on the left, the scene that explains it on the right](docs/images/lector-world.jpg)

Opened from its local server, Lector shows the conversation you are having with Claude Code or Cursor as it happens:
what the agent answers, what it is doing now, when it waits for your decision. When a reply is hard to follow, choose
**Explain this** on it, on one paragraph or on a few words. You are taken to a place where the same thing happens in
front of you, tied to the agent's exact words. Every question you add grows the conversation's tree.
[How it works](lector/README.md#conversations-with-agents-live).

## archlens: the map of a repository and its changes

![The whole project map: a sheet of paper for each module, a card for each type, orange bands for messages](docs/images/archlens-map.jpg)

Each module is a sheet of coloured paper, each type a card that lists its members. Card headers show the change: green
added, yellow modified, red removed, a lilac edge for code that depends on something changed.

- **Any scope**: uncommitted, staged, branch, pull request, or any range of commits.
- **The change, step by step**: numbered notes follow the story across modules, with the changed lines and the reason.
- **Flow**: what a method calls and publishes, and which consumers handle the message.
- **Review**: goal, blast radius and rule findings, for example a message nobody consumes or a missing migration.
- **Questions**: ask on the map, or from any chat through the MCP server with 14 tools.
- **To share**: one self-contained HTML file, a pull-request description, or a short brief for chat.
- **Languages**: C#, TypeScript and JavaScript, Python, Java, Go.

## Screens

The maps and the project atlas show a small demo shop (an ASP.NET Core API, a MassTransit worker and a Next.js page)
with one uncommitted change: customers can cancel an order, and the worker refunds it.

| archlens | Lector |
| --- | --- |
| ![One step of the change explained on the map](docs/images/archlens-explained-changes.jpg) | ![A slide with C# code, its diagram and a live picture](docs/images/lector-code-slide.jpg) |
| The change, one step at a time: what changed here, the line that proves it, and the way to the next step. | A code slide: the code, the diagram and a live picture for the sentence being read. |
| ![Inspector: the new endpoint, what it publishes, calls and who calls it](docs/images/archlens-inspector.jpg) | ![The project atlas from archlens with the explained change](docs/images/lector-project-changes.jpg) |
| Inspector: every member opens to its body or its diff, with its calls and callers. | The project atlas from archlens, with the change and a lesson about it. |
| ![Flow: from the cancel endpoint through a message to the worker and the refund](docs/images/archlens-flow.jpg) | ![Entry points with Trace, and the patterns found](docs/images/lector-project-atlas.jpg) |
| Flow: a call graph that crosses messages, from publish to consume. | Entry points with **Trace ▶** along the real path, and the patterns found. |
| ![Ask Lector: two connections and a type picked, with a question](docs/images/archlens-ask-lector.jpg) | ![The gallery of moving pictures, each with a lesson button](docs/images/lector-moving-pictures.jpg) |
| Ask Lector: pick arrows, cards and members, then ask by text or voice. | The gallery: every mechanism, with **Another print** and a lesson about it. |

## How they fit together

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Georgia, serif", "lineColor": "#8a8272", "edgeLabelBackground": "#f7f4ed", "textColor": "#1a1917"}}}%%
flowchart LR
    repo[("Git repository<br/>working tree · branch · PR")] --> archlens["archlens<br/>map + change overlay"]
    archlens -- "/explain-changes:<br/>exact atlas + CHANGES card" --> db[("Lector's database")]
    archlens -- "Ask Lector:<br/>picked cards, members, connections" --> outbox[["~/.archlens/outbox"]]
    outbox -- "watched by the<br/>Lector desktop app" --> lector["Lector<br/>narrated lessons"]
    outbox -- "/to-lector in Claude Code" --> db
    chat["any Claude chat"] -- "/tolearn" --> db
    db --> lector
    classDef paper fill:#fffdf7,stroke:#1a1917,stroke-width:2px,color:#1a1917
    classDef sky fill:#8fc3e6,stroke:#1a1917,stroke-width:2px,color:#1a1917
    classDef orange fill:#f0913a,stroke:#1a1917,stroke-width:2px,color:#1a1917
    classDef yellow fill:#f3c93f,stroke:#1a1917,stroke-width:2px,color:#1a1917
    classDef rose fill:#dd7f9c,stroke:#1a1917,stroke-width:2px,color:#1a1917
    class repo paper
    class archlens sky
    class lector orange
    class db,outbox yellow
    class chat rose
```

| from | to | how | what arrives in Lector |
| --- | --- | --- | --- |
| archlens | Lector | `/explain-changes` in Claude Code | the project's **exact atlas** (areas from real modules, entry points with their file and line, the files every request passes through) and a **CHANGES** card with a "Lesson about this change ▶" button |
| archlens | Lector | **Ask Lector** on the map (text or voice) | a pack with the code of what you picked, how the pieces connect and what the change did to them; the installed Lector app starts the lesson within two seconds |
| Claude Code, Cursor | Lector | `python lector/serve.py` | the conversation as it happens; **Explain this** on a reply, a paragraph or selected words |
| any chat | Lector | `/tolearn` | the chat's question, conclusions and key code, as a lesson waiting in the inbox |

## Quick start

**archlens** (Python 3.10+ and git):

```powershell
cd archlens
py -m venv .venv
.venv\Scripts\python -m pip install -e .
.venv\Scripts\archlens serve C:\path\to\repo
```

It opens <http://127.0.0.1:7317>, where you pick a scope. More in [archlens/README.md](archlens/README.md).

**Lector** is one HTML page that runs as a Claude artifact, within your Claude plan. To run it locally, and to use a
Cursor plan or live conversations with agents:

```powershell
python lector/serve.py
```

It opens at <http://127.0.0.1:7331>. How to publish your own copy and install `/tolearn`:
[lector/README.md](lector/README.md).

## The look

Collage is the main look of both apps, and new screens are designed for it first. The Look list also has four side
looks: Classic (black, for AR glasses, where black is see-through), Porcelain, Graphite and Two inks. The inks, the
type and the rules for new pictures are in [docs/collage.md](docs/collage.md).

## Repository layout

```
archlens/                 the map: Python backend (tree-sitter, git) + vanilla JS viewer (ELK layout)
  archlens/               package: language extractors, git scopes, analyzer, notes, review, MCP, server
  archlens/web/           the viewer: index.html, app.js, app.css, vendored ELK
    press.js              the printing press of Collage: 63 figures, 12 inks, printed diagrams
    looks.css             Collage and the side looks
  tests/                  pytest suite
  .claude/commands/       /explain-changes, /explain-in-chat, /review-changes and /to-lector for Claude Code
lector/
  index.html              the whole Lector app (one file, published as a Claude artifact)
  sync_press.py           copies press.js into index.html after an edit
  serve.py                local server: Claude or Cursor as the usage source
  chats.py, live.py       read conversations from Claude Code and Cursor, and stream the open one
  tolearn/                the /tolearn skill as a Claude plugin
  tests/                  pytest suite
docs/collage.md           the look: inks, type, motion, how to add a picture
docs/images/              pictures used in the READMEs
```

## Design principles

- **A ready picture, not a puzzle.** archlens shows the whole project with every changed place marked. Clicking
  around is for going deeper, not for finding out what happened.
- **Exact where possible, a model only where needed.** archlens parses code with tree-sitter and resolves calls,
  messages and inheritance itself. A model only writes prose and lessons; it never guesses which files a request
  passes through.
- **Pictures that say what the words say.** Each bullet owns one part of the diagram, and an engraving stands beside
  the thing it names. When a sentence describes a mechanism, the picture plays it.
- **Colour belongs to the drawings.** The page stays black on paper, so the eye goes to the picture.
- **Code first, games optional.** The learning games follow well-studied effects, and all of them can be switched off.
- **Your data stays yours.** Lector keeps lessons in a database only you can read and project code in the browser. It
  sends the model only an outline and the parts you open.

## Status

Both are working tools, tested on real projects (C#, TypeScript, Python), and both have a pytest suite. Neither has a
build step. archlens reads code syntactically with tree-sitter, not with a compiler: calls through dynamic dispatch or
into frameworks are listed as external.

## Licenses

archlens vendors [ELK](https://eclipse.dev/elk/) (elkjs 0.10.0, EPL-2.0); its license is in
`archlens/archlens/web/vendor/ELK-LICENSE.md`. Both apps load Google Fonts, archlens only in Collage, with system
faces when there is no network; Lector also loads DOMPurify from a CDN. No license has been chosen yet for the rest of
this repository.
