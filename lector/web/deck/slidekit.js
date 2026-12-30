import { Kit } from 'archlens:kit'
import { Press } from 'archlens:press'

/* What a slide can be built of, and where it stands on the stage. A model decides which of these tools a slide uses, how large each is and
   where; here is what it is told about them, how its answer is made safe, and how the places are put right. Nothing here needs a page:
   src/features/lessons/stage draws it. Words are Polish and English in the names only, the rest is what a model reads. */
const COLS = 12,
  ROWS = 9;

/* ---------- reading what a model wrote ---------- */
const skS = (x, n = 200) => (typeof x === 'string' || typeof x === 'number' ? String(x).replace(/\s+/g, ' ').trim().slice(0, n) : '');
const skA = x => (Array.isArray(x) ? x : []);
const skN = x => (x === null || x === '' || typeof x === 'boolean' || !isFinite(+x) ? null : +x);
const skK = (x, ...of) => (of.includes(x) ? x : '');
const skI = (x, n) => (Number.isInteger(x) && x >= 0 && x < n ? x : -1);
const skList = (x, n, make) => skA(x).map(make).filter(Boolean).slice(0, n);
const FROM = ['talk', 'code', 'sum', 'memory', 'made'];
/* the engraving that is meant: its name, one of the short names of the drawings (db, server…), or what fits the word */
const skFig = x => {
  const f = skS(x, 60).toLowerCase();
  return !f ? '' : f === 'clock' ? 'dial' : Press.has(f) ? f : Press.ICON[f] || Press.named(f) || '';
};

/* the rules for a drawing of its own */
const DIAGRAM = `Drawing rules:
- One <svg viewBox='0 0 800 450' xmlns='http://www.w3.org/2000/svg'>, no background rectangle. The page prints the drawing on cream paper: boxes become cut paper, arrows become pen lines, and an engraved figure is added beside the names of things. You draw the plain structure; the page adds the art.
- It must show exactly what the narrator says about it: one group <g data-s='k'> for the k-th thing that is told, holding its shapes, label and arrows; label each part with the key word of its sentence. Keep shared elements outside the groups and few.
- Pick the form that fits the content: a process → steps left to right with arrows; parts of a system → labelled boxes with connections; a comparison → two columns; a cycle → a loop of arrows; layers → stacked bars; amounts → bars with values; vectors or embeddings → points on a plane. When the narration uses an example, show its concrete values (a real number, name or file).
- Simple and flat: rectangles, circles, lines, arrows, short text and pictograms from the list below. Draw no clip-art, scenery, characters, gradients, shadows or filters.
- Room for the engravings: a box labelled with a thing (user, browser, API, server, database, cache, queue, model, vector, document, message, key, filter, clock, cloud) gets its figure by itself, for up to 5 boxes in a drawing. Keep such a box 60 to 90 px tall and leave 100 to 180 px of empty space above or below it; the figure goes there. Do not put a pictogram in that box as well, and do not fill the whole canvas with boxes.
- Pictograms: never draw your own; use <use href='#NAME' x='…' y='…' width='64' height='64' stroke='#4d8dff'/> (64 to 96 px, stroke in any palette colour; it is printed as an engraving) with NAME one of: db, server, doc, user, browser, api, queue, model, vector, cache, lock, key, clock, cloud, search, gear, code, chat, msg, check, cross, warn, folder, chart, table, endpoint, consumer, migration, test. Use one where it identifies a real thing (a database, a user, a document, a model), with its label under it; at most 6 per drawing.
- Layouts that work: steps left to right; a request and its answer between services as a sequence (one column per service, numbered arrows going down); before and after side by side; a table of 2 to 4 columns for a comparison; nested boxes for something inside something else.
- Colours are codes for a role, not what the viewer sees, because every slide is printed in its own pair of inks: stroke #ffb400 the main thing (at most 2 boxes), #4d8dff an ordinary part, #19c37d the good result (printed solid black, so at most 2 boxes), #ff5a4f an error, a loss or a risk, #8b95a5 something in the background; text #ffffff, secondary text #8b95a5; fills only #161b24 or none; strokes 3 to 6 wide.
- Never name a colour in titles, labels or narration ("the blue box"); name the thing itself.
- Text 20 to 40, max 5 words per label, max 12 labels. Keep 30 px margins, align to a simple grid, and never let a label overlap a shape, a line or another label.
- Arrows: a <marker> in <defs>, used with marker-end. Every arrow means something (data, a call, a step) and has a short label where that is not obvious.
- Single quotes for every SVG attribute. Style only with attributes; never a style or class attribute, <style>, <image>, <foreignObject>, scripts or links (<use> only for the pictograms). Complete, valid XML.`;

/* ---------- the tools ----------
   best: when to take it, for whoever plans. room: the smallest place in which it can be read. spec: how it is written.
   clean: what is drawn, or null. texts: its words, one for each part that can be told by itself. free: it has no place of its own */
