![archlens + Lector](../docs/images/cover.gif)

# archlens

An interactive architecture map of any repository, with the changes from your working tree, a branch or a
pull request laid over it.

More about it: [all commands and options](../docs/cli.md#archlens) · [settings, files and variables](../docs/configuration.md) · [tools, formats and addresses](../docs/api.md) ·
[what it reads and sends](../docs/security.md) · [when something does not work](../docs/troubleshooting.md) · [how it is built](../docs/architecture.md)

Each module (project) is a sheet of coloured paper with an engraving on its edge. On it lie the namespaces or folders,
and every type is a paper card that lists its members. Each member opens to its body. Card headers carry the change:
green added, yellow modified, red removed, and a lilac edge for unchanged code that depends on what changed. Flow view follows a method through what it calls, the messages it publishes and the
consumers that handle them, so you can see how a change travels through the system.

![The system: one poster for each part with a sentence about it, what the parts send each other, and what the change touches](../docs/images/archlens-system.jpg)

| | |
| --- | --- |
| ![One step of the change explained on the map](../docs/images/archlens-explained-changes.jpg) | ![The inspector: a member's body, what it publishes and calls, who calls it](../docs/images/archlens-inspector.jpg) |
| ![Flow from an endpoint through the service to what it saves and the message it publishes](../docs/images/archlens-flow.jpg) | ![A picked type and its answer beside the map: one sentence, and small pictures of what cancelling changes and who does not hear of it](../docs/images/archlens-answer.jpg) |

## Install

[`start.py`](../README.md#quick-start) in the main folder installs archlens, starts it together with Lector and keeps both in the
newest version. By hand:

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -e .
```

Requires Python 3.10+ and git. The `gh` CLI is optional: it only adds titles and authors to pull requests.

## Use

```powershell
archlens serve C:\path\to\repo
```

This opens <http://127.0.0.1:7317>. On the left, **Project** goes to another repository: one you opened before, one that lies in
the same folder, or any other by its path. Each has its own address, so two can be open side by side. With **Default project**
switched on, that project is the one behind the bare address, and `archlens serve` without a path starts with it.
`archlens serve C:\path\to\repo --default` does the same from the terminal. Without a default, `archlens serve` opens the current
folder. The list is in `~/.archlens/projects.json`; only a browser on this computer can use it.

When another program, or an older archlens, already uses the port, archlens says so and names a free command, such as `--port 7318`.

**Comparing** says which change lies on the map (it stays in the address, so
`#scope=pr&pr=42` opens that pull request):

| scope | base → head | for |
| --- | --- | --- |
| unsaved changes | `HEAD` → working tree (staged, unstaged, untracked) | what you are about to commit |
| staged changes | `HEAD` → index | the next commit |
| branch with main | merge-base(default branch, `HEAD`) → working tree | what your PR will contain |
| pull request | merge-base(base, PR head) → PR head | reviewing a PR without checking it out |
| two commits | any ref → any ref (or → working tree) | comparing releases or commits |
| the project only, no changes | working tree | just the architecture |

Pull requests are fetched as `pull/N/head` from `origin` and read with `git cat-file`, so your working tree
is never touched. For a merged PR, the base is the parent of its merge commit, so the view shows what the PR
contained. While a scope includes the working tree, the page refreshes itself whenever you save a file; the line under
**Comparing** says when it last did.

The server answers only when it is opened as `127.0.0.1`, `localhost` or `[::1]`, or as the address given to `--host`. A request
for another name gets 403, so that a web page which points its own name at your computer (DNS rebinding) cannot read your
code. To open it under another name, through a tunnel or from another computer after `--host 0.0.0.0`, list that name
or address in `ARCHLENS_HOSTS` before it starts, several separated by commas. A `POST` that a page from another address sends gets 403
too, so a stranger's page cannot start an agent on your plan. There is no password: whoever can open it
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
diff. `N`, or **View → Notes and rules on the map**, shows and hides the callouts.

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
On the map, **Back** and **Next**, or the arrow keys, show one step at a time and keep the code panel closed so the path stays visible. **All at once** brings the other notes back. Escape does the same. `/explain-in-chat` tells the agent to reply
with that brief only. Each note can carry `before` and `after`, so the map and the description say what
changed instead of listing symbols.

## From what it does to the code

The map has five levels, and one camera goes through all of them. Click a poster or a card, turn the wheel, use the switch
at the bottom or the keys `0` to `4`; `Backspace` goes one level up, and the path at the top always says where you are.

| level | shows | answers |
| --- | --- | --- |
| **What it does** | the use cases: who comes, what for, what happens step by step, what is allowed, and what one meets when it does not work | what is this for? |
| **System** | a poster for each part, one sentence about it, and what the parts send each other | what is this made of? |
| **Parts** | the classes of each part by name | what is inside? |
| **Details** | the members of each class | what can it do? |
| **Code** | the lines that say the most, beside each member | how does it do it? |

![The parts with their classes; what changed is yellow, what is new is green](../docs/images/archlens-map.jpg)

The sentence on a poster comes from the first line of the part's own documentation when it has one, else from what its code
does: which screens it shows, how many requests it takes, which messages it announces or reacts to, whether it stores data.
A module that is most of the project is split into its folders. In a very large project only the strongest links are drawn, pointing at a part shows
all of its links, and a part opens without the rest of the project.

### What the product does: the use cases above the map

![Two use cases come close: "Submit an invoice" and "Approve an invoice", each with its steps, the lines that carry them out, what holds and what happens when it does not work](../docs/images/archlens-business.jpg)

The highest level speaks about the product and not about its code. A use case is a card in an area of the product: "Submit an invoice", with the person who does it, the steps, the rules with their numbers and
what happens when something goes wrong. No parser can read that out of code, so a model writes it. Until somebody asks for it the level is empty, and one button fills it; the cards appear one after another while they are written.

The code stays the measure. Every step that the program carries out names its place, and archlens looks there:

- a step whose line or place is there leads into the code, and a step that the code does not show says so;
- between two steps the way is looked up that the code takes from one to the other;
- when the code changes, the steps that it has left behind show it by themselves, and with a change in scope the steps it touches are marked;
- ways into the program that no use case speaks of are listed, and one click has them described too.

**Coming closer leads into the code.** From afar a card is a name. Nearer it shows its steps, nearer still the lines that carry them out, and through a step the camera goes on into the map, to the member that does it.
The path at the top leads back to the same step.

Say in the field what should be different, for example "the accountant's view only", and that is rewritten; the version before can be taken back. The cards are kept for each language in the git directory of the project
(`.git/archlens/business-<lang>.json`), so they never appear as a change. Your own agent reads and renews them with `get_use_cases` and `describe_use_cases`.

## Scenes: what moves through the code

![Where Invoice is: each part carries stamps for what it does with an invoice, and the invoice travels between them](../docs/images/archlens-scene.jpg)

**Show**, above the map, lists the scenes this project has. A scene plays on the map at the level you are on. Each kind has
its own traveller, so you can tell what you are looking at before you read a word:

| scene | what you see | what it answers |
| --- | --- | --- |
| Show me around | the parts one after another, or only what changed | what is this project? |
| Where a thing is | the thing itself, travelling between the places that show, accept, change, read, store or announce it | where are the invoices? |
| How it lives | a stamp that hops along the states, while the map shows what moves it there | what states does it have, and who changes them? |
| What happens on a request | a ticket from the screen through the gate, with every read, write and message, and the answer coming back | what happens after I click? |
| Who tells whom | envelopes to everybody who listens; one that nobody hears falls down | how do the services talk? |
| Where data is kept | parcels into the drums | who reads and writes it? |
| Who may come in | the kinds of people at the gates, and the gates without a guard | who can do this? |
| What a change moves | rings that spread from the change, first near, then further | what will feel it? |
| Between two parts | everything that crosses from one to the other | why do they depend on each other? |

Every scene begins with one sentence that sums it up. Then it goes step by step: `←` and `→`, or **Tell it** to hear it. The
words above the steps look at the same thing from another side: where it is, how it lives, what happens to it, who may touch it.
**As a diagram** opens the lens with the same facts. A red mark stands where something may be wrong, such as a message nobody reacts to
or a state that can be left without a check. When the system asks for less motion, the same scene stands still with numbered ways.

![The life of an invoice: the states below, and above them the way through the code that moves it from Submitted to Approved](../docs/images/archlens-life.jpg)

Scenes are computed from the code alone, in English and in Polish. No model takes part, so they are there at once and also in an exported file.

## Lenses and drawings: any level of abstraction on the same map

![A lens laid over the map: the states of an invoice, each hanging on a thread from its place in the code](../docs/images/archlens-lens.jpg)

The map stays where it is. **As a diagram** in a scene lays a sheet over it with one way to look at the code, and every node of the
sheet hangs on a thread from its place on the map. In Lector the lenses stand above the map. Click a node to go there; a sheet with steps can be told aloud.

**Lenses** are computed from the code alone, for the change you have open:

| lens | shows |
| --- | --- |
| a status enum or a saga | the states, what moves one to the next and which guard stands there |
| Events | who announces what, and who reacts; a message nobody hears is red |
| Who may do what | each kind of user, what it may call, and where the code checks it |
| a domain object | where it spreads: screens, endpoints, services, tables, messages |
| This change | what changed and what it reaches |

A star marks a lens that the current change touches, and the lens shows what is new in it.

**Drawings** are made by an agent. Type your question under the map ("who may cancel an invoice, and what happens then?") and
press **Draw on the map**. If something is picked on the map, the drawing is about that. The agent reads the repository with the tools below and picks the level itself: money, time, trust, the
life of one order, or its own idea. With Claude it works with its own tools; with Cursor or an API key it gets the facts in
the question. archlens looks in the code for every node and arrow, tells the agent what it does not find, and marks what
stays unconfirmed:

- solid: the code says it, and the quoted line is there;
- long dashes: the two places are joined through other code, and the way is listed;
- short dashes: the places exist, what joins them is the author's reading; dots: the author marked it as an idea;
- red with ×: something is missing, and archlens confirmed that the code has no such connection;
- red with ?: the code does not show it.

A drawing is told as a story. **The answer** stands above the sheet in one sentence, with the question it leaves open. *But*, *so*
or *because* joins the steps. The card that settles the question lies face down, marked **?**, until the story reaches it or you
click it, and the last step shows the whole way at once. [Why it goes like this](../docs/learning.md).

When a drawing does not come, the page says why in plain words: the plan's limit and when it resets, a sign-in that ended, a program
that is missing, no network. **Try again** is beside it. What may work the second time, such as an overloaded server, archlens tries once more
by itself.

Drawings are kept in `.git/archlens/drawings`, so they never appear in a commit, and they are checked again each time they
are opened. `archlens export --drawings` puts them in the exported file; without the option they stay out, because they may
quote a conversation.

## Settings

**Settings**, at the bottom left, has these things: the language, the program and the look, whose plan answers, how carefully, what a short answer is made of, how you want it in your own words, what to always keep in mind, the accounts and the version.

| setting | what it does |
| --- | --- |
| The program | the lists, the bars, the details and the settings, here and in Lector: as the system, light or dark |
| Look | the map, its drawings and the explanations: Collage, Night or AR glasses |
| Whose plan | Claude (through the signed-in Claude Code) or Cursor (Grok 4.7, effort low, context 256k, or the nearest model that your Cursor CLI offers). *Same as the conversation* means Claude here, or Cursor when only Cursor is connected |
| Quality | *Choose for me* and *More precise* draw with the stronger model, *Faster* with the standard one |
| A short answer | *Choose for me* takes words, and beside them what shows it best; *Words only* is the quickest; *Diagrams* gives one sentence and a ready-made diagram |
| Pictures of the matter | whether a picture is drawn beside an answer. Each one costs as much as a short question |
| In your own words | what a model can work out has no switch here. Say how you want it, for example "more diagrams, less text", and a model puts it where it belongs: the pictures, the slides, the map, the use cases. Each of these is a text that you can read, change and empty; an empty one means that the model decides. All of them together can be kept under a name and taken back later |
| Always keep in mind | your own wishes for every explanation, for example "Examples in Python". "From now on always…" in a question lands here by itself |
| Accounts | shows who is signed in; **Connect** installs the program if needed and opens its sign-in in the browser |
| Version | which version runs; **Update** fetches a newer one and starts both apps again |

All but the last two are shared with [Lector](../lector/): both apps keep them in `~/.archlens/settings.json` (or
`$ARCHLENS_SETTINGS`), so a change in one shows in the other. The page waits until the program itself says that you are
signed in, and shows the address in case no browser opened. Signing in by hand (`agent login`, `claude auth login`) works
too: the page notices it when you come back. A `CURSOR_API_KEY` or `ANTHROPIC_API_KEY` in the environment is used when there
is no sign-in.

## Agents read the map and draw on it

```powershell
claude mcp add archlens -- C:\path\to\archlens\.venv\Scripts\archlens mcp C:\path\to\repo
```

or the same command in `.cursor/mcp.json` or a project's `.mcp.json`; nothing else has to be installed. Then ask in chat:
"who consumes OrderPlaced?", "what breaks if I change Pricing.Total?", "show me on the map what you have just changed".
23 tools read the exact model (symbols, code, callers, consumers, message flow, paths, impact, entry points, changes,
lenses, use cases), `draw_on_map` draws, and `describe_use_cases` keeps the [use cases](#what-the-product-does-the-use-cases-above-the-map) true. The drawing appears on the open map of that repository, in archlens and in Lector.

## Architecture-aware review

```powershell
archlens review C:\path\to\repo --scope branch -o review.md
```

The pack starts with the goal and the pieces of the change, then each finding as a sentence with its
evidence line, then every changed member by name, widest effect first. Rules that need no AI include a published message with no consumer, publish before
save, an entity change with no migration, a new endpoint without the authorization its siblings use, a
removed member that is still called, a stale signature, an unhandled enum value, a frontend route the
backend does not define, and a status change without a guard. Findings appear on the map as a separate
risk layer (**View → Notes and rules on the map**) and under **Worth checking** on the left. `/review-changes` walks the pack and stores confirmed risks
as notes. Every rule, when it speaks and what it needs to see: [Architecture findings](../docs/eval-review.md).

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

On the map, **Tell it** in the story panel (or `P`) plays the explanations: the camera flies to each place and the
browser's voice reads its note. `Esc` stops it.

## Ask: one field under the map

![Four things that "where are the invoices" can mean, the most likely one first](../docs/images/archlens-ask.jpg)

**Say what you want to see**, in English or Polish: "where are the invoices", "who can approve an invoice", "what happens if I change this",
"kto komu wysyła wiadomości". While you type, a list shows what the question can mean here, each with its answer in one line.
`Enter` shows the first one on the map, `↓` picks another. The scene then says which of your words it used, and
**I meant something else** offers the other meanings. Endings, small slips and the usual Polish names of things in code do not matter. A word
that is nowhere in this code is named, instead of being guessed. Then, and for a question that starts with "why", `Enter` gives an [answer beside the map](#the-answer-beside-the-map).

The field also says what the question is about: the whole change, or the places in the chips beside it.
Pick what you want explained, as many pieces as you like:

- **a card, a member or a module**: click it; the next plain click starts anew;
- **more of them**: Shift+click (or Ctrl+click) on the map, or steps in **Flow**;
- **connections**: click an arrow between two cards (it turns solid black).

× on a chip takes that piece out, and `Esc` takes out all of them. Type the question, as long as it needs
(the field grows, `Shift+Enter` begins a new line), or press the microphone and say it
("explain this object and its connections"): it goes as soon as you stop speaking. Then choose where the answer goes:

- **Explain** (`E`, or `Enter` when the map has nothing to show for it): the answer comes [beside the map](#the-answer-beside-the-map);
- **Draw on the map** (`Ctrl+Enter`): an agent draws it here (see [Lenses and drawings](#lenses-and-drawings-any-level-of-abstraction-on-the-same-map));
- **the speech bubble**: Lector explains it as a story you can keep asking about.

Leave the field empty for "explain these pieces and how they connect".

### The answer beside the map

![What cancelling an invoice changes, answered beside the map](../docs/images/archlens-answer.jpg)

One sentence, two to four small pictures that show the thing itself, and your move when something waits for you. **Go into it** under a picture takes that one apart. The panel stays where the details are, and the map does not move.

- `1` the point, `2` an example, `3` simpler, `4` show me, `5` why, `6` [remember](../lector/README.md#remember-a-passage-as-one-picture), `7` specifics, `8` a story, `9` a comparison. `Esc` goes back to the map.
- A name in the answer is a way to its place on the map.
- **Mark** picks several things in the answer, to have them explained together.
- It reads the size and the form from how you ask, [as in Lector](../lector/README.md#it-reads-what-you-want-from-how-you-ask), and uses the same 46 tools.
- The model gets the code of what you picked, how the pieces connect and what the change did to them. In our runs the first sentence came after 3 to 5 seconds.
- The same place with the same code gets the same answer at once, for as long as the page is open.

### What Lector gets

The pack for Lector holds the code of what you
picked; for a connection, the members on both ends that make it (the calls, the publisher and the consumer, the base). It
also holds how the picks connect, what the current change did to them, and the neighbours by signature. A whole card
brings its changed members and the ones that touch your other picks, not every private helper.

The speech bubble saves the pack in `~/.archlens/outbox` (or `$ARCHLENS_OUTBOX`); if no Lector takes it, the pack is also
copied:

- **Lector on this computer** (`python lector/serve.py`): an open page takes the pack within a second and starts the
  lesson. When Lector is not running, archlens starts it from the `lector` folder beside it (or `$ARCHLENS_LECTOR`), opens
  it in a new tab and stops it when archlens stops. `LECTOR_PORT` changes the port, 7331.
- **Lector installed as an app** (open Lector in the Claude desktop app, *Install as app*, then in the app's
  Library → Add a folder press *Connect archlens* once and allow full access): it watches that folder, takes the pack within two seconds and starts the lesson. archlens says "Lector took it".
- **Lector as an artifact in the browser**: run `/to-lector` in Claude Code. The pack goes to Lector's inbox, and an open Lector
  starts the lesson by itself; otherwise it waits in New → "Waiting for you".
- **Neither**: paste the copied pack into Lector → New.

## In the app

- **The list on the left**: **Changes** has the goal, what changed grouped by module, what the change touches, the groups of
  the change, what is worth checking and the files. **Code** has every type of the project, with a filter. Click a row to go
  to that place on the map.
- **Map**: modules, then groups (namespaces or folders), then type cards. Relations between cards: inherits,
  implements, calls, messages (publish → consume) and, optionally, uses. Click a card to highlight its
  neighbours. Double-click a module header to collapse it. Zoom out for an overview with readable module names.
- **View**: *Change* shows the changed places and their neighbours, *Reading* shows full cards and dims nothing, *Whole project*
  shows every module with names only. Below are the notes, the test modules, and one more page with the kinds of arrows and
  the layout.
- **Panel on the right**: doc comment, bases, derived types, endpoints, messages, uses and used by, and every member.
  A member shows its body, or a diff when it changed, plus the calls it makes and its callers.
- **Flow**: a call graph from a member. It walks through the calls, crosses message hops to consumers, and
  shows callers and the publishers of the consumed message. Double-click any member to start from it.
- **Ideas** (`M`): the change as a map of thoughts. The goal stands in the middle; around it lie the notes by theme, what is worth
  checking, the drawings, the lenses, and dashed cards with questions that nobody has asked yet. Dots join what speaks of the same
  type. Click a card to go to its place in the code, drag it to where it makes sense to you, or press **Walk the map**.
  `/` finds a thought, **The way to…** on a card shows what leads from it to another one, and the whole map can be kept as a picture.

  ![The ideas of a change: notes, drawings, lenses and open questions on one map](../docs/images/archlens-ideas.jpg)

- **Voice**: the microphone in the search and in the question field (Chrome or Edge). Say a name and it is joined
  into one word, so "worktree snapshot" finds `WorktreeSnapshot`.
- **On a phone or a tablet** the list opens from ☰, and the panel covers the map.
- Keys: `0` to `4` the level, `Backspace` one level up, `/` search, `F` fit, `C` change or reading, `N` notes on or off, `P` tell them, `M` ideas, `A` ask, `E` explain what is picked, `1` to `9` in an open answer, `Esc` clear what is picked.

## The look

The map, its drawings and the answers are printed in **Collage**, the look archlens shares with [Lector](../lector/): sheets of coloured paper, engraved
figures, black pen lines, and a small envelope that travels along each message. A sheet never takes the ink of a status,
so green, yellow, red and lilac on a card always mean a change. What is around the map, the lists, the bars and the details, is the same plain program as in
Lector, light or dark. Exported files look the same.

The typefaces come from Google Fonts, with system faces when there is no network. **Settings → Look** also has
two side looks that load nothing: Night and AR glasses, the same as in Lector. The inks, the type and the rules
are in [docs/collage.md](../docs/collage.md).

## What it understands

| language | types | also |
| --- | --- | --- |
| C# | classes, records, structs, interfaces, enums, delegates, nested and partial types, primary constructors, top-level statements | minimal-API routes (each `MapGet/MapPost` lambda is its own member, `MapGroup` prefixes), controller routes, MassTransit/MediatR/NServiceBus consumers, `Publish/Send(new X())`, saga `Event<X>` |
| Python | classes, properties, fields (class level and `self.x` in `__init__`), one module card per file | Flask/FastAPI routes, relative and absolute imports |
| TypeScript / JavaScript | classes, interfaces, type aliases, enums, functions, React components (JSX use counts as a call) | Next.js `page`/`route` files, Express-style routes, `tsconfig` path aliases |
| Java | classes, interfaces, enums, records | Spring mappings, Kafka/Rabbit listeners |
| Go | structs, interfaces, methods attached to receivers, package functions | `HandleFunc`/gin routes, embedded fields |

Modules come from `.csproj`, `.fsproj`, `.vbproj`, `package.json`, `pyproject.toml`, `setup.py`, `requirements.txt`, `go.mod`,
`pom.xml`, `build.gradle`, `build.gradle.kts` and `Cargo.toml`. A folder without a manifest groups by its top-level directory. F#, Visual Basic, Kotlin and Rust have no parser yet:
of such a project the map knows only what its manifest says.

## How it works

1. `gitscope.py` builds two snapshots (working tree, index or any commit) and the list of changed files.
2. `langs/*` parse every source file with tree-sitter into types, members, calls, type references, endpoints and
   messages.
3. `analyzer.py` resolves names the way each language does: namespaces and usings, packages and imports,
   Python and TypeScript imports. It resolves calls through the receiver's declared type: locals, parameters,
   fields, primary constructors, `this` and `base`. It then parses the base side of the changed files and
   compares symbol by symbol. Moved types and changed signatures count as modifications, not as a removal and
   an addition.
4. `lenses.py` reads states, events, roles and objects out of that model, `scenes.py` turns them into what moves and in which
   order, and `intent.py` finds the scene that a question asks for; `drawings.py` checks what an agent draws;
   `agent_tools.py` gives agents the tools, and `artist.py` runs the agent that draws from the page.
5. The viewer (`web/`) lays out each level with [ELK](https://eclipse.dev/elk/) (vendored, EPL-2.0), then draws
   the cards, the relations, and the change explanations on top.

Resolution is syntactic, not a compiler. Calls into frameworks or through dynamic dispatch stay listed as
"external".

The same in more detail, with every module: [Architecture](../docs/architecture.md). How to add a language, a rule or a lens: [Development](../docs/development.md#adding-something).

## Tests

```powershell
.venv\Scripts\python -m pip install -e .[test]
.venv\Scripts\python -m pytest
```

Lector's tests run the same way in `lector/`. The ones in [`e2e/`](../e2e/), from the main folder, open both apps in a real browser:

```powershell
.venv\Scripts\python -m pip install playwright
.venv\Scripts\python -m playwright install chromium
.venv\Scripts\python -m pytest ../e2e
```
