import { Guide } from 'archlens:guide'
import { cfg, tkSafe } from 'lector:bridge'
import { L } from 'lector:lesson'
import { PRESETS, PRESET_NAMES } from 'lector:live'
import { SlideKit } from 'lector:slidekit'
import { LIVE } from 'lector:ways'

/* How slides are made, in two steps. First a director settles the whole set: how many slides, what each of them makes clear, which tools stand on it and
   where. Then a writer fills that plan. Both read the same brief (deck/slides.js), and only the part at its end differs:
   formOf('plan') asks for the plan, formOf(board) for the slides of a plan, and formOf() for slides that are planned while they are written, as in a short branch. */
const LS = { checks: 'some', guess: 'on', bets: 'on', explain: 'junior', adapt: 'on', live: 'on' };
const gamesOn = () => !!cfg.quiz;

/* ---------- what stands on a stage ---------- */
const STAGE = `The stage of a slide is a grid of ${SlideKit.COLS} columns (0 to ${SlideKit.COLS - 1}) and ${SlideKit.ROWS} rows (0 to ${SlideKit.ROWS - 1}) on a wide screen; a cell is a little wider than high. "at": [column, row, width, height] is the place of an element. The page keeps a margin between neighbours, sets the words as large as their place allows, moves an element that comes back with the same id on the next slide from its old place to the new one, and on a phone puts the elements one under another in their order.`;

const COMPOSE = `How a slide is composed. Every bit of it is your decision, and it follows from what this very slide has to make clear:
- Begin with the message: the one sentence that is clear when the slide is over. An element that makes it neither clearer nor more believable is not there.
- The tool follows from the shape of the matter, never from habit. A way through stations is "path"; who says what to whom in time is "talk"; two that act at once and get in each other's way are "lanes"; parts and what goes between them are "graph"; one thing on another is "layers"; when what happened is "timeline"; before and after is "pair" or "diff"; a choice is "table", "trade" or "verdict"; amounts are "chart", "number" or "fall"; code that runs with values is "trace", lines of the project are "code"; where it lies is "tree"; the exact words of somebody are "said"; a mechanism that moves is "live". "drawing" is for what none of them can show, and there is little of that.
- One element leads: it has about half of the stage or more, and the eye finds it first. The others serve it and stand right beside what they explain. Two or three elements are usual, one alone is strong, more than five are a wall.
- The title is an element too. Put it where this slide needs it: across the top, beside a tall element, small in a corner. Leave it out when a "statement" says it better.
- Edges line up: elements share a left edge, a top edge or a middle. What belongs together stands close, what does not has an empty column or row between. Empty space is a part of the composition; do not fill it.
- No two elements share a cell. Only "frame" lies behind others, and "arrow" has no place of its own.
- "tone" is the weight: leave it out for what lies plainly on the page; "card" is a sheet of its own, "tint" is printed in the ink of the slide, "ink" is reversed, light on black. At most one "tint" or "ink" on a slide, for the thing that matters most there.
- "when": "said" keeps an element away until the narrator comes to it: the answer after its question, the effect after its cause, the second side of a comparison. Leave it out for what stands there from the start.
- Tables, graphs, code and drawings need room; a sentence does not. An element gets at least the size that stands behind its name.`;

const SET = `The set as a whole:
- Neighbouring slides are composed differently, unless the same thing goes on growing: then it keeps its id and its tool, and only what is new changes.
- What has to be kept in view over several slides (the map of the parts, the code, the running example) has the same id on each of them; it may shrink into a corner while something else leads.
- A dense slide is followed by a calm one. The sentence in which everything falls together stands nearly alone.
- No tool leads more than twice, unless it is the same thing that goes on.`;

/* what somebody has said about their slides and pictures, in their own words */
const wishes = () => {
  const said = Guide.words(cfg, ['slides', 'pictures']);
  return said ? `What they always want. It goes before the rules above wherever the two differ:\n${tkSafe(said)}` : '';
};

