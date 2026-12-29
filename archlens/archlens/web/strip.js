/* strip: an explanation in two to four small pictures that are read from left to right, each with one sentence under it.

   One large picture made of symbols has to be decoded, and what it means stands somewhere else. Here every picture shows the thing itself,
   as it is in this very case: the two rows with the same order number, the bar that goes past its limit, the line of code that decides. The
   sentence under it is the explanation, so nothing is read twice; and it names the words of the message that it is about, so the page can
   light them up there.

     { who: [{ k, n, is, f, c }], n, panels: [{ h, x, say, q, <one of the kinds below> }] }
       act    who does what with whom: { in: [{ k, t, x }], go: [{ a, b, n, x, f }] }
       rows   what stands in a table, a log, a mailbox, a list: { t, f, head, r: [{ c, x, t }] }
       time   what lasts how long, and the moment that decides: { u, b: [{ n, a, b, x }], at: [{ q, n }] }
       much   amounts, drawn to scale: { u, b: [{ n, q, x }] }
       code   lines of code: [{ c, x, t }]
       fork   a condition and its two ways: { q, f, a: { on, n, x, f }, b: { … } }
       loop   what comes round again: { l: [text], mid }
       list   what is done and what waits: [{ n, x, t }]
   x is one mark everywhere: bad (it breaks, red), good (it works, green), wait (not yet, yellow), off (gone, not there).
   What takes part has one ink through all the pictures and in the sentences under them. Red and green are nobody's: they only judge.

   Everything up to "on the page" is plain data and is tested without a browser. plate.js reads and draws a strip where a picture may stand.
   Works in archlens and in Lector, which takes it from here when its page is built (npm run build in lector/web after an edit). */
