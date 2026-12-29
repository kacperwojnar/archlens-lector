# For an agent that works on this repository

Two apps that run on one computer: **archlens** draws a map of a repository, **Lector** explains conversations with coding agents.
How the parts fit together: [docs/architecture.md](docs/architecture.md). How to add a thing: [docs/development.md](docs/development.md).

## Where things are

| folder | what is there |
| --- | --- |
| `archlens/archlens/` | the map: server, parsers, lenses, drawings; `web/` is its page |
| `archlens/archlens/shared/` | what both servers use: accounts, the way to a model, settings, hosts, versions, what a model may read. Standard library only |
| `lector/serve.py` | Lector's server: only the start. The addresses of a feature are in its `routes.py` |
| `lector/conversations/` | reading, following, searching and keeping what was said to agents; `sources/` has one file for each place it comes from |
| `lector/days/` | the days |
| `lector/projects/` | the project behind a conversation: which it is, names, things of a kind, the map |
| `lector/explain/` | the questions to a model, what was explained, and what the map sends |
| `lector/web/` | Lector's page: React and TypeScript, one folder for each feature. Read [`lector/web/CLAUDE.md`](lector/web/CLAUDE.md) first |
| `lector/addon/` | the add-on for the browser |
| `docs/` | documentation; it changes together with the code |
| `e2e/`, `evals/` | tests in a real browser; how good the answers are |

## Who may import whom

`days`, `projects` and `explain` do not import each other. They use `conversations` and the shared modules; `conversations` uses only the shared ones.
`lector/tests/test_imports.py` checks it, and holds the exceptions that still exist. The tests of a feature are in its folder. That list only gets shorter.

## Tests

```
cd archlens && python -m pytest -q -n auto
cd lector   && python -m pytest -q -n auto
python -m pytest -q e2e -n auto        # in the main folder; needs Chromium, or E2E_CHROMIUM=<path>
```

## What not to touch

- `lector/web/dist/index.html` is built. Change the sources, run `npm run check` in `lector/web`, and commit both.
- What both pages draw with is in `archlens/archlens/web/` alone. Lector's page is built from those very files, so build it again after a change there.
- `lector/vendor/` is code of other people.
- The server of Lector uses the standard library of Python only.
- Nothing private goes into a file, also not into a test: this repository is public.
- The order of `GROUPS` in `lector/conversations/chats.py` decides which source wins; it is not a matter of taste.
- Never weaken a test to make it pass.

A commit says what is now true, in a sentence, with the reason below it.
