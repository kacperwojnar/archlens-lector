# The page of Lector (lector/web)

React, TypeScript and Vite. `python lector/serve.py` shows it under `/`, and the same file is what one publishes as an artifact.

## Before you finish

    npm ci            once
    npm run check     types, linter, quick tests, and the build (a few seconds)
    python -m pytest -q e2e -n auto     in the main folder, in a real browser

Commit `dist/index.html` together with the sources: a clone has to run without Node, and CI builds it again and compares.

## Where things are

| folder | what belongs there |
| --- | --- |
| `src/features/<name>` | one feature: page, state, texts, styles, tests. Others use only its `index.ts` |
| `src/shared` | what more than one feature needs: `api`, `settings`, `texts`, `ui`, `look`, `engines`, `navigation`, `keys`, `voice` |
| `src/app` | the frame that puts the features together |
| `deck` | what a model is asked for, how its answers are read, and the drawings that are made of them: plain scripts that need no page. They are imported as `lector:<name>`; `src/shared/engines/deck.d.ts` gives their types |
| `build` | the shared files of archlens and those of `deck` as modules, and the rule about imports |

Whatever somebody writes in is `shared/ui/Write.tsx`, never a `<textarea>` or an `<input>` of its own: `Write` is the field, `Composer` the field with its
buttons in a row below. (Two are their own because they are not a place for a question: the big box of the page **New**, and the lines of a plan.) It takes the colours of the program (`--p-…` in `write.css`, read at the root), so it looks the same inside something that is shown; do
not style it from a feature. One line, for a name or a search, has the class `fld`. The field of a short answer is built by `shot.js` for both apps and follows the
same rules in `shot.css`.

`features/days` is the example to follow: `read.ts`, `prompt.ts`, `notes.ts` and `thoughts.ts` are plain functions, `store.ts` holds the state and the
work that goes on while the page is closed, the `.tsx` files only show.

`features/conversations` shows one conversation and the list of all. Others open one with `openConversation({ source, id, at })`; what they can do with the
open one is handed to `ConversationPage` by `src/app` (`tools`), because this feature knows none of them. `store.ts` there holds the stream from the server
and decides which conversation is open.

`features/explain` holds the short answers: under a message, at marked words, from the line below. `shot.js` draws one and leads it. `shots.ts` says where it
stands and what it is asked, `know.ts` what the model is told, `quick.ts` the bubble. `tree.ts` keeps the tree: whatever this version does not
know in it is carried along, and what another tab has written meanwhile is kept. `session.ts` holds the open conversation with its tree.

`features/explain/read` is what an explanation looks like: one page, read from its answer down, unless somebody has chosen cards (`settings.cards`, `onePage()` in `ever.ts`). `Reading.tsx` puts the page together and
takes the player along while it is scrolled, `First.tsx` is the answer with its picture and the list of parts, `Part.tsx` one part, `Last.tsx` what stays and where to go on. An answer that was told in small pictures (`strip.js` of archlens) stands at the top as it was (`Frames.tsx`), and each part says into which of them it goes (`of`). `shape.ts` decides from what a part holds how it is laid out:
`code` (cut where the next words begin, the drawing beside it), `states` (one picture for each state) or `scene` (one drawing, and another after a step that takes something away); `Steps.tsx` and `Listing.tsx` show it. `Ask.tsx` is the only field: an answer comes under the part that is being read, a remark
changes that part or all of it. `edit.ts` is what somebody does by hand (move, take out, mark), at once, with undo, without a model; `tools.ts` is the menu of one part, `menu.ts` the one of all of it. A typed topic opens this page right away; under a
message there is still the short answer first. A lesson in chapters comes only for who asks for one in words, or has chosen it (`settings.long`).