const Strip = (() => {
  'use strict';
  const KINDS = ['act', 'rows', 'time', 'much', 'code', 'fork', 'loop', 'list'], MARKS = ['bad', 'good', 'wait', 'off'], INKS = ['yellow', 'blue', 'orange', 'lilac', 'mint', 'rose'], MOST = 4;
  const S = (v, n) => { let s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v : ''; s = s.replace(/\s+/g, ' ').replace(/\s*[—–]\s*(?=\p{L})/gu, ', ').trim(); if (s.length <= n) return s; const c = s.slice(0, n), i = c.lastIndexOf(' '); return (i > n * .5 ? c.slice(0, i) : c).replace(/[\s,;:(]+$/, '') + '…'; };
  const P = (v, n) => S(v, n + 8).replace(/`/g, '').slice(0, n + 1), A = v => (Array.isArray(v) ? v : []), low = s => String(s).toLowerCase();
  const mark = x => (MARKS.includes(x) ? x : x === 'done' || x === 'ok' ? 'good' : x === 'gone' ? 'off' : '');
  /* an hour is a number as well: 12:30 is 750 minutes, and is written as an hour again */
  const num = v => { if (typeof v === 'number' && isFinite(v)) return v; const s = String(v == null ? '' : v).trim(), h = /^(\d{1,2}):(\d\d)(?::(\d\d))?$/.exec(s); return h ? +h[1] * 60 + +h[2] + (h[3] ? +h[3] / 60 : 0) : /^-?\d+([.,]\d+)?$/.test(s.replace(/(\d)[ \u00a0](?=\d{3})/g, '$1')) ? +s.replace(/[ \u00a0]/g, '').replace(',', '.') : null; };

  /* ---------- what a model wrote, read with care ---------- */
  function clean(raw, fig = f => f || '') {
    if (!raw || typeof raw !== 'object') return null;
    const used = [], pick = (f, n, t) => { const g = fig(low(P(f, 40)), n, t || '', used); if (g) used.push(g); return g; }, who = [];
    for (const w of A(raw.who)) { const n = w && P(w.n, 34); if (!n || who.length > 5) continue; const k = P(w.k, 24) || n; if (who.some(x => x.k === k)) continue; who.push({ k, n, is: P(w.is, 44), f: pick(w.f, n, P(w.is, 44)), c: INKS[who.length % INKS.length] }); }
    const find = k => { const s = low(P(k, 34)); return who.find(w => low(w.k) === s) || who.find(w => low(w.n) === s) || null; };
    const some = (f, n, t) => { f = low(P(f, 40)); const g = f && Press.has(f) ? fig(f, n, t || '', []) : ''; return g && g[0] !== "'" ? g : ''; }; // a small one is a help and not a need: none is better than one that was guessed
    const read = {
      act(d) {
        const seats = []; for (const x of A(d.in)) { const l = Array.isArray(x) ? { k: x[0], t: x[1], x: x[2], f: x[3] } : typeof x === 'string' ? { k: x } : x || {}, w = find(l.k); if (w && !seats.some(s => s.k === w.k) && seats.length < 3) seats.push({ k: w.k, t: P(l.t, 60), x: mark(l.x), f: P(l.f, 30) ? some(l.f, w.n, P(l.t, 60)) : '' }); }
        const go = []; for (const x of A(d.go)) { const l = Array.isArray(x) ? { a: x[0], b: x[1], n: x[2], x: x[3], f: x[4] } : x || {}, a = find(l.a), b = find(l.b); if (!a || !b || a === b || go.length > 2) continue; for (const w of [a, b]) if (!seats.some(s => s.k === w.k) && seats.length < 3) seats.push({ k: w.k, t: '', x: '', f: '' }); if ([a, b].every(w => seats.some(s => s.k === w.k))) go.push({ a: a.k, b: b.k, n: P(l.n, 40), x: mark(l.x), f: some(l.f, P(l.n, 40)) }); }
        return seats.length ? { in: seats.sort((a, b) => who.findIndex(w => w.k === a.k) - who.findIndex(w => w.k === b.k)), go } : null; // the same one stands at the same side in every picture
      },
      rows(d) {
        const r = A(d.r || d.rows).map(x => (Array.isArray(x) ? { c: x } : typeof x === 'string' ? { c: [x] } : x || {})).map(x => ({ c: A(typeof x.c === 'string' ? [x.c] : x.c).slice(0, 4).map(v => P(v, 40).replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0')), x: mark(x.x), t: P(x.t, 60) })).filter(x => x.c.some(Boolean)).slice(0, 7), head = A(d.head).slice(0, 4).map(v => P(v, 24)), t = P(d.t, 40);
        return r.length ? { t, f: some(d.f, t), head: head.some(Boolean) ? head : [], r } : null;
      },
      time(d) {
        const b = A(d.b).map(x => x && { n: P(x.n, 40), a: num(x.a) || 0, b: num(x.b), x: mark(x.x), f: some(x.f, P(x.n, 40)), ...(x.no ? { no: x.no === 2 ? 2 : 1 } : {}) }).filter(x => x && x.n && x.b != null && x.b > x.a).slice(0, 4), at = A(d.at).map(x => x && { q: num(x.q), n: P(x.n, 40) }).filter(x => x && x.q != null).slice(0, 2);
        return b.length ? { u: P(d.u, 8), hour: d.hour === true || A(d.b).some(x => x && /^\d{1,2}:\d\d/.test(String(x.b))), b, at, ...(A(d.no).length ? { no: A(d.no).filter(Number.isFinite) } : {}) } : null;
      },
      much(d) { const b = A(d.b).map(x => x && { n: P(x.n, 44), q: num(x.q), x: mark(x.x), f: some(x.f, P(x.n, 44)) }).filter(x => x && x.n && x.q != null && x.q >= 0).slice(0, 4); return b.length && b.some(x => x.q > 0) ? { u: P(d.u, 12), b } : null; },
      code(d) { const l = A(Array.isArray(d) ? d : d.l).map(x => (typeof x === 'string' ? { c: x } : x || {})).map(x => ({ c: String(x.c == null ? '' : x.c).replace(/\t/g, '  ').replace(/\s+$/, '').slice(0, 64), x: mark(x.x), t: P(x.t, 60) })).filter(x => x.c.trim()).slice(0, 8); return l.length ? l : null; },
      fork(d) { const w = v => { const l = Array.isArray(v) ? { on: v[0], n: v[1], x: v[2], f: v[3] } : v || {}, n = P(l.n, 60); return n ? { on: P(l.on, 18), n, x: mark(l.x), f: some(l.f, n) } : null; }, a = w(d.a), b = w(d.b), q = P(d.q, 70); return q && a && b ? { q, f: some(d.f, q), a, b } : null; },
      loop(d) { const l = A(Array.isArray(d) ? d : d.l).map(x => (typeof x === 'string' ? { n: x } : Array.isArray(x) ? { n: x[0], f: x[1] } : x || {})).map(x => ({ n: P(x.n, 48), f: some(x.f, P(x.n, 48)) })).filter(x => x.n).slice(0, 4); return l.length > 1 ? { l, mid: P(d.mid, 24) } : null; },
      list(d) { const l = A(Array.isArray(d) ? d : d.l).map(x => (typeof x === 'string' ? { n: x } : x || {})).map(x => ({ n: P(x.n, 60), x: mark(x.x), t: P(x.t, 60) })).filter(x => x.n).slice(0, 5); return l.length ? l : null; }
    };
    const panels = [];
    for (const p of A(raw.panels)) {
      if (!p || typeof p !== 'object' || panels.length >= MOST) continue; const say = S(p.say, 190), kind = KINDS.find(k => p[k] && typeof p[k] === 'object'), data = kind && read[kind](p[kind]); if (!data) continue;
      panels.push({ h: P(p.h, 30), x: mark(p.x), say, q: S(p.q, 200), kind, [kind]: data });
    }
    return panels.length ? { kind: 'strip', who, n: Math.max(panels.length, Math.min(MOST, Math.round(+raw.n) || 0)), panels } : null;
  }

  /* A time that stands nowhere in what the model was told is one that it has worked out: its bar stays, drawn to scale, and no number says that it was measured.
     An example that says it is one keeps its numbers. Of hours that were made up the minutes between them stay, when those are known. */
  function sure(o, told) {
    if (!o || !o.panels || !told) return o; const has = new Set([0]), s = String(told).replace(/(\d)[\u00a0\u202f ](?=\d{3}(?!\d))/g, '$1');
    for (const m of s.match(/\d+(?:[.,]\d+)?/g) || []) has.add(+m.replace(',', '.')); const hours = new Set([...s.matchAll(/(\d{1,2})[:.](\d\d)(?!\d)/g)].map(m => m[1] * 60 + +m[2]));
    for (const p of o.panels) {
      const d = p.time; if (!d || /przykład|np\.|example|e\.g\./i.test([p.h, p.say, ...d.b.map(b => b.n), ...d.at.map(a => a.n)].join(' '))) continue;
      const ok = v => (d.hour ? hours.has(v) || v % 60 === 0 && has.has(v / 60) : has.has(+v.toFixed(3))), no = v => { if (!ok(v)) d.no = [...new Set([...(d.no || []), v])]; };
      d.b.forEach(b => { if (d.hour ? !(ok(b.a) && ok(b.b)) : !ok(b.b - b.a)) b.no = d.hour && has.has(b.b - b.a) ? 2 : 1; no(b.a); no(b.b); }); d.at.forEach(a => no(a.q));
    }
    return o;
  }

  /* What was written so far, without the lines of the pictures: { text, pic: the raw data or null, open: one of them is being written } */
  const BEGIN = /(?:^|\n)[ \t]*(?:```(?:json)?[ \t]*\n[ \t]*)?\{\s*"(?:who|p)"\s*:/, HALF = /(?:^|\n)[ \t]*(?:```(?:json)?[ \t]*\n?[ \t]*)?\{\s*(?:"(?:w(?:ho?)?|p)?"?\s*)?$/;
  const COUNT = /(?:^|\n)[ \t]*\{\s*"n"\s*:\s*(\d+)\s*\}[ \t]*(?=\n|$)/;
  const parse = s => { for (const t of [s, s.replace(/,\s*([}\]])/g, '$1')]) try { return JSON.parse(t); } catch (e) { /* the next way */ } return null; };
  function end(text, a) { let deep = 0, inq = false; for (let i = a; i < text.length; i++) { const c = text[i]; if (inq) { if (c === '\\') i++; else if (c === '"') inq = false; } else if (c === '"') inq = true; else if (c === '{') deep++; else if (c === '}' && !--deep) return i + 1; } return -1; }
  function cut(text) {
    const raw = { who: [], panels: [], n: 0 }; let rest = String(text), found = false, open = false, m;
    while ((m = BEGIN.exec(rest))) {
      found = true; const a = rest.indexOf('{', m.index), z = end(rest, a), before = rest.slice(0, m.index); let after = '';
      /* a line with a slip in its brackets costs only this one picture: the next line that begins as it should goes on */
      if (z < 0) { const nl = rest.indexOf('\n', a); if (nl < 0) { rest = before; open = true; break; } after = rest.slice(nl); }
      else { const x = parse(rest.slice(a, z)); if (x && Array.isArray(x.who)) { raw.who = x.who; raw.n = +x.n || 0; } else if (x && x.p) raw.panels.push(x.p); after = rest.slice(z).replace(/^[ \t]*\n[ \t]*```(?=\s|$)/, ''); }
      rest = before + (/^\s*\n/.test(after) || !after ? '' : '\n') + after;
    }
    if (found) rest = rest.replace(COUNT, (_, n) => { raw.n = raw.n || +n; return ''; }); // how many come, on a line of its own
    if (found && !open && HALF.test(rest)) { rest = rest.replace(HALF, ''); open = true; }
    return found ? { text: rest, pic: raw.panels.length ? raw : null, open } : null;
  }

  /* ---------- what a model is told about it ---------- */
  /* o: under (what the pictures stand under), form (another way to write them down), lone (what goes without them), names (the figures there are), many */
  const ask = (o = {}) => `THE PICTURES. Right under ${o.under || 'the first line'} stand 2 to 4 small pictures in a row, and under each of them one sentence. These sentences are the explanation itself: nothing else tells the same again. Somebody who has stopped in the middle of their work looks at them for twenty seconds, without having read the message, and knows what the matter is.
${o.form || `You give only data, one line of JSON for each picture:
{"who":[…],"n":how many pictures come}
{"p":{…the first picture…}}
{"p":{…the second…}}`}
- SHOW THE THING ITSELF, never a symbol of it and never a scheme. Two rows of a table with the same order number say "two invoices" sooner than a torn plug does; a bar that goes past a line says "too late". A picture that would fit another matter as well, or boxes with the words of the sentence in them, shows nothing: take another kind or leave it out.
- One thing in each picture, seen in three seconds: at most four things in it, at most four words on each. The pictures are one line of thought on ONE real case: what happens and where it goes wrong, why, what is different now, what still waits for them. Two that say enough are better than four.
- Choose the kind of each picture by what is quickest to see, and seldom the same twice:
  "rows" what somebody would really see there: a table, a log, a mailbox, a file, the answer of a server. {"t":"what this is, like: table invoices","f":"figure","head":["order","invoice"],"r":[["A-16","FV/80"],{"c":["A-17","FV/82"],"x":"bad","t":"why this one, at most 5 words"}]}  2 to 6 rows, 1 to 3 columns
  "time" what lasts too long, comes too late or runs at the same moment. {"u":"s","b":[{"n":"makes the PDF","f":"printer","a":0,"b":34,"x":"bad"}],"at":[{"q":30,"n":"the queue stops waiting"}]}  "a" and "b" are begin and end, numbers or hours "12:30"; "at" the moment that decides
  "much" how much, drawn to scale. {"u":"s","b":[{"n":"today","f":"hourglass","q":48,"x":"bad"},{"n":"with the index","f":"stopwatch","q":0.9,"x":"good"}]}
  "act" who does what with whom. {"in":[["R","waits 30 s","wait"],["P","makes the PDF"]],"go":[["P","R","answer after 34 s","bad","envelope"]]}  "in": 1 to 3 who stand there (their "k"), what is so with them now, a mark; "go": from, to, what passes, a mark, its figure; at most 2 between the same two
  "code" the lines that decide. [{"c":"a === b","x":"bad","t":"false: two different objects"}]  2 to 6 lines of at most 38 characters, one or two of them marked, with what they give
  "fork" a rule with two ways. {"q":"is number 881 there already?","f":"loupe","a":["yes","skips the message","good","bin"],"b":["no","makes the invoice","","invoice"]}  a way: the answer, what happens then, a mark, a figure
  "loop" what comes round again and again. {"l":[["draws the table","window"],["makes a new object","parcel"],["loads again","import"]],"mid":"9 times a second"}  3 or 4 steps with their figures
  "list" what is done and what waits. [{"n":"14 tests","x":"done"},{"n":"change in the database","x":"wait","t":"not on staging yet"}]
- "say": one whole sentence of 8 to 16 words. In everyday words, and somebody or something does something in it. It goes on from the sentence before: so, because, but, until now. It tells what the picture cannot: why it is so, or what follows. The sentences alone, without the pictures, are the complete explanation: the name, value or number that decides stands in them too, and a word that they may not know is explained where it comes first.
- "h": one to three words over it, like "Too slow", "After the fix", "Your move". Never "Step 1".
- "x" of a picture and of a thing in it: "bad" where it goes wrong, "good" where it works now, "wait" for what is not done or not decided yet, "off" for what is gone. Only what decides is marked.
- "who": only those who take part in "act", or whom several pictures name: 0 to 4, {"k":"one letter","n":"what it is, in one to three everyday words","is":"its name in the code, or what it does","f":"figure"}. Each keeps this name in every sentence, bar and row: the page gives it one colour everywhere by it.
- "q": 3 to 12 words copied exactly, letter by letter, out of the message that this picture explains: the hard ones, over which they stumbled. The page marks them there. Empty when there is no message.
- "f": the figure that shows what the thing IS, in the plain sense; empty when none fits. Only these: ${o.names || ''}
- True: real names and values. Where there are none, a small ordinary example, and "t" or "h" says so. Never a bar or number that you only worked out, as if it were measured.
- ${o.lone || 'No pictures at all when a sentence is quicker: a yes or a no, one number, one command to run, one word to translate.'}
The whole form of a picture: ${o.form ? '' : '{"p":'}{"h":"…","x":"…","say":"…","q":"…","rows, time, much, act, code, fork, loop or list":…}${o.form ? '' : '}'}`;

  /* the same in words: for who does not see it, for the voice, and for a model that is asked about it later */
  const TOLD = {
    act: (d, w) => [...d.in.map(s => [w(s.k), s.t].filter(Boolean).join(': ')), ...d.go.map(g => `${w(g.a)} → ${w(g.b)}${g.n ? ': ' + g.n : ''}${g.x === 'bad' ? ' ✗' : ''}`)],
    rows: d => [d.t, ...d.r.map(r => r.c.filter(Boolean).join(' | ') + (r.x === 'bad' ? ' ✗' : r.x === 'good' ? ' ✓' : '') + (r.t ? ` (${r.t})` : ''))],
    time: d => (d.u || d.hour ? [...d.b.map(b => (b.no ? b.n + (b.no === 2 ? `: ${number(b.b - b.a)}\u00a0min` : '') : `${b.n}: ${show(b.a, d)}-${show(b.b, d)}`)), ...d.at.map(a => ((d.no || []).includes(a.q) ? a.n : `${a.n}: ${show(a.q, d)}`))] : [...d.b, ...d.at].map(x => x.n)), much: d => d.b.map(b => `${b.n}: ${number(b.q)} ${d.u}`.trim()),
    code: l => l.map(x => x.c + (x.t ? `  (${x.t})` : '')), fork: d => [d.q, `${d.a.on}: ${d.a.n}`, `${d.b.on}: ${d.b.n}`], loop: d => [d.l.map(x => x.n).join(' → ') + ' → …', d.mid], list: l => l.map(x => `${x.x === 'good' ? '✓' : x.x === 'bad' ? '✗' : '○'} ${x.n}${x.t ? ', ' + x.t : ''}`)
  };
  let comma = false; // Polish writes 0,9
  const number = v => { const a = Math.abs(v), s = String(+(+v).toFixed(a < 1 ? 3 : 2)), [w, f] = s.split('.'); return (a >= 10000 ? w.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') : w) + (f ? (comma ? ',' : '.') + f : ''); };
  const show = (v, d) => (d.hour ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : `${number(v)}${d.u ? '\u00a0' + d.u : ''}`);
  const told = (o, lang) => { comma = lang === 'pl'; const w = k => (o.who.find(x => x.k === k) || { n: k }).n; return o.panels.map((p, i) => `${i + 1}. ${p.h ? p.h + ': ' : ''}${p.say} [${TOLD[p.kind](p[p.kind], w).filter(Boolean).join('; ')}]`).join('\n'); };
  const words = o => o.panels.map(p => p.say.replace(/`/g, '')).filter(Boolean);

  /* ---------- on the page: setting type ---------- */
  const SANS = '"Schibsted Grotesk",system-ui,sans-serif', HEAD = 'Gloock,Georgia,serif', SAY = '"Libre Caslon Text",Georgia,serif', MONO = '"Spline Sans Mono",ui-monospace,monospace';
  const F = { b: z => `700 ${z}px ${SANS}`, t: z => `400 ${z}px ${SANS}`, v: z => `400 ${z}px ${HEAD}`, i: z => `italic 400 ${z}px ${SAY}`, m: z => `500 ${z}px ${MONO}` };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), n1 = v => (+v).toFixed(1);
  let ctx = null; const wide = (s, font) => { if (!ctx) ctx = document.createElement('canvas').getContext('2d'); ctx.font = font; return ctx.measureText(s).width; };
  /* words into lines of a width; a long name breaks where its next word begins, and what still has no room ends with dots */
  const wordsIn = s => String(s || '').split(/[^\S\u00a0]+/).filter(Boolean), pieces = x => x.split(/(?<=[\p{Ll}\d])(?=\p{Lu})|(?<=[-/_.])(?=.)/u);
  function lines(s, font, w, most = 3) {
    const parts = wordsIn(s).flatMap(x => { if (wide(x, font) <= w) return [[x, ' ']]; const l = pieces(x); return l.map((p, i) => [p, i ? '' : ' ']); }), out = []; let l = '';
    for (const [x, glue] of parts) { const t = l ? l + glue + x : x; if (l && wide(t, font) > w) { out.push(l); l = x; } else l = t; } if (l) out.push(l);
    if (out.length > most) { out.length = most; out[most - 1] += '…'; } return out.map(x => { while (x.length > 2 && wide(x, font) > w + 1) x = x.slice(0, -2).trimEnd() + '…'; return x; });
  }
  const put = (L, x, y, font, z, o = {}) => (L.length ? `<text x='${n1(x)}' y='${n1(y)}' text-anchor='${o.a || 'middle'}' style='font:${esc(font(z))};fill:${o.c || Press.C.ink}'${o.o ? ` opacity='${o.o}'` : ''}${o.h ? ` paint-order='stroke' stroke='#f7f4ed' stroke-width='5' stroke-linejoin='round'` : ''} xml:space='preserve'>${L.map((s, i) => `<tspan x='${n1(x)}' dy='${i ? n1(z * 1.24) : 0}'>${esc(s)}</tspan>`).join('')}</text>` : '');

  /* ---------- one picture: every kind gives back its shapes and how tall it is ---------- */
  function svg(p, W, o, seed = 1, lang = '') {
    comma = lang === 'pl';
    const C = Press.C, ink = C.ink, RED = Press.INK.red, GREEN = C.green, YEL = Press.INK.yellow, id = 'st' + Press.hash(JSON.stringify(p) + W + seed).toString(36), tiles = new Map();
    const tile = c => { if (!tiles.has(c)) tiles.set(c, `${id}t${tiles.size}`); return `url(#${tiles.get(c)})`; }, of = k => o.who.find(w => w.k === k), INK = c => Press.INK[c] || c;
    /* the ink of who is named in a text: the bar "RabbitMQ czeka" has the colour that RabbitMQ has everywhere */
    const inkOf = t => { const w = o.who.find(x => low(t).includes(low(x.n))); return w ? INK(w.c) : Press.INK.kraft; }, tone = x => (x === 'bad' ? RED : x === 'good' ? GREEN : x === 'wait' ? YEL : '');
    const cut2 = (x, y, w, h, s = 1, amp = 1.1) => Press.cut(Press.box(x, y, w, h), seed * 7 + s * 31, amp, 14), paper = (x, y, w, h, fill, s = 1, line = 1.8) => `<path d='${cut2(x, y, w, h, s)}' fill='${fill}'${line ? ` stroke='${ink}' stroke-width='${line}'` : ''}/>`;
    const fig = (f, x, y, z, c, mk = '') => { let g = f; if (mk === 'bad' && /^[a-z0-9]+$/.test(g) && Press.has(g + '!')) g += '!'; return `<g${mk === 'off' ? " opacity='.28'" : ''}>${Press.figure(g, x, y, z, { color: mk === 'bad' ? RED : c, res: 1.5 })}</g>`; };
    /* what is judged carries a seal: a cross, a tick, a clock. The sign says it too, not only its colour */
    const seal = (x, y, mk, r = 12) => (mk === 'bad' || mk === 'good' || mk === 'wait' ? `<g><circle cx='${n1(x)}' cy='${n1(y)}' r='${r}' fill='${tone(mk)}' stroke='${ink}' stroke-width='1.8'/><path d='${mk === 'bad' ? `M${n1(x - r * .36)} ${n1(y - r * .36)}l${n1(r * .72)} ${n1(r * .72)}m0 ${n1(-r * .72)}l${n1(-r * .72)} ${n1(r * .72)}` : mk === 'good' ? `M${n1(x - r * .45)} ${n1(y + r * .04)}l${n1(r * .32)} ${n1(r * .34)}l${n1(r * .56)} ${n1(-r * .7)}` : `M${n1(x)} ${n1(y - r * .5)}V${n1(y)}l${n1(r * .4)} ${n1(r * .24)}`}' fill='none' stroke='${mk === 'wait' ? ink : '#fffdf7'}' stroke-width='2.6' stroke-linecap='round' stroke-linejoin='round'/></g>` : '');
    /* an arrow along a line or a curve. A bad one does not arrive: it is broken and crossed */
    const arrow = (a, b, mk, q) => { const c = mk === 'bad' ? RED : ink, from = q || a, L = Math.atan2(b[1] - from[1], b[0] - from[0]), d = q ? `M${a.map(n1)}Q${q.map(n1)} ${b.map(n1)}` : `M${a.map(n1)}L${b.map(n1)}`, head = [[0, 0], [-13, -7], [-9.5, 0], [-13, 7]].map(([u, v]) => n1(b[0] + u * Math.cos(L) - v * Math.sin(L)) + ' ' + n1(b[1] + u * Math.sin(L) + v * Math.cos(L))).join('L'), mid = q ? [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return `<path d='${d}' fill='none' stroke='${c}' stroke-width='3' stroke-linecap='round'${mk === 'bad' ? " stroke-dasharray='6 7'" : ''}/><path d='M${head}Z' fill='${c}'/>` + (mk === 'bad' ? seal(mid[0], mid[1], 'bad', 10) : ''); };
    /* a name with the ink of who it is under it, as with a marker */
    const named = (n, x, y, w, c, a = 'middle') => { const L = lines(n, F.b(14.5), w, 2); return { h: L.length * 18, s: (c ? L.map((l, i) => { const q = wide(l, F.b(14.5)); return `<rect x='${n1(a === 'middle' ? x - q / 2 - 3 : x - 3)}' y='${n1(y + i * 18 - 4)}' width='${n1(q + 6)}' height='8' fill='${c}'/>`; }).join('') : '') + put(L, x, y, F.b, 14.5, { a }) }; };

    const K = {
      act(d) {
        const n = d.in.length, go = d.go, X = {}, narrow = n === 3 && W < 470; let s = '';
        const face = (t, x, y, z) => fig(t.f || of(t.k).f, x, y, z, INK(of(t.k).c), t.x) + seal(x + z * .4, y - z * .36, t.x);
        if (narrow) { /* one under another, with what passes between them beside the arrow */
          let y = 6; const z = 62, tx = z + 20; d.in.forEach((t, i) => { const w = of(t.k), N = named(w.n, tx, y + 15, W - tx - 8, INK(w.c), 'start'), L = lines(t.t || w.is, F.t(13.5), W - tx - 6, 3), h = Math.max(z, N.h + L.length * 17 + 4), off = Math.max(0, (h - N.h - L.length * 17) / 2); s += face(t, z / 2 + 6, y + h / 2, z) + `<g transform='translate(0 ${n1(off)})'>${N.s}${put(L, tx, y + 14 + N.h, F.t, 13.5, { a: 'start' })}</g>`; X[t.k] = y + h; y += h;
            const g = go.find(q => i < n - 1 && [q.a, q.b].every(k => [t.k, d.in[i + 1].k].includes(k))); if (i < n - 1) { if (g) { const G = lines(g.n, F.i(13.5), W - tx - 6, 2), up = g.a !== t.k; s += arrow(up ? [z / 2 + 6, y + 38] : [z / 2 + 6, y + 6], up ? [z / 2 + 6, y + 6] : [z / 2 + 6, y + 38], g.x) + put(G, tx, y + 27 - (G.length - 1) * 8, F.i, 13.5, { a: 'start', c: g.x === 'bad' ? '#b23a1c' : ink }); y += 44; } else y += 12; } });
          return { s, h: y + 6 };
        }
        const z = n === 1 ? Math.min(132, W * .46) : n === 2 ? Math.min(112, W * .3) : Math.min(108, W * .17), cw = W / n, far = go.find(g => Math.abs(d.in.findIndex(t => t.k === g.a) - d.in.findIndex(t => t.k === g.b)) > 1 && g.x === 'bad') || go.find(g => Math.abs(d.in.findIndex(t => t.k === g.a) - d.in.findIndex(t => t.k === g.b)) > 1), pairs = {}; go.forEach(g => { const k = [g.a, g.b].sort().join('|'); (pairs[k] = pairs[k] || []).push(g); });
        const two = Object.values(pairs).some(l => l.length > 1), pad = n === 2 ? z / 2 + 8 : 0, gap = (n === 2 ? W - 2 * pad : cw) - z, GL = g => lines(g.n, F.i(13.5), Math.max(64, gap - 2), 3), top = far ? (far.x === 'bad' ? 66 : 54) : two ? Math.max(8, ...Object.values(pairs).filter(l => l.length > 1).map(l => GL(l[0]).length * 16.7 + 32 - z / 2)) : 8, cy = top + z / 2; let h = 0;
        /* the names stand below what is written between the two */
        const low1 = Math.max(top + z + 20, ...Object.values(pairs).filter(l => Math.abs(d.in.findIndex(t => t.k === l[0].a) - d.in.findIndex(t => t.k === l[0].b)) === 1).map(l => { const g = l[1] || l[0], y = l[1] ? cy + 40 : cy + (g.f ? 33 : -40); return y + (GL(g).length - 1) * 16.7 + 24; }));
        d.in.forEach((t, i) => { const x = n === 2 ? (i ? W - pad : pad) : cw * (i + .5), w = of(t.k), tw = n === 1 ? W - 16 : n === 2 ? W / 2 - 12 : cw - 12, nx = n === 2 ? (i ? W - W / 4 : W / 4) : x, N = named(w.n, nx, low1, tw, INK(w.c)), L = lines(t.t || (n === 1 ? w.is : ''), F.t(13.5), tw, 3); X[t.k] = x; s += face(t, x, cy, z) + N.s + put(L, nx, low1 + N.h, F.t, 13.5); h = Math.max(h, low1 - 8 + N.h + L.length * 17); });
        for (const l of Object.values(pairs)) l.slice(0, 2).forEach((g, j) => { const a = X[g.a], b = X[g.b], dir = b > a ? 1 : -1, r = z / 2 + 5, near = Math.abs(d.in.findIndex(t => t.k === g.a) - d.in.findIndex(t => t.k === g.b)) === 1, room = Math.abs(b - a) - z - 6, c = g.x === 'bad' ? '#b23a1c' : ink, mx = (a + b) / 2;
          if (!near) { const G = lines(g.n, F.i(13.5), W * .4, 1); s += arrow([a + dir * z * .3, top - 2], [b - dir * z * .3, top - 2], g.x, [mx, top - 62]) + put(G, mx, top - (g.x === 'bad' ? 50 : 41), F.i, 13.5, { c }); return; } // above the arrow, and above its cross
          const y = l.length > 1 ? cy + (j ? 20 : -20) : cy + (g.f ? 12 : 0), G = GL(g); s += arrow([a + dir * r, y], [b - dir * r, y], g.x);
          if (l.length === 1 && g.f) s += fig(g.f, mx, y - 27, Math.min(44, room), Press.INK.kraft, g.x === 'bad' ? 'bad' : '') + put(G, mx, y + 21, F.i, 13.5, { c }); else s += j ? put(G, mx, y + 20, F.i, 13.5, { c }) : put(G, mx, y - (g.x === 'bad' ? 14 : 9) - (G.length - 1) * 16.7, F.i, 13.5, { c }); });
        return { s, h: h + 8 };
      },
      rows(d) {
        const cols = Math.max(d.head.length, ...d.r.map(r => r.c.length)), tight = W < 290, pad = tight ? 8 : 12, gut = tight ? 9 : 14, end2 = d.r.some(r => r.x === 'bad' || r.x === 'good' || r.x === 'wait') ? 26 : 4, room = W - 8 - pad * 2 - end2, one = cols === 1; let z = 14; /* plain words are set as words, and only what comes out of a machine as code */
        const FN = Array.from({ length: cols }, (_, i) => (/[_=/{}<>:]|\d/.test(d.r.map(r => r.c[i] || '').join(' ').replace(/ \w\b/g, '')) ? F.m : F.t));
        const need = q => Array.from({ length: cols }, (_, i) => Math.max(18, wide(d.head[i] || '', F.i(12.5)), ...d.r.map(r => wide(r.c[i] || '', FN[i](q))))); let w = need(z); const sum = () => w.reduce((a, b) => a + b, 0) + (cols - 1) * gut; while (sum() > room && z > 11.5) { z -= .5; w = need(z); } /* too wide: a column gives what it can by breaking between words, and no word is cut while another column has room */
        const has = room - (cols - 1) * gut, all = l => l.reduce((a, b) => a + b, 0), least = w.map((v, i) => Math.min(v, Math.max(18, ...wordsIn(d.head[i]).map(t => wide(t, F.i(12.5))), ...d.r.flatMap(r => wordsIn(r.c[i]).flatMap(pieces).map(t => wide(t, FN[i](z))))))); if (all(w) > has) w = all(least) >= has ? least.map(v => v * has / all(least)) : w.map((v, i) => least[i] + (v - least[i]) * (has - all(least)) / (all(w) - all(least))); const spare = Math.max(0, room - sum()) / cols, at = i => 4 + pad + w.slice(0, i).reduce((a, b) => a + b + gut + spare, 0);
        let y = 6, s = '', body = ''; const name = d.t ? lines(d.t, F.b(13.5), W - (d.f ? 62 : 30), 2) : [], bar = 14 + name.length * 16, top = d.t ? bar + 4 : 6; y += top; if (d.head.length) { const hd = d.head.map((t, i) => lines(t, F.i(12.5), w[i] + 6, 2)); hd.forEach((l, i) => { body += put(l, at(i), y + 13, F.i, 12.5, { a: 'start', o: .75 }); }); y += 5 + 15 * Math.max(1, ...hd.map(l => l.length)); }
        d.r.forEach((r, i) => { const gap = r.c.join('').replace(/[….\s]/g, '') === '', L = r.c.map((v, j) => lines(v, FN[j](z), one ? room : w[j] + 6, 3)), n = Math.max(1, ...L.map(l => l.length)), note = lines(r.t, F.i(13), room, 2), h = gap ? 16 : 11 + n * z * 1.24 + note.length * 16;
          if (r.x && r.x !== 'off') body += `<rect x='7' y='${n1(y)}' width='${n1(W - 14)}' height='${n1(h)}' fill='${tile(tone(r.x))}' opacity='${r.x === 'wait' ? .9 : .5}'/>`; else if (i) body += `<path d='M12 ${n1(y)}H${n1(W - 12)}' stroke='${ink}' stroke-width='1' opacity='.28'/>`;
          L.forEach((l, j) => { body += put(l, at(j), y + 5 + z, FN[j], z, { a: 'start', o: r.x === 'off' ? .4 : 0 }); }); if (r.x === 'off' && !gap) body += `<path d='M12 ${n1(y + h / 2)}H${n1(W - 12 - end2)}' stroke='${ink}' stroke-width='1.6' opacity='.6'/>`; body += put(note, at(0), y + 6 + n * z * 1.24 + 13, F.i, 13, { a: 'start' }) + seal(W - 21, y + h / 2, r.x, 9.5); y += h; });
        const H = y + 6; s = `<path d='${cut2(9, 9, W - 11, H - 4, 4)}' fill='${ink}' opacity='.16'/>` + paper(4, 4, W - 8, H - 4, C.sheet, 2); if (d.t) s += `<path d='${cut2(4, 4, W - 8, bar, 3, .6)}' fill='${ink}'/>` + (d.f ? `<rect x='10' y='7' width='24' height='24' fill='${C.sheet}'/>` + fig(d.f, 22, 19, 21, inkOf(d.t)) : '') + put(name, d.f ? 42 : 14, 24, F.b, 13.5, { a: 'start', c: C.sheet }); return { s: s + body, h: H + 6 };
      },
      time(d) {
        const max = Math.max(...d.b.map(b => b.b), ...d.at.map(a => a.q)), min = d.hour ? Math.min(...d.b.map(b => b.a), ...d.at.map(a => a.q)) : 0, x0 = 8, X = v => x0 + (v - min) / (max - min || 1) * (W - 30), lim = d.at.length ? Math.min(...d.at.map(a => a.q)) : null; let s = '', y = 8; const flags = [];
        d.at.forEach((a, i) => { const L = lines(a.n, F.b(13), W * .62, 2), x = X(a.q), left = x > W * .5; flags.push({ x, y, h: L.length * 16.5 }); s += put(L, left ? x - 9 : x + 9, y + 12, F.b, 13, { a: left ? 'end' : 'start', c: '#b23a1c' }); y += L.length * 16.5 + 5; }); y += d.at.length ? 4 : 0;
        /* without a unit the numbers say only what comes before what, so none of them is printed; the line of a moment stops where a name stands */
        const plain = !d.u && !d.hour, names = []; let bars = ''; d.b.forEach((b, i) => {
          const w = o.who.find(q => low(b.n).includes(low(q.n))), f = b.f || (w && w.f[0] !== "'" ? w.f : ''), c = b.x === 'good' ? GREEN : b.x === 'wait' ? YEL : inkOf(b.n), fz = f ? 34 : 0, v = b.no === 2 ? `${number(b.b - b.a)}\u00a0min` : plain || b.no ? '' : d.hour ? `${show(b.a, d)}–${show(b.b, d)}` : show(b.b - b.a, d), vw = v ? wide(v, F.v(20)) : 0, tx = x0 + (fz ? fz + 6 : 0), L = lines(b.n, F.b(14), W - tx - 8, 2), last = wide(L[L.length - 1], F.b(14)), beside = !v || tx + last + 10 + vw < W - 4, rows = L.length * 17 + (beside ? 0 : 20), h = Math.max(fz, rows + 4), t0 = y + (h - rows) / 2, a = X(b.a), e = X(b.b), over = b.x === 'bad' && lim != null && b.b > lim && b.a < lim;
          if (fz) bars += fig(f, x0 + fz / 2, y + h / 2, fz, c); bars += put(L, tx, t0 + 14, F.b, 14, { a: 'start', h: 1 }) + put(v ? [v] : [], beside ? tx + last + 10 : tx, t0 + (beside ? L.length * 17 - 2 : L.length * 17 + 16), F.v, 20, { a: 'start', c: b.x === 'bad' ? '#b23a1c' : ink, h: 1 }); names.push([y - 3, y + h + 1, Math.max(...L.map(t => wide(t, F.b(14))), beside ? last + 10 + vw : vw) + tx + 4]); y += h + 5;
          /* what goes past the limit is red, what was in time is not */
          s += over ? paper(a, y, X(lim) - a, 22, tile(c), i + 2) + paper(X(lim), y, e - X(lim), 22, tile(RED), i + 6) : paper(a, y, Math.max(4, e - a), 22, tile(b.x === 'bad' ? RED : c), i + 2); y += 22 + 13; });
        flags.forEach(f => { let from = f.y, line = ''; names.filter(q => q[2] > f.x).forEach(q => { if (q[0] - from > 3) line += `M${n1(f.x)} ${n1(from)}V${n1(q[0])}`; from = q[1]; }); s += `<path d='${line}M${n1(f.x)} ${n1(from)}V${n1(y)}' stroke='#b23a1c' stroke-width='2.4' stroke-dasharray='5 4'/>`; }); s += bars + `<path d='M${x0} ${n1(y)}H${n1(X(max))}' stroke='${ink}' stroke-width='1.8'/>`; const ticks = plain ? [] : [min, ...d.at.map(a => a.q), max].filter((v, i, l) => l.indexOf(v) === i && !(d.no || []).includes(v)), at = []; ticks.sort((a, b) => (d.at.some(q => q.q === b) ? 1 : 0) - (d.at.some(q => q.q === a) ? 1 : 0)).forEach(v => { const t = show(v, d), w = wide(t, F.t(12.5)), x = Math.max(x0 + w / 2 - 4, Math.min(W - w / 2 - 6, X(v))); if (at.some(q => Math.abs(q[0] - x) < (q[1] + w) / 2 + 8)) return; at.push([x, w]); s += `<path d='M${n1(X(v))} ${n1(y - 4)}v8' stroke='${ink}' stroke-width='1.8'/>` + put([t], x, y + 18, F.t, 12.5); });
        return { s, h: y + (plain ? 10 : 26) };
      },
      much(d) {
        const max = Math.max(...d.b.map(b => b.q)); let y = 8, s = '';
        d.b.forEach((b, i) => {
          const v = number(b.q) + (d.u ? '\u00a0' + d.u : ''), z = 27, vw = wide(v, F.v(z)) + 12, fz = b.f ? 38 : 0, tx = 7 + (fz ? fz + 7 : 0), L = lines(b.n, F.b(14.5), W - tx - 8, 2), full = W - 14, w = Math.max(3, b.q / max * full), inside = w > full - vw, c = tone(b.x) || inkOf(b.n), h = Math.max(fz, L.length * 18);
          if (fz) s += fig(b.f, 7 + fz / 2, y + h / 2, fz, c); s += put(L, tx, y + h / 2 + 5 - (L.length - 1) * 9, F.b, 14.5, { a: 'start' }); y += h + 5; s += paper(7, y, w, 34, tile(c), i + 2) + put([v], inside ? 7 + w - 10 : 7 + w + 9, y + 27, F.v, z, { a: inside ? 'end' : 'start' }); y += 34 + 15;
        });
        return { s, h: y - 4 };
      },
      code(l) {
        let z = 14; const room = W - 30; while (z > 10 && Math.max(...l.map(x => wide(x.c, F.m(z)))) > room) z -= .5; let y = 14, s = ''; l.forEach(x => { const N = lines(x.t, F.i(13.5), room - 18, 2), h = z * 1.55 + (N.length ? N.length * 16.5 + 5 : 0); if (x.x && x.x !== 'off') s += `<rect x='5' y='${n1(y)}' width='${n1(W - 10)}' height='${n1(h)}' fill='${tone(x.x)}' opacity='${x.x === 'wait' ? .3 : .42}'/><rect x='5' y='${n1(y)}' width='5' height='${n1(h)}' fill='${tone(x.x)}'/>`; let c = x.c; while (c.length > 3 && wide(c, F.m(z)) > room) c = c.slice(0, -2) + '…'; s += put([c], 16, y + z * 1.13, F.m, z, { a: 'start', c: '#f7f4ec', o: x.x === 'off' ? .45 : x.x || !l.some(q => q.x) ? 0 : .78 }); if (N.length) s += put(['↳'], 18, y + z * 1.55 + 11, F.t, 13, { a: 'start', c: YEL }) + put(N, 34, y + z * 1.55 + 11, F.i, 13.5, { a: 'start', c: '#f5d98a' }); y += h + 1; }); return { s: paper(4, 4, W - 8, y + 6, ink, 2, 0) + s, h: y + 16 };
      },
      fork(d) {
        const fz = d.f ? 54 : 0, tw = W - fz - 40, Q = lines(d.q, F.b(15), tw, 3), qh = Math.max(fz, Q.length * 19) + 16, mid = W / 2, c = [W * .25, W * .75]; let s = paper(8, 6, W - 16, qh, tile(YEL), 2) + (d.f ? fig(d.f, 18 + fz / 2, 6 + qh / 2, fz, C.sheet) : '') + put(Q, d.f ? fz + 28 : mid, 6 + qh / 2 + 5 - (Q.length - 1) * 9.3, F.b, 15, { a: d.f ? 'start' : 'middle' }), H = 0; const y = qh + 6;
        [d.a, d.b].forEach((w, i) => { const x = c[i], t = w.on, sw = wide(t, F.v(19)) + 20, z = w.f ? Math.min(74, W * .22) : 0, y2 = y + 54, L = lines(w.n, F.b(14.5), W / 2 - 16, 4); s += arrow([mid + (i ? 1 : -1) * W * .12, y + 2], [x, y2 - 4], '') + (t ? `<g>${paper(x + (i ? 1 : -1) * 22 - sw / 2, y + 8, sw, 28, w.x ? tone(w.x) : C.sheet, i + 5)}${put([t], x + (i ? 1 : -1) * 22, y + 29, F.v, 19, { c: w.x === 'bad' || w.x === 'good' ? '#fffdf7' : ink })}</g>` : ''); if (w.f) s += fig(w.f, x, y2 + z / 2, z, inkOf(w.n), w.x === 'off' ? 'off' : w.x === 'bad' ? 'bad' : ''); s += put(L, x, y2 + z + 18, F.b, 14.5); H = Math.max(H, y2 + z + 12 + L.length * 18); }); return { s, h: H + 8 };
      },
      loop(d) {
        /* two: one above the other. Three and four: the first on top, the next to its right, and so round. What goes round stands in the middle, above the boxes at the sides */
        const n = d.l.length, bw = Math.min(136, W * .42), Z = 13.5, fz = d.l.some(x => x.f) ? 40 : 0;
        const B = d.l.map(t => { const L = lines(t.n, F.b(Z), bw - 16, 3); return { f: t.f, L, w: Math.max(...L.map(l => wide(l, F.b(Z)))) + 20, h: L.length * 17 + 13 }; });
        const cx = W / 2, side = W / 2 - bw / 2 - 3, free = n === 2 ? W * .5 : 2 * side - Math.max(fz, 24) - 14; let z = 21, L = [];
        if (d.mid) { while (z > 13 && (Math.max(...d.mid.split(' ').map(x => wide(x, F.v(z)))) > free || lines(d.mid, F.v(z), free, 9).length > 3)) z -= 1; L = lines(d.mid, F.v(z), free, 3); }
        const tall = L.length * z * 1.24, gap = Math.max(26, n === 2 ? tall + 22 : tall - fz + 16), row = y => i => y + fz + B[i].h / 2, y1 = 4 + fz + B[0].h + gap, sides = n === 2 ? [] : n === 3 ? [1, 2] : [1, 3], low1 = sides.length ? Math.max(...sides.map(i => B[i].h)) : 0;
        const pos = [[cx, row(4)(0)]]; if (n === 2) pos.push([cx, row(y1)(1)]); else { pos.push([cx + side, row(y1)(1)]); if (n === 4) pos.push([cx, row(y1 + fz + low1 + (fz ? 6 : 24))(2)]); pos.push([cx - side, row(y1)(n - 1)]); }
        const up = i => [pos[i][0], pos[i][1] - B[i].h / 2 - (B[i].f ? fz + 3 : 0) - 5], down = i => [pos[i][0], pos[i][1] + B[i].h / 2 + 5], right = i => [pos[i][0] + B[i].w / 2 + 5, pos[i][1]], left = i => [pos[i][0] - B[i].w / 2 - 5, pos[i][1]], corner = (a, b) => [pos[a][0], pos[b][1]], last = n - 1; let s = '';
        const bow = (a, b, k) => { s += arrow(a, b, '', k); };
        if (n === 2) { const m = (pos[0][1] + pos[1][1]) / 2, out = Math.min(cx - 6, Math.max(B[0].w, B[1].w) / 2 + 62); bow(right(0), right(1), [cx + out, m]); bow(left(1), left(0), [cx - out, m]); }
        else { bow(right(0), up(1), corner(1, 0)); if (n === 4) { bow(down(1), right(2), corner(1, 2)); bow(left(2), down(3), corner(3, 2)); } else bow(down(1), down(2), [cx, Math.max(down(1)[1], down(2)[1]) + 40]); bow(up(last), left(0), corner(last, 0)); }
        B.forEach((b, i) => { s += paper(pos[i][0] - b.w / 2, pos[i][1] - b.h / 2, b.w, b.h, i ? C.sheet : tile(YEL), i + 3) + (b.f ? fig(b.f, pos[i][0], pos[i][1] - b.h / 2 - fz / 2 - 1, fz, i ? Press.INK.kraft : YEL) : '') + put(b.L, pos[i][0], pos[i][1] + 5 - (b.L.length - 1) * 8.4, F.b, Z); });
        if (L.length) s += put(L, cx, (n === 2 ? y1 - 12 : y1 + fz - 5) - tall + z * .95, F.v, z, { c: p.x === 'bad' ? '#b23a1c' : ink });
        return { s, h: Math.max(...pos.map((q, i) => q[1] + B[i].h / 2)) + (n === 3 ? 30 : 6) };
      },
      list(l) {
        let y = 8, s = ''; l.forEach((x, i) => { const L = lines(x.n, F.b(15), W - 56, 3), T = lines(x.t, F.t(13.5), W - 56, 2), h = Math.max(28, L.length * 18.6 + T.length * 17 + 4); if (x.x === 'wait' || x.x === 'bad') s += `<path d='${cut2(3, y - 3, W - 6, h + 10, i + 3)}' fill='${tile(tone(x.x))}' opacity='${x.x === 'bad' ? .5 : .85}'/>`; const by = y + 3; s += paper(12, by, 22, 22, C.sheet, i + 9, 2.2); if (x.x === 'good') s += `<path d='M16 ${by + 11}l6 7l13 -18' fill='none' stroke='${GREEN}' stroke-width='4.4' stroke-linecap='round' stroke-linejoin='round'/>`; else if (x.x === 'bad') s += `<path d='M16 ${by + 4}l14 14m0 -14l-14 14' stroke='${RED}' stroke-width='4' stroke-linecap='round'/>`; s += put(L, 46, y + 18, F.b, 15, { a: 'start', o: x.x === 'good' ? .72 : 0 }) + put(T, 46, y + 18 + L.length * 18.6, F.t, 13.5, { a: 'start' }); y += h + 15; }); return { s, h: y };
      }
    };
    const { s, h } = K[p.kind](p[p.kind]), H = Math.ceil(h);
    return `<svg class='cs-svg' viewBox='0 0 ${W} ${H}' width='${W}' height='${H}' role='img' aria-label='${esc(TOLD[p.kind](p[p.kind], k => of(k).n).filter(Boolean).join('; ').slice(0, 600))}'><defs>${[...tiles].map(([c, t]) => `<pattern id='${t}' patternUnits='userSpaceOnUse' width='170' height='170'><image href='${Press.tile(c)}' width='170' height='170'/></pattern>`).join('')}</defs>${s}</svg>`;
  }

  /* ---------- the pictures beside each other ---------- */
  const broad = p => p.kind === 'act' && p.act.in.length === 3; // three who take part need the room of two pictures
  /* how many stand in a row, and how many places each one takes: as large as they can be read, and no hole at the end */
  function places(panels, n, W) {
    const span = Array.from({ length: n }, (_, i) => (panels[i] && broad(panels[i]) ? 2 : 1)), all = span.reduce((a, b) => a + b, 0), cols = W / all >= 236 ? all : W >= 480 ? 2 : 1; if (cols === all || cols === 1) return { cols, span: span.map(s => Math.min(s, cols)) };
    let free = cols; const out = []; span.forEach((s, i) => { s = Math.min(s, cols); if (s > free) { out[i - 1] += free; free = cols; } out.push(s); free = free - s || cols; }); if (free < cols) out[out.length - 1] += free; return { cols, span: out };
  }
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  /* whom the pictures show: the colour of a name means something only when it can be found in one of them */
  const shown = spec => spec.who.filter(w => spec.panels.some(p => (p.act ? p.act.in.some(s => s.k === w.k) : low(JSON.stringify(p[p.kind])).includes(low(w.n)))));
  /* a sentence with who it names marked in their ink, and with its code as code */
  function saying(host, say, who) {
    const stem = n => n.split(' ').map(x => (x.length > 4 && /^\p{L}+$/u.test(x) ? `${x.slice(0, -2)}\\p{L}{0,4}` : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('\\s+'), all = who.filter(w => w.n.length > 2).sort((a, b) => b.n.length - a.n.length), re = all.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${all.map(w => `(${stem(w.n)})`).join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null;
    const text = (h, s) => { if (!re) { h.append(s); return; } let i = 0; for (const m of s.matchAll(re)) { h.append(s.slice(i, m.index)); const e = el('span', 'cs-who', m[0]); e.style.setProperty('--cs', Press.INK[all[m.slice(1).findIndex(Boolean)].c]); h.append(e); i = m.index + m[0].length; } h.append(s.slice(i)); };
    say.split(/(`[^`]+`)/).forEach(s => { if (/^`[^`]+`$/.test(s)) { const c = el('code'); text(c, s.slice(1, -1)); host.append(c); } else text(host, s); });
  }
  /* into the page. Called again with more pictures, it leaves alone those that stand. how: lang, open (more are coming), touch(i, on) a picture is looked at, go(i) its number was pressed */
  function draw(host, spec, how = {}) {
    let box = host.querySelector(':scope > .cs'); if (!box) { host.replaceChildren(); box = el('div', 'cs'); host.append(box); if (typeof ResizeObserver !== 'undefined') { box.cs = { spec, how, w: 0 }; new ResizeObserver(() => lay(box)).observe(host); } } box.cs = { ...(box.cs || {}), spec, how, w: 0 }; lay(box);
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { box.cs.w = 0; box.querySelectorAll('.cs-p').forEach(e => { e.dataset.s = ''; }); lay(box); });
    return { el: box, count: spec.panels.length };
  }
  function lay(box) {
    const { spec, how } = box.cs, W = Math.round(box.clientWidth || box.parentElement && box.parentElement.clientWidth || 640); if (W < 120 || Math.abs(W - box.cs.w) < 2) return; box.cs.w = W;
    const n = how.open ? Math.max(spec.n, spec.panels.length) : spec.panels.length, { cols, span } = places(spec.panels, n, W), gap = 12; box.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`; box.dataset.cols = cols; box.classList.toggle('told', how.at >= 0); const name = (b, i) => { b.textContent = how.at === i ? (how.lang === 'pl' ? 'Zwiń ↑' : 'Close ↑') : how.lang === 'pl' ? 'Rozwiń ↓' : 'Go into it ↓'; b.setAttribute('aria-expanded', String(how.at === i)); }; while (box.children.length > n) box.lastElementChild.remove();
    for (let i = 0; i < n; i++) {
      const p = spec.panels[i], w = Math.floor((W - gap * (cols - 1)) / cols * span[i] + gap * (span[i] - 1)) - 26, aw = Math.min(w, 640), deep = !!how.into && !how.open && (!how.has || how.has(i)), key = p ? JSON.stringify(p) + aw + (deep ? '+' : '') : 'wait'; let e = box.children[i]; if (!e) { e = el('section', 'cs-p'); box.append(e); } e.style.gridColumn = span[i] > 1 ? `span ${span[i]}` : ''; e.classList.toggle('at', how.at === i); const more = e.querySelector('.cs-into'); if (more && how.into) name(more, i); if (e.dataset.s === key) continue; e.dataset.s = key; e.className = 'cs-p' + (p ? p.x ? ' ' + p.x : '' : ' next'); e.replaceChildren(); if (!p) { e.setAttribute('aria-hidden', 'true'); continue; } e.removeAttribute('aria-hidden');
      const hd = el('div', 'cs-h'), no = el(how.go && p.q ? 'button' : 'span', 'cs-n', String(i + 1)); if (how.go && p.q) { no.type = 'button'; no.title = `${how.lang === 'pl' ? 'Te słowa w wiadomości' : 'These words in the message'}: „${p.q.slice(0, 120)}”`; no.onclick = () => how.go(i); } hd.append(no, el('b', '', p.h)); const art = el('div', 'cs-art'); art.innerHTML = svg(p, aw, spec, i + 1, how.lang); const say = el('p', 'cs-say'); saying(say, p.say, shown(spec)); e.append(hd, art, say); if (deep) { const b = el('button', 'cs-into'); b.type = 'button'; b.onclick = () => box.cs.how.into(i); name(b, i); e.append(b); } e.classList.toggle('at', how.at === i);
      if (how.touch) { e.onpointerenter = () => how.touch(i, true); e.onpointerleave = () => how.touch(i, false); }
    }
  }

  /* ---------- the words of the message that a picture is about ---------- */
  /* They are marked where they stand, with the number of the picture beside them, so the explanation is never a thing apart from the conversation. The text itself is left
     as it is: the marks are ranges and a layer over it. Without this in a browser nothing is missing but the marks */
  const plainText = s => String(s || '').replace(/[`*_]+/g, '').replace(/\s+/g, ' ').trim().toLowerCase(), LIT = new Map();
  /* the letters of a part of the page, without signs of markup and doubled spaces, and which text of the page begins where in them. after: what stood before them */
  function letters(data, after) { let t = '', last = after; const at = []; for (let i = 0; i < data.length; i++) { let c = data[i]; if (c === '`' || c === '*' || c === '_') continue; if (/\s/.test(c)) { if (last === ' ') continue; c = ' '; } else if (c.toLowerCase().length === 1) c = c.toLowerCase(); t += c; last = c; at.push(i); } return { t, at }; }
  function flat(root) {
    const it = document.createTreeWalker(root, 4), at = [], parts = []; let n, size = 0, last = ' ';
    while ((n = it.nextNode())) {
      if (n.parentElement.closest('.cs-layer,.sx,.nr,button,script,style')) continue; const { t } = letters(n.data, last); if (t) { at.push([size, n, last]); parts.push(t); size += t.length; last = t[t.length - 1]; }
      if (last !== ' ' && !n.nextSibling && /^(?:P|LI|TD|TH|H\d|PRE|DIV)$/.test(n.parentElement.nodeName)) { parts.push(' '); size++; last = ' '; }
    }
    return { text: parts.join(''), at };
  }
  /* where the quoted words stand; when a model has changed one of them, the longest run that is there */
  function rangeOf({ text, at }, quote) {
    const want = plainText(quote); if (want.length < 3) return null; let a = text.indexOf(want), z = a + want.length;
    if (a < 0) { const w = want.split(' '); for (let k = w.length - 1; a < 0 && k > 2; k--) for (let i = 0; a < 0 && i + k <= w.length; i++) { const part = w.slice(i, i + k).join(' '); if (part.length > 11) { a = text.indexOf(part); z = a + part.length; } } } if (a < 0) return null;
    const spot = i => { let lo = 0, hi = at.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (at[m][0] <= i) lo = m; else hi = m - 1; } const [from, n, before] = at[lo], k = letters(n.data, before).at; return [n, k[Math.min(i - from, k.length - 1)]]; };
    const r = document.createRange(), [e, k] = spot(z - 1); r.setStart(...spot(a)); r.setEnd(e, k + 1); return r;
  }
  function paint() { if (typeof CSS === 'undefined' || !CSS.highlights || typeof Highlight === 'undefined') return; const all = [...LIT.values()]; CSS.highlights.set('cs-words', new Highlight(...all.flatMap(x => x.ranges.filter(Boolean)))); CSS.highlights.set('cs-now', new Highlight(...all.map(x => x.ranges[x.now]).filter(Boolean))); }
  /* key: whose marks these are; root: the whole conversation, first: the message that is explained; quotes: one for each picture; go(i): a number in the message was pressed */
  function light(key, root, first, quotes, go) {
    dim(key); if (!root || !quotes.some(Boolean)) return null; const layer = el('div', 'cs-layer'), near = first && flat(first); let far = null; const ranges = quotes.map(q => (!q ? null : near && rangeOf(near, q) || rangeOf(far || (far = flat(root)), q))), x = { ranges, now: -1, layer }; if (!ranges.some(Boolean)) return null;
    /* the numbers stand in the margin beside their line, where they cover no letter; two on one line stand under each other */
    const place = () => { const o = layer.getBoundingClientRect(), x0 = Math.max(1, parseFloat(getComputedStyle(root).paddingLeft) - 26), taken = []; [...layer.children].forEach(b => { const q = ranges[b.dataset.i].getClientRects()[0]; b.hidden = !q; if (!q) return; let y = q.top - o.top + q.height / 2 - 9.5; while (taken.some(t => Math.abs(t - y) < 21)) y += 21; taken.push(y); b.style.left = `${x0}px`; b.style.top = `${y}px`; }); };
    ranges.forEach((r1, i) => { if (!r1) return; const b = el('button', 'cs-n', String(i + 1)); b.type = 'button'; b.dataset.i = i; b.onclick = () => go && go(i); b.onpointerenter = () => on(i, true); b.onpointerleave = () => on(i, false); layer.append(b); }); if (getComputedStyle(root).position === 'static') root.style.position = 'relative'; root.append(layer); place();
    if (typeof ResizeObserver !== 'undefined') { x.watch = new ResizeObserver(place); x.watch.observe(root); } const on = (i, yes) => { if (x.held != null && !(yes && i === x.held)) return; x.now = yes ? i : -1; [...layer.children].forEach(b => b.classList.toggle('on', yes && +b.dataset.i === i)); paint(); }; LIT.set(key, x); paint();
    return { on, has: i => !!ranges[i], see(i) { const e = ranges[i] && ranges[i].startContainer.parentElement; if (!e) return; x.held = null; e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); x.held = i; on(i, true); clearTimeout(x.t); x.t = setTimeout(() => { x.held = null; on(i, false); }, 2600); } };
  }
  function dim(key) { const x = LIT.get(key); if (!x) return; x.layer.remove(); if (x.watch) x.watch.disconnect(); LIT.delete(key); paint(); }

  return { KINDS, clean, cut, sure, ask, told, words, svg, places, draw, saying, light, dim, type: { wide, lines } };
})();