const OWN = {
  title: {
    room: [3, 1],
    best: 'the title of the slide; how large it is follows from its place',
    spec: '{"over":"one or two words above it, or empty"}. Its words are the "title" of the slide',
    clean: x => ({ over: skS(x.over, 40) }),
    texts: () => [],
  },
  statement: {
    room: [4, 2],
    best: 'one sentence that has to stay in the mind, set large',
    spec: '{"t":"at most 18 words; the one or two words on which it turns in [[double brackets]]","sub":"what follows from it, at most 14 words, or empty"}',
    clean(x) {
      const t = skS(x.t, 260);
      return t ? { t, sub: skS(x.sub, 180) } : null;
    },
    texts: x => [x.t.replace(/\[\[|\]\]/g, '')],
  },
  points: {
    room: [3, 2],
    best: 'two to five short lines that are told one after another and share one form',
    spec: '{"as":"list, count or check","items":["at most 9 words each, 2 to 5 of them"]}',
    clean(x) {
      const items = skList(x.items, 6, s => skS(s, 140));
      return items.length ? { as: skK(x.as, 'count', 'check') || 'list', items } : null;
    },
    texts: x => x.items,
  },
  text: {
    room: [3, 1],
    best: 'a few words of explanation right next to what they explain',
    spec: '{"h":"a label, at most 4 words, or empty","t":"one or two sentences, at most 32 words"}',
    clean(x) {
      const t = skS(x.t, 340);
      return t ? { h: skS(x.h, 60), t } : null;
    },
    texts: x => [(x.h ? x.h + ': ' : '') + x.t],
  },
  term: {
    room: [3, 2],
    best: 'a new word and what it means, at the moment it is needed',
    spec: '{"w":"the word","d":"what it is, in plain words, at most 18 of them","not":"what people take it for, at most 10 words, or empty"}',
    clean(x) {
      const w = skS(x.w, 60),
        d = skS(x.d, 220);
      return w && d ? { w, d, not: skS(x.not, 140) } : null;
    },
    texts: x => [x.w + ': ' + x.d],
  },
  said: {
    room: [4, 2],
    best: 'the exact words of a person, an agent, a log or a document, when they are the proof',
    spec: '{"items":[{"who":"at most 3 words","t":"letter for letter, at most 28 words, … where something is left out","k":"good, bad or empty"}]} 1 to 3 of them, in their order',
    clean(x) {
      const items = skList(x.items, 3, i => (i && skS(i.t, 300) ? { who: skS(i.who, 40), t: skS(i.t, 300), k: skK(i.k, 'good', 'bad') } : null));
      return items.length ? { items } : null;
    },
    texts: x => x.items.map(i => (i.who ? i.who + ': ' : '') + '„' + i.t + '”'),
  },
  code: {
    room: [5, 3],
    best: 'lines of code that the narrator goes through, each lit while it is spoken about, with notes in the margin; it wants half of the stage or more',
    spec: '{"ref":[first,last]} for lines of the material, or {"code":"new code that is not in the material, at most 14 lines of at most 60 characters, no fences"}. Its lines are told with "c" and "n" of the narration',
    clean(x) {
      const a = Math.round(+skA(x.ref)[0]),
        b = Math.round(+(skA(x.ref)[1] ?? a)),
        at = +x.code0 > 0 ? Math.round(+x.code0) : 0,
        code = typeof x.code === 'string' ? skCode(x.code, at) : '';
      const ref = a > 0 ? [a, b > 0 ? b : a] : null;
      return code || ref ? { code, ref, code0: at, file: skS(x.file, 120) } : null;
    },
    texts: () => [],
  },
  drawing: {
    room: [5, 4],
    best: 'a drawing of your own, for a mechanism that none of the other tools can show: a place, a shape, something inside something else',
    spec: `{"svg":"the drawing"}\n${DIAGRAM}`,
    clean(x) {
      const svg = typeof x.svg === 'string' ? x.svg.trim() : '';
      return svg.startsWith('<svg') ? { svg: svg.slice(0, 24000) } : null;
    },
    texts: x => [...x.svg.matchAll(/<text[^>]*>([^<]{2,60})</g)].slice(0, 6).map(m => m[1].trim()),
  },
  figure: {
    room: [2, 2],
    best: 'one engraving, when a thing has to be recognised or the slide needs a face',
    spec: '{"f":"name of a figure","t":"what it is here, at most 6 words, or empty"}',
    figures: true,
    clean(x) {
      const f = skFig(x.f);
      return f ? { f, t: skS(x.t, 80) } : null;
    },
    texts: x => (x.t ? [x.t] : []),
  },
  figures: {
    room: [5, 2],
    best: 'two to five things as engravings, with what stands between them: one becomes another, one against another, one and another',
    spec: '{"by":"then, and, versus or or","items":[{"f":"name of a figure","n":"at most 3 words","t":"at most 8 words, or empty"}]}',
    figures: true,
    clean(x) {
      const items = skList(x.items, 5, i => (i && (skS(i.n, 50) || skFig(i.f)) ? { f: skFig(i.f), n: skS(i.n, 50), t: skS(i.t, 110) } : null));
      return items.length > 1 ? { by: skK(x.by, 'then', 'and', 'versus', 'or') || 'then', items } : null;
    },
    texts: x => x.items.map(i => i.n + (i.t ? ': ' + i.t : '')),
  },
  graph: {
    room: [6, 3],
    best: 'parts of a system and what goes between them: who calls, sends, reads. The page lays it out, so there are never crossed boxes',
    spec: '{"nodes":[{"id":"short id","n":"real name, at most 3 words","t":"what it does, at most 6 words, or empty","f":"name of a figure, or empty","k":"main, bad, quiet or empty"}],"ways":[{"a":"id","b":"id","t":"what goes there, at most 3 words, or empty","k":"bad, dashed or empty"}]} 2 to 8 nodes in the order in which they are told, and only the ways that matter here. A part is told as the id of a node, or as "a>b" for a way',
    figures: true,
    clean: skGraph,
    texts: x => [
      ...x.nodes.map(n => n.n + (n.t ? ': ' + n.t : '')),
      ...x.ways.map(w => skName(x, w.a) + ' → ' + skName(x, w.b) + (w.t ? ': ' + w.t : '')),
    ],
  },
  layers: {
    room: [3, 3],
    best: 'one thing lying on another: the floors of an application, a stack, levels',
    spec: '{"items":[{"n":"at most 4 words","t":"what it is responsible for, at most 9 words, or empty","k":"main, bad or empty"}]} 2 to 6 from the top down',
    clean(x) {
      const items = skList(x.items, 7, i => (i && skS(i.n, 60) ? { n: skS(i.n, 60), t: skS(i.t, 120), k: skK(i.k, 'main', 'bad') } : null));
      return items.length > 1 ? { items } : null;
    },
    texts: x => x.items.map(i => i.n + (i.t ? ': ' + i.t : '')),
  },
  chart: {
    room: [4, 3],
    best: 'amounts that have to be compared by eye, or how one amount changes over time',
    spec: '{"as":"bars for things side by side, line for something over time","u":"unit","items":[{"l":"at most 4 words","v":number}],"mark":index of the one that matters, from 0, or -1,"t":"what one sees in it, at most 12 words","from":"talk, code, sum, memory or made: where the numbers come from"} 2 to 8 bars, or 3 to 14 points',
    clean(x) {
      const items = skList(x.items, 16, i => (i && skN(i.v) !== null ? { l: skS(i.l, 40), v: skN(i.v) } : null)),
        as = x.as === 'line' && items.length > 2 ? 'line' : 'bars';
      return items.length > 1 && items.some(i => i.v !== 0) && (as === 'line' || items.every(i => i.v >= 0))
        ? { as, u: skS(x.u, 14), items: items.slice(0, as === 'line' ? 16 : 9), mark: skI(x.mark, items.length), t: skS(x.t, 140), from: skK(x.from, ...FROM) }
        : null;
    },
    texts: x => x.items.map(i => i.l + ': ' + i.v + (x.u ? ' ' + x.u : '')),
  },
  timeline: {
    room: [6, 2],
    best: 'when what happened, on one line: a day, an incident, the course of a conversation',
    spec: '{"items":[{"at":"the moment as people write it","t":"what happened, at most 8 words","k":"good, bad or empty"}]} 3 to 7 in their order',
    clean(x) {
      const items = skList(x.items, 8, i => (i && skS(i.t, 120) ? { at: skS(i.at, 30), t: skS(i.t, 120), k: skK(i.k, 'good', 'bad') } : null));
      return items.length > 1 ? { items } : null;
    },
    texts: x => x.items.map(i => (i.at ? i.at + ' ' : '') + i.t),
  },
  tree: {
    room: [3, 3],
    best: 'where in the project it lies: folders and files, with those that were changed',
    spec: '{"items":[{"p":"path/from/the/root/file.ext, copied from the material","t":"at most 6 words, or empty","k":"new, changed, gone, main or empty"}]} 2 to 9; the page draws the folders',
    clean(x) {
      const items = skList(x.items, 10, i =>
        i && skS(i.p, 160) ? { p: skS(i.p, 160).replace(/\\/g, '/').replace(/^\.?\//, ''), t: skS(i.t, 90), k: skK(i.k, 'new', 'changed', 'gone', 'main') } : null,
      );
      return items.length ? { items } : null;
    },
    texts: x => x.items.map(i => i.p + (i.t ? ': ' + i.t : '')),
  },
  live: {
    room: [4, 3],
    best: 'the place for a small moving picture that changes with the sentences: something passes, waits, repeats, splits, is stopped. For mechanisms',
    spec: '{}. What stands there is "v" of the narration',
    clean: () => ({}),
    texts: () => [],
  },
  callout: {
    room: [2, 1],
    best: 'a short remark with a line to the very part it is about',
    spec: '{"to":"id of an element, or id.part as in flow.3","t":"at most 10 words"}',
    clean(x) {
      const t = skS(x.t, 120),
        to = skEnd(x.to);
      return t && to ? { t, to } : null;
    },
    texts: x => [x.t],
  },
  arrow: {
    room: [0, 0],
    free: true,
    best: 'joins two elements, or parts of them, when one leads to the other; it has no place of its own',
    spec: '{"from":"id or id.part","to":"id or id.part","t":"at most 4 words, or empty"}, without "at"',
    clean(x) {
      const from = skEnd(x.from),
        to = skEnd(x.to);
      return from && to && (from.id !== to.id || from.p !== to.p) ? { from, to, t: skS(x.t, 50) } : null;
    },
    texts: x => (x.t ? [x.t] : []),
  },
  frame: {
    room: [2, 2],
    behind: true,
    best: 'a quiet field behind other elements that says they belong together, for instance one of two sides',
    spec: '{"t":"its name, at most 4 words, or empty","k":"good, bad or empty"}; it covers the cells of the elements that lie in it',
    clean: x => ({ t: skS(x.t, 60), k: skK(x.k, 'good', 'bad') }),
    texts: x => (x.t ? [x.t] : []),
  },
};

/* The tools of the short answers do here as well; what each of them holds is told part by part.
   q: what one part is on the page, n: how many pieces in a row make one, steps: the parts come one after another by themselves,
   and on: what is clicked there to hear about one of them, of: which step that is */
const THEIRS = {
  memo: { room: [8, 6], q: '.kt-memo .m', best: 'a picture to remember several points by: one place in which every point is a thing' },
  trace: { room: [7, 4], steps: true, on: '.kt-ln', of: (x, i) => x.steps.findIndex(s => s.l === i) },
  io: { room: [5, 3], q: '.kt-io>:not(.cap)', n: 4 },
  pair: { room: [7, 4], q: '.kt-pair>figure' },
  build: { room: [5, 4], steps: true },
  screen: { room: [4, 5], q: '.kt-win>div>*' },
  anatomy: { room: [6, 4], q: '.kt-parts>li' },
  like: { room: [5, 3], q: '.kt-like>*', n: 3 },
  cast: { room: [5, 3], q: '.kt-cast>div' },
  myth: { room: [5, 3], q: '.kt-myth>*', n: 2 },
  number: { room: [3, 3], q: '.kt-num,.kt-bars>div' },
  path: { room: [6, 3], at: 'mark', q: '.kt-path>li' },
  chain: { room: [4, 4], q: '.kt-chain>li' },
  lanes: { room: [6, 5], steps: true, whole: true, on: '.kt-lanes>div' },
  talk: { room: [6, 4], q: '.kt-talk>.m' },
  states: { room: [5, 4], at: 'start', q: '.kt-sts>span' },
  switches: { room: [5, 4], q: '.kt-sw>*' },
  table: { room: [6, 4], q: '.kt-tab tr+tr' },
  matrix: { room: [5, 4], q: '.kt-tab tr+tr' },
  sets: { room: [6, 4], q: '.kt-sets>div' },
  trade: { room: [6, 4], q: '.kt-trade p' },
  verdict: { room: [4, 4], q: '.kt-ver,.kt-not>div' },
  diff: { room: [6, 4], at: 'file', q: '.kt-dif>.kt-ln' },
  where: { room: [4, 3], q: '.kt-where>li' },
  steps: { room: [5, 4], q: '.kt-steps>li' },
  came: { room: [5, 4], q: '.kt-came>li' },
  fall: { room: [5, 3], q: '.kt-fall>*', n: 4 },
};

/* the words of one of their tools, whatever it is called there: every sentence in it, in order */
const skWords = x => {
  if (typeof x === 'string') return x.trim() && !/^(good|bad|done|said|open|you|because|so|but|then|empty)$/.test(x) ? [x.trim()] : [];
  if (Array.isArray(x)) return x.flatMap(skWords);
  return x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['tool', 'raw', 'from', 'k', 'by', 'at', 'id', 'to', 'f', 'start', 'file'].includes(k) ? [] : skWords(v))) : [];
};

