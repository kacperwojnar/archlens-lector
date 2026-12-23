![archlens + Lector](../docs/images/cover.gif)

# archlens

An interactive architecture map of any repository, with the changes from your working tree, a branch or a
pull request laid over it.

Each module (project) is a sheet of coloured paper with an engraving on its edge. On it lie the namespaces or folders,
and every type is a paper card that lists its members. Each member opens to its body. Card headers carry the change:
green added, yellow modified, red removed, and a lilac edge for unchanged code that depends on what changed. Flow view follows a method through what it calls, the messages it publishes and the
consumers that handle them, so you can see how a change travels through the system.

![The whole project map: a sheet for each module, a card for each type, orange bands for messages](../docs/images/archlens-map.jpg)

| | |
| --- | --- |
| ![One step of the change explained on the map](../docs/images/archlens-explained-changes.jpg) | ![The inspector: a member's body, what it publishes and calls, who calls it](../docs/images/archlens-inspector.jpg) |
| ![Flow from an endpoint through a message to its consumer](../docs/images/archlens-flow.jpg) | ![Ask Lector: connections and a type picked, with a question](../docs/images/archlens-ask-lector.jpg) |

## Install

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -e .
```

Requires Python 3.10+ and git. The `gh` CLI is optional: it only adds titles and authors to pull requests.

## Use

```powershell
archlens serve C:\path\to\repo
```

This opens <http://127.0.0.1:7317>. Pick the scope in the top bar (it stays in the address, so `#scope=pr&pr=42` opens
that pull request):

| scope | base → head | for |
| --- | --- | --- |
| Uncommitted changes | `HEAD` → working tree (staged, unstaged, untracked) | what you are about to commit |
| Staged changes | `HEAD` → index | the next commit |
| Branch vs default | merge-base(default branch, `HEAD`) → working tree | what your PR will contain |
| Pull request | merge-base(base, PR head) → PR head | reviewing a PR without checking it out |
| Range | any ref → any ref (or → working tree) | comparing releases or commits |
| No overlay | working tree | just the architecture |

Pull requests are fetched as `pull/N/head` from `origin` and read with `git cat-file`, so your working tree
is never touched. For a merged PR, the base is the parent of its merge commit, so the view shows what the PR
contained. While a scope includes the working tree, the page refreshes itself whenever you save a file.

The server answers only when it is opened as `127.0.0.1`, `localhost` or `[::1]`, or as the address given to `--host`. A request
for another name gets 403, so that a web page which points its own name at your computer (DNS rebinding) cannot read your
code. To open it under another name, through a tunnel or from another computer after `--host 0.0.0.0`, list that name
or address in `ARCHLENS_HOSTS` before it starts, several separated by commas. There is no password: whoever can open it
can read the repository.

To produce a single file you can attach to a PR or send to someone:

```powershell
archlens export C:\path\to\repo --scope branch -o review.html
archlens export C:\path\to\repo --scope pr --pr 42 -o pr-42.html
archlens model  C:\path\to\repo --scope range --base v1.0 --head v1.1 -o model.json
archlens groups C:\path\to\repo --scope branch -o groups.json
archlens describe C:\path\to\repo --scope pr --pr 42 -o pr.md
archlens review C:\path\to\repo --scope pr --pr 42 -o review.md
```

## Change explanations on the map

The main view of a change is the whole project map with the change explained on top of it:
- every place that changed carries a number on the map;
- the same number labels a callout at the side, which says in plain words what changed there, shows the
  changed line or two, and says why (or what to watch out for);
- thick arrows follow the story across modules, for example button → endpoint → message → consumer.

The callouts stay readable at any zoom and never cover each other. When they don't fit, they tighten up and
clean-ups fold to their title; hovering a callout shows all of it. Click a callout to open the full code and
diff. Press `N` to hide the callouts.

The explanations are written by an AI from a digest of the change:

```powershell
archlens digest C:\path\to\repo --scope worktree -o change.md     # give this to Claude
archlens notes  C:\path\to\repo --scope worktree --set notes.json # store its JSON answer
```