/* ---------- the slide ---------- */
const CODEREF = `
Code from the material: each line of the material is numbered ("  42| …"); the numbers are not part of the code.
- To show code from the material, give the element "code" a "ref": [first, last] (line numbers, at most 25 lines, one coherent piece such as a method or a block) and leave its "code" out. The page shows exactly those lines with their numbers and file name, so never copy them.
- In narration items, "c" then uses the material's line numbers, inside "ref", and "n" is an optional margin note of at most 6 words shown next to those lines (for example "cache miss: go to the database").
- "code" in that element is only for new code that is not in the material, for example a fix you propose.`;
const SLIDE = `Slide object, keys in this order:
"title": max 7 words. The outline uses it, and the element "title" shows it.@N@
"els": the elements in the order in which they are read, each {"id": "short id of its own", "tool": "name", @AT@ and the keys of its tool as they are listed below}. An element holds its content completely, with the real names and values.
"say": array of 5 to 9 narration items {"t": one spoken sentence, "e": the id of the element it is about, or "" for the slide as a whole, "p": which part of that element, counted from 1 in the order in which you wrote its parts, 0 for all of it (in a "graph" the id of a node, or "a>b" for a way), "k": the exact words (1 to 4) of that part or of the title that this sentence explains, copied letter for letter, "c": [first, last] numbers of the code lines this sentence talks about, only about a "code" element@V@}. The narrator goes through the elements part by part, in the order that builds the picture in the head of the viewer; the page lights each part while it is spoken about, so every element is spoken about at least once. Explain instead of reading out what stands there: how it comes about, on what it depends, what follows from it. Somebody who only listens has to understand the slide. Plain words a speech synthesizer reads well: numbers and symbols as words, no markdown, no code, no URLs.
"by": "but", "so", "because" or "then": how this slide follows from the one before it; leave the key out on the first slide.
"aha": true on exactly one slide of the lesson, never the first: the one where the clues fall together. The LAST narration item of that slide is that sentence, and nothing on the slide before it gives it away. Leave the key out on all other slides.
"next": on the last slide only: 3 short follow-up questions (max 10 words each) the viewer would naturally ask next to find their way around further; for code: where the data goes next, who calls this, which pattern this is, what breaks under load or on error. Leave the key out on other slides.`;
const NUMS = `
"n": the numbers of the messages this slide tells about, 1 to 6 of them, as they stand after # above. Leave the key out when there are none.`;
const SPEC_PRE = `
"pre": on the first slide only: one question the viewer tries to answer before the lesson starts (for code: what they think it does, or how they would solve the problem themselves); the lesson answers it. Leave the key out on other slides.`;
const SPEC_CHECK = `
"check": {"q": one short-answer question that makes the viewer recall or apply this slide's key idea (not yes or no, and not answerable by repeating words of the slide), "a": the model answer in one or two sentences}. Every slide has one.`;
const SPEC_BET = `
"bet": on 1 slide of a lesson (2 at most; on a short branch only if a clear prediction fits), where an outcome can be predicted before it is explained (what this code returns or does on null, on error or under load; which option is faster or safer): {"q": the prediction question, "options": 2 to 4 short answers, "answer": index of the right option counted from 0, "why": one sentence}. The narration of that slide then reveals and explains the answer. Leave the key out on other slides.`;
const liveSpec = () => `
Moving pictures: on a slide that has the element "live", a narration item can carry "v": a small picture of that very sentence, which stands in the place of "live" while it is spoken.
- Give "v" to most sentences of such a slide; leave it out only when the sentence just points at something else on the stage.
${LIVE.slice(LIVE.indexOf('- It shows the concrete thing')).replace('@PRESETS@', PRESET_NAMES.map(n => n + '(' + Object.keys(PRESETS[n][1]).join(',') + ')').join('; '))}`;

const planned = b => b && Array.isArray(b.slides) && b.slides.length > 0;
/* the tools of a plan, and the title, which anybody may add */
const toolsOf = b => [...new Set(['title', ...b.slides.flatMap(s => s.els.map(x => x.tool))])];
/* from code that cannot be told line by line on its own, a slide without any code would lose what it is about */
function slideSpec(b, withCode = !!(L && L.source), msgs = false) {
  const g = gamesOn(),
    names = planned(b) ? toolsOf(b) : SlideKit.NAMES,
    live = LS.live !== 'off' && names.includes('live');
  return (
    SLIDE.replace('@N@', msgs ? NUMS : '').replace('@AT@', planned(b) ? '' : '"at": [column, row, width, height], "tone" and "when" where they are needed,').replace('@V@', live ? ', "v": its moving picture (rules below)' : '') +
    (g && LS.guess === 'on' ? SPEC_PRE : '') +
    (g && LS.checks !== 'off' ? SPEC_CHECK : '') +
    (g && LS.bets === 'on' ? SPEC_BET : '') +
    `\n\nThe tools and what each of them holds:\n${SlideKit.specs(names)}` +
    (live ? '\n' + liveSpec() : '') +
    (withCode ? '\n' + CODEREF : '')
  );
}

