import { Press } from 'archlens:press'
import { WOFIG, cfg, tkSafe, woAsk } from 'lector:bridge'
import { mdCard, mdNotes } from 'lector:mend'
import { CRAFT, figOk } from 'lector:ways'
import 'archlens:prints'

/* The fourth way of telling: a fractal. One sentence holds the whole, it falls into a few parts, each part is again one sentence that falls into a few
   parts, and so on inwards. The parts lie in one flat list, each under its address: "2" is the second part of the whole, "2.1" the first part of that one. */
const FRDEEP = 6,
  FRALL = 120;
const frS = (x, n) => (typeof x === 'string' ? x.trim().slice(0, n) : '');
const frUp = at => at.split('.').slice(0, -1).join('.');
const frDeep = at => (at ? at.split('.').length : 0);
/* the parts of one thing, in their order; at '' stands the whole */
const frKids = (parts, at) => parts.filter(p => frUp(p.at) === at);
/* every part in the order in which it is walked through: a thing, then what is inside it, then the next one */
const frWalk = (parts, at = '') => frKids(parts, at).flatMap(p => [p, ...frWalk(parts, p.at)]);

/* One line of an answer, or of what was saved; null when it is no part, or has no place among those that are there */
function frPart(x, parts) {
  const at = String((x && x.at) ?? ''),
    h = frS(x && x.h, 240),
    n = frS(x && x.n, 48) || h.split(/\s+/).slice(0, 3).join(' ');
  if (!h || !/^[1-9](\.[1-9])*$/.test(at) || frDeep(at) > FRDEEP || parts.length >= FRALL) return null;
  if (parts.some(p => p.at === at) || (frUp(at) && !parts.some(p => p.at === frUp(at)))) return null;
  const by = frS(x.by, 20).toLowerCase();
  return {
    at, n, h,
    f: figOk(x.f) || Press.named(n) || Press.pick(`${n} ${h}`, null, Press.hash(n)),
    by: ['but', 'so', 'because', 'then'].includes(by) ? by : '',
    say: frS(x.say, 900), same: frS(x.same, 240), q: frS(x.q, 400), c: frS(x.c, 160), end: frS(x.end, 240),
  };
}
const frByAt = (a, b) => a.at.localeCompare(b.at, 'en', { numeric: true });
function frOf(x) {
  const parts = [], given = (x && Array.isArray(x.parts) ? x.parts : []).filter(p => p && typeof p === 'object');
  /* those outside first, or the ones inside them would have nowhere to go */
  for (const p of [...given].sort((a, b) => frDeep(String(a.at)) - frDeep(String(b.at)))) { const one = frPart(p, parts); if (one) parts.push(one); }
  return { rule: frS(x && x.rule, 260), parts: parts.sort(frByAt) };
}
const frAdd = (frac, x) => { const one = frPart(x, frac.parts); if (one) frac.parts = [...frac.parts, one].sort(frByAt); return !!one; };
/* Inside one part, whatever numbers the model has given them: they are the first, the second and the third of this one */
function frInside(frac, at, lines) {
  const none = lines.find(x => frS(x.end, 240)), made = { ...frac, parts: frac.parts.map(p => (p.at === at && none ? { ...p, end: frS(none.end, 240) } : p)) };
  lines.filter(x => frS(x.h, 240)).slice(0, 5).forEach((x, i) => frAdd(made, { ...x, at: `${at}.${i + 1}` }));
  return made;
}
/* One part told again, with those inside it when they came too */
function frAgain(frac, at, lines) {
  const own = lines.find(x => String(x.at) === at && frS(x.h, 240)) || lines.find(x => frS(x.h, 240));
  if (!own) return null;
  const inside = lines.filter(x => String(x.at).startsWith(`${at}.`)), under = p => p.at.startsWith(`${at}.`);
  const made = { ...frac, parts: frac.parts.filter(p => p.at !== at && !(inside.length && under(p))) };
  if (!frAdd(made, { by: frac.parts.find(p => p.at === at)?.by, ...own, at })) return null;
  inside.forEach(x => frAdd(made, x));
  return made;
}