`features/explain/cards` holds what is explained and how it is asked for, and shows it as cards and lessons. `make.ts` asks for them, `write.ts` puts what the model is writing into them,
`nodes.ts` reads and keeps them, `player.ts` says which card somebody stands at, `Panel.tsx` and its neighbours only show. The rules of a card, most of its forms and
the questions to the model are in `deck` (`lector:engine`, `lector:forms`, `lector:texts`).
What those files take of the page is given by `bridge.ts`, under the names they know. `again.ts` puts one card, all of it or the rest right after a remark, `versions.ts` keeps what stood there before, and
`brief.ts` is the choice and the plan before a lesson. `intent.ts` settles what a remark means before anything is written again, and looks afterwards whether all of it is there; `Got.tsx` shows it, to be corrected. `Walk.tsx` is
the main form: code and a drawing that grow step by step (its rules are in `deck/walk.js`). Which of these a typed line means is guessed by `deck/mend.js`. `aloud.ts` reads the cards: it takes the sentences from the page itself and lights
them there, so nothing has to be written twice; `readFrom` begins at marked words. `dig.ts` is the show of a whole field with its map of topics. The small moving
pictures (`live`) are drawn by `deck/live.js`, `plates.js` and `presets.js`. `menu.ts` is what stands behind the three dots. `begin.ts` is how every
explanation begins and ends, whichever way it is told.

`features/explain/ways` holds the other ways of telling: an imagined place (`Place.tsx`, `Scene.tsx`) and all of them one after another (`Each.tsx`,
`EachMap.tsx`). `write.ts` asks for them (`explainAs` takes any way), `piece.ts` puts one scene or one thing right, `tell.ts` goes from one way to another. A way
that is only looked for or being made is a node of its own, `id*world`, until it joins the others in `alts` of the thought. The words for the model are in
`deck/ways.js` and `deck/fractal.js`. `grow.ts` asks for a fractal and for what lies inside one part of it. Its parts are one flat list under addresses (`2.1`), and a stop
has that address as its `id`.

`features/explain/space` shows everything of one conversation as one fractal, over the whole page. `things.ts` makes one nested list of the tree (a `Thing` lies under an address, `1.2` is
the second part of the first explanation), whichever way each was told in; `place.ts` says where somebody stands and goes elsewhere: the panel stays open under it, because reading aloud and
questions go by it. `Space.tsx` is the frame, `Full.tsx` the words of one thing, the same in every view. A view gets a `Shown` and only shows: `Flow.tsx` (the living spiral; `flow.ts` places and
ribs, `moving.ts` the movement, which writes to the page without React), `Zoom.tsx` (`zooming.ts`), `Golden.tsx` (`golden.ts`), `Fold.tsx` (`folding.ts`) and `Chambers.tsx` with `Shell.tsx`
(`shell.ts`). Another view is one more name in `VIEWS`, its texts and its component. A moving one sets `data-rests` and stands still when somebody wants less movement.
Only what was chosen moves on the way from one thing to another, by `calm` of `view.ts`, about a second long; the rest fades. Nothing turns, and the place where one reads stays.

`features/explain/map` is the map of thoughts: `thoughts.ts` turns the tree and the short answers into what `mind.js` draws, `change.ts` marks, moves and deletes
branches (with undo), `ask.ts` holds the questions that start there, `notes.ts` the export. It lies over the conversation, which stays on the page under it.
Whatever changes a tree does it with a `Change` given to `saveTree`, because another tab may have written the same file meanwhile.

`features/projects` is a folder that somebody has added by hand, and its map. `code.ts` reads names and entry points out of the code without a model, `ask.ts` holds the
questions (a model sees only that outline), `keep.ts` keeps the maps; the code itself stays in the store of this browser. `lessons.ts` asks for
slides from an area, a file, a change or the way of one request.

`features/explain/codemap` is the map of the code: archlens in a frame. `frame.ts` holds that page, `hear.ts` answers what is clicked in it, `info.ts` knows whether a
conversation has a map, `show.ts` lights up places, `draw.ts` lets an agent draw, `read.ts` makes scenes out of the steps of a drawing, `Tale.tsx` tells them under the map.
What is only looked at is a node with the id `look*…`, which is never saved.

