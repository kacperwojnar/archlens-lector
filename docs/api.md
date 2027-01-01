# Interfaces

What another program can use. All of it runs on your computer only. The interfaces serve the two pages first, so they can change from version to version; the MCP tools and
the formats of notes and drawings are the ones meant for others.

- [The tools of the map (MCP)](#the-tools-of-the-map)
- [Notes](#notes)
- [Drawings](#drawings)
- [Use cases](#use-cases)
- [Packs](#packs)
- [The model](#the-model)
- [HTTP: archlens](#http-archlens)
- [HTTP: Lector](#http-lector)

## The tools of the map

`archlens mcp <repo>` speaks the Model Context Protocol (version 2025-06-18) over standard input and output; the running map speaks it over HTTP under `/p/<key>/mcp`. [How to register it](cli.md#archlens-mcp).
All tools only read, except `draw_on_map` and `describe_use_cases`. One answer has at most 24,000 characters.

An `id` can be a full id, a name such as `InvoiceService`, or `InvoiceService.Cancel`.

| tool | arguments | answer |
| --- | --- | --- |
| `get_overview` | | modules, what they depend on, entry points, messages. A good first call |
| `find_symbol` | `text` | types and members by name, route or message |
| `search_code` | `text`, `path`, `regex` | lines of source, as `path:line`, 60 at most |
| `read_code` | `path`, `start`, `end` | numbered lines of a source file, 400 at most |
| `get_type` | `id` | documentation, bases, members and roles of a type |
| `get_member` | `id`, `code` | signature, body or diff, calls and callers |
| `get_callers`, `get_callees` | `id`, `depth` (2) | who calls it; what it calls |
| `get_publishers`, `get_consumers` | `message` | who sends a message; who receives it |
| `get_message_flow` | `id`, `depth` (4) | calls from a member on, also across messages to their consumers |
| `get_path` | `source`, `target` | the shortest way between two places through calls and messages |
| `get_impact` | `id` | what a change of it can break, up to the entry points |
| `get_entry_points` | `reaching` | HTTP, message and program entry points; or only those that reach an `id` |
| `get_changes` | | changed symbols, clusters and stored groups of the scope |
| `explain_change` | | the short brief of the change |
| `list_lenses`, `get_lens` | `id`, for example `states:InvoiceSaga`, `events`, `roles`, `object:Invoice`, `change` | [lenses](../archlens/README.md#lenses-and-drawings-any-level-of-abstraction-on-the-same-map), each with its places and proof |
| `list_drawings`, `get_drawing` | `id` | drawings that are on the map already |
| `draw_on_map` | [a drawing](#drawings) | draws it, and answers what the code does not confirm, so that the agent can correct it |
| `get_use_cases` | `id` of a case or an area, `lang` | what the product does for the people who use it: steps, rules, failures, and the place in the code of each |
| `describe_use_cases` | [use cases](#use-cases) | writes or renews them on the level above the map, and answers what the code does not show |

### The five tools for one question

While a model writes an answer in one of the pages it can get other, smaller tools: `search_code`, `read_file`, `list_files`, and for a conversation `search_conversation` and `read_message`. They are open under
`/look/<token>` for this one answer only and cannot be used from outside.

## Notes

Explanations pinned to the places of a change. `archlens digest` prints the change and ends with this format; `archlens notes --set` stores the answer.

```json
{
  "lang": "en",
  "title": "Invoices can be cancelled",
  "summary": "An invoice that was not paid can now be cancelled. The notes follow one request.",
  "goal": "Let the office cancel an unpaid invoice.",
  "notes": [
    {
      "id": "n1",
      "targets": ["InvoiceService.Cancel"],
      "title": "Cancelling has its own method",
      "text": "The office can cancel an unpaid invoice.",
      "before": "An invoice could only be paid.",
      "after": "It can be paid or cancelled.",
      "code": ["+ invoice.Status = InvoiceStatus.Cancelled;"],
      "why": "A paid invoice must be refused here.",
      "kind": "feature",
      "group": "g1"
    }
  ],
  "links": [{ "from": "n1", "to": "n2", "label": "then it is announced" }],
  "groups": [
    { "id": "g1", "title": "Cancelling", "kind": "goal", "fitsGoal": true, "summary": "…", "clusters": ["c1"], "targets": [], "suggestSplit": false, "why": "…" }
  ]
}
```

- `targets` are ids from the digest, or `Type` and `Type.member`.
- `kind` of a note: `feature`, `flow`, `refactor`, `risk`, `info`. Of a group: `goal`, `supporting`, `refactor`, `unrelated`, `infra`, `tests`, `docs`, `deps`, `cleanup`.
- Only `notes` has to be there. `goal`, `groups` and `group` may be left out.
- Notes are stored with a fingerprint of the change, in `.git/archlens/notes-<scope>.json`. When the changed symbols are no longer the same, the map says that the notes are older than the code.

## Drawings

A drawing shows whatever its author wants: states, roles, the life of an object. Every node and arrow says where in the code it comes from.

```json
{
  "title": "An invoice, from open to closed",
  "kick": "Only an unpaid invoice can be cancelled.",
  "level": "states of an invoice",
  "lang": "en",
  "form": "flow",
  "nodes": [
    { "id": "open", "label": "Open", "kind": "state", "at": ["InvoiceStatus.Open"] },
    { "id": "off", "label": "Cancelled", "kind": "state", "at": ["InvoiceStatus.Cancelled"], "quote": "invoice.Status = InvoiceStatus.Cancelled;" }
  ],
  "edges": [{ "from": "open", "to": "off", "label": "office cancels", "at": ["InvoiceService.Cancel"] }],
  "steps": [{ "h": "The office cancels it", "say": "Somebody in the office presses Cancel.", "r": "InvoiceService.Cancel sets the status.", "show": ["open", "off"] }],
  "next": ["What happens to a paid one?"]
}
```

| field | what it is |
| --- | --- |
| `form`, `lanes` | `flow`, or `lanes`: bands such as roles or phases, and each node names its `lane` |
| `kind` of a node | `state`, `event`, `role`, `object`, `step`, `store`, `service`, `screen`, `gate`, `gap` (should be there and is not), `outside`, `idea` |
| `at` | ids, names, or `path:line` |
| `quote` | a line of the code, letter for letter |
| `missing` on an edge | the connection should be there and is not. It holds only when the code really has none |
| `kick`, `pull` | the answer in one sentence; the question it leaves open |
| `steps` | the story: headline `h`, spoken words `say`, the exact sentence `r`, what is shown. `by` (`but`, `so`, `because`, `then`) joins a step to the one before, `aha` marks the turn |
| `cover` on a node | it lies face down until the step with `aha` |

At most 24 nodes, 48 edges, 10 steps and 8 lanes; what is over is left out.

archlens looks every part up and answers with its **proof**:

| proof | meaning |
| --- | --- |
| `line` | the code says it: the quoted line is there, the names meet in that member, or a call or a message joins the two |
| `path` | the two places are joined through other code, and the way is listed |
| `place` | the place exists; what it means is the author's reading |
| `idea` | the author marked it as an idea, not as something in the code |
| `none` | the code does not show it. The page marks it as not confirmed |

A drawing is one file in `.git/archlens/drawings` and is checked again each time it is read, so one that the code has left behind shows it by itself.

## Use cases

What the product does for the people who use it, on the level above the map. `describe_use_cases` takes one object with the things that are new or different; what has a known `id` is replaced, the rest stays, and `gone` takes ids away.

```json
{
  "lang": "en",
  "title": "Invoicing",
  "kick": "The office sends invoices and gets the money in.",
  "who": [{ "id": "office", "n": "Office", "is": "sends invoices and looks after payments" }],
  "areas": [{ "id": "invoices", "n": "Invoices", "is": "from the draft to the payment" }],
  "cases": [
    {
      "id": "cancel", "area": "invoices", "who": ["office"], "n": "Cancel an invoice", "gain": "A mistake does not have to be paid.",
      "start": "They notice a wrong amount.",
      "steps": [
        { "by": "person", "t": "Presses Cancel on the invoice" },
        { "by": "system", "t": "Marks the invoice as cancelled", "at": ["InvoiceService.Cancel"], "quote": "invoice.Status = InvoiceStatus.Cancelled;" }
      ],
      "rules": [{ "t": "Only an unpaid invoice can be cancelled", "at": ["InvoiceService.Cancel"] }],
      "fails": [{ "t": "A paid invoice stays as it is, and a message says why", "at": ["InvoiceService.Cancel"] }],
      "end": "Nobody asks for the money any more.",
      "next": ["submit"]
    }
  ],
  "parts": { "src/Billing": { "say": "Keeps the invoices and their payments." } },
  "gone": []
}
```

| field | what it is |
| --- | --- |
| `by` of a step | `person`, `system` or `outside` (another program, the post, a bank) |
| `at`, `quote` | where the code does it, as in a [drawing](#drawings); a step of a person needs none |
| `f` | the figure that is printed beside a thing |
| `parts` | one sentence for a part of the code, shown on its poster in the level **System** |

At most 10 people, 10 areas and 44 cases, each with 9 steps, 6 rules and 5 failures. archlens answers with a `proof` for each step, rule and failure: `line`, `place`, or `none` when the code does not show it. It is kept in
`.git/archlens/business-<lang>.json` with the version before.

## Packs

What archlens hands to Lector: one JSON file each in `~/.archlens/outbox`.

| field | what it is |
| --- | --- |
| `id` | the name of the file, from the time and the content |
| `title`, `focus` | the title, and the question to answer |
| `material` | plain text: the code of what was picked, how it connects, what the change did. 200,000 characters at most |
| `repo`, `lang`, `provider`, `createdAt`, `status`, `source` | where it comes from, the language, whose plan, when |

Whoever takes a pack moves it to `outbox/sent`. Write a file under another ending and rename it at the end, so that nobody reads half of it.

## The model

`archlens model` prints everything the map knows, `version` 1.

| key | what is in it |
| --- | --- |
| `meta` | repository, branch, commit, scope, labels of both sides, when and how long |
| `modules` | `id`, `name`, `path`, `kind`, `test`, `manifest`, `langs`, `deps` (seen in the code and declared), `declared` |
| `types` | `id`, `name`, `kind`, `ns`, `module`, `lang`, `file`, `line`, `end`, `bases`, `doc`, `attrs`, `members` (ids), `consumes`, `stereo` (roles such as controller, consumer, test), `parts` of a partial type, `routePrefix` |
| `members` | `id`, `t` (its type), `name`, `kind`, `sig`, `file`, `line`, `end`, `doc`, `ret`, `params`, `vtype`, `calls`, `ep` (routes as verb and path), `pub` (messages it sends), `dec` |
| `edges` | `s`, `t`, `k` (`inherits`, `implements`, `uses`, `calls`, `message`), `w` (weight), `label` of a message |
| `files`, `text` | the source files, and their text |
| `errors` | files that could not be read or parsed |

One entry of `calls` is `[name, receiver, line, kind, member id, type id, number of arguments]`. The ids are `null` when the call leaves the repository or cannot be resolved.

With a change there are also `status` (`added`, `modified`, `removed`) on types, members and files, `baseText`, `otherChanges` with `otherText` and `otherBaseText` (changed files that are not code, **with their whole text**), and `summary`.
What needs no model of AI is added too: `goal`, `clusters`, `findings`, `ruleNotes`, `walk`, and the stored `notes`.

## HTTP: archlens

Each project has its own address, `/p/<key>/`; the key is made from its folder. The bare address leads to the default project, or to the one the server was started with. The addresses below come after `/p/<key>`.
A change is chosen with `scope`, `pr`, `base` and `head`, the language of texts with `lang`. Errors are JSON with `error`.

**GET**

| address | answer |
| --- | --- |
| `/` | the page |
| `/api/info` | the repository: name, folder, branch, branches, pull requests |
| `/api/model` | [the model](#the-model) |
| `/api/stamp` | changes when the files, the notes, the drawings or the use cases change; the page asks for it to follow your edits |
| `/api/scenes`, `/api/scene?id=` | what can be shown moving; one scene |
| `/api/understand?q=&at=` | the scenes a question can mean, the best first |
| `/api/lenses`, `/api/lens?id=` | the lenses of this repository; one of them |
| `/api/drawings`, `/api/drawing?id=` | the drawings, checked against the code as it is now |
| `/api/business?lang=` | the use cases, checked against the code as it is now; whether they are being written; whether there is an earlier version |
| `/api/brief?q=&short=` | the whole project in a few pages |
| `/api/projects` | the projects on the list. Only for this computer |
| `/api/outbox?id=` | whether a pack still waits |
| `/api/config`, `/api/login`, `/api/usage?provider=`, `/api/settings`, `/api/marks`, `/api/version` | accounts, the state of a sign-in, tokens used, the shared settings, what was learned about drawing, the version |

**POST**, a JSON object of at most 2 MB

| address | what it does |
| --- | --- |
| `/mcp` | [the tools](#the-tools-of-the-map), one call or a list of them |
| `/api/shot` | a short answer: `prompt`, `provider`, `tier` (`standard`, `best`), `look`, `web`, `free` (a drawing: it may think first) and `pictures` (up to 3, JPEG or PNG in base64; only Claude sees them). A stream of JSON lines: `text`, `see` and `look` (what it looks at and searches for), then `done` with `read`, or `error` |
| `/api/draw` | an agent draws: `question`, `scope`, `lang`, `provider`, `tier`, `picks`, `context`, `start`. A stream of JSON lines: `step`, `draft`, `drawing`, `retry`, then `done`, or `error` |
| `/api/business` | a model writes the use cases: `lang`, `scope`, `provider`, `tier`, `remark` (what should be different), `again` (from the beginning). A stream of JSON lines: `see` (what it looks at), `add` with `item` for each thing as it is written, then `done`, `stopped` or `error` |
| `/api/business/stop`, `/api/business/back` | stop writing; take back the version before, and with the next call the newer one again |
| `/api/chat` | an answer in words from the facts of the model: `question`, `provider`. Without a provider, the facts alone |
| `/api/drawings`, `/api/drawings/check`, `/api/drawings/remove` | keep a drawing, only check it, remove it |
| `/api/outbox`, `/api/lector` | leave a [pack](#packs); start Lector when it is closed |
| `/api/projects` | `{"open": "<folder>"}` puts a project on the list, `{"default": true}` makes this one the default |
| `/api/settings`, `/api/login`, `/api/update` | change shared settings, begin a sign-in, fetch the newest version and start again |
| `/api/marks` | `{"row"}` adds the marks of a picture, `{"rules", "at", "dropped"}` sets the rules, `{"forget": true}` empties the table |

## HTTP: Lector

**GET**

| address | answer |
| --- | --- |
| `/` | the page |
| `/next` | leads to `/`: the address of the page while it was being written |
| `/api/live?source=&id=` | server-sent events: `chats` (the list), `chat` (new or changed turns of the open one), `state`, `gone`, `cloud`, `export`, `ping` |
| `/api/chats`, `/api/chats/<source>/<id>` | all conversations; one with its turns |
| `/api/chat-sources` | how many come from where, and what could not be read |
| `/api/find?q=` | the search in every word |
| `/api/days?skip=`, `/api/day?on=`, `/api/day/text?on=` | the calendar; one day with its map; the words of a day |
| `/api/trees`, `/api/tree?id=` | what was explained |
| `/api/projects`, `/api/guess?q=` | the projects behind the conversations; which of them a question speaks of |
| `/api/brief?source=&id=&words=&short=` | the project of a conversation in a few pages |
| `/api/changed`, `/api/around`, `/api/every`, each with `source`, `id`, `turn`, the last two also `words` | the code a message changed; what its names are in the project; all things of a kind |
| `/api/map?source=&id=`, `/api/map/touched` | the address of the map of a conversation; the places a message touched |
| `/map/<key>/…` | the whole archlens of that repository, with the addresses above |
| `/api/packs`, `/api/packs/live` | whether a page is open; server-sent events with the packs that wait |
| `/api/claude/cloud` | what the add-on has brought |
| `/api/config`, `/api/login`, `/api/usage?provider=`, `/api/settings`, `/api/marks`, `/api/version` | as in archlens |

**POST**

| address | what it does |
| --- | --- |
| `/api/generate` | an answer: `prompt`, `provider`, `tier` (`quick`, `standard`, `best`, `clear`), `web`, `look` (`{"source", "id"}`: the conversation whose project may be read), `free` (a drawing: it may think first), `pictures` (up to 3, JPEG or PNG in base64; only Claude sees them). 4 MB at most |
| `/api/tree`, `/api/day` | keep a tree (24 MB) or the map of a day (1 MB); with an empty one it is forgotten |
| `/api/packs/take`, `/api/packs/back` | take a pack, put it back |
| `/api/map/setup` | install the parsers for the map |
| `/api/claude/addon`, `/api/claude/export?name=`, `/api/claude/sync` | show the folder of the add-on; load a file of *Export data*; what the add-on hands over, from the add-on alone |
| `/api/settings`, `/api/marks`, `/api/login`, `/api/update` | as in archlens |

`/api/generate` answers with plain text as it is written. Lines that begin with `@@` are not part of the answer:

| line | meaning |
| --- | --- |
| `@@WAIT {…}` | what happens before the first word: starting, thinking, searching, looking into a file, trying again |
| `@@ANEW` | what was written so far does not count, the answer begins again |
| `@@USAGE {…}` | the end: tokens, provider, model, and the files that were read |
| `@@ERROR {…}` | the end, with a reason that can be shown |

A `POST` from the page of another address is refused with 403 in both apps. See [who can reach the servers](security.md#who-can-reach-the-servers).
