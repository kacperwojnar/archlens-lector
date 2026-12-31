# Collage: the look of archlens and Lector

![All 358 engraved figures, each in one of the 12 inks](images/collage-figures.jpg)

Collage is the main look of both apps. It works like a small printing press: a sheet of cream paper, black engraved
lines, and one or two flat inks printed slightly off the line, with grain and paper showing through. New screens and new
pictures are designed for Collage first and only then checked in the side looks.

## Where it applies

Collage belongs to what is shown: cards, lessons, slides, maps and short answers in Lector; the map with its drawings, scenes, ideas and answers in archlens.
The program around them, with its lists, the bars, the details, the Library, the settings and the controls that lie on a map, is plain and quiet, light or dark, so that one
finds one's way in it and the explanation is what stands out. It is the same program in both apps: its colours, its letters and its corners are in
[`program.css`](../archlens/archlens/web/program.css), which archlens loads and Lector's page is built with, and its parts have the same measures
(`e2e/test_program.py` holds a button, a field, a switch and the frame of one app against those of the other).

| | the program | what is shown |
| --- | --- | --- |
| chosen in | *Settings → The program*: as the system, light, dark | *Settings → Look* |
| on the page | `html[data-app]`, `--p-…` in `program.css` | `html[data-look]`, only inside a box with the class `shown` |
| archlens | `app.css` | `looks.css`, and `.shown` in `app.css` for AR glasses |
| Lector | `shared/look/base.css` | `shared/look/looks.css`, which also names its boxes |

A new place in which something is explained gets the class `shown`; everything else stays plain. A rule of a look never names a button, a chip or a sign without that class before it, because these stand on both sides.
What somebody writes in belongs to the program even inside such a box: it has no paper, no ink frame and no serif (`shared/ui/write.css`, `.line` in archlens).
The green star, the display type of the name and the small engraved pictures are what the program borrows from the presentation, and nothing more.

An ornament has a purpose: it makes the matter stay in the memory. So an explanation has one strong picture to remember it by (the `hook` on its last card), in
which the mechanism itself can be seen, and not a surprise on every card.

On the one page of an explanation (`features/explain/read`) the drawings do the explaining. What shows a state is drawn once for each state, side by side, so that the change can be seen without a click;
what shows who asks whom stands there complete, with the number of the step that speaks of it. A number that matters is drawn as so many things that can be counted. The words stand at the thing they are about:
at the lines of the code, or under the picture that has just changed. No frame goes around a part only because it is a part.

## Paper, line and type

| part | value | used for |
| --- | --- | --- |
| paper | `#f7f4ed`, sheets `#fffdf7` | the page, cards, cut paper |
| line and text | `#1a1917`, quiet text `#67625a` | every outline, arrow, button and letter |
| Gloock | display serif | titles, names of cards and boxes |
| Schibsted Grotesk | grotesque | body text, buttons, bullets |
| Libre Caslon Text, italic | text serif | notes, labels on arrows, placeholders |
| Spline Sans Mono | monospace | code, signatures, paths |

## Inks

| ink | hex | ink | hex | ink | hex |
| --- | --- | --- | --- | --- | --- |
| green | `#34aa45` | mint | `#9fcdbb` | olive | `#9bb05f` |
| yellow | `#f3c93f` | rose | `#dd7f9c` | sky | `#8fc3e6` |
| blue | `#5b8fd6` | lilac | `#a9a4dc` | kraft | `#d9b88f` |
| clay | `#d98a62` | orange | `#f0913a` | red | `#e2562f` |

The inks are used in 18 pairs (`Press.SETS`). Neighbouring slides never share a pair, and a third ink may stand behind
the drawing as one large shape. Red is kept for errors, losses and risks.

In archlens four inks carry a status and are never used for the sheet of a module: olive for added, yellow for
modified, red for removed, lilac for impacted.

## Rules

1. **Colour belongs to a drawing.** Buttons and text on a sheet stay black on paper. If a control needs weight, fill it
   with black.
2. **Say it with a figure.** A named thing gets its engraving: a queue is a shoal, a model is an eye, an API is a gate.
   The figure stands beside its name, never in place of it.
3. **Cut, don't round.** Sheets have slightly uneven edges and a hatched shadow. No gradients, blur or glass.
4. **Move like stop motion.** Figures run in 8 frames. Things that travel (a ticket, an envelope) move smoothly along a
   line.
5. **Respect reduced motion.** With `prefers-reduced-motion`, every picture shows its end state.
6. **Never name a colour in text.** The same slide can be printed in another pair of inks.

## The small pictures under a message

