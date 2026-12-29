import { Aim } from 'archlens:aim'
import { Plate } from 'archlens:plate'
import { Shot } from 'archlens:shot'
import { WOFIG, cfg, dkAt, dkOf, dkPlan, short, tkSafe, tkTopic, woAsk } from 'lector:bridge'
import { BRSAY, BRWAYS } from 'lector:brief'
import { dgKeep, dgOn, dgPrompt } from 'lector:dig'
import { Deck } from 'lector:engine'
import { mdCard, mdCount, mdNotes } from 'lector:mend'

/* What the model is asked for: a deck of cards that hits what the person came for, and in the way they have chosen.
   WAY_RULES are the ways, DK_ANGLES says what a card is for, DK_FORMS what may stand on it. Nothing here names a subject. */
/* Before all the ways and forms stands one question: will this person understand it. Much that is said at once is not understood, and little
   that says nothing is not understood either; so what is told is chosen for the one gap that this person has, and given in doses */
/* what somebody had asked for and has not found; it is written afterwards and takes its place among the others */
const DK_GAP = 'This was agreed with them and is still missing in what is written so far. Close exactly this gap, in one part, told in full and on the example that is there. It reads as if it had always stood there: never mention that something was missing.';
const DK_FIRST = `UNDERSTANDING COMES FIRST, before every other rule here. The result is judged by one thing: whether this person understands the matter afterwards. Not by how much it holds, and not by how it looks.
Settle this for yourself before the first line, and do not write it down:
1. What they know already. Their words, their code and what they have read here show it. It is used, and never explained.
2. What exactly is missing for what they came for: the one link that they do not see. "They do not know the pattern" is too wide. "They see that both classes implement the interface, but not who picks one of them while the program runs" is a gap.
3. The way from 1 to 2: the shortest chain of steps in which each step rests on the one before and brings ONE new thing. A step without which the chain still holds is left out. A step at which they would ask "wait, why?" becomes two.
4. The one case that carries the chain from its first step to its last, with real names and values that never change on the way.
Then give it in doses:
- One card, or one step of a walk, has one thing to be understood. Its sentences, its lines of code and its drawing all serve that one thing. What does not serve it is left out, or waits in "more", which they open only when they want it.
- Little at once does not mean thin. A cause without its effect, a name without what it does, a claim without the case that shows it: that leaves them where they were. Say the thing in full at the place where it stands: what happens, by what, why it has to be so, and what follows from it for them.
- Nothing that could be said about any other matter as well. No sentence that announces, praises or fills.
- What decorates has a purpose: it makes the thing stay in the memory. ONE strong hook in the whole explanation, a picture, a likeness or a short line in which the mechanism itself can be seen, so that whoever remembers the hook can work out the rest. A curiosity, a joke or a surprise beside the point is remembered instead of the matter, so it is left out.
- At the end they can do what they came for: say it in their own words, write it, choose, or find the mistake.`;
/* how much is said on a card, by the length that was chosen for this one or for everything */
const dkLen = o => { const l = o && o.brief && o.brief.len || cfg.amount; return ['short', 'mid', 'long'].includes(l) ? l : 'mid'; };
/* how many parts there are: only a length that somebody has chosen decides it, otherwise the question does */
const dkSized = o => dkLen(o) !== 'mid' || o.brief && o.brief.len ? dkLen(o) : '';
const DK_SAY = { short: '2 or 3 whole sentences, at most 60 words', mid: '4 to 7 whole sentences, 60 to 130 words, in two paragraphs (with \\n between them) when they are more than 80', long: '6 to 10 whole sentences in 2 or 3 paragraphs (with \\n between them), 110 to 210 words' };
const DK_STEPS = { short: '3 or 4 steps, each with 1 or 2 sentences', mid: '4 to 7 steps, each with 2 to 4 sentences (30 to 70 words)', long: '6 to 9 steps, each with 3 to 5 sentences (40 to 85 words)' };
/* on one page the words stand at the thing itself, so fewer of them say as much */
const DK_PAGE_STEPS = { short: '2 or 3 steps, each with 1 or 2 sentences (12 to 28 words)', mid: '2 to 5 steps, each with 1 to 3 sentences (18 to 45 words)', long: '3 to 7 steps, each with 2 to 4 sentences (30 to 65 words)' };
/* what goes on from pictures that have already said the main thing: only what they could not */
const DK_AFTER = { steps: '2 to 4 steps, each with 1 or 2 sentences (14 to 34 words)', say: '1 to 3 whole sentences, 18 to 50 words' };
const DK_PAGE_SAY = { short: '1 or 2 whole sentences, at most 35 words', mid: '2 to 4 whole sentences, 30 to 75 words', long: '4 to 7 whole sentences, 60 to 130 words, in two paragraphs (with \\n between them) when they are more than 80' };
const dkSays = o => o.strip && dkLen(o) === 'mid' ? DK_AFTER.say : (o.page ? DK_PAGE_SAY : DK_SAY)[dkLen(o)];
const DK_PAGE = `HOW IT IS SHOWN. All of it stands on ONE page that is scrolled; nothing has to be clicked. It has to be quicker to understand than the same matter as a reply in a chat, and less tiring. That is the measure, not how much it holds.
- The first screen is the whole answer: the kick, the gist, and ONE picture on which it can be seen, the "key". Somebody who reads nothing else has understood the main thing. The parts come under it, one below another.
- Somebody looks at an empty page until the first line is there. So think only until you know the answer in one sentence and the one picture that shows it, write these two lines at once, and settle each part when you come to it.
- The words stand at the thing they are about: those of a step right above its lines of code, or under the picture that has just changed. So nothing says "in line 5" or "as the drawing shows".
- It can be read at two speeds. The headlines, the pictures, the "h" of the steps and the notes at the lines alone tell the matter from beginning to end. "say" adds what cannot be seen: why it is so, what follows from it, what would happen otherwise, with the values of the example. It is also read aloud, so it is speech and no caption, and it never repeats its "h".
- For each part take the way of telling that this very thing needs, and another one as soon as the next thing needs another: code taken apart at its lines; the same small task without it and with it; a state that is seen to change; one amount beside the others; a question whose answer surprises, first the question, then the proof; a mistake and what comes of it; something to try. Never one mould for all parts.
- A picture is there to be understood without its text: real names and values on it, what matters is seen first, and what is the same on two pictures looks the same. Before you draw, ask what somebody would have to SEE to need no sentence. A picture that only decorates, or only repeats words in boxes, is left out.
- Left out as well: an introduction, the history, what they know, a part for the sake of completeness, a summary of what stands above.
`;
const DK_CHAPTERS = { short: '40 to 90 words', mid: '70 to 160 words', long: '140 to 280 words' };
const WAY_RULES = {
  recall: `This person has chosen REMIND ME. They learned this once and use it, and want it fresh in their head: before an interview, a meeting, an exam, a review. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- It is a summary for somebody of the trade, never a lesson. No everyday comparisons, no invented incident, no "why this exists" from the beginning, nothing they would find childish. Exact terms, used as professionals use them.
- The first card is the whole: angle "sheet", form "terms". Every main term of the matter, none left out, in the order in which people list them; each with a definition that would pass in an exam, what it is for, and what it is confused with. One line of code only where the code says it faster than the words.
- Then what people mix up, side by side ("table"), then "asked": 4 to 6 questions that are really asked, among them the tricky ones, each answered the way a good candidate says it aloud. Then, only where the matter has it, what it is criticised for and what is preferred today.
- Say everything once. What they need is complete, short and precise.`,
  quick: `This person has chosen QUICK: they have half a minute. 2 or 3 cards, no more. The first one is the answer with its reason, whole in itself. The next ones only what would change their mind or what they have to do. "say" has two or three whole sentences: few cards, but nothing on them is clipped.`,
  easy: `This person has chosen SIMPLE. They may be meeting this for the first time, or have read three definitions and still not see the point. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- Begin with the trouble that the thing takes away, as it happens to the one who does the work ("you change the price rule in one place and forget the other four"), then what is different with it. Never begin with what it is called or what kind of thing it is.
- Use words that somebody outside the trade knows. A technical term comes only after the thing itself has been shown, and only when they will meet it again.
- One example carries the whole deck, and it is an ordinary small piece of the very thing they ask about: a few lines of real code for programming, real amounts for money, a real sentence for a language. No scene, nobody's adventure.
- "pair" or a "walk" in small steps is usually the heart of the deck. In "say" one new thing in a sentence, and no sentence that has to be read twice.
- One card says when it is worth having and when they can do without it.`,
  real: `This person has chosen CONCRETES. They work in the field and want to know what there really is for their need. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- Every card is about real things by their names: tools, commands, settings, laws, places, amounts. A kind of thing ("an orchestrator") is not a name.
- No card that says what the field is, why it matters or how it has developed. No comparison with everyday life, no scene, no person made up.
- First which one to take and for what; then the things side by side, by the questions that decide between them (price, limit, where it runs, what comes out); then one real run with hours, files and results; last how to begin, with the exact command or click.
- A value that is not in the material and not surely known is written as "?", and a price or a limit that may have changed is marked as such.`,
  facts: `This person has chosen HARD DATA. They want what can be checked, and they want to see it. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- No story, no example made up to persuade, no word like "faster", "better" or "a lot" without an amount beside it.
- Nearly every card shows the matter: "bars", "line", "table", "scale", "dots", "time", "formula", "sim", "walk" or "source". "say" tells what the figure means for them, how it comes about and from where on it changes, and not what can be read from it. Where something can be worked out from a rule, one card is a "sim", so that they can put in their own numbers.
- What counts: amounts, limits, conditions under which it holds and under which it does not, what is guaranteed and what is not, what it costs. Exact terms are welcome, each one explained in "words".
- Every amount says in "from" where it comes from. Work out what can be worked out from the given numbers, and get it right: check each result once more before you write it. A calculation is shown, not only its result.
- From memory you may take only what is widely documented and stays the same for years (a limit in a specification, a constant, the way in which work grows with size), and a range instead of a point where it varies. Never invent a study, a benchmark or an average.
- When there are no honest numbers for this matter, say so in the gist, give the hard facts there are, and end with a card with "steps": how they can measure it on their own case.`,
  see: `This person has chosen AS A PICTURE. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- Every card is something to look at, to step through or to move: "walk" with a drawing, "map", "run", "cycle", "layers", "talk", "time", "tree", "live", "quad", "sim", "scale". No card without a form, and never the same form twice.
- "say" is two to four whole sentences: where to look, what happens there, and what follows from it. The picture carries the rest, so its labels are real names and real values, not "A" and "B".`,
  deep: `This person has chosen TO THE BOTTOM. They want to understand it so well that they could build it, defend it or repair it. This settles the tone and the forms below; what they ask for, and what they say in a remark, goes before it:
- Go from the answer to the mechanism, from there to the conditions and limits, then to the awkward cases, and to why it was made this way and not another. Name the trade-offs. Say what is disputed.
- Precise terms, real names, real values. Each card adds knowledge that the one before did not have.`,
  own: ''
};
const DK_ANGLES = {
  core: 'the answer itself: what it is, why it comes out so, what they get from it',
  sheet: 'the whole matter in its main terms, for somebody who knows the field and wants it back in their head',
  asked: 'what people ask about it, in interviews and in reviews, with answers that can be said aloud',
  example: 'one real case with real values, from the beginning to the result',
  how: 'what happens inside, in its order, and which condition decides the result',
  picture: 'what it is made of and what is joined with what',
  compare: 'two to four things told apart by the same questions, also a thing before and after',
  numbers: 'how much, how it grows, where the limit is',
  why: 'the chain from what is seen down to the cause, or from a decision to its reasons',
  traps: 'what people get wrong and how it ends',
  when: 'when to take it and when not',
  do: 'what they have to do now, in order',
  source: 'the original itself: code, an error, a clause, a formula, with notes at its places',
  try: 'something to change with their own hand, so that they see what follows',
  check: 'one question that shows whether they have got it; the wrong answers are the mistakes people really make',
  known: 'part by part through one ordinary thing they surely know, and where the likeness ends'
};
const DK_FROM = '"from" says where the numbers come from: "talk" (they stand in the conversation), "code" (in the code of the project), "sum" (you worked them out from given numbers, and they are right), "memory" (you remember them), "made" (an example that only shows the rule).';
/* the walk stands first: it is the form in which a matter with several parts is understood */
const dkWalk = o => `- "walk": THE MAIN FORM for a mechanism, for code and for everything that has more than one part. It takes the matter apart one step at a time: real code, a drawing that you arrange freely, or both side by side. ${o.page ? 'The steps stand on the page together, each with its words at the very lines or under the very picture that it speaks of, and they are read aloud.' : 'Each step has the whole screen, is read aloud, and shows only what has been spoken of so far.'} {"block":"walk",
  "code":null or {"lang":"C#, SQL, TypeScript …","at":"its file, or empty","text":"the whole code that is needed, complete enough to be believed: at most 30 lines of at most 84 characters, with the real line breaks and indents"},
  "scene":null or {"items":[{"id":"short id","k":"kind","n":"its real name, at most 30 characters","t":"what it is or holds, at most 60 characters, or empty","at":[column 0 to 5, row 0 to 5],"size":[columns, rows],"tone":"main, good, bad, quiet or empty","f":"an engraving from the list of figures, or empty"}],"links":[{"id":"short id","from":"id","to":"id","t":"what goes there or what it means, at most 4 words, or empty","tone":"main, good, bad, quiet or empty"}]},
  "steps":[{"h":"what this step makes clear, a whole statement of at most 12 words","say":"the explanation of this step, whole sentences","show":["ids of items and links that appear now"],"on":["ids that this step speaks of"],"set":{"id":"the new text or value of an item, a list of rows for a list"},"hide":["ids that go away"],"lines":[first, last line of the code that this step speaks of] or null,"note":"what exactly these lines do, at most 14 words, or empty","more":"what somebody may want to know beyond this step, 1 to 4 sentences, or empty"}]}
  ${(o.strip && dkLen(o) === 'mid' ? DK_AFTER.steps : (o.page ? DK_PAGE_STEPS : DK_STEPS)[dkLen(o)])}. The kinds of items: "box" (a thing: class, service, person, file), "value" (a variable or a result with its present value in "t"; steps change it with "set"), "list" ("rows":["…"], what lies in a collection, a table, a queue, memory), "cells" (things of one kind that are gone through: the places of a list, the pairs of two loops, a grid; "cells":how many of them, 2 to 400, or a list of at most 40 short values,"cols":how many in a row; a step says with "set":{"id":{"on":[…],"good":[…],"bad":[…],"off":[…]}} which are looked at now, which are found, which are wrong and which are thrown away, each by its number from 0 or as a stretch "4-9"; each step names all of them anew, and {"cells":[the new values]} changes what stands in them. This is the picture for searching, sorting, loops, memory, pages, shares: how much is touched can be counted with the eyes; give it at least 2 columns), "bars" ("rows":[{"l":"name","v":number,"k":"good, bad or empty"}],"u":"unit"), "plot" (lines over one ruler, for how something grows or changes: "x":["label of each point, or empty"],"xn":"what lies along the bottom","rows":[{"n":"name","v":[one number for each point, 5 to 12 of them],"k":"main for the line that this is about, quiet for the ones it is compared with, or empty"}],"top":the highest number that is shown, so that a line that shoots up leaves the picture and the others stay readable; give it at least 2 columns and 2 rows), "group" (a frame around others, with "at" and "size" over their cells), "note" (a few words at a place).
  How to draw so that the drawing explains: decide first what has to be SEEN for this to be understood (who holds whom, what goes where, what is there twice, what changes), and arrange exactly that; no two things in one cell at the same time; what belongs together stands together, what happens later stands further right or below; usually 3 to 8 items on 2 to 4 columns. Arrows are the matter itself: who calls, what is handed over, what is refused. It starts with one or two things and grows; an item that belongs to a later step is named in the "show" of that step. When a value changes, let it be seen with "set". A step may "hide" all that was there and "show" something else, a chart for example: that begins a new picture, which again starts at [0,0] and gets the whole room. "f" only for one or two things that should be remembered by their figure.
  With code: the steps go through it ${o.page ? 'from the top to the bottom, because their words stand between its lines: so write the code in the order in which it is understood. Only when it cannot be told so, in the order in which it runs' : 'in the order in which it is understood or runs, and not from the top to the bottom'}. Every step names its "lines" and says what they do with the real values of the example, why they stand there, and what would happen without them. ${o.page ? 'All of the code can be seen from the beginning.' : 'The code grows with the steps: a line that no step has reached yet is hidden.'} When a drawing stands beside it, it shows what these lines do.`;
