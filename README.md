![archlens + Lector: a map of your code, and a narrated lesson about any part of it](docs/images/cover.gif)

# archlens + Lector

Coding agents write code faster than people can read it. These two tools give the understanding back: what the code is made of, what a change did to it, and what the agent
has just told you. They run on your computer, on the Claude or Cursor plan you already have, and they work together:

- **[archlens](archlens/)** draws any git repository as a map you can walk through, and lays a change on top of it:
  your uncommitted work, a branch or a pull request. It answers *where* and *what changed*. The map is read from the code itself, without a model.
- **[Lector](lector/)** follows your **conversations with Claude Code, Cursor and Grok live** and explains any reply you choose: in one sentence, straight, one thing after another, or as a scene in an
  imagined place. It also turns a topic, a piece of code, a diff, a whole project or a chat into a narrated lesson with moving pictures. It answers *how it works* and *why*, out loud.

| you want to | use | begin with |
| --- | --- | --- |
| understand what an agent has just answered or done | Lector | **Explain this** under its reply |
| see what a branch or a pull request really changes | archlens | the map with the scope *branch* or *pull request* |
| find your way in a repository you do not know | archlens | "where are the invoices" in the field under the map |
| check a change before the review | archlens | `archlens review`: findings with file and line, no model needed |
| give your own agent the exact architecture | archlens | `archlens mcp`: 23 tools |
| learn a topic, or have code explained aloud | Lector | **New** |

