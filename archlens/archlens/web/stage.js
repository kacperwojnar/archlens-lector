/* The working model: a few real parts on one stage. One concrete case runs through them step by step, then it runs again with
   one thing changed, so a person sees where it goes a different way. The parts never move, so the eye learns the stage once.

   A stage:  { parts: [{ id, n, is, f, at: [column, row], s, has }], cases: [{ id, l, end, ok }], knob, words, came }
   A step:   { in: [case ids], do: [{ go | stop: [from, to], t, k } | { set, t, k } | { put | take, t }], … }

   Everything above "on the page" is plain arithmetic on these two and is tested without a browser. The block is copied into
   lector/index.html by lector/sync_press.py. */
const Stage = (() => {
  const S = (x, n) => typeof x === 'string' || typeof x === 'number' ? String(x).trim().slice(0, n) : '', A = x => Array.isArray(x) ? x : [], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KINDS = ['wait', 'good', 'bad', 'off'], kind = k => KINDS.includes(k) ? k : '', CAME = ['done', 'said', 'open', 'you'];

  /* ---------- what a model wrote, made safe to draw; null when no stage can be built from it ---------- */
  function clean(raw, fig) {
    if (!raw || typeof raw !== 'object') return null;
    const seen = new Set(), parts = [];
    for (const p of A(raw.parts)) {
      const n = p && S(p.n, 40), id = p && (S(p.id, 24) || n); if (!n || seen.has(id) || parts.length > 6) continue; seen.add(id);
      const at = A(p.at).map(Number), ok = at.length === 2 && at.every(Number.isFinite);
      parts.push({ id, n, is: S(p.is, 90), f: fig ? fig(p.f, n + ' ' + S(p.is, 90)) : S(p.f, 24), at: ok ? [clamp(Math.round(at[0]), 0, 4), clamp(Math.round(at[1]), 0, 3)] : null, s: S(p.s, 40), has: A(p.has).map(x => S(x, 26)).filter(Boolean).slice(0, 4) });
    }
    if (!parts.length) return null;
    settle(parts);
    const cases = []; for (const c of A(raw.cases)) { const id = c && (S(c.id, 24) || S(c.l, 24)); if (!id || cases.some(x => x.id === id) || cases.length > 3) continue; cases.push({ id, l: S(c.l, 60) || id, end: S(c.end, 80), ok: c.ok !== false }); }
    if (!cases.length) cases.push({ id: 'one', l: '', end: '', ok: true });
    return { parts, cases, knob: knobOf(raw.knob, cases) };
  }
  /* two parts never share a place, and an empty column or row is closed */
  function settle(parts) {
    const taken = new Set(), key = a => a.join();
    for (const p of parts) {
      let a = p.at || [0, 0];
      if (taken.has(key(a))) { const free = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (!taken.has(x + ',' + y)) free.push([x, y]); a = free.sort((u, v) => Math.abs(u[0] - a[0]) + Math.abs(u[1] - a[1]) * 1.1 - Math.abs(v[0] - a[0]) - Math.abs(v[1] - a[1]) * 1.1)[0] || a; }
      p.at = a; taken.add(key(a));
    }
    for (const i of [0, 1]) { const used = [...new Set(parts.map(p => p.at[i]))].sort((a, b) => a - b); parts.forEach(p => { p.at = p.at.map((v, k) => k === i ? used.indexOf(v) : v); }); }
    return parts;
  }
  /* the one number that decides: which case holds from which value on */
  function knobOf(k, cases) {
    if (!k || typeof k !== 'object') return null;
    const min = +k.min, max = +k.max, cuts = A(k.cuts).filter(c => c && Number.isFinite(+c.from) && cases.some(x => x.id === c.in)).map(c => ({ from: +c.from, in: c.in, at: +c.at })).sort((a, b) => a.from - b.from);
    if (!(max > min) || new Set(cuts.map(c => c.in)).size < 2 || cuts.some((c, i) => i && c.from <= cuts[i - 1].from) || cuts[cuts.length - 1].from > max) return null;
    cuts[0].from = min; cuts.forEach((c, i) => { const to = i + 1 < cuts.length ? cuts[i + 1].from : max; if (!(c.at >= c.from && (i + 1 < cuts.length ? c.at < to : c.at <= to))) c.at = (c.from + to) / 2; });
    const whole = [min, max, ...cuts.map(c => c.from)].every(Number.isInteger) && max - min >= 4; if (whole) cuts.forEach(c => { c.at = Math.round(c.at); });
    return { l: S(k.l, 60), u: S(k.u, 14), min, max, step: whole ? 1 : (max - min) / 100, cuts };
  }
  const zone = (knob, v) => { let c = knob.cuts[0]; for (const x of knob.cuts) if (v >= x.from) c = x; return c.in; };
  const usual = (knob, id) => { const c = knob && knob.cuts.find(x => x.in === id); return c ? c.at : null; };
  /* {x} in a text is the value the person has set */
  const fill = (t, v) => String(t == null ? '' : t).replace(/\{\s*x\s*\}/g, v == null ? '…' : String(+(+v).toFixed(2)));

  function doing(list, stage) {
    const id = x => { const k = S(x, 40), p = stage.parts.find(q => q.id === k) || stage.parts.find(q => q.n.toLowerCase() === k.toLowerCase()); return p && p.id; }, out = [];
    for (const d of A(list).slice(0, 6)) {
      if (!d || typeof d !== 'object') continue;
      for (const w of ['go', 'stop']) if (Array.isArray(d[w])) { const a = id(d[w][0]), b = id(d[w][1]); if (a && b && a !== b) out.push({ [w]: [a, b], t: S(d.t, 44), k: w === 'stop' ? 'bad' : kind(d.k) }); }
      if (typeof d.set === 'string' && id(d.set)) out.push({ set: id(d.set), t: S(d.t, 48), k: kind(d.k) });
      for (const w of ['put', 'take']) if (typeof d[w] === 'string' && id(d[w]) && S(d.t, 26)) out.push({ [w]: id(d[w]), t: S(d.t, 26) });
    }
    return out;
  }
  const runs = (s, c) => !A(s.in).length || s.in.includes(c);

  /* the order of the telling: every case from its first own step on. What two cases share is told once, with the first */
  function frames(stage, steps) {
    const out = [], told = new Set();
    for (const c of stage.cases) {
      const own = steps.filter(s => runs(s, c.id)); if (!own.length) continue;
      let j = 0; while (j < own.length - 1 && told.has(own[j])) j++;
      const from = j; for (; j < own.length; j++) { told.add(own[j]); out.push({ c: c.id, j, s: own[j], first: j === from, last: j === own.length - 1, same: j === from ? from : 0 }); }
    }
    return out;
  }
  /* what every part holds after step `upto` of a case; -1 is the state before the first one */
  function state(stage, steps, c, upto) {
    const parts = {}, wires = new Map(); stage.parts.forEach(p => { parts[p.id] = { s: p.s || '', k: '', at: -1, has: A(p.has).slice() }; });
    steps.filter(s => runs(s, c)).slice(0, upto + 1).forEach((s, i) => A(s.do).forEach(d => apply(parts, wires, d, i)));
    return { parts, wires };
  }
  /* a word about a part goes when a later step makes it untrue: "empty" once something is put there, "waits" once it is taken,
     and the word from the start as soon as something reaches the part */
  function apply(parts, wires, d, i) {
    const p = parts[d.put || d.take || (d.go || [])[1]]; if (p && (d.go ? p.at < 0 : p.at < i)) { p.s = ''; p.k = ''; }
    if (d.set && parts[d.set]) { parts[d.set].s = d.t; parts[d.set].k = d.k; parts[d.set].at = i; }
    else if (d.put && parts[d.put]) { if (parts[d.put].has.length < 5) parts[d.put].has.push(d.t); }
    else if (d.take && parts[d.take]) { const i = parts[d.take].has.findIndex(x => x.toLowerCase() === d.t.toLowerCase()); if (i >= 0) parts[d.take].has.splice(i, 1); }
    else if (d.go || d.stop) { const w = (d.go || d.stop).slice().sort().join('|'); wires.set(w, d.go || d.stop); }
  }
  /* room for the fullest moment of a part, so that nothing on the stage moves when something is added */
  function most(stage, steps) {
    const out = {}; stage.parts.forEach(p => { out[p.id] = { has: p.has.length, s: p.s ? 1 : 0 }; });
    for (const c of stage.cases) { const n = steps.filter(s => runs(s, c.id)).length; for (let j = 0; j < n; j++) { const st = state(stage, steps, c.id, j).parts; for (const id in st) { out[id].has = Math.max(out[id].has, st[id].has.length); if (st[id].s) out[id].s = 1; } } }
    return out;
  }

  /* ---------- honest words ---------- */
  const NUM = /(?<![\p{L}\d_.,#-])\d+(?:[.,]\d+)?(?![\p{L}\d_])/gu;
  /* numbers that nobody said: they were made up so that the case can run, and the page says so */
  function strange(texts, source) {
    const known = new Set((String(source).match(/\d+(?:[.,]\d+)?/g) || []).map(x => x.replace(',', '.'))), out = [];
    for (const t of texts) for (const m of String(t || '').match(NUM) || []) { const v = m.replace(',', '.'); if (+v > 3 && !known.has(v) && !out.includes(m)) out.push(m); }
    return out;
  }
  /* a quoted line of code stays only when it really stands in the conversation or in the change */
  function real(code, source) {
    const flat = s => String(s).replace(/\s+/g, ' ').trim(), all = String(source).split('\n').map(l => flat(l.replace(/^[+-](?![+-])/, ''))), hay = all.join('\n');
    return String(code || '').split('\n').filter(l => { const f = flat(l.replace(/^[+-](?![+-])/, '')); return f.length > 2 && hay.includes(f); }).slice(0, 4).join('\n');
  }
  /* finds a term in a text, also when it is inflected: "worker" in "workerowi", "refresh token" in "refresh tokenów";
     a term of one or two letters only as it stands, so that "n" is not found in "nieco" */
  function finder(words) {
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), one = w => { const letters = /^\p{L}+$/u.test(w); return !letters || w.length < 3 ? esc(w) : w.length > 5 ? esc(w.slice(0, w.length - (w.length > 7 ? 2 : 1))) + '\\p{L}{0,5}' : esc(w) + '\\p{L}{0,4}'; };
    const list = A(words).filter(w => w && w.w && w.is).slice().sort((a, b) => b.w.length - a.w.length); if (!list.length) return () => [];
    const re = list.map(w => new RegExp('(?<![\\p{L}\\d_])' + w.w.split(/\s+/).map(one).join('[\\s\\u00a0-]+') + '(?![\\p{L}\\d_])', 'iu'));
    return (text, all) => { const out = []; list.forEach((w, i) => { let from = 0; for (;;) { const m = re[i].exec(text.slice(from)); if (!m) break; const a = from + m.index, b = a + m[0].length; if (!out.some(x => a < x.b && b > x.a)) { out.push({ a, b, w }); if (!all) break; } from = b; } }); return out.sort((x, y) => x.a - y.a); };
  }
  const wordsOf = list => A(list).map(w => w && { w: S(w.w, 50).replace(/^`|`$/g, ''), is: S(w.is, 140) }).filter(w => w && w.w && w.is).slice(0, 8);
  const cameOf = list => A(list).map(c => c && { k: CAME.includes(c.k) ? c.k : 'said', t: S(c.t, 260), q: S(c.q, 200) }).filter(c => c && c.t).slice(0, 6).sort((a, b) => CAME.indexOf(a.k) - CAME.indexOf(b.k));

  /* ---------- the way of an arrow: from edge to edge, around whatever stands between ---------- */
  const inside = (p, r, m = 0) => p[0] > r.x - m && p[0] < r.x + r.w + m && p[1] > r.y - m && p[1] < r.y + r.h + m;
  function route(a, b, others, W, H, shift = 0) {
    const A0 = [a.x + a.w / 2, a.y + a.h / 2], B0 = [b.x + b.w / 2, b.y + b.h / 2], dx = B0[0] - A0[0], dy = B0[1] - A0[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    let best = null;
    for (const bend of [0, 70, -70, 130, -130, 200, -200, 280, -280]) {
      const mx = (A0[0] + B0[0]) / 2 + nx * bend, my = (A0[1] + B0[1]) / 2 + ny * bend, pts = [];
      for (let i = 0; i <= 60; i++) { const t = i / 60, u = 1 - t; pts.push([u * u * A0[0] + 2 * u * t * mx + t * t * B0[0] + nx * shift, u * u * A0[1] + 2 * u * t * my + t * t * B0[1] + ny * shift]); }
      let i0 = 0, i1 = 60; while (i0 < 58 && inside(pts[i0], a, 3)) i0++; while (i1 > i0 + 1 && inside(pts[i1], b, 7)) i1--;
      const way = pts.slice(i0, i1 + 1); let cost = Math.abs(bend) * .12;
      for (const p of way) { if (others.some(r => inside(p, r, 7))) cost += 12; if (p[0] < 4 || p[1] < 4 || p[0] > W - 4 || p[1] > H - 4) cost += 6; }
      if (!best || cost < best.cost) best = { cost, way }; if (cost < .01) break;
    }
    return best.way;
  }
  /* where the cards stand: first and last column at the edges, and room for a word on each arrow between them */
  function grid(parts, W, H) {
    const cols = Math.max(...parts.map(p => p.at[0])) + 1, rows = Math.max(...parts.map(p => p.at[1])) + 1, turn = W < 560 && cols > 2 && cols >= rows, nx = turn ? rows : cols, ny = turn ? cols : rows;
    const pad = W < 560 ? 6 : 14, gap = nx > 3 ? 88 : W < 560 ? 64 : clamp(W * .165, 112, 156), w = Math.round(clamp((W - 2 * pad - (nx - 1) * gap) / nx, 92, nx === 1 ? 260 : 214)), spanX = W - 2 * pad - w, inset = nx > 1 && spanX / (nx - 1) > w + 230 ? (spanX - (nx - 1) * (w + 230)) / 2 : 0;
    return { turn, nx, ny, w, rowH: H / ny, x: p => { const c = turn ? p.at[1] : p.at[0]; return nx === 1 ? W / 2 : pad + inset + w / 2 + c * (spanX - 2 * inset) / (nx - 1); }, y: p => { const r = turn ? p.at[0] : p.at[1]; return (r + .5) * H / ny; } };
  }

  /* ---------- on the page ---------- */
  const CSS = `.sg{position:relative;min-width:0;min-height:0;--sk:var(--ink,#1a1917);--sp:var(--sheet,#fffdf7);--sm:var(--mute,#67625a);--sr:var(--red,#e2562f)}
.sg svg.sg-l{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.sg-p{position:absolute;translate:-50% -50%;display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:2px 9px;padding:9px 12px 15px;background:var(--sp);color:var(--sk);border:1.6px solid var(--sk);text-align:left;font:500 12.5px/1.3 var(--tr);cursor:pointer;transition:opacity .3s}
/* the hatched shadow is only the strip to the right and below, so it never lies on the words */
.sg-p::before{content:'';position:absolute;left:5px;top:5px;right:-8px;bottom:-8px;background:repeating-linear-gradient(135deg,var(--sk) 0 1.2px,transparent 1.2px 5px);opacity:.55;clip-path:polygon(calc(100% - 6px) 0,100% 0,100% 100%,0 100%,0 calc(100% - 6px),calc(100% - 6px) calc(100% - 6px));pointer-events:none}
.sg-p .fg{width:38px;height:38px}.sg-p.tall{grid-template-columns:minmax(0,1fr);justify-items:start;padding-top:10px}.sg-p.tall .fg{width:62px;height:62px}
.sg-p b{font:400 17px/1.08 var(--td);overflow-wrap:anywhere;text-wrap:balance}.sg-p.tall b{font-size:20px}.sg-p.long b{font-size:15px}.sg-p.tall.long b{font-size:17px}.sg-p.tall small{font-size:13.5px}
.sg-p.slim{padding:8px 8px 13px}.sg-p.slim b,.sg-p.slim.tall b{font-size:15px;overflow-wrap:break-word;hyphens:auto}
.sg-p small{grid-column:1/-1;font:500 12.5px/1.28 var(--tr);color:var(--sm)}
.sg-h{grid-column:1/-1;display:flex;flex-direction:column;align-items:flex-start;gap:3px;width:100%;margin-top:3px;min-height:calc(var(--n,0)*23px)}.sg-h:empty{display:none}.sg-p[style*="--n:0"] .sg-h{display:none}
.sg-h i{font:500 11.5px/1.25 var(--tm);padding:3px 6px;background:var(--sa,#f3c93f);color:#1a1917;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;clip-path:polygon(0 0,100% 4%,98.500% 50%,100% 100%,0 96%,1.500% 50%)}
.sg-s{position:absolute;left:10px;top:calc(100% - 7px);max-width:calc(100% + 14px);width:max-content;font:600 12.5px/1.16 var(--tr);padding:4px 9px 5px;background:var(--sp);color:var(--sk);border:1.5px solid var(--sk);z-index:2}
.sg-s:empty{display:none}.sg-s.wait{border-style:dashed}.sg-s.good{background:var(--sk);color:var(--sp)}.sg-s.bad{background:var(--sr);border-color:var(--sr);color:#fff}.sg-s.off{color:var(--sm);border-color:var(--sm);text-decoration:line-through}
.sg-s.good::before{content:'✓ '}.sg-s.bad::before{content:'✗ '}
.sg.tight .sg-p{padding-bottom:12px}.sg.tight .sg-p .fg{width:30px;height:30px}.sg.tight .sg-p small{display:none}
.sg-p.on{border-width:2.6px}.sg-p.off{opacity:.5}.sg.busy .sg-p:not(.on){opacity:.62}
.sg-t{position:absolute;translate:-50% -50%;z-index:3;max-width:var(--tw0,120px);width:max-content;padding:4px 9px 5px;background:var(--sk);color:var(--sp);font:600 12.5px/1.18 var(--tr);text-align:center;overflow-wrap:break-word;pointer-events:none;clip-path:polygon(0 3%,100% 0,98.500% 100%,1.500% 97%)}
.sg-t.bad{background:var(--sr);color:#fff}.sg-t u{text-decoration:none;font:400 12px/1 var(--td);margin-right:5px;opacity:.8}
.sg-w{fill:none;stroke:var(--sk);stroke-width:1.7;stroke-dasharray:.1 7;stroke-linecap:round;opacity:.45}
.sg-a{fill:none;stroke:var(--sk);stroke-width:2.8}.sg-a.bad{stroke:var(--sr)}.sg-v{fill:var(--sk);stroke:none}.sg-v.bad{fill:var(--sr)}.sg-x{stroke:var(--sr);stroke-width:4;stroke-linecap:round}
html:not([data-look="kolaz"]) .sg-p{border-radius:12px;border-color:var(--line)}html:not([data-look="kolaz"]) .sg-p::before{display:none}html:not([data-look="kolaz"]) .sg-p.on{border-color:var(--sk)}html:not([data-look="kolaz"]) :is(.sg-t,.sg-h i){clip-path:none;border-radius:7px}html:not([data-look="kolaz"]) .sg-s{border-radius:7px}`;
  const NS = 'http://www.w3.org/2000/svg', sv = (t, a, box) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (box) box.append(e); return e; };
  const h = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const soft = s => String(s).replace(/\S{11,}/g, w => w.replace(/[a-z0-9](?=[A-Z])|[./_](?=\w)/g, '$&\u200b'));
  const line = P => 'M' + P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), len = P => P.reduce((n, p, i) => i ? n + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* o: figure(name, size) → element, still() → no motion, pick(part, element) when a part is clicked, value() → what the knob says */
  function mount(host, stage, steps, o) {
    if (!document.getElementById('sgCss')) { const s = h('style', '', CSS); s.id = 'sgCss'; document.head.append(s); }
    const B = h('div', 'sg'), base = sv('svg', { class: 'sg-l', 'aria-hidden': 'true' }, B), cards = new Map(), room = most(stage, steps); let G = null, now = null, turn = 0, size = '';
    for (const p of stage.parts) {
      const e = h('button', 'sg-p'); e.type = 'button'; e.dataset.id = p.id; e.style.setProperty('--n', Math.min(room[p.id].has, 4)); e.classList.toggle('long', p.n.length > 17);
      e.append(o.figure(p.f, 52), h('b', '', soft(p.n))); if (p.is) e.append(h('small', '', p.is)); e.append(h('div', 'sg-h'), h('span', 'sg-s')); e.onclick = () => o.pick && o.pick(p, e); B.append(e); cards.set(p.id, e);
    }
    const front = sv('svg', { class: 'sg-l', 'aria-hidden': 'true' }, B); front.style.zIndex = 2; host.append(B);
    const box = id => { const e = cards.get(id), w = e.offsetWidth, k = e.offsetHeight; return { x: e.offsetLeft - w / 2, y: e.offsetTop - k / 2, w, h: k }; }, value = () => o.value ? o.value() : null;
    /* how much height the cards need when they stand one above another, with room for a word between them */
    const need = () => { const by = new Map(); for (const p of stage.parts) { const k = G.turn ? p.at[1] : p.at[0]; by.set(k, (by.get(k) || []).concat(cards.get(p.id).offsetHeight)); } return Math.ceil(Math.max(...[...by.values()].map(l => Math.max(...l) * G.ny + (G.ny - 1) * 50 + 34))); };
    /* cards that do not fit give up their descriptions first; when that is not enough, the page grows */
    function place() {
      host.style.minHeight = ''; B.classList.remove('tight'); let W = B.clientWidth, H = B.clientHeight; if (!W || !H) return false;
      const put = () => { G = grid(stage.parts, W, H); B.style.setProperty('--tw0', (G.nx > 3 || W < 560 ? 104 : 150) + 'px');
        for (const p of stage.parts) { const e = cards.get(p.id); e.style.width = G.w + 'px'; e.style.left = G.x(p) + 'px'; e.style.top = G.y(p) - 5 + 'px'; e.classList.toggle('tall', G.rowH > 205 + room[p.id].has * 23); e.classList.toggle('slim', G.w < 128); } };
      put(); if (need() > H) { B.classList.add('tight'); const n = need(); if (n > H) { host.style.minHeight = n + 14 + 'px'; W = B.clientWidth; H = B.clientHeight; put(); } }
      size = B.clientWidth + 'x' + B.clientHeight; return true;
    }
    function dress(id, st, fresh) {
      const e = cards.get(id), s = e.querySelector('.sg-s'), hs = e.querySelector('.sg-h'), t = fill(st.s, value()); if (s.textContent !== t || s.dataset.k !== st.k) { s.textContent = t; s.dataset.k = st.k; s.className = 'sg-s ' + st.k; if (fresh && t) s.animate([{ transform: 'scale(1.5) rotate(-5deg)', opacity: 0 }, { transform: 'scale(.96)', opacity: 1 }, { transform: 'none' }], { duration: 300, easing: 'steps(5)' }); }
      e.classList.toggle('off', st.k === 'off'); const was = [...hs.children].map(x => x.dataset.t);
      if (was.join('\n') !== st.has.join('\n')) { hs.replaceChildren(...st.has.map(t => { const i = h('i', '', fill(t, value())); i.dataset.t = t; i.title = i.textContent; return i; })); if (fresh && st.has.length > was.length) hs.lastChild.animate([{ transform: 'translateX(-24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'steps(6)' }); }
    }
    const clear = () => { front.replaceChildren(); B.querySelectorAll('.sg-t').forEach(x => x.remove()); };
    function wires(map, skip) { base.replaceChildren(); if (!G) return; for (const [k, w] of map) if (!skip.has(k)) sv('path', { class: 'sg-w', d: line(route(box(w[0]), box(w[1]), others(w), B.clientWidth, B.clientHeight)) }, base); }
    const others = w => stage.parts.filter(p => !w.includes(p.id)).map(p => box(p.id));
    /* one arrow with its word; it is drawn from the one who gives to the one who takes */
    function arrow(d, n, many, shift, move) {
      const w = d.go || d.stop, W = B.clientWidth, H = B.clientHeight; let P = route(box(w[0]), box(w[1]), others(w), W, H, shift); if (d.stop) P = P.slice(0, Math.max(4, Math.round(P.length * .66)));
      const L = len(P), end = P[P.length - 1], was = P[Math.max(0, P.length - 5)], a = Math.atan2(end[1] - was[1], end[0] - was[0]), bad = d.k === 'bad' ? ' bad' : '', g = sv('g', {}, front);
      const cut = d.stop ? P : P.concat([]), path = sv('path', { class: 'sg-a' + bad, d: line(cut) }, g);
      const tip = d.stop ? sv('path', { class: 'sg-x', d: `M${end[0] - 8} ${end[1] - 8}L${end[0] + 8} ${end[1] + 8}M${end[0] + 8} ${end[1] - 8}L${end[0] - 8} ${end[1] + 8}` }, g) : sv('path', { class: 'sg-v' + bad, d: `M0 0L-13 -6.500L-10 0L-13 6.500Z`, transform: `translate(${end[0]} ${end[1]}) rotate(${a * 57.2958})` }, g);
      let t = null; const text = fill(d.t, value());
      if (text) {
        t = h('span', 'sg-t' + bad); if (many) t.append(h('u', '', n)); t.append(soft(text)); B.append(t); const m = P[Math.floor((P.length - 1) * (d.stop ? .4 : .47))], tw = t.offsetWidth, th = t.offsetHeight, up = Math.abs(end[1] - P[0][1]) > Math.abs(end[0] - P[0][0]) * 1.2;
        let x = m[0] + (up ? (shift < 0 ? 1 : shift > 0 ? -1 : m[0] > W * .62 ? -1 : 1) * (tw / 2 + 7) : 0), y = m[1] - (!up && L < tw + 56 ? th / 2 + 6 : 0); x = clamp(x, tw / 2 + 2, W - tw / 2 - 2);
        const marks = [...B.querySelectorAll('.sg-s')].filter(q => q.offsetWidth).map(q => { const c = q.parentElement, k = box(c.dataset.id); return { _x: k.x + q.offsetLeft + q.offsetWidth / 2, _y: k.y + q.offsetTop + q.offsetHeight / 2, offsetWidth: q.offsetWidth, offsetHeight: q.offsetHeight }; });
        if (up) for (const q of marks) if (Math.abs(q._y - y) < (q.offsetHeight + th) / 2 + 2 && Math.abs(q._x - x) < (q.offsetWidth + tw) / 2) x = Math.min(W - tw / 2 - 2, Math.max(x, q._x + (q.offsetWidth + tw) / 2 + 4));
        for (let go = 0; go < 6; go++) { const hit = [...B.querySelectorAll('.sg-t')].find(q => q !== t && Math.abs(q._x - x) < (q.offsetWidth + tw) / 2 && Math.abs(q._y - y) < (q.offsetHeight + th) / 2 + 2); if (!hit) break; y = hit._y + ((y >= hit._y ? 1 : -1) * ((hit.offsetHeight + th) / 2 + 3)); }
        y = clamp(y, th / 2 - 11, H - th / 2 - 1); t._x = x; t._y = y; t.style.left = x + 'px'; t.style.top = y + 'px';
        if (move) t.animate([{ transform: `translate(${P[0][0] - x}px,${P[0][1] - y}px) scale(.7)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.3,.1,.3,1)' });
      }
      if (move) { path.style.strokeDasharray = L; path.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: 560, easing: 'ease-in-out' }).onfinish = () => { path.style.strokeDasharray = ''; }; tip.animate([{ opacity: 0 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: 600 }); }
    }
    /* the arrows of one step between the same two parts lie beside each other */
    function shifts(list) { const by = new Map(); list.forEach(d => { const k = (d.go || d.stop).slice().sort().join('|'); by.set(k, (by.get(k) || []).concat(d)); }); return d => { const w = d.go || d.stop, g = by.get(w.slice().sort().join('|')), i = g.indexOf(d), at = (i - (g.length - 1) / 2) * 42; return w[0] < w[1] ? at : -at; }; }
    async function show(f, move) {
      const my = ++turn; now = f; if (!place()) return; clear(); const acts = f && f.s ? f.s.do : [], ways = acts.filter(d => d.go || d.stop), at = shifts(ways), used = new Set(ways.map(d => (d.go || d.stop).slice().sort().join('|'))), who = new Set(acts.flatMap(d => d.go || d.stop || [d.set || d.put || d.take]));
      const end = state(stage, steps, f ? f.c : stage.cases[0].id, f ? f.j : -1); cards.forEach((e, id) => e.classList.toggle('on', who.has(id))); B.classList.toggle('busy', who.size > 0);
      if (!move || o.still()) { for (const id in end.parts) dress(id, end.parts[id]); wires(end.wires, used); ways.forEach((d, i) => arrow(d, i + 1, ways.length > 1, at(d), false)); return; }
      const st = state(stage, steps, f.c, f.j - 1); for (const id in st.parts) dress(id, st.parts[id]); wires(st.wires, used); await wait(260);
      for (const d of acts) { if (my !== turn || !B.isConnected) return; const go = d.go || d.stop; if (go) arrow(d, ways.indexOf(d) + 1, ways.length > 1, at(d), true); apply(st.parts, st.wires, d, f.j); for (const id in st.parts) dress(id, st.parts[id], true); await wait(go ? 640 : 380); }
      if (my === turn) for (const id in end.parts) dress(id, end.parts[id]);
    }
    const see = window.ResizeObserver && new ResizeObserver(() => { const s = B.clientWidth + 'x' + B.clientHeight; if (s === size) return; size = s; if (B.isConnected) show(now, false); }); if (see) { size = B.clientWidth + 'x' + B.clientHeight; see.observe(B); }
    return { el: B, show, again: () => show(now, true), text: () => show(now, false), part: id => cards.get(id) };
  }
  return { clean, settle, zone, usual, fill, doing, runs, frames, state, most, strange, real, finder, wordsOf, cameOf, route, grid, mount, CSS };
})();
