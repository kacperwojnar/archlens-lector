# How the explanations are built to be understood

Lector and archlens have one job: after one look a person should know what is going on, and still know it next week.
This page says which findings that rests on, what each one became in the apps, and how sure we are of it.

There are no points, no streaks and no quizzes in this. What pulls a person through an explanation is a question that is
still open and the moment when it closes.

## The way one explanation goes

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

![The last page: the four landmarks on one road, joined by but and so, with the turn in black](images/lector-whole.jpg)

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
harder because it has to be translated back, which is why a world is now one of three ways and no longer the first one. Whether a
world is remembered longer, as the studies above suggest, has not been tested.

## Where it lives in the code

| part | place |
| --- | --- |
| the shared rules for the model | `CRAFT` in [`lector/index.html`](../lector/index.html); the same rules in [`artist.py`](../archlens/archlens/artist.py) for drawings |
| how an explanation is told | [`prompt.js`](../lector/deck/prompt.js): `WAY_RULES` are the ways to explain, `DK_ANGLES` what a card is for, `dkForms` what may stand on it; [`engine.js`](../lector/deck/engine.js) checks what comes back, [`forms.js`](../lector/deck/forms.js) and [`stage.js`](../archlens/archlens/web/stage.js) draw it |
| what the code checks in an answer | `woGrow` in Lector; `_turn` in [`drawings.py`](../archlens/archlens/drawings.py) |
| the map of thoughts | [`mind.js`](../archlens/archlens/web/mind.js), used by both apps |
| the covered scene and the covered card | `woVeil`, `woTear` in Lector; `hidden`, `reveal` in [`board.js`](../archlens/archlens/web/board.js) |