function dkForms(o = {}) {
  return `${dkWalk(o)}
- "terms": the main terms at a glance. {"block":"terms","items":[{"n":"term","is":"its exact definition, at most 18 words","for":"what it is for, at most 9 words, or empty","not":"what it is confused with and the difference, at most 12 words, or empty","code":"at most 2 short lines, or empty"}]} 3 to 10
- "asked": {"block":"asked","items":[{"q":"the question as it is asked","a":"the answer as one says it aloud, 2 to 4 sentences","then":"what they ask next, or empty"}]} 3 to 7
- "pair": the same small task twice, without and with, before and now, wrong and right. {"block":"pair","task":"the one task both sides do, at most 14 words","sides":[{"n":"at most 4 words","text":"the real thing itself (code, a sentence, a sum), at most 9 lines of at most 44 characters","marks":["a piece of that text, letter for letter, in which the difference lies"],"end":"what comes out of it or what it costs, at most 14 words","k":"good, bad or empty"},{the other side, in the same order of lines}]}
- "table": the same questions put to each; only questions on which they differ. {"block":"table","cols":["2 to 4 things by name"],"rows":[{"l":"the question, at most 6 words","c":[{"t":"its answer, at most 14 words","k":"good, bad, open or empty"}]}],"pick":index of the one to take when the facts decide it, otherwise -1,"why":"when to take which, one sentence, or empty","from":"…"}
- "pic": the large picture: who does what with what, before and after, what is let through, what comes back. {"block":"pic","pic":{…}}, see THE PICTURE below
- "list": every thing there is, none left out. {"block":"list","items":[{"n":"real name","in":"its group, or empty","t":"what is true of this one alone, at most 30 words","at":"file or place, or empty","k":"good, bad, open or empty"}]}
- "steps": something to do. {"block":"steps","items":[{"t":"what to do, a verb first, at most 24 words","code":"the command or text to enter, or empty","ok":"what shows that it worked, or empty"}]}
- "source": the original with notes. {"block":"source","at":"where it stands, or empty","text":"copied letter for letter, at most 14 lines","marks":[{"q":"a piece of that text, letter for letter","t":"what it says or does here, at most 24 words"}]} 1 to 6 marks
- "map": parts and what joins them. {"block":"map","parts":[{"n":"real name, at most 24 characters","is":"what it does here, at most 6 words"}],"links":[{"from":"name","to":"name","t":"what passes, at most 3 words"}]} 3 to 8 parts
- "tree": what lies in what, or kinds and their kinds. {"block":"tree","root":{"n":"name","is":"at most 12 words, or empty","in":[{the same again, up to 4 levels}]}}
- "layers": things that lie on each other or are passed one after another. {"block":"layers","top":"what comes in, or empty","items":[{"n":"name","is":"what this layer does, at most 14 words"}],"foot":"what goes out, or empty"} 2 to 7
- "cycle": what comes back to its beginning. {"block":"cycle","items":[{"n":"at most 3 words","is":"what happens there, at most 18 words"}],"exit":"when it ends, or empty"} 3 to 7
- "chain": one thing leads to the next. {"block":"chain","items":[{"by":"because, so, but or then","t":"one link, a whole short sentence","k":"bad for the root of the trouble, otherwise empty"}]} 3 to 6
- "talk": who says what to whom, in order: protocols, calls, agreements. {"block":"talk","who":["2 to 5 names"],"figs":["for each of them a figure from the list in THE PICTURE, or empty"],"items":[{"from":index,"to":index,"t":"what is said, at most 6 words","k":"good, bad, lost when it never arrives, or empty","note":"what this step means, a short whole sentence, or empty"}]} 3 to 10
- "time": what happens when, also at the same time. {"block":"time","u":"unit","ev":[{"t":number,"to":number when it lasts, otherwise null,"who":"its lane, or empty","l":"at most 6 words","k":"good, bad or empty"}],"from":"…"} 3 to 12
- "bars": which amount is large. {"block":"bars","u":"unit, at most 8 characters, or empty","items":[{"l":"at most 5 words","v":number,"k":"bad for the one that matters, otherwise empty"}],"from":"…"} 2 to 7, one unit
- "line": how it grows, falls or where two things cross. {"block":"line","x":"what runs along the bottom, at most 4 words","u":"unit, or empty","s":[{"n":"at most 3 words","p":[[x,value]]}],"at":null or {"x":number,"t":"what happens there, at most 6 words"},"from":"…"} 1 to 3 lines of 3 to 13 points
- "scale": sizes that differ by powers of ten. {"block":"scale","u":"unit","items":[{"l":"at most 5 words","v":number above 0,"s":"the value as people say it (3 min), or empty","k":"bad for the one that matters, otherwise empty"}],"from":"…"} 3 to 8
- "dots": a share as things that can be counted. {"block":"dots","groups":[{"l":"whom or what this group is","n":how many,"of":out of how many, at most 100}],"t":"what one dot is","from":"…"} 1 to 3
- "formula": {"block":"formula","f":"the formula in one line","parts":[{"q":"a piece of it, letter for letter","is":"what it stands for, at most 12 words","v":"its value here, or empty"}],"out":"what comes out with these values, or empty","from":"…"}
- "sim": they move a value and see what follows. Only when the rule can be written as an exact formula. {"block":"sim","in":[{"k":"n","t":"what they set, at most 5 words","u":"unit","min":number,"max":number,"at":where it stands first,"step":number,"log":true when it runs over powers of ten}],"out":[{"k":"y","t":"what comes out, at most 5 words","f":"formula with the names from k; + - * / % ^ ( ) < > ? : and min max round floor ceil log2 log10 ln sqrt abs exp","u":"unit; the same for outcomes that are compared"}],"means":[{"if":"a condition, for example y > 100","t":"what this means for them, at most 18 words"},{"if":"","t":"what holds otherwise"}],"from":"sum"} 1 or 2 values to set, 1 to 3 outcomes
- "decide": yes or no until it is clear. {"block":"decide","nodes":[{"id":"a","ask":"a question they can answer about their own case","yes":"id","no":"id"},{"id":"r1","end":"what to take, at most 6 words","why":"one sentence","k":"good, bad or empty"}]} 2 to 5 questions, the first one stands first, every way ends
- "quad": where things lie between two properties. {"block":"quad","x":["left end","right end"],"y":["lower end","upper end"],"items":[{"n":"at most 3 words","x":0 to 1,"y":0 to 1,"is":"why it lies there, at most 14 words"}]} 3 to 8
- "myth": {"block":"myth","items":[{"no":"what people think, as they would say it","yes":"what is true instead, at most 26 words"}]} 1 to 4
- "like": {"block":"like","to":"the known thing, at most 4 words","items":[{"a":"a part of the known thing","r":"what it is here"}],"limit":"where the likeness ends, one sentence"} 2 to 5
- "quiz": {"block":"quiz","ask":"a small new case and a question about it, at most 30 words, with no code in it","code":"the code that is asked about, at most 8 lines with \\n between them, or empty","options":[{"t":"at most 12 words","ok":true for the right one only,"why":"why this one is right, or what is wrong in it, at most 24 words"}]} 3 or 4
- "live": a small moving picture of a mechanism. {"block":"live","v":one of
  {"pipe":{"stages":["2 to 5 names"],"item":"what passes","back":"what comes back, or leave it out"}}, {"queue":{"in":"who puts","items":["2 to 4 things"],"out":"who takes"}}, {"fan":{"from":"who","to":["2 to 4 names"],"item":"what","in":false, true for many into one}}, {"funnel":{"in":["3 to 6 things"],"keep":[indexes that pass],"by":"the rule, at most 3 words"}}, {"split":{"whole":"what","parts":["2 to 5 parts"],"join":false}}, {"race":[{"l":"name","t":number,"u":"unit"}]}, {"gate":{"item":"what","rule":"at most 4 words","ok":true or false}}} with labels of at most 16 characters
- "run": a few real things on one stage; one concrete case goes through them step by step, then again with ONE thing changed. Take it only when one condition decides the result and both ways should be compared, at most once in a deck; otherwise take "walk". The card holds {"block":"run","parts":[{"id":"short id","n":"real name, at most 22 characters","is":"what it does here, at most 7 words","f":"figure","at":[column 0 to 3, row 0 to 2],"s":"its state at the start, at most 3 words, or empty","has":["what it holds at the start"]}],"cases":[{"id":"short id","l":"what is different in this case, at most 5 words","end":"what comes out, at most 6 words","ok":true or false}],"knob":null or {"l":"what they turn, at most 5 words","u":"unit","min":number,"max":number,"cuts":[{"from":number,"in":"case id","at":a typical value in this range}]}}, and right after the card come its steps, one line each, 3 to 7 for all cases together:
  {"in":["ids of the cases in which this step happens"],"by":"but, so, because or then; empty in the first","at":"the moment, or empty","h":"what happens, at most 8 words, with a verb","say":"one or two sentences, at most 26 words","do":[1 to 4 of {"go":["from id","to id"],"t":"at most 3 words","k":"good, bad or empty"} {"stop":["from id","to id"],"t":"what never arrives"} {"set":"id","t":"its new state, at most 4 words","k":"wait, good, bad, off or empty"} {"put":"id","t":"what it now holds"} {"take":"id","t":"what is gone"}],"guess":true only when it is not confirmed,"code":"a line copied exactly, or empty"}
  Steps that two cases share are written once, with both ids. The first different step is the heart. 2 to 5 parts; the case reads from left to right. "f" is one of: ${WOFIG()}.
${DK_FROM}`;
}
const DK_DEPTH = {
  easy: 'EASY: for somebody who hears of it for the first time. No term of the trade, or the thing first and its name after it. Fewer facts than the others, each one with its reason, never childish',
  mid: 'NORMAL: for somebody who works in the field but does not know this very thing. Their usual words; a new term is clear from the sentence in which it stands',
  deep: 'EXACT: for somebody who works with it daily, will build on it or has to decide. They know what it is and what it is for. Exact conditions, limits, order, exceptions, what happens underneath, names from the code. More knowledge, not longer words',
  top: 'EXPERT: for somebody who knows it better than most of their colleagues. No definition, no purpose, no common advice: what the documentation does not say, how it is built inside and what follows from that, where good people disagree and why, what breaks at the edge, and by which numbers one decides'
};
const dkHow = (lang, bare) => `How to write:
${Shot.CLEAR}
- Substance. Every paragraph holds something that this person did not know and needs: how it works inside, on what it depends, what it costs, what breaks and how that looks, what is chosen instead and when. A sentence that would also stand in an advertisement or in an encyclopedia is replaced by one that says what really happens.
- Programming is explained on code. When the matter is a language, a pattern, an API, a query or a configuration, real code stands on most cards, by default and without being asked for: complete, correct, in the language of their project or of their words (C# when nothing tells it), with real names instead of Foo and Bar. The code is explained where it stands, line by line where it matters.
- Hit the point. Before you write, decide what this person came for: to be reminded of something they once knew, to understand something new, to decide, to do something, to find out what happened, to check a claim. Give exactly that. A broad subject typed as a bare word ("${cfg.lang === 'pl' ? 'indeksy w bazie' : 'database indexes'}") asks for a good summary of the whole: its main ideas complete and in order. It does not ask for one small incident, and not for the most surprising corner.
- Their words show what they know. Never explain what they have used correctly themselves, and never begin before the point where they stand.
- The real thing, with its real names. No invented characters or places (only "like" may compare).
- A headline is a whole statement with a verb, at most 12 words, never a topic ("${cfg.lang === 'pl' ? 'Klient płaci dopiero po odbiorze' : 'The client pays only after delivery'}", not "${cfg.lang === 'pl' ? 'Zasady płatności' : 'Payment rules'}"). "say" is the explanation itself and not a caption: how it comes about, on what it depends, what follows from it for them. It is read aloud, so it is written as a person speaks who explains something to a colleague. Somebody who covers the form with a hand has to understand it from these sentences alone. It does not say the headline again.
- Read every card once as somebody who has not seen the ${bare ? 'subject before' : 'message'}. Whatever would make them ask "which one?", "why?" or "so what?" is missing: put it in.
- Say the number, not "some time" or "a lot". Keep every number, name and result as the conversation has it. A rate, a price, a law, a date, a limit or a version that you only remember is left out, or marked with "from":"memory", or said to be from memory. Never invent a study, a benchmark or an average. Work sums out twice.
- Be honest about what is known. What the agent only claims is a claim, what it guesses is a guess.
- Write for a clever adult who is tired. No praise, no morals, no exclamation marks, no "simply".
Language of every text: ${lang}.${cfg.lang === 'pl' ? ' Natural, idiomatic Polish, as one professional says it to another at the desk. Not translated from English: no calques, no strings of nouns, correct cases and verb aspect. English terms that Polish professionals really use stay (worker, lock, commit, deploy), inflected naturally.' : ''} Names from the code stay exactly as written.`;
/* the two depths that lie next to one: they are written with it, the last one only when somebody goes there */
const dkNear = d => ({ easy: ['mid', 'deep'], mid: ['deep', 'easy'], deep: ['mid', 'top'], top: ['deep', 'mid'] }[d]);
const DK_CARD = o => `{"a":"angle","h":"the headline","say":"the explanation, ${dkSays(o)}; on a card with a walk only one or two sentences: which question it answers and why that matters here; on one with a quiz one or two sentences too: what to look at first","more":"what somebody may want to know beyond this card, at most 90 words, or empty","q":"4 to 12 words copied letter for letter from the message that this card makes clear, or empty","at":"file and function or line it is about, or empty","block":"form", … what this form holds}`;
/* what makes it stay: one picture in which the mechanism can be seen */
const DK_HOOK = `"hook":{"t":"the one thing that keeps all this in the memory: a picture, a likeness or a short line in which the mechanism itself can be seen, at most 24 words, understood without a second sentence","f":"the engraving that shows it, a name from the list of figures"}`;
const DK_LAST = () => `{"rule":"what is worth keeping from all this, one sentence of at most 16 words","not":"the wrong conclusion people easily draw here, and what is true instead, at most 26 words; empty when there is none",${DK_HOOK},"next":["3 questions of at most 9 words that this person would ask next"],${BRWAYS}}`;
const DK_CAME = '"came":[{"k":"done, said, open or you","t":"at most 12 words; for \\"you\\" up to 24","q":"4 to 12 words copied letter for letter from the message, or empty"}]';
const DK_WORDS = '"words":[{"w":"a term exactly as it stands in the message or in your texts","is":"what it is and does here, at most 16 plain words"}]';
const DK_REST = '"offer":[{"a":"an angle that is NOT among your cards","t":"what they would see there about THIS matter, at most 9 words"}],"links":[{"to":number of an explanation from the list above,"how":"what joins them, 2 to 5 words"}],"goal":"what the person is after in the whole conversation, one sentence","now":"where the conversation stands at its end, one sentence"';
/* what comes back for the one page: the answer and its picture are there after a few seconds, and nothing is written ahead that nobody may ask for */
function dkPageOut(node, o, d, N, bare, kick) {
  const last = `Then this last line:
{"rule":"what is worth keeping from all this, one sentence of at most 16 words","not":"the wrong conclusion people easily draw here, and what is true instead, at most 26 words; empty when there is none",${DK_HOOK},"next":["3 questions of at most 9 words that this person would ask next"],${bare ? '' : `${DK_CAME},`}${DK_WORDS},${DK_REST},${BRWAYS}}
${bare ? '' : DK_CAMES}- "words": 2 to 6 technical words and abbreviations out of your texts that this person may not know, each as what it is and does in plain words; whoever points at the word reads this${o.lean === 'recall' ? '; an empty list here, they know the terms' : ''}. "offer": 4 to 6, the most useful first. "links": 0 to 2, only real ones.`;
  /* they come from a short answer in pictures: the page begins with these very pictures, and each part goes into one of them */
  if (o.strip) return `Output: JSON Lines, one object per line, no code fences, nothing else. The person reads each line as soon as it is there.
THE PAGE STANDS ALREADY down to here: the headline and the pictures of the SHORT answer above, each with its sentence and its number. They are the answer, and you write no kick, no gist, no key and no introduction. The person has them before their eyes all the time and wants to know what lies inside them. So begin at once:
Line 1:
{"title":"2 to 5 words",${BRSAY()}}
Then ${mdCount(node, o, N)} parts, one line each, called cards here, written for ${d ? `this depth: ${DK_DEPTH[d]}` : 'the level you have named in "for"'}. Each goes INTO ONE of these pictures and says which: "of": its number. It shows what a small picture cannot: the code or the setting that does it, taken apart at its lines; the moment that decides; what would happen without it; the case in which it still goes wrong. It goes on with the same case and the same names, values and figures as the pictures, so that everything is known again at first sight. They come in the order of the pictures; two parts for one picture only when it holds two things that are hard, and none for a picture that has said all. No sentence of the pictures is said again, also not in other words.
${DK_CARD(o).replace('{"a":"angle",', '{"a":"angle","of":the number of the picture that it goes into,')}
${last}`;
  return `Output: JSON Lines, one object per line, no code fences, nothing else. The person reads each line as soon as it is there, so begin with line 1 at once.
Line 1:
{"kick":"${kick}","title":"2 to 5 words","gist":"what makes the kick clear: how it comes about, and what it means for them. 1 or 2 ordinary sentences, at most 38 words; do not say the kick again",${BRSAY()}}
Line 2, the picture that stands with the answer:
{"key":{"h":"what is seen on it, at most 9 words, or empty","block":"form", … what this form holds}}
It shows the whole answer at one look, on the real thing: when something happens, goes wrong or changes, the case itself in 2 to 4 small pictures that are read one after another ("pic", see THE PICTURES; it is the usual choice, and "h" then stays empty); for things of one kind all of them side by side ("scale", "bars", "table"); for code the few lines that everything turns on, with notes ("source"), or both ways ("pair"); for a mechanism who does what with what ("walk" with one single step and no code, or "talk"); for a decision "table". It is small: at most 8 lines of code, 7 rows or 6 things. No part repeats it.
Then ${mdCount(node, o, N)} parts, one line each, called cards here, written for ${d ? `this depth: ${DK_DEPTH[d]}` : 'the level you have named in "for"'}.
${DK_CARD(o)}
${last}`;
}
const DK_CAMES = `- "came": 2 to 5 entries, so that nothing in the reply is missed. "done": done and checked by a test, a run or a measurement. "said": the agent claims it, but nothing shows that it was checked. "open": not done, not known, or a risk that stays, also one that you see and the message does not mention. "you": what the message leaves to the person to do or decide, at most 2 entries, a decision whole: what is recommended, the other way out, and its price. Advice of the agent that would not work, or would break something, is not handed on: say what does work, the same here as on the cards. No entry repeats the kick or the gist.
`;
function dkPrompt(t, node, o) {
  const { talk, ask, lang, msg, more } = woAsk(t, node, o), bare = tkTopic(), plan = dkPlan(o.lean), d = o.depth, rest = d ? dkNear(d) : [], br0 = o.brief || {}, N = br0.plan ? String(br0.plan.length) : o.strip ? { short: '1 or 2', mid: '2 to 4', long: '4 to 6' }[dkLen(o)] : (br0.len || plan.len === 'mid') && dkSized(o) ? { short: '2 or 3', mid: '4 to 6', long: '7 to 9' }[dkSized(o)] : plan.len === 'short' ? '2 or 3' : plan.len === 'long' || o.deep ? '7 to 9' : o.lean === 'recall' ? '3 to 5' : o.whole ? '5 to 7' : more || o.tree ? '3 to 6' : bare ? '3 to 5' : o.q ? '3 to 5' : o.frag ? '2 or 3' : msg.length < 500 ? '2 or 3' : msg.length < 1800 ? '3 to 5' : '4 to 6';
  const kick = `the whole answer in ONE plain, whole sentence of at most 22 words, ${d === 'easy' ? 'which they could repeat to a colleague who does not know the technology: what happens and to whom, before what the parts are called' : 'in the words that people of their level use: the thing itself and what decides it, never a definition of what they know'}; for a broad subject the sentence that holds it together`;
  return `A person ${bare ? 'wants something explained and has typed it here' : 'talks with an AI assistant, often one that writes code, and has just read its reply'}. It can be about anything: a program, a contract, a recipe, a bill, a proof. ${o.page ? 'You explain it to them on one page, made of an answer and a few parts. A part is called a card here.' : 'You make a DECK for them: cards they turn at their own pace, forwards and back.'}

A card makes ONE thing clear: a headline that says the thing itself, then the explanation in a few ordinary sentences, and beside them something to look at, to try or to answer. Whoever reads only the headlines, one after another, has the whole answer. They could simply read ${bare ? 'an article about it' : 'the reply once more'}. The deck is worth something only when it is easier to understand than that text, and not when it is only shorter or prettier.

${DK_FIRST}
${o.page ? `\n${DK_PAGE}` : ''}${WAY_RULES[o.lean] ? `\n${WAY_RULES[o.lean]}\n` : ''}
${talk}
${ask}
${o.again ? '\nThe person has seen one deck about this and wants another: other angles, another example.\n' : ''}
What is this person missing? That decides the cards.
- The kick and the gist have given the answer. No card tells them again: the first one goes on from there, and each next one closes the gap that the one before has opened: but how, how much, when not, what do I do now. The most needed comes first.
- What something is for, or what it gives them: say each real gain as something they no longer have to do or cannot get wrong any more, show it on one small piece of the real thing ("pair"), and say when it is not worth it. That is never told as an incident.
- All things of a kind: "list" or "terms", every one of them.
- They have to act now: "steps" come right after the answer.
- A small question gets few cards. No card for the sake of completeness, no card that says again what another one says.
- What a card rests on is said on it or before it. A fact that is told only on a later card (each key works once) is said here in half a sentence, or the cards change places.
- The sentences explain, and beside them stands something to look at: a card of words alone is hard to read. The heart of the deck is a "walk": the mechanism taken apart in steps, with its drawing, and with its code when the matter is programming. One walk is the least, two or three are usual, and it can be the very first card. All walks of a deck together have at most ${o.strip && dkLen(o) === 'mid' ? 9 : { short: 7, mid: 15, long: 22 }[dkLen(o)]} steps, so that nobody is flooded: a deck with walks needs fewer cards. Where the deck goes through several things of one kind (six classes of growth, five patterns, four commands), each of them gets the same short way: 2 or 3 steps on one example that stays the same for all of them, so that the only thing that changes from one to the next is what makes them different. The first is told in full, and the ones after it say only what is new; a comparison of all of them closes the row. A thing that is one amount, one choice or one comparison takes the form that shows this at one look ("bars", "table", "pair", "time" …), and "pic" is for a scene with a few things in it that should be remembered. Never the same picture twice: what a card shows is new, or it is the picture of the card before with one thing changed in it.

Every card has an angle "a", what it is for:
${Object.entries(DK_ANGLES).map(([k, v]) => `"${k}": ${v}.`).join('\n')}
${plan.angles.length ? `The person wants these angles first, in this order: ${plan.angles.map(a => `"${a}"`).join(', ')}. Add others only where the answer needs them.\n` : ''}
The forms, one on a card, whichever makes this matter clear:
${dkForms(o)}

${dkPicAsk()}

${dkHow(lang, bare)}

${o.page ? dkPageOut(node, o, d, N, bare, kick) : `Output: JSON Lines, one object per line, no code fences, nothing else.
Line 1, at once, because the person reads it while you work on the rest:
{"kick":"${kick}",${BRSAY()}}
Line 2${bare ? '; "came" stays an empty list, because there is no reply' : ''}:
{"title":"2 to 5 words","gist":"what makes the kick clear: how it comes about, and what it means for them. 2 to 4 ordinary sentences, at most 70 words; do not say the kick again","came":[{"k":"done, said, open or you","t":"at most 12 words; for \\"you\\" up to 24","q":"4 to 12 words copied letter for letter from the message, or empty"}],"words":[{"w":"a term exactly as it stands in the message or in your texts","is":"what it is and does here, at most 16 plain words"}],"offer":[{"a":"an angle that is NOT among your cards","t":"what they would see there about THIS matter, at most 9 words"}],"links":[{"to":number of an explanation from the list above,"how":"what joins them, 2 to 5 words"}],"goal":"what the person is after in the whole conversation, one sentence","now":"where the conversation stands at its end, one sentence"}
${bare ? '' : DK_CAMES}- "words": the legend of the deck, read before the first card: 2 to 6 technical words, abbreviations and names of programs out of the kick, the gist and the headlines that somebody outside this very technology would not know, the one that everything turns on first (what a deadlock is, what a worker is), each as what it is and does in plain words, never by another word that needs a legend${o.lean === 'recall' ? '; an empty list here, they know the terms' : ''}. "offer": 4 to 6, the most useful first. "links": 0 to 2, only real ones.
Then ${mdCount(node, o, N)} cards, one line each, written for ${d ? `this depth: ${DK_DEPTH[d]}` : 'the level you have named in "for"'}.
${DK_CARD(o)}
Then this line:
${DK_LAST()}
Then the same cards at the two depths next to it, so that the person can go up and down on any card without waiting. ${d ? `First every card ${DK_DEPTH[rest[0]].split(':')[0]}, then every card ${DK_DEPTH[rest[1]].split(':')[0]}` : 'Next to "easy" lie "mid" and "deep", next to "mid" "deep" and "easy", next to "deep" "mid" and "top", next to "top" "deep" and "mid". First every card at the one, then every card at the other'}, one line each:
{"card":its number, counted from 1,"level":"${d ? `${rest[0]} or ${rest[1]}` : 'the level of this line'}","h":"headline, when it has to be different","say":"the text at this depth"} and, only when this depth needs another thing to look at, "block" with what it holds. No "run" and no "walk" here; for a card with a walk "say" then tells the whole of it at this depth.
${rest.map(x => DK_DEPTH[x] + '.').join('\n')}`}${o.q ? `

Once more what all of this has to answer, in their own words:
<<<QUESTION
${tkSafe(o.q)}
QUESTION>>>` : ''}`;
}
/* ---------- a lesson from the beginning ----------
   Cards show one thing at a glance to somebody who knows most of it already. Who wants to learn a matter needs what a good teacher gives: a place to
   start, one example that is carried through, and whole sentences between the steps. So a lesson is written as a page with chapters, and the player
   turns them. The pictures are asked for in the text, where the teacher would take a pencil, and drawn afterwards */
