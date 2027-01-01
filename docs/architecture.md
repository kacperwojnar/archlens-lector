# Architecture

What the repository is made of, how data goes through it, and which file does what. For setting up and changing it, see
[Development](development.md); for the exact addresses and formats, see [Interfaces](api.md).

- [Two apps, one computer](#two-apps-one-computer)
- [archlens: from files to the map](#archlens-from-files-to-the-map)
- [Lector: from conversations to an explanation](#lector-from-conversations-to-an-explanation)
- [How a question reaches a model](#how-a-question-reaches-a-model)
- [How the two apps meet](#how-the-two-apps-meet)
- [What both apps share](#what-both-apps-share)
- [Every module](#every-module)
- [Decisions and their price](#decisions-and-their-price)

## Two apps, one computer

| | archlens | Lector |
| --- | --- | --- |
| question it answers | where is it, and what changed | how does it work, and why |
| server | `archlens serve`, Python 3.10+, port 7317 | `python lector/serve.py`, Python 3.10+, port 7331 |
| needs | git, and tree-sitter with six grammars | only the standard library of Python; git for questions about code |
| page | `archlens/archlens/web/`, several plain files | `lector/web/`, React and TypeScript, built into one file |
| also runs as | one HTML file (`archlens export`), an MCP server (`archlens mcp`) | a Claude artifact, without any server |
| keeps | notes and drawings in the repository's `.git`, the list of projects and the usage in `~/.archlens` | explanations, days and the search index in `~/.lector` |

Neither has to be built to run: what is in the repository is what the browser loads. The page of archlens is plain files; Lector's is built from `lector/web`, and the built file is kept beside its sources. Both servers use `http.server` from Python, answer only
on this computer, and there is no server of ours behind them. A model is reached through a program that you have signed in to.

```mermaid
flowchart LR
    subgraph computer["your computer"]
        repo[("git repository")]
        talks[("files of Claude Code,<br/>Cursor and the browser")]
        arch["archlens<br/>:7317"]
        lector["Lector<br/>:7331"]
        shared[("~/.archlens<br/>settings, projects, outbox")]
        kept[("~/.lector<br/>trees, days, search")]
        cli["claude · agent<br/>signed-in programs"]
    end
    model(("the model"))
    repo --> arch
    talks -- "read only" --> lector
    repo -- "code a reply is about" --> lector
    arch <--> shared
    lector <--> shared
    lector <--> kept
    arch -- "served inside Lector<br/>under /map/" --- lector
    arch --> cli
    lector --> cli
    cli --> model
```

## archlens: from files to the map

```mermaid
flowchart TB
    scope["gitscope.py<br/>two snapshots and the changed files"] --> parse["langs/*<br/>types, members, calls, routes, messages"]
    manifests["modules.py<br/>manifests to modules"] --> model
    parse --> model["analyzer.py<br/>names resolved, base and head compared"]
    model --> enrich["enrich.py<br/>goal, clusters, findings, walk, notes"]
    enrich --> ws["workspace.py<br/>one repository, models kept by their stamp"]
    ws --> views["lenses.py · scenes.py · intent.py · drawings.py · business.py"]
    ws --> tools["agent_tools.py · query.py<br/>23 tools"]
    ws --> text["review.py · explain.py · describe.py<br/>notes.py (digest) · lector.py"]
    views --> server["server.py"]
    tools --> server
    tools --> mcp["mcp_server.py<br/>over stdio"]
    server --> page["web/<br/>the viewer"]
    ws --> file["export.py<br/>one HTML file"]
    text --> cli["cli.py"]
```

1. **A scope is two snapshots.** `gitscope.py` reads the working tree, the index or any commit. Commits are read with `git cat-file` and are never
   checked out, so a pull request can be shown without touching your files. git is always called with `GIT_OPTIONAL_LOCKS=0`, and `git diff`
   works on a copy of the index, so a commit you make at that moment never fails because of archlens. Files over 600 KB, binary files and folders such as
   `node_modules`, `bin` or `dist` are passed over.
2. **Every file is parsed by itself.** An extractor turns one source file into its types, their members, and for each member the calls, type
   references, HTTP routes and published messages. Names stay names here. Extractors exist for C#, TypeScript and JavaScript, Python, Java and Go. A grammar that
   cannot be loaded switches off only its own language.
3. **Files belong to modules.** `modules.py` finds the manifests. A file belongs to the module whose manifest is in the nearest folder above it; without
   one it is grouped by its top folder.
4. **Names are resolved** in `analyzer.py`, the way each language does it: namespaces and usings, packages and imports, `tsconfig` paths. A call
   is resolved through the declared type of its receiver: locals, parameters, fields, primary constructors, `this`, `base`. What cannot be resolved
   stays in the model as an external call and is never guessed.
5. **The change is laid over it.** The base side of the changed files is parsed too, and both sides are compared symbol by symbol. A moved type and a changed signature
   are modifications. What was removed stays in the model with the status `removed`, so it can be drawn.
6. **What needs no model is added** by `enrich.py`: the goal of the change (title of the pull request, commit messages), clusters of what belongs together, the
   [findings of the rules](eval-review.md), a walk through the change, and the notes that were stored for this scope.
7. **The result is kept** in `workspace.py` for up to six scopes. The page asks for a cheap *stamp* (HEAD, `git status`, dates and sizes of the changed files,
   date of the notes); only a new stamp makes the model be built again. That is how the map follows your edits.

**Lenses, scenes and drawings** are three ways to say something about the model:

| | made by | stands | example |
| --- | --- | --- | --- |
| **lens** (`lenses.py`) | the code alone | on a sheet over the map | the states of a saga, who may do what |
| **scene** (`scenes.py`) | the code alone | on the map itself, moving | an invoice travelling through every place that handles it |
| **drawing** (`drawings.py`) | an agent or a person | on a sheet over the map | whatever makes the question clear |

`intent.py` reads a question in Polish or English against the names of this repository and picks the scenes it can mean. No model is asked, so the
list is there while you type. A drawing may show anything, but each node and arrow names its place, and `drawings.py` looks there: see
[the levels of proof](api.md#drawings).

## Lector: from conversations to an explanation

```mermaid
flowchart LR
    files[("files of the agents")] --> chats["conversations/<br/>15 sources, one list"]
    addon["addon/<br/>in your browser"] --> cloud["cloud.py · kept.py"]
    zip["Claude's Export data"] --> exports["exports.py"] --> kept2[("claude-chats.db")]
    cloud --> kept2
    kept2 --> chats
    chats --> live["live.py<br/>a stream to the page"]
    chats --> find["find.py<br/>search.db"] --> days["days.py"]
    live --> page["web/<br/>the page"]
    days --> page
    chats --> known["known.py · around.py · every.py · maps.py<br/>the project behind a conversation"] --> page
    page -- "a question with its material" --> gen["explain/<br/>/api/generate"]
    gen --> page
    page -- "what was explained" --> trees["trees.py"]
```

1. **Reading conversations.** `conversations/sources/` has one file for each place where a program keeps its conversations, and `chats.py` puts them together. The same conversation found in two
   places becomes one entry; the place with the text wins over the place with only the title. Databases of a running program are read from a temporary copy or read-only, and nothing is written
   back.
2. **Following them.** The page opens one stream of server-sent events. `live.py` looks at the files about every 0.4 seconds and sends the list,
   the turns of the open conversation as they grow, and what the agent is doing now.
3. **Finding and counting.** `find.py` keeps the words of all conversations in one SQLite file, so the search and the calendar of days read each
   conversation once.
4. **The project behind a conversation.** `known.py` knows which folder a conversation worked in. `around.py` looks up the names from a message with `git grep`,
   `every.py` lists all things of a kind, `maps.py` opens the archlens map, `brief.py` sums up the whole project.
5. **The page writes the question.** This is unusual and worth knowing: the prompts are in the page (`lector/web/deck/*.js`, `archlens/archlens/web/shot.js`), because the page knows what is on the screen. The server only
   carries them to the model and brings back the answer as it is written.
6. **The page checks the answer.** A model writes JSON Lines. Each line is read, brought within limits and refused when it does not
   have the form it claims (`kit.js`, `engine.js`, `plate.js`, `stage.js`). Drawings are cleaned with DOMPurify, so nothing in them can load, run or link.
7. **It is kept** as a tree, one file each in `~/.lector/trees`, and a copy of the newest ones in the browser. A change is in the browser at once and in the file a moment later; what a page that was closed too soon has not sent, the next one sends. A text that was pasted lives in no program's
   files, so its words are kept in its tree too (up to 120,000 characters); the conversation is there again when the browser has lost it.

An explanation is **one page** that is scrolled, and the model is asked for it in the order in which it is read (`DK_PAGE` and `dkPageOut` in `deck/prompt.js`): first the
answer in one sentence, then one picture on which it can be seen (`key`), then the parts, and what closes it last. So the answer is there after the first two lines and not after all of them.
Nothing is written ahead of time at other depths, which is what took the longest. Cards one by one, and lessons, are still asked for as before. What is asked or changed at one part carries the first question,
the whole explanation and every earlier remark (`dkSaidSoFar`), also what the person took out by hand.

**The short answer under a message is a strip of 2 to 4 small pictures** (`strip.js`), on both pages. The model writes only data, one line for each picture: which kind it is, what stands in it, one sentence and the
words of the message that it is about. There are eight kinds, and each shows the thing itself: rows of a table or a log (`rows`), what lasts how long and which moment decides (`time`), amounts to scale (`much`), who does what with whom
(`act`), the lines that decide (`code`), a rule with two ways (`fork`), what comes round again (`loop`), what is done and what waits (`list`). `Strip.clean` brings it within limits, `Strip.draw` draws it for the width that there is. The sentences
are the explanation: what stands below them is only what they do not say. The quoted words are marked in the message with the number of the picture (`Strip.light`), as ranges and a layer over the text, so the message itself is never changed;
a quotation that does not stand there is simply not marked. **Go into it** on a picture asks for this one alone (`into` in `shot.js`), and the answer stands under the same pictures. **Listen** reads the sentences in the place where they stand.

When the whole matter is opened from such an answer, the page begins with these very pictures, at once and without a model (`fromStrip` in `cards/write.ts`, `Frames.tsx`), and the model is told that they stand there: it writes only parts that go *into* one of
them (`of`, the branch for `o.strip` in `dkPageOut`).

A remark about an explanation goes a longer way. Before anything is written, a model reads the first question, the conversation, the old
explanation and every remark, and settles what the person is after: the level, the length, what has to be there and what goes (`mdDealAsk` in `deck/mend.js`). They see it as
"This is how I understood it" and can correct it. What was settled goes before everything that was chosen earlier. When the new explanation is written, a small model holds it against
that list, and what is missing is written as a part of its own (`mdCheckAsk`).

As a Claude artifact the same page has no server. It then asks Claude through the artifact runtime and keeps lessons in the artifact's database;
everything that reads this computer is missing.

## How a question reaches a model

Both apps ask in the same way, through one file: `shared/models.py` starts Claude Code and Cursor and calls the API. Whoever asks says only what differs: the answer whole or piece by piece, how long it
may take or be silent, which tools it has, and how much it thinks. `shared/signin.py` finds the programs and the account.

```mermaid
flowchart TB
    q["a question from the page"] --> who{"whose plan?"}
    who -- "Claude" --> cc["Claude Code, started for one answer<br/>in an empty temporary folder"]
    who -- "Claude, not signed in,<br/>ANTHROPIC_API_KEY is set" --> api["Anthropic API"]
    who -- "Cursor" --> cu["Cursor CLI"]
    cc --> t{"what may it do?"}
    t -- "usually" --> none["no tools at all"]
    t -- "concretes, lessons" --> web["search of the web, nothing else"]
    t -- "a question about code" --> look["five look tools over HTTP<br/>/look/&lt;token&gt;"]
    cu --> lines["looks as lines in the answer,<br/>5 rounds at most"]
    api --> lines
```

- **Claude Code is started bare**: without your hooks, plugins, skills and MCP servers, with `--permission-mode dontAsk`, with little silent thinking (a drawing on the map and the best model get
  more), and without keeping the session. An effort set in `CLAUDE_CODE_EFFORT_LEVEL` does not count here. An older Claude Code that does not know one of these options is asked again without it.
- **Looking into the code** (`seek.py`): `search_code`, `read_file`, `list_files`, `search_conversation`, `read_message`. At most 18 looks for one
  question, 14,000 characters for each, 150,000 together. They only read, stay inside the project, and pass over private files and files that git ignores. A
  token opens them for this one question and is then forgotten.
- **Drawing on the map** (`artist.py`): the agent gets the tools of the map under `/mcp?run=<token>`, without the one that writes use cases. When the tools stay silent for 25
  seconds, or the program has none, it gets the facts in the question instead and one round of corrections.
- **Usage** is added up for each app and each account, from what the program reports.

The models are listed in [Configuration](configuration.md#accounts-and-models).

## How the two apps meet

| through | direction | what for |
| --- | --- | --- |
| `~/.archlens/settings.json` | both | language, look, whose plan, quality, standing wishes |
| `~/.archlens/marks.json` | both | marks of the pictures drawn from nothing, a sentence about the idea of each, and the rules they became |
| `~/.archlens/outbox/*.json` | archlens → Lector | the speech bubble, *Take this to Lector*. An open Lector takes the file at once and moves it to `outbox/sent`, so only one Lector gets it |
| `/map/<key>/…` on Lector's server | Lector → archlens | the whole archlens app beside a conversation. `maps.py` loads the archlens package into Lector's process; when its parsers are missing, one click installs them into `~/.archlens/lib` |
| `.git/archlens/drawings` | both | a drawing made in one is shown by the other |
| Lector's database on claude.ai | archlens → Lector | the exact atlas and a card about the change, written by `/explain-changes` |
| `start.py` | both | starts and updates them together |

archlens also works without Lector. Lector needs the folder `archlens` beside it for the modules both share, and nothing installed; without the parsers of archlens it only has no map. archlens without Lector keeps the pack and copies it, so that you can paste it.

## What both apps share

The source is always in `archlens/archlens`. Lector's server imports the modules in `shared/`; `lector/beside.py` finds them. Lector's page is built from the files of
the page of archlens themselves (`lector/web/build/shared-files.ts` gives each of them its imports), so nothing is copied; CI fails while the built page differs from its sources.

| kind | files | how Lector gets them |
| --- | --- | --- |
| server | `shared/`: `signin.py`, `models.py`, `settings.py`, `marks.py`, `hosts.py`, `version.py`, `brief.py`, `seek.py` | imports them: `from archlens.shared import …` |
| page | `web/`: `press.js`, `prints.js`, `mind.js`, `stage.js`, `fresh.js`, `aim.js`, `guide.js`, `kit.js`, `strip.js`, `plate.js`, `real.js`, `free.js`, `shot.js`, `shot.css`, `program.css` | imports them: `import { Mind } from 'archlens:mind'` |

The built page, `lector/web/dist/index.html`, is in the repository, so that a clone runs without Node. **Never edit it**: change the sources and run `npm run build` in `lector/web`.

## Every module

### archlens, the server (`archlens/archlens/`)

| file | what it is for |
| --- | --- |
| `cli.py` | the `archlens` command |
| `gitscope.py` | snapshots of a repository and the scopes made of them |
| `langs/` | one extractor for each language; `base.py` has the records they fill |
| `modules.py` | manifests to modules |
| `analyzer.py` | the model: names resolved, edges, the change |
| `enrich.py` | adds goal, clusters, findings, walk and notes to a model |
| `goal.py` | what the change is meant to do, from the pull request and the commits |
| `categorize.py` | clusters: which pieces of a change belong together |
| `rules.py` | the findings that need no model |
| `workspace.py` | one open repository; models are kept until the files change |
| `look.py` | one indexed look at a model, for lenses, drawings and tools |
| `query.py` | callers, callees, impact, message flow, paths |
| `lenses.py` | states, events, roles, objects, the change, as ready drawings |
| `scenes.py`, `intent.py` | what moves through the code, and which scene a question means |
| `business.py` | the use cases: what a model is asked for, how its lines are read, checked against the code and kept, one file for each language with the one before it |
| `facts.py` | what that model is told about the code: ways in, screens, texts, rules, states, messages |
| `drawings.py` | the format of a drawing, its check against the code, where it is kept |
| `notes.py` | the digest for an AI, the notes it writes, the outbox |
| `review.py`, `explain.py`, `describe.py` | the review pack, the short brief, the description for a pull request |
| `agent_tools.py`, `mcp_server.py` | the tools for agents, over HTTP and over stdio |
| `artist.py` | the agent that draws |
| `shot.py`, `usage.py` | one short answer; which model archlens asks, and what it used |
| `shared/models.py` | the way to a model: Claude Code, Cursor or the API, with limits and one more try |
| `shared/seek.py`, `shared/brief.py` | what a model may look up; a whole project in a few pages |
| `shared/signin.py`, `settings.py`, `hosts.py`, `version.py` | accounts, common settings, who may ask, versions and updates |
| `shared/marks.py` | what has been learned about drawing: the marks of earlier pictures and the rules they became |
| `projects.py`, `open_lector.py` | the list of projects; starting Lector when it is closed |
| `lector.py` | the atlas and the lesson for Lector |
| `server.py`, `export.py` | the local server; one HTML file |

### archlens, the page (`archlens/archlens/web/`)

| file | what it is for |
| --- | --- |
| `index.html`, `app.js`, `app.css` | the viewer: layout, cards, panel, code and diffs, flow |
| `program.css` | the colours and letters of the program in both apps, light and dark |
| `levels.js` | the system from far, and the camera down to the code |
| `business.js` | the use cases on a sheet of their own above the system, and the flight through a step into the code and back |
| `scene.js` | scenes on the map, and the field that understands a question |
| `board.js` | lenses and drawings over the map |
| `here.js` | the short answer beside the map |
| `guide.js` | what somebody wants, in their own words: which matters there are, how a model puts a wish where it belongs, how sets are kept |
| `aim.js` | what somebody wants, read from how they ask |
| `kit.js`, `shot.js`, `shot.css` | the tools an answer is shown with, and the short answer |
| `strip.js` | the answer in small pictures, and the marks at the words that they are about |
| `plate.js`, `real.js` | any other picture in an answer; concrete things by name |
| `free.js` | "Show me" drawn from nothing, for who has turned `freehand` on. The model gets no list of forms; it writes the shapes, the page prints them in Collage, measures what is cut off, covered or too small, and sends that back with a photograph. What the model then corrects is shown. At most three questions, and the first drawing stays when the looking fails. Then another question, to a model that has not drawn it, marks the picture; nobody waits for that or has to press anything. After every four pictures the marks become at most five rules that go with the next drawing. How soon a picture is clear counts twice, and rules after which the pictures got worse or less true are thrown out |
| `press.js`, `prints.js` | the printing press of Collage and its 358 figures |
| `mind.js`, `stage.js` | the map of thoughts; the working model of a case |
| `fresh.js`, `words.js`, `looks.css` | version and update; the Polish texts; the looks of what is shown |
| `vendor/` | ELK, which lays out the map |

### Lector, the server (`lector/`)

One folder for each feature, with its tests. `days`, `projects` and `explain` do not import each other; they use `conversations` and the shared modules, and `conversations` only the shared ones
(`lector/tests/test_imports.py`).

| file | what it is for |
| --- | --- |
| `serve.py` | the start of the server; it gathers the addresses of the features and hands over what two of them need of each other |
| `*/routes.py` | which address of a feature calls which function |
| `conversations/` | |
| `chats.py` | the list of conversations, one of them, and where it worked: the sources put together |
| `sources/` | one file for each place where a program keeps conversations, all of the same form |
| `turns.py`, `reading.py` | what was said, as the page shows it; files and databases of other programs, read without disturbing them |
| `cursor_state.py` | how newer versions of Cursor keep a conversation |
| `live.py` | the stream of what is being said |
| `find.py` | the search in every word |
| `cloud.py`, and `lector/addon/` | conversations from Claude's servers, brought by the add-on |
| `kept.py`, `exports.py` | claude.ai conversations kept whole; the file of *Export data* |
| `days/days.py` | the days and their maps |
| `projects/` | |
| `known.py`, `around.py`, `every.py` | the project behind a conversation, the names in a message, all things of a kind |
| `maps.py` | the map beside a conversation |
| `explain/` | |
| `answers.py` | what Lector asks a model for, with which model, and what it used |
| `trees.py`, `packs.py` | what was explained, one file for each tree; what the map sends |
| `beside.py` | finds archlens, whose shared modules Lector imports |

### Lector, the page (`lector/web/`)

React and TypeScript, built by Vite into one file. The rules and the way it is laid out: [`lector/web/CLAUDE.md`](../lector/web/CLAUDE.md).

| folder or file | what it is for |
| --- | --- |
| `src/features/conversations`, `days`, `explain`, `lessons`, `projects` | one folder for each feature: its page, state, texts, styles and tests |
| `src/shared` | what more than one feature needs: the way to the server or to claude.ai, settings, texts, looks, voice |
| `src/app` | the frame: places, New, the Library, settings, the gallery, and what joins the features |
| `deck/prompt.js`, `brief.js`, `dig.js`, `mend.js` | what a model is asked for an explanation, for whom and how long, for a broad topic, and after a remark. `DK_FIRST` in `prompt.js` stands above all other rules: understanding first, one new thing at a time |
| `deck/engine.js`, `forms.js`, `deck.css` | the rules of a card, and its forms as they are drawn |
| `deck/walk.js` | the walk: code and a freely arranged drawing that grow step by step with the words that are read. `cells` are things that can be counted (the places of a table, the pairs of two loops); `whole` and `ahead` show all of it at once; `way` finds for each arrow a way that goes over no box, `spot` a place for its words |
| `deck/ways.js`, `codemap.js` | what a model is asked for an imagined place, for all things of a kind, and for a drawing on the map of the code |
| `deck/fractal.js` | what a model is asked for a fractal, for what lies inside one part of it and for a remark about one, and how the parts are read: one flat list, each under its address (`2.1` is the first part of the second one). A part without a place is left out |
| `src/features/explain/space` | everything of one conversation as one fractal, and the five ways to move through it. `things.ts` makes one nested list of the tree, however each explanation was told; the views only show it |
| `deck/slides.js` | what a model is asked for slides from anything, how they are read, and when a question comes back |
| `deck/board.js` | slides in two steps: what the director is asked for, how its plan is read and handed to the writer, and what stands in both questions |
| `deck/slidekit.js` | the stage of a slide: its grid, the tools a model can put on it, how what it wrote is made safe, how places are put right and a graph is laid out |
| `deck/live.js`, `plates.js`, `presets.js` | the moving pictures, from a mechanism and its words |
| `deck/near.js`, `new.js` | which tools fit a form; what a pasted text is |
| `build/` | how the files of archlens and of `deck/` become modules, and the rule about who may import whom |

## Decisions and their price

| decision | why | what it costs |
| --- | --- | --- |
| tree-sitter, not a compiler | works on any checkout at once, also on one that does not build | calls through dynamic dispatch or into frameworks stay external |
| the page of archlens has no build step and no framework | a clone runs, and Lector can take the same files | long files |
| the page of Lector is built, and the built file is in the repository | small files with types and one folder for each feature; a clone still runs without Node, and the page is one file that can be an artifact | whoever changes it needs Node, and commits the built page too |
| Lector's server needs only Python | it starts everywhere, with nothing installed | its own reading of protobuf and SQLite stores |
| Lector imports the shared modules from archlens | one file of each instead of two that have to be kept equal | Lector does not run without the folder `archlens` beside it |
| the program you are signed in to, not an API key | your plan pays, and no key is kept here | an answer waits for a program to start; options change with its version |
| conversations are read from files, not through an interface | nothing to install into the agent, and nothing can be sent to it by mistake | a new version of Cursor or Claude can change its files, and a reader has to follow |
| every drawn line is checked | a drawing cannot claim what the code does not say | an agent needs a round of corrections more |
