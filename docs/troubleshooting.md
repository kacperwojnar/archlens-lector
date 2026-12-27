# When something does not work

Begin with the check. It changes nothing and says what is installed, what is running, who is signed in and where conversations were found:

```powershell
python start.py --check
```

It names no conversation, only sources and numbers.

- [Starting](#starting) · [Opening the pages](#opening-the-pages) · [Accounts and answers](#accounts-and-answers) · [Conversations](#conversations) · [The map](#the-map) · [Notes and drawings](#notes-and-drawings) ·
  [Look and voice](#look-and-voice) · [Reporting a problem](#reporting-a-problem)

## Starting

| what you see | why, and what to do |
| --- | --- |
| *Python 3.10 or newer is needed* | install it from [python.org](https://www.python.org/downloads/), then start again |
| *Another program uses port …* | something else uses 7317 or 7331. Close it, or start by hand on another port: `archlens serve . --port 7318`, or set `LECTOR_PORT` before `python lector/serve.py` |
| *The previous version did not stop* | the old server still runs. Close its window or end its process, then start again |
| *did not start. The end of the log …* | the reason is in the last lines. The whole log is in `~/.archlens/logs` |
| *Another window is starting them already* | wait for it. If that window is gone, the mark expires after 5 minutes |
| *Could not look for a newer version* | there is no connection to GitHub. Both apps start with the version you have |
| *The folder is on the branch …, which holds work that is not in main* | the branch is started as it is, and the newest version is not taken. Go to `main` when you want it |
| *The folder has uncommitted changes that collide with the newest version* | commit them or put them aside with `git stash`; `start.py` does not overwrite them |
| *The installation failed* | the reason stands below it. Often it helps to delete the folder `.venv` and start again; behind a company proxy set up `pip` first |

## Opening the pages

| what you see | why, and what to do |
| --- | --- |
| *This server answers only to 127.0.0.1 and localhost* (403) | the page was opened under another name, for example through a tunnel. Put the name into `ARCHLENS_HOSTS` or `LECTOR_HOSTS`, and read [who can reach the servers](security.md#who-can-reach-the-servers) first |
| the page asks to be loaded again, or shows an older version | reload it. When the server itself is older, use **Update** or `python start.py` |
| another repository than expected | the bare address opens the default project. Choose another one in the project menu |

## Accounts and answers

| what you see | why, and what to do |
| --- | --- |
| *is not signed in* | **Connect** in the settings, or `claude` or `agent login` in a terminal |
| *is not installed* | **Connect** installs it, or do it yourself. The Cursor app alone is not enough, it has to be its CLI |
| *Usage limit reached* | the limit of your plan. Wait for the hour that is shown, or choose the other plan |
| *does not offer the model* | your plan has no such model and nothing near it. Update the CLI, or name another one in the [variables](configuration.md#environment-variables) |
| the answer comes from another Cursor model than the one you chose | the CLI does not offer that one to you, so the nearest is taken |
| *This is too long for the model* | ask about a smaller part |
| *has said nothing for … seconds* | the program hung and was stopped. Try again; for slow connections raise `LECTOR_SILENCE` or `ARCHLENS_SHOT_SECONDS` |
| *could not be reached* | the internet connection, or a proxy that the CLI does not know |

## Conversations

First see what is found where. This prints numbers and names of places, no titles:

```powershell
python lector/conversations
```

| what is missing | why, and what to do |
| --- | --- |
| old Claude Code sessions | Claude Code deletes them after 30 days. Raise `cleanupPeriodDays` in its settings. What Lector has explained stays |
| conversations from claude.ai | the browser keeps only the text of those opened lately. Add the [add-on](../lector/README.md#all-conversations-from-claude), or put the file of *Export data* into Downloads |
| the add-on is there and nothing comes | open claude.ai and sign in; its page in the browser shows the last error. With another port than 7331 change `lector/addon/where.js` too |
| a title without text | the text is not on this computer. The row leads to where it is |
| conversations from WSL | the distribution must be running |
| conversations in an unusual folder | name it with `LECTOR_CLAUDE_PROJECTS` or the variables for Cursor in the [list](configuration.md#environment-variables) |
| new messages come late | Lector looks at the files; some programs write only when the agent has finished |

## The map

| what you see | why, and what to do |
| --- | --- |
| a class or a file is missing | folders of builds and packages, generated files, files over 600 KB and languages without a parser are left out. The sources are the files that git knows, and new ones that it does not ignore |
| a call leads to *external* | the method is not in this repository, or the text does not say which one it is. archlens reads the code without compiling it, and shows no guess |
| *Nothing changed here* | nothing differs from the main branch. Choose another scope, or `--base` for another branch |
| the change is much larger than yours | the wrong base. Use `--base origin/<branch>` |
| a pull request does not open | it needs `origin` on GitHub and the right to fetch from it. Titles come from `gh` when it is signed in |
| Lector offers to prepare the map | the parsers are not installed for its Python. The button puts them into `~/.archlens/lib` |
| Lector says there is no repository | the folder of that conversation is gone, is on another computer, or is not in git |
| the map moves slowly | stay on *Modules*, close modules that you do not need, or put a module on a map of its own |

## Notes and drawings

| what you see | why, and what to do |
| --- | --- |
| the notes are older than the code | the change went on after they were written. Run `/explain-changes` again |
| the notes are gone | they belong to one scope. Notes for a pull request do not show in *working tree*, and the other way round |
| *not confirmed* and `?` on a drawing | the code does not show what this arrow claims. Open it to see what was looked for |
| `/explain-changes` is unknown | the commands are files in `archlens/.claude/commands`. Start Claude Code in the folder `archlens`, or copy them to `~/.claude/commands` |
| the agent does not see the tools of the map | register them again with the full path of `archlens`, then start a new session |

## Look and voice

| what you see | why, and what to do |
| --- | --- |
| other typefaces than in the pictures | Google Fonts could not be loaded, so those of your system are used |
| no voice | the voices belong to the browser and the system. Install a voice for your language, or read the captions |
| nothing moves | the system asks for reduced motion |

## Reporting a problem

Open an [issue](https://github.com/kacperwojnar/archlens-lector/issues) with the output of `python start.py --check`, what you did and what you expected. Logs may name your folders, and pictures may show your conversations: look at them before you
attach them.