The digest starts with the goal of the change (pull-request title and body when available, otherwise commit
messages) and a **Change clusters** section: connected pieces of the change, each with tags such as `tests`,
`infra`, `rename` or `api-surface`. The end of the digest describes the JSON format, including optional
`goal` and `groups`. Notes are stored per scope in the repository's `.git/archlens` folder, so they never
appear as a change. When the code moves on after the notes were written, the page says they may be out of
date. Without notes, the map shows simple automatic callouts listing what changed.

`archlens describe` turns the stored groups into a pull-request description, with unrelated work marked
"consider a separate PR". It never posts the text.

For a chat, `archlens explain` prints the short version: the goal, what is possible now, the steps in
order, work that does not fit the goal, and what to watch. When notes are missing, the steps are a
walk of the model: the changed entry, the methods it calls, and the consumers of the messages it
publishes. The map draws that same walk. Each explained step must cite a line from
the change. A repeated step is dropped. A cited line that is not in the change is replaced from the
step's target when that target has a changed line. Anything still wrong is listed under Check.
On the map, Previous step and Next step, or the arrow keys, show one step at a time and keep the code panel closed so the path stays visible. Show all steps brings the other notes back. Escape does the same. `/explain-in-chat` tells the agent to reply
with that brief only. Each note can carry `before` and `after`, so the map and the description say what
changed instead of listing symbols.

## Lenses and drawings: any level of abstraction on the same map

![A lens laid over the map: the states of an invoice, each hanging on a thread from its place in the code](../docs/images/archlens-lens.jpg)

The map stays where it is. The bar above it lays a sheet over it with one way to look at the code, and every node of the
sheet hangs on a thread from its place on the map. Click a node to go there; a sheet with steps can be told aloud.

**Lenses** are computed from the code alone, for the change you have open:

| lens | shows |
| --- | --- |
| a status enum or a saga | the states, what moves one to the next and which guard stands there |
| Events | who announces what, and who reacts; a message nobody hears is red |
| Who may do what | each kind of user, what it may call, and where the code checks it |
| a domain object | where it spreads: screens, endpoints, services, tables, messages |
| This change | what changed and what it reaches |

A star marks a lens that the current change touches, and the lens shows what is new in it.

**Drawings** are made by an agent. Type what should be drawn ("who may cancel an invoice, and what happens then?") and
press **Draw**. The agent reads the repository with the tools below and picks the level itself: money, time, trust, the
life of one order, or its own idea. With Claude it works with its own tools; with Cursor or an API key it gets the facts in
the question. archlens looks in the code for every node and arrow, tells the agent what it does not find, and marks what
stays unconfirmed:

- solid: the code says it, and the quoted line is there;
- long dashes: the two places are joined through other code, and the way is listed;
- short dashes: the places exist, what joins them is the author's reading; dots: the author marked it as an idea;
- red with ×: something is missing, and archlens confirmed that the code has no such connection;
- red with ?: the code does not show it.

Drawings are kept in `.git/archlens/drawings`, so they never appear in a commit, and they are checked again each time they
are opened. `archlens export --drawings` puts them in the exported file; without the option they stay out, because they may
quote a conversation.

## Questions on the map

The **?** button asks about the architecture in plain words: "who consumes OrderPlaced?", "what does orderservice do?".
Names are found however they are typed. The answer comes from a model, in a few sentences, in the language of the question.

**Usage** in the top bar chooses where answers and drawings are made: your Claude plan (through the signed-in Claude Code)
or your Cursor plan (Grok 4.7, effort low, context 256k). **Sign in** beside it installs the program if needed and opens its
sign-in in the browser. The page waits until the program itself says that you are signed in, and shows the address in case
no browser opened. Signing in by hand (`agent login`, `claude auth login`) works too: the page notices it when you come
back. A `CURSOR_API_KEY` or `ANTHROPIC_API_KEY` in the environment is used when there is no sign-in.

## Agents read the map and draw on it

```powershell
claude mcp add archlens -- C:\path\to\archlens\.venv\Scripts\archlens mcp C:\path\to\repo
```

