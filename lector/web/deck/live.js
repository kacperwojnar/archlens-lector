import { Press } from 'archlens:press'
import { Plates } from 'lector:plates'
import { PRESETS, PRESET_NAMES } from 'lector:presets'
import 'archlens:prints'

/* Moving pictures from words: a model names a mechanism and its parts (liveOf keeps only what can be drawn), and here it is drawn: by plates.js in the
   Collage look, by the functions lv… in the others. Every word goes through XE before it is put in: nothing of it becomes markup. */
let cntA = 0;
const pageLang = () => document.documentElement.lang || 'pl';
const reduceMo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ICON_NAMES = new Set(
  'db server doc user browser api queue model vector cache lock key clock cloud search gear code chat msg check cross warn folder chart table endpoint consumer migration test'.split(
    ' ',
  ),
);
const ICONS =
  "<svg id='ic' aria-hidden='true' width='0' height='0'><symbol id='db' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><ellipse cx='12' cy='5' rx='8' ry='3'/><path d='M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5'/><path d='M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'/></symbol><symbol id='server' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='3' width='18' height='7' rx='2'/><rect x='3' y='14' width='18' height='7' rx='2'/><path d='M7 6.5h.01M7 17.5h.01'/></symbol><symbol id='doc' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'/><path d='M14 2v6h6M8 13h8M8 17h6'/></symbol><symbol id='user' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='8' r='4'/><path d='M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7'/></symbol><symbol id='browser' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='2' y='4' width='20' height='16' rx='2'/><path d='M2 9h20M6 6.5h.01M9 6.5h.01'/></symbol><symbol id='api' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M8 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1'/></symbol><symbol id='queue' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='2' y='8' width='5' height='8' rx='1'/><rect x='9.5' y='8' width='5' height='8' rx='1'/><rect x='17' y='8' width='5' height='8' rx='1'/></symbol><symbol id='model' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='6' y='6' width='12' height='12' rx='2'/><path d='M10 10h4v4h-4zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'/></symbol><symbol id='vector' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M3 3v18h18'/><path d='M6 17L18 7'/><path d='M13 7h5v5'/></symbol><symbol id='cache' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M13 2L4 14h7l-1 8 9-12h-7z'/></symbol><symbol id='lock' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='4' y='11' width='16' height='10' rx='2'/><path d='M8 11V7a4 4 0 0 1 8 0v4'/></symbol><symbol id='key' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><circle cx='7.5' cy='15.5' r='4.5'/><path d='M10.7 12.3L21 2M17 6l3 3M14 9l2 2'/></symbol><symbol id='clock' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M12 7v5l3 2'/></symbol><symbol id='cloud' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 9a4.5 4.5 0 0 1-1 9z'/></symbol><symbol id='search' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><circle cx='11' cy='11' r='7'/><path d='M21 21l-5-5'/></symbol><symbol id='gear' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='3.5'/><path d='M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1'/></symbol><symbol id='code' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16'/></symbol><symbol id='chat' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z'/></symbol><symbol id='msg' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='5' width='18' height='14' rx='2'/><path d='M3 7l9 6 9-6'/></symbol><symbol id='check' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M4 12l5 5L20 6'/></symbol><symbol id='cross' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M6 6l12 12M18 6L6 18'/></symbol><symbol id='warn' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M12 3L2 20h20z'/><path d='M12 10v4M12 17h.01'/></symbol><symbol id='folder' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/></symbol><symbol id='chart' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M3 3v18h18'/><path d='M8 17v-5M13 17V8M18 17V9'/></symbol><symbol id='table' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><rect x='3' y='4' width='18' height='16' rx='2'/><path d='M3 10h18M3 15h18M9 4v16'/></symbol><symbol id='endpoint' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M4 12h12'/><path d='M12 7l5 5-5 5'/><circle cx='4' cy='12' r='2'/></symbol><symbol id='consumer' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M4 7h16v10H4z'/><path d='M4 7l8 6 8-6'/><path d='M16 17l3 3'/></symbol><symbol id='migration' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M7 4h10v16H7z'/><path d='M10 8h4M10 12h4M10 16h2'/><path d='M4 8v8'/></symbol><symbol id='test' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M9 3h6'/><path d='M10 3v6l-5 9h14l-5-9V3'/><path d='M8 15h8'/></symbol></svg>";