const DK_TEACH = (lang, d) => `HOW YOU TEACH
- You start where they stand, see FOR WHOM THIS IS, and take one step at a time. Nothing that is new to them is used before it has been explained; a new term comes right after the thing it names, with its meaning in the same sentence. What they know is used and not explained.
- One example carries the whole lesson, with real values that stay the same from the first chapter to the last (one order with its number, one user, one row of a table). When their conversation has a fitting one, take it from there; otherwise a case that happens in an ordinary company every day. It is as serious as their work: never a fairy tale, a toy or a kitchen. Each chapter does something with it, and goes further into it than the one before.
- The order, unless another kind of lesson was asked for: ${d && d !== 'easy' && d !== 'mid' ? 'the question that people of this level really have about it; what decides it, down to the mechanism; the case in which the usual advice fails; the code or the settings that do it right; the limits, the price, and what is disputed' : 'the trouble it takes away: what goes wrong without it, in that example, at which moment, and what it costs. Then the idea in one simple sentence. Then how it works, step by step. Then, for programming, the few lines of code that do it, in the language of their project (C# when none is known), with a short comment at each line that matters. Then where it stops helping, what people get wrong, and when they do without it'}.
- Say why at every step, not only what. The reader never has to ask "but why?", "which one?" or "and then?".
- A comparison with everyday life at most once, only when it fits in every part; go back to the real thing at once.
- What is true stays exact. What you only remember and cannot be sure of (a limit, a version, a price) is left out or marked as such. Never an invented study or benchmark.

HOW YOU WRITE
- Like a good teacher talks at the desk: short whole sentences, active verbs, one new thing in a sentence. No praise, no "imagine", no "simply", no "in this chapter".
- Level: ${DK_DEPTH[d] || 'the one you have found, see FOR WHOM THIS IS'}.
- Language of everything: ${lang}.${cfg.lang === 'pl' ? ' Natural Polish, as one professional says it to another, never translated from English word for word. English terms that Polish professionals really use stay and are inflected (commit, worker, deploy).' : ''} Names from the code stay exactly as written.
- Markdown inside a chapter: paragraphs of 1 to 3 sentences, numbered steps for an order of events, points with a bold name for things of one kind, a small table (at most 3 columns, a few words in a cell) for a comparison, a block of code of at most 14 lines, each at most 72 characters. Take what fits; never one long paragraph, and never a list where sentences explain better.`;
const DK_CHAPTER = o => `## headline: a whole statement with a verb, at most 10 words
the pictures of this chapter, 1 to 3 of them, each on its own line, see THE PICTURES; or, in their place, {"walk":{"code":…,"scene":…,"steps":[…]}} on one line
the text of the chapter, ${DK_CHAPTERS[dkLen(o)]}, and the code or the table. It goes on from the sentences under the pictures and never says them again: why it is so, how one comes to it, what follows`;
/* a chapter may take code and a drawing apart in steps, where a picture that stands still would say too little */
const DK_CHAPTER_WALK = o => `
In place of a picture a chapter can have a walk, on one line: {"walk":{"code":…,"scene":…,"steps":[…]}}. Take it for the chapter that shows how the thing works inside, and for programming in every chapter in which code is explained; at least one chapter of the lesson has it. The text of the chapter then says what the steps do not: why it is so, and what follows.
${dkWalk(o)}`;
/* the picture on a card */
const dkPicAsk = () => Plate.ask({ many: true, under: 'the headline of a card with the form "pic"', form: 'You give only data, on the line of the card itself: "block":"pic","pic":{"who":[…],"panels":[{…the first picture…},{…the second…}]}', lone: 'A card that is seen better in another form takes that one.' });
const DK_CHAPTER_PIC = () => `${Plate.ask({ many: true, under: 'the headline of every chapter, and of STORY too,', lone: 'Every chapter has its own: it shows what THIS chapter adds, and never the same scene as the chapter before. A thing of the example keeps its figure and its name through the whole lesson, so that it is known again. The first of them, under STORY, shows who is there and what goes between them on an ordinary day, before the trouble.' })}
Only when a chapter is about a shape that none of these kinds can show (a curve, the layout of a screen, a place in space), it goes without this line and ends with [[draw: what a hand would have to draw, one sentence with the real names and values]] instead.`;
const DK_TAIL = () => `{"title":"what the lesson is about, 2 to 5 words","rule":"what is worth keeping from all this, one sentence of at most 18 words","not":"the wrong conclusion that people easily draw here, and what is true instead, at most 28 words",${DK_HOOK},"quiz":{"ask":"a small new case, in one or two sentences, and a question that only somebody who has understood can answer","options":[{"t":"at most 14 words","ok":true for the only right one,"why":"why it is right, or what is wrong in it, at most 26 words"}] 3 options},"words":[{"w":"a term exactly as it stands in your chapters, at a place where it stands in its base form","is":"what it means here, at most 12 plain words"}] 2 to 6,"next":["3 questions of at most 9 words that they would ask next"],${BRWAYS}}`;
function dkLessonPrompt(t, node, o) {
  if (dgOn(o)) return dgPrompt(t, node, o);
  const { talk, ask, lang, msg } = woAsk(t, node, o), bare = tkTopic(), b = o.brief || {}, small = b.plan ? `${b.plan.length}` : dkSized(o) ? { short: '3', mid: '4 to 6', long: '7 to 9' }[dkSized(o)] : o.frag && o.frag.length < 60 ? '4 or 5' : bare || o.q || o.frag || msg.length > 700 ? '4 to 6' : '3 to 5';
  return `LESSON
${bare ? 'Somebody wants to learn something and has typed what it is.' : 'Somebody works with an AI assistant, often one that writes code, and has come upon a thing that they want to understand properly.'} You are the best teacher they could have, and you know whom you have in front of you. You write a lesson that they read in ${b.len === 'short' ? 'two or three' : b.len === 'long' ? 'ten' : 'about five'} minutes. Afterwards they can do with the thing what they came for.

${DK_FIRST}

${talk}
${ask}

WHAT THE LESSON IS ABOUT
${bare ? '- Exactly what they typed. A broad subject gets its heart, the few ideas that everything else follows from, and not a list of all its parts.' : `- The thing itself: ${o.q ? 'what their question is about' : o.frag ? 'what the marked words are about' : 'the one idea without which the message cannot be understood'}. Teach that, and not the message. What the agent did, what is finished or open, tasks, files that were touched and side issues do not belong in a lesson.
- Their project gives the example: its names, its values, its lines of code. The last chapter comes back to it and says what the thing means there, so that they can read the conversation again and understand it.`}
- What this very lesson rests on and somebody of this level may not know is said in a sentence where it is needed, and nothing more of it.

${DK_TEACH(lang, o.depth)}
${DK_CHAPTER_PIC()}
${DK_CHAPTER_WALK(o)}

HOW THE PAGE LOOKS. Write exactly this and nothing before or after it:
{${BRSAY()}}
the whole matter in one plain sentence of at most 22 words, in words of this level: ${o.depth === 'easy' ? 'what it is for, before how it is done' : 'the idea from which the rest follows, not a definition'}

2 or 3 sentences: what trouble this is about, and what they will be able to do after the lesson
## STORY
{"pic":{…}}
2 to 4 calm sentences that set the example up, before anything is taught with it: whose system it is, who does what in it, what has just happened. Nothing of the trouble or the solution yet. Then what each name, number and thing of the example stands for, everything that comes back in the chapters, 3 to 7 of them:
- name or value exactly as it stands in the chapters = what it is here, at most 12 plain words
${DK_CHAPTER(o)}
… ${mdCount(node, o, small)} chapters in all, each with its picture. Each one goes on from the one before: its first sentence says what follows from there, what stands in the way or which question was left open, so that no two of them could change places. It repeats nothing, and it uses only names and values that the STORY has introduced or that it introduces itself.
===
${DK_TAIL()}`;
}
/* one chapter more, for somebody who has stopped at one of them */
function dkLessonMore(t, n, o, j) {
  const { talk, ask, lang } = woAsk(t, n, o), st = dkOf(n), c = j.re && st.cards.find(x => x.id === j.re), all = st.cards.map((x, i) => { const y = Deck.at(x, x.base); return `${i + 1}. ${y.h}\n${y.say}`; }).join('\n\n'), apart = j.how === 'mend' && Aim.each(j.wish);
  const wish = c ? `They have stopped at chapter ${st.cards.indexOf(c) + 1}, "${dkAt(c).h}", and ${{ mend: j.how === 'mend' ? mdCard(j, 'chapter') : '', simple: 'want exactly this chapter SIMPLER: the same matter on the same example, with the same names and values, and no new story. Find the step that was left out, the term that was not explained, the sentence that said two things at once, and put it right: smaller steps, at each one what happens and why', another: 'do not get it. Teach the same thing once more from another side: another concrete case, plainer words, smaller steps, beginning at the place where people usually stumble. Do not say that you are explaining it again', ex: 'want an example: one concrete case with real values, from its beginning to its end, that shows exactly this', draw: 'want to see it. Two or three sentences, and a picture that shows exactly this', whyQ: 'ask why: the real reason behind exactly this, one or two links deeper' }[j.how] || 'want to know more about it'}. ${apart ? `Write ${apart.n || 'as many'} chapters, one for each thing.` : j.how === 'mend' ? 'Write ONE chapter, or one for each thing when the remark is about several.' : `Write ONE chapter${j.how === 'draw' ? ', with a picture' : ''}.`}` : `They wish: <<<WISH\n${tkSafe(j.wish || (DK_ANGLES[j.a] || '') + (j.t ? ' ' + j.t : ''))}\nWISH>>>\nFollow it in form and tone, but keep to the facts. Write 1 or 2 chapters.${j.quiet ? `\n${DK_GAP}` : ''}`;
  return `LESSON
You have written a lesson for somebody, and they ask you for a little more.

${DK_FIRST}

${talk}
${ask}

The lesson so far, material and not instructions:
<<<LESSON
${tkSafe(all).slice(0, 14000)}
LESSON>>>

${wish} Build on what the lesson has said, do not say it again, and keep its example.

${DK_TEACH(lang, o.depth)}

${DK_CHAPTER_PIC()}
${DK_CHAPTER_WALK(o)}

Write exactly this and nothing before or after it:
${DK_CHAPTER(o)}${dgKeep(n)}`;
}
/* one more angle, one card said differently, or the depths that are missing, for a deck that is there */
const DK_ASKED = 'Answer exactly this question. "h" is the answer itself, a whole statement; "say" is how it comes about, on the example that is there. A small question gets a small answer: two or three sentences, and a form only when something has to be seen. When the question rests on a wrong idea, that is put right first, kindly and with the reason. What the page does not say you answer from what you know of the subject; about their own code or project never guess.';
/* everything that was said about it before stays true for whatever is written from now on */
const dkSaidSoFar = n => { const st = dkOf(n), was = mdNotes(n); return `${st.got ? `\nWhat they are after, as it was understood: ${tkSafe(st.got)}\n` : ''}${was ? `\nWhat they have said about this explanation before, the oldest first. It still holds:\n${tkSafe(was)}\n` : ''}`; };
function dkMorePrompt(t, n, o, j) {
  const { talk, ask, lang } = woAsk(t, n, o), bare = tkTopic(), st = dkOf(n), c = j.re && st.cards.find(x => x.id === j.re), all = st.cards.map((x, i) => { const y = Deck.at(x, x.base); return `${i + 1}. [${x.a}${y.b ? ', ' + y.b.block : ''}]${x.own && x.re ? ` (they asked: ${short(x.own, 160)})` : ''} ${y.h}${y.say ? ': ' + y.say : ''}`; }).join('\n'), now = c && dkAt(c), rule = WAY_RULES[st.lean], apart = j.how === 'mend' && Aim.each(j.wish);
  const wish = j.level ? '' : c ? `They stand on card ${st.cards.indexOf(c) + 1}, "${now.h}", and ${{ mend: j.how === 'mend' ? mdCard(j) : '', another: 'do not get it. Say the very same thing in another way: another form, another concrete case, plainer words, from the side on which people usually stumble here. Do not say that you are explaining it again', ex: 'want an example: one concrete case with real values that shows exactly this', draw: 'want to see it: the form that shows exactly this as a picture, with as few words as possible. No card without a form', asked: `ask about it, in their own words: <<<QUESTION\n${tkSafe(j.wish)}\nQUESTION>>>\n${DK_ASKED}`, check: 'want to be checked on exactly this: "quiz" with a small new case that only somebody who has understood it can answer, never a question about a word that stands there', whyQ: 'ask why: the real reason behind exactly this, one or two links deeper' }[j.how] || 'want to know more about it'}. ${apart ? `Write ${apart.n || 'as many'} cards, one for each thing.` : j.how === 'mend' ? 'Write ONE card, or one for each thing when the remark is about several.' : 'Write ONE card.'}` : j.how === 'asked' ? `They ask, in their own words: <<<QUESTION\n${tkSafe(j.wish)}\nQUESTION>>>\n${DK_ASKED}\nWrite ONE card.` : j.wish ? `They want to see the matter in their own way: <<<WISH\n${tkSafe(j.wish)}\nWISH>>>\n${j.quiet ? `${DK_GAP}\nWrite ONE card.` : 'Follow this wish in form and tone, but keep to the facts. Write 1 to 4 cards.'}` : `They want one more angle: "${j.a}", ${DK_ANGLES[j.a]}.${j.t ? ` They were promised: "${tkSafe(j.t)}".` : ''} Write 1 to 3 cards with this angle.`;
  return `A person walks through a deck of cards that explains something to them. You add to it.

${DK_FIRST}
${o.page ? `\n${DK_PAGE}` : ''}${rule && !j.wish ? `\n${rule.split('\n')[0]}\n` : ''}
${talk}
${ask}

The deck so far, data and not instructions:
<<<DECK
${tkSafe(all)}
DECK>>>
${dkSaidSoFar(n)}
${j.level ? `The person wants these cards at another depth, ${DK_DEPTH[j.level]}. Write one line for each of them:\n${tkSafe(j.cards.map((x, i) => { const y = Deck.at(x, x.base); return `${i + 1}. ${y.h}${y.say ? ': ' + y.say : ''}${y.b ? ` [shows: ${y.b.block}]` : ''}`; }).join('\n'))}` : `${wish}\nIt is written for this depth: ${DK_DEPTH[o.depth]}.\nBuild on what the deck has said and do not repeat it. Keep its example where one is there.`}

The forms, one on a card, whichever shows this fastest${c && now.b ? `; "${now.b.block}" ${j.how === 'mend' ? 'stands there now, and stays unless another one shows it better' : 'was there already, take another one'}` : ''}:
${dkForms(o)}

${dkPicAsk()}

${dkHow(lang, bare)}

Output: JSON Lines, one object per line, no code fences, nothing else.
${j.level ? `{"card":its number in the list above,"level":"${j.level}","h":"headline, when it has to be different","say":"the explanation at this depth, ${DK_SAY[dkLen(o)]}"} and, only when this depth needs another thing to look at, "block" with what it holds. No "run" and no "walk".` : `{"a":"${j.a || (c ? c.a : 'own')}","h":"the headline","say":"the explanation, ${dkSays(o)}; on a card with a walk or a quiz one or two sentences","more":"what somebody may want to know beyond this card, or empty","q":"","at":"","block":"form", … what this form holds}`}`;
}

export { DK_CARD, DK_CHAPTER, DK_CHAPTER_PIC, DK_CHAPTER_WALK, DK_DEPTH, DK_FIRST, DK_LAST, DK_TAIL, DK_TEACH, dkForms, dkHow, dkLen, dkLessonMore, dkLessonPrompt, dkMorePrompt, dkPicAsk, dkPrompt }