const FRHOW = `How to explain here: as a fractal. One sentence holds the whole. It falls into a few parts; each part is one sentence too, and falls into a few parts of its own, and so on inwards. Whoever looks at any piece of it sees the same shape: one thing, what it does, and the few things that make exactly that. On the screen it is a shell cut open: each part is a chamber, the parts of that part are the chambers inside it, and a click takes the person further in.
- Every size is complete and true. Whoever stops at the outermost size has a right answer, only a coarse one; whoever goes in finds out how it comes about. Nothing inside corrects what stood outside, and no sentence promises that more will follow.
- The parts of one thing make exactly that thing. Lay their sentences side by side: the sentence above has to follow from them. What it would need and is not there is missing; what it would not need goes.
- Cut where the thing itself comes apart: the steps of what happens, the pieces that act on each other, the cases that end differently. Never by kind of text: no "overview", no "advantages", no "example", no "summary" as a part.
- 2 to 4 parts at a time, as many as this thing really has, and not the same number everywhere. "At most 4 parts" in the craft above is meant for what stands side by side at one size.
- Going in has to be worth it. A part inside brings what nobody could guess from the sentence above it: what does it, under which condition, with which value, at which place in the code. The same thing in more words is no part. Where nothing smaller is worth knowing, a part has none inside.
- It gets more exact on the way in, not harder. At the outermost size stands what it means for people; one size in, what does it; further in, the line, the value, the condition. A name from the code stands at the outermost size only when it is the point.
- ONE case goes through all sizes: the same order, the same file, the same number, seen from closer and closer. No second example.
- Often one and the same move returns at every size: something is asked, checked and answered; something large is split, done and put together; one waits for the other. Look for it. When it is really there, "rule" names it once, and "same" says in a part how that part does it. When it is not there, both stay empty. A likeness that is forced teaches something false.
- Keep to the facts of the conversation. Numbers, file names and results stay as they are there. If the agent only claims something and did not check it, say that it is a claim. If something failed, is missing or is not known, say so.
- Speak to a clever adult: warm, concrete, present tense, short sentences. No praise, no morals, no exclamation marks.`;
const frLine = (lang, from) => `{"at":"its address: \\"2\\" is the second part of the whole, \\"2.1\\" the first part inside that one","by":"but, so, because or then: how it follows from the part before it at the same size; empty for the first","n":"what it is called, 1 to 3 words, a noun, at most 24 characters","f":"figure","h":"the sentence of this part: what it does to what, at most 14 words","say":"how that comes about, 2 or 3 spoken sentences, at most 45 words. A technical word or an abbreviation says in a few plain words what it is where it stands first","same":"how the move from \\"rule\\" looks in this very part, at most 16 words; empty when there is no rule","q":"5 to 14 words copied letter for letter from the ${from}, the place that this part makes clear; an empty string if there is none","c":"the file, and the function or line in it, exactly as the code or the conversation names it; an empty string if there is none"}
"f" is the engraving that shows what this part is or does; two parts side by side never have the same one. One of: ${WOFIG()}.
Every text is in ${lang}, also where the conversation is in another language.`;
const frSpeaks = lang => `Language of every text: ${lang}${cfg.lang === 'pl' ? ', natural and idiomatic, not translated from English' : ''}. Real names (files, functions, commands) stay as they are written.`;

