# Command line

Every command of the repository. [Starting both apps](#startpy-both-apps) · [archlens](#archlens) · [Lector](#lector) · [Commands in Claude Code](#commands-in-claude-code)

The examples are for Windows. On macOS and Linux write `.venv/bin/` in place of `.venv\Scripts\`, and `python3` where `python` is an older one.

## start.py: both apps

```powershell
python start.py [project] [--check] [--stop] [--no-open] [--no-fetch]
```

`start.cmd` (Windows) and `start.command` (macOS) do the same on a double click. A folder dropped on `start.cmd` is the project.

| argument | what it does |
| --- | --- |
| `project` | opens this project on the map and makes it the default one |
| `--check` | says what works on this computer and what does not. Numbers and states only, no text and no title of any conversation |
| `--stop` | stops both |
| `--no-open` | does not open the browser |
| `--no-fetch` | does not look for a newer version and starts what the folder holds |

What a start does, in this order:

1. **Fetches** `main` from `origin`. It only ever moves the folder forward. A branch with work that is not in `main` is left alone and started as it is, and so are uncommitted changes that
   collide with the new version. A clean branch that is already in `main` is switched to `main`.
2. **Stops** the older copy of the two apps on their ports. When another program holds a port, it says which one and stops there; it never ends a foreign program.
3. **Installs** archlens into `archlens/.venv`, only the first time or when the dependencies, the version of Python or the folder have changed.
4. **Starts** both servers on their own, so they stay when the window is closed, and waits up to 45 seconds for each to say that it runs exactly the code of this folder. When one does
   not, the last 15 lines of its log are printed.

The exit code is 0 when both run and 1 when something failed. Messages are in the language chosen in the apps, Polish or English. The logs are in `~/.archlens/logs`.
The ports can be changed with [`ARCHLENS_PORT` and `LECTOR_PORT`](configuration.md#ports-and-addresses).

## archlens

After an [installation](../archlens/README.md#install) the command is `archlens\.venv\Scripts\archlens`. `python -m archlens` is the same.

| command | what it gives | where it goes |
| --- | --- | --- |
| [`serve`](#archlens-serve) | the interactive map | a local server, port 7317 |
| [`export`](#archlens-export) | the map as one HTML file | `archlens.html` |
| `model` | the whole model as JSON ([its shape](api.md#the-model)) | the terminal, or `-o` |
| `digest` | the change as plain text for an AI, and the format in which it should answer | the terminal, or `-o` |
| [`notes`](#archlens-notes) | stores, shows or clears the notes on the map | `.git/archlens` of the repository |
| `explain` | a short brief of the change: goal, what is possible now, steps in order, what does not fit, what to watch | the terminal, or `-o`; `--json` |
| `review` | the review pack: findings, then every changed member with its callers, entry points, messages and siblings | the terminal, or `-o`; `--json`, or a name that ends in `.json` |
| `groups` | clusters of the change as JSON, made without a model | the terminal, or `-o` |
| `describe` | a description for a pull request, from the stored notes and groups. It is never posted | the terminal, or `-o` |
| [`lector`](#archlens-lector) | the exact atlas and the lesson about the change, for Lector | the terminal, or `-o` and `--inbox` |
| [`outbox`](#archlens-outbox) | the packs that wait for Lector | `~/.archlens/outbox` |
| [`mcp`](#archlens-mcp) | a server of tools for an agent | standard input and output |

### Which change: the options of a scope

All commands except `serve` and `outbox` take a repository (the current folder when left out) and these options:

| option | meaning |
| --- | --- |
| `--scope worktree` | uncommitted changes against `HEAD`, staged or not, and new files. This is the default |
| `--scope none` | the project as it is, no change |
| `--scope staged` | what the next commit contains |
| `--scope branch [--base main]` | everything since the branch left its base, uncommitted changes too. Without `--base`, the default branch |
| `--scope pr --pr 42 [--base …]` | a pull request, fetched from `origin` as `pull/42/head` and read without a checkout |
| `--scope range --base v1.0 [--head v1.1]` | any two commits, tags or branches; without `--head`, up to the working tree |
| `--no-fetch` | for a pull request: use what was fetched before |
| `--no-network` | do not ask GitHub for the title and the text of a pull request |
| `--hub-threshold 4` | clusters joined only through a type that more than this many changes use are split |

A failure of git (no such branch, no such pull request) is printed and ends with exit code 2.

### archlens serve

```powershell
archlens serve [repo] [--default] [--port 7317] [--host 127.0.0.1] [--no-open]
```

Without a repository it opens the default project, or the current folder when none was chosen. `--default` makes this repository the default one. `--host` is the address to listen
on; read [who can reach the servers](security.md#who-can-reach-the-servers) before you change it.

### archlens export

```powershell
archlens export C:\path\to\repo --scope branch -o review.html
```

The file holds the viewer, the layout engine, the model **with the source code of the project's files**, the lenses and the scenes. It works offline and can be attached to a pull request. The folder of the repository on your disk is left out.
Drawings and the use cases that a model wrote are added only with `--drawings`, because they may quote a conversation.

> **Look at the change before you share the file.** It also holds the whole text of changed files that are not code, such as configuration. A new `.env` that git does not ignore is a changed file too, and its
> content would be in the export. `git status` shows what counts as changed.

### archlens notes

```powershell
archlens notes C:\path\to\repo --scope branch --set notes.json
archlens notes C:\path\to\repo --scope branch --show
archlens notes C:\path\to\repo --scope branch --clear
```

`--set -` reads from standard input. Notes belong to one scope, so use the same `--scope`, `--pr`, `--base` and `--head` as for the digest they answer. The [format](api.md#notes) stands at the end of every
digest. An open map shows new notes within a few seconds and says when the code has moved on since they were written.

### archlens lector

```powershell
archlens lector C:\path\to\repo --existing existing.json -o project.json --inbox inbox.json
```

`--existing` is the project document that Lector has now; what a model wrote into it earlier is kept. `--inbox` writes a second file with the lesson about the change. `/explain-changes` runs this for you.

### archlens outbox

`archlens outbox` prints the waiting packs as JSON. `archlens outbox --remove <id> <id>` moves them to `outbox/sent`. The outbox is shared by all repositories.

### archlens mcp

```powershell
claude mcp add archlens -- C:\path\to\archlens\.venv\Scripts\archlens mcp C:\path\to\repo
```

For Cursor, or for a whole team, the same command in `.cursor/mcp.json` or `.mcp.json`:

```json
{
  "mcpServers": {
    "archlens": {
      "command": "C:\\path\\to\\archlens\\.venv\\Scripts\\archlens",
      "args": ["mcp", "C:\\path\\to\\repo", "--scope", "branch"]
    }
  }
}
```

The options of a scope decide which change the tools see. [The 23 tools](api.md#the-tools-of-the-map).

## Lector

| command | what it does |
| --- | --- |
| `python lector/serve.py` | the local server on port 7331. It has no options; [environment variables](configuration.md#environment-variables) change what it does |
| `python lector/conversations` | how many conversations each source gives and what could not be read. It prints no text of any of them |
| `npm run check` in `lector/web` | checks Lector's page and builds it, [after an edit](development.md#the-page-of-lector); needs Node 22 |

## Commands in Claude Code

The first four are in `archlens/.claude/commands`, so they are there when Claude Code is started in the `archlens` folder. `/tolearn` is a plugin in `lector/tolearn`.

| command | what it does |
| --- | --- |
| `/explain-changes [repo] [scope]` | reads the change, writes explanations onto the map, prepares the description of the pull request, answers with a short brief, and sends the atlas and a lesson to Lector |
| `/explain-in-chat [repo] [scope]` | the brief only, in the chat |
| `/review-changes [repo] [scope]` | walks through the review pack, confirms or rejects each finding in the code, stores confirmed risks as notes |
| `/to-lector` | puts the packs of the outbox into the inbox of Lector's artifact |
| `/tolearn [what]` | sends the question, the conclusions and the key code of the current chat to Lector as a lesson |

A scope is written here as `worktree`, `staged`, `branch`, `pr 42` or `range v1.0 v1.1`. None of these commands posts anything to GitHub unless you say so. `/explain-changes` and `/to-lector` need
the artifact connector of Claude and `LECTOR_ARTIFACT`, the id or the link of [your own Lector](../lector/README.md#running-it).
