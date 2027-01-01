![Six moving pictures from Lector: a queue on a belt, one message sent to three places, a race, a gate, an agent loop, and JSON turning into an object](../docs/images/moving-pictures.gif)

# Lector

Lector sits next to the conversation you are having with a coding agent. It shows that conversation as it happens,
and when a reply is hard to follow, **Explain this** answers right under it: one sentence, one thing to look at, and back to work. Only
when you want the whole matter does it become a page of its own, or an imagined place where the same thing happens in front of you. Now and then you may want a lesson about a
topic or a piece of code instead: Lector is also a narrated, visual [lesson player](#lessons-in-short).

![A conversation with an agent, open in Lector](../docs/images/lector-chat.jpg)

## Lessons in short

You give Lector a topic, a piece of code, a `git diff`, a whole project folder or the
topic of a chat; it gives you a lesson: slides that are planned one by one, each with what makes its point clear (a diagram,
code, a chart, a comparison, a few short points), and a narrator who reads everything aloud. While each sentence is spoken, the part
of the slide it is about lights up, the exact words are highlighted, the code line being read is marked, and a small live
picture changes with the sentence. Slides advance on their own.

Examples follow the topic. A lesson about Python stays in Python, and one about law, health or cooking says nothing about code. Only when a topic is about software or AI and
names no language do the examples come from .NET (C#, ASP.NET Core, EF Core, DI, Azure).

Lessons are printed in **Collage**, the look Lector shares with archlens: cream paper, black engraving and flat grainy
inks, a new pair on every slide. See [The look](#the-look).

![A slide: who asks whom, from the program to the model and the database, with the new term and the model's own words beside it, and the narration under it](../docs/images/lector-slide.jpg)

## Contents

Beside this page: [settings, files and variables](../docs/configuration.md) · [tools, formats and addresses](../docs/api.md#http-lector) · [what it reads and sends](../docs/security.md) ·
[when something does not work](../docs/troubleshooting.md) · [how it is built](../docs/architecture.md)

- [Running it](#running-it)
- [Finding your way](#finding-your-way)
- [Conversations with agents, live](#conversations-with-agents-live)
- [Settings](#settings)
- [Lessons](#lessons)
- [The look](#the-look)
- [Moving pictures](#moving-pictures)
- [Going deeper in a lesson](#going-deeper-in-a-lesson)
- [Code and changes](#code-and-changes)
- [Projects: the atlas of a whole application](#projects-the-atlas-of-a-whole-application)
- [Lessons from chats: /tolearn](#lessons-from-chats-tolearn)
- [archlens](#archlens)
- [Days: what you worked on, and a map of the day](#days-what-you-worked-on-and-a-map-of-the-day)
- [The Library, patterns and notes](#the-library-patterns-and-notes)
- [Check questions (optional)](#check-questions-optional)
- [Voice and full screen](#voice-and-full-screen)
- [Keyboard](#keyboard)
- [What it costs](#what-it-costs)
- [Where data lives](#where-data-lives)
- [How a lesson is written](#how-a-lesson-is-written)

## Running it

Lector's page is one file, [`web/dist/index.html`](web/dist/index.html), built from [`web/src`](web/src) and meant to run as a **Claude artifact**. Inside Claude it asks the
page runtime for its capabilities with `claude.use(...)`:

| capability | used for |
| --- | --- |
| `sample` | asking Claude to write lessons, answers and feedback, within your Claude plan |
| `tts` | Claude's narrator voices (four voices to choose from) |
| `dictation` | asking by voice |
| `db` | lessons, projects and the inbox, saved to your account and shared by your devices |
| `downloads` | saving exported notes as `.md` |
| `desktop` | the archlens bridge when Lector is installed as a desktop app |
| `ui` | the page's own controls |

To publish your own copy, ask Claude (on claude.ai, or in Claude Code with the artifacts connector) to publish
`lector/web/dist/index.html` as a new artifact and declare:

```json
{
  "db": { "rules": [{ "path": "", "read": "owner", "write": "owner" }] },
  "dictation": {}, "downloads": {}, "sample": {}, "tts": {}, "ui": { "claims": "all" }, "desktop": {}
}
```

The database rule keeps everything private to you. Then point the other tools at your artifact: replace
`<LECTOR_ARTIFACT_ID>` and `<LECTOR_LINK>` in [`tolearn/skills/tolearn/SKILL.md`](tolearn/skills/tolearn/SKILL.md),
and set the `LECTOR_ARTIFACT` environment variable (the artifact's id or link) for archlens's commands.

Outside Claude, the page falls back to the browser's own voices and speech recognition (Chrome, Edge), and to
`localStorage` for saving. To generate lessons there, run it from this repository. [`start.py`](../README.md#quick-start) starts it together with archlens,
always in the newest version. Lector alone:

```powershell
python lector/serve.py
```

It is at <http://127.0.0.1:7331>. When something else already uses that port, it says so and stops. It opens on [the conversations](#conversations-with-agents-live). **Settings → Model and accounts**
says whose plan pays:

- **Claude**: your Claude plan when the page runs inside Claude. On the local server, **Connect Claude** installs Claude Code if needed and opens the browser sign-in. A signed-in Claude plan is used first. `ANTHROPIC_API_KEY` is used only when Claude Code is not signed in.
- **Cursor**: the signed-in Cursor plan. **Connect Cursor** installs the Cursor CLI if needed and opens the browser sign-in. Lector asks for **Grok 4.7**, effort **low**, context **256k**. The names of the models change with the version of the Cursor CLI and with the plan. When it does not know that one, it lists those it has, and Lector takes the nearest: Grok with little thinking, or without any Grok *auto*, which is Cursor's own choice. Settings and the usage show the one that really answers.
- **Like the conversation** (default): Cursor explains a conversation from Cursor, Claude explains one from Claude Code. When only one of them is connected, that one explains both.

Connecting opens the program's own page in the browser and waits until the program says that you are signed in; pressing it again opens the page once more. If it fails, the page shows what the program said. You can also run `agent login` or `claude auth login` in a terminal: Lector notices it when you come back to the page.

The addresses of the server, for anyone who wants to build on it, are in [Interfaces](../docs/api.md#http-lector). Usage for each source is kept separately in `~/.lector/usage.json`. Without Claude and without the local server, only the built-in sample lesson plays.

The server listens on this computer only, and answers only when it is opened as `127.0.0.1`, `localhost` or `[::1]`, on any port. A request for another name gets 403, so that a web page which points its own name at your computer (DNS rebinding) cannot read your conversations and code. A port forwarded to `localhost`, as `ssh -L` does, needs nothing more. If you open Lector under another name, through a tunnel or a proxy, list that name in `LECTOR_HOSTS` before the server starts, several separated by commas, without `http://`; the port does not matter:

```powershell
$env:LECTOR_HOSTS = "lector.example.com, my-laptop"
python lector/serve.py
```

A page from another address cannot make Lector do anything either: a `POST` that such a page sends gets 403, so it can neither start a
sign-in nor spend your plan.

Whoever can open Lector under such a name can read your conversations: Lector has no password of its own. The map inside Lector follows the same list; archlens started by itself has its own, `ARCHLENS_HOSTS`.

## Finding your way

There are no bars of settings around the content. The left side has your conversations and three places:

| place | what is there |
| --- | --- |
| **New** (`N`) | one box for everything that is not in a live conversation: paste a chat, code or a diff, drop files, or type a topic ("what do I get from OOP"). Lector recognises what it is and says what you will get. **Explain** gives a topic [one page](#how-to-explain): the answer with a picture, and the parts below it. *Or in another way*: a short answer, [specifics](#specifics-instead-of-explanations), a lesson from the beginning, **Dig into it** (what matters most in a whole field, and a map of topics), [slides with a voice](#lessons), and for a passage [one picture to remember](#remember-a-passage-as-one-picture). |
| **Days** (`D`) | what you worked on each day in all conversations, and a map of the thoughts of one day |
| **Library** (`P`) | [everything that was explained](#the-library-patterns-and-notes): a list to sort and keep in order, the covers of each project, or one map; also lessons, maps and places to come back to |
| **Settings** (`,`) | [every setting](#settings), on nine short pages |

A short answer stands in the conversation itself. A whole explanation opens beside it and can be told in several ways, always in the same corner: **Straight**, **One by one**, **World**, **Fractal** and **Slides**. Beside them are the **Map**
of the code and the **Map of thoughts**. Changing the way takes nothing away: each one that was made is kept. Under them is one
field to ask further, and a player where something is told aloud. Everything rare (another world, more depth, notes, delete) is under **⋯**. On a phone the left side
is a drawer, and the explanation takes the whole screen.

## Conversations with agents, live

This part needs the local server, because it reads the files that Claude Code, Cursor, Grok and claude.ai keep on your computer, and
takes in what the [add-on for your browser](#all-conversations-from-claude) brings from Claude's servers. It only reads. Lector never types into your agent's session.

**The conversation**
- The list on the left has all your conversations: Claude Code (CLI and desktop, Cowork), Cursor (editor, the older chat panel,
  agent, CLI and cloud), Grok (shown under Cursor), claude.ai and Claude Code in the cloud, archived ones too. The list says how many there are from each, and it scrolls to the
  last one. You can filter it by source, project and time.
- **Search** (`/`) looks at the titles at once, and then at every word said in every conversation, yours and the agent's. It shows the
  sentence it found, and a click opens the conversation at that place. Accents do not matter, and a part of a word is enough: *zamowien* finds
  *zamówienia*. The words are kept in `~/.lector/search.db` on your computer; the first search reads everything once and says how far it is.

  ![A search for two words: three conversations with the sentence in which the agent said them](../docs/images/lector-search.jpg)

- Left out are only what nobody wrote as a conversation: subagent logs, empty "new chats", and the requests of Lector and
  archlens. A session that was resumed is shown once, when the older file is a whole copy of the beginning of the newer one.
  Two conversations in which the same words were said are always two.
- A file or database that cannot be read never hides the others. The list says so under the numbers, with the place and why,
  and keeps what it had read from it before.
- Claude Code deletes transcripts after 30 days (its setting `cleanupPeriodDays`). Such a conversation is still listed, with
  the questions you asked, which Claude Code keeps in `history.jsonl`.
- `python lector/conversations` prints how many conversations each source gives and what could not be read. It prints no text
  of any of them.
- The whole conversation is there, also what you sent while the agent was working. Scroll up to go back to its beginning.
- Conversations from claude.ai and Claude Code sessions in the cloud (claude.ai/code) are on Claude's servers, not on your
  computer. The [add-on for your browser](#all-conversations-from-claude) brings them. Without it you see only the titles of claude.ai
  that the browser or the Claude app has kept, and no sessions from the cloud.
- Agents used on both sides of one Windows computer are found on both: in Windows, and in a running Linux inside it (WSL).
- Cursor's cloud agents keep their text in Cursor's cloud. They are in the list too, marked *title only*.
- What you write to the agent and what it answers appear here, usually within half a second. While it works you see what
  it is doing (reading, writing, running a command) and for how long, and a bell when it **waits for your decision**.
  Its steps stay folded in one line above the reply.
- Lector follows you to the conversation you are writing in. Choosing one by hand stops that until you write again, and
  *Settings → Follow me* switches it off. If you have scrolled up or an explanation is open, Lector only tells you that
  something new came.
- **Show where we are** puts three short lines above the conversation: the goal, where you are, and your move.
- For chats that are not on this computer, and in the artifact, paste the conversation in **New**.

#### All conversations from Claude

Claude keeps two kinds of conversations on its servers: those from claude.ai, and Claude Code sessions that run in the cloud. A small
add-on for the browser hands them to Lector. You set it up once, in Chrome, Edge, Brave, Opera, Vivaldi or Arc (not in Firefox or Safari):

1. In the browser where you use Claude, open `chrome://extensions` and switch on **Developer mode**.
2. Click **Load unpacked** and choose the folder `lector/addon`. **Add them once** above the list shows its full path.
3. Sign in to claude.ai in that browser.

From then on it looks every minute while the browser and Lector are running. While you look at Lector it is quicker: the conversation that
is open is asked for every 8 seconds with one question, and the lists every 25 seconds. *Settings → Conversations from the cloud as they go on*
switches that off. The first time it loads everything, one conversation after
another; later it asks only for what is new or has grown. Lector shows how far it is and says when something could not be loaded.

- **What it may do.** It reads your own conversations on claude.ai and sends them to `127.0.0.1`, this computer, and nowhere else.
  It sends nothing to Claude, and it does not see your password. Its code is three short files in `lector/addon`. Lector
  takes conversations only from this add-on; a web page cannot hand it any.
- **What to know before you add it.** Claude has no official entrance for this. The add-on asks the same addresses as Claude's own page, so
  it can stop working when that page changes, and Anthropic's terms limit automatic reading of the site. Whether to use it is your decision.
- Results of tools, pictures and the model's thinking are left out of sessions from the cloud. Incognito chats are not taken.
- Where Lector runs on another port (`LECTOR_PORT`), write that port into `lector/addon/where.js`.

**The official way: a file.** It has the conversations from claude.ai, but no sessions from the cloud, and newer conversations need a newer file:

1. In Claude, on the web or in the desktop app, open [Settings, Privacy](https://claude.ai/settings/data-privacy-controls) and
   click **Export data**. The phone apps do not have it. In a Team or Enterprise plan an owner has to allow it.
2. You get an e-mail with a link that works for 24 hours. Download the file to this computer. If there are several, download all.
3. Lector looks into your Downloads folder every few seconds, finds the file by what is in it, and loads the conversations. You can
   also drop the file on the page or choose it.

After that these conversations are whole: all messages, pasted attachments, and the artifacts Claude wrote. Original uploaded files are
not in Claude's export, so only their names are shown. Conversations that you open in Claude on this computer later are added by
themselves. When claude.ai has newer messages than Lector, a line under the last message says up to when the text goes. An
incognito chat is shown while the browser has it, but it is not written down.

**Explain this**

![The answer under the reply: one sentence and four small pictures, nobody hears the cancellation, the money arrives, two places say different things about the invoice, and the proposed fix, each with one sentence](../docs/images/lector-here.jpg)

The answer stands under the words it is about. No panel opens, and there are no slides to walk through:

1. **the point** in one sentence;
2. **two to four small pictures** that show the thing itself: the two rows with the same number, the bar that goes past the limit, the line of code with its value. Under each stands one sentence, and these sentences are the
   explanation. The number of a picture stands at the words of the message that it is about: press either to get to the other;
3. **your move**, when something waits for you.

**Go into it** under a picture takes this one apart, with its code, right under the row, so you still see the whole. **Listen** reads them to you one after another and lights the picture and the words of the message. A yes, a number
or a command to run comes without pictures.

`Esc` or **Back to work** folds it into one line, which stays with the conversation. In our last runs the first sentence came after about
7 seconds, the first picture after 9 and all of it after 15.

- **Ask for it anywhere**: the button under a reply, the star beside a paragraph, any words you select, a question typed at the bottom, or
  **Conversation in short**.
- **One key further**: `1` the point, `2` an example, `3` simpler, `4` show me, `5` why, `6` remember, `7` specifics, `8` a story, `9` a comparison.
  Beside them stand questions that suit this very answer. The example is written together with the first answer, so it is there at once.
- **Go deeper** makes one page of it to scroll, or a deck of cards when you have chosen that. It starts from what the short answer already said: the page begins with the same pictures, at once, and each part says into which of them it goes.
- **Nothing is explained by itself**, unless you switch on *Settings → The point without asking*: then a longer reply of the agent comes with its point.
  It uses your plan, so it is off.

#### It reads what you want from how you ask

There is nothing to set before a question. The words decide the size, the form and the language:

| you write | you get |
| --- | --- |
| "give me a simple example" | an example, in plain words, and nothing around it |
| "in short", "tldr" | the point |
| "what is the difference", "in a table" | a comparison |
| "why" | the reason, link by link |
| "in depth" | a page that goes further |
| "from scratch", "teach me" | a lesson in a few chapters |
| "what does each consumer do" | the list, [one by one](#how-to-explain) |
| "I want to remember this", "picture this on one slide" | [one picture for the memory](#remember-a-passage-as-one-picture) |
| "what tools are there for this", "facts only" | [concrete things by name](#specifics-instead-of-explanations) |
| "from now on always give examples in Python" | that answer, and every later one the same way. A line at the bottom says so and takes it back |

The answer says in grey what was understood. When that is wrong, one more sentence puts it right. When you take the same button after three of the last four
answers, the next answer takes that into account.

**46 tools.** For each answer the agent gets the ones that suit the question and takes the one that shows the matter soonest: code line by line with its values,
input and output, without and with, a chain of causes, a path and where it breaks, states you click through, conditions you switch, a matrix, a
screen, a timeline, a calculation and more. Every tool has limits that the code enforces, so an answer stays short whatever the
model writes. *Settings → Short answers → Tools* shows them all, and there you switch off the ones you do not like.

Lector reads the conversation around it (the goal, earlier decisions, the agent's steps, the last replies), the **code that this message changed**, and
what the names in it are in the project: where they are defined and who uses them.

#### Asking on: it looks into the code

A typed question, and a button that asks for a reason or for facts, does not go only by what stands on the screen. The model can search the project, read its files, and search the
whole conversation, also its beginning. While it does, the page says what it looks at; under the answer stand the files that it read. It can change nothing, it sees nothing outside the
project, and files with passwords or keys, and what git ignores, stay closed to it. When something is not in the code, the answer says so and says where it looked. The first short answer after
**Explain this** comes without these looks, so it stands there at once. With Cursor as the source the model asks for each look in turn, which takes a little longer.

#### A question about the whole project

"How does this project work?" needs no conversation and nothing picked. In **New** choose the project and type the question; in an open conversation simply ask. A conversation that
has only its title offers its project and a few ready questions. The answer stands on what the project says of itself, what it is started with and built on, how its parts call each other, and on its code.
A pasted conversation can be joined with its project in the same place.

You do not have to say which project you mean. When the words of your question are the words of one of your projects (in its code, its description or the conversations about it), Lector marks that project under the field before you send the question. One click takes the mark away. This is worked out on your computer, without a model.

#### Specifics instead of explanations

**Specifics** is for when you know the basics and want to know what there really is: tools by name, commands, limits, prices, versions. No comparisons and no invented scenes. What the model does not
know it looks up on the web, and the sources stand below. A remark such as "I meant agents that work at night" changes the answer in its place.

#### When something is not right

**Correct this** under an answer, on a card, on a lesson or on slides takes a remark in your own words. The explanation is written anew in the same place and no new branch grows. The earlier
version is kept, one key away.

When several things were told as one, say what you miss: "write these six out better", "you still describe the whole" or "each on a slide of its own". Lector reads this as a correction without a click, and each thing gets a card, a chapter or a slide of its own.

#### Ask about any words, at once

Mark a word or a sentence anywhere you read: in a conversation, in a short answer, on a card, in a chapter, a scene, the list, on slides, in a file or on the page of a day. Then simply begin to write. Two or three
sentences answer in a bubble after a few seconds; nothing new grows and you stay where you are. You can ask on in the same bubble. **Go deeper**, or **Explain this at length** under an answer, makes an explanation of its own
in the way in which you are reading. In a conversation the same menu also has **Explain this**, **From the beginning**, **Remember** and the map. A file and the page of a day have only the short answer.

#### Several things together

**Mark** in the corner of an answer, or `Ctrl` + click, lets you pick lines, cells, figures or whole messages, also in an open explanation. Then **Explain together**, **Example**
or your own question is about exactly these, and what joins them. `Esc` leaves the marking and keeps the answer.

#### Remember a passage as one picture

![A list of seven edge cases as one scene at a market stall: an empty basket, one apple, two equal tickets, a giant thermometer, a broken key, a dog that runs in circles, a single sprout](../docs/images/lector-remember.jpg)

Select a passage, or paste it in **New**, and choose **Remember**. You get one picture in the context of the conversation, in which every item of the passage has
a figure, and the figure *does* what the item means: *empty* is an empty basket, *duplicates* are two of the same ticket, *very large* is larger than the rest.

- **Cover the names**, look at the figures and say what they stood for. A click shows each one.
- When the passage has more items than the picture, Lector asks the model once more, so nothing is left out quietly.
- *Settings → The picture to remember* decides how the items hang together: one scene, a walk through a place, letters, a story, or groups. **Choose for me** fits it to the passage. A word made of
  first letters is shown only when the letters really spell it.

#### How to explain

**Choose for me** gives a short answer in place under a message, and a whole page for a topic that you type. Who always wants
another way chooses it in *Settings → Explanations → How to explain*, in **New**, or beside **Conversation in short** under a conversation.
It is one choice, shown in three places.

| choice | what you get |
| --- | --- |
| **Choose for me** (default) | under a message the short answer, which can be opened up; for a topic one page |
| *always short, under the text* | |
| **Short** | a few sentences and a small diagram, also for a topic |
| **Specifics** | [real things by name](#specifics-instead-of-explanations): tools, commands, prices, limits, and how to begin |
| *always a whole page* | |
| **One page** | the answer with a picture at the very top, and the parts below it: code with notes at its lines, diagrams, comparisons, examples |
| **Simple** | plain words: the trouble that the thing takes away, and one small real example without it and with it. No story, no jargon |
| **As a picture** | as few words as possible: diagrams, runs, time lines and things to move |
| **Hard data** | amounts, limits and conditions in charts and tables. Every number says where it comes from: the conversation, the code, a calculation, or the memory of the model. When there are no honest numbers it says so, and tells you how to measure it |
| **Remind me** | for something you once knew, before an interview or a meeting: the main terms on one page, what gets mixed up, and what people ask. No basics, no everyday comparisons |
| **To the bottom** | the mechanism, its limits, the awkward cases, and why it was made this way |
| **My set** | your own depth, length and up to five angles, which you choose once |
| *always in another way* | |
| **From the beginning** | a lesson in a few chapters: from the trouble, through one example and pictures, to your own case |
| **Slides with a voice** | a [narrator](#lessons) tells it, with a large drawing on every slide |
| **World** | the imagined place |
| **Fractal** | everything as one space that you go into, as deep as you like |

The whole matter is told in one of four ways:

| way | what it is | good for |
| --- | --- | --- |
| **Straight** | the real things, in the form that is missing | understanding, deciding, doing |
| **One by one** | every single thing of a kind, none left out | "explain all 15 consumers", "what does each endpoint do" |
| **World** | the same events in an imagined place | remembering |
| **Fractal** | the whole in one sentence, which falls into a few parts, each of which falls into a few parts again | seeing what a thing is made of, and stopping where it is enough |

A question about every thing of a kind always gets **One by one**. Explaining the same message in another way adds a second explanation and keeps the first.

**Straight** is one page to scroll. It begins with the answer in one sentence and its picture, and each part below says one thing and shows it:

![One page of an explanation beside its conversation: the answer in one sentence, three pictures of the same invoice before, at and after the cancellation, then what the agent says, what is still open and your move](../docs/images/lector-straight.jpg)

- **The parts stand on the left** when there is room, so you see at once how much there is, and a click goes to any of them. **At a glance** leaves only headlines, pictures and code.
- **One field for everything.** Under the page you ask, or say what to change. The answer comes under the part you are reading. A remark changes this part or all of it, in its place, and
  the earlier version stays one click away.
- **This is how I understood it** stands under the first picture. **Not what I mean** puts it right in your own words.
- **How exactly**: **From zero**, **Basics**, **Daily work** or **Expert**, for the whole page, in the bar at the top. A level that is not there yet is written when you ask for it.
- **At every part**: simpler, more exactly, another example, on code, as a picture or shorter; an example, the reason or a question to check yourself below it; move it, copy it or take it out.
- **Listen** reads the page to you and lights the sentence it is at. **Listen from here** at marked words goes on from there.
- **At the end** stands what stays, with one picture to remember it by, and where to go from here.
- **Card by card** is the same with one card on the screen: `←` `→` turn, `↑` and `↓` change the level, space plays and stops, and **Fine-tune** has the angles. Choose it under ⋯, or for always in *Settings → Explanations → How it is shown*.

What a part shows depends on what is missing, not on the subject, so it works for a contract or a recipe as well as for code:

| what is missing | what you get |
| --- | --- |
| how it comes about | a **run**: a few real parts on a stage, one case step by step, then once more with one thing changed. Also a cycle, a talk between parts, or a line of time |
| the whole matter at a glance | its main terms, each with what it is for and what it is confused with |
| what a thing gives you, or what a change does | the same small task twice, side by side: without it and with it |
| the difference, or a choice | a table with the same questions for each, a field with two axes, or questions that lead to the answer |
| what to do | steps, with the commands to copy and how you know that each one worked |
| what is joined with what, or lies in what | a figure of the parts, layers, or a tree |
| how much, and how it grows | bars, a scale, dots, or a line chart with the exact numbers under the pointer |
| what follows when something changes | a rule with sliders that you move yourself |
| the thing itself is hard to read (an error, a setting, a clause) | the original with notes at its words |

- The first screen has the answer in one sentence and what the reply brings, sorted into *done and checked*, *the agent says so*, *still open* and
  *your move*. A click on one shows where the message says it.
- Words with a dotted line, here and in the message itself, say what they mean in this place.
- Numbers that only make an example run are named as such. Rates, prices and laws that come from the model's memory are marked, with a place to check them.
- A question about things of a kind ("which service sends the most events") is answered from a list of all of them in the code.

**One by one.** The list does not come from a model. The server finds the consumers, endpoints, workers, events, services or
components in the repository, with their file and line, what reaches them, who sends it, what they send on and who receives that. It
stands on the screen after about a second. Then the model reads the code of each one and adds what it does, what it answers for and
what can go wrong in it. No definitions, no slides. Without a repository, or for things that are not code, the list comes from the conversation.

![Fifteen consumers: on the left the services and the messages between them, on the right each consumer with what it receives, sends and answers for](../docs/images/lector-each.jpg)

**World.** One particular place where every person and object stands for one real thing, and where people live by the very same
rule for reasons of their own.

![The reply on the left, the scene that explains it on the right](../docs/images/lector-world.jpg)

- **The answer** comes first, in one sentence, while the rest is still being made. Beside it stands **the puzzle**: the one
  surprising thing in the answer, as a question. It is there to pull you on, and nobody asks you to answer it.
- The first page also shows **your move** if there is one, who is who, and the road you are about to walk.
- Each next scene is one event at its own landmark, with a moving picture. *But*, *so*, *because* or *then* says how it follows from
  the one before. The words of the agent it explains are highlighted, and a dotted line leads from them to the scene.
- **The turn**: in one scene the picture and the headline are covered. The narrator lays out the clues, then the cover tears off
  and the puzzle is settled. A click uncovers it sooner.
- **In reality** says the same with the real names. `R` swaps the two, so the real names stand large and the picture small.
- **The whole way in one look** ends the walk: all landmarks on one road, and what connects this with earlier explanations.
- It plays by itself, with a voice if the browser has one for the language. The speed and the voice are beside the player.
- **Another world** (under ⋯) tells the same in a different place, and **Explain in more depth** does it once more with the best model.
- The conversation keeps its place and its cast as long as the next matter is at home there. Something that would have to be bent to
  fit gets a place of its own.
- When the conversation goes on after you visualised it, **Draw what came next** adds only the new part, again on a click.

**Fractal.** One sentence holds the whole. It falls into a few parts, each part is again one sentence that falls into a few parts, and so on inwards.
Whoever stops at the first size has a right answer, only a coarse one.

It is a mode of its own over the whole page, as slides are. The conversation is the outermost thing; in it lie its explanations, in an explanation its parts, and a
question lies in what it was asked about. **Fractal** (`Z`) beside the name of a conversation opens it, and so does **Fractal** over an explanation. What was explained in
another way can be walked through too, at once and without asking a model; **Take it apart further** has it divided so that one can go deeper.

![The answer in one sentence on a large disc, and beside it a shell of thin flowing lines on which its three parts float](../docs/images/lector-fractal.jpg)

There are five ways to move through it. They show the same, and the one you choose is kept:

| way | what you see |
| --- | --- |
| **Living spiral** | the parts float at different places on a shell that never stands still. Choose one, and its picture comes over to the place where you read, and that place never moves |
| **Zooming** | each part is a small page inside the page it belongs to. Go closer with the wheel, two fingers or a click until it fills the screen |
| **Golden spiral** | everything in its order on the squares of a golden spiral. *How exactly* says how far in it goes |
| **Unfolding** | the whole stays on the screen; a part unfolds in its place, and its neighbours get narrower |
| **Shell** | the words and a list beside a shell with an engraving in every chamber |

![Zooming, the golden spiral, unfolding and the shell, each at the same part](../docs/images/lector-fractal-views.jpg)

- **One matter, one line of thought.** On the way from one part to the next only that part moves, slowly and straight. In the living spiral the sentence you have just read
  stays above the new one, so you see what it belongs to; a click on it leads back.
- **What returns**: often the same move comes back at every size, for example *first ask, then act*. When it is really there, it is named once, and each part says how it does it.
- **Go deeper** writes what a part is made of, when nothing lies inside it yet, up to six sizes. When there is nothing smaller worth knowing, it says why it ends there.
- `←` `→` walk through all of it, `↓` or a digit goes in, `↑` goes out, `Home` leads to the outside, and the line above says where you are. It is read aloud only when you
  start it. **Ask further** (`Q`) asks about the place where you are, or corrects it; the others stay.
- **Divide it differently** (under ⋯) cuts the same matter along another line.
- Who has asked the computer for less movement gets the same views, and everything in them stands still.

The changed code is a short git diff of the files the agent edited in that message, at most 12 files and about 14,000 characters. It
goes to the model that explains, with the conversation. Files that usually hold secrets (`.env`, `.npmrc`, keys, settings with
*secret*, *credential*, *password* or *token* in their name, and code such as `secrets.py`) and files outside the repository are left out.

### The code on the map

![This reply changed four places: they are marked on the map of the repository](../docs/images/lector-map-change.jpg)

A conversation about code has a second place to be explained in: the [archlens](../archlens/) map of its repository. It never
moves around, so after a few looks you know where things are. **Show on the map** under a reply (or `G`) opens it beside the
chat at the places that this reply changed or named. While the agent works, its edits appear on the map about a second
after it writes them.

- **Explain on the map** and every question you ask there start an agent that reads the code, picks the level of
  abstraction and draws it over the map: the road of one request, the states of a saga, who may do what, or its own idea.
  Lector tells it step by step, with a voice and a moving picture. The first step is there after about 10 seconds.
- **Lenses** above the map show the same code from one side at once, without a model: states, events, roles, one domain
  object, this change.
- **What the code confirms.** Each node and arrow is looked up in the code. The heading says how many were confirmed, and the
  rest is marked. **In reality** gives the exact names; a click on a node goes to its place.
- **Take me to an imagined place** turns the same step into a world, and the **map of thoughts** keeps both kinds of explanations together.

The map needs git and the parsers of archlens. When they are missing, Lector says so and installs them with one click, into
`~/.archlens/lib`. The map opens only for repositories in which a conversation on this computer works.

### The map of thoughts

![The map of thoughts: the conversation in the middle, every explanation a card with its own picture, each branch a country of coloured paper](../docs/images/lector-tree.jpg)

The conversation stands in the middle and every explanation is a card around it. A card keeps its place for good, has a
picture of its own, and lies in a country of coloured paper with the rest of its branch. **Map of thoughts** (`T`) shows it.

- **Grow it**: ask further, select words in a scene, or click a dashed card. Those are the questions that nobody has asked yet.
- **Connect two thoughts**: choose **Connect** on a card, then click another one. Lector explains what really
  joins them, or says plainly that little does, and the answer becomes a card between them.
- **Find a thought** (`/`): type a word, and what does not hold it fades. `Enter` goes from one to the next.
- **The way to…** on a card, then a click on another one: the map walks from the first to the second along the shortest way and says
  at each step what joins the two, whether one grew from the other, you connected them, or the same real thing comes back.

  ![The way from one thought to another: the map goes from card to card, and under them stands what joins this one with the one before](../docs/images/lector-way.jpg)

- **Save as a picture** keeps the whole map as one PNG.
- **Threads**: a solid line says what grew from what. A dotted line joins thoughts in which the same real thing comes back.
- **Walk the map** goes through all of it in order, one sentence for each thought. **How it grew** plays it from the beginning.
- Drag a card to put it where it makes sense to you. The place is remembered. Close up, a card shows its scenes, far away only its
  picture and title.
- The field under the map asks about **everything on it**: what matters most, what was not checked, a summary for the team.
- After the last scene Lector asks whether it is clear. What you mark **Come back to** is counted beside *Library*, and the map
  can show only those places.
- **Notes** gives the map as Markdown. A mark under each reply leads back to its branches.

**Copy for the agent** appears when you type in the field under the conversation. It puts your question on the clipboard, to paste
into the agent's window. Its answer then appears here by itself.

The fields you write in look and work like the rest of the program, also beside a printed answer. They take the whole width, have room for
more than one line and grow with your words; the buttons stand in a row under them. On a phone the field is one line until you write in it. `Enter` sends, `Shift` + `Enter` begins a new line. The field under a
conversation and under an explanation can be made higher: pull its upper edge (two clicks put it back). What you have not sent yet is
still there when you come back from another conversation, until the page is closed.

| key | action | key | action |
| --- | --- | --- | --- |
| `E` | explain the selected words, the paragraph under the mouse, or the last reply | `T` | the map of thoughts, and back |
| `Z` | everything as one [fractal](#how-to-explain) | `↑` `↓` | in the fractal: out of a part, and into the first one |
| `Space` | play / pause | `←` `→` | previous / next scene |
| `Q` | ask a question | `F` | full screen |
| `M` | voice on / off | `V` | dictate a question |
| `Esc` | the bubble away, or one step back | `G` | the code on the map, and back |
| `R` | swap the picture and the reality | `1` to `9` | the point, an example, simpler, show me, why, remember, specifics, a story, a comparison |
| `W` | the imagined place, and back | `Ctrl` + click | mark a thing in an answer |

## Settings

![The settings: nine pages on the left, and the first of them, with how an explanation is shown, how much it gives and how to explain](../docs/images/lector-settings.jpg)

Most of them can stay as they are: how you ask already decides the size and the form.

| page | what you choose |
| --- | --- |
| **Explanations** | how it is shown (one page, or card by card); how much (short, normal, thorough); [how to explain](#how-to-explain); whether a longer explanation is a page or a lesson; your level, for everything or for each field, and whether to see the choice and the plan before a lesson is written |
| **In your own words** | what a model can work out has no switch. Say how it should be ("more diagrams, less text; in presentations always real numbers"), and a model puts it where it belongs: the pictures, the presentations, the map of the code, the use cases, and **Always keep in mind** ("Examples in Python. Do not explain what Git is."), which goes with every question. Each is a text to read, change and empty; an empty one means that the model decides. Keep all of them under a name and take them back later. Shared with archlens |
| **Short answers** | what an answer under a message is made of (chosen for you, words only, diagrams); which of the 46 tools may be used; pictures of the matter; **Searching the web**; how [the picture to remember](#remember-a-passage-as-one-picture) hangs together; the point without asking |
| **Imagination** | one place per conversation, per project, or always a new one; worlds you know (theatre, railway, your own…), which Lector then prefers; how many real names you see beside the scene. A preview shows the result |
| **Voice and reading** | voice, speed, captions in lessons and their size, whether scenes change by themselves |
| **Conversations** | follow me; your move under the titles in the list; a notification when the agent waits for your decision; where conversations come from; claude.ai and the cloud; [check questions](#check-questions-optional) in lessons |
| **Model and accounts** | whose plan, quality, accounts, usage |
| **Look and language** | English or Polish for the page, the explanations and the voice; the program light, dark or as the system; [the look](#the-look) of what is shown; the gallery of drawings |
| **Version** | which version runs, and **Update** when there is a newer one |

**Quality** decides which Claude model answers:

| choice | the short answer in place | Straight | One by one, World | whole conversations, trees and maps |
| --- | --- | --- | --- | --- |
| **Faster** | Sonnet 5.6 | Sonnet 5.6 | Sonnet 5.6 | Sonnet 5.6 |
| **Choose for me** (default) | Sonnet 5.6 | Opus 5.6, low effort | Sonnet 5.6 | Opus 5.6 |
| **More thorough** | Opus 5.6 | Opus 5.6 | Opus 5.6 | Opus 5.6 |

Quick questions inside a lesson go to Haiku 5.5.

Other models can be set before the server starts with `LECTOR_CLAUDE_QUICK`, `LECTOR_CLAUDE_STANDARD` and `LECTOR_CLAUDE_BEST`; for
drawings on the map, with `ARCHLENS_CLAUDE_MODEL` and `ARCHLENS_CLAUDE_BEST`. The [list of all variables](../docs/configuration.md#environment-variables) has the rest.

## Lessons

Type a topic in **New** and press **Slides with a voice**. (**Explain** gives you one page instead, and **A lesson from the beginning** chapters to read.) You get about 8 slides, in the language of the page.
An explanation, a conversation or a day becomes slides with the button **Slides**.

The first slide appears after about a minute, sooner for a short topic, and the rest stream in while you watch. Until then the page says what
is going on, with a running clock: Claude is starting, thinking, busy and trying again, or writing. A question sent from
archlens gets a short answer in two sentences within a few seconds, and the lesson follows. A program that says nothing at
all for two minutes is stopped, and the page says so (`LECTOR_SILENCE` changes the seconds). While anything is being
written (a lesson, a branch, an extra slide), a bar above the slide offers **Cancel**: it stops and takes you back to
the lesson, slide and view you came from, as if the click never happened (`Esc` does the same before the first
slide). Once some slides are in, **Stop here** keeps them instead. Every lesson starts from
the problem the topic solves, keeps one running example with real names and numbers, defines every term the first
time it appears, and ends with a recap. Code on slides is C# unless another language is the norm, and uses real
.NET libraries (Microsoft.Extensions.AI, Semantic Kernel, ML.NET, ONNX Runtime, the official OpenAI and Anthropic
SDKs). The prompt forbids inventing APIs or numbers.

**The plan comes first**

Slides are made in two steps. A director, which is a model, reads the matter and settles the whole set: how many slides, the one thing each of them makes clear, what stands on it, how large and where. Then a writer fills that plan.
Nothing is laid out by a fixed pattern. The model has 46 tools for a slide and a grid of 12 columns and 9 rows to place them on:

- **words**: a title, a statement, points, an explanation, a term, somebody's own words, a remark;
- **pictures**: a diagram that is laid out by itself, a free drawing, layers, engravings, a moving picture;
- **facts**: charts, a time line, tables, one number with what it is compared with;
- **code**: a listing with the line that is being read, a change, the files, values step by step;
- the tools of the [short answers](#it-reads-what-you-want-from-how-you-ask), such as lanes, states, a path or a trade-off;
- arrows between any two parts, and fields that hold several of them together.

The narrator points at each part as it is spoken of, and what is marked for later comes in when its sentence begins. When places overlap or do not fit, Lector puts them right. On a phone the parts stand under each other.

While the slides are being written, the page shows the plan. Say in the field under it what should be different, for example "fewer slides, a chart instead of the table", and both steps begin again with that; the slides wait until you have finished writing.
Later the plan is in the menu as **Plan of the slides**. What you always want goes into *Settings → In your own words → Presentations*, and both the director and the writer read it.

**On screen**
- A **free drawing** starts as a plain drawing by Claude: boxes, circles, arrows, short labels and a set of 29
  pictograms (database, queue, model, vector, cache, user…). Lector then prints it: boxes become cut paper, arrows
  become pen lines, and named things get an engraving beside them. Each part that is told owns one group of the drawing.
- While the narrator speaks, the camera **zooms** to the part being explained, the **exact words** of the bullet
  are marked, and the **live picture** under the bullets shows the concrete thing the sentence
  says. When the sentence says how something works, the picture moves: a request passes through middleware, a
  queue drains, a breaker trips (see [Moving pictures](#moving-pictures)). Otherwise it is a still: a flow of
  steps, bars comparing amounts, one number that matters, a row of tokens, points on a plane (embeddings), a new
  term with its definition, or a debugger-style watch window of variables.
- The bar beside the player shows the slides; click a part of it to jump. Click a bullet, a caption sentence
  or a part of the diagram to start reading from there.
- **Next:** the last slide offers three follow-up questions, which grow the tree when clicked.

![A slide with a change in C# code: what goes away and what takes its place, a remark at every line, and beside it the layers a question goes through](../docs/images/lector-code-slide.jpg)

## The look

Collage is the main look, and everything that Lector shows is designed for it: explanations, slides, the maps, the short answers and the gallery.
The program around it, with its lists, the Library, the settings and the fields, is plain: light, dark, or as the system says.

- **Diagrams are printed.** A slide uses two inks out of twelve, with a third one as a large shape behind the drawing.
  The next slide gets another pair.
- **Figures name things.** 358 engravings (an eye for a model, a shoal for a queue, a gateway for an API) are drawn and
  animated in code, frame by frame. None is a copied picture.
- **The page stays black on paper**, so colour always belongs to a drawing. The narration never names a colour, because
  the same slide can be printed in other inks.
- **Reduced motion** is respected: every picture then shows its end state.

*Settings → Look and language → Explanations and presentations* has two side looks. They recolour what is shown and draw the pictures in one flat style:

| look | for |
| --- | --- |
| **Night** | a dark, low-contrast explanation |
| **AR glasses** | the background is pure black, which such glasses show as transparent. The program is black then too |

Porcelain and Two inks are no longer offered. If you had chosen one of them, it stays until you pick another.

The inks, the type, the rules and how to add a figure are in [docs/collage.md](../docs/collage.md).

## Moving pictures

A live picture can be a small animation of the mechanism the narrator is describing, labelled with the lesson's
own example (`user 42`, `Redis`, `429`) in the lesson's language. There are three layers:

1. **Ready scenes (presets)**: 140 ready pictures, including change pictures for before and after, a request path, a message and its consumer, a state change, a missing migration, a covering test and a risk on a cited line. The other scenes are well-known mechanisms, each with named label slots the lesson fills in:
   cache-aside, request-response, load balancer, rate limit, circuit breaker, retry with a dead-letter queue,
   outbox, saga, competing consumers, pub/sub, idempotency, CQRS, event sourcing, dependency injection,
   async/await, deadlock, race condition, mutex, pagination, sharding, replication, CDN, JWT auth, webhook,
   polling, garbage collection, EF Core change tracking, N+1 queries, transaction, background job, routing,
   configuration layers, RAG, tokenizer, next-token generation, tool calling, reranking, batching, streaming,
   prompt caching, MCP, fine-tuning, guardrails and about ninety more.
   `{"preset": "rate-limit", "l": {"client": "Mobile app", "limiter": "Limiter", "api": "Orders API", "req": "POST /order"}}`
2. **Mechanism forms**: twelve animated shapes the model fills directly: `pipe` (stages in order), `queue`,
   `fan` (one to many, or many to one), `layers`, `loop` (repeat until a condition), `funnel` (filtering),
   `split` (chunking, or joining), `race` (latency), `time` (events on a timeline: backoff, timeouts), `gate`
   (a check that passes or stops), `graph` (who calls whom, with a route lit up) and `morph` (one form turned
   into another).
3. **Scenes**: when nothing above fits, the model composes its own. Up to 7 nodes on a 5×3 grid, each with an
   optional pictogram, then up to 10 steps played in order and looped: `go` moves a labelled token along nodes
   (`back` returns it, `wait` parks it before the last node), `hit` reprints a node in another ink to show a new state,
   and `mark` puts a badge on a node (✓, ✗, a count, one word). Steps marked `and` run together.
   ```json
   {"scene": {"n": [{"id": "api", "l": "API", "i": "api", "at": [0, 1]}, {"id": "db", "l": "SQL", "i": "db", "at": [4, 1]}],
              "s": [{"go": ["api", "db"], "t": "SELECT"}, {"mark": "db", "t": "✓"}, {"go": ["db", "api"], "t": "3 rows", "c": "g"}]}}
   ```

Every picture is drawn by Lector itself from that data; the model never writes animation code. Animations use
SVG SMIL and stop for `prefers-reduced-motion`, which shows the end state instead. *Settings → Look and language → Gallery
of drawings* plays every ready scene, with **Explain it** at each.

That data then goes through a small printing press. It picks one of 56 stagings for the 20 forms (a queue can be a
belt, stairs or a waiting line), then a ground, tickets, a rhythm, a route, a frame and a pair of inks: more than
250,000 ways to print each scene. The choice follows from the content, so a slide always looks the same when you come
back to it, and **Another print** makes a new one.

![The gallery of drawings: a queue, a pipeline, one message sent to three places and the layers of a program, each with "Explain it" and "Another print"](../docs/images/lector-moving-pictures.jpg)

## Going deeper in a lesson

Select any phrase on a slide (title, bullets, captions, code) or click a label on the diagram. A bubble appears:
- **Quick** (`S`): two or three spoken sentences about that fragment, right in the bubble;
- **Go deeper** (`E`): a new 3-slide branch that fills exactly the gap in that fragment, in the context of the
  slide and of the whole lesson;
- **Ask about it**: a question about the fragment gets a short answer in the bubble, read aloud. After marking you can simply begin to write. Ask on: the bubble
  shows your last questions and answers, and Claude keeps them in mind. **Slides on this question** turns the last one
  into a 2–3 slide branch. In a code file the bubble answers too, without the branches;
- **Listen from here**: the narrator goes back to the sentence about these words and goes on from it.

A plain click does the same: on a headline, a bullet, a part of a picture, a line of code or a sentence of the captions. When no sentence names that
part, the narrator goes to the one that comes closest.

Questions typed at the bottom (or dictated) are about anything in the lesson. A short answer stands over the field after a few seconds, the show stays where it is, and you can ask on.
**Slides on this question** under the answer, or words such as "show it on slides", grow a branch: Claude picks the node of the tree it belongs under. **Simpler** and **Give an example** add one slide to the current branch.

Every branch is a node in the lesson's **tree** (`T`). Click a node to open it; breadcrumbs above the slide show the
path. When a branch ends, the lesson returns to where you left the parent and carries on. Branches get short
titles that name what they explain, not the question that grew them.

## Code and changes

Code is usually explained from the conversation about it. For code that comes from somewhere else, paste it in **New** or drop files:

| what you paste | what you get |
| --- | --- |
| **Code** | A world first: what it does and why. **⋯ → Line by line** then goes through all of it: one concrete input with real values (a request, a message, a file) is the main character, and the code follows the order the character meets it, 6 to 18 lines per slide. Each sentence covers 1 to 3 lines, which are highlighted with a margin note, and the watch window shows the values at that line. 4 to 20 slides. |
| **A change (git diff)** | A lesson. The first sentence says what is possible now. Then one slide per step in the order the change travels, with before and after, then work that does not fit the goal, risks tied to lines, and a review checklist. |

Slides point at the material's own line numbers, so the code on screen is exactly yours, with its numbers and file
name. Click a name in the code to **go to its definition** in the material; if it is not there, you get a quick
explanation instead.

## Projects: the atlas of a whole application

**Library → Add a folder** (or `/#projects`) takes a whole folder. Conversations on the local server
already have [the map of their repository](#the-code-on-the-map). Drop the folder or choose it; only code and configuration files are read (`bin`,
`obj`, `node_modules`, `.git` and generated files are skipped; up to about 1,500 files and 6 MB). The code stays in
the browser (IndexedDB). Claude only gets an outline: files, classes, methods with line numbers, endpoints,
consumers, jobs, DI registrations and tables, found by Lector itself.

From that outline Claude draws the **atlas**:
- a summary of what the application is and how it is built;
- a **map** of 3 to 9 areas with arrows for what flows between them; click an area to get a Skim, an Overview or a
  Line-by-line lesson on its files;
- **entry points** (HTTP endpoints, message consumers, background jobs, functions), each with **Trace ▶**, which
  picks the files a request passes through and walks it through them line by line, and **Open**;
- **Where is…?**: ask (or say) "where do we save files?" and get a short answer with file:line places and the code
  around them;
- a **glossary** of domain words, the **patterns** used, and a filterable file list with a code viewer.

The atlas is saved; the code has to be added again on another device.

![A project mapped by archlens: the map of its areas, the entry points with Trace, "Where is…?", the patterns and the files](../docs/images/lector-project-atlas.jpg)

## Lessons from chats: /tolearn

Nothing outside a claude.ai chat can read it, so the chat sends its own topic. The [`tolearn`](tolearn/) skill does
this: type `/tolearn` (optionally with a focus, `/tolearn the retry part`) in any chat about code. That chat writes
a short item into Lector's inbox: the topic, the question, 4 to 10 lines of what the chat concluded, and the key
code with each file marked `// File: path`. Secrets are replaced with `<secret>`.

Lector then writes the lesson itself, with its own model: the chat's question and answer first, the reasons, the
code as evidence. If Lector is open, or opened within 15 minutes, the lesson starts by itself; otherwise it waits
in **New** under *Waiting for you*.

To install the skill, add the `tolearn` folder as a Claude plugin (or upload `skills/tolearn/SKILL.md` as a skill in
claude.ai settings) and change the artifact id and link in `SKILL.md` to your own copy. Where the database tool is
not available (Claude Code without the artifacts connector), the skill prints the material to paste into
**New** instead.

## archlens

[archlens](../archlens/) knows a repository exactly, so it feeds Lector what a model would otherwise guess:

- **Exact atlas.** Areas come from real modules and namespaces, entry points carry their real file and line,
  flows come from real calls and messages, and every entry point lists the files a request really passes through.
  **Trace ▶** follows that path instead of asking a model to pick files. The header says "exact map from archlens".
- **CHANGES card.** The change archlens explained (numbered places, the changed lines, why) shows above the map,
  with **Lesson about this change ▶**, which turns the diff into a narrated lesson. Changed entry points are marked.
- **The map beside a conversation**, with drawings that Lector tells: see [The code on the map](#the-code-on-the-map).
- **From the map to Lector.** Pick cards, members and connections on the archlens map, ask by text or voice, and press the speech bubble (*Take this to Lector*). The Lector
  opened from `python lector/serve.py` takes it within a second, also from a background tab, and starts the lesson; if
  Lector is closed, archlens starts it and opens the page. Something sent while a lesson is being written waits in the bar
  *Waiting for you* in **New**. When Lector is **installed as a desktop app** (Claude desktop app → *Install as app*) and connected once (*Library → Add a folder →
  Connect archlens*, allow full access), it watches `~/.archlens/outbox`, moves each pack to `outbox/sent` and
  starts the lesson within two seconds. As an artifact in the browser, `/to-lector` in Claude Code puts the packs in the inbox,
  and an open Lector starts the newest one by itself.

![The change in the project atlas from archlens: four steps with what was before and after, and a lesson about it](../docs/images/lector-project-changes.jpg)

## Days: what you worked on, and a map of the day

**Days** (`D`) puts all conversations on one calendar: Claude Code, Cursor, and those from claude.ai and the cloud once they
are connected. Each day says how many conversations there were, in which projects and at what hours; under **Conversations** they stand by
project, with the time, how many messages you wrote and which files changed. A click opens the conversation at that day.
It needs the local server, and counting the days asks no model anything.

**Make the map of this day** lets Claude or Cursor (the one with more messages that day) read the day and draw it as thoughts,
within your plan and only when you click. **Slides** tells the whole day with a voice.

![The map of a day: what was achieved, what came to mind, what is still open and what follows from it, each a piece of coloured paper with its thoughts, and dotted threads between thoughts that belong together](../docs/images/lector-days.jpg)

The map has four parts, always in the same place and colour:

| part | what is in it |
|---|---|
| **Achieved** | results that were not there in the morning; *checked* when a test, a run or you confirmed them, *the agent says so* when only the agent did |
| **Thoughts** | what you came to: decisions, ideas, things you understood, doubts |
| **Open** | troubles without a solution, questions without an answer, places where the agent waits for you |
| **Conclusions** | what shows only when the day is seen as a whole; each rests on at least two of the thoughts and says whether the conversations show it or it is a guess |

- **Dotted threads** join thoughts that belong together although nobody said so, with the reason on the thread.
- **Click a thought** to read it whole with the very words it comes from. A click on those words opens the conversation at
  that message. A thought without a message behind it is thrown away before you see it, and so is a conclusion that rests
  on fewer than two thoughts.
- When there is nothing to put in a part, it says so.
- **Walk the map**, search, move the cards and save the picture as on [the map of thoughts](#the-map-of-thoughts). **⋯** has
  the notes as Markdown, *Make it again* and *Delete the map*. When conversations were added since, the page says how many.
- A very long day does not fit in one question. The page then says how many messages were not read.
- Old Cursor conversations do not always say when a message was written. Such messages stand on the day on which their
  conversation last changed, and the hours are shown as unknown.

Each map is one file, `~/.lector/days/<date>.json`, with its thoughts, threads, conclusions and the words they rest on, so
days can later be put side by side without reading the conversations again.

## The Library, patterns and notes

![The Library: explanations, short answers, lessons and maps in one list, each with its picture, what it says, its kind, its project and when it was made](../docs/images/lector-library.jpg)

- **Library** (`P`) has everything that was explained. **List** shows it line by line: a picture, the title, what it says, its kind, its project and when. Sort it by any column, or show only
  explanations, short answers, lessons, maps, or one project. Rename one, mark it to come back to, export it as Markdown or delete it; export and delete also work for several at once.
- **Covers** shows every conversation by project, explained or not. The ones with explanations stand first and in
  full colour, the others are paler; a click opens either. A project shows its newest conversations and *Show the others* the rest, and each has a tile with the map of its code.
- **Map** puts all of it on one map, with dots between topics in which the same thing comes back.
- **Search** goes through conversations and explanations, by typing or by voice. What you marked *Come back to* has a filter of its own, as soon as there is something in it.
- What was explained is kept in `~/.lector/trees` on your computer, so it is there in every browser. What an older version left only
  in one browser goes there the first time you open Lector in that browser.
- **Patterns** (*Settings → Look and language → Gallery of drawings → Patterns in your code*) collects every design pattern found in your code lessons
  and project atlases: where it occurs in *your* code and why, with **Explain this pattern** for a lesson on it.
- **Delete** is under ⋯ in every explanation and lesson. Every deletion can be taken back with **Undo** for 10 seconds.
- **Notes** (under ⋯, or above a tree) turns a tree or a project atlas into Markdown: what was explained, the real names, patterns,
  terms, slides with file and line ranges.

## Check questions (optional)

They are off. *Settings → Check questions* turns them on for lessons, all together. Each follows a well-studied effect:

| game | what happens | based on |
| --- | --- | --- |
| **Guess first** | Before slide 1, you answer one question about the topic. | pretesting effect: trying before the answer improves learning of it |
| **Predictions** | On a slide or two, pick what the code will do, with how sure you are. The narration then reveals it. A confident wrong answer brings its question back soon. | hypercorrection effect: confident errors, once corrected, are remembered best |
| **Questions** | Every few slides (or every slide) a short recall question, answered by text or voice and checked by Claude, then rated 1–4. | retrieval practice (testing effect) |
| **At the end** | Explain the branch in your own words, or to a junior developer who asks a naive question (*Teach a junior*), and get feedback in their voice. | self-explanation, learning by teaching |
| **Review** (in the *Library*, under *Come back to*) | Due questions from every lesson, scheduled with FSRS-4.5 for 90% recall; missed ones come back in the same session. | spaced repetition |
| **Adapt level** | After 8 answers, the level moves up when you are right about 90% of the time and down at 50% or less, to stay near 85%. | the "85% rule" for optimal difficulty |

The slides themselves follow multimedia-learning principles: one idea per slide (segmenting), the spoken word
and the part of the picture lit up together (signaling, temporal contiguity), narration beside the picture
(modality; the captions can be turned off), and pictures that show the thing being said rather than decorate it (coherence). The rest of the reasoning, with
its sources and how sure we are of each, is in [How the explanations are built](../docs/learning.md).

## Voice and full screen

- **Voices**: Claude's narrator voices inside Claude; the browser's voices elsewhere (Edge's *Natural* voices sound
  best). Speeds 0.8×, 1×, 1.25× and 1.5×. When Claude's voice reaches its usage limit, the browser's voice carries on from the
  same sentence and reads for the next 3 minutes. Without a voice the text lights up by itself.
- **Back to a place**: mark words on a slide or in an explanation, and **Listen from here** reads on from their sentence. On a slide a click is enough.
- **Ask by voice**: the microphone beside every field you can type into. In a lesson, `V` asks about the line being
  read right now ("why is there a CancellationToken here?"); the answer is spoken, then the lesson picks up the
  sentence it stopped at. Questions go as soon as you stop speaking; searches filter while you speak.
- **Captions** (`C`): the words of a lesson stand under the slide, with the current sentence highlighted. Turned off, they still show when
  nobody reads them aloud, or when the lesson is in another language than the page. *Settings → Voice and reading* has four sizes. In a low
  window they take two lines and follow the voice, so that they never lie on the slide.
- **Full screen** (`F`): only the explanation stays. In a lesson the text grows and the bar comes back when the mouse goes to
  the bottom of the screen. On AR glasses: choose that look, open Lector in its own tab, press F11, then F.

## Keyboard

Everywhere: `N` new, `D` days, `P` the Library, `,` settings, `/` search, `M` voice on or off, `Esc` one step back. The keys of a conversation are in
[its own table](#the-map-of-thoughts). The Back button of the browser, and the gesture on a phone, go back through the pages, conversations, days and
explanations you have opened. In a lesson:

| key | action | key | action |
| --- | --- | --- | --- |
| `Space` | play / pause | `←` `→` | previous / next slide |
| `Q` | type a question | `V` | ask by voice about the current line |
| `E` / `S` | go deeper / quick answer (with a selection) | `T` | the tree, and back |
| `B`, `Backspace` | up one branch | `F` | full screen |
| `C` | captions on / off | | |

During a question: `1`–`4` rate it (or pick a prediction), `Enter` checks or continues, `M` dictates, `Esc` skips.

## What it costs

Lector starts Claude Code without your own hooks, plugins, skills and MCP servers and with little silent thinking, so an
answer begins sooner. *More thorough* quality lets it think longer. **Straight** uses the best model with little thinking, so it takes more of the plan than a world does; *Faster* keeps it on the standard one. An older Claude Code that does not know these options is asked without them.

Inside Claude, **Claude** uses your Claude plan's limits like ordinary messages: nothing is billed separately (unless extra usage credits are turned on in your account). **Cursor** uses the Cursor plan, and only when Lector is opened from `python lector/serve.py` with Cursor connected. *Settings → Usage* shows the tokens of today and this month. As a rough guide, an 8-slide lesson is on the order of 10–15k tokens, and a quick answer or a short branch a few thousand. Code lessons with long material cost more.

## Where data lives

| what | where |
| --- | --- |
| lessons (`trees/<id>` and `trees/<id>/nodes/<node>`), projects (`projects/<id>`), inbox (`inbox/<id>`) | the artifact's database, readable and writable only by you |
| project code | this browser's IndexedDB; never stored in the database |
| conversations with agents | read from the files of Claude Code, the Claude app, Cursor and Grok on your computer, never changed. Their words are kept a second time for the search, in `~/.lector/search.db` |
| the words for the search | `~/.lector/search.db` on your computer, made from those files. Deleting it only makes the next search slower |
| maps of the days | `~/.lector/days` on your computer, one file for each day. Deleting a file forgets that map |
| conversations from claude.ai | `~/.lector/claude-chats.db` on your computer, once their text came from the browser, its add-on or Claude's export. A chat that you delete in Claude stays there; delete the file to forget them all |
| Claude Code sessions from the cloud | `~/.lector/cloud`, a folder for each repository, once the add-on has brought them |
| explanations of conversations, lessons and their trees, with the words of a text that you pasted | `~/.lector/trees` on your computer, one file for each tree, and a copy of the newest ones in this browser's `localStorage`; when Lector runs as an artifact, its database |
| drawings on the map | `.git/archlens/drawings` of the repository, and the conversation's tree |
| what archlens sends | `~/.archlens/outbox`, and `outbox/sent` once a Lector has taken it |
| settings | this browser's `localStorage`; the language, light or dark, the look, whose plan and the quality also in `~/.archlens/settings.json`, shared with archlens |

Only an outline of a project and the parts you open are sent to Claude. When you ask for an explanation, the part of the
conversation it needs, and the lines of code that it changed, go to the plan chosen in *Settings → Model and accounts*, with
recognisable keys and passwords replaced.

## How a lesson is written

There are two requests, and both are answered in **JSON Lines**, so everything can appear while the rest is still being written.

**The director** writes a hidden **plan** line (the goal, the 3 to 5 key ideas, the running example, the terms; for code also the input to follow, the patterns and any issues), one line `deck` with what goes through the whole set, and one line
for each slide: its message `s`, its title and `els`, the parts that stand on it, each with an `id`, a `tool`, its place `at` (`[column, row, columns, rows]`), its weight `tone`, `when` it comes in, and what it `has` to show.

**The writer** gets that plan and writes one line for each slide of it: the same `els` with their content, and `say`, the narration as 4 to 8 sentences (up to 12 on line-by-line slides). A sentence names the part it is about (`e`), the piece of it (`p`),
the exact words (`k`), the code lines (`c`), a margin note (`n`) or a live picture (`v`); `check`, `pre`, `bet` and `next` come where they apply. Of the 46 tools only those in the plan are explained to it.

A short branch, an extra slide and one slide that is written anew are planned while they are written, in one request. When a plan cannot be read, the slides are made that way too, so nobody waits in vain. Slides that were made earlier keep their form.

Every slide is validated and its SVG sanitized with DOMPurify before it is shown; code shown with `ref` is cut
from your material, never retyped by the model.