function skCode(src, first) {
  let code = src
    .replace(/^\s*```[\w#+-]*\n?|\n?```\s*$/g, '')
    .split('\n')
    .slice(0, first ? 40 : 16)
    .join('\n')
    .slice(0, first ? 4000 : 1500);
  if (code && code.split('\n').every(l => !l.trim() || /^\s*\d+\| ?/.test(l)))
    code = code
      .split('\n')
      .map(l => l.replace(/^\s*\d+\| ?/, ''))
      .join('\n');
  return code;
}
/* "flow.3", "flow", "map.api" or what was read already */
function skEnd(x) {
  if (x && typeof x === 'object') return skEnd((x.id || '') + (x.p ? '.' + x.p : ''));
  const m = /^([\w-]{1,24})(?:\.(.{1,50}))?$/.exec(skS(x, 80));
  return m ? { id: m[1].toLowerCase(), p: m[2] || '' } : null;
}
const skId = x => skS(x, 24).toLowerCase().replace(/[^\w-]+/g, '-');
const skName = (x, id) => (x.nodes.find(n => n.id === id) || {}).n || id;
function skGraph(x) {
  const seen = new Set(),
    nodes = skList(x.nodes, 9, n => {
      const id = skId(n && n.id),
        name = skS(n && n.n, 50) || (n && typeof n.id === 'string' ? skS(n.id, 50) : '');
      if (!id || !name || seen.has(id)) return null;
      seen.add(id);
      return { id, n: name, t: skS(n.t, 90), f: skFig(n.f), k: skK(n.k, 'main', 'bad', 'quiet') };
    }),
    did = new Set(),
    ways = skList(x.ways || x.edges, 14, w => {
      const a = skId(w && w.a),
        b = skId(w && w.b),
        key = a + '>' + b;
      if (!seen.has(a) || !seen.has(b) || a === b || did.has(key)) return null;
      did.add(key);
      return { a, b, t: skS(w.t, 44), k: skK(w.k, 'bad', 'dashed') };
    });
  return nodes.length > 1 ? { nodes, ways } : null;
}

