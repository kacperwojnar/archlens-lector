# Security and privacy

What the two apps read, what they write, what leaves your computer, and who can reach them. The short version:

- Both servers run on your computer and answer only this computer. There is no server of ours, no account with us and no tracking.
- Your code and conversations are read, not changed.
- What goes to a model goes to the plan that you have chosen, and only for something you asked for or switched on.
- Whoever can open one of the servers can read what it shows. There is no password.

Contents: [what is read](#what-is-read) · [what is written](#what-is-written) · [what goes to a model](#what-goes-to-a-model) · [other connections](#other-connections) ·
[who can reach the servers](#who-can-reach-the-servers) · [what a model may do](#what-a-model-may-do) · [accounts and keys](#accounts-and-keys) · [before you share something](#before-you-share-something) ·
[the limits](#the-limits)

## What is read

| app | reads |
| --- | --- |
| archlens | the repositories you open: their files, their index and their commits, through git |
| Lector | the files in which Claude Code, the Claude app, Cursor, Grok and your browser keep your conversations; the repositories in which those conversations worked; the file of Claude's *Export data* in your Downloads folder |

archlens calls git with optional locks switched off and compares through a copy of the index, so it never stands in the way of a commit. A pull request is fetched, but nothing is checked out.
Lector opens databases of other programs read-only, or reads a temporary copy.

## What is written

Nothing into the working tree of a project, and nothing into the files of the agents. What the apps keep, where, and what happens when you delete it is listed in
[Configuration](configuration.md#files-on-your-computer).

Two of those files hold the words of your conversations: `~/.lector/search.db` and `~/.lector/claude-chats.db`. The tree of a text that you pasted holds that text (`~/.lector/trees`). Other trees, days and drawings may quote them. They are not encrypted, so they are as safe as your account on this computer.

## What goes to a model

| when | what is sent |
| --- | --- |
| **Explain this**, a question in a conversation | the part of the conversation it needs, the code it changed, and short excerpts about the names in it |
| an explanation of a whole conversation, slides from it, the map of a day | that conversation, or the words of that day |
| a question on the map | the code of what you picked, how it connects, what the change did |
| a drawing on the map | the question, the conversation around it when it comes from one, and what the agent reads with the tools of the map |
| a question about a project | a summary of the project, and the files that the model opens while it answers. The page shows which |
| a lesson from code or a project | the outline, and the parts you opened |

- It goes to the plan chosen in the settings: Claude, through your Claude Code, Cursor, through its CLI, or the Anthropic API with your key. Their terms apply to it.
- In Lector, recognisable keys, tokens, passwords and private keys in conversations are replaced by `<secret>` before anything is sent. This finds known forms, not every secret.
- When a model looks into a project, **private files stay closed**: `.env` files, keys and certificates (`.pem`, `.key`, `.pfx`, `.p12`, …), SSH keys, `.npmrc`, `.netrc`, `.pypirc`, `.aws/credentials` and their like, and files whose
  name speaks of a secret, credential, password or token. Code with such a word in its name stays readable (`PasswordHasher.cs`, `token_service.py`), because questions are about it, unless it is a place for the
  secrets themselves (`secrets.py`, `credentials.js`). So a password written into ordinary code is sent with that code. Files that git ignores and everything outside the project stay closed too.
- With *Searching the web* switched on, the model can also send words to a web search.
- Opening a map, a conversation, the search or the days sends nothing. Three things do ask by themselves: *The point without asking* explains a long reply when it comes, Lector begins with a pack that you sent from the
  map, and the map of a tree asks once for short titles of its branches.

## Other connections

| to | when | how to avoid it |
| --- | --- | --- |
| `origin` of this repository | `start.py` fetches the newest version; a running app asks for the newest commit at most every half an hour | `--no-fetch`; `ARCHLENS_NO_UPDATE_CHECK=1` |
| `origin` of your project | only for the scope *pull request* | `--no-fetch` |
| GitHub, through `gh` or its public address | titles and authors of pull requests | `--no-network` for the commands |
| Google Fonts | the typefaces of the pages. archlens loads them only in Collage | another look in archlens; without a network the faces of your system are used |
| `cursor.com`, `claude.ai` | **Connect** installs the Cursor CLI or Claude Code with its maker's own script, when it is not there yet | install and sign in by yourself |
| the package index of Python | the first start, and the parsers for the map in Lector | |
| `claude.ai` | the [add-on](../lector/README.md#all-conversations-from-claude), only if you have added it | do not add it, use *Export data* |

## Who can reach the servers

The servers listen on `127.0.0.1`. Two dangers remain even then, because your browser also opens pages of strangers:

| danger | protection (`shared/hosts.py`, used by both) |
| --- | --- |
| a page points its own name at your computer (DNS rebinding) and reads the answers | a request for any name but `127.0.0.1`, `localhost` and `[::1]` gets 403 |
| a page sends a request to your computer, which would start something | a `POST` with the address of another page gets 403 |

Both are checked before anything else, for every address. The one exception is the add-on, which may use only `/api/claude/sync`, and Lector knows it by its fixed identity.

**If you open them wider**, with `--host`, a tunnel, `LECTOR_HOSTS` or `ARCHLENS_HOSTS`:

- there is no password, so whoever gets there can read the repository, or with Lector all your conversations, and can spend your plan;
- the list of your projects and every project but the one the server was started with stay closed for anyone who does not come from this computer;
- put something that asks for a password in front, or use `ssh -L`, which needs no change at all.

On Windows the port belongs to one server alone, so no second program can sit on it unseen.

## What a model may do

Text in a conversation or in code can try to give orders to a model. So the model that answers has nothing it could do harm with:

- **Claude Code** is started in an empty temporary folder with no tools, with your settings, hooks, plugins and MCP servers left out, and refuses whatever was not allowed beforehand. When a question needs it, it gets the web search, or the
  [five tools](api.md#the-five-tools-for-one-question) that only read this project, or both.
- **The Cursor CLI** is started in its *ask* mode, in an empty temporary folder.
- **The agent that draws** gets the tools of the map. The only thing it can change is the drawing.
- What comes back is data. It is read against a fixed form; a drawing is cleaned with DOMPurify; formulas and conditions are read by a small grammar and never run as code.
- Every tool that is open for one question is closed when the question is answered.

Your **own** Claude Code or Cursor session, connected through `archlens mcp`, keeps the rights that you gave it. archlens adds only its tools to them.

## Accounts and keys

- The apps never see your password. `claude` and `agent` sign in by themselves in your browser, and the apps ask them whether you are signed in.
- `ANTHROPIC_API_KEY` and `CURSOR_API_KEY` are read from the environment and are never written down or shown.
- The add-on reads your conversations in the browser in which you are signed in. No cookie and no token reaches Lector.

## Before you share something

| what | look for |
| --- | --- |
| `archlens export`, `archlens model` | they hold the **source code** of the project, and with a change also the **whole text of changed files that are not code**. A new `.env` that git does not ignore is one of them. Run `git status` first, or export with `--scope none`, which has no change in it |
| `archlens export --drawings` | drawings may quote a conversation |
| `archlens digest`, `review` | the changed code, line by line |
| Markdown notes, pictures of a map | what was explained, with real names |
| Lector as an artifact | the database rule in [Running it](../lector/README.md#running-it) keeps everything private to you. Keep that rule when you publish your own |

For a report of a problem use `python start.py --check` and `python lector/conversations`: they print numbers and states only.

## The limits

- The names of files decide what is private. A password written into `settings.py` is not recognised by its name.
- `<secret>` replaces known forms of keys. A secret in plain words is sent like any other word.
- On the map, the code that you pick is sent as it is.
- Other programs that run under your account can reach the servers and read the files in `~/.archlens` and `~/.lector`.

This repository is public, so one of its tests, `archlens/tests/test_nothing_private.py`, looks through every file for keys, addresses of people and folders of somebody's computer.