They are there to be understood in seconds and not to be looked at, so they follow stricter rules than a sheet (`strip.js`):

- **The thing itself.** Two rows with the same order number, a bar that goes past a line, the line of code with its value. An engraving stands only for somebody or something that takes part.
- **A colour is a person.** Whoever takes part keeps one ink in every picture, and the same ink lies under the name in every sentence. Green and red say only good and bad, always with a sign beside them.
- **No number that nobody has measured.** A time that stands nowhere in what the model was told keeps its bar and loses its number (`Strip.sure`), unless the picture says that it is an example.
- **Drawn for its width.** A picture is laid out again for the room that there is and never made smaller to fit; no letter in it is under 12 px.
- **Nothing moves.** What is read aloud, or gone into, stays bright, and the others step back.

## The shell

A fractal explanation is drawn on a shell cut open (`lector/web/src/features/explain/space/shell.ts`). It is one spiral that gets smaller by the golden ratio with every half turn, so each level of it is the whole again, only smaller.

- **Every line has a job.** The thin ribs carry the ink of the part that they lie at and go over into the ink of the next one. A dark line comes back at even distances, so the eye sees them flow.
- **It flows, and never jumps** (`flow.ts`, `moving.ts`). A rib that has moved on by one place looks as the next one did, so the flow has no end.
- **Only one thing travels.** What is explained is one matter, and whoever goes on must not lose the line. So on the way from one part to the next only the chosen part moves, for about a second, straight and never fast; everything else fades where it lies and comes where it will lie. The shell takes a breath and no more: one level of it would be more than a whole turn, and after that nobody finds their place again. It holds for all five views, and `space.test.ts` and `e2e/test_space.py` measure it.
- **What is read stands still.** The words lie on a disc of plain paper that never moves. The picture of what is read lies on its rim, and above the words stands the sentence that they belong to: it is there before the old words have gone, so the disc is never empty. What is under the mouse stops too. With `prefers-reduced-motion` everything stands still, and a choice shows only its end.
- **A name stands only where there is room for it.** The largest part gets its name first; one that would lie on another name or on a picture is left out, and the number stays.
- **In the view with the list** a thick wall parts two chambers, and a chamber is one part. The words, the keyboard and a screen reader use the list; the shell is for the eye and the mouse.

## How a slide diagram is printed

The model draws a plain SVG of boxes and arrows. Its colours are codes for a role, and `Press.diagram` prints them:

| in the SVG | role | printed as |
| --- | --- | --- |
| stroke `#ffb400` | the main thing | cut paper in the first ink |
| stroke `#4d8dff` | an ordinary part | cut paper in the second ink, with a hatched shadow |
| stroke `#19c37d` | the good result | solid black with light letters |
| stroke `#ff5a4f` | an error, a loss, a risk | red |
| `#8b95a5` | background | thin or dotted line, italic text |

Up to five boxes with a known name get a figure when there is at least 74 px of empty space beside them. The prompt in
`lector/web/deck/slides.js` (`DIAGRAM`) asks the model to leave that room. Side looks repaint the same SVG with their own colours.

## Moving pictures

A sentence gives a mechanism (a queue, a gate, a scene with steps). `Plates` in `lector/web/deck/plates.js` picks one of 56
stagings for the 20 forms, then a ground, tickets, a rhythm, a route, a frame and a pair of inks. The choice follows from
the content, so the same sentence always prints the same picture; **Print it another way** changes the seed.

## Adding to it

- **A figure**: add a function to `FIG` in [`prints.js`](../archlens/archlens/web/prints.js) or [`press.js`](../archlens/archlens/web/press.js). It draws on a 400 × 400
  field with two canvases, `g` for the flat ink and `k` for the black line; `t` runs from 0 to 1 over the 8 frames. Add the
  words that call it, in English and Polish, to `THING`: what it is, its names, the idea it stands for on a cover and the
  words for that idea. `e2e/test_figures.py` checks that every figure prints and moves. Then run `npm run build` in `lector/web`, because
  the page of Lector is built with this file in it.
- **A mechanism**: add a line to `PRESETS` in `lector/web/deck/presets.js`: nodes on a 5 × 3 grid, default labels, then the steps.
- **A staging**: add a function to `Plates.S.<form>`; it joins the draw by itself.

## Side looks

Both apps offer Night (Graphite in the code) and AR glasses (`current`), and keep Porcelain and Two inks for those who had chosen
them. They recolour what is shown and keep one flat style for the
pictures. Night makes the program dark too, unless light was chosen for it. With AR glasses all of the page is black, because a black background is see-through there.