const liveOf = v => {
  if (!v || typeof v !== 'object') return null;
  /* a label that is too long loses whole words, not half of one */
  const S = (x, n) => {
      const s = String(x == null ? '' : x).trim();
      if (s.length <= n) return s;
      const c = s.slice(0, n),
        w = /\s/.test(s[n]) ? n : c.search(/\s\S*$/);
      return (w >= n * 0.4 ? c.slice(0, w) : c).replace(/[\s,;:(–-]+$/, '');
    },
    u01 = n => Math.max(0, Math.min(1, +n || 0)),
    ix = (x, n) => (x != null && x !== '' && Number.isInteger(+x) && +x >= 0 && +x < n ? +x : -1);
  if (Array.isArray(v.flow)) {
    const a = v.flow
      .map(x => (x && typeof x === 'object' ? (S(x.l, 24) ? { l: S(x.l, 24), i: ICON_NAMES.has(x.i) ? x.i : '' } : '') : S(x, 24)))
      .filter(Boolean)
      .slice(0, 4);
    return a.length >= 2 ? { flow: a } : null;
  }
  if (Array.isArray(v.vs)) {
    const a = v.vs
      .filter(x => x && isFinite(+x.v) && +x.v >= 0)
      .map(x => ({ l: S(x.l, 18), v: +x.v, u: S(x.u, 8) }))
      .slice(0, 3);
    return a.length >= 2 && a.some(x => x.v > 0) ? { vs: a } : null;
  }
  if (v.num && v.num.v != null && S(v.num.v, 14)) return { num: { v: S(v.num.v, 14), l: S(v.num.l, 40) } };
  if (Array.isArray(v.seq)) {
    const a = v.seq
      .map(x => S(x, 16))
      .filter(Boolean)
      .slice(0, 8);
    return a.length ? { seq: a, on: Number.isInteger(+v.on) && v.on !== null && v.on !== '' ? +v.on : -1 } : null;
  }
  if (Array.isArray(v.map)) {
    const a = v.map
      .filter(p => p && S(p.l, 18))
      .map(p => ({ l: S(p.l, 18), x: u01(p.x), y: u01(p.y), c: ['a', 'b', 'g', 'r'].includes(p.c) ? p.c : 'b' }))
      .slice(0, 6);
    return a.length >= 2 ? { map: a, q: ix(v.q, a.length) } : null;
  }
  const O = k => (v[k] && typeof v[k] === 'object' && !Array.isArray(v[k]) ? v[k] : null),
    arr = (a, n, m) =>
      Array.isArray(a)
        ? a
            .map(x => S(x, n))
            .filter(Boolean)
            .slice(0, m)
        : [];
  let q;
  if ((q = O('pipe'))) {
    const st = arr(q.stages, 16, 5);
    return st.length >= 2 ? { pipe: { stages: st, item: S(q.item, 16) || '•', back: S(q.back, 16) } } : null;
  }
  if ((q = O('queue'))) {
    const it = arr(q.items, 14, 4);
    return it.length >= 2 ? { queue: { in: S(q.in, 16), items: it, out: S(q.out, 16) } } : null;
  }
  if ((q = O('fan'))) {
    const to = arr(q.to, 16, 4);
    return S(q.from, 16) && to.length >= 2 ? { fan: { from: S(q.from, 16), to, item: S(q.item, 18), in: q.in === true } } : null;
  }
  if ((q = O('layers'))) {
    const it = arr(q.items, 20, 5);
    return it.length >= 2 ? { layers: { items: it, item: S(q.item, 14), on: ix(q.on, it.length) } } : null;
  }
  if ((q = O('loop'))) {
    const st = arr(q.steps, 14, 4);
    return st.length >= 2 ? { loop: { steps: st, exit: S(q.exit, 16), n: Math.max(1, Math.min(3, Math.round(+q.n) || 2)) } } : null;
  }
  if ((q = O('funnel'))) {
    const it = arr(q.in, 12, 6),
      kp = Array.isArray(q.keep) ? [...new Set(q.keep.map(x => ix(x, it.length)).filter(x => x >= 0))].sort((a, b) => a - b) : [];
    return it.length >= 3 && kp.length && kp.length < it.length ? { funnel: { in: it, keep: kp, by: S(q.by, 24) } } : null;
  }
  if ((q = O('split'))) {
    const pt = arr(q.parts, 14, 5);
    return S(q.whole, 22) && pt.length >= 2 ? { split: { whole: S(q.whole, 22), parts: pt, join: q.join === true } } : null;
  }
  if (Array.isArray(v.race)) {
    const a = v.race
      .filter(x => x && S(x.l, 16) && isFinite(+x.t) && +x.t >= 0)
      .map(x => ({ l: S(x.l, 16), t: +x.t, u: S(x.u, 6) }))
      .slice(0, 3);
    return a.length >= 2 && a.some(x => x.t > 0) ? { race: a } : null;
  }
  if ((q = O('time'))) {
    const ev = (Array.isArray(q.ev) ? q.ev : [])
      .filter(e => e && S(e.l, 16) && isFinite(+e.t))
      .map(e => ({ l: S(e.l, 16), t: +e.t }))
      .slice(0, 6)
      .sort((a, b) => a.t - b.t);
    return ev.length >= 2 ? { time: { ev, u: S(q.u, 6) } } : null;
  }
  if ((q = O('gate'))) {
    return S(q.rule, 30) ? { gate: { item: S(q.item, 16) || '•', rule: S(q.rule, 30), ok: q.ok !== false } } : null;
  }
  if ((q = O('graph'))) {
    const nd = arr(q.nodes, 14, 6),
      okI = x => ix(x, nd.length) >= 0;
    const ed = (Array.isArray(q.edges) ? q.edges : [])
      .filter(e => Array.isArray(e) && okI(e[0]) && okI(e[1]) && +e[0] !== +e[1])
      .map(e => [+e[0], +e[1]])
      .slice(0, 10);
    const pa = (Array.isArray(q.path) ? q.path : []).filter(okI).map(Number).slice(0, 6);
    return nd.length >= 3 && ed.length ? { graph: { nodes: nd, edges: ed, path: pa } } : null;
  }
  if (typeof v.preset === 'string') {
    const sc = presetOf(v.preset.trim().toLowerCase(), v.l);
    return sc ? { scene: sc } : null;
  }
  if ((q = O('scene'))) {
    const sc = sceneOf(q);
    return sc ? { scene: sc } : null;
  }
  if ((q = O('morph'))) {
    return S(q.from, 18) && S(q.to, 18) ? { morph: { from: S(q.from, 18), via: S(q.via, 18), to: S(q.to, 18) } } : null;
  }
  if (Array.isArray(v.vars)) {
    const a = v.vars
      .filter(x => x && S(x.n, 28))
      .map(x => ({ n: S(x.n, 28), v: S(x.v, 48), c: !!x.c }))
      .slice(0, 5);
    return a.length ? { vars: a } : null;
  }
  if (v.term && S(v.term.w, 28)) return { term: { w: S(v.term.w, 28), d: S(v.term.d, 60) } };
  if (typeof v.svg === 'string' && v.svg.includes('<svg')) return { svg: v.svg.slice(0, 6000) };
  return null;
};
/* how a part follows from the one before it: the word is the spine of the story */
const LCSS = `#ic{position:absolute;width:0;height:0;overflow:hidden}svg{display:block;width:100%;height:100%}text{font-family:Figtree,system-ui,sans-serif}
.in{animation:in .45s ease-out both}@keyframes in{from{opacity:0;transform:translateY(6px)}}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .45s cubic-bezier(.3,1.5,.5,1) both}@keyframes pop{from{transform:scale(0)}}
.grow{transform-box:fill-box;transform-origin:0 50%;animation:grow .9s cubic-bezier(.2,.8,.2,1) both}@keyframes grow{from{transform:scaleX(0)}}
.draw{stroke-dasharray:400;stroke-dashoffset:400;animation:draw .6s ease-out forwards}@keyframes draw{to{stroke-dashoffset:0}}
.pulse{animation:pulse 1.3s ease-in-out infinite}@keyframes pulse{50%{opacity:.45}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;stroke-dashoffset:0!important}}`;
const XE = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fitF = (t, w, max) => Math.max(12, Math.min(max, Math.floor(w / (Math.max(1, [...String(t)].length) * 0.56))));
const LCOL = { a: '#ffb400', b: '#4d8dff', g: '#19c37d', r: '#ff5a4f' };
const dl = s => ` style='animation-delay:${s.toFixed(2)}s'`;
const TXT = (x, y, t, fs, o = '') => `<text x='${x}' y='${y}' font-size='${fs}' dominant-baseline='central' ${o}>${XE(t)}</text>`;
function wrapW(s, n) {
  const out = [];
  let cur = '';
  for (const w of String(s).split(/\s+/).filter(Boolean)) {
    if (cur && (cur + ' ' + w).length > n) {
      out.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) out.push(cur);
  return out;
}
function lvVars(a) {
  const n = a.length,
    rh = Math.min(40, 184 / n),
    top = (200 - rh * n) / 2,
    mono = "font-family='JetBrains Mono,ui-monospace,Consolas,monospace'";
  return a
    .map((x, i) => {
      const y = top + i * rh;
      return `<g class='in'${dl(i * 0.08)}><rect${x.c ? " class='pulse'" : ''} x='8' y='${(y + 2).toFixed(1)}' width='384' height='${(rh - 4).toFixed(1)}' rx='8' fill='${x.c ? '#2a2108' : '#0b0e13'}' stroke='${x.c ? '#ffb400' : '#232a35'}' stroke-width='2'/>${TXT(20, (y + rh / 2).toFixed(1), x.n, fitF(x.n, 140, 18), `fill='#6ea8ff' ${mono}`)}${TXT(168, (y + rh / 2).toFixed(1), x.v || '—', fitF(x.v || '—', 216, 18), `fill='${x.c ? '#ffd36b' : '#ffffff'}' font-weight='700' ${mono}`)}</g>`;
    })
    .join('');
}
function lvFlow(a) {
  const n = a.length,
    gap = 34,
    w = (376 - (n - 1) * gap) / n,
    y = 62,
    hh = 76,
    cy = y + hh / 2,
    x0 = i => 12 + i * (w + gap);
  let o = `<defs><marker id='la' viewBox='0 0 10 10' refX='8' refY='5' markerWidth='5' markerHeight='5' orient='auto'><path d='M0 0L10 5L0 10z' fill='#ffb400'/></marker></defs>`;
  o += `<circle r='7' cy='${cy}' cx='${x0(0) + w / 2}' fill='#ffb400'><animate attributeName='cx' values='${x0(0) + w / 2};${x0(n - 1) + w / 2}' dur='${(1 + n * 0.6).toFixed(1)}s' repeatCount='indefinite'/></circle>`;
  a.forEach((it, i) => {
    const x = x0(i),
      t = typeof it === 'string' ? it : it.l,
      ic = typeof it === 'string' ? '' : it.i;
    if (i)
      o += `<path class='draw'${dl(i * 0.3)} d='M${(x - gap + 4).toFixed(1)} ${cy}L${(x - 8).toFixed(1)} ${cy}' stroke='#ffb400' stroke-width='4' fill='none' marker-end='url(#la)'/>`;
    o += `<g class='pop'${dl(i * 0.3)}><rect x='${x.toFixed(1)}' y='${y}' width='${w.toFixed(1)}' height='${hh}' rx='12' fill='#161b24' stroke='${i === n - 1 ? '#19c37d' : '#4d8dff'}' stroke-width='4'/>${ic ? `<use href='#${ic}' x='${(x + w / 2 - 16).toFixed(1)}' y='${y + 8}' width='32' height='32' stroke='#ffb400' stroke-width='2'/>` : ''}${TXT((x + w / 2).toFixed(1), ic ? y + hh - 17 : cy, t, fitF(t, w - 14, ic ? 20 : 24), "fill='#ffffff' font-weight='700' text-anchor='middle'")}</g>`;
  });
  return o;
}
function lvVs(a) {
  const n = a.length,
    max = Math.max(...a.map(x => x.v)) || 1,
    rh = Math.min(60, 176 / n),
    top = (200 - rh * n) / 2,
    cols = ['#4d8dff', '#ffb400', '#19c37d'];
  const nf = v => v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return a
    .map((x, i) => {
      const y = top + i * rh + rh / 2,
        bw = Math.max(6, (170 * x.v) / max);
      return `<g class='in'${dl(i * 0.2)}>${TXT(118, y, x.l, fitF(x.l, 106, 22), "fill='#d7dce3' text-anchor='end'")}<rect class='grow'${dl(0.2 + i * 0.25)} x='128' y='${(y - rh * 0.3).toFixed(1)}' width='${bw.toFixed(1)}' height='${(rh * 0.6).toFixed(1)}' rx='6' fill='${cols[i % 3]}'/>${TXT((136 + bw).toFixed(1), y, nf(x.v) + (x.u ? ' ' + x.u : ''), 20, "fill='#ffffff' font-weight='800'")}</g>`;
    })
    .join('');
}
function lvNum(o) {
  const m = /^(\d{1,9})(\D.*)?$/.exec(o.v);
  return (
    `<g class='in'>${TXT(200, o.l ? 88 : 100, o.v, fitF(o.v, 360, 80), `fill='#ffb400' font-weight='800' text-anchor='middle'${m ? ` data-count='${m[1]}' data-suf='${XE(m[2] || '')}'` : ''}`)}</g>` +
    (o.l ? `<g class='in'${dl(0.25)}>${TXT(200, 162, o.l, fitF(o.l, 360, 24), "fill='#a3acb9' text-anchor='middle'")}</g>` : '')
  );
}
function lvSeq(a, on) {
  const fs = 22,
    cw = t => Math.min(376, [...t].length * fs * 0.56 + 26),
    rows = [[]];
  let w = 0;
  a.forEach((t, i) => {
    const c = cw(t);
    if (w && w + c + 10 > 376) {
      rows.push([]);
      w = 0;
    }
    rows[rows.length - 1].push([t, i, c]);
    w += c + 10;
  });
  const rh = 52,
    top = (200 - rows.length * rh) / 2 + 6;
  let o = '';
  rows.forEach((r, ri) => {
    let x = (400 - (r.reduce((s, q) => s + q[2] + 10, 0) - 10)) / 2;
    const y = top + ri * rh;
    r.forEach(([t, i, c]) => {
      const hot = i === on;
      o += `<g class='pop'${dl(i * 0.15)}><rect${hot ? " class='pulse'" : ''} x='${x.toFixed(1)}' y='${y.toFixed(1)}' width='${c.toFixed(1)}' height='40' rx='10' fill='${hot ? '#2a2108' : '#161b24'}' stroke='${hot ? '#ffb400' : '#4d8dff'}' stroke-width='3'/>${TXT((x + c / 2).toFixed(1), (y + 20).toFixed(1), t, fitF(t, c - 14, fs), `fill='${hot ? '#ffd36b' : '#ffffff'}' font-weight='700' text-anchor='middle'`)}</g>`;
      x += c + 10;
    });
  });
  return o;
}
function lvMap(a, q) {
  let o = `<line x1='24' y1='186' x2='388' y2='186' stroke='#2f3846' stroke-width='2'/><line x1='24' y1='10' x2='24' y2='186' stroke='#2f3846' stroke-width='2'/>`;
  const P = a.map(p => [36 + p.x * 330, 176 - p.y * 156]);
  if (q >= 0 && a[q]) {
    a.map((p, i) => [i, Math.hypot(P[i][0] - P[q][0], P[i][1] - P[q][1])])
      .filter(x => x[0] !== q)
      .sort((x, y) => x[1] - y[1])
      .slice(0, 2)
      .forEach(([i], j) => {
        o += `<path class='draw'${dl(0.5 + j * 0.25)} d='M${P[q][0].toFixed(1)} ${P[q][1].toFixed(1)}L${P[i][0].toFixed(1)} ${P[i][1].toFixed(1)}' stroke='#ffb400' stroke-width='3' fill='none'/>`;
      });
    o += `<circle class='pulse' cx='${P[q][0].toFixed(1)}' cy='${P[q][1].toFixed(1)}' r='18' fill='none' stroke='#ffb400' stroke-width='3'/>`;
  }
  a.forEach((p, i) => {
    const x = 36 + p.x * 330,
      y = 176 - p.y * 156,
      right = p.x < 0.72;
    o += `<g class='pop'${dl(i * 0.18)}><circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='9' fill='${LCOL[p.c] || LCOL.b}'/>${TXT((right ? x + 15 : x - 15).toFixed(1), y.toFixed(1), p.l, fitF(p.l, 140, 20), `fill='#ffffff' font-weight='700' text-anchor='${right ? 'start' : 'end'}'`)}</g>`;
  });
  return o;
}
function lvTerm(o) {
  const ls = wrapW(o.d || '', 30).slice(0, 2),
    fs = fitF(o.w, 360, 46),
    y = ls.length ? 70 : 100,
    half = Math.min(170, [...o.w].length * fs * 0.28);
  return (
    `<g class='in'>${TXT(200, y, o.w, fs, "fill='#ffb400' font-weight='800' text-anchor='middle'")}</g><path class='draw'${dl(0.15)} d='M${(200 - half).toFixed(1)} ${(y + fs * 0.62).toFixed(1)}h${(2 * half).toFixed(1)}' stroke='#ffb400' stroke-width='4' fill='none'/>` +
    ls.map((l, i) => `<g class='in'${dl(0.3 + i * 0.1)}>${TXT(200, 132 + i * 30, l, 22, "fill='#d7dce3' text-anchor='middle'")}</g>`).join('')
  );
}
/* moving pictures: small animated metaphors that play the mechanism a sentence describes */
const AN = s => (reduceMo() ? '' : s);
const KT = a => {
  const k = a.map(x => Math.max(0, Math.min(1, +x)));
  k[0] = 0;
  k[k.length - 1] = 1;
  for (let i = 1; i < k.length; i++) k[i] = Math.max(k[i], k[i - 1] + 0.002);
  for (let i = k.length - 1; i > 0; i--)
    if (k[i] > 1 || k[i] <= k[i - 1]) {
      k[i] = Math.min(k[i], 1);
      if (k[i - 1] >= k[i]) k[i - 1] = k[i] - 0.002;
    }
  return k.map(x => x.toFixed(3)).join(';');
};
const f1 = x => (+x).toFixed(1);
const nfmt = v => (+v).toLocaleString(pageLang() === 'en' ? 'en-US' : 'pl-PL', { maximumFractionDigits: 2 });
const cwid = (t, fs) => Math.min(170, [...String(t)].length * fs * 0.56 + 26);
function fitChip(t, w, fs) {
  const f = fitF(t, w - 14, fs),
    a = [...String(t)];
  if (a.length * f * 0.56 <= w - 10) return [t, f];
  const n = Math.max(3, Math.floor((w - 16) / (12 * 0.56)) - 1),
    tl = n > 5 ? 2 : 0;
  return [a.slice(0, n - tl).join('') + '…' + (tl ? a.slice(-tl).join('') : ''), 12];
}
function chipS(t, col, fs, w, fill) {
  w = w || cwid(t, fs);
  const [tt, ff] = fitChip(t, w, fs);
  return `<rect x='${f1(-w / 2)}' y='-14' width='${f1(w)}' height='28' rx='14' fill='${fill || '#2a2108'}' stroke='${col}' stroke-width='3'/>${TXT(0, 0, tt, ff, "fill='#ffffff' font-weight='700' text-anchor='middle'")}`;
}
function flashAt(attr, base, hot, fr, D, w) {
  w = w || 0.05;
  const v = [base],
    k = [0];
  fr.slice()
    .sort((a, b) => a - b)
    .forEach(f => {
      const a = Math.max(k[k.length - 1], f - w),
        m = Math.max(a, Math.min(1, f)),
        b = Math.max(m, Math.min(1, f + w));
      v.push(base, hot, base);
      k.push(a, m, b);
    });
  v.push(base);
  k.push(1);
  return AN(`<animate attributeName='${attr}' values='${v.join(';')}' keyTimes='${KT(k)}' dur='${D}s' repeatCount='indefinite'/>`);
}
/* a group that travels along a path; o.still: where it stands when motion is off */
function mover(inner, path, D, o) {
  o = o || {};
  if (reduceMo()) return o.still == null ? '' : `<g transform='translate(${o.still})'>${inner}</g>`;
  const kp = o.kp ? ` keyPoints='${o.kp}' keyTimes='${o.kt}' calcMode='linear'` : '';
  const op = o.op ? `<animate attributeName='opacity' values='${o.op}' keyTimes='${o.opk}' dur='${D}s' repeatCount='indefinite'/>` : '';
  return `<g${o.op ? ` opacity='${o.op.split(';')[0]}'` : ''}>${inner}<animateMotion path='${path}' dur='${D}s' repeatCount='indefinite'${kp}/>${op}</g>`;
}
const WT = "fill='#ffffff' font-weight='700' text-anchor='middle'";
function lvPipe(o) {
  const n = o.stages.length,
    bk = !!o.back,
    ty = bk ? 78 : 104,
    by = ty + 72,
    D = bk ? 5.2 : 3.4,
    g = 300 / n,
    xs = o.stages.map((_, i) => 50 + g * (i + 0.5));
  let s = `<path d='M10 ${ty}H390${bk ? `M10 ${by}H390` : ''}' stroke='#2f3846' stroke-width='3' stroke-dasharray='2 9' stroke-linecap='round' fill='none'/>`;
  xs.forEach((x, i) => {
    const fr = bk ? [(0.45 * (x - 30)) / 340, 0.5 + (0.45 * (370 - x)) / 340] : [(x + 60) / 520];
    s += `<g class='pop'${dl(i * 0.12)}><rect x='${f1(x - 7)}' y='${ty - 30}' width='14' height='${bk ? by - ty + 60 : 60}' rx='7' fill='#161b24' stroke='#4d8dff' stroke-width='3'>${flashAt('stroke', '#4d8dff', '#ffb400', fr, D)}</rect>${TXT(f1(x), ty - 46, o.stages[i], fitF(o.stages[i], g - 8, 20), WT)}</g>`;
  });
  const it = chipS(o.item, '#ffb400', 17, Math.min(130, cwid(o.item, 17)));
  if (!bk) return s + mover(it, `M-70 ${ty}H470`, D, { still: `${f1(Math.max(70, xs[0] - g / 2))} ${ty}` });
  s += mover(it, `M40 ${ty}H360`, D, { kp: '0;1;1', kt: '0;.45;1', op: '1;1;0;0', opk: '0;.47;.47;1', still: `60 ${ty}` });
  s += mover(chipS(o.back, '#19c37d', 17, Math.min(130, cwid(o.back, 17)), '#0d2a1d'), `M360 ${by}H40`, D, {
    kp: '0;0;1;1',
    kt: '0;.5;.95;1',
    op: '0;0;1;1',
    opk: '0;.49;.49;1',
  });
  return s;
}
function lvQueue(o) {
  const n = o.items.length,
    y = 92,
    a = 100,
    b = 292,
    D = 1.5 * n,
    gap = (b + 40 - a) / n,
    cw = Math.min(Math.max(...o.items.map(t => cwid(t, 14))), gap - 8);
  let s = `<rect x='${a - 12}' y='${y - 24}' width='${b - a + 24}' height='48' rx='24' fill='none' stroke='#2f3846' stroke-width='3'/>`;
  s +=
    `<g class='pop'><circle cx='48' cy='${y}' r='22' fill='#161b24' stroke='#4d8dff' stroke-width='3'/><circle class='pulse' cx='48' cy='${y}' r='6' fill='#ffb400'/></g>` +
    (o.in ? TXT(48, y + 46, o.in, fitF(o.in, 92, 18), WT) : '');
  s +=
    `<g class='pop'${dl(0.1)}><circle cx='352' cy='${y}' r='24' fill='#161b24' stroke='#19c37d' stroke-width='3'>${AN(`<animate attributeName='r' values='24;29;24' keyTimes='0;.15;1' dur='${D / n}s' repeatCount='indefinite'/>`)}</circle><g transform='translate(340 ${y - 12})'><g>${AN(`<animateTransform attributeName='transform' type='rotate' from='0 12 12' to='360 12 12' dur='4s' repeatCount='indefinite'/>`)}<use href='#gear' width='24' height='24' stroke='#19c37d' stroke-width='2'/></g></g></g>` +
    (o.out ? TXT(352, y + 48, o.out, fitF(o.out, 92, 18), WT) : '');
  o.items.forEach((t, i) => {
    const c = chipS(t, '#ffb400', 14, cw),
      bg = f1((-(n - 1 - i) * D) / n);
    s += reduceMo()
      ? `<g transform='translate(${f1(b - i * gap)} ${y})'>${c}</g>`
      : `<g opacity='0'>${c}<animateMotion path='M${a} ${y}H${b + 40}' dur='${D}s' begin='${bg}s' repeatCount='indefinite'/><animate attributeName='opacity' values='0;1;1;0' keyTimes='0;.1;.84;1' dur='${D}s' begin='${bg}s' repeatCount='indefinite'/></g>`;
  });
  return s;
}
function lvFan(o) {
  const n = o.to.length,
    sx = 70,
    sy = 100,
    tx = 318,
    D = 2.6,
    inn = o.in,
    ys = o.to.map((_, i) => 24 + (i * 152) / (n - 1));
  let s = '';
  ys.forEach((y, i) => {
    const p = `M${sx + 54} ${sy}C214 ${sy} 204 ${f1(y)} ${tx - 70} ${f1(y)}`;
    s +=
      `<path class='draw'${dl(i * 0.1)} d='${p}' stroke='#2f3846' stroke-width='3' fill='none'/>` +
      mover(`<circle r='7' fill='#ffb400'/>`, p, D, { kp: inn ? '1;0;0' : '0;1;1', kt: '0;.7;1' });
  });
  s += `<g class='pop'><rect x='${sx - 54}' y='${sy - 24}' width='108' height='48' rx='12' fill='#161b24' stroke='#ffb400' stroke-width='3'>${inn ? flashAt('fill', '#161b24', '#3a2d08', [0.72], D, 0.1) : ''}</rect>${TXT(sx, sy, o.from, fitF(o.from, 96, 20), WT)}</g>`;
  if (o.item) s += `<g class='in'${dl(0.2)}><g transform='translate(${sx} ${sy - 48})'>${chipS(o.item, '#ffb400', 14, Math.min(132, cwid(o.item, 14)))}</g></g>`;
  ys.forEach((y, i) => {
    s += `<g class='pop'${dl(0.15 + i * 0.1)}><rect x='${tx - 68}' y='${f1(y - 17)}' width='136' height='34' rx='9' fill='#161b24' stroke='#4d8dff' stroke-width='3'>${inn ? '' : flashAt('stroke', '#4d8dff', '#19c37d', [0.72], D, 0.1)}</rect>${TXT(tx, f1(y), o.to[i], fitF(o.to[i], 124, 18), WT)}</g>`;
  });
  return s;
}
function lvLayers(o) {
  const n = o.items.length,
    top = 12,
    h = 176 / n,
    lw = 236,
    px = 324,
    D = 3.8,
    cy = i => top + i * h + h / 2;
  let s = `<line x1='${px}' y1='${f1(cy(0))}' x2='${px}' y2='${f1(cy(n - 1))}' stroke='#2f3846' stroke-width='3' stroke-dasharray='2 8' stroke-linecap='round'/>`;
  o.items.forEach((t, i) => {
    const on = i === o.on,
      fr = [(0.5 * i) / (n - 1), 1 - (0.5 * i) / (n - 1)];
    s += `<g class='in'${dl(i * 0.1)}><path d='M${lw + 16} ${f1(cy(i))}H${px - 6}' stroke='#232a35' stroke-width='2'/><rect x='16' y='${f1(top + i * h + 3)}' width='${lw}' height='${f1(h - 6)}' rx='9' fill='${on ? '#2a2108' : '#161b24'}' stroke='${on ? '#ffb400' : '#4d8dff'}' stroke-width='3'>${on ? '' : flashAt('stroke', '#4d8dff', '#ffb400', fr, D)}</rect>${TXT(32, f1(cy(i)), t, fitF(t, lw - 32, Math.min(22, h * 0.5)), `fill='${on ? '#ffd36b' : '#ffffff'}' font-weight='700'`)}</g>`;
  });
  const p = `M${px} ${f1(cy(0))}V${f1(cy(n - 1))}V${f1(cy(0))}`;
  return s + mover(o.item ? chipS(o.item, '#ffb400', 14, Math.min(116, cwid(o.item, 14))) : `<circle r='8' fill='#ffb400'/>`, p, D, { still: `${px} ${f1(cy(0))}` });
}
function lvLoop(o) {
  const n = o.steps.length,
    ex = !!o.exit,
    cx = ex ? 150 : 200,
    cy = 100,
    r = 64,
    N = ex ? o.n : 1,
    lap = 2.6,
    b0 = n === 4 ? -45 : -90,
    R = Math.PI / 180,
    P = a => [cx + r * Math.cos(a * R), cy + r * Math.sin(a * R)];
  const [qx, qy] = P(b0),
    [ox, oy] = P(b0 + 180),
    C = 2 * Math.PI * r,
    ebx = 330,
    arcEx = -b0 * R * r,
    lineEx = ex ? ebx - 60 - (cx + r) : 0,
    len = N * C + (ex ? arcEx + lineEx : 0),
    T = ex ? 0.9 : 1,
    D = +(len / (C / lap) / T).toFixed(2);
  let path = `M${f1(qx)} ${f1(qy)}`;
  for (let k = 0; k < N; k++) path += `A${r} ${r} 0 1 1 ${f1(ox)} ${f1(oy)}A${r} ${r} 0 1 1 ${f1(qx)} ${f1(qy)}`;
  if (ex) path += `A${r} ${r} 0 0 1 ${cx + r} ${cy}H${ebx - 60}`;
  let s = `<circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='#2f3846' stroke-width='3'/>`;
  if (ex)
    s +=
      `<path class='draw'${dl(0.3)} d='M${cx + r} ${cy}H${ebx - 62}' stroke='#2f3846' stroke-width='3' fill='none'/><g class='pop'${dl(0.35)}><rect x='${ebx - 60}' y='${cy - 20}' width='120' height='40' rx='10' fill='#0d2a1d' stroke='#19c37d' stroke-width='3'>${flashAt('fill', '#0d2a1d', '#19c37d', [T], D, 0.04)}</rect>${TXT(ebx, cy, o.exit, fitF(o.exit, 104, 20), WT)}</g>` +
      (N > 1 ? TXT(cx, cy, N + '×', 22, "fill='#7d8694' font-weight='800' text-anchor='middle'") : '');
  s += mover(`<circle r='8' fill='#ffb400'/>`, path, D, { kp: ex ? '0;1;1' : null, kt: '0;' + T + ';1', still: `${f1(qx)} ${f1(qy)}` });
  o.steps.forEach((t, i) => {
    const a = b0 + (360 * i) / n,
      [x, y] = P(a),
      w = Math.min(cwid(t, 15), n === 4 ? 84 : 104),
      fr = [];
    for (let k = 0; k < N; k++) fr.push((T * (k * C + (a - b0) * R * r)) / len);
    s += `<g class='pop'${dl(i * 0.12)}><g transform='translate(${f1(x)} ${f1(y)})'><rect x='${f1(-w / 2)}' y='-14' width='${f1(w)}' height='28' rx='14' fill='#161b24' stroke='#4d8dff' stroke-width='3'>${flashAt('stroke', '#4d8dff', '#ffb400', fr, D, 0.04)}</rect>${TXT(0, 0, t, fitF(t, w - 14, 15), WT)}</g></g>`;
  });
  return s;
}
function lvFunnel(o) {
  const n = o.in.length,
    cw = Math.min(64, 360 / n - 8),
    pos = i => 200 + (i - (n - 1) / 2) * (cw + 8),
    k = o.keep.length,
    qos = j => 200 + (j - (k - 1) / 2) * (cw + 8),
    y0 = 22,
    y1 = 178,
    b = 0.8;
  let s =
    `<path d='M70 50H330L226 118V138H174V118Z' fill='#0f141c' stroke='#4d8dff' stroke-width='3' stroke-linejoin='round'/>` +
    (o.by ? TXT(200, 74, o.by, fitF(o.by, 170, 18), "fill='#ffb400' font-weight='700' text-anchor='middle'") : '');
  o.in.forEach((t, i) => {
    const kj = o.keep.indexOf(i),
      x = f1(pos(i)),
      c = chipS(t, '#4d8dff', 14, cw, '#161b24');
    if (reduceMo()) {
      s +=
        `<g transform='translate(${x} ${y0})' opacity='.3'>${c}</g>` +
        (kj < 0 ? `<path d='M${f1(pos(i) - cw / 2 + 8)} ${y0}H${f1(pos(i) + cw / 2 - 8)}' stroke='#ff5a4f' stroke-width='3'/>` : '');
      return;
    }
    const strike = `<path d='M${f1(pos(i) - cw / 2 + 8)} ${y0}H${f1(pos(i) + cw / 2 - 8)}' stroke='#ff5a4f' stroke-width='3' stroke-linecap='round' opacity='0'><animate attributeName='opacity' to='1' begin='${b}s' dur='.3s' fill='freeze'/></path>`;
    s +=
      kj < 0
        ? `<g transform='translate(${x} ${y0})'><g class='pop'${dl(i * 0.08)}>${c}</g><animate attributeName='opacity' to='0.3' begin='${b}s' dur='.4s' fill='freeze'/></g>${strike}`
        : `<g transform='translate(${x} ${y0})'><g class='pop'${dl(i * 0.08)}>${c}</g><animate attributeName='opacity' to='0.2' begin='${(b + kj * 0.3).toFixed(2)}s' dur='.2s' fill='freeze'/></g>`;
  });
  o.keep.forEach((i, j) => {
    const c = chipS(o.in[i], '#19c37d', 14, cw, '#0d2a1d'),
      bj = (b + j * 0.3).toFixed(2);
    s += reduceMo()
      ? `<g transform='translate(${f1(qos(j))} ${y1})'>${c}</g>`
      : `<g opacity='0'>${c}<animate attributeName='opacity' from='0' to='1' begin='${bj}s' dur='.15s' fill='freeze'/><animateMotion path='M${f1(pos(i))} ${y0}C${f1(pos(i))} 70 200 60 200 110S${f1(qos(j))} 150 ${f1(qos(j))} ${y1}' begin='${bj}s' dur='1.1s' fill='freeze'/></g>`;
  });
  return s;
}
function lvSplit(o) {
  const n = o.parts.length,
    X = 40,
    W = 320,
    gap = 14,
    pw = (W - (n - 1) * gap) / n,
    sw = W / n,
    wy = 30,
    py = 136,
    h = 42,
    j = !!o.join,
    b = 0.5,
    rm = reduceMo();
  let s = `<g opacity='${j ? (rm ? 1 : 0.25) : rm ? 0.3 : 1}'><rect x='${X}' y='${wy}' width='${W}' height='${h}' rx='10' fill='#161b24' stroke='#ffb400' stroke-width='3'/>${TXT(200, wy + h / 2, o.whole, fitF(o.whole, W - 20, 22), "fill='#ffffff' font-weight='800' text-anchor='middle'")}${AN(`<animate attributeName='opacity' to='${j ? 1 : 0.3}' begin='${j ? b + 1 : b}s' dur='.4s' fill='freeze'/>`)}</g>`;
  if (!j)
    for (let i = 1; i < n; i++) {
      const x = X + i * sw;
      s += `<path class='draw'${dl(b - 0.3 + i * 0.05)} d='M${f1(x)} ${wy - 4}l6 ${h / 2}l-10 ${h / 2 + 8}' stroke='#ffb400' stroke-width='2' fill='none'/>`;
    }
  o.parts.forEach((t, i) => {
    const px = X + i * (pw + gap),
      dx = f1(X + i * sw - px),
      dy = wy - py,
      box = `<rect x='${f1(px)}' y='${py}' width='${f1(pw)}' height='${h}' rx='10' fill='#161b24' stroke='#4d8dff' stroke-width='3'/>${TXT(f1(px + pw / 2), py + h / 2, t, fitF(t, pw - 12, 18), WT)}`;
    if (rm) {
      s += `<g opacity='${j ? 0.3 : 1}'>${box}</g>`;
      return;
    }
    s += j
      ? `<g>${box}<animateTransform attributeName='transform' type='translate' from='0 0' to='${dx} ${dy}' begin='${(b + i * 0.08).toFixed(2)}s' dur='.7s' fill='freeze'/><animate attributeName='opacity' to='0' begin='${b + 1}s' dur='.3s' fill='freeze'/></g>`
      : `<g transform='translate(${dx} ${dy})' opacity='0'>${box}<animate attributeName='opacity' to='1' begin='${b}s' dur='.2s' fill='freeze'/><animateTransform attributeName='transform' type='translate' from='${dx} ${dy}' to='0 0' begin='${(b + 0.1 + i * 0.08).toFixed(2)}s' dur='.7s' fill='freeze'/></g>`;
  });
  return s;
}
function lvRace(a) {
  const n = a.length,
    tm = Math.max(...a.map(x => x.t)) || 1,
    lh = Math.min(62, 176 / n),
    top = (200 - lh * n) / 2,
    x0 = 118,
    x1 = 292,
    D = 3.8,
    cols = ['#19c37d', '#4d8dff', '#ffb400'];
  let s = `<path d='M${x1 + 10} ${f1(top + 4)}V${f1(top + lh * n - 4)}' stroke='#ffb400' stroke-width='3' stroke-dasharray='5 5'/>`;
  a.forEach((x, i) => {
    const y = f1(top + i * lh + lh / 2),
      f = Math.max(0.05, (0.78 * x.t) / tm),
      lab = nfmt(x.t) + (x.u ? ' ' + x.u : '');
    s += `<g class='in'${dl(i * 0.1)}>${TXT(x0 - 16, y, x.l, fitF(x.l, x0 - 22, 20), "fill='#d7dce3' text-anchor='end'")}<line x1='${x0}' y1='${y}' x2='${x1}' y2='${y}' stroke='#2f3846' stroke-width='3' stroke-linecap='round'/></g>`;
    s += mover(`<circle r='10' fill='${cols[i % 3]}'/>`, `M${x0} ${y}H${x1}`, D, { kp: '0;1;1', kt: `0;${f.toFixed(3)};1`, still: `${x1} ${y}` });
    s += `<g opacity='${reduceMo() ? 1 : 0}'>${TXT(x1 + 22, y, lab, fitF(lab, 84, 20), "fill='#ffffff' font-weight='800'")}${AN(`<animate attributeName='opacity' values='0;0;1;1' keyTimes='0;${f.toFixed(3)};${Math.min(1, f + 0.02).toFixed(3)};1' dur='${D}s' repeatCount='indefinite'/>`)}</g>`;
  });
  return s;
}
function lvTime(o) {
  const ev = o.ev,
    n = ev.length,
    t0 = ev[0].t,
    sp = ev[n - 1].t - t0 || 1,
    x0 = 40,
    x1 = 352,
    y = 104,
    D = 4.2,
    T = 0.85,
    X = t => x0 + ((t - t0) / sp) * (x1 - x0);
  let s = `<path d='M18 ${y}H378' stroke='#2f3846' stroke-width='3'/><path d='M386 ${y}l-10 -6v12z' fill='#2f3846'/>`;
  s += mover(`<path d='M0 -62V62' stroke='#ffb400' stroke-width='2' opacity='.6'/>`, `M${x0} ${y}H${x1}`, D, { kp: '0;1;1', kt: `0;${T};1` });
  ev.forEach((e, i) => {
    const x = X(e.t),
      up = i % 2 === 0,
      f = (T * (x - x0)) / (x1 - x0),
      tl = nfmt(e.t) + (o.u ? ' ' + o.u : ''),
      sw = Math.max(40, Math.min(150, ((x1 - x0) / Math.max(1, n - 1)) * 2 - 8, 2 * Math.min(x, 400 - x) - 8));
    s += `<g class='in'${dl(i * 0.08)}>${TXT(f1(x), up ? y - 50 : y + 50, e.l, fitF(e.l, sw, 20), WT)}${TXT(f1(x), up ? y - 26 : y + 26, tl, fitF(tl, sw, 15), "fill='#a3acb9' text-anchor='middle'")}</g><circle cx='${f1(x)}' cy='${y}' r='8' fill='#ffb400'>${AN(`<animate attributeName='r' values='3;3;12;8;8' keyTimes='${KT([0, f, f + 0.03, f + 0.07, 1])}' dur='${D}s' repeatCount='indefinite'/>`)}</circle>`;
  });
  return s;
}
function lvGate(o) {
  const gx = 236,
    y = 114,
    D = 3.4,
    ok = o.ok,
    cw = Math.min(130, cwid(o.item, 16)),
    stop = gx - cw / 2 - 14,
    fa = (0.9 * (stop + 70)) / 540,
    rm = reduceMo();
  let s =
    TXT(gx, 28, o.rule, fitF(o.rule, 330, 22), "fill='#ffb400' font-weight='800' text-anchor='middle'") +
    `<path d='M10 ${y}H390' stroke='#2f3846' stroke-width='3' stroke-dasharray='2 9' stroke-linecap='round'/><rect x='${gx - 9}' y='${y - 62}' width='18' height='10' rx='3' fill='#2f3846'/><rect x='${gx - 9}' y='${y + 52}' width='18' height='10' rx='3' fill='#2f3846'/>`;
  s += `<rect x='${gx - 6}' y='${y - 50}' width='12' height='${ok && rm ? 10 : 100}' rx='6' fill='#161b24' stroke='#4d8dff' stroke-width='3'>${ok ? flashAt('stroke', '#4d8dff', '#19c37d', [fa + 0.04], D, 0.08) + AN(`<animate attributeName='height' values='100;100;10;10;100;100' keyTimes='${KT([0, fa - 0.1, fa - 0.02, 0.8, 0.9, 1])}' dur='${D}s' repeatCount='indefinite'/>`) : flashAt('stroke', '#4d8dff', '#ff5a4f', [0.44], D, 0.12)}</rect>`;
  const it = chipS(o.item, '#ffb400', 16, cw);
  if (ok) {
    s += mover(it, `M-70 ${y}H470`, D, { kp: '0;1;1', kt: '0;.9;1', still: `${gx + cw / 2 + 30} ${y}` });
    s += `<g opacity='${rm ? 1 : 0}'><use href='#check' x='${gx + 22}' y='${y + 28}' width='30' height='30' stroke='#19c37d' stroke-width='3'/>${AN(`<animate attributeName='opacity' values='0;0;1;1;0' keyTimes='${KT([0, fa, fa + 0.03, 0.85, 1])}' dur='${D}s' repeatCount='indefinite'/>`)}</g>`;
  } else {
    const l1 = stop + 70,
      l2 = stop - 24,
      ka = (l1 / (l1 + l2)).toFixed(3);
    s += mover(it, `M-70 ${y}H${f1(stop)}H24`, D, { kp: `0;${ka};1;1`, kt: '0;.4;.78;1', still: `${f1(stop)} ${y}` });
    s += `<g opacity='${rm ? 1 : 0}'><use href='#cross' x='${gx + 16}' y='${y + 28}' width='30' height='30' stroke='#ff5a4f' stroke-width='3'/>${AN(`<animate attributeName='opacity' values='0;0;1;1;0' keyTimes='${KT([0, 0.39, 0.42, 0.85, 1])}' dur='${D}s' repeatCount='indefinite'/>`)}</g>`;
  }
  return s;
}
function lvGraph(o) {
  const n = o.nodes.length,
    E = o.edges,
    lev = Array(n).fill(-1),
    inc = Array(n).fill(0);
  E.forEach(e => inc[e[1]]++);
  for (let i = 0; i < n; i++) if (!inc[i]) lev[i] = 0;
  if (lev.every(l => l < 0)) lev[0] = 0;
  for (let it = 0; it < n; it++) {
    let ch = false;
    E.forEach(([a, b]) => {
      if (lev[a] >= 0 && lev[b] < lev[a] + 1 && lev[a] < 3) {
        lev[b] = lev[a] + 1;
        ch = true;
      }
    });
    if (!ch) break;
  }
  for (let i = 0; i < n; i++) if (lev[i] < 0) lev[i] = 0;
  const C = Math.max(...lev) + 1,
    cols = [...Array(C)].map(() => []);
  lev.forEach((l, i) => cols[l].push(i));
  const colW = 372 / C,
    nw = Math.min(130, colW - 22),
    pos = [];
  cols.forEach((c, ci) =>
    c.forEach((i, ri) => {
      pos[i] = [14 + colW * (ci + 0.5), (200 * (ri + 1)) / (c.length + 1)];
    }),
  );
  const pe = new Set();
  for (let i = 1; i < o.path.length; i++) pe.add(o.path[i - 1] + '>' + o.path[i]);
  let s = `<defs><marker id='ga' viewBox='0 0 10 10' refX='5' refY='5' markerWidth='4' markerHeight='4' orient='auto'><path d='M0 0L10 5L0 10z' fill='#7d8694'/></marker><marker id='gb' viewBox='0 0 10 10' refX='5' refY='5' markerWidth='3.5' markerHeight='3.5' orient='auto'><path d='M0 0L10 5L0 10z' fill='#ffb400'/></marker></defs>`;
  E.forEach(([a, b], i) => {
    const [ax, ay] = pos[a],
      [bx, by] = pos[b],
      on = pe.has(a + '>' + b);
    s += `<path class='draw'${dl(0.2 + i * 0.06)} d='M${f1(ax)} ${f1(ay)}L${f1((ax + bx) / 2)} ${f1((ay + by) / 2)}L${f1(bx)} ${f1(by)}' stroke='${on ? '#ffb400' : '#3a4352'}' stroke-width='${on ? 4 : 3}' fill='none' marker-mid='url(#${on ? 'gb' : 'ga'})'/>`;
  });
  let D = 0,
    cum = [0];
  if (o.path.length > 1) {
    for (let i = 1; i < o.path.length; i++) {
      const [ax, ay] = pos[o.path[i - 1]],
        [bx, by] = pos[o.path[i]];
      cum.push(cum[i - 1] + Math.hypot(bx - ax, by - ay));
    }
    D = +(1 + o.path.length * 0.7).toFixed(1);
    s += mover(`<circle r='8' fill='#ffb400'/>`, 'M' + o.path.map(i => f1(pos[i][0]) + ' ' + f1(pos[i][1])).join('L'), D, { kp: '0;1;1', kt: '0;.85;1' });
  }
  const tot = cum[cum.length - 1] || 1;
  o.nodes.forEach((t, i) => {
    const [x, y] = pos[i],
      k = o.path.indexOf(i);
    s += `<g class='pop'${dl(i * 0.08)}><rect x='${f1(x - nw / 2)}' y='${f1(y - 15)}' width='${f1(nw)}' height='30' rx='8' fill='#161b24' stroke='${k >= 0 ? '#ffb400' : '#4d8dff'}' stroke-width='3'>${k >= 0 && D ? flashAt('fill', '#161b24', '#3a2d08', [(0.85 * cum[k]) / tot], D, 0.06) : ''}</rect>${TXT(f1(x), f1(y), t, fitF(t, nw - 12, 16), WT)}</g>`;
  });
  return s;
}
function lvMorph(o) {
  const D = 3.6,
    y = 92,
    lab = (x, t, c) => (t ? TXT(x, 154, t, fitF(t, 124, 18), `fill='${c}' font-weight='700' text-anchor='middle'`) : '');
  let s = `<g class='pop'><rect x='20' y='57' width='96' height='70' rx='10' fill='none' stroke='#4d8dff' stroke-width='3' stroke-dasharray='6 5'/><path d='M34 72h40M44 86h56M30 100h28M50 114h44' stroke='#7d8694' stroke-width='4' stroke-linecap='round'/></g>${lab(68, o.from, '#ffffff')}`;
  s += `<path d='M118 ${y}H156M244 ${y}H282' stroke='#2f3846' stroke-width='3'/>`;
  s += `<g class='pop'${dl(0.15)}><rect x='160' y='60' width='80' height='64' rx='14' fill='#161b24' stroke='#ffb400' stroke-width='3'>${flashAt('fill', '#161b24', '#3a2d08', [0.42], D, 0.12)}</rect><g transform='translate(182 74)'><g>${AN(`<animateTransform attributeName='transform' type='rotate' from='0 18 18' to='360 18 18' dur='5s' repeatCount='indefinite'/>`)}<use href='#gear' width='36' height='36' stroke='#ffb400' stroke-width='2'/></g></g></g>${lab(200, o.via, '#ffb400')}`;
  s += `<g class='pop'${dl(0.3)}><rect x='284' y='57' width='96' height='70' rx='10' fill='#0d2a1d' stroke='#19c37d' stroke-width='3'>${flashAt('stroke', '#19c37d', '#ffffff', [0.86], D, 0.06)}</rect><path d='M284 80h96M284 104h96M318 57v70' stroke='#19c37d' stroke-width='2' opacity='.6'/></g>${lab(332, o.to, '#ffffff')}`;
  s += mover(`<circle r='7' fill='#ffb400'/>`, `M116 ${y}H182`, D, { kp: '0;1;1;1', kt: '0;.3;.31;1', op: '1;1;0;0', opk: '0;.3;.31;1' });
  s += mover(`<circle r='7' fill='#19c37d'/>`, `M218 ${y}H300`, D, { kp: '0;0;1;1', kt: '0;.55;.85;1', op: '0;0;1;1;0', opk: '0;.55;.56;.86;1' });
  return s;
}
const ACR = {
  dns: 'DNS',
  tls: 'TLS',
  tcp: 'TCP',
  oauth: 'OAuth',
  cqrs: 'CQRS',
  cdn: 'CDN',
  jwt: 'JWT',
  rag: 'RAG',
  mcp: 'MCP',
  lru: 'LRU',
  kv: 'KV',
  lora: 'LoRA',
  jit: 'JIT',
  cpu: 'CPU',
  api: 'API',
  ci: 'CI',
  cors: 'CORS',
  dom: 'DOM',
  websocket: 'WebSocket',
};
const presetTitle = n =>
  n === 'n-plus-one'
    ? 'N + 1 queries'
    : n
        .split('-')
        .map(w => ACR[w] || w)
        .join(' ')
        .replace(/^./, x => x.toUpperCase());
function sceneOf(sc) {
  if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return null;
  const S = (x, n) =>
      String(x == null ? '' : x)
        .trim()
        .slice(0, n),
    CO = c => (['a', 'b', 'g', 'r'].includes(c) ? c : '');
  const N = [],
    ids = new Set();
  (Array.isArray(sc.n) ? sc.n : []).slice(0, 7).forEach(x => {
    if (!x || typeof x !== 'object') return;
    const id = S(x.id, 16);
    if (!id || ids.has(id)) return;
    ids.add(id);
    const at =
      Array.isArray(x.at) && x.at.length === 2 && isFinite(+x.at[0]) && isFinite(+x.at[1])
        ? [Math.max(0, Math.min(4, +x.at[0])), Math.max(0, Math.min(2, +x.at[1]))]
        : null;
    N.push({ id, l: S(x.l, 22) || id, i: ICON_NAMES.has(x.i) ? x.i : '', c: CO(x.c) || 'b', at });
  });
  if (N.length < 2) return null;
  if (N.some(x => !x.at))
    N.forEach((x, i) => {
      x.at = [(i * 4) / (N.length - 1), 1];
    });
  const steps = [];
  (Array.isArray(sc.s) ? sc.s : []).slice(0, 10).forEach(st => {
    if (!st || typeof st !== 'object') return;
    const and = st.and === true;
    if (Array.isArray(st.go)) {
      const p = st.go
        .map(x => S(x, 16))
        .filter(x => ids.has(x))
        .filter((x, i, a) => !i || x !== a[i - 1])
        .slice(0, 6);
      if (p.length < 2) return;
      const w = st.wait === true ? 99 : Number.isInteger(+st.wait) && +st.wait > 0 ? Math.min(9, +st.wait) : 0;
      steps.push({ go: p, t: S(st.t, 18), c: CO(st.c) || 'a', back: st.back === true, wait: w, and });
    } else if (ids.has(S(st.hit, 16))) steps.push({ hit: S(st.hit, 16), c: CO(st.c) || 'a', and });
    else if (ids.has(S(st.mark, 16)) && S(st.t, 10)) steps.push({ mark: S(st.mark, 16), t: S(st.t, 10), and });
  });
  if (!steps.length) return null;
  steps[0].and = false;
  const E = [],
    seen = new Set(),
    add = (a, b) => {
      const q = a < b ? a + '|' + b : b + '|' + a;
      if (a !== b && !seen.has(q)) {
        seen.add(q);
        E.push([a, b]);
      }
    };
  (Array.isArray(sc.e) ? sc.e : []).forEach(e => {
    if (Array.isArray(e) && ids.has(S(e[0], 16)) && ids.has(S(e[1], 16))) add(S(e[0], 16), S(e[1], 16));
  });
  steps.forEach(s => {
    if (s.go) for (let i = 1; i < s.go.length; i++) add(s.go[i - 1], s.go[i]);
  });
  return { n: N, e: E.slice(0, 14), s: steps };
}
function presetOf(name, l) {
  const p = PRESETS[name];
  if (!p) return null;
  const L = Object.assign({}, p[1]);
  if (l && typeof l === 'object')
    for (const k in l)
      if (k in L) {
        const v = String(l[k] == null ? '' : l[k])
          .trim()
          .slice(0, 22);
        if (v) L[k] = v;
      }
  const sub = t => t.replace(/\$(\w+)/g, (m, k) => (L[k] != null ? L[k] : m));
  const n = p[0].split(' ').map(e => {
    const [id, at, i, c] = e.split(':'),
      xy = at.split(',').map(Number);
    return { id, l: L[id] || id, at: xy, i: i || '', c: c || 'b' };
  });
  const s = p[2].split('|').map(str => {
    const tk = str.trim().split(' '),
      f = tk.filter(x => /^\+(and|back|wait\d*)$/.test(x)),
      col = (tk.find(x => /^![abgr]$/.test(x)) || '').slice(1),
      rest = tk.filter(x => !f.includes(x) && !/^![abgr]$/.test(x)),
      o = { and: f.includes('+and') };
    const w = f.find(x => x.startsWith('+wait'));
    if (rest[0].startsWith('@')) {
      o.mark = rest[0].slice(1);
      o.t = sub(rest.slice(1).join(' '));
    } else if (rest[0].startsWith('#')) {
      o.hit = rest[0].slice(1);
      o.c = rest[1] || 'a';
    } else {
      o.go = rest[0].split('>');
      o.t = sub(rest.slice(1).join(' '));
      o.c = col || 'a';
      o.back = f.includes('+back');
      if (w) o.wait = w.length > 5 ? +w.slice(5) : true;
    }
    return o;
  });
  return sceneOf({ n, s });
}
const TINT = { a: '#2a2108', b: '#0f1a2e', g: '#0d2a1d', r: '#2a1214' };
function holdAnim(attr, base, ch, D) {
  if (!ch.length || reduceMo()) return '';
  const v = [base],
    k = [0];
  ch.slice()
    .sort((a, b) => a[0] - b[0])
    .forEach(([f, val]) => {
      v.push(v[v.length - 1], val);
      k.push(f, f + 0.015);
    });
  v.push(v[v.length - 1], base, base);
  k.push(0.975, 0.99, 1);
  return `<animate attributeName='${attr}' values='${v.join(';')}' keyTimes='${KT(k)}' dur='${D}s' repeatCount='indefinite'/>`;
}
function lvScene(o) {
  const N = o.n,
    ix = {};
  N.forEach((x, i) => {
    ix[x.id] = i;
  });
  const cs = N.map(x => x.at[0]),
    rs = N.map(x => x.at[1]),
    c0 = Math.min(...cs),
    c1 = Math.max(...cs),
    r0 = Math.min(...rs),
    r1 = Math.max(...rs);
  const P = N.map(x => [c1 > c0 ? 62 + ((x.at[0] - c0) / (c1 - c0)) * 276 : 200, r1 > r0 ? 30 + ((x.at[1] - r0) / (r1 - r0)) * 140 : 100]);
  const NW = N.map((x, i) => {
    let g = 999;
    N.forEach((y, j) => {
      if (i !== j && Math.abs(P[i][1] - P[j][1]) < 50) g = Math.min(g, Math.abs(P[i][0] - P[j][0]));
    });
    return Math.max(50, Math.min(120, g - 12, 2 * Math.min(P[i][0], 400 - P[i][0]) - 6));
  });
  const H = x => (x.i ? 48 : 32),
    rm = reduceMo();
  // timeline: each step gets a start and an end, in seconds
  const T = [];
  let gs = 0.4,
    ge = 0.4;
  o.s.forEach(st => {
    const d = st.go ? (0.7 + 0.42 * (st.go.length - 1)) * (st.back ? 2 : 1) : st.hit ? 0.45 : 0.4,
      s = st.and ? gs : ge;
    if (!st.and) gs = s;
    T.push([s, s + d]);
    ge = Math.max(ge, s + d);
  });
  const D = +(ge + 1.4).toFixed(2),
    F = x => x / D;
  let s = '';
  o.e.forEach(([a, b]) => {
    const [x1, y1] = P[ix[a]],
      [x2, y2] = P[ix[b]];
    s += `<path class='draw' d='M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}' stroke='#2f3846' stroke-width='3' fill='none'/>`;
  });
  // nodes, their state changes and badges
  const hits = {},
    marks = {};
  o.s.forEach((st, i) => {
    if (st.hit) (hits[st.hit] = hits[st.hit] || []).push([F(T[i][0]), st.c]);
    if (st.mark) (marks[st.mark] = marks[st.mark] || []).push([F(T[i][0]), st.t]);
  });
  N.forEach((x, i) => {
    const [cx, cy] = P[i],
      h = H(x),
      nw = NW[i],
      [tt, ff] = fitChip(x.l, nw, 16),
      hs = hits[x.id] || [];
    const last = hs.length ? hs[hs.length - 1][1] : '';
    s +=
      `<g transform='translate(${f1(cx)} ${f1(cy)})'><g class='pop'${dl(i * 0.07)}><rect x='${f1(-nw / 2)}' y='${-h / 2}' width='${f1(nw)}' height='${h}' rx='9' fill='${rm && last ? TINT[last] : '#161b24'}' stroke='${rm && last ? LCOL[last] : LCOL[x.c]}' stroke-width='3'>${holdAnim(
        'stroke',
        LCOL[x.c],
        hs.map(([f, c]) => [f, LCOL[c]]),
        D,
      )}${holdAnim(
        'fill',
        '#161b24',
        hs.map(([f, c]) => [f, TINT[c]]),
        D,
      )}</rect>` +
      (x.i ? `<use href='#${x.i}' x='-11' y='${-h / 2 + 4}' width='22' height='22' stroke='#ffb400' stroke-width='2'/>` : '') +
      TXT(0, x.i ? 11 : 0, tt, ff, WT) +
      '</g></g>';
  });
  N.forEach((x, i) => {
    const ms = marks[x.id];
    if (!ms) return;
    const [cx, cy] = P[i],
      h = H(x),
      nw = NW[i];
    ms.forEach(([f, t], j) => {
      const end = j + 1 < ms.length ? ms[j + 1][0] : 0.975,
        col = t === '✓' ? '#19c37d' : t === '✗' || /✗/.test(t) ? '#ff5a4f' : '#ffb400',
        w = Math.min(74, cwid(t, 13) - 6);
      if (rm && j < ms.length - 1) return;
      s += `<g transform='translate(${f1(Math.min(cx + nw / 2 - 6, 398 - w / 2))} ${f1(Math.max(12, cy - h / 2 - 2))})' opacity='${rm ? 1 : 0}'><rect x='${f1(-w / 2)}' y='-11' width='${f1(w)}' height='22' rx='11' fill='${col}'/>${TXT(0, 0, t, fitF(t, w - 8, 13), "fill='#000000' font-weight='800' text-anchor='middle'")}${AN(`<animate attributeName='opacity' values='0;0;1;1;0;0' keyTimes='${KT([0, f, f + 0.015, end, end + 0.012, 1])}' dur='${D}s' repeatCount='indefinite'/>`)}</g>`;
    });
  });
  // tokens travelling along the nodes
  if (!rm)
    o.s.forEach((st, i) => {
      if (!st.go) return;
      let pts = st.go.map(id => P[ix[id]]);
      if (st.wait) {
        const a = pts[pts.length - 2],
          b = pts[pts.length - 1];
        pts = pts.slice(0, -1).concat([[a[0] + (b[0] - a[0]) * 0.62, a[1] + (b[1] - a[1]) * 0.62]]);
      }
      if (st.back) pts = pts.concat(pts.slice(0, -1).reverse());
      const path = 'M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L'),
        fs = F(T[i][0]),
        fe = F(T[i][1]);
      let hide = fe + 0.012;
      if (st.wait) {
        let k = 0,
          j = i + 1;
        for (; j < o.s.length; j++) if (!o.s[j].and && ++k >= st.wait) break;
        hide = st.wait >= 99 || j >= o.s.length ? 0.975 : F(T[j][0]);
      }
      const tok = st.t ? chipS(st.t, LCOL[st.c], 13, Math.min(98, cwid(st.t, 13)), TINT[st.c]) : `<circle r='8' fill='${LCOL[st.c]}'/>`;
      s += `<g opacity='0'>${tok}<animateMotion path='${path}' dur='${D}s' repeatCount='indefinite' keyPoints='0;0;1;1' keyTimes='${KT([0, fs, fe, 1])}' calcMode='linear'/><animate attributeName='opacity' values='0;0;1;1;0;0' keyTimes='${KT([0, fs, fs + 0.012, hide, hide + 0.012, 1])}' dur='${D}s' repeatCount='indefinite'/></g>`;
    });
  return s;
}

const PLATECSS =
    '<style>:host{display:block;position:relative}svg.pxdefs{position:absolute;width:0;height:0}' +
    Press.css +
    Plates.css +
    `
.plate{clip-path:inset(-3px)} /* what slides in from the side stays inside the picture */
.re{position:absolute;right:0;bottom:0;border:0;background:none;color:#171614;font:600 12px 'Schibsted Grotesk',system-ui,sans-serif;padding:8px;cursor:pointer;opacity:0}:host(:hover) .re,.re:focus-visible{opacity:1}.re:focus-visible{outline:2px solid #171614}</style>`;
const plateRes = el => Math.min(2, Math.max(1, (((el && el.clientWidth) || 480) / 512) * (window.devicePixelRatio || 1)));
function plate(v, o) {
  const r = Plates.draw(v, Object.assign({ still: reduceMo(), lang: pageLang(), res: plateRes() }, o));
  return PLATECSS + Press.defs(1, r.k.A, r.k.B) + r.svg;
}

function flatLive(v) {
  const LVR = {
      vars: lvVars,
      flow: lvFlow,
      vs: lvVs,
      num: lvNum,
      term: lvTerm,
      pipe: lvPipe,
      queue: lvQueue,
      fan: lvFan,
      layers: lvLayers,
      loop: lvLoop,
      funnel: lvFunnel,
      split: lvSplit,
      race: lvRace,
      time: lvTime,
      gate: lvGate,
      graph: lvGraph,
      morph: lvMorph,
      scene: lvScene,
    },
    lk = Object.keys(LVR).find(k => v[k]);
  const body = lk ? LVR[lk](v[lk]) : v.seq ? lvSeq(v.seq, v.on) : v.map ? lvMap(v.map, v.q) : '';
  return (
    '<style>' +
    LCSS +
    '</style>' +
    ICONS +
    (body
      ? `<svg viewBox='0 0 400 200' xmlns='http://www.w3.org/2000/svg'>${body}${AN("<rect width='1' height='1' fill='none'><animate attributeName='opacity' values='0;1' dur='1s' repeatCount='indefinite'/></rect>")}</svg>`
      : '')
  );
}
function countUp(live) {
  const el = live.querySelector('[data-count]'),
    my = ++cntA;
  if (el && !reduceMo()) {
    const to = +el.dataset.count,
      suf = el.dataset.suf || '',
      t0 = performance.now();
    const f = now => {
      if (my !== cntA) return;
      const k = Math.min(1, (now - t0) / 900);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + suf;
      if (k < 1) requestAnimationFrame(f);
    };
    el.textContent = '0' + suf;
    requestAnimationFrame(f);
  }
}

const LOOKS = {
  porcelana: {
    onA: '#ffffff',
    map: {
      '#ffb400': '#171c26',
      '#4d8dff': '#7d8aa0',
      '#19c37d': '#1f9d61',
      '#ff5a4f': '#d6493d',
      '#ffd36b': '#ffffff',
      '#6ea8ff': '#3b4454',
      '#3ad69a': '#1f9d61',
      '#ff9e94': '#d6493d',
      '#ffffff': '#171c26',
      '#fff': '#171c26',
      '#e8ebf0': '#171c26',
      '#d7dce3': '#3b4454',
      '#c9d1db': '#3b4454',
      '#a3acb9': '#5f6a7c',
      '#8b95a5': '#5f6a7c',
      '#7d8694': '#5f6a7c',
      '#5d6675': '#7b8697',
      '#454d5a': '#7b8697',
      '#161b24': '#ffffff',
      '#11151c': '#ffffff',
      '#0f141c': '#ffffff',
      '#0b0e13': '#ffffff',
      '#000': '#f3f5f8',
      '#000000': '#f3f5f8',
      '#2f3846': '#b9c2ce',
      '#3a4352': '#b9c2ce',
      '#232a35': '#e0e4ea',
      '#1b212b': '#e0e4ea',
      '#2a2108': '#e6e8ec',
      '#3a2d08': '#e6e8ec',
      '#2b2208': '#e6e8ec',
      '#0f1a2e': '#eef1f5',
      '#0d2a1d': '#e5f4ec',
      '#2a1214': '#f8e8e6',
    },
  },
  grafit: {
    onA: '#1a1408',
    map: {
      '#ffb400': '#f2bd73',
      '#4d8dff': '#c9cace',
      '#19c37d': '#7ed0a2',
      '#ff5a4f': '#f28f86',
      '#ffd36b': '#1a1408',
      '#6ea8ff': '#c9cace',
      '#3ad69a': '#7ed0a2',
      '#ff9e94': '#f28f86',
      '#ffffff': '#f1f1f3',
      '#fff': '#f1f1f3',
      '#e8ebf0': '#f1f1f3',
      '#d7dce3': '#c9cace',
      '#c9d1db': '#c9cace',
      '#a3acb9': '#9698a0',
      '#8b95a5': '#9698a0',
      '#7d8694': '#9698a0',
      '#5d6675': '#787a83',
      '#454d5a': '#787a83',
      '#161b24': '#2e3035',
      '#11151c': '#2e3035',
      '#0f141c': '#2e3035',
      '#0b0e13': '#2e3035',
      '#000': '#1f2023',
      '#000000': '#1f2023',
      '#2f3846': '#4a4d55',
      '#3a4352': '#4a4d55',
      '#232a35': '#3b3e44',
      '#1b212b': '#3b3e44',
      '#2a2108': '#3a3428',
      '#3a2d08': '#3a3428',
      '#2b2208': '#3a3428',
      '#0f1a2e': '#2b2d31',
      '#0d2a1d': '#24352e',
      '#2a1214': '#3a2a2c',
    },
  },
  tusze: {
    onA: '#1b2069',
    map: {
      '#ffb400': '#ff5c39',
      '#4d8dff': '#1f27a8',
      '#19c37d': '#1f27a8',
      '#ff5a4f': '#ff5c39',
      '#ffd36b': '#c4320f',
      '#6ea8ff': '#1f27a8',
      '#3ad69a': '#1f27a8',
      '#ff9e94': '#c4320f',
      '#ffffff': '#1b2069',
      '#fff': '#1b2069',
      '#e8ebf0': '#1b2069',
      '#d7dce3': '#333a85',
      '#c9d1db': '#333a85',
      '#a3acb9': '#545b9d',
      '#8b95a5': '#545b9d',
      '#7d8694': '#545b9d',
      '#5d6675': '#6d74b0',
      '#454d5a': '#6d74b0',
      '#161b24': '#f8f9fd',
      '#11151c': '#f8f9fd',
      '#0f141c': '#f8f9fd',
      '#0b0e13': '#f8f9fd',
      '#000': '#eef0f7',
      '#000000': '#eef0f7',
      '#2f3846': '#8b93c9',
      '#3a4352': '#8b93c9',
      '#232a35': '#c8cde6',
      '#1b212b': '#c8cde6',
      '#2a2108': '#ffd8cd',
      '#3a2d08': '#ffd8cd',
      '#2b2208': '#ffd8cd',
      '#0f1a2e': '#dfe2f5',
      '#0d2a1d': '#dfe2f5',
      '#2a1214': '#ffd8cd',
    },
  },
};
function skinRoot(root) {
  const look = LOOKS[document.documentElement.dataset.look];
  if (!look || !root) return;
  const paint = v =>
    String(v).replace(/#[0-9a-fA-F]{3,8}\b/g, h => {
      const k = h.toLowerCase(),
        full = k.length === 4 ? '#' + [...k.slice(1)].map(c => c + c).join('') : k.slice(0, 7);
      return look.map[full] || look.map[k] || h;
    });
  root.querySelectorAll('*').forEach(el => {
    const tag = el.tagName.toLowerCase();
    for (const a of ['fill', 'stroke', 'values', 'stop-color']) {
      const v = el.getAttribute(a);
      if (!v || v === 'none' || v[0] === 'u') continue;
      if (tag === 'text' && a === 'fill' && /^#0{3,6}$/i.test(v)) {
        el.setAttribute(a, look.onA);
        continue;
      }
      el.setAttribute(a, paint(v));
    }
  });
}