/* ---------- one element ---------- */
const skHas = n => Object.prototype.hasOwnProperty.call(OWN, n) || Object.prototype.hasOwnProperty.call(THEIRS, n);
const skOf = n => OWN[n] || THEIRS[n];
const TONES = ['card', 'tint', 'ink'];
/* On the stage "at" is the place of an element. Three of the tools of the short answers have a key of that name, which is called otherwise here. */
const skGiven = x => (THEIRS[x.tool] && THEIRS[x.tool].at ? { ...x, at: x[THEIRS[x.tool].at] } : THEIRS[x.tool] ? { ...x, at: undefined } : x);
/* what a model wrote about one element; `plan` is what was settled for it before: whatever is missing comes from there */
function skClean(raw, plan = null) {
  if (!raw || typeof raw !== 'object') return null;
  const x = { ...raw },
    tool = skHas(x.tool) ? x.tool : plan && plan.tool;
  if (!skHas(tool)) return null;
  let got = null;
  try {
    got = OWN[tool] ? OWN[tool].clean(x) : Kit.clean(skGiven({ ...x, tool }));
    if (got && THEIRS[tool] && THEIRS[tool].at) got = { ...got, [THEIRS[tool].at]: got.at };
  } catch (e) {
    got = null;
  }
  if (!got) return null;
  const at = skA(x.at).length === 4 ? x.at : plan && plan.at,
    said = (x.when || (plan && plan.when)) === 'said';
  return {
    ...got,
    id: skId(x.id) || (plan && plan.id) || '',
    tool,
    ...(OWN[tool] && OWN[tool].free ? {} : { at: skA(at).map(v => Math.round(+v)) }),
    ...(TONES.includes(x.tone || (plan && plan.tone)) ? { tone: x.tone || plan.tone } : {}),
    ...(said ? { when: 'said' } : {}),
  };
}
/* its words, one for each part */
function skTexts(x) {
  if (OWN[x.tool]) return OWN[x.tool].texts(x);
  const { id, at, tone, when, raw, tool, ...rest } = x;
  return skWords(rest).slice(0, 8);
}
/* which part is meant: a number from 1, the id of a node, or "a>b". 0 is all of it */
function skPart(x, p) {
  if (x.tool === 'graph' && typeof p === 'string' && !/^\d+$/.test(p.trim())) {
    const [a, b] = p.split('>').map(skId),
      i = b ? x.ways.findIndex(w => w.a === a && w.b === b) : x.nodes.findIndex(n => n.id === a);
    return i < 0 ? 0 : b ? x.nodes.length + i + 1 : i + 1;
  }
  const n = Math.round(+p);
  return n > 0 && n < 40 ? n : 0;
}

