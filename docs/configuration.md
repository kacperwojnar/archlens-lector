# Configuration

Both apps work without any configuration: start them, connect an account in **Settings**, done. This page is for everything else.

- [Accounts and models](#accounts-and-models)
- [Settings](#settings)
- [Ports and addresses](#ports-and-addresses)
- [Files on your computer](#files-on-your-computer)
- [Environment variables](#environment-variables)

## Accounts and models

An answer comes from one of three places:

| | how it is reached | signing in |
| --- | --- | --- |
| **Claude** | the Claude Code program on your computer, on your Claude plan | *Settings → Connect Claude*, or `claude auth login` |
| **Cursor** | the Cursor CLI on your computer, on your Cursor plan | *Settings → Connect Cursor*, or `agent login` |
| **Anthropic API** | with a key, billed by use | `ANTHROPIC_API_KEY`, used only when Claude Code is not signed in |

**Whose plan** in the settings decides: *Like the conversation*, called *Same as the conversation* in archlens (Cursor explains a conversation from Cursor, Claude one from Claude Code; on the map it means Claude), *Claude*, or *Cursor*. When only one is
connected, that one answers everything. `CURSOR_API_KEY` works in place of signing in to Cursor.

| used for | Claude model | changed with |
| --- | --- | --- |
| quick questions in a lesson | `claude-haiku-5-5` | `LECTOR_CLAUDE_QUICK` |
| the usual answers in Lector | `claude-sonnet-5-6` | `LECTOR_CLAUDE_STANDARD` |
| whole explanations, maps, and everything with the highest quality | `claude-opus-5-6` | `LECTOR_CLAUDE_BEST` |
| answers and drawings on the map | `claude-sonnet-5-6` | `ARCHLENS_CLAUDE_MODEL` |
| drawings with the better model | `claude-opus-5-6` | `ARCHLENS_CLAUDE_BEST` |

Which of them answers for which **Quality** is in [Lector's settings](../lector/README.md#settings). With Cursor both apps ask for Grok 4.7 with low effort and a context of 256k, or take the nearest model that your
Cursor CLI offers.

## Settings

Shared by both apps, in `~/.archlens/settings.json`. A setting that nobody touched is not in the file, and anything else in it is ignored.

| key | values | meaning |
| --- | --- | --- |
| `lang` | `pl`, `en` | the language of the pages, the explanations and the voice |
| `look` | `kolaz`, `grafit`, `current`, `porcelana`, `tusze` | how the map, the explanations and the lessons look: Collage, Night, AR glasses, Porcelain, Two inks |
| `theme` | `auto`, `light`, `dark` | *The program*: what is around that is as the system says, light or dark |
| `plan` | `talk`, `claude`, `cursor` | whose plan answers; `talk` is *Like the conversation* |
| `quality` | `fast`, `auto`, `best` | *Faster*, *Choose for me*, and *More thorough*, called *More precise* in archlens |
| `wish` | text, 600 characters | *Always keep in mind*: goes with every question |
| `guides` | texts by matter, 2,000 characters each: `pictures`, `slides`, `map`, `cases` | *In your own words*: how somebody wants the pictures, the slides, the map and the use cases. Goes with the questions of that matter; without one the model decides |
| `saved` | up to 12 sets of `n` (a name), `wish` and `guides` | these texts, kept under a name to be taken back at once |
| `answer` | `auto`, `text`, `tools` | whether a short answer is words, a ready tool, or the model's choice |
| `draw` | `true`, `false` | whether an answer gets a picture |
| `freehand` | `true`, `false` | whether "Show me" is drawn from nothing (a minute or two, two or three questions to the best model and a short one that marks the picture) or from the ready forms |
| `web` | `true`, `false` | whether the web may be searched |
| `memo` | `auto`, `scene`, `places`, `word`, `story`, `groups` | how the picture to remember hangs together |
| `toolsOff` | list of names | tools of an answer that you have switched off |

What a model can work out by itself is a text and not a switch. You can write such a text by hand, or say in one sentence how it should be and let a model put it where it belongs; both are in *Settings → In your own words*.

Everything else (voice, captions, what the list shows, …) belongs to one page and is kept in the browser.

## Ports and addresses

| | port | changed with |
| --- | --- | --- |
| archlens | 7317 | `--port`, or `ARCHLENS_PORT` for `start.py` |
| Lector | 7331 | `LECTOR_PORT` |

With another `LECTOR_PORT`, write the same number into `lector/addon/where.js` and load the add-on again.

Both answer only to `127.0.0.1`, `localhost` and `[::1]`. A tunnel that ends on `localhost`, such as `ssh -L`, needs nothing more. To open an app under another name, list the names before it starts, separated by commas, without
`http://` and without the port:

```powershell
$env:LECTOR_HOSTS = "lector.example.com"
$env:ARCHLENS_HOSTS = "archlens.example.com"
python start.py
```

There is no password. Read [who can reach the servers](security.md#who-can-reach-the-servers) first.

## Files on your computer

Nothing is ever written into the working tree of a project that you open, and nothing into the files of Claude Code or Cursor.

### Shared: `~/.archlens`

| path | what is in it | when you delete it |
| --- | --- | --- |
| `settings.json` | the shared settings | they are back to what the apps choose |
| `marks.json` | what the model has learned from its own pictures (also in the settings: "Forget it") | it begins to learn anew |
| `projects.json` | the folders of the 20 projects opened last, and the default one | the list starts again |
| `outbox/`, `outbox/sent/` | packs for Lector: waiting, and taken | a waiting pack is lost |
| `usage.json` | tokens used by archlens | the count starts again |
| `lib/` | parsers that Lector installed for the map | they are installed again on a click |
| `logs/archlens.log`, `logs/lector.log` | what the servers printed since `start.py` started them | nothing |
| `start.json`, `start.lock` | how the last start went; held while a start is running | nothing |
| `drawings/` | drawings for a folder that is not a git repository | those drawings are lost |

### Lector: `~/.lector`

| path | what is in it | when you delete it |
| --- | --- | --- |
| `trees/<id>.json` | everything that was explained, one file for each tree | explanations that no browser holds any more are lost |
| `days/<date>.json` | the maps of the days | those maps are lost |
| `search.db` | every word of all conversations, for the search and the days | the next search reads everything again |
| `claude-chats.db` | conversations from claude.ai, whole | they have to be brought again |
| `cloud/` | Claude Code sessions from the cloud, one folder for each repository | they have to be brought again |
| `usage.json` | tokens used by Lector | the count starts again |

### In a repository: `.git/archlens`

| path | what is in it |
| --- | --- |
| `notes-<scope>.json` | the explanations of a change |
| `drawings/` | the drawings on its map |
| `business-<lang>.json` | the use cases, with the version before |

They are inside `.git`, so they never appear as a change and are never pushed.

### In this repository

`archlens/.venv` is made by `start.py`. `archlens-start.txt` in it says for which dependencies it was made; delete the folder to have everything installed again.

### In the browser

Lector keeps the code of a project that you loaded in IndexedDB, and settings and the newest trees in `localStorage`. As an artifact it keeps lessons in the artifact's database, which only you can read.

## Environment variables

Set them before the server starts. All of them are optional.

### Both apps

| variable | default | meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | | the Anthropic API, when Claude Code is not signed in |
| `CURSOR_API_KEY` | | Cursor, without signing in |
| `ARCHLENS_CLAUDE` or `LECTOR_CLAUDE` | found by itself | the path of the `claude` program |
| `ARCHLENS_CURSOR_AGENT` or `LECTOR_CURSOR_AGENT` | found by itself | the path of the Cursor CLI |
| `ARCHLENS_SETTINGS` | `~/.archlens/settings.json` | the shared settings |
| `ARCHLENS_PROJECTS` | `~/.archlens/projects.json` | the list of projects |
| `ARCHLENS_OUTBOX` | `~/.archlens/outbox` | the packs for Lector |
| `ARCHLENS_NO_UPDATE_CHECK` | | set to anything: never look for a newer version by itself |

### archlens

| variable | default | meaning |
| --- | --- | --- |
| `ARCHLENS_PORT` | `7317` | the port, for `start.py` only |
| `ARCHLENS_HOSTS` | | more names under which it may be opened |
| `ARCHLENS_CLAUDE_MODEL`, `ARCHLENS_CLAUDE_BEST` | [above](#accounts-and-models) | the models |
| `ARCHLENS_LECTOR` | the `lector` folder beside it | where Lector is, for starting it |
| `ARCHLENS_USAGE` | `~/.archlens/usage.json` | the count of tokens |
| `ARCHLENS_SHOT_SECONDS` | `120` | the longest wait for a short answer; twice as long when it may look into the code or the web |
| `ARCHLENS_TOOLS_SECONDS` | `25` | how long an agent that draws may stay silent before it is started without tools |
| `ARCHLENS_BUSINESS_SECONDS` | `420` | the longest wait for the use cases of a project |
| `ARCHLENS_RETRY_AFTER` | `1.5` | seconds before the one more try |

### Lector

| variable | default | meaning |
| --- | --- | --- |
| `LECTOR_PORT` | `7331` | the port |
| `LECTOR_HOSTS` | | more names under which it may be opened |
| `LECTOR_CLAUDE_QUICK`, `LECTOR_CLAUDE_STANDARD`, `LECTOR_CLAUDE_BEST` | [above](#accounts-and-models) | the models |
| `LECTOR_ARCHLENS` | the `archlens` folder beside it | where archlens is, for the shared modules and the map |
| `ARCHLENS_LIB` | `~/.archlens/lib` | where its parsers are installed |
| `LECTOR_SILENCE` | `120` | seconds without a word before an answer is given up |
| `LECTOR_RETRY_AFTER` | `1.5` | seconds before the one more try |
| `LECTOR_NEAR` | `8` | how often, in seconds, an open conversation from the cloud is asked for |
| `LECTOR_USAGE`, `LECTOR_TREES`, `LECTOR_DAYS`, `LECTOR_SEARCH`, `LECTOR_KEPT` | in `~/.lector` | the count of tokens, the trees, the days, the search, `claude-chats.db` (the `cloud` folder lies beside it) |
| `LECTOR_DOWNLOADS` | your Downloads folder | where the file of *Export data* is looked for |

### Where Lector looks for conversations

Needed only when a program keeps its files somewhere unusual. `CLAUDE_CONFIG_DIR`, `CURSOR_DATA_DIR`, `CURSOR_CONFIG_DIR` and `GROK_HOME`, which those programs know themselves, are respected.

| variable | what it points to |
| --- | --- |
| `LECTOR_CLAUDE_PROJECTS` | the transcripts of Claude Code (`~/.claude/projects`) |
| `LECTOR_CLAUDE_DESKTOP` | the data of the Claude desktop app |
| `LECTOR_CLAUDE_WEB` | the storage of claude.ai in a browser |
| `LECTOR_CURSOR_PROJECTS` | the transcripts of Cursor (`~/.cursor/projects`) |
| `LECTOR_CURSOR_CHATS` | the conversations of the Cursor CLI (`~/.cursor/chats`) |
| `LECTOR_CURSOR_DB` | the database of the Cursor editor (`state.vscdb`) |
| `LECTOR_CURSOR_SEARCH` | the index of Cursor's own search |
| `LECTOR_GROK_SESSIONS`, `LECTOR_GROK_CLI` | the sessions of Grok: of the agent host, and of its CLI |
| `LECTOR_MOLTEN_INDEX` | the list of conversations of Cursor's agent window |
| `LECTOR_HOMES` | more home folders to look into |

With `LECTOR_CURSOR_DB`, `LECTOR_CURSOR_PROJECTS`, `LECTOR_CURSOR_CHATS` or `LECTOR_CLAUDE_PROJECTS` set, Lector looks only where it was told. The search index, the days, the trees and the kept conversations are then
not written to `~/.lector`, unless their own variable names a place. The tests use this to stay away from your conversations.

### Commands and tests

| variable | meaning |
| --- | --- |
| `LECTOR_ARTIFACT` | the id or link of your Lector artifact, for `/explain-changes` and `/to-lector` |
| `ARCHLENS_SMOKE=1` | also tests a whole start with a real installation |
| `E2E_CHROMIUM` | a browser that is installed already, for the tests in a browser |
| `E2E_SHOTS` | a folder for pictures of the tested pages |
| `E2E_SLOW` | slows the browser down so many times, to find tests that pass only on a quick computer |
| `EVAL_MOST` | how many questions one evaluation may ask, 60 |