const EXAMPLE_O = {
  title: 'A cache saves a trip',
  pre: 'Why does the second visit to a page often load much faster?',
  els: [
    { id: 'head', tool: 'title', at: [0, 0, 12, 1] },
    {
      id: 'way', tool: 'graph', at: [0, 1, 8, 5],
      nodes: [{ id: 'you', n: 'Browser', f: 'browser' }, { id: 'cache', n: 'Cache', t: 'keeps ready copies', k: 'main' }, { id: 'server', n: 'Server', t: 'builds the page', f: 'server' }],
      ways: [{ a: 'you', b: 'cache', t: 'news page?' }, { a: 'cache', b: 'server', t: 'no copy', k: 'dashed' }],
    },
    { id: 'time', tool: 'chart', at: [8, 1, 4, 5], when: 'said', as: 'bars', u: 'ms', items: [{ l: 'from the cache', v: 10 }, { l: 'from the server', v: 300 }], mark: 0, t: 'thirty times sooner', from: 'made' },
    { id: 'call', tool: 'code', at: [0, 6, 12, 3], code: 'var page = await cache.GetOrCreateAsync(url,\n    async _ => await BuildPageAsync(url)); // ~300 ms' },
  ],
  say: [
    { t: 'A cache is a store of ready answers kept close to you.', e: 'way', p: 'cache', k: 'Cache' },
    { t: 'Your browser asks for a page, for example the news front page.', e: 'way', p: 'you>cache', k: 'news page?' },
    { t: 'If the cache has no copy, the request goes on to the server, which has to build the page.', e: 'way', p: 'cache>server', k: 'no copy' },
    { t: 'A copy comes back in about ten milliseconds.', e: 'time', p: 1, k: 'from the cache' },
    { t: 'Building the page takes about three hundred, so every copy saves a whole trip.', e: 'time', p: 2, k: 'from the server' },
    { t: 'In ASP.NET Core one call does both: GetOrCreateAsync returns the copy, or builds the page and stores it.', e: 'call', p: 0, c: [1, 2] },
  ],
  check: {
    q: 'Why is the second request for the same page faster, and what happens when the cache has no copy?',
    a: 'The cache returns a stored copy in about ten milliseconds; without a copy the server builds the page, which takes about three hundred.',
  },
};
function exampleLine() {
  const o = Object.assign({}, EXAMPLE_O);
  if (!gamesOn() || LS.guess !== 'on') delete o.pre;
  if (!gamesOn() || LS.checks === 'off') delete o.check;
  return JSON.stringify(o);
}

/* ---------- the two steps ---------- */
/* how many slides the brief speaks of: the director may take fewer or more than was reckoned, the writer has to keep to the plan */
const slidesFor = (b, n) => (b === 'plan' ? (+n ? `${Math.max(2, +n - (+n > 6 ? 2 : 1))} to ${Math.min(20, +n + (+n > 6 ? 3 : 1))}, as many as the matter needs; ${n} is the usual number` : n) : planned(b) ? `exactly ${b.slides.length}` : +n ? `exactly ${n}` : n);

const EXAMPLE_BOARD = {
  s: 'A copy in the cache answers in ten milliseconds, and without it the server needs three hundred.',
  title: 'A cache saves a trip',
  els: [
    { id: 'head', tool: 'title', at: [0, 0, 12, 1] },
    { id: 'way', tool: 'graph', at: [0, 1, 8, 5], has: 'Browser asks Cache for the news page; without a copy the request goes on to Server' },
    { id: 'time', tool: 'chart', at: [8, 1, 4, 5], when: 'said', has: '10 ms from the cache against 300 ms from the server' },
    { id: 'call', tool: 'code', at: [0, 6, 12, 3], has: 'GetOrCreateAsync with BuildPageAsync' },
  ],
  why: 'the detour is seen first, then its price, then the line that saves it',
};
const PLANLINE = `{"plan": {"title": "what the slides are about, max 6 words", "kick": "the whole lesson in one sentence of at most 14 words, in plain words, true on its own", "puzzle": "the question this lesson answers, as the viewer would ask it, at most 16 words, without giving the answer", "goal": "what the viewer can do after this lesson, one sentence", "ideas": ["the 3 to 5 key ideas, in teaching order"], "terms": ["each new term: its plain definition"]}}`;

const boardForm = ({ plan = PLANLINE, msgs = false }) => `
You do not write these slides yet. You are now the director of these slides: you settle the whole set beforehand, slide by slide and element by element, and a writer will fill in what you have settled. Think the set through to its end before you write the first line: what the viewer has to know at the end, on which slide they find it out, and what has to stand there at that moment.

${STAGE}

The tools you have:
${SlideKit.shelf()}

${COMPOSE}

${SET}
${wishes()}

Output: JSON Lines, nothing before or after, no code fences.
${plan ? 'First the plan line, which the viewer does not see: ' + plan + '\nThen one' : 'First one'} line that holds the set together: {"deck": {"thread": "the one case, input or example that goes through all slides, with its real names and values", "look": "how the set is built: what stays, what grows, where it is calm, at most 30 words"}}
Then one line for each slide, in order:
{"s": "what is clear after this slide, one full sentence with its real names and numbers, at most 30 words", "title": "max 7 words",${msgs ? ' "n": [numbers of the messages it tells about, 1 to 6, as they stand after # above; left out when there are none],' : ''} "els": [{"id": "short id", "tool": "name", "at": [column, row, width, height], "tone": "only where it is needed", "when": "said, only where it is needed", "has": "what stands on it: the very names, values, lines or words, at most 25 words"}], "why": "why it is shown this way and not another, at most 16 words"}
Example of such a line (format only; its topic is unrelated and its language may differ):
${JSON.stringify(EXAMPLE_BOARD)}`;