/* ---------- where it stands ---------- */
const skFree = x => !!(OWN[x.tool] && OWN[x.tool].free);
const skBehind = x => !!(OWN[x.tool] && OWN[x.tool].behind);
const skMeet = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const skIn = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/* inside the stage, and never smaller than it can be read */
function skBox(at, room) {
  if (!Array.isArray(at) || at.length !== 4 || at.some(v => !isFinite(v))) return null;
  const w = skIn(at[2], room[0], COLS),
    h = skIn(at[3], room[1], ROWS);
  return [skIn(at[0], 0, COLS - w), skIn(at[1], 0, ROWS - h), w, h];
}
/* the free place of this size that is nearest to where it was wanted */
function skNear(want, w, h, taken) {
  let best = null,
    far = Infinity;
  for (let r = 0; r <= ROWS - h; r++)
    for (let c = 0; c <= COLS - w; c++) {
      const box = [c, r, w, h];
      if (taken.some(t => skMeet(t, box))) continue;
      const d = Math.hypot(c + w / 2 - want[0] - want[2] / 2, r + h / 2 - want[1] - want[3] / 2);
      if (d < far) ((best = box), (far = d));
    }
  return best;
}
/* everything anew, when the places cannot be put right one by one: the title on top, the first of the others large, the rest beside it */
function skAnew(els) {
  const out = new Map(),
    title = els.find(x => x.tool === 'title'),
    rest = els.filter(x => x !== title),
    top = title ? 2 : 0,
    h = ROWS - top,
    n = rest.length;
  if (title) out.set(title, [0, 0, COLS, 2]);
  if (n < 4)
    rest.forEach((x, i) => {
      const side = n < 2 ? 0 : 5,
        part = Math.floor(h / Math.max(1, n - 1));
      out.set(x, i ? [COLS - side, top + (i - 1) * part, side, part] : [0, top, COLS - side, h]);
    });
  else {
    const cols = n < 5 ? 2 : 3,
      rows = Math.ceil(n / cols),
      w = COLS / cols;
    rest.forEach((x, i) => out.set(x, [(i % cols) * w, top + Math.floor(i / cols) * Math.floor(h / rows), w, Math.floor(h / rows)]));
  }
  return out;
}
/* Puts right what a model cannot see: nothing sticks out, nothing lies on something else, nothing is too small to be read. A place that is
   good stays as it was planned. */
