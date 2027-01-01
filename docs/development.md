# Development

How to work on the two apps: set up, run the tests, and add a language, a rule, a lens, a figure or a source of conversations. How the parts fit together is in [Architecture](architecture.md).

## Set up

To run the apps nothing has to be built: the page of archlens is plain files, and the [page of Lector](#the-page-of-lector), which is built, is in the repository. Only who changes that page needs Node.

```powershell
git clone https://github.com/kacperwojnar/archlens-lector.git
cd archlens-lector
py -m venv .venv
.venv\Scripts\python -m pip install -e "archlens[test]" pytest-xdist playwright
.venv\Scripts\python -m playwright install chromium
```

On macOS and Linux use `python3` and `.venv/bin/python`. Node is optional, but without it the tests that run the picture engine are skipped.

| to see | run |
| --- | --- |
| the map of a repository | `archlens serve <repo>`; reload the page after a change in `archlens/archlens/web` |
| Lector | `python lector/serve.py`; a change in the page shows after `npm run build`, or at once with `npm run dev`, both in `lector/web` |

After a change in Python start the server again. `python start.py` notices by itself that the code in the folder is newer than the running server.

## Tests

| what | command | needs |
| --- | --- | --- |
| archlens | `python -m pytest -q -n auto` in `archlens/` | git |
| Lector | `python -m pytest -q -n auto` in `lector/` | node for some; archlens installed for the map |
| both pages in a real browser | `python -m pytest -q e2e -n auto` in the main folder | Chromium |
| the start script with a real installation | `ARCHLENS_SMOKE=1`, then `tests/test_start.py` in `archlens/` | the network |

No test asks a real model, uses an account or reads your conversations. The tests of the map build small repositories of their own (`archlens/tests/shop.py`, `billing.py`). The browser tests build an invented computer: a home folder with conversations, a repository, and `e2e/fake_claude.py` in the place of Claude Code.

| variable | what it does |
| --- | --- |
| `E2E_CHROMIUM` | another browser for the tests |
| `E2E_SHOTS` | a folder for pictures of the pages |
| `E2E_SLOW` | makes the browser that many times slower, to find what is only fast enough by luck |

GitHub runs all of it for every push and pull request (`.github/workflows/tests.yml`): both suites on Ubuntu, Windows and macOS with Python 3.10 and 3.13, and the browser tests on Ubuntu. The pictures of the pages are kept with the run as
`pictures-of-the-pages`.

### Is an answer good?

A test can only say that an answer arrives and fits its form. Whether it helps is measured in `evals/`, with a real browser and a **real model on your plan**, about 2 cents for a question:

```powershell
python evals/run.py d5 d6 --chat
```

| option | what it does |
| --- | --- |
| numbers of cases | only these |
| `--chat` | the same question to a plain chat, side by side |
| `--learn` | straight explanations |
| `--judge` | a second model tries the test question with nothing but the answer |
| `--marks` | marks for each answer; ends with an error below 7 of 10 |
| `--name`, `--kept` | a name for the run; judge a kept run again without asking anew |

`python evals/look.py` asks something else: can somebody who has never seen the conversation tell what it is about from the pictures alone, and with how many words to read? About four questions for each of its eight replies.

`python evals/draw.py` is the trial that `free.js` comes from: a model draws with no list of forms to choose from, sees a photograph of its own drawing and puts it right. Its steps are

| step | what it does |
| --- | --- |
| `show` | the button "Show me" of the app itself, in its two ways, as pictures in `evals/out` |
| `today`, `free` | the eight matters of `look.py` as the app shows them now, and drawn freely. `free.js` of both apps prints a drawing in Collage and measures what is cut off, covered or too small |
| `rate` | a judge who is not told which is which marks them; every mark is a row in `evals/ratings.jsonl` |
| `learn` | the table becomes at most seven rules in `evals/rules.json`. A rule needs rows of two conversations, or the word of a person |
| `free --learned` | drawn with these rules. Draw other conversations than those the rules come from, otherwise it proves nothing |
| `page <folder>`, `you votes.json` | a page on which a person chooses without knowing which is which (the key is `evals/vote-key.json`), and their choices as rows of the same table, which count more than those of the judge |

It stops at a quarter of the five hours of the plan (`EVAL_LIMIT`).

`EVAL_MOST` (60) limits the number of questions. The results go to `evals/out`, which git ignores.

## The shared files

What both servers use is in `archlens/archlens/shared`. Both import it from there, so a change needs no copying. These modules use the standard library only, and no other part of archlens;
`archlens/tests/test_shared.py` checks it.

What both pages draw with is in `archlens/archlens/web`, and nowhere else: `press.js`, `prints.js`, `strip.js`, `plate.js`, `mind.js`, `stage.js`, `fresh.js`, `aim.js`, `kit.js`, `real.js`, `free.js`,
`shot.js`, `shot.css` and `program.css`. Lector's page is built from these very files. After a change in one of them run `npm run build` in `lector/web` and commit the built page too.

## The page of Lector

`lector/web` holds it, in React and TypeScript. Whoever only runs Lector needs no Node: the built page, `lector/web/dist/index.html`, is in the repository.

| to do | run in `lector/web` (Node 22) |
| --- | --- |
| set up | `npm ci` |
| see a change at once | `python lector/serve.py` in the main folder, then `npm run dev` |
| check and build | `npm run check`: types, linter, tests, and the page in one file |

CI builds the page again and fails when it differs from the one in the repository. The rules and the layout are in [`lector/web/CLAUDE.md`](../lector/web/CLAUDE.md).

What needs no page is tested without one: `lector/tests/scripts.py` runs the files of `lector/web/deck` and the shared ones in node, as they are written, and the tests beside the
sources run with `npm test`. What needs one is tested in `e2e`, in a real browser. `test_read.py` there judges an explanation on two topics that are written by hand in `e2e/examples.py`: the
Strategy pattern in C# and Big-O with six classes. The other tests go from card to card, so `visit` chooses cards for them (`"cards": true`); a test about the one page says `"cards": False`.
`part()` in `e2e/conftest.py` opens a section of the settings.

## Adding something

### A language on the map

1. Add the grammar to `dependencies` in [`archlens/pyproject.toml`](../archlens/pyproject.toml).
2. Write `archlens/archlens/langs/<language>.py`. It turns the text of one file into the records of `langs/base.py`: `FileSymbols` with `TypeSym`, `Member`, `CallSite` and `Import`. It does not look at other files; joining them is the work of
   `analyzer.py`.
3. In `langs/__init__.py` add the endings to `EXTENSIONS`, the extractor to `_extractor`, and the family to `LANGUAGE_FAMILY` (only languages of one family can call each other).
4. If the ecosystem has its own project file, teach `modules.py` to read it (`MANIFESTS`).
5. Add a small file with its expected symbols to `tests/test_langs.py`.

### An architecture rule

Write `rule_<name>(model)` in `archlens/archlens/rules.py`. It returns findings made with `_finding`, each with a file and a line, and is added to `RULES`. A rule speaks only when the change caused the problem and the code shows it. Add **one change that
triggers it and one that does not** to `tests/test_rules.py`, and a line to [Architecture findings](eval-review.md).

### A lens or a scene

- **A lens** draws something the code says by itself, such as states. In `lenses.py` write the drawing, then add it to `catalog` and `draw`, and its names to `TEXT` in both languages. Every node and arrow needs an `at`, because it goes
  through the same check as a drawing by an agent.
- **A scene** shows something moving. It lives in `scenes.py`; the words with which people ask for it are in `intent.py`.

### A tool for agents

Add it to the list in `agent_tools.py`: a name, a description for the model, the arguments, and a function that returns text. It works in `archlens mcp`, over HTTP and for the drawing agent at once. Add it to [the list](api.md#the-tools-of-the-map).

### A tool for answers

The small drawings, sliders and lists inside an answer are in `web/kit.js`. Each says what it is `for`, how the model has to write it (`spec`), how that is cleaned (`clean`) and how it is drawn. Add a case to `lector/tests/kit_cases.json`: it is read by the
quick tests and tried in the browser.

### A tool for slides

A slide can use most of the tools for answers, and has some of its own in `lector/web/deck/slidekit.js`. For one of its own write there what it is `for`, its `spec`, its `clean` and how much `room` it needs, and draw it in
`lector/web/src/features/lessons/stage/tools.ts`. For a tool of the answers say in `THEIRS` where its parts are, so that the narrator can point at them; `parts.test.ts` counts whether they are all found. The key `at` always is
the place of the element. Put the tool into the invented set in `e2e/decks.py`: the browser tests draw it in every look and on a phone.

### A wish instead of a switch

What a model can work out is a text and not a setting. The matters are listed in `TOPICS` in `archlens/shared/settings.py` and in `web/guide.js`; `settings.guide("map")` on the server and `Guide.text(sets, 'slides')` in the page give the lines for a question.

### A figure, a mechanism, a staging

See [Adding to it](collage.md#adding-to-it) in the page about the look.

### A feature of Lector

Lector's server has a folder for each feature: `conversations`, `days`, `projects`, `explain`, each with its tests beside it. `days`, `projects` and `explain` do not import each other; they use `conversations` and
`archlens.shared`, and `conversations` uses only the shared modules. `lector/tests/test_imports.py` holds this. What two features need goes one step down, not across, or `serve.py` hands it over.

An address is a line in `GET` or `POST` of the feature's `routes.py`: the address and a function that gets the request as `page`. An address that ends with `/` stands for everything under it. Read what a `POST` carries only with
`page.read_json(most)`; it refuses a larger one. Then add the address to [Interfaces](api.md#http-lector).

### A source of conversations

Each source is one file in `lector/conversations/sources/`, and all of them end with a `SOURCE` of the same form: `listed()` for the list, `read(id)` for one conversation, and when it is known, where it
worked and which files change. Write such a file and add it to `GROUPS` in `lector/conversations/chats.py` (and to `CURSOR` there when it holds words of Cursor). The order is the order of precedence: a conversation found
twice is shown once. `turns.py` makes the turns and `reading.py` opens files and databases. A reader only reads, skips what it cannot understand and reports it, so that one broken file hides nothing else. Write an
invented example into the tests, never a real conversation.

### A file for the page of archlens

Add it to `STATIC` in `server.py`, and to `export.py`, so that the exported file stays complete.

### Words on the page

Every text is there in English and Polish: in `web/words.js` for archlens, in `texts.ts` of each feature in `lector/web/src`, and in the tables inside `lector/web/deck`, for Lector.

## Habits of this repository

- **Say only what is proven.** The map shows what the code says; everything else is marked as a guess or left out.
- **Plain words.** Short sentences in the pages, the messages and the documentation.
- **Lector needs nothing but Python.** Its server and `archlens/archlens/shared` use the standard library only.
- **Reading must not disturb.** No locks in git, no writing into the files of other programs.
- **Nothing private.** The repository is public. `archlens/tests/test_nothing_private.py` fails when a key, an address of a person or a home folder of somebody gets into a file. Use `example.com` and names such as `C:\Users\me`.
- **A commit says what is now true**, in a sentence, with the reason below it.
- **Documentation goes with the change.** A new command belongs in [Commands](cli.md), a new variable in [Configuration](configuration.md), a new address in [Interfaces](api.md).
