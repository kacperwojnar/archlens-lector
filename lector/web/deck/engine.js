import { Plate } from 'archlens:plate'
import { Walk } from 'lector:walk'

/* The deck: one explanation as a space to move in, and not a text that runs past.

   Three directions, each one a key or a click away:
     left and right   the cards, one thought on each
     up and down      how deep the same card goes: easy, as usual, exact
     the angles       the same matter as an example, a mechanism, numbers, pitfalls, something to try …

   A card:  { id, a: angle, re: the card it answers, own: a wish in the person's words, q: a quoted place, at: a file,
              base: the depth it was written in, lv: { easy | mid | deep: { h, say, b } } }
   "b" is one thing to look at or to try. What the forms may hold is decided here; how they are drawn, in forms.js.

   Everything in this file is plain data and arithmetic, and it is tested without a browser. */
const Deck = (() => {
  const S = (x, n) => typeof x === 'string' || typeof x === 'number' && Number.isFinite(x) ? String(x).trim().slice(0, n) : '';
  const A = x => Array.isArray(x) ? x : [], K = x => ['good', 'bad', 'open'].includes(x) ? x : '', num = x => x === null || x === '' || typeof x === 'boolean' ? NaN : +x;
  const FROM = ['talk', 'code', 'sum', 'memory', 'made'], from = x => FROM.includes(x) ? x : '';
  const DEPTHS = ['easy', 'mid', 'deep', 'top'];
  /* the angles, in the order in which the rail offers them, each with the engraving that stands for it */
  const ANGLES = { core: 'eye', sheet: 'ticket', asked: 'radio', example: 'apple', how: 'clock', picture: 'map', compare: 'scales', numbers: 'abacus', why: 'knot', traps: 'net', when: 'signpost', do: 'hammer', source: 'scroll', try: 'dice', check: 'puzzle', known: 'mirror', own: 'quill' };

  /* ---------- a small calculator, so that a formula of the model never runs as code ----------
     numbers, names, + - * / % ^, comparisons, && ||, a ? b : c, and the functions below. Anything else gives null */
  const FN = { min: Math.min, max: Math.max, round: (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d, floor: Math.floor, ceil: Math.ceil, log2: Math.log2, log10: Math.log10, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, pow: Math.pow };
  function formula(src, names) {
    const toks = [], re = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([a-zA-Z_]\w*)|(<=|>=|==|!=|&&|\|\||[-+*/%^(),<>?:]))/y, s = String(src == null ? '' : src).trim(); let at = 0, i = 0;
    if (!s || s.length > 300) return null;
    while (at < s.length) { re.lastIndex = at; const m = re.exec(s); if (!m) return null; at = re.lastIndex; toks.push(m[1] != null ? { n: +m[1] } : m[2] != null ? { w: m[2] } : { o: m[3] }); if (toks.length > 160) return null; }
    const is = o => i < toks.length && toks[i].o === o, eat = o => is(o) && !!++i, need = o => { if (!eat(o)) throw 0; };
    const left = (next, ops) => () => { let a = next(); for (;;) { const o = i < toks.length && toks[i].o; if (!o || !ops[o]) return a; i++; const f = ops[o], x = a, y = next(); a = e => f(x(e), y(e)); } };
    const atom = () => {
      const t = toks[i++]; if (!t) throw 0;
      if (t.n != null) return () => t.n;
      if (t.o === '(') { const a = any(); need(')'); return a; }
      if (!t.w) throw 0;
      if (eat('(')) { const f = Object.prototype.hasOwnProperty.call(FN, t.w) && FN[t.w], args = []; if (!f) throw 0; if (!is(')')) do args.push(any()); while (eat(',')); need(')'); return e => f(...args.map(a => a(e))); }
      if (t.w === 'pi') return () => Math.PI;
      if (!names.includes(t.w)) throw 0; return e => e[t.w];
    };
    const power = () => { const a = atom(); if (!eat('^')) return a; const b = sign(); return e => Math.pow(a(e), b(e)); };
    const sign = () => { if (eat('-')) { const a = sign(); return e => -a(e); } if (eat('+')) return sign(); return power(); };
    const mul = left(sign, { '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b }), add = left(mul, { '+': (a, b) => a + b, '-': (a, b) => a - b });
    const cmp = left(add, { '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b) });
    const and = left(cmp, { '&&': (a, b) => +(a && b ? 1 : 0) }), or = left(and, { '||': (a, b) => +(a || b ? 1 : 0) });
    const any = () => { const c = or(); if (!eat('?')) return c; const a = any(); need(':'); const b = any(); return e => c(e) ? a(e) : b(e); };
    try { const f = any(); return i === toks.length ? f : null; } catch (e) { return null; }
  }
  /* the values of a trial for what the person has set; later formulas may use earlier ones */
  function trial(b) {
    const names = b.in.map(x => x.k), outs = []; for (const o of b.out) { const f = formula(o.f, names.concat(outs.map(x => x.k))); if (!f) return null; outs.push({ k: o.k, f }); }
    const all = names.concat(outs.map(o => o.k)), says = b.say.map(x => ({ t: x.t, f: x.if ? formula(x.if, all) : () => 1 })).filter(x => x.f);
    return set => { const e = Object.assign({}, set); for (const o of outs) e[o.k] = o.f(e); const w = says.find(x => x.f(e)); return { e, say: w ? w.t : '' }; };
  }

  /* ---------- the forms: what a model wrote, made safe to draw; null when it cannot be drawn honestly ---------- */
  const FORMS = {
    /* turn a value and see what follows */
    sim(b) {
      const seen = new Set(), ok = k => /^[a-zA-Z_]\w{0,15}$/.test(k) && k !== 'pi' && !Object.prototype.hasOwnProperty.call(FN, k) && !seen.has(k) && !!seen.add(k);
      const ins = A(b.in).filter(x => x && S(x.t, 60) && num(x.max) > num(x.min) && ok(S(x.k, 16))).slice(0, 3).map(x => { const min = +x.min, max = +x.max, log = !!x.log && min > 0 && max / min >= 50, whole = [min, max].every(Number.isInteger) && !(num(x.step) > 0 && num(x.step) < 1), step = num(x.step) > 0 ? +x.step : whole ? Math.max(1, Math.round((max - min) / 200)) : (max - min) / 100, at = num(x.at); return { k: S(x.k, 16), t: S(x.t, 60), u: S(x.u, 12), min, max, step, log, whole, at: at >= min && at <= max ? at : min }; });
      const out = A(b.out).filter(x => x && S(x.t, 60) && S(x.f, 300) && ok(S(x.k, 16))).slice(0, 4).map(x => ({ k: S(x.k, 16), t: S(x.t, 60), f: S(x.f, 300), u: S(x.u, 14) }));
      const r = { in: ins, out, say: (A(b.means).length ? b.means : A(b.say)).filter(x => x && S(x.t, 220)).slice(0, 6).map(x => ({ if: S(x.if, 200), t: S(x.t, 220) })), from: from(b.from) }; if (!ins.length || !out.length) return null;
      const go = trial(r); if (!go) return null;
      /* it has to hold at both ends and in the middle, not only where it was tried */
      const at = f => go(Object.fromEntries(ins.map(x => [x.k, f(x)]))).e; for (const f of [x => x.at, x => x.min, x => x.max]) { const e = at(f); if (out.some(o => !Number.isFinite(e[o.k]))) return null; }
      return r;
    },
    /* think first, then look */
    quiz(b) { const options = A(b.options).filter(x => x && S(x.t, 160)).slice(0, 4).map(x => ({ t: S(x.t, 160), ok: x.ok === true, why: S(x.why, 260) })); return S(b.ask, 320) && options.length > 1 && options.filter(x => x.ok).length === 1 ? { ask: S(b.ask, 320), code: typeof b.code === 'string' ? b.code.replace(/\s+$/, '').slice(0, 600) : '', options } : null; },
    /* yes or no until it is clear which one is for you */
    decide(b) {
      const all = new Map(A(b.nodes).filter(x => x && S(x.id, 24) && (S(x.ask, 160) || S(x.end, 90))).slice(0, 15).map(x => [S(x.id, 24), S(x.end, 90) ? { id: S(x.id, 24), end: S(x.end, 90), why: S(x.why, 240), k: K(x.k) } : { id: S(x.id, 24), ask: S(x.ask, 160), yes: S(x.yes, 24), no: S(x.no, 24) }])), first = [...all.values()].find(x => x.ask); if (!first) return null;
      /* every way must end, so there is no step that leads nowhere or in a circle */
      const used = new Set(), walk = (id, path) => { const x = all.get(id); if (!x || path.includes(id)) return false; used.add(id); return !!x.end || walk(x.yes, path.concat(id)) && walk(x.no, path.concat(id)); };
      return walk(first.id, []) ? { start: first.id, nodes: [...all.values()].filter(x => used.has(x.id)) } : null;
    },
    /* what happens when, on one or several lanes that run at the same time */
    time(b) { const ev = A(b.ev).filter(x => x && S(x.l, 60) && Number.isFinite(num(x.t))).slice(0, 14).map(x => ({ t: +x.t, to: num(x.to) > +x.t ? +x.to : null, l: S(x.l, 60), who: S(x.who, 28), k: K(x.k) })).sort((p, q) => p.t - q.t), end = Math.max(...ev.map(e => e.to == null ? e.t : e.to)); return ev.length > 1 && end > ev[0].t && new Set(ev.map(e => e.who)).size < 6 ? { u: S(b.u, 14), ev, from: from(b.from) } : null; },
    /* who says what to whom, one line after another */
    talk(b) { const who = A(b.who).map(x => S(x, 28)).filter(Boolean).slice(0, 5), at = x => Number.isInteger(x) ? x : who.indexOf(S(x, 28)), items = A(b.items).map(x => x && { from: at(x.from), to: at(x.to), t: S(x.t, 90), k: x.k === 'lost' ? 'lost' : K(x.k), note: S(x.note, 160) }).filter(x => x && x.t && who[x.from] && who[x.to]).slice(0, 12); const figs = A(b.figs).map(x => S(x, 24)).slice(0, 5); return who.length > 1 && items.length > 1 ? { who, items, ...(figs.length ? { figs } : {}) } : null; },
    /* what lies in what */
    tree(b) { let n = 0; const one = (x, d) => { if (!x || !S(x.n, 60) || d > 4 || ++n > 30) return null; return { n: S(x.n, 60), is: S(x.is, 140), k: K(x.k), in: A(x.in).map(y => one(y, d + 1)).filter(Boolean) }; }, root = one(b.root, 0); return root && root.in.length ? { root } : null; },
    layers(b) { const items = A(b.items).filter(x => x && S(x.n, 50)).slice(0, 7).map(x => ({ n: S(x.n, 50), is: S(x.is, 150), k: K(x.k) })); return items.length > 1 ? { items, top: S(b.top, 50), foot: S(b.foot, 50) } : null; },
    cycle(b) { const items = A(b.items).filter(x => x && S(x.n, 40)).slice(0, 7).map(x => ({ n: S(x.n, 40), is: S(x.is, 170) })); return items.length > 2 ? { items, exit: S(b.exit, 90) } : null; },
    /* one thing leads to the next */
    chain(b) { const items = A(b.items).filter(x => x && S(x.t, 180)).slice(0, 7).map((x, i) => ({ t: S(x.t, 180), by: i ? ['because', 'so', 'but', 'then'].includes(x.by) ? x.by : 'so' : '', k: K(x.k) })); return items.length > 1 ? { items } : null; },
    /* a formula or a sentence with its parts named, and what comes out */
    formula(b) { const f = S(b.f, 200), parts = A(b.parts).filter(x => x && S(x.q, 60) && f.includes(S(x.q, 60)) && S(x.is, 160)).slice(0, 8).map(x => ({ q: S(x.q, 60), is: S(x.is, 160), v: S(x.v, 50) })); return f && parts.length ? { f, parts, out: S(b.out, 160), from: from(b.from) } : null; },
    /* a share of a whole as things that can be counted */
    dots(b) { const groups = A(b.groups).filter(x => x && S(x.l, 60) && num(x.of) >= 1 && num(x.of) <= 200 && num(x.n) >= 0 && num(x.n) <= +x.of).slice(0, 3).map(x => ({ l: S(x.l, 60), n: Math.round(+x.n), of: Math.round(+x.of) })); return groups.length ? { groups, t: S(b.t, 90), from: from(b.from) } : null; },
    /* sizes that differ by powers of ten, on one ruler */
    scale(b) { const items = A(b.items).filter(x => x && S(x.l, 50) && num(x.v) > 0).slice(0, 9).map(x => ({ l: S(x.l, 50), v: +x.v, s: S(x.s, 24), k: K(x.k) })).sort((p, q) => p.v - q.v); return items.length > 1 && items[items.length - 1].v > items[0].v ? { items, u: S(b.u, 14), from: from(b.from) } : null; },
    /* two properties at once: where each thing lies between them */
    quad(b) { const pair = x => { const p = A(x).map(t => S(t, 32)).filter(Boolean); return p.length === 2 ? p : null; }, x = pair(b.x), y = pair(b.y), in01 = v => num(v) >= 0 && num(v) <= 1, items = A(b.items).filter(q => q && S(q.n, 36) && in01(q.x) && in01(q.y)).slice(0, 9).map(q => ({ n: S(q.n, 36), x: +q.x, y: +q.y, is: S(q.is, 140), k: K(q.k) })); return x && y && items.length > 1 ? { x, y, items } : null; },
    /* the whole matter as its terms, for somebody who knew it once: to be read in a minute, or covered and said from memory */
    terms(b) { const items = A(b.items).filter(x => x && S(x.n, 60) && S(x.is, 260)).slice(0, 12).map(x => ({ n: S(x.n, 60), is: S(x.is, 260), for: S(x.for, 200), not: S(x.not, 200), code: typeof x.code === 'string' ? x.code.replace(/\s+$/, '').slice(0, 260) : '' })); return items.length > 1 ? { items } : null; },
    /* what people ask about it, each with an answer that can be said aloud */
    asked(b) { const items = A(b.items).filter(x => x && S(x.q, 200) && S(x.a, 700)).slice(0, 8).map(x => ({ q: S(x.q, 200), a: S(x.a, 700), then: S(x.then, 200) })); return items.length ? { items } : null; },
    /* what it looks like, and what it is */
    myth(b) { const items = A(b.items).filter(x => x && S(x.no, 160) && S(x.yes, 220)).slice(0, 5).map(x => ({ no: S(x.no, 160), yes: S(x.yes, 220) })); return items.length ? { items } : null; },
    /* something the person knows already, part by part, and where the likeness ends */
    like(b) { const items = A(b.items).filter(x => x && S(x.a, 80) && S(x.r, 120)).slice(0, 6).map(x => ({ a: S(x.a, 80), r: S(x.r, 120) })); return S(b.to, 60) && items.length > 1 ? { to: S(b.to, 60), items, limit: S(b.limit, 220) } : null; },
  };
  if (typeof Walk === 'object') FORMS.walk = b => Walk.clean(b); // code and a drawing, one step at a time (walk.js)
  if (typeof Plate === 'object') FORMS.pic = b => { const p = Plate.clean(b.pic); return p ? { pic: p } : null; }; // the large picture from the engravings
  function form(b) { const f = b && typeof b === 'object' && Object.prototype.hasOwnProperty.call(FORMS, b.block) && FORMS[b.block](b); return f ? { block: b.block, h: S(b.h, 120), ...f } : null; }

  /* ---------- the cards ----------
     `block` turns what a model wrote into a form, those of this file and the older ones of the page */
  /* a power typed on a keyboard, 2^-54, as it is printed; code between backticks stays as it is */
  const HIGH = { '-': '⁻', '−': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const print = t => t.includes('^') ? t.replace(/`[^`]*`|([\dn)])\^([-−]?\d+)/g, (m, a, e) => a ? a + [...e].map(c => HIGH[c]).join('') : m) : t;
  const face = (x, block, rich) => {
    let b = x.b ? block(x.b) : typeof x.block === 'string' ? block(x) : null; const h = print(S(x.h, 130)), say = print(S(x.say != null ? x.say : b && b.block === 'text' ? b.t : '', rich ? 5200 : 1700)), more = print(S(x.more, 1400)); if (b && b.block === 'text') b = null;
    return say || b || h && typeof x.block !== 'string' ? { h, say, b, ...(more ? { more } : {}) } : null; // a headline over a form that cannot be drawn is no card
  };
  /* what a form is mostly for, when nobody has said it */
  const ANGLE_OF = { walk: 'how', pic: 'how', pair: 'example', table: 'compare', list: 'picture', steps: 'do', map: 'picture', bars: 'numbers', line: 'numbers', source: 'source', sim: 'try', quiz: 'check', decide: 'when', time: 'how', talk: 'how', tree: 'picture', layers: 'picture', cycle: 'how', chain: 'why', formula: 'numbers', dots: 'numbers', scale: 'numbers', quad: 'compare', terms: 'sheet', asked: 'asked', myth: 'traps', like: 'known', live: 'how', run: 'how' };
  function card(x, block, depth, id) {
    if (!x || typeof x !== 'object') return null;
    const c = { id: S(x.id, 24) || id, a: Object.prototype.hasOwnProperty.call(ANGLES, x.a) ? x.a : ANGLE_OF[x.block] || 'core', re: S(x.re, 24), own: S(x.own, 90), q: S(x.q, 200), at: S(x.at && typeof x.at === 'string' ? x.at : '', 160), base: DEPTHS.includes(x.base) ? x.base : depth, lv: {} }; if (x.of >= 1 && x.of <= 4) c.of = Math.round(x.of); // the picture of the short answer that it goes into
    /* a chapter of a lesson: written like a page, with a picture that is drawn for it */
    if (x.rich === true) { c.rich = true; if (x.story === true) c.story = true; c.draw = S(x.draw, 500); const p = x.pic && typeof Plate === 'object' && Plate.clean(x.pic); if (p) c.pic = p; if (typeof x.svg === 'string' && x.svg.startsWith('<svg') && x.svg.length <= 24000) { c.svg = x.svg; c.seen = S(x.seen, 200); } }
    if (x.lv && typeof x.lv === 'object') DEPTHS.forEach(d => { const f = x.lv[d] && face(x.lv[d], block, c.rich); if (f) c.lv[d] = f; }); else { const f = face(x, block, c.rich); if (f) c.lv[c.base] = f; }
    if (!c.lv[c.base]) c.base = DEPTHS.find(d => c.lv[d]) || ''; if (!c.base) return null;
    const b = c.lv[c.base]; if (!b.h) b.h = b.b && b.b.h || b.say.split(/(?<=[.!?…])\s/)[0].slice(0, 130); if (b.b && b.b.at === c.at) c.at = ''; return b.h ? c : null;
  }
  /* a card at one depth. What was not written for this depth is taken from the one the card was written in */
  function at(c, depth) { const m = c.lv[c.base], x = c.lv[depth] || {}; const more = x.more || !x.say && m.more || ''; return { h: x.h || m.h, say: x.say || m.say, b: x.b || m.b, ...(more ? { more } : {}), has: !!c.lv[depth] || !!c.rich, ...(c.rich ? { rich: true } : {}) }; }
  function level(c, depth, x, block) { const f = DEPTHS.includes(depth) && !c.lv[depth] && face(x, block); if (f) c.lv[depth] = f; return !!f; }
  /* A lesson comes as a page and not as data: the matter in one sentence, a few more, then chapters under their headlines, and behind
     === what is for the page alone. What stands last may still be growing, unless it is the end or something stands behind it */
  /* the line of a chapter that holds a walk; while it is being written it is no text to read either */
  function walkIn(lines) {
    const i = lines.findIndex(l => /^\s*\{\s*"walk"/.test(l)); if (i < 0) return { lines, walk: null, open: false }; let walk = null; try { const x = JSON.parse(lines[i].trim()).walk; walk = x && typeof x === 'object' ? { block: 'walk', ...x } : null; } catch (e) { /* not whole yet */ }
    return { lines: lines.filter((_, k) => k !== i), walk, open: !walk };
  }
  function lesson(text, done) {
    text = String(text || '').replace(/\r/g, '').replace(/^\s*```(?:markdown|md)?[ \t]*\n/, '');
    /* for whom it is stands before everything else, on a line of its own */
    let aim = null; const fl = /^\s*(\{\s*"for"[^\n]*)(\n|$)/.exec(text); if (fl) { if (!fl[2] && !done) return { kick: '', gist: '', ready: false, story: null, cards: [], tail: null, aim }; try { aim = JSON.parse(fl[1]).for; } catch (e) { aim = null; } text = text.slice(fl[0].length); } else if (!done && /^\s*\{?[^\n]{0,8}$/.test(text) && /^\s*\{/.test(text)) return { kick: '', gist: '', ready: false, story: null, cards: [], tail: null, aim };
    const cut = /^[ \t]*={3,}[ \t]*$/m.exec(text), all = !!done || !!cut; let page = cut ? text.slice(0, cut.index) : text, code = false;
    if (!all) page = page.replace(/\n[ \t]*(?:#[^\n]*|=+|\*+|\|[^\n]*)$/, '').replace(/\[\[[^\]]*\]?$/, ''); // half a headline, half a row, half a wish for a picture
    const parts = [{ h: '', lines: [] }]; for (const l of page.split('\n')) { if (/^\s*```/.test(l)) code = !code; const m = !code && /^#{1,3}\s+(.+?)\s*#*$/.exec(l); if (m && (parts.length === 1 || !/^###/.test(l))) parts.push({ h: m[1].replace(/\*\*/g, '').replace(/^\d+[.)]\s+/, ''), lines: [] }); else parts[parts.length - 1].lines.push(l); }
    const top = parts.shift().lines.join('\n').trim().split(/\n\s*\n/), bare = s => String(s || '').replace(/\*\*/g, '').replace(/\s*\n\s*/g, ' ').trim(), ready = all || parts.length > 0;
    const cards = parts.map((p, i) => { let draw = ''; const last = !all && i === parts.length - 1, step = walkIn(p.lines), own = typeof Plate === 'object' ? Plate.cut(step.lines.join('\n')) : { text: step.lines.join('\n'), pic: null, open: false }, say = own.text.replace(/\[\[\s*(?:draw|picture|rysunek)\s*:?\s*([\s\S]*?)\]\]/i, (m, d) => { draw = d.replace(/\s+/g, ' ').trim(); return ''; }).replace(/\n{3,}/g, '\n\n').trim(); return { h: p.h, say, draw, ...(step.walk ? { b: step.walk } : own.pic ? { pic: own.pic } : {}), ...((own.open || step.open) && last ? { inking: true } : {}), whole: !last }; });
    /* what the example of the lesson is about, before anything is taught with it: a few sentences, and what each name and number stands for */
    let story = null; if (cards.length && /^@?(?:story|historia)\b/i.test(cards[0].h)) { const c = cards.shift(), items = [], say = c.say.split('\n').filter(l => { const m = /^\s*[-*]\s+(.+?)\s*(?:=|:|\s[–—-]\s)\s*(.+)$/.exec(l); if (!m) return true; const n = m[1].replace(/[*`]/g, '').trim(); if (n && items.length < 8) items.push({ n: n.slice(0, 60), is: m[2].replace(/\*\*/g, '').trim().slice(0, 160) }); return false; }).join('\n').trim(); story = { say, items, ...(c.pic ? { pic: c.pic } : {}), whole: c.whole }; }
    let tail = null; if (cut) { const s = text.slice(cut.index + cut[0].length), a = s.indexOf('{'), z = s.lastIndexOf('}'); if (a >= 0) { try { tail = JSON.parse(s.slice(a, z + 1)); } catch (e) { tail = done ? half(s) : null; } } }
    return { kick: top.length > 1 || ready ? bare(top[0]) : '', gist: bare(top.slice(1).join(' ')), ready, story, cards, tail, aim };
  }
  /* what can be read of a line that is still being written: whole values, whole entries of a list, and whole sentences of `say` */
  const GROW = new Set(['walk', 'terms', 'asked', 'list', 'steps', 'myth', 'chain', 'table']);
  function half(s) {
    const i = s.indexOf('{'); if (i < 0) return null; s = s.slice(i); let st = '', q = -1, cut = -1, ends = '';
    for (let k = 0; k < s.length; k++) {
      const ch = s[k]; if (q >= 0) { if (ch === '\\') k++; else if (ch === '"') q = -1; continue; }
      if (ch === '"') q = k; else if (ch === '{' || ch === '[') st += ch; else if (ch === '}' || ch === ']') { st = st.slice(0, -1); if (!st) return null; if (st === '{' || st === '{[') { cut = k + 1; ends = st; } } else if (ch === ',' && (st === '{' || st === '{[')) { cut = k; ends = st; }
    }
    if (cut < 0) return null; const read = x => { try { return JSON.parse(x); } catch (e) { return null; } }, x = read(s.slice(0, cut) + [...ends].reverse().map(b => b === '{' ? '}' : ']').join('')); if (!x) return null;
    if (q >= 0 && st === '{' && /"say"\s*:\s*$/.test(s.slice(0, q))) { const t = read(s.slice(q).replace(/\\(u[\da-f]{0,3})?$/i, '') + '"'), m = t && /^[\s\S]*[.!?…](?=\s)/.exec(t); if (m) x.say = m[0]; }
    return x;
  }
  /* an answer to a card stands right behind it, after the answers that are there already */
  function place(cards, c) { if (c.re) { let i = cards.findIndex(x => x.id === c.re); if (i >= 0) { i++; while (i < cards.length && cards[i].re === c.re) i++; cards.splice(i, 0, c); return i; } } cards.push(c); return cards.length - 1; }
  /* what can still be shown: first what the model promised for this very matter, then the other angles */
  function offers(cards, list) { const there = new Set(cards.filter(c => !c.re).map(c => c.a)), out = [], put = (a, t) => { if (a !== 'own' && ANGLES[a] && !there.has(a) && !out.some(x => x.a === a)) out.push({ a, t }); }; A(list).forEach(x => x && put(x.a, S(x.t, 90))); Object.keys(ANGLES).forEach(a => put(a, '')); return out; }
  const offerOf = list => A(list).filter(x => x && Object.prototype.hasOwnProperty.call(ANGLES, x.a) && x.a !== 'own' && S(x.t, 90)).slice(0, 6).map(x => ({ a: x.a, t: S(x.t, 90) }));

  /* ---------- the stops of a walk ----------
     the answer, then every card (a walk and a run have a stop for each of their steps), then what stays. What is being made has a stop too,
     so that somebody can wait for it there or go on reading */
  function stops(o) {
    const out = [{ k: 'cover', id: 'cover', j: 0 }], jobs = A(o.jobs).filter(j => !j.level && !j.got);
    const wait = re => jobs.filter(j => (j.re || '') === re).forEach(j => out.push({ k: 'wait', id: j.id, j: 0, job: j }));
    const last = id => { let i = o.cards.length - 1; while (i >= 0 && o.cards[i].id !== id && o.cards[i].re !== id) i--; return i; };
    o.cards.forEach((c, i) => {
      const b = at(c, o.depth).b, fs = !b || c.rich ? [] : b.block === 'walk' ? Walk.frames(b) : b.block === 'run' && o.frames ? o.frames(b) : [];
      if (fs.length) fs.forEach((f, j) => out.push({ k: 'card', id: c.id, c, j, f, of: fs.length })); else out.push({ k: 'card', id: c.id, c, j: 0 });
      jobs.filter(j => j.re && last(j.re) === i).forEach(j => out.push({ k: 'wait', id: j.id, j: 0, job: j }));
    });
    wait(''); if (o.end) out.push({ k: 'end', id: 'end', j: 0 }); return out;
  }
  /* where somebody stood, found again after cards came in or the depth changed */
  function find(list, was) { if (!was) return 0; let i = list.findIndex(s => s.id === was.id && s.j === was.j); if (i < 0) i = list.findIndex(s => s.id === was.id); if (i < 0 && was.next) i = list.findIndex(s => s.id === was.next); return i; }

  /* what keeps an explanation in the memory: one picture in words, and the engraving that shows it */
  const hook = x => { const t = print(S(x && x.t, 240)); return t ? { t, f: S(x.f, 40) } : null; };

  return { S, DEPTHS, ANGLES, FORMS, formula, trial, form, card, at, level, place, offers, offerOf, stops, find, half, lesson, GROW, print, hook };
})();

export { Deck }