or the same command in `.cursor/mcp.json` or a project's `.mcp.json`; nothing else has to be installed. Then ask in chat:
"who consumes OrderPlaced?", "what breaks if I change Pricing.Total?", "show me on the map what you have just changed".
21 tools read the exact model (symbols, code, callers, consumers, message flow, paths, impact, entry points, changes,
lenses), and `draw_on_map` draws. The drawing appears on the open map of that repository, in archlens and in Lector.

## Architecture-aware review

```powershell
archlens review C:\path\to\repo --scope branch -o review.md
```

The pack starts with the goal and the pieces of the change, then each finding as a sentence with its
evidence line, then every changed member by name, widest effect first. Rules that need no AI include a published message with no consumer, publish before
save, an entity change with no migration, a new endpoint without the authorization its siblings use, a
removed member that is still called, a stale signature, an unhandled enum value, a frontend route the
backend does not define, and a status change without a guard. Findings appear on the map as a separate
risk layer (Display → Draw rule findings). `/review-changes` walks the pack and stores confirmed risks
as notes.

## Lector: the same change as a narrated lesson

[Lector](../lector/) is a narrated lesson app that runs as a Claude artifact. archlens feeds it:

- **An exact atlas.** `archlens lector` writes Lector's project document from the model:
  - areas come from the modules and namespaces;
  - entry points carry their real file and line;
  - flows come from the calls and messages;
  - every entry point lists the files a request passes through, so Lector's **Trace ▶** follows the real path
    instead of asking a model to guess it.

  Prose that Lector's model wrote earlier (summary, area roles, glossary, patterns) is kept.
- **The change.** The same document carries a CHANGES card: the explanations, the changed lines, and a
  **Lesson about this change ▶** button. A copy also goes to Lector's inbox, so the lesson waits in **New**.

```powershell
archlens lector C:\path\to\repo --scope worktree --existing existing.json -o project.json --inbox inbox.json
```

Lector lives on claude.ai, so a Claude session writes these documents into its database. The
`/explain-changes` command in `.claude/commands` runs the whole loop with no API key, because Claude writes the
explanations itself:
1. read the digest;
2. write the explanations;
3. store them on the map;
4. send the atlas and the lesson to Lector.

On the map, **▶** in the story panel (or `P`) plays the explanations: the camera flies to each place and the
browser's voice reads its note. `Esc` stops it.

## Ask Lector: explain what you pick

Pick what you want explained, as many pieces as you like:

- **connections**: click an arrow between two cards (it turns solid black);
- **cards** and **members**: Shift+click (or Ctrl+click) them on the map, or Shift+click steps in **Flow**;
- **the selection**: press `A`, or **Ask Lector about this ↗** in the inspector.

A bar appears with the picks. Type the question, or press 🎙 and say it ("explain this object and its connections"):
it goes as soon as you stop speaking. Leave it empty for "explain these pieces and how they connect". The pack
holds the code of what you picked; for a connection, the members on both ends that make it (the calls, the
publisher and the consumer, the base). It also holds how the picks connect, what the current change did to them
and, with *direct connections*, the neighbours by signature. A whole card brings its changed members and the ones
that touch your other picks, not every private helper.

**Send to Lector** saves the pack in `~/.archlens/outbox` (or `$ARCHLENS_OUTBOX`) and copies it:

- **Lector on this computer** (`python lector/serve.py`): an open page takes the pack within a second and starts the
  lesson. When Lector is not running, archlens starts it from the `lector` folder beside it (or `$ARCHLENS_LECTOR`), opens
  it in a new tab and stops it when archlens stops. `LECTOR_PORT` changes the port, 7331.
- **Lector installed as an app** (open Lector in the Claude desktop app, *Install as app*, then in the app's
  Trees → Add a folder press *Connect archlens* once and allow full access): it watches that folder, takes the pack within two seconds and starts the lesson. archlens says "Lector took it".
- **Lector as an artifact in the browser**: run `/to-lector` in Claude Code. The pack goes to Lector's inbox, and an open Lector
  starts the lesson by itself; otherwise it waits in New → "Waiting for you".
- **Neither**: paste the copied pack into Lector → New.

## In the app

- **Map**: modules, then groups (namespaces or folders), then type cards. Relations between cards: inherits,
  implements, calls, messages (publish → consume) and, optionally, uses. Click a card to highlight its
  neighbours. Double-click a module header to collapse it. Zoom out for an overview with readable module names.