function skSeat(els) {
  const own = els.filter(x => !skFree(x) && !skBehind(x)),
    taken = [],
    seats = new Map();
  let lost = false;
  for (const x of own) {
    const room = skOf(x.tool).room,
      want = skBox(x.at, room);
    if (!want) {
      lost = true;
      break;
    }
    /* It may grow to what it needs as long as nobody else was planned there. A little less than that at its own place is better than all of it elsewhere. */
    const tight = skBox(x.at, [Math.max(2, room[0] - 1), Math.max(1, room[1] - 1)]),
      clear = (box, others) => !others.some(o => o && skMeet(o, box)),
      later = own.slice(own.indexOf(x) + 1).map(y => skBox(y.at, [1, 1]));
    let [, , w, h] = want,
      at = (clear(want, [...taken, ...later]) && want) || (clear(tight, taken) && tight) || (clear(want, taken) && want) || null;
    while (!at) {
      at = skNear(want, w, h, taken);
      if (at || (w <= room[0] && h <= room[1])) break;
      if (w > room[0] && (w / room[0] >= h / room[1] || h <= room[1])) w--;
      else h--;
    }
    if (!at) {
      lost = true;
      break;
    }
    taken.push(at);
    seats.set(x, at);
  }
  const all = lost ? skAnew(own) : seats;
  return els.map(x => (skFree(x) ? x : { ...x, at: all.get(x) || skBox(x.at, skOf(x.tool).room) || [0, 0, COLS, ROWS] }));
}
/* All elements of a slide, or [] when none of them can be drawn. */
function skScene(list, plan = null) {
  const seen = new Set(),
    of = id => (plan && plan.els ? plan.els.find(p => p.id === id) : null) || null;
  let els = skA(list)
    .map((raw, i) => {
      const x = skClean(raw, of(skId(raw && raw.id)) || (plan && plan.els && plan.els[i] && raw && raw.tool === plan.els[i].tool ? plan.els[i] : null));
      if (!x) return null;
      if (!x.id || seen.has(x.id)) x.id = 'e' + (i + 1);
      seen.add(x.id);
      return x;
    })
    .filter(Boolean);
  if (!els.some(x => !skFree(x) && !skBehind(x) && x.tool !== 'title' && x.tool !== 'live')) return [];
  /* one title is enough, and a line that leads to nothing is not drawn */
  const first = els.find(x => x.tool === 'title');
  els = els.filter(x => x.tool !== 'title' || x === first).slice(0, 12);
  const ends = x => [x.from, x.to].filter(e => e && typeof e === 'object');
  els = els.filter(x => (x.tool !== 'arrow' && x.tool !== 'callout') || ends(x).every(e => els.some(y => y.id === e.id)));
  return skSeat(els);
}

/* ---------- a graph that the page lays out ---------- */
/* Every node goes one step further than whoever leads to it; a way that leads back does not count. Then each stands near the middle of its neighbours,
   so that few ways cross. In pixels; whoever draws it makes it as large as its place. */
const GW = 214,
  GH = 92;