/* how far in it is written at once; the rest is asked for by whoever goes there */
const frSizes = (o, msg) => {
  const len = (o.deal && o.deal.len) || (o.brief && o.brief.len);
  if (o.deep || len === 'long') return 'Three sizes: 3 or 4 parts of the whole, 2 to 4 inside each of them, and a third size inside those where the thing is really decided.';
  if (len === 'short' || (!o.q && !o.whole && !o.frag && msg.length < 500)) return 'Two sizes, kept small: 2 or 3 parts of the whole, and 2 or 3 inside each of them where there is something to see.';
  return 'Two sizes: 2 to 4 parts of the whole, and 2 to 4 inside each of them.';
};
function frPrompt(t, node, o) {
  const { lang, msg, more, talk, ask } = woAsk(t, node, o);
  return `A person works with a coding agent. They read its messages quickly and often do not catch what came back: what was really done, what it means and what is expected of them. Your job: they catch it from the first sentence, and then go into it exactly as far as they want to, always in steps of the same kind.

${talk}
${ask}
${CRAFT}

${FRHOW}${o.again && o.old && o.old.world && o.old.world.frac ? `\n- They have seen it cut into these parts: ${tkSafe(frKids(o.old.world.frac.parts, '').map(p => `“${p.n}”`).join(', '))}. They want it taken apart along another line that is just as true: by what happens in place of what there is, by the cases, by who does it. Other parts, not other names.` : ''}

${frSpeaks(lang)}

Output: JSON Lines, one object per line, no code fences, nothing else.
Line 1, written before anything else, because the person reads it while you work on the rest:
{"kick":"in ${lang}: the whole answer in ONE sentence of at most 14 words, in plain words, no file names unless they are the point; when something broke or was slow, it names the cause itself and not only what was seen"}
Line 2:
{"whole":{"title":"2 to 5 words that name what is explained","gist":"what stands behind the kick, in plain words: what came back and what it means, one or two sentences, at most 30 words; do not repeat the kick","todo":"what the person has to do or decide now, one sentence; an empty string if nothing","rule":"the move that returns at every size, one sentence, at most 16 words; an empty string when there is none","links":[{"to":number of an explanation from the list above,"how":"what joins this one with it, 2 to 5 words"}],"goal":"what the person is after in the whole conversation, one sentence","now":"where the conversation stands now, at its end, one sentence"}}
"links": 0 to 2 entries, only real connections (a cause, the same mechanism, an exception to it), never "same topic"; an empty list when nothing was explained before.
Then one line for each part, size by size, because the person sees them come: first all parts of the whole ("1", "2", "3"), then all that lie inside those ("1.1", "1.2", "2.1"), and so on inwards. ${frSizes(o, msg)}
${frLine(lang, o.whole || o.q ? 'conversation' : more ? 'messages marked (NEW)' : 'message')}
Last line:
{"next":["3 short questions, at most 9 words each, that this person would ask next in this conversation"]}`;
}
const frTold = (n, text) => `ALL OF THIS IS WRITTEN ALREADY, and they have read it. The numbers are the addresses:
<<<DONE
${tkSafe(text).slice(0, 14000)}
DONE>>>
${mdNotes(n) ? `What they had said about it, still true:\n${tkSafe(mdNotes(n))}\n` : ''}`;
/* they stand at a part that has nothing inside yet, and want to go on inwards */
function frGrowPrompt(t, node, o, part, text) {
  const { lang, talk, ask } = woAsk(t, node, o);
  return `A person reads an explanation that is built as a fractal, and goes further into one part of it. You write what lies inside this one part.

${talk}
${ask}
${FRHOW}

${frTold(node, text)}
THEY GO INTO part ${part.at}, "${tkSafe(part.n)}": ${tkSafe(part.h)} ${tkSafe(part.say)}

${frSpeaks(lang)}

Output: JSON Lines, one object per line, no code fences, nothing else: 2 to 4 lines, one for each part that lies directly inside part ${part.at}, with the addresses "${part.at}.1", "${part.at}.2" and so on. No kick, no other part, nothing further in.
${frLine(lang, 'conversation')}
They make exactly what part ${part.at} says, and nothing in them stands anywhere above already. When there is really nothing smaller in it that is worth knowing, or neither the conversation nor what you know of the subject holds it, write one line instead and invent nothing:
{"end":"why it ends here, said to the person in ${lang}, one sentence, at most 20 words"}`;
}
/* one part is put right after a remark */
function frMendPrompt(t, node, o, part, text, wish) {
  const { lang, talk, ask } = woAsk(t, node, o);
  return `A person has read an explanation that is built as a fractal, and has something to say about one part of it.

${talk}
${ask}
${FRHOW}

${frTold(node, text)}
They have stopped at part ${part.at}, "${tkSafe(part.n)}": ${tkSafe(part.h)} ${tkSafe(part.say)}
They ${mdCard({ wish, one: true }, 'part')}.

${frSpeaks(lang)}

Output: JSON Lines, one object per line, no code fences, nothing else: first the line of part ${part.at} under the same address, then a line for each part inside it, when what lies inside has to change with it. Without such lines those that are there stay. No other part, no kick.
${frLine(lang, 'conversation')}`;
}

export { FRDEEP, frAdd, frAgain, frGrowPrompt, frInside, frKids, frMendPrompt, frOf, frPrompt, frWalk }