/* the plan as the writer reads it */
const boardText = b => [b.thread || b.look ? JSON.stringify({ deck: { thread: b.thread, look: b.look } }) : '', ...b.slides.map((s, i) => JSON.stringify({ slide: i + 1, ...s }))].filter(Boolean).join('\n');

const writeForm = (b, o) => `
The director has settled the whole set. You write it out, slide by slide:
<<<BOARD
${tkSafe(boardText(b))}
BOARD>>>
- Every slide makes clear what its "s" says. It has the elements of the plan, with their ids and tools, in this order, and what "has" names stands on them completely.
- Places, tones and "when" are taken from the plan by the page itself. Write "at", "tone" or "when" into an element only where you have to depart from the plan, because the matter turned out longer or shorter. An element that turns out empty is left out.

${STAGE}

${slideSpec(b, o.code, o.msgs)}
${wishes()}

Output: JSON Lines: ${o.first ? o.first + ', then ' : ''}exactly ${b.slides.length} slide lines, one object per line, nothing before or after, no code fences.
Example slide line (format only; its topic is unrelated and its language may differ):
${exampleLine()}`;

const freeForm = o => `
${STAGE}

${COMPOSE}
${o.one ? '' : '\n' + SET + '\n'}
${slideSpec(null, o.code, o.msgs)}
${wishes()}
${o.plan ? '\nFirst output one plan line, which the viewer does not see: ' + o.plan + ' The slides then follow the plan.\n' : ''}
Output: ${o.one ? 'one line of JSON' : `JSON Lines: ${[o.first || (o.plan && 'the plan line'), 'then ' + (o.count || 'the slide lines')].filter(Boolean).join(', ').replace(/^then /, '')}, one object per line`}, nothing before or after, no code fences.
Example slide line (format only; its topic is unrelated and its language may differ):
${exampleLine()}`;

/* The end of every question for slides. b: 'plan', a plan, or nothing. o: plan, the line that a lesson begins with; first, what a branch begins with;
   count, how many lines; one, only one slide; code, whether there is code with numbered lines; msgs, whether messages have numbers in the brief */
const formOf = (b, o = {}) => (b === 'plan' ? boardForm(o) : planned(b) ? writeForm(b, o) : freeForm(o));

/* ---------- reading the plan ---------- */
const bS = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');
/* one line of the plan: the slide that is settled in it, or null */
function boardSlide(o, nums = x => x) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.els) || o.say !== undefined) return null;
  const seen = new Set();
  const els = o.els
    .filter(x => x && typeof x === 'object' && SlideKit.has(x.tool))
    .slice(0, 12)
    .map((x, i) => {
      let id = bS(x.id, 24).toLowerCase().replace(/[^\w-]+/g, '-');
      if (!id || seen.has(id)) id = 'e' + (i + 1);
      seen.add(id);
      return { id, tool: x.tool, at: Array.isArray(x.at) ? x.at.map(Number) : null, ...(['card', 'tint', 'ink'].includes(x.tone) ? { tone: x.tone } : {}), ...(x.when === 'said' ? { when: 'said' } : {}), has: bS(x.has, 320) };
    });
  if (!els.some(x => x.tool !== 'title' && !SlideKit.free(x))) return null;
  const n = nums(o.n);
  return {
    s: bS(o.s, 320), title: bS(o.title, 90), why: bS(o.why, 160), ...(Array.isArray(n) && n.length ? { n } : {}),
    els: SlideKit.seat(els).map(x => (SlideKit.free(x) ? { ...x, at: undefined } : x)).map(({ at, ...x }) => (at ? { ...x, at } : x)),
  };
}
/* the plan of a set, also one that was kept: { thread, look, slides } */
function boardOf(x, nums) {
  const slides = (x && Array.isArray(x.slides) ? x.slides : []).map(s => boardSlide(s, nums)).filter(Boolean).slice(0, 24);
  return slides.length ? { thread: bS(x.thread, 300), look: bS(x.look, 300), slides } : null;
}
/* a remark about the plan, before or after the slides are there */
const boardAgain = (b, q) => `

There is a plan already, and this is what somebody says about it. It counts more than the rules. Settle the whole set again; what they do not speak of may stay as it was:
<<<BOARD
${tkSafe(boardText(b))}
BOARD>>>
<<<REMARK
${tkSafe(q)}
REMARK>>>`;

export { LS, boardAgain, boardOf, boardSlide, formOf, gamesOn, planned, slidesFor }