function skLayout({ nodes, ways }, wide = true) {
  const out = Object.fromEntries(nodes.map(n => [n.id, ways.filter(w => w.a === n.id).map(w => w.b)])),
    mark = {},
    back = new Set(),
    rank = {},
    along = {};
  const walk = id => {
    mark[id] = 1;
    for (const to of out[id]) {
      if (mark[to] === 1) back.add(id + '>' + to);
      else if (!mark[to]) walk(to);
    }
    mark[id] = 2;
  };
  nodes.forEach(n => mark[n.id] || walk(n.id));
  const on = ways.filter(w => !back.has(w.a + '>' + w.b));
  nodes.forEach(n => (rank[n.id] = 0));
  for (let i = 0; i < nodes.length; i++) for (const w of on) rank[w.b] = Math.max(rank[w.b], rank[w.a] + 1);
  /* who only gives stands right before the one it gives to */
  for (const n of nodes) if (!on.some(w => w.b === n.id) && out[n.id].length) rank[n.id] = Math.max(0, Math.min(...on.filter(w => w.a === n.id).map(w => rank[w.b])) - 1);
  const most = Math.max(...Object.values(rank)),
    rows = Array.from({ length: most + 1 }, (_, r) => nodes.filter(n => rank[n.id] === r)),
    place = () => rows.forEach(row => row.forEach((n, i) => (along[n.id] = i - (row.length - 1) / 2)));
  place();
  for (let turn = 0; turn < 4; turn++) {
    for (const row of rows) {
      const mid = n => {
        const near = ways.filter(w => w.a === n.id || w.b === n.id).map(w => along[w.a === n.id ? w.b : w.a]);
        return near.length ? near.reduce((a, b) => a + b, 0) / near.length : along[n.id];
      };
      const by = new Map(row.map(n => [n, mid(n)]));
      row.sort((a, b) => by.get(a) - by.get(b) || nodes.indexOf(a) - nodes.indexOf(b));
    }
    place();
  }
  const gap = wide ? [132, 30] : [40, 78],
    size = Math.max(...rows.map(r => r.length)),
    lies = n => {
      const go = rank[n.id],
        side = along[n.id] + (size - 1) / 2;
      return wide ? [go * (GW + gap[0]), side * (GH + gap[1])] : [side * (GW + gap[0]), go * (GH + gap[1])];
    };
  const at = Object.fromEntries(nodes.map(n => [n.id, lies(n)]));
  let W = Math.max(...nodes.map(n => at[n.id][0])) + GW,
    H = Math.max(...nodes.map(n => at[n.id][1])) + GH,
    under = 0;
  /* several ways at one side of a box share it */
  const port = (w, end) => {
    const id = w[end],
      same = on.filter(x => x[end] === id && rank[x.b] !== rank[x.a]),
      other = end === 'a' ? 'b' : 'a',
      list = [...same].sort((x, y) => along[x[other]] - along[y[other]]),
      i = list.indexOf(w);
    return i < 0 ? 0 : (i - (list.length - 1) / 2) * (wide ? 16 : 34);
  };
  const drawn = ways.map(w => {
    const [ax, ay] = at[w.a],
      [bx, by] = at[w.b],
      step = rank[w.b] - rank[w.a];
    if (step <= 0 || back.has(w.a + '>' + w.b)) {
      if (!step && Math.abs(along[w.a] - along[w.b]) <= 1) {
        const down = along[w.b] > along[w.a]; // side by side in one row
        const [x1, y1, x2, y2] = wide ? [ax + GW / 2, ay + (down ? GH : 0), bx + GW / 2, by + (down ? 0 : GH)] : [ax + (down ? GW : 0), ay + GH / 2, bx + (down ? 0 : GW), by + GH / 2];
        return { ...w, d: `M${x1} ${y1}L${x2} ${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
      }
      /* the way back goes around all of it */
      under++;
      const edge = (wide ? H : W) + 22 + under * 26;
      if (wide) {
        const x1 = ax + GW / 2 + 12,
          x2 = bx + GW / 2 - 12;
        return { ...w, back: true, d: `M${x1} ${ay + GH}L${x1} ${edge - 14}Q${x1} ${edge} ${x1 - 14} ${edge}L${x2 + 14} ${edge}Q${x2} ${edge} ${x2} ${edge - 14}L${x2} ${by + GH}`, x: (x1 + x2) / 2, y: edge };
      }
      const y1 = ay + GH / 2 + 8,
        y2 = by + GH / 2 - 8;
      return { ...w, back: true, d: `M${ax + GW} ${y1}L${edge - 14} ${y1}Q${edge} ${y1} ${edge} ${y1 - 14}L${edge} ${y2 + 14}Q${edge} ${y2} ${edge - 14} ${y2}L${bx + GW} ${y2}`, x: edge, y: (y1 + y2) / 2 };
    }
    const [x1, y1, x2, y2] = wide
        ? [ax + GW, ay + GH / 2 + port(w, 'a'), bx, by + GH / 2 + port(w, 'b')]
        : [ax + GW / 2 + port(w, 'a'), ay + GH, bx + GW / 2 + port(w, 'b'), by],
      k = 0.5;
    /* somebody stands in the way: go around on the nearer side */
    const inWay = nodes.filter(n => {
      const r = rank[n.id];
      if (r <= rank[w.a] || r >= rank[w.b]) return false;
      const f = (r - rank[w.a]) / step,
        mid = wide ? y1 + (y2 - y1) * f - at[n.id][1] - GH / 2 : x1 + (x2 - x1) * f - at[n.id][0] - GW / 2;
      return Math.abs(mid) < (wide ? GH : GW) / 2 + 12;
    });
    if (inWay.length) {
      const lo = Math.min(...inWay.map(n => at[n.id][wide ? 1 : 0])) - 20,
        hi = Math.max(...inWay.map(n => at[n.id][wide ? 1 : 0] + (wide ? GH : GW))) + 20,
        mid = wide ? (y1 + y2) / 2 : (x1 + x2) / 2,
        by2 = mid - lo < hi - mid ? lo : hi;
      return wide
        ? { ...w, d: `M${x1} ${y1}C${x1 + 60} ${y1} ${x1 + 50} ${by2} ${x1 + 120} ${by2}L${x2 - 120} ${by2}C${x2 - 50} ${by2} ${x2 - 60} ${y2} ${x2} ${y2}`, x: (x1 + x2) / 2, y: by2 }
        : { ...w, d: `M${x1} ${y1}C${x1} ${y1 + 40} ${by2} ${y1 + 30} ${by2} ${y1 + 70}L${by2} ${y2 - 70}C${by2} ${y2 - 30} ${x2} ${y2 - 40} ${x2} ${y2}`, x: by2, y: (y1 + y2) / 2 };
    }
    return wide
      ? { ...w, d: `M${x1} ${y1}C${x1 + (x2 - x1) * k} ${y1} ${x2 - (x2 - x1) * k} ${y2} ${x2} ${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
      : { ...w, d: `M${x1} ${y1}C${x1} ${y1 + (y2 - y1) * k} ${x2} ${y2 - (y2 - y1) * k} ${x2} ${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  });
  const xs = drawn.flatMap(w => w.d.match(/-?[\d.]+/g).map(Number)),
    all = (i, f) => f(...xs.filter((_, j) => j % 2 === i)),
    x0 = ways.length ? Math.min(0, all(0, Math.min) - 8) : 0,
    y0 = ways.length ? Math.min(0, all(1, Math.min) - 8) : 0;
  if (ways.length) ((W = Math.max(W, all(0, Math.max) + 8)), (H = Math.max(H, all(1, Math.max) + 8)));
  return { box: [x0, y0, W - x0, H - y0], w: GW, h: GH, nodes: nodes.map(n => ({ ...n, x: at[n.id][0], y: at[n.id][1] })), ways: drawn };
}

/* ---------- a tree of files ---------- */
/* folders that hold nothing else are drawn in one line */
function skTree(items) {
  const root = { kids: new Map() };
  items.forEach((x, i) => {
    let at = root;
    const parts = x.p.replace(/\/+$/, '').split('/').filter(Boolean);
    parts.forEach((p, j) => {
      if (!at.kids.has(p)) at.kids.set(p, { n: p, kids: new Map(), i: -1 });
      at = at.kids.get(p);
      if (j === parts.length - 1) at.i = i;
    });
  });
  const rows = [];
  (function go(n, deep) {
    for (let k of n.kids.values()) {
      let name = k.n;
      while (k.i < 0 && k.kids.size === 1) {
        const next = [...k.kids.values()][0];
        if (!next.kids.size) break;
        ((name += '/' + next.n), (k = next));
      }
      rows.push({ n: name + (k.kids.size ? '/' : ''), deep, i: k.i });
      go(k, deep + 1);
    }
  })(root, 0);
  return rows;
}

/* ---------- names and lists ---------- */
const TOOL_NAMES = {
  pl: {
    title: 'Tytuł', statement: 'Zdanie', points: 'Punkty', text: 'Wyjaśnienie', term: 'Pojęcie', said: 'Czyjeś słowa', code: 'Kod', drawing: 'Rysunek', figure: 'Rycina', figures: 'Ryciny', graph: 'Schemat',
    layers: 'Warstwy', chart: 'Wykres', timeline: 'Oś czasu', tree: 'Pliki', live: 'Ruchomy obraz', callout: 'Dopisek', arrow: 'Strzałka', frame: 'Pole',
  },
  en: {
    title: 'Title', statement: 'Statement', points: 'Points', text: 'Explanation', term: 'Term', said: 'Somebody’s words', code: 'Code', drawing: 'Drawing', figure: 'Engraving', figures: 'Engravings', graph: 'Diagram',
    layers: 'Layers', chart: 'Chart', timeline: 'Timeline', tree: 'Files', live: 'Moving picture', callout: 'Remark', arrow: 'Arrow', frame: 'Field',
  },
};
const SK_NAMES = [...Object.keys(OWN), ...Object.keys(THEIRS)];
const skTitle = (n, lang) => (TOOL_NAMES[lang] || TOOL_NAMES.en)[n] || Kit.title(n, lang);
/* what a tool of the short answers is for stands before the first bracket of what the model reads about it */
const skBest = n => (skOf(n).best ? skOf(n).best : Kit.specOf(n).split('{')[0].trim().replace(/[.:]$/, ''));
const skSpec = n => {
  if (OWN[n]) return OWN[n].spec;
  const own = Kit.specOf(n).slice(Kit.specOf(n).indexOf('{')).replace(/^\{"tool":"\w+",/, '{');
  return THEIRS[n].at ? own.replace('"at":', `"${THEIRS[n].at}":`) : own;
};
const skShelf = () => SK_NAMES.map(n => `- ${n}${skOf(n).free ? '' : ` (${skOf(n).room.join('×')} or more)`}: ${skBest(n)}`).join('\n');
/* how the chosen tools are written, and the names of the figures when one of them needs any */
const skSpecs = (names = SK_NAMES) => {
  const list = SK_NAMES.filter(n => names.includes(n)),
    figures = list.some(n => (OWN[n] || {}).figures || n === 'memo');
  return list.map(n => `- ${n}: ${skSpec(n)}`).join('\n') + (figures ? `\nNames of the figures: ${Kit.shelf()}.` : '');
};

const SlideKit = {
  COLS, ROWS, NAMES: SK_NAMES, has: skHas, theirs: n => (OWN[n] ? null : THEIRS[n] || null), room: n => skOf(n).room, free: skFree, behind: skBehind, title: skTitle, best: skBest, shelf: skShelf, specs: skSpecs,
  clean: skClean, scene: skScene, seat: skSeat, texts: skTexts, part: skPart, layout: skLayout, tree: skTree, given: skGiven,
};
export { DIAGRAM, SlideKit }