**[Quick start](#quick-start)** · **[Documentation](docs/README.md)** · [Commands](docs/cli.md) · [Configuration](docs/configuration.md) · [Security and privacy](docs/security.md) ·
[When something does not work](docs/troubleshooting.md) · [Architecture](docs/architecture.md) · [Development](docs/development.md)

They meet in the conversation. When you talk about code with Claude Code or Cursor, the change appears on the map next to
the chat, and an agent draws on that map whatever makes the matter clear, while Lector tells it.
Pick anything on the map, ask a question by voice, and Lector starts a lesson about exactly those pieces.

Both are the same plain program, light or dark, and what they show has one look, **Collage**: cream paper, black engraving and flat grainy inks. Every picture in it is drawn and
animated in code. [How the look works](docs/collage.md).

## Lector: lessons with pictures that move

![Six moving pictures: a queue on a belt, one message sent to three places, a race between cache and database, a gate that checks a token, an agent loop, and JSON turning into an object](docs/images/moving-pictures.gif)

While the narrator speaks, a small picture plays what the sentence says: a queue drains, a token is refused, a cache
wins the race. There are 140 ready mechanisms and 20 general forms, and more than 250,000 ways to print each scene, so
slides rarely look alike.

![A slide: who asks whom, from the program to the model and the database, with the new term and the model's own words beside it, and the narration under it](docs/images/lector-slide.jpg)

- **Lessons** from a topic, pasted code, dropped files or a `git diff`, in English or Polish.
- **Word by word**: the part of the diagram, the bullet, the exact words and the code line light up as they are read.
- **Go deeper**: select any phrase or label for a quick answer or a new branch. Every branch grows a topic tree.
- **Projects**: an atlas of a whole application, with entry points you can trace through the code.
- **Chats**: `/tolearn` sends a chat to Lector as a lesson.
- **Slides from everything**: an explanation, a conversation or a day becomes slides with a voice.
- **Planned before they are written**: a model first decides what every slide makes clear, what stands on it and where. You can read that plan and change it in your own words.
- **Days**: what you worked on each day in all conversations, and [a map of the day](lector/README.md#days-what-you-worked-on-and-a-map-of-the-day): achieved, thought, open, and what follows from it.
- **Library**: [everything that was explained](lector/README.md#the-library-patterns-and-notes), as a list to sort and tidy up, as covers, or as one map.
- **Your plan**: lessons run on your Claude plan or your Cursor plan.
- **Check questions**, optional: guess first, predictions, recall questions, spaced review.

## Lector: your conversation with an agent, live

![The agent's reply on the left, the scene that explains it on the right](docs/images/lector-world.jpg)

Opened from its local server, Lector shows the conversation you are having with Claude Code, Cursor or Grok as it happens:
what the agent answers, what it is doing now, when it waits for your decision. All your conversations are on one list, with a small
[add-on for the browser](lector/README.md#all-conversations-from-claude) also those from claude.ai and Claude Code in the cloud, and one
search goes through every word said in them. When a reply is hard to follow, choose
**Explain this** on it, on one paragraph or on a few words. The answer stands right under it: one sentence, then two to four small pictures that show the thing itself, each with one sentence and with the number that also stands at the words of the message it is about. [How it works](lector/README.md#conversations-with-agents-live).

![The answer under the reply: one sentence and four small pictures, nobody hears the cancellation, the money arrives, two places say different things about the invoice, and the proposed fix, each with one sentence](docs/images/lector-here.jpg)

One of the pictures gone into, right under all of them:

![The third picture taken apart under the row: where the program decides, as code, what still goes wrong, and what to tell the agent](docs/images/lector-into.jpg)

- **You never leave the message.** Any of the pictures can be gone into where it stands, or all of them listened to. When you want the whole matter, the page begins with the very same pictures and goes on from them.
- **It reads what you want from how you ask.** "Give me a simple example" gets an example and nothing around it, "in short" the point, "in depth" a page that goes further.
  "From now on always…" is kept for every later answer. There is nothing to set first.
- **46 tools, one at a time**: the agent takes the one that shows the matter soonest, from code line by line with its values to states you click through.
- **Several things together**: mark lines, figures or cards and ask about exactly these.
- **Remember a passage as one picture**: every item becomes a figure in one scene, and you cover the names to see what has stayed.
- **It looks before it answers**: ask on about the code, and the model searches and reads the project and the earlier messages itself. Under the answer stand the files it read.
- **A plain question about a whole project**: "how does this work?", from **New**, from a conversation that has no words of its own, or on the map with nothing picked.
- **Specifics**: which tools, commands, limits and prices there really are, by name, looked up on the web and in the project, without comparisons and invented scenes.
- **Correct this**: a remark changes the explanation in its place, in the whole or in one card, and the earlier version is one key away.
- **Straight**, for the whole matter, at three depths, with a voice that you can stop and send back. It is one page to scroll, or, for who likes it better, one card after another:
  the answer and its picture first, then code explained at its lines, and every question answered under the part it is about.
- **One by one**: ask about all 15 consumers and you get all 15, found in the code, each with what it does, receives, sends and answers for.
- **A world with a turn**: the same events in an imagined place. Each scene has its own landmark, joined to the last one by *but* or *so*. The scene that settles the
  question stays covered until the clues are told.
- **A fractal**: the whole in one sentence, which falls into a few parts, each of which falls into a few parts again. Move through it on a living spiral, by zooming, or in three other ways.
- **A map of thoughts**: everything explained keeps its own place on one map. Walk it, find a thought by a word, see the way
  that leads from one thought to another, connect two of them and ask what joins them, or keep the whole map as a picture.

![The map of thoughts: every explanation is a card with its own picture, each branch a country of coloured paper, dotted threads where the same thing comes back](docs/images/lector-tree.jpg)

Two topics that were typed into **New**: the first screen is the whole answer, and each part below it shows its code and its picture together.

![Big-O: on the left the answer with a table of all six classes for 16 and 32 orders, on the right the part with a slider for the number of elements, the waiting times and their chart](docs/images/lector-page-bigo.jpg)

![The Strategy pattern: on the left the answer with the same task with an if and with Strategy, on the right code told piece by piece, with the drawing of who asks whom beside it](docs/images/lector-page-strategy.jpg)

Which research this rests on, and how sure we are of each finding: [How the explanations are built](docs/learning.md).

## Together: the change you talk about, told on the map

![The conversation on the left; on the right an agent's drawing pinned to the map of the code, with the narrator's text and picture under it](docs/images/lector-map-drawing.jpg)

When an agent changes code, **Show on the map** opens the repository's map beside the reply, on the places that this reply
changed. While the agent is still writing, the map follows within about a second.

- **Lenses** look at the same map from one side, computed from the code alone: the states of an object or a saga, events and
  who hears them, who may do what, how one domain object spreads through the application, what the change does to the rest.
- **An agent draws.** *Explain on the map*, or any question, starts an agent that reads the repository with the map's own
  tools and chooses the level of abstraction itself. Its nodes hang on threads from the real places in the code.
- **Every line is checked.** archlens looks in the code for each node and arrow and marks what it cannot confirm. A thing
  that is missing, such as a role check, can be drawn too, and holds only when the code really has none.
- **Lector tells it**: a step at a time, with a voice, a moving picture and the sentence in plain words. Each explanation is a
  branch in the conversation's tree, and from it you can go on to an imagined place.

Your own Claude Code or Cursor session can draw on the map as well, through [the MCP server](archlens/README.md#agents-read-the-map-and-draw-on-it).

## archlens: the map of a repository and its changes

![From what the product does to the parts of the system, down into one of them and its code, back up, and then the life of an invoice played on the map](docs/images/archlens-levels.gif)

It opens on the whole system: one poster for each part, a sentence that says what the part is for, and what the parts
send each other. From there one camera goes down to the classes, to what each can do, and to the lines of code that say the most.
The change is on every level: green added, yellow modified, red removed, a lilac edge for code that depends on something changed.

- **Say what you want to see.** Type "where are the invoices" or "who can approve an invoice", in English or Polish. While you
  type, the field shows what it can mean and why; `Enter` shows it, one click picks another meaning.
- **Things move through the code.** An invoice travels through every place that handles it, envelopes fly to those who listen and fall
  when nobody does, a request passes the gate and brings the answer back, a stamp hops from state to state, a bell rings where a change is felt.
- **What the product does**: one level above the system stand the use cases, in the words of the people who use it. Come closer to a step, and you are in the code that carries it out
  ([more](archlens/README.md#what-the-product-does-the-use-cases-above-the-map)).
- **In steps and in plain words**: every scene starts with one sentence that sums it up, and can be told aloud.

![What the product does: the cards "Submit an invoice" and "Approve an invoice", each with its steps, the lines that carry them out, what holds and what happens when it does not work](docs/images/archlens-business.jpg)

![Where the invoices are: the parts that show, accept, change, store and announce an invoice, and the invoice travelling between them](docs/images/archlens-scene.jpg)

- **Any scope**: uncommitted, staged, branch, pull request, or any range of commits.
- **The change, step by step**: numbered notes follow the story across modules, with the changed lines and the reason.
- **Flow**: what a method calls and publishes, and which consumers handle the message.
- **Ideas**: the notes, the drawings, what is worth checking and the open questions of a change as one map of thoughts.
- **Review**: goal, blast radius and rule findings, for example a message nobody consumes or a missing migration.
- **Questions**: ask on the map, also about the whole project with nothing picked, or from any chat through the MCP server with 23 tools.
- **To share**: one self-contained HTML file, a pull-request description, or a short brief for chat.
- **Languages**: C#, TypeScript and JavaScript, Python, Java, Go.

## Screens

The archlens maps show a small invoicing app (an ASP.NET Core API with a MassTransit saga) with one uncommitted change: an
invoice can be cancelled. The project atlas in Lector is of the same app. All conversations in the pictures are invented.

| archlens | Lector |
| --- | --- |
| ![One step of the change explained on the map](docs/images/archlens-explained-changes.jpg) | ![A slide with a change in C# code, a remark at every line, and the layers it goes through](docs/images/lector-code-slide.jpg) |
| The change, one step at a time: what changed here, the line that proves it, and the way to the next step. | A code slide: what goes away and what takes its place, a remark at each line, and the layers behind it. |
| ![The panel of a member: its new code, what it sends, what it calls and who calls it](docs/images/archlens-inspector.jpg) | ![The project atlas from archlens with the explained change](docs/images/lector-project-changes.jpg) |
| The panel on the right: every member opens to its body or its diff, with its calls and callers. | The project atlas from archlens, with the change and a lesson about it. |
| ![Flow: from the cancel endpoint through the service to the message it publishes](docs/images/archlens-flow.jpg) | ![The map of areas, the entry points with Trace, and the patterns found](docs/images/lector-project-atlas.jpg) |
| Flow: a call graph that crosses messages, from publish to consume. | Entry points with **Trace ▶** along the real path, and the patterns found. |
| ![A picked type and its answer beside the map: one sentence, and small pictures of what cancelling changes and who does not hear of it](docs/images/archlens-answer.jpg) | ![The gallery of drawings, each with a button to explain it](docs/images/lector-moving-pictures.jpg) |
| Pick arrows, cards and members and press `E`: the answer comes beside the map. Or have it drawn on the map, or take it to Lector. | The gallery: every mechanism, with **Another print** and **Explain it**. |

## How they fit together

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Georgia, serif", "lineColor": "#8a8272", "edgeLabelBackground": "#f7f4ed", "textColor": "#1a1917"}}}%%
flowchart LR
    repo[("Git repository<br/>working tree · branch · PR")] --> archlens["archlens<br/>map + change overlay"]
    archlens -- "/explain-changes:<br/>exact atlas + CHANGES card" --> db[("Lector's database")]
    agent["Claude Code · Cursor<br/>your conversation"] -- "read live" --> lector["Lector<br/>narrated lessons and scenes"]
    agent -- "MCP: reads the map,<br/>draws on it" --> archlens
    archlens == "the map beside the chat,<br/>drawings checked with the code" ==> lector
    archlens -- "Take this to Lector:<br/>picked cards, members, connections" --> outbox[["~/.archlens/outbox"]]
    outbox -- "taken by the open Lector" --> lector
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
    class chat,agent rose
```

| from | to | how | what arrives in Lector |
| --- | --- | --- | --- |
| archlens | Lector | `/explain-changes` in Claude Code | the project's **exact atlas** (areas from real modules, entry points with their file and line, the files every request passes through) and a **CHANGES** card with a "Lesson about this change ▶" button |
| archlens | Lector | the speech bubble beside the question field on the map (**Take this to Lector**) | a pack with the code of what you picked, how the pieces connect and what the change did to them; the open Lector starts the lesson within a second, and archlens opens Lector when it is closed |
| Claude Code, Cursor | Lector | `python lector/serve.py` | the conversation as it happens; **Explain this** on a reply, a paragraph or selected words |
| Claude Code, Cursor | archlens in Lector | **Show on the map** beside a reply | the repository's map at the places the reply changed, lenses, and drawings an agent makes for your question |
| Claude Code, Cursor | archlens | `archlens mcp` | your agent reads the exact model and draws on the map with `draw_on_map` |
| any chat | Lector | `/tolearn` | the chat's question, conclusions and key code, as a lesson waiting in the inbox |

The inside of both, module by module, is in [Architecture](docs/architecture.md); the formats and addresses they use to talk to each other are in [Interfaces](docs/api.md).

## Quick start

You need Python 3.10+ and git. Clone this repository, then start both apps in their newest version:

- **Windows**: double-click `start.cmd`. Drop a project's folder on it to open that project on the map.
- **macOS**: double-click `start.command`.
- **Any system**, from a terminal:

```powershell
python start.py
```

The map opens at <http://127.0.0.1:7317> and Lector at <http://127.0.0.1:7331>. The first start installs what is needed into
`archlens/.venv`; later ones take a few seconds. Every start fetches the newest `main` and replaces the older copy of the two apps that
may still run. It never stops another program, and never touches work of yours that is not in `main`: then it starts
what the folder holds, and says so.

| command | what it does |
| --- | --- |
| `python start.py C:\path\to\repo` | the same, and this project becomes the default one on the map |
| `python start.py --check` | says what works on this computer and what does not: versions, ports, who is signed in, how many conversations each source gives. It prints no text of any conversation |
| `python start.py --stop` | stops both |
| `python start.py --no-fetch` | starts what the folder holds |

**Settings** in both apps say which version runs. When a newer one is there, **Update** fetches it, starts both apps again and
refreshes the page. The page also says when the folder already holds newer code than the running program.

Every option of `start.py` and of the two apps is in [Commands](docs/cli.md). When a start does not work, look at [When something does not work](docs/troubleshooting.md#starting).

To run one app alone, see [archlens/README.md](archlens/README.md#install) and [lector/README.md](lector/README.md#running-it).
Lector also runs without any server, as a Claude artifact within your Claude plan; that page also says how to publish your own copy and
install `/tolearn`.

## The look

Collage is the main look of what both apps show, and new pictures are designed for it first. The program around it is the same in both, light or dark. There are side looks too:
a dark one, a black one for AR glasses, where black is see-through, and in archlens Porcelain and Two inks. The inks, the
type and the rules for new pictures are in [docs/collage.md](docs/collage.md).

## Repository layout

```
start.py                  both apps in their newest version; start.cmd and start.command call it
archlens/                 the map: Python backend (tree-sitter, git) + vanilla JS viewer (ELK layout)
  archlens/               the package
    cli.py, workspace.py  the commands, and how a scope becomes a model
    gitscope.py           what changed: working tree, index, branch, pull request, a range of commits
    langs/                one reader for each language: C#, TypeScript and JavaScript, Python, Java, Go
    modules.py            the parts of a system, from its project files
    analyzer.py           joins the files: types, calls, messages, inheritance, and the two sides of a change
    enrich.py, goal.py, categorize.py    what a change is for, and the pieces it falls into
    rules.py, review.py   the architecture findings, and the pack for a review
    notes.py, describe.py, explain.py    the notes on a change, the digest for an agent, the short brief and the description of a pull request
    query.py              callers, flows, paths and the reach of a change
    lenses.py             ready ways to look: states, events, roles, one object, the change
    business.py, facts.py    what the product does: the use cases a model writes, each step checked against the code, and what the model is told about it
    scenes.py             what moves through the code, told in steps: a thing, a life, a request, messages, a change
    intent.py             what somebody wants to see, from a question in their own words
    drawings.py, look.py  drawings on the map, each node and arrow checked against the code
    agent_tools.py        23 tools for an agent; mcp_server.py: over standard input and output; artist.py: the agent that archlens starts to draw
    server.py             the page and its addresses; projects.py: the projects it can switch between, and the default one
    shot.py, usage.py     the answers in the page, and the plan they run on
    export.py             the map as one HTML file
    lector.py, open_lector.py    the atlas and the packs for Lector, and starting it when it is closed
    shared/               what both servers use; Lector imports it from here, and it needs nothing but Python
      brief.py, seek.py     what a whole project is in a few pages, and what a model may search and read while it answers
      signin.py, settings.py    signing in from the page, and the common settings
      marks.py                  what was learned from the pictures that the model has drawn
      models.py             the one way to Claude Code, Cursor and the API
      hosts.py              the server of both apps, and which requests it answers
      version.py            which version runs and whether there is a newer one
  archlens/web/           the viewer: index.html, app.js, app.css, vendored ELK
    words.js              every text of the page in Polish and English
    board.js              lenses and drawings over the map
    levels.js             the system seen from far, and the camera from there down to the code
    business.js           the use cases above it, and the way from a step into the code
    scene.js              the scenes on the map, and the field that understands a question
    aim.js                what somebody wants, read from how they ask: the size, the form, the language, in both apps
    kit.js, shot.js       small tools to show one thing with, and the short answer that uses one of them, in both apps
    strip.js              an answer in two to four small pictures, in both apps
    here.js               that answer beside the map
    guide.js              what somebody wants, kept as text for a model, in both apps
    press.js, prints.js   the printing press of Collage: 358 figures, 12 inks, printed diagrams
    free.js               a picture that the model invents for one matter, sees and puts right
    plate.js, real.js     the picture that stands in an answer, and the answer with concrete things and where they were found
    mind.js               the map of thoughts, for a change in archlens and for a conversation in Lector
    stage.js              the working model: real parts on a stage, one case step by step, in Lector
    fresh.js              the version in Settings and the update, in both apps
    program.css           the colours and letters of the program around that, in both apps
    looks.css             Collage and the side looks
  tests/                  pytest suite
  tools/eval/             the cases with a known mistake, and the measurement of the rules
  .claude/commands/       the commands for Claude Code: /explain-changes, /explain-in-chat, /review-changes, /to-lector
lector/
  web/                    Lector's page: React and TypeScript, built into one file that is kept here too (dist/index.html), so nobody needs Node to run it
    src/features/           one folder for each: conversations, days, explain, lessons, projects
    src/shared/, src/app/   what more than one of them needs, and the frame around them
    deck/                   what a model is asked for, how its answers are read, and the drawings that are made of them
  beside.py               finds archlens, whose shared modules Lector uses
  serve.py                starts the local server and gathers the addresses; each folder below lists its own in routes.py
  conversations/          what was said to the agents
    sources/                one file for each place where Claude Code, Cursor, Grok or claude.ai keep conversations
    chats.py, live.py       put them together into one list, and stream the open one
    turns.py, reading.py    what was said, as the page shows it; reading files and databases of other programs
    cursor_state.py         the form in which newer versions of Cursor keep a conversation
    find.py                 the search in every word of every conversation
    kept.py, exports.py     keep claude.ai conversations whole, and take them from the file of Claude's Export data
    cloud.py                takes in what the add-on for the browser (addon/) brings from Claude's servers
  days/                   what was said on each day, and the kept maps of the days
  projects/               the project behind a conversation
    known.py                the projects behind the conversations, for questions about one of them
    around.py               what the names in a message are in the project: where they are defined and who uses them
    every.py                all things of a kind in the project, with what reaches them and what they send on
    maps.py                 the archlens map beside a conversation
  explain/                the questions to a model (answers.py), what was explained, one file for each tree (trees.py), and what is sent from the map (packs.py)
  vendor/                 DOMPurify, and the readers for the storage of Chromium
  tolearn/                the /tolearn skill as a Claude plugin
  tests/                  pytest suite; the tests of one feature are in its folder
e2e/                      both apps in a real browser, on an invented computer with invented conversations
evals/                    are the answers good? Asked with a real model, and judged
docs/                     the documentation; its first page is docs/README.md
  cli.md, configuration.md, troubleshooting.md, security.md    for using the apps
  architecture.md, api.md, development.md                      for changing them and building on them
  collage.md              the look: inks, type, motion, how to add a picture
  learning.md             the research behind the explanations
  eval-review.md          the architecture findings, and how they were measured
  images/                 pictures used in the documentation
.github/workflows/        the tests on Linux, Windows and macOS
```

## Design principles

- **The fastest way to understand wins.** Every screen, button and default answers one question: does somebody with two minutes grasp the agent's reply sooner
  with it? What does not help is folded away or gone. Short comes first, and depth is one key away.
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
  sends the model only an outline and the parts you open. What is read, kept and sent, and who can reach the servers: [Security and privacy](docs/security.md).

## Status

Both are working tools, tested on real projects (C#, TypeScript, Python). Neither has to be built to run: the page of archlens is plain files, and Lector's is kept here already built. Every push runs the tests of
both on Linux, Windows and macOS, starts them from nothing with `start.py`, and opens them in a browser. One of the tests
keeps keys, home folders and private conversations out of the repository. archlens reads code syntactically with tree-sitter, not with a compiler: calls through dynamic dispatch or
into frameworks are listed as external.

## Licenses

archlens vendors [ELK](https://eclipse.dev/elk/) (elkjs 0.10.0, EPL-2.0); its license is in
`archlens/archlens/web/vendor/ELK-LICENSE.md`. Lector carries [DOMPurify](https://github.com/cure53/DOMPurify) (3.5.0,
Apache-2.0 or MPL-2.0); its license is in `lector/vendor/dompurify/LICENSE`. It also carries two readers for the storage of Chromium by CCL Forensics,
`ccl_chromium_reader` and `ccl_simplesnappy`, under the MIT license, which stands at the top of their files. Both apps load Google Fonts, archlens only in
Collage, with system faces when there is no network. No license has been chosen yet for the rest of
this repository.