`features/explain/step.ts` makes what is open beside a conversation one step in the history. `whole.ts` tells a long conversation on from where it was left,
`slides.ts` says what slides are made of.

`features/lessons` holds slides with a voice: `direct.ts` has them planned, `make.ts` and `prepare.ts` have them written, `player.ts` leads through them, `coach.ts` asks between them, `keep.ts` saves them. `said.ts` finds the sentence that belongs to a place on a slide: a click and marked words always lead the narrator somewhere, also at a part that the model has left out. Others know only `shared/lesson/ports.ts` ("make slides of this", "the way back"); `src/app/connect.ts` says who answers. The questions to a
model are in `deck/slides.js` and `deck/board.js` (the plan and the slides made of it); they look at the open lesson through `shared/lesson/open.ts`.

`features/lessons/stage` draws a slide that a model has composed. `deck/slidekit.js` says which tools there are, reads what was written for them and puts the places right; `Stage.tsx` lays them on the grid, `tools.ts` says which component draws which,
`Fit.tsx` makes each as large as its place allows, `Lines.tsx` draws the arrows, and `PlanView.tsx` shows the plan and takes a remark. A slide without `els` is an older one: `SlideView.tsx` still shows it the old way. No layout is decided here: what the
model has not said gets the plainest form.

`src/app` holds the places that need several features: `new`, `trees`, `settings`, `gallery`, and `arch`, which joins the page with archlens on claude.ai.
`app/trees` is the Library: every explanation stands there with its answer in one sentence (the eighth word of its line in `shape`), so it can be recalled without opening it. `items.ts` makes one list of all that there is and picks from it, `manage.ts` renames, marks, exports and deletes (with one undo), `Library.tsx` is the table;
the shelves and the map are two more views of the same. `app/settings` shows one section at a time; `go({ v: 'sets', d: 'model' })` leads right to one.
`Words.tsx` there holds what somebody wants in their own words (`archlens:guide`). What a model can work out becomes such a text, and no switch.

The program and what it shows have looks of their own (`shared/look/looks.css`, docs/collage.md). The colours and letters of the program are in `archlens:program.css`, because archlens is the same program;
the measures of its parts are in `shared/look/base.css` here and in `app.css` there, and `e2e/test_program.py` holds them together. `shared/settings/theme.ts` sets the first, `look.ts` the second. Whatever explains something
stands in one of the boxes named in `looks.css` or has the class `shown`; everything else stays plain.

`shared/bubble` is the bubble at marked words, the same everywhere: whoever has something to read says in a `Spot` what stands around the words.

## Rules

- A feature imports only `shared` and `features/conversations`. `shared` knows no feature. The linter checks it.
- The page runs with the local server and as an artifact on claude.ai. Everything that differs goes through `Host` in `shared/api`. Never call `window.claude` or `fetch('api/…')` in a feature.
- Text of a model or a conversation is given to React as text, never as HTML. A drawing goes through DOMPurify first. Keys and passwords are taken out with `withoutSecrets` before a question is sent.
- The files in `archlens/archlens/web` are used by both apps. Import them as `archlens:<name>`; never copy or rewrite them here.
- Saved data keeps its form: `lector.v1.*` in the browser, and `inbox`, `projects`, `trees`, `trees/<id>/nodes` in the database of the artifact.
- What is written for a person to understand comes in doses: the answer first and complete, then one matter in each part, code explained at its lines, details behind a button. The measure is whether it is understood sooner than the same thing in a chat; an element that does not help with that goes.
- Every text is there in Polish and English, in the `texts.ts` of its feature. Plain words, short sentences.
- No `any`, no file over 300 lines, no new library without asking the user.
- State that outlives a page: `createStore`. No effect that only copies one state into another.
- Class names and ids stay as they are; the browser tests look for them.