- **Changes** panel: a summary of files, types and members, coloured group chips (click one to focus the map
  on that group), rule findings, the changed symbols grouped by module, and the other changed files.
  **Focus** reduces the map to the changed types and their neighbours.
- **Inspector**: doc comment, bases, derived types, endpoints, messages, depends on and used by, and every member.
  A member shows its body, or a diff (diff, new or old) when it changed, plus the calls it makes and its callers.
- **Flow**: a call graph from a member. It walks callees to a chosen depth, crosses message hops to consumers, and
  shows callers and the publishers of the consumed message. Double-click any member to re-root the graph.
- **Voice**: 🎙 next to search, the Explorer filter and Ask Lector (Chrome or Edge). Say a name and it is joined
  into one word, so "worktree snapshot" finds `WorktreeSnapshot`; in Ask Lector the question is sent as soon as
  you stop speaking.
- **Display** panel: what the map draws (notes, rule findings, tests, relations), how many members a card lists, and
  whether unchanged cards step back or keep full strength.
- Keys: `/` search, `F` fit, `C` focus on changes, `N` explanations on or off, `P` play them, `A` ask Lector about
  the selection, `Esc` clear the selection.

## The look

archlens is printed in **Collage**, the look it shares with [Lector](../lector/): sheets of coloured paper, engraved
figures, black pen lines, and a small envelope that travels along each message. A sheet never takes the ink of a status,
so green, yellow, red and lilac on a card always mean a change. Exported files have the same look.

The typefaces come from Google Fonts, with system faces when there is no network. The Look list in the top bar also has
four side looks that load nothing: Classic (dark), Porcelain, Graphite and Two inks. The inks, the type and the rules
are in [docs/collage.md](../docs/collage.md).

## What it understands

| language | types | also |
| --- | --- | --- |
| C# | classes, records, structs, interfaces, enums, delegates, nested and partial types, primary constructors, top-level statements | minimal-API routes (each `MapGet/MapPost` lambda is its own member, `MapGroup` prefixes), controller routes, MassTransit/MediatR/NServiceBus consumers, `Publish/Send(new X())`, saga `Event<X>` |
| Python | classes, properties, fields (class level and `self.x` in `__init__`), one module card per file | Flask/FastAPI routes, relative and absolute imports |
| TypeScript / JavaScript | classes, interfaces, type aliases, enums, functions, React components (JSX use counts as a call) | Next.js `page`/`route` files, Express-style routes, `tsconfig` path aliases |
| Java | classes, interfaces, enums, records | Spring mappings, Kafka/Rabbit listeners |
| Go | structs, interfaces, methods attached to receivers, package functions | `HandleFunc`/gin routes, embedded fields |

Modules come from `.csproj`, `package.json`, `pyproject.toml`, `setup.py`, `requirements.txt`, `go.mod`,
`pom.xml` and `build.gradle`. A folder without a manifest groups by its top-level directory.

## How it works

1. `gitscope.py` builds two snapshots (working tree, index or any commit) and the list of changed files.
2. `langs/*` parse every source file with tree-sitter into types, members, calls, type references, endpoints and
   messages.
3. `analyzer.py` resolves names the way each language does: namespaces and usings, packages and imports,
   Python and TypeScript imports. It resolves calls through the receiver's declared type: locals, parameters,
   fields, primary constructors, `this` and `base`. It then parses the base side of the changed files and
   compares symbol by symbol. Moved types and changed signatures count as modifications, not as a removal and
   an addition.
4. `lenses.py` reads states, events, roles and objects out of that model; `drawings.py` checks what an agent draws;
   `agent_tools.py` gives agents the tools, and `artist.py` runs the agent that draws from the page.
5. The viewer (`web/`) lays out each level with [ELK](https://eclipse.dev/elk/) (vendored, EPL-2.0), then draws
   the cards, the relations, and the change explanations on top.

Resolution is syntactic, not a compiler. Calls into frameworks or through dynamic dispatch stay listed as
"external".

## Tests

```powershell
.venv\Scripts\python -m pip install -e .[test]
.venv\Scripts\python -m pytest
```