const FORMS = [
  ['Queue', { queue: { in: 'API', items: ['order 1', 'order 2', 'order 3'], out: 'Worker' } }],
  ['Pipeline', { pipe: { stages: ['Auth', 'Logging', 'Handler'], item: 'request', back: 'response' } }],
  ['Broadcast', { fan: { from: 'Upload API', to: ['Search', 'Mail', 'Audit'], item: 'file', in: false } }],
  ['Layers', { layers: { items: ['Controller', 'Service', 'Repository', 'Database'], item: 'query', on: 2 } }],
  ['Loop', { loop: { steps: ['Plan', 'Act', 'Check'], exit: 'Answer', n: 2 } }],
  ['Filter', { funnel: { in: ['a', 'b', 'c', 'd', 'e'], keep: [0, 3], by: 'score > 0.8' } }],
  ['Split', { split: { whole: 'report.pdf', parts: ['part 1', 'part 2', 'part 3'], join: false } }],
  [
    'Race',
    {
      race: [
        { l: 'cache', t: 10, u: 'ms' },
        { l: 'database', t: 300, u: 'ms' },
      ],
    },
  ],
  [
    'Timeline',
    {
      time: {
        ev: [
          { l: 'try', t: 0 },
          { l: 'retry', t: 1 },
          { l: 'retry', t: 3 },
          { l: 'give up', t: 7 },
        ],
        u: 's',
      },
    },
  ],
  ['Check', { gate: { item: 'request', rule: 'valid token?', ok: false } }],
  [
    'Call graph',
    {
      graph: {
        nodes: ['Controller', 'Service', 'Repository', 'DbContext'],
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
        path: [0, 1, 2, 3],
      },
    },
  ],
  ['Change of form', { morph: { from: 'JSON text', via: 'deserialize', to: 'Order object' } }],
  [
    'Comparison',
    {
      vs: [
        { l: 'before', v: 300, u: 'ms' },
        { l: 'after', v: 40, u: 'ms' },
      ],
    },
  ],
  ['Number', { num: { v: '1536', l: 'numbers in one embedding' } }],
  ['Sequence', { seq: ['The', 'cat', 'sat', 'on', 'the', 'mat'], on: 1 }],
  [
    'Map',
    {
      map: [
        { l: 'dog', x: 0.2, y: 0.75, c: 'b' },
        { l: 'cat', x: 0.34, y: 0.5, c: 'a' },
        { l: 'car', x: 0.8, y: 0.2, c: 'g' },
        { l: 'truck', x: 0.86, y: 0.5, c: 'r' },
      ],
      q: 0,
    },
  ],
  ['Term', { term: { w: 'Idempotency', d: 'doing it twice changes nothing more' } }],
  [
    'Variables',
    {
      vars: [
        { n: 'userId', v: '42' },
        { n: 'order.Status', v: '"Cancelled"', c: true },
        { n: 'retries', v: '3' },
      ],
    },
  ],
];

