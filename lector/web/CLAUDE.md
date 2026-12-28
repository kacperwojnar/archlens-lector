# The new page of Lector (lector/web)

React, TypeScript and Vite. It is shown under `/next` and takes over from `lector/index.html` part by part. Until the user
switches, the old page, `lector/deck` and `lector/day` stay as they are.

## Before you finish

    npm ci            once
    npm run check     types, linter, quick tests, and the build (a few seconds)
    python -m pytest -q e2e/test_next*.py -n auto     in the main folder, in a real browser

Commit `dist/index.html` together with the sources: a clone has to run without Node, and CI builds it again and compares.

## Where things are

| folder | what belongs there |
| --- | --- |
| `src/features/<name>` | one feature: page, state, texts, styles, tests. Others use only its `index.ts` |
| `src/shared` | what more than one feature needs: `api`, `settings`, `texts`, `ui`, `look`, `engines`, `navigation`, `keys`, `voice` |
| `src/app` | the frame that puts the features together |
| `build` | the shared files of archlens as modules, and the rule about imports |

`features/days` is the example to follow: `read.ts`, `prompt.ts`, `notes.ts` and `thoughts.ts` are plain functions, `store.ts` holds the state and the
work that goes on while the page is closed, the `.tsx` files only show.

`features/conversations` shows one conversation and the list of all. Others open one with `openConversation({ source, id, at })`; what they can do with the
open one is handed to `ConversationPage` by `src/app` (`tools`), because this feature knows none of them. `store.ts` there holds the stream from the server
and decides which conversation is open.

`features/explain` holds the short answers: under a message, at marked words, from the line below. `shot.js` draws one and leads it. `shots.ts` says where it
stands and what it is asked, `know.ts` what the model is told, `quick.ts` the bubble. `tree.ts` writes the same tree as the old page: whatever this page does not
know in it is carried along, and what the old page has written meanwhile is kept. `session.ts` holds the open conversation with its tree.

`features/explain/cards` holds what opens beside the conversation: cards and lessons. `make.ts` asks for them, `write.ts` puts what the model is writing into them,
`nodes.ts` reads and keeps them, `player.ts` says which card somebody stands at, `Panel.tsx` and its neighbours only show. The rules of a card, most of its forms and
the questions to the model are in `lector/deck`, and both pages use them from there (`lector:engine`, `lector:forms`, `lector:texts` in `build/shared-files.ts`).
What those files take of the page is given by `bridge.ts`. They move into this folder when the old page goes. `again.ts` puts one card, all of it or the rest right after a remark, `versions.ts` keeps what stood there before, and
`brief.ts` is the choice and the plan before a lesson. Which of these a typed line means is guessed by `lector/deck/mend.js`. `aloud.ts` reads the cards: it takes the sentences from the page itself and lights
them there, so nothing has to be written twice. `dig.ts` is the show of a whole field with its map of topics. The small moving
pictures (`live`) are drawn by code inside the old page; `build/live.ts` reads it out of there. Slides with a voice and maps of the code are still on the old page, so `openOld` leads there. `begin.ts` is how every
explanation begins and ends, whichever way it is told.

`features/explain/ways` holds the two other ways of telling: an imagined place (`Place.tsx`, `Scene.tsx`) and all of them one after another (`Each.tsx`,
`EachMap.tsx`). `write.ts` asks for them (`explainAs` takes any way), `piece.ts` puts one scene or one thing right, `tell.ts` goes from one way to another. A way
that is only looked for or being made is a node of its own, `id*world`, until it joins the others in `alts` of the thought. The words for the model stand in the
old page and are read out of it by `build/live.ts` (`lector:ways`).

`features/explain/map` is the map of thoughts: `thoughts.ts` turns the tree and the short answers into what `mind.js` draws, `change.ts` marks, moves and deletes
branches (with undo), `ask.ts` holds the questions that start there, `notes.ts` the export. It lies over the conversation, which stays on the page under it.
Whatever changes a tree does it with a `Change` given to `saveTree`, because the old page may have written the same file meanwhile. Not here yet: slides from a thought, and taking the drawing of a deleted map off the list in archlens.

`features/projects` is a folder that somebody has added by hand, and its map. `code.ts` reads names and entry points out of the code without a model, `ask.ts` holds the
questions (a model sees only that outline), `keep.ts` puts the maps where the old page keeps them; the code itself stays in the store of this browser. Lessons from
the code need slides, so for now they are on the old page.

## Rules

- A feature imports only `shared` and `features/conversations`. `shared` knows no feature. The linter checks it.
- The page runs with the local server and as an artifact on claude.ai. Everything that differs goes through `Host` in `shared/api`. Never call `window.claude` or `fetch('api/…')` in a feature.
- Text of a model or a conversation is given to React as text, never as HTML. A drawing goes through DOMPurify first. Keys and passwords are taken out with `withoutSecrets` before a question is sent.
- The files in `archlens/archlens/web` are used by both apps. Import them as `archlens:<name>`; never copy or rewrite them here.
- Saved data keeps its form: `lector.v1.*` in the browser, and `inbox`, `projects`, `trees`, `trees/<id>/nodes` in the database of the artifact.
- Every text is there in Polish and English, in the `texts.ts` of its feature. Plain words, short sentences.
- No `any`, no file over 300 lines, no new library without asking the user.
- State that outlives a page: `createStore`. No effect that only copies one state into another.
- Keep the class names and ids of the old page where the thing is the same; the browser tests look for them.
