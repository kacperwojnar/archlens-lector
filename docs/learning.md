# How the explanations are built to be understood

Lector and archlens have one job: after one look a person should know what is going on, and still know it next week.
This page says which findings that rests on, what each one became in the apps, and how sure we are of it.

There are no points, no streaks and no quizzes in this. What pulls a person through an explanation is a question that is
still open and the moment when it closes.

## Short first: the answer in place

Most of the time somebody needs one thing cleared up and wants to go back to work. So the first answer is small, stands under the words it is
about, and is over after one look. Depth is one key away and never comes by itself.

![The answer under the reply: one sentence and four small pictures, nobody hears the cancellation, the money arrives, two places say different things about the invoice, and the proposed fix, each with one sentence](images/lector-here.jpg)

| finding | how sure | what it became |
| --- | --- | --- |
| Text and the thing it explains should stand together (g = 0.63, 58 comparisons, 2,426 people). Schroeder, Cenkci 2018, *Educational Psychology Review*, [doi](https://doi.org/10.1007/s10648-018-9435-9) | **Abstract** | the answer opens under the reply or the paragraph, in archlens beside the map, and over the card of a deck. No other page, no panel |
| Worked examples help (g = 0.48). Barbieri and others 2023, *Educational Psychology Review*, [doi](https://doi.org/10.1007/s10648-023-09745-1) | **Abstract** | the example is written together with the first answer, so `2` shows it at once |
| Good code examples in answers on Stack Overflow are short, about one concept. Nasehi and others 2012, *ICSM* | **Abstract** | 2 to 8 lines, and the code cuts what is longer |
| Buttons that need no typed question were used and helped people finish more tasks, with no notable gain in time or understanding. Nam and others 2024, *ICSE*, 32 people, [arXiv 2307.08177](https://arxiv.org/abs/2307.08177) | **Abstract** | one press explains; example, simpler, show me, why, remember and the rest are single keys |
| Small explanations anchored at the code were found useful and little distracting, compared with a chat beside it. Yan and others 2024, *CHI* (Ivie), [arXiv 2403.02491](https://arxiv.org/abs/2403.02491) | **Abstract** | the same: anchored and light |
| People preferred an interface made for their question to a chat in more than 70% of cases. Chen and others 2025, [arXiv 2508.19227](https://arxiv.org/abs/2508.19227) | **Abstract**, a preference and not a measure of learning | 46 tools, of which each answer uses one |
| What helps a beginner can slow an expert down, and the other way round. Tetzlaff and others 2025, *Learning and Instruction*, 5,924 people | **Abstract** | the words of the question decide the size. Nobody is walked through basics they did not ask for |
| A long interruption is costly: programmers often needed 10 to 15 minutes before they edited again. Parnin, Rugaber 2011 | **Abstract** | one key goes back to work, and the answer stays there as one line |

Two decisions rest on work about language models, not on people. A model that must be sure asks a question back, which costs a turn. So the answer comes at
once and says in grey what was understood ([arXiv 2410.13788](https://arxiv.org/abs/2410.13788), **Abstract**). And models write too much, more so when they are unsure
([arXiv 2411.07858](https://arxiv.org/abs/2411.07858), **Abstract**), so the lengths are cut by the code and not only asked for.

**Mixed evidence:** stepping through code with its values. Studies disagree on whether it helps more than reading or than test cases, so it is one tool among many and only
offered when the values explain something.

## The way one explanation goes

This is the longer form, for the whole matter.

![The first page: the answer in one sentence, the open question, and who stands for what](images/lector-answer.jpg)

| step | on the page | in the model's answer |
| --- | --- | --- |
| **The answer** | one sentence, largest on the page, there about two seconds after the click in our runs | `kick` |
| **The open question** | the one surprising thing in it, as a question that is not answered yet | `pull` |
| **A walk through a place** | each scene at its own landmark, joined to the one before by *but*, *so*, *because* or *then* | `spot`, `by` |
| **The turn** | one scene has its picture and headline covered while the clues are told; then the cover tears off | `aha` |
| **In reality** | under every scene the same thing with the real names; `R` swaps which of the two is large | `k`, `r` |
| **Where the picture stops being true** | one sentence at the end | `limit` |
| **The whole way in one look** | all landmarks side by side on one road, with the words that join them | |
| **The map of thoughts** | the explanation takes a place beside the earlier ones and never moves | `links` |

A drawing on the archlens map goes the same way: the answer stands above the sheet, one card lies face down with a
question mark, and it turns over when the story reaches it.

![The last page: the three landmarks on one road, joined by but and so, with the turn in black, your move, and where the picture ends](images/lector-whole.jpg)

## What it rests on

**Read** means that we read the whole paper. **Abstract** means that we know the finding only from an abstract or a
summary, so treat its number as a pointer, not as a fact we checked.

### Insight: the click

- People solved hidden pictures in a scanner. Solutions that came with a strong "aha" were remembered about five days later
  far more often than those without (odds ratio 2.10, 95% CI 1.80 to 2.45, 31 people, repeated in a second sample).
  Becker, Sommer, Cabeza 2025, *Nature Communications*. **Read.** [doi](https://doi.org/10.1038/s41467-025-59355-4)
- **In the apps:** exactly one turn in each explanation, in its second half. The clues come first, the page keeps the picture
  covered, and the last sentence is the one in which they fall together. The code makes sure there is only one, that it is
  not the first step, and that nothing covered was visible earlier.
- **The gap:** in the study people found the solution themselves. Here it is told to them when they are close to it. We expect a
  weaker effect, and we have not measured it.

### Curiosity: the open question

- Answers to questions that people were curious about were recalled better (70.6% against 54.1%), and so were unrelated faces
  shown while they waited (42.4% against 38.2%). Activity in the brain's reward circuit rose while they waited for the answer.
  Gruber, Gelman, Ranganath 2014, *Neuron*. **Read.** [PMC4252494](https://pmc.ncbi.nlm.nih.gov/articles/PMC4252494/)
- Making a prediction raises surprise about the answer, and surprise strengthens its memory. Brod 2021, *Psychonomic
  Bulletin & Review*. **Read.** [PMC8642250](https://pmc.ncbi.nlm.nih.gov/articles/PMC8642250/)
- People stay with what they feel they are getting better at. Ten and others 2021, *Nature Communications*. **Abstract.**
- **In the apps:** the question stands beside the answer from the first second and is never a test: nobody has to reply.
  On the map, questions that nobody has asked yet stand around the thoughts as dashed cards. One click grows them.

### Places: the walk

- After six weeks of training with the method of loci, people recalled 56 of 72 words a day later. The group that trained
  working memory recalled 31, the group without training 21. After four months it was 50, 30 and 27.
  Wagner and others 2021, *Science Advances*. **Read.** [PMC7929507](https://pmc.ncbi.nlm.nih.gov/articles/PMC7929507/)
- The method helps on average (d = 0.88), though the authors rate the quality of the evidence as low. Ondřej 2025, *British
  Journal of Psychology*. **Abstract.**
- **In the apps:** a world is a place that you walk through, each scene has a landmark with a shape of its own, and the road at
  the end shows them all in order. The next explanation in the same conversation returns to the same place while the
  matter is at home there. A place that has to be bent teaches the wrong rule, so then a new one is taken.
- **The gap:** those people trained for weeks and built their own places. Nobody trains here, so the page does the placing.

### One picture for a list

![Seven edge cases as one scene at a market stall](images/lector-remember.jpg)

- Pictures that stand for terms, joined in a scene, were recalled better than text: 65% more right after, 161% after a week and 208% after a month, in a randomized
  trial with medical students. Yang and others 2014, *Advances in Medical Education and Practice*, [doi](https://doi.org/10.2147/AMEP.S61875). **Abstract.** The authors include founders of the
  company that sells these pictures, so we take the direction and not the numbers.
- Pictures given to people worked about as well as those they made up, in studies of foreign words. **Abstract.**
- First letters help mainly to keep the **order** of things that one already knows, and less with what they are. *Frontiers in Psychology* 2019,
  [PMC6851171](https://pmc.ncbi.nlm.nih.gov/articles/PMC6851171/). **Abstract.**
- **In the apps:** **Remember** turns a passage into one scene in which each figure does what its item means. The names can be covered, because trying to recall is what makes it stay.
  A word of first letters is one of five ways and not the first one, and it is shown only when the letters really spell it.
- **The gap:** we found no study of exactly this, one made-up scene for a passage somebody has just read. A false picture would be worse than none, so the prompt forbids melting two items into one, the code counts them, and the real
  names stand under every figure.

### Story and cause

- Making a story out of words was at least as good for memory as thinking about their use for survival, one of the strongest
  ways known, in four experiments. The paper also cites a classic result: 93% against 13% recalled. Reysen, Fischer 2026, *Evolutionary Psychology*.
  **Read.** [PMC12881306](https://pmc.ncbi.nlm.nih.gov/articles/PMC12881306/)
- Events joined by cause are remembered in the right order more often than events that only follow each other. *Cognition*
  2025. **Abstract.**
- **In the apps:** the word that joins two scenes is printed on the page. The model may only use *but*, *so*, *because* or
  *then*. "And" is refused, because it explains nothing.

### A picture beside the real thing

- Learners who saw code, memory and a metaphor side by side looked at the code for 47% of the time, at memory for 34% and at the
  metaphor for 9%. Some found the metaphor essential, others childish; they wanted to choose. arXiv 2606.19570 (19 people).
  **Read.** [arXiv](https://arxiv.org/abs/2606.19570)
- Text that names a wrong belief and corrects it works better than text that only gives the right one (g = 0.41, 44
  comparisons, 3,869 people). Schroeder, Kucera 2022. **Read.** [PMC8784251](https://pmc.ncbi.nlm.nih.gov/articles/PMC8784251/)
- Comparing two cases teaches the principle behind them (d = 0.50). Alfieri and others 2013. **Abstract.**
- **In the apps:** the real names stand under every scene and `R` puts them first. The prompt asks for the same case with and
  without the thing that matters, and for the false belief by name when there is a common one.
- A strange picture adds little by itself. What helps is that one thing *does something* to another. In one experiment that we
  read, images of that kind helped only slightly and not reliably (d = 0.27, p = .08), so we ask for the action because it
  shows the mechanism, not as a memory trick. **Read.** [PMC10382038](https://pmc.ncbi.nlm.nih.gov/articles/PMC10382038/)

### The map of thoughts

- The brain keeps knowledge both as a map with distances and as a graph of joined places, also when the knowledge is not about
  space. Landmarks and clear borders support the first, distinct nodes the second. Peer, Brunec, Newcombe, Epstein
  2021, *Trends in Cognitive Sciences*. **Read.** [PMC7746605](https://pmc.ncbi.nlm.nih.gov/articles/PMC7746605/)
- Concept maps help (g = 0.58, 142 effects), and making one (0.72) helps more than studying a finished one (0.43). Schroeder and
  others 2018. **Abstract.**
- **In the apps:** a thought keeps its place for good, each branch is a country of its own colour, and no two cards share a
  picture while there is a choice. You can move the cards, connect two of them and ask what joins them. Dotted threads appear by
  themselves where the same real thing is named in two thoughts. **The way to…** walks from any thought to any other and names
  what joins each pair, which uses the graph and not only the map. That a walk like this helps is our guess; we know no study of it.

### Pictures that are read like a sentence

- The same facts as a data comic, as an infographic and as an illustrated text: the comic was followed more easily, understood and remembered better and liked more, and took no longer to read. What people missed in the infographic was an order to
  read it in. Wang and others 2019, *CHI*, 36 people for the comparison. **Abstract.** [doi](https://doi.org/10.1145/3290605.3300483)
- Marks that show which words belong to which part of a picture help a little (r = 0.17, 27 studies, 2,464 people), and mostly those who know little of the matter. Richter, Scheiter, Eitel 2016, *Educational Research Review*. **Abstract.**
  [page](https://www.sciencedirect.com/science/article/abs/pii/S1747938X15000664)
- **In the apps:** the answer under a message is a strip of two to four pictures in one order. The sentence stands under its picture and not beside all of them; each one who takes part has one ink, in the picture and in the sentence; and
  the words of the message carry the number of the picture that is about them. The page for the whole matter begins with the same strip.
- **Our own measurement**, `evals/look.py`. A model that had never seen the matter got only the message, or only a photograph of the answer, and told a colleague what it was about. Another one counted which of 31 facts from eight invented replies were in it.

  | what it saw | facts of 31 | false conclusions | words on it |
  | --- | --- | --- | --- |
  | the message of the agent (five runs) | 20, 20, 21, 22, 22 | 3 to 6 | 86 |
  | the answer before, one drawing under the words | 28 | 3 | 187 |
  | its drawing alone | 23 | 4 | 62 |
  | the answer in small pictures (four runs) | 28, 28, 28, 29 | 2, 5, 5, 4 | 150, 153, 142, 141 |
  | its pictures alone, every sentence covered | 27, 26, 24, 24 | 1, 4, 5, 5 | 48, 46, 50, 47 |

  The pictures tell more with fewer words, but the reader drew as many false conclusions from them as before. Most were "nobody says why", where the answer had left something out because the person had said it themselves. A few were
  the fault of the pictures: a time that the model had worked out itself stood on a bar as if somebody had measured it. To forbid it
  in the prompt changed nothing, so the page compares: a time that stands nowhere in what the model was told keeps its bar and loses its number (`Strip.sure`). This was measured before that.

  The words on the answer are its sentences and also the labels in the pictures, about a third of all.

  That is a model which reads, once for each reply, and not a person who looks. It says how much a picture tells, and not how fast somebody understands it.

### Little at once

- A tutor built on a language model taught students more than an active class did, in less time (49 minutes against 60; effect 0.73
  to 1.3 standard deviations; plain regression gives 0.63, which the authors call too low; 194 people). The authors stress that the prompt alone did not
  keep the lesson in order: the platform did. Kestin and others 2025, *Scientific Reports*. **Read.**
  [doi](https://doi.org/10.1038/s41598-025-97652-6)
- Details that are interesting but not needed make learning worse. Sundararajan, Adesope 2020, 58 studies. **Abstract.**
- People look at the title of a picture first and remember it best, so it should say the message. Borkin and others 2013 and
  2015. **Abstract.**
- **In the apps:** the prompt allows at most four new things and asks for headlines that say what happens. What can be
  checked, such as the one turn, the joining words and the covered cards, is checked by the code and not left to the prompt.

## What the largest companies do

| who | what they do | what we took |
| --- | --- | --- |
| Google, *Learn Your Way* | rewrites a chapter as slides, audio, a timeline and a mind map; 60 students remembered more than with a plain reader, at once and after three days (p = 0.03 both). **Read**, [arXiv 2509.13348](https://arxiv.org/abs/2509.13348) | several forms of the same thing, one click apart |
| Google, *NotebookLM* | mind maps that open further with a click, videos as narrated slides | a map you can ask from |
| OpenAI *Study Mode*, Claude *Learning mode*, Gemini *Guided Learning* | a system prompt that leads by questions | the open question, without making the person answer it |
| Brilliant, Khan Academy | something to act on instead of a video to watch | the card that is turned over, the cards that can be joined |
| 3Blue1Brown, Nicky Case | the concrete case before the rule | the same order in the prompt |
| Kurzgesagt | one visual metaphor carried through the whole film | one place and one cast for as long as the matter fits them |

Only the Google paper reports a measured result. The other rows describe products as their makers present them.

## What we left out on purpose

- **Streaks, points, reminders.** They train coming back, not understanding.
- **Quizzes.** Questions about what you remember do work, and they stay in the settings for those who want them. They are off.
- **Decoration.** A picture that does not show the mechanism is remembered instead of it.
- **Handing over the thinking.** Students who practised with an unguarded chatbot did 17% worse once it was gone. Bastani and
  others 2025, *PNAS*. **Abstract.** This is why the turn waits for a moment, and why the exact words of the agent and the
  places in the code always stay beside the picture.

## What nobody has measured yet

No study with people has been run on these two apps. The findings above come from word lists, puzzles, school lessons and lectures, not from
people reading about changes in their own code. The first thing worth testing is simple: explain ten replies with the
turn and ten without, and ask a week later what each one was about.

What there is, is an opinion of a language model, which is not the same as people understanding more. A model read the reply of the agent and
the explanation of it, in both orders and without knowing which was which, and said after which one a person could better tell what is going on and
take the next step. For the same six invented replies it chose the explanation 2 times out of 12 when it was a world made by the older rules, and 10 out of 12
when it was told **Straight**. For eleven other questions, from a contract to a cloud bill, it chose **Straight** 20 times out of 22. It found the world
harder because it has to be translated back, which is why a world is now one of several ways and no longer the first one. Whether a
world is remembered longer, as the studies above suggest, has not been tested. The **Fractal** has not been tested in either way: it is there because somebody asked for it, and it is made only for who chooses it. Which of its five views is understood soonest has not been tested either.

## Where it lives in the code

| part | place |
| --- | --- |
| what somebody wants, from their words | [`aim.js`](../archlens/archlens/web/aim.js) |
| the short answer, its tools and their limits | [`shot.js`](../archlens/archlens/web/shot.js), [`kit.js`](../archlens/archlens/web/kit.js); in Lector [`features/explain`](../lector/web/src/features/explain), beside the map [`here.js`](../archlens/archlens/web/here.js) |
| the shared rules for the model | `CRAFT` in [`ways.js`](../lector/web/deck/ways.js); the same rules in [`artist.py`](../archlens/archlens/artist.py) for drawings |
| how an explanation is told | [`prompt.js`](../lector/web/deck/prompt.js): `WAY_RULES` are the ways to explain, `DK_ANGLES` what a card is for, `dkForms` what may stand on it; [`engine.js`](../lector/web/deck/engine.js) checks what comes back, [`forms.js`](../lector/web/deck/forms.js) and [`stage.js`](../archlens/archlens/web/stage.js) draw it |
| what the code checks in an answer | [`engine.js`](../lector/web/deck/engine.js) for a card, [`blocks.ts`](../lector/web/src/features/explain/cards/blocks.ts) for an imagined place; `_turn` in [`drawings.py`](../archlens/archlens/drawings.py) |
| the map of thoughts | [`mind.js`](../archlens/archlens/web/mind.js), used by both apps |
| the covered scene and the covered card | [`veil.ts`](../lector/web/src/features/explain/ways/veil.ts) in Lector; `hidden`, `reveal` in [`board.js`](../archlens/archlens/web/board.js) |