const PURE = {
  USE_PROFILES: { svg: true },
  ADD_TAGS: ['use'],
  FORBID_TAGS: ['style', 'image', 'foreignObject', 'foreignobject', 'a', 'script'],
  FORBID_ATTR: ['style', 'color', 'bgcolor', 'class'],
  RETURN_DOM_FRAGMENT: true,
};

const VCSS =
  '#ic{position:absolute;width:0;height:0;overflow:hidden}use:not([stroke]){stroke:var(--blue)}use:not([stroke-width]){stroke-width:2}.kx{fill:var(--amber)}svg{display:block;width:100%;height:100%}text{font-family:Figtree,system-ui,sans-serif;cursor:pointer}text:hover{text-decoration:underline}[data-s]{transition:opacity .35s}.fut{opacity:.12}.past{opacity:.5}.on{opacity:1}.p{animation:p 1.2s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes p{50%{fill:var(--amber);transform:scale(1.25)}}@media (prefers-reduced-motion:reduce){.p{animation:none}[data-s]{transition:none}}';
const LOADER = `<svg viewBox='0 0 800 450' xmlns='http://www.w3.org/2000/svg'><line x1='120' y1='225' x2='680' y2='225' stroke='#ffb400' stroke-width='8'/>${[120, 307, 493, 680].map((x, i) => `<circle class='p' style='animation-delay:${i * 0.25}s' cx='${x}' cy='225' r='20' fill='#000' stroke='#ffb400' stroke-width='6'/>`).join('')}</svg>`;

const PCSS =
  '#ic{position:absolute;width:0;height:0;overflow:hidden}svg.px{display:block;width:100%;height:100%;overflow:visible}.kx{text-decoration:underline;text-decoration-thickness:.09em;text-underline-offset:.16em}text:hover{text-decoration:underline}';

function engraving(text, o = {}) {
  const sd = Press.hash(text || 'lector'),
    [A, B] = o.inks || Press.SETS[sd % Press.SETS.length],
    f = o.fig || Press.pick(text, null, sd),
    w = o.w || 512,
    h = o.h || 268,
    s = o.size || h * 1.06,
    x = o.x == null ? w * (0.5 + (((sd >>> 4) % 5) - 2) * 0.05) : o.x,
    id = 'e' + sd.toString(36) + (engraving.n = (engraving.n || 0) + 1);
  return `<svg class='eng' viewBox='0 0 ${w} ${h}' preserveAspectRatio='xMidYMid slice' aria-hidden='true'><defs><pattern id='${id}' patternUnits='userSpaceOnUse' width='170' height='170'><image href='${Press.tile(B)}' width='170' height='170'/></pattern></defs>${o.block === false ? '' : `<rect width='${w}' height='${h}' fill='url(#${id})'/>`}${Press.figure(f, x, h * (o.y || 0.5), s, { color: A, res: o.res || 1.4, frames: reduceMo() || o.still ? 1 : 8, dur: 1.6 + (sd % 7) / 10 })}</svg>`;
}

export { FORMS, ICONS, ICON_NAMES, LOADER, PCSS, PLATECSS, PRESETS, PRESET_NAMES, PURE, Plates, VCSS, countUp, engraving, flatLive, liveOf, plate, plateRes, presetTitle, reduceMo, skinRoot }
