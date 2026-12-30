/* board: an abstraction laid over the fixed map like a sheet of tracing paper.
   The map below never changes shape. On the sheet stands what somebody drew: a lens computed from the code, or an agent's
   own view. Threads tie each thing on the sheet to its place on the map, and the line of every arrow says how far the
   code confirms it. app.js mounts it with the map's own helpers; Lector drives it through window.Archlens. */
const Board = (() => {
'use strict';
const SVGN = 'http://www.w3.org/2000/svg';
const EMBED = /[?&]embed=1/.test(location.search);
const TEXT = {
  en: {
    confirmed: '{0} of {1} confirmed by the code', all: 'all {0} confirmed by the code', close: 'Close the sheet', bigger: 'Larger sheet', smaller: 'Smaller sheet', remove: 'Remove', sure: 'Remove it for good?',
    prev: 'Back', next: 'Next', play: 'Tell it', pause: 'Stop', asknext: 'Ask further', open: 'Open the code', closer: 'Draw this closer', closerq: 'Show me closer: {0}. What is it, what does it do here, and what depends on it?',
    line: 'confirmed by the code', path: 'joined through other code: {0}', place: 'the place is real, its meaning is the author’s reading', idea: 'an idea, not a piece of the code', none: 'the code does not confirm it',
    absent: 'checked: the code has no such connection', back: 'the code goes the other way', gone: 'was here before the change',
    call: 'a call', http: 'a request to this address', publish: 'publishes the message', message: 'joined by a message', consume: 'listens to the message', inherits: 'inherits', implements: 'implements', uses: 'uses', part: 'is part of it', quote: 'this line says it', named: 'written here',
    added: 'added', modified: 'changed', removed: 'removed', starts: 'The agent looks round the map', reads: 'reads', looks: 'looks at', searches: 'searches for', draws: 'The agent is drawing', again: 'The agent checked it with the code and corrects the drawing', checks: 'checks', drew: 'New drawing: {0}',
    failed: 'The drawing did not come out.', retry: 'Try again', stumbled: 'Trying once more.', broke: 'The answer broke off.', offline: 'Open this page through archlens serve to have something drawn.', lane: 'map', scope: 'on the map', step: '{0} of {1}', nolens: 'This view shows nothing any more.', left: 'and {0} more', missing: 'missing', kick: 'In one sentence', pull: 'The puzzle', turn: 'Turn it over', covered: 'It lies face down: the answer to the puzzle. Click to turn it over', whole: 'The whole way in one look', but: 'but', so: 'so', because: 'because', then: 'then',
    legend: 'solid: the code says it · dashed: the author’s reading · dotted: an idea · ?: not confirmed',
  },
  pl: {
    confirmed: '{0} z {1} potwierdza kod', all: 'kod potwierdza wszystko ({0})', close: 'Zamknij arkusz', bigger: 'Większy arkusz', smaller: 'Mniejszy arkusz', remove: 'Usuń', sure: 'Usunąć na dobre?',
    prev: 'Wstecz', next: 'Dalej', play: 'Opowiedz', pause: 'Zatrzymaj', asknext: 'Pytaj dalej', open: 'Otwórz kod', closer: 'Narysuj to z bliska', closerq: 'Pokaż mi z bliska: {0}. Co to jest, co tutaj robi i co od tego zależy?',
    line: 'kod to potwierdza', path: 'łączy je inny kod: {0}', place: 'miejsce jest prawdziwe, znaczenie dopisał autor', idea: 'pomysł, nie fragment kodu', none: 'kod tego nie potwierdza',
    absent: 'sprawdzone: w kodzie nie ma takiego połączenia', back: 'w kodzie idzie to w drugą stronę', gone: 'było tu przed zmianą',
    call: 'wywołanie', http: 'żądanie pod ten adres', publish: 'wysyła tę wiadomość', message: 'łączy je wiadomość', consume: 'słucha tej wiadomości', inherits: 'dziedziczy', implements: 'realizuje', uses: 'używa', part: 'jest tego częścią', quote: 'mówi o tym ta linia', named: 'zapisane tutaj',
    added: 'nowe', modified: 'zmienione', removed: 'usunięte', starts: 'Agent rozgląda się po mapie', reads: 'czyta', looks: 'ogląda', searches: 'szuka', draws: 'Agent rysuje', again: 'Agent sprawdził rysunek z kodem i go poprawia', checks: 'sprawdza', drew: 'Nowy rysunek: {0}',
    failed: 'Rysunek się nie udał.', retry: 'Spróbuj ponownie', stumbled: 'Próbuję jeszcze raz.', broke: 'Odpowiedź się urwała.', offline: 'Otwórz tę stronę przez archlens serve, żeby coś narysować.', lane: 'mapa', scope: 'na mapie', step: '{0} z {1}', nolens: 'Ten widok nic już nie pokazuje.', left: 'i jeszcze {0}', missing: 'brakuje', kick: 'W jednym zdaniu', pull: 'Zagadka', turn: 'Odkryj', covered: 'Leży zakryte: to odpowiedź na zagadkę. Kliknij, żeby odkryć', whole: 'Cała droga na jeden rzut oka', but: 'ale', so: 'więc', because: 'bo', then: 'potem',
    legend: 'linia ciągła: mówi to kod · przerywana: odczytał to autor · kropkowana: pomysł · ?: bez potwierdzenia',
  },
};
/* why a claim did not hold comes from the server in English */
const WHY = [[/^no such place: (.*)$/, 'nie ma takiego miejsca: $1'], [/^the quoted line is not in the code$/, 'cytowanej linii nie ma w kodzie'], [/^it names no place in the code$/, 'nie wskazuje żadnego miejsca w kodzie'],
  [/^the code shows no call, message or use between these two$/, 'w kodzie nie widać wywołania, wiadomości ani użycia między nimi'], [/^the code does have this connection$/, 'w kodzie jest jednak takie połączenie']];
const FIGURE = { event: 'envelope', role: 'person', object: 'page', step: 'cog', store: 'drum', service: 'cabinet', screen: 'window', gate: 'gateway', outside: 'cloud', idea: 'beacon' };
const GLYPH = { state: '', event: '✉', role: '☻', object: '▤', step: '▸', store: '⛁', service: '⚙', screen: '▭', gate: '⇥', gap: '?', outside: '☁', idea: '✦' };
const VERB = { read_code: 'reads', search_code: 'searches', find_symbol: 'searches', get_lens: 'looks', get_drawing: 'looks' };

let H = null; // the map's helpers
const B = { open: false, d: null, step: -1, lang: 'en', nodes: new Map(), edges: [], tf: { x: 0, y: 0, k: 1 }, fitK: 1, size: { w: 0, h: 0 }, tall: false, hover: null, seq: 0,
  lenses: [], drawings: [], stamp: '', seen: null, run: null, lit: [], playing: 0, torn: new Set(), el: {}, on: {}, cache: null };
const T = (k, ...a) => (TEXT[B.lang] || TEXT.en)[k].replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
const q = (s, r) => r.querySelector(s);
const named = s => H.esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>'); // a name from the code, as the author marked it
const api = (path, p = {}) => fetch(path + '?' + new URLSearchParams({ ...(H.scope() || {}), lang: B.lang, ...p })).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || r.statusText); return d; });
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const say = (name, ...a) => { const f = B.on[name]; if (f) try { return f(...a); } catch (e) { console.error(e); } };
const svgEl = (tag, a, p) => { const e = document.createElementNS(SVGN, tag); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };

// ---------------------------------------------------------------------------------------------------------
// the shapes on the sheet
function nodeEl(n) {
  const e = H.el('button', `bn k-${n.kind}${/\//.test(n.label) ? ' route' : ''} p-${n.proof}${n.change ? ' c-' + n.change : ''}${n.warn ? ' warn' : ''}${n.end ? ' end' : ''}${n.start ? ' start' : ''}`);
  e.type = 'button';
  dress(e, n);
  e.addEventListener('click', ev => { ev.stopPropagation(); if (B.el.sheet._dragged) return; if (e.classList.contains('down')) reveal(); else explain(n.id); });
  e.addEventListener('pointerenter', () => { B.hover = n.id; mark(); });
  e.addEventListener('pointerleave', () => { B.hover = null; mark(); });
  return e;
}
/* the answer to the puzzle lies face down on the sheet until the story gets there, or until somebody turns it over */
const story = d => d && (d.id || d.lens || d.title), hidden = d => !!d && d.nodes.some(n => n.cover) && !B.torn.has(story(d));
const turnAt = d => d.steps.findIndex(s => s.aha), whole = () => !EMBED && !!B.d && !!B.d.kick && B.d.steps.length > 1; // the last look at the whole way is a step of its own
function dress(e, n) {
  const down = n.cover && hidden(B.d), pic = down ? '' : picture(n); e.classList.toggle('down', !!down); e.title = down ? T('covered') : '';
  if (down) { e.classList.remove('pic'); e.innerHTML = '<span class="bn-t"><span class="bn-l">?</span></span>'; e.setAttribute('aria-label', T('covered')); return; }
  e.classList.toggle('pic', !!pic);
  e.innerHTML = `${pic}<span class="bn-t"><span class="bn-l">${soft(n.label)}</span>${n.note ? `<span class="bn-n">${named(n.note)}</span>` : ''}</span>${n.change ? `<span class="bn-c">${{ added: '+', removed: '−', modified: '±' }[n.change]}</span>` : ''}${n.proof === 'none' ? '<span class="bn-q">?</span>' : ''}`;
  e.setAttribute('aria-label', `${n.label}. ${proofText(n)}`);
}
/* a long name from the code breaks where its words do */
const soft = t => (t.length < 15 ? H.esc(t) : H.esc(t).replace(/([./_])(?=\w)/g, '$1<wbr>').replace(/([a-ząćęłńóśźż0-9])(?=[A-ZĄĆĘŁŃÓŚŹŻ])/g, '$1<wbr>'));
function picture(n) {
  if (n.kind === 'gap') return '';
  if (!H.collage()) return GLYPH[n.kind] ? `<span class="bn-g">${GLYPH[n.kind]}</span>` : '';
  const fig = FIG(n);
  if (!fig) return '';
  const ink = n.warn ? 'red' : n.change === 'added' ? 'yellow' : { role: 'rose', event: 'orange', store: 'blue', screen: 'sky', gate: 'clay', object: 'mint', service: 'kraft' }[n.kind] || 'kraft';
  return `<svg class="bn-f" viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true">${Press.figure(fig, 0, 0, 42, { color: Press.INK[ink], res: 1.6 })}</svg>`;
}
const FIG = n => (n.kind === 'state' ? '' : Press.has(n.f) ? n.f : ['object', 'service', 'step', 'idea', 'outside'].includes(n.kind) && Press.named(n.label) || FIGURE[n.kind] || '');

function why(x) {
  const t = x.why || '';
  if (B.lang !== 'pl') return t;
  for (const [re, to] of WHY) if (re.test(t)) return t.replace(re, to);
  return t;
}
function proofText(x) {
  if (x.change === 'removed' && !x.places.length) return T('gone');
  if (x.how === 'absent') return T('absent');
  const text = x.proof === 'path' ? T('path', (x.names || []).slice(1, -1).join(' → ') || (x.names || []).join(' → ')) : T(x.proof);
  const how = x.back ? T('back') : x.proof === 'line' && TEXT.en[x.how] ? T(x.how) : '';
  return text + (how ? `, ${how}` : '') + (x.why ? `: ${why(x)}` : '');
}

/* the answer stands on top of the sheet from the first second; the question it leaves open stands beside it until it is answered */
function kick() {
  const d = B.d, el = B.el.kick; el.hidden = !d || !d.kick; if (el.hidden) return;
  el.innerHTML = `<b>${H.esc(d.kick)}</b>${d.pull && (hidden(d) || !d.nodes.some(n => n.cover)) ? `<i>${H.esc(d.pull)}</i>` : ''}`; el.title = T('kick');
}
async function reveal() {
  const d = B.d; if (!hidden(d)) return; B.torn.add(story(d)); closeNote();
  for (const n of d.nodes) if (n.cover) { const x = B.nodes.get(n.id); if (!x) continue; dress(x.el, n); if (!H.still()) x.el.firstElementChild.parentElement.animate([{ scale: '0 1' }, { scale: '1.12 1' }, { scale: '1 1' }], { duration: 420, easing: 'steps(6)' }); }
  kick(); edgeEls(d); await place(d); narration(); mark(); say('turned', d); light(false);
}

// ---------------------------------------------------------------------------------------------------------
// placing them
function ranks(d) {
  // longest way from a start, with the arrows that close a circle left out
  const out = new Map(d.nodes.map(n => [n.id, []])), state = new Map(), rank = new Map(d.nodes.map(n => [n.id, 0])), order = [];
  for (const e of d.edges) if (e.from !== e.to) out.get(e.from).push(e.to);
  const walk = id => { state.set(id, 1); for (const t of [...out.get(id)]) { if (state.get(t) === 1) out.set(id, out.get(id).filter(x => x !== t)); else if (!state.get(t)) walk(t); } state.set(id, 2); order.push(id); };
  const fed = new Set(d.edges.filter(e => e.from !== e.to).map(e => e.to));
  for (const n of [...d.nodes].sort((a, b) => fed.has(a.id) - fed.has(b.id))) if (!state.get(n.id)) walk(n.id);
  for (const id of order.reverse()) for (const t of out.get(id)) rank.set(t, Math.max(rank.get(t), rank.get(id) + 1));
  return rank;
}
function lanes(d, sizes, maxW, headW) {
  // bands from top to bottom; inside a band things follow the story from left to right and turn to a new row when the sheet ends
  const rank = ranks(d), pos = new Map(), bands = [], GX = 46, GY = 22, PAD = 18, index = new Map(d.nodes.map((n, i) => [n.id, i]));
  let y = 0, w = 0, folds = 1;
  for (const lane of d.lanes) {
    const list = d.nodes.filter(n => n.lane === lane.id).sort((a, b) => rank.get(a.id) - rank.get(b.id) || index.get(a.id) - index.get(b.id));
    if (!list.length) continue;
    let x = headW, rowH = 0, top = y + PAD, last = null;
    for (const n of list) {
      if (last) { const i = d.edges.findIndex(e => e.label && (e.from === last && e.to === n.id || e.from === n.id && e.to === last)), s = i >= 0 && sizes.get('e' + i); if (s && x > headW) x += Math.max(0, s.w + 30 - GX); }
      last = n.id;
      const s = sizes.get(n.id), before = d.edges.filter(e => e.to === n.id && pos.has(e.from) && d.nodes[index.get(e.from)].lane !== lane.id).map(e => pos.get(e.from).x);
      const want = before.length ? Math.min(...before) : 0;
      if (want > x && want + s.w <= maxW) x = want;
      if (x > headW && x + s.w > maxW) { x = headW; top += rowH + GY; rowH = 0; }
      pos.set(n.id, { x, y: top, w: s.w, h: s.h });
      x += s.w + GX; rowH = Math.max(rowH, s.h); w = Math.max(w, x - GX);
    }
    const bottom = top + rowH + PAD;
    if (new Set(list.map(n => pos.get(n.id).y)).size > 1) folds = .8;
    bands.push({ ...lane, y, h: bottom - y });
    y = bottom;
  }
  const loose = d.nodes.filter(n => !pos.has(n.id));
  if (loose.length) {
    let x = headW, rowH = 0, top = y + PAD;
    for (const n of loose) { const s = sizes.get(n.id); if (x > headW && x + s.w > maxW) { x = headW; top += rowH + GY; rowH = 0; } pos.set(n.id, { x, y: top, w: s.w, h: s.h }); x += s.w + GX; rowH = Math.max(rowH, s.h); w = Math.max(w, x - GX); }
    y = top + rowH + PAD;
  }
  // rows of one band share their middle line
  for (const b of bands) { const rows = {}; for (const n of d.nodes) if (n.lane === b.id) { const p = pos.get(n.id); (rows[p.y] = rows[p.y] || []).push(p); } for (const r of Object.values(rows)) { const h = Math.max(...r.map(p => p.h)); r.forEach(p => { p.y += (h - p.h) / 2; }); } }
  return { pos, bands, w: w + 14, h: y, routes: null, fold: folds };
}
async function flow(d, sizes, dir, wrap, ratio) {
  const labels = new Map(d.edges.map((e, i) => [i, e.label ? sizes.get('e' + i) : null]));
  const got = await H.elk.layout({ id: 'r', layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': dir, 'elk.edgeRouting': 'ORTHOGONAL', 'elk.spacing.nodeNode': '22', 'elk.layered.spacing.nodeNodeBetweenLayers': dir === 'RIGHT' ? '44' : '34',
    'elk.spacing.edgeNode': '16', 'elk.spacing.edgeEdge': '12', 'elk.layered.spacing.edgeNodeBetweenLayers': '16', 'elk.spacing.edgeLabel': '3', 'elk.edgeLabels.placement': 'CENTER', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX', 'elk.separateConnectedComponents': 'true', 'elk.spacing.componentComponent': '30', 'elk.aspectRatio': String(ratio), 'elk.padding': '[top=8,left=8,bottom=8,right=8]',
    ...(wrap ? { 'elk.layered.wrapping.strategy': 'MULTI_EDGE', 'elk.layered.wrapping.additionalEdgeSpacing': '18' } : {}) },
    children: d.nodes.map(n => ({ id: n.id, width: sizes.get(n.id).w, height: sizes.get(n.id).h, ...(n.start ? { layoutOptions: { 'elk.layered.layering.layerConstraint': 'FIRST' } } : {}) })),
    edges: d.edges.map((e, i) => ({ id: 'e' + i, sources: [e.from], targets: [e.to], labels: labels.get(i) ? [{ text: e.label, width: labels.get(i).w, height: labels.get(i).h }] : [] })) });
  const pos = new Map(got.children.map(c => [c.id, { x: c.x, y: c.y, w: c.width, h: c.height }]));
  const routes = got.edges.map(e => { const s = (e.sections || [])[0]; if (!s) return null; const pts = [s.startPoint, ...(s.bendPoints || []), s.endPoint], l = (e.labels || [])[0]; return { d: rounded(pts), label: l && l.x != null ? { x: l.x + l.width / 2, y: l.y + l.height / 2 } : middle(pts) }; });
  return { pos, bands: [], w: got.width, h: got.height, routes, fold: wrap ? .84 : 1 };
}
function middle(pts) {
  let len = 0; const seg = pts.slice(1).map((p, i) => { const l = Math.hypot(p.x - pts[i].x, p.y - pts[i].y); len += l; return l; });
  let at = len / 2; for (let i = 0; i < seg.length; i++) { if (at <= seg[i]) { const t = seg[i] ? at / seg[i] : 0; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; } at -= seg[i]; }
  return pts[0];
}
function rounded(pts, r = 12) {
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], la = Math.hypot(b.x - a.x, b.y - a.y), lc = Math.hypot(c.x - b.x, c.y - b.y), q1 = Math.min(r, la / 2), q2 = Math.min(r, lc / 2);
    d += `L${b.x - (b.x - a.x) / (la || 1) * q1} ${b.y - (b.y - a.y) / (la || 1) * q1}Q${b.x} ${b.y} ${b.x + (c.x - b.x) / (lc || 1) * q2} ${b.y + (c.y - b.y) / (lc || 1) * q2}`;
  }
  const z = pts[pts.length - 1]; return d + `L${z.x} ${z.y}`;
}
/* in bands an arrow bends from side to side; the way that crosses the fewest things wins, and its label looks for free paper */
function routes(d, L, sizes) {
  const list = d.nodes.map(n => ({ id: n.id, ...L.pos.get(n.id) })), taken = [], hits = (x, y, w, h, r, m = 0) => x + w / 2 > r.x - m && x - w / 2 < r.x + r.w + m && y + h / 2 > r.y - m && y - h / 2 < r.y + r.h + m;
  const ends = new Map(), out = L.box = { x0: 0, y0: 0, x1: L.w, y1: L.h };
  const port = (id, side) => { const b = L.pos.get(id), k = id + side, n = (ends.get(k) || 0); return { b, k, n, x: side === 'l' ? b.x : side === 'r' ? b.x + b.w : b.x + b.w / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 14, y: side === 't' ? b.y : side === 'b' ? b.y + b.h : b.y + b.h / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 9, side }; };
  return d.edges.map((e, i) => {
    if (e.from === e.to) { const b = L.pos.get(e.from); return { d: `M${b.x + b.w - 26} ${b.y}c0 -22 34 -22 26 14`, label: { x: b.x + b.w - 4, y: b.y - 18 } }; }
    let best = null;
    for (const s of 'rblt') for (const t of 'ltrb') {
      const a = port(e.from, s), b = port(e.to, t), dist = Math.hypot(b.x - a.x, b.y - a.y), c = Math.max(26, Math.min(s === t ? 84 : 150, dist * .42)), way = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };
      const p1 = { x: a.x + way[s][0] * c, y: a.y + way[s][1] * c }, p2 = { x: b.x + way[t][0] * c, y: b.y + way[t][1] * c }, pts = [];
      for (let j = 0; j <= 28; j++) { const u = j / 28, v = 1 - u; pts.push({ x: v * v * v * a.x + 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * b.x, y: v * v * v * a.y + 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u * u * u * b.y }); }
      let cost = 0; for (let j = 1; j < 29; j++) { cost += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y); if (j < 28) for (const r of list) if (hits(pts[j].x, pts[j].y, 4, 4, r, r.id === e.from || r.id === e.to ? -3 : 4)) cost += 160; if (pts[j].y < 4 || pts[j].y > L.h - 4 || pts[j].x < 4) cost += 12; }
      cost += ((a.n + b.n) * 6) + (s === 'r' && t === 'l' ? -30 : 0);
      if (!best || cost < best.cost) best = { cost, a, b, p1, p2, pts };
    }
    for (const p of best.pts) { out.x0 = Math.min(out.x0, p.x - 8); out.y0 = Math.min(out.y0, p.y - 8); out.x1 = Math.max(out.x1, p.x + 8); out.y1 = Math.max(out.y1, p.y + 8); }
    ends.set(best.a.k, best.a.n + 1); ends.set(best.b.k, best.b.n + 1);
    const s = e.label && sizes.get('e' + i); let label = best.pts[14];
    if (s) {
      let low = Infinity;
      for (const j of [14, 12, 16, 10, 18, 8, 20, 6, 22]) for (const [dx, dy] of [[0, 0], [0, -12], [0, 12], [s.w / 2 + 6, 0], [-s.w / 2 - 6, 0]]) {
        const p = { x: best.pts[j].x + dx, y: best.pts[j].y + dy }, c = list.reduce((n, r) => n + hits(p.x, p.y, s.w, s.h, r, 2) * 10, 0) + taken.reduce((n, r) => n + hits(p.x, p.y, s.w, s.h, r, 2) * 6, 0) + Math.abs(j - 14) * .2 + (dx || dy ? .5 : 0);
        if (c < low) { low = c; label = p; }
      }
      taken.push({ x: label.x - s.w / 2, y: label.y - s.h / 2, w: s.w, h: s.h });
    }
    return { d: `M${best.a.x} ${best.a.y}C${best.p1.x} ${best.p1.y} ${best.p2.x} ${best.p2.y} ${best.b.x} ${best.b.y}`, label };
  });
}
function room() {
  const c = B.el.center.getBoundingClientRect(), top = B.el.bar.hidden ? 10 : B.el.bar.offsetHeight + 8, head = (B.el.top.offsetHeight || 44) + B.el.kick.offsetHeight;
  const share = B.tall ? 1 : c.height < 560 ? .5 : .54;
  return { w: c.width - 24, h: Math.max(120, c.height * share - top - head), top, head, full: c };
}
async function place(d) {
  const seq = ++B.seq, el = B.el.world, R = room();
  // measured where they will stand, at their own size
  const sizes = new Map(), box = e => ({ w: Math.ceil(e.offsetWidth), h: Math.ceil(e.offsetHeight) });
  for (const n of d.nodes) sizes.set(n.id, box(B.nodes.get(n.id).el));
  B.edges.forEach((e, i) => { if (e.label) sizes.set('e' + i, box(e.label)); });
  const inner = { w: R.w - 28, h: R.h - 22 }, ratio = inner.w / inner.h, tries = [];
  const fits = L => Math.min(1.04, inner.w / L.w, inner.h / L.h);
  try {
    if (d.form === 'lanes' && d.lanes.length) {
      const headW = Math.max(...B.el.bands.map(b => b.offsetWidth)) + 26, widest = Math.max(...[...sizes.values()].map(s => s.w));
      for (const w of [560, 760, 960, 1200, 1500, 1900]) if (w > headW + widest) tries.push(lanes(d, sizes, w, headW));
      if (!tries.length) tries.push(lanes(d, sizes, headW + widest + 10, headW));
    } else {
      tries.push(...await Promise.all([flow(d, sizes, 'RIGHT', false, ratio), flow(d, sizes, 'DOWN', false, ratio), flow(d, sizes, 'RIGHT', true, ratio)].map(p => p.catch(() => null))).then(a => a.filter(Boolean)));
    }
  } catch (e) { console.error(e); }
  if (seq !== B.seq || !tries.length) return false;
  // the plain way is easier to follow than a folded one, so that one has to win clearly
  const L = tries.reduce((a, b) => (fits(b) * (b.fold || 1) > fits(a) * (a.fold || 1) * 1.02 ? b : a));
  if (!L.routes) L.routes = routes(d, L, sizes);
  // an arrow may swing round the outside; the sheet grows to hold it
  const b = L.box || { x0: 0, y0: 0, x1: L.w, y1: L.h }; B.org = { x: b.x0, y: b.y0 }; B.size = { w: b.x1 - b.x0, h: b.y1 - b.y0 };
  B.fitK = fits(B.size); B.L = L;
  el.style.width = L.w + 'px'; el.style.height = L.h + 'px';
  for (const n of d.nodes) { const p = L.pos.get(n.id), x = B.nodes.get(n.id); Object.assign(x, p); x.el.style.transform = `translate(${p.x}px,${p.y}px)`; if (!x.el.classList.contains('set')) { void x.el.offsetWidth; x.el.classList.add('set'); } }
  B.el.bands.forEach(b => { const band = L.bands.find(x => x.id === b.dataset.id); b.parentElement.hidden = !band; if (band) Object.assign(b.parentElement.style, { top: band.y + 'px', height: band.h + 'px', width: L.w + 'px' }); });
  const svg = B.el.svg; svg.setAttribute('width', L.w); svg.setAttribute('height', L.h);
  B.edges.forEach((e, i) => { const r = L.routes[i]; e.g.style.display = r ? '' : 'none'; if (!r) return; e.g.querySelectorAll('path').forEach(p => p.setAttribute('d', r.d)); if (e.label) { e.label.style.transform = `translate(${r.label.x}px,${r.label.y}px) translate(-50%,-50%)`; } if (e.cross) e.cross.style.transform = `translate(${r.label.x}px,${r.label.y - (e.label ? 17 : 0)}px) translate(-50%,-50%)`; });
  svg.classList.remove('in'); void svg.getBoundingClientRect(); svg.classList.add('in');
  const h = B.tall ? R.h : Math.min(R.h, B.size.h * B.fitK + 24);
  B.el.sheet.style.height = Math.round(h) + 'px'; B.el.board.style.top = R.top + 'px';
  frame(false);
  return true;
}
function frame(animate = true) {
  // the whole drawing when it can be read, else the part this step is about
  const w = B.el.sheet.clientWidth, h = B.el.sheet.clientHeight; if (!w || !B.L) return;
  let k = B.fitK, x = B.org.x, y = B.org.y, W = B.size.w, HH = B.size.h; const act = active();
  if (B.fitK < .74 && act.size && act.size < B.nodes.size) {
    const r = H.union([...act].map(id => B.nodes.get(id)).filter(n => n && n.w).map(n => ({ x: n.x, y: n.y, w: n.w, h: n.h })));
    if (r) { const kk = Math.min(1, (w - 60) / r.w, (h - 30) / r.h); if (kk > k * 1.08) { k = kk; x = r.x; y = r.y; W = r.w; HH = r.h; } }
  }
  B.tf = { k, x: (w - W * k) / 2 - x * k, y: (h - HH * k) / 2 - y * k };
  B.el.world.classList.toggle('glide', animate && !H.still());
  apply();
}
function apply() { const { x, y, k } = B.tf; B.el.world.style.transform = `translate(${x}px,${y}px) scale(${k})`; B.moving = performance.now() + 600; thread(); }

// ---------------------------------------------------------------------------------------------------------
// showing a drawing
function edgeEls(d) {
  B.edges = []; const svg = B.el.svg;
  svg.innerHTML = `<defs>${[['bk', 'var(--bd-line)'], ['br', 'var(--bd-bad)']].map(([id, c]) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('')}</defs>`;
  B.el.world.querySelectorAll('.be-l,.be-x').forEach(e => e.remove());
  d.edges.forEach((e, i) => {
    const absent = e.how === 'absent', bad = absent || e.proof === 'none', g = svgEl('g', { class: `be p-${e.proof}${absent ? ' absent' : ''}${e.change ? ' c-' + e.change : ''}` }, svg);
    if (e.change === 'added') svgEl('path', { class: 'be-band' }, g);
    svgEl('path', { class: 'be-p', 'marker-end': `url(#${bad ? 'br' : 'bk'})` }, g);
    const hit = svgEl('path', { class: 'be-hit' }, g); svgEl('title', {}, hit).textContent = proofText(e);
    hit.addEventListener('click', ev => { ev.stopPropagation(); if (!B.el.sheet._dragged) explain(null, i); });
    let label = null, cross = null;
    const wait = hidden(d) && d.nodes.some(n => n.cover && (n.id === e.from || n.id === e.to));
    if (wait) g.classList.add('wait'); else if (e.label) { label = H.el('button', `be-l${bad ? ' bad' : ''}${e.change ? ' c-' + e.change : ''}`, H.esc(e.label)); label.type = 'button'; label.title = proofText(e); label.addEventListener('click', ev => { ev.stopPropagation(); if (!B.el.sheet._dragged) explain(null, i); }); B.el.world.append(label); }
    if (bad && !wait) { cross = H.el('span', 'be-x', absent ? '×' : '?'); cross.title = proofText(e); B.el.world.append(cross); }
    B.edges.push({ g, label, cross, e });
  });
}
async function show(d, { step, draft = false, play = false } = {}) {
  if (!d || !Array.isArray(d.nodes)) return;
  if (!(d.nodes instanceof Array)) d = JSON.parse(JSON.stringify(d)); // it came from the page around this one, and the layout engine knows only arrays of its own window
  const same = B.open && B.d && (B.d.id || B.d.lens) === (d.id || d.lens) && (d.id || d.lens), first = !B.open;
  if (!draft && step != null && turnAt(d) >= 0 && step > turnAt(d)) B.torn.add(story(d)); // somebody who enters behind the turn has the answer already
  B.d = d; B.draft = draft; B.open = true; closeNote();
  B.el.board.hidden = false; B.el.board.classList.toggle('draft', draft); document.body.classList.add('boarded');
  B.el.title.textContent = d.title; B.el.level.textContent = d.level && d.level !== d.title ? d.level : ''; B.el.level.hidden = !B.el.level.textContent;
  const good = d.count.line + d.count.path + (d.count.idea || 0), bad = d.count.none;
  B.el.proof.hidden = draft; B.el.proof.textContent = good === d.count.all ? T('all', d.count.all) : T('confirmed', good, d.count.all); B.el.proof.classList.toggle('bad', !!bad); B.el.proof.title = T('legend');
  kick();
  B.el.remove.hidden = !(d.id && !d.lens && H.server) || draft || EMBED; B.el.board.classList.toggle('dense', d.edges.length > 16); B.el.remove.classList.remove('sure'); B.el.remove.textContent = T('remove');
  // things that stay keep their place and glide to the new one
  const keep = new Map(B.nodes); B.nodes = new Map();
  for (const n of d.nodes) {
    const old = same && keep.get(n.id);
    if (old) { keep.delete(n.id); old.n = n; old.el.className = nodeEl(n).className + ' set'; dress(old.el, n); B.nodes.set(n.id, old); }
    else { const e = nodeEl(n); B.el.world.append(e); B.nodes.set(n.id, { el: e, n, x: 0, y: 0, w: 0, h: 0 }); }
  }
  keep.forEach(x => x.el.remove());
  B.el.world.querySelectorAll('.bd-band').forEach(e => e.remove()); B.el.bands = [];
  if (d.form === 'lanes') for (const lane of d.lanes) { const band = H.el('div', 'bd-band', `<span class="bd-lane" data-id="${H.esc(lane.id)}">${d.nodes.some(n => n.lane === lane.id && n.label === lane.title) ? '' : H.esc(lane.title)}</span>`); B.el.world.prepend(band); B.el.bands.push(band.firstChild); }
  edgeEls(d);
  if (!same || step != null) B.step = step ?? (d.steps.length ? 0 : -1);
  B.step = Math.min(B.step, d.steps.length - 1 + (whole() && !draft ? 1 : 0));
  H.changed(first);
  const placed = await place(d);
  if (!placed && B.d !== d) return;
  bar(); narration(); mark(); if (!draft) say('show', d, B.step);
  await light(!same);
  if (play) start(B.step);
}
function active() {
  const s = B.d && B.d.steps[B.step];
  return new Set(s && s.show.length ? s.show : []);
}
function mark() {
  if (!B.open) return;
  const act = active(), on = B.hover ? new Set([B.hover]) : act;
  for (const [id, n] of B.nodes) { n.el.classList.toggle('on', on.has(id)); n.el.classList.toggle('off', on.size > 0 && !on.has(id)); }
  for (const x of B.edges) { const near = B.hover ? x.e.from === B.hover || x.e.to === B.hover : act.has(x.e.from) && act.has(x.e.to); [x.g, x.label, x.cross].forEach(e => { if (e) { e.classList.toggle('on', near); e.classList.toggle('off', on.size > 0 && !near); } }); }
  shine(); thread();
}
/* the places on the map that this step is about; without a step, all of them */
function spots() {
  const on = B.hover ? new Set([B.hover]) : active(), out = [], seen = new Set();
  if (B.reading && !B.open) return B.reading.map(p => ({ ...p, node: null }));
  if (!B.open) return B.lit.map(p => ({ ...p, node: null }));
  for (const [id, n] of B.nodes) {
    if (on.size && !on.has(id)) continue;
    n.n.places.filter((p, _, all) => p.t && (p.m || !all.some(x => x.t === p.t && x.m))).slice(0, on.size ? 3 : 1).forEach((p, i) => { const key = (p.m || p.t) + id; if (!seen.has(key)) { seen.add(key); out.push({ ...p, node: id, i }); } });
  }
  return out;
}
function shine() {
  const list = spots(), world = B.el.map; world.classList.toggle('boarded', list.length > 0); world.classList.toggle('whole', B.open && !B.hover && !active().size);
  world.querySelectorAll('.lit').forEach(e => e.classList.remove('lit'));
  for (const p of list) { const c = H.card(p.t), r = p.m && H.row(p.m); if (c) c.classList.add('lit'); if (r) r.classList.add('lit'); }
}
async function light(move = true) {
  const seq = B.seq, list = spots();
  await H.ensureVisible([...new Set(list.map(p => p.t))]);
  if (seq !== B.seq) return;
  shine();
  if (move) await camera(list);
  thread();
}
function pads() {
  const c = B.el.center.getBoundingClientRect(), b = B.open ? B.el.board.getBoundingClientRect() : null, card = !B.el.say.hidden && B.open;
  const top = (b ? b.bottom - c.top : B.el.bar.hidden ? 0 : B.el.bar.offsetHeight) + 34, side = card && c.width > 860;
  return { top, bottom: card && !side ? B.el.say.offsetHeight + 26 : 26, left: side ? B.el.say.offsetWidth + 46 : 30, right: 70 };
}
async function camera(list = spots()) {
  if (B.tall && B.open) return;
  const rects = list.map(H.frame).filter(Boolean); if (!rects.length) return;
  let r = H.union(rects); const pad = pads(), c = B.el.center.getBoundingClientRect();
  const k = Math.min((c.width - pad.left - pad.right) / r.w, (c.height - pad.top - pad.bottom) / r.h);
  // far apart: stay near the first of them rather than show dots
  if (k < .16) { const near = list.filter(p => p.node === list[0].node).map(H.frame).filter(Boolean); r = H.union(near.length ? near : rects.slice(0, 1)); }
  await H.fly(r, pad, .95);
}
/* threads from the sheet down to the map */
let raf = 0;
function thread() { if (!raf) raf = requestAnimationFrame(draw); }
function draw() {
  raf = 0; const svg = B.el.threads; svg.innerHTML = '';
  if (!H.onMap()) return;
  const c = B.el.center.getBoundingClientRect(), list = spots(); if (!list.length) return;
  const sheet = B.open ? B.el.sheet.getBoundingClientRect() : null, edge = B.open ? B.el.board.getBoundingClientRect().bottom - c.top : 0, faint = B.open && !B.hover && !active().size;
  for (const p of list) {
    const r = H.screen(H.rect({ type: p.t, member: p.m })); if (!r) continue;
    const seen = r.y + r.h > edge + 4 && r.y < c.height && r.x + r.w > 0 && r.x < c.width, tx = r.x + Math.min(r.w / 2, 60), ty = Math.max(r.y, edge + 6);
    if (!seen || faint) continue;
    const small = r.w < 18 || r.h < 8, st = p.status ? ' c-' + p.status : '';
    if (small) svgEl('circle', { class: 'th-r' + st, cx: r.x + r.w / 2, cy: r.y + r.h / 2, r: 9 }, svg);
    else if (H.collage()) svgEl('path', { class: 'th-r' + st, d: Press.cut(Press.box(r.x - 3, Math.max(r.y - 1, edge + 2), r.w + 6, r.h + 2 - Math.max(0, edge + 2 - (r.y - 1))), Press.hash(p.m || p.t), .8, 12) }, svg);
    else svgEl('rect', { class: 'th-r' + st, x: r.x - 3, y: r.y - 3, width: r.w + 6, height: r.h + 6, rx: 6 }, svg);
    const n = p.node && B.nodes.get(p.node); if (!n || p.i > 1) continue;
    const b = n.el.getBoundingClientRect(), x = Math.min(sheet.right - 6, Math.max(sheet.left + 6, b.left + b.width / 2)) - c.left, y = Math.min(b.bottom, sheet.bottom) - c.top;
    if (b.right < sheet.left || b.left > sheet.right || b.top > sheet.bottom) continue;
    const bend = Math.max(24, (ty - y) * .5);
    svgEl('path', { class: 'th', d: `M${x} ${y}C${x} ${y + bend} ${tx} ${ty - bend} ${tx} ${ty}` }, svg); svgEl('circle', { class: 'th-p', cx: x, cy: y, r: 3.4 }, svg); svgEl('circle', { class: 'th-p', cx: tx, cy: ty, r: 3.4 }, svg);
  }
  if (performance.now() < (B.moving || 0)) thread();
}

// ---------------------------------------------------------------------------------------------------------
// what stands behind one thing: the proof, with the line of code
function closeNote() { B.el.note.hidden = true; B.at = null; }
function explain(id, edge) {
  const x = id ? B.nodes.get(id).n : B.d.edges[edge], key = id || 'e' + edge; if (B.at === key) { closeNote(); return; }
  B.at = key;
  const label = i => (B.nodes.get(i) || { n: { label: i } }).n.label, title = id ? x.label : `${label(x.from)} → ${label(x.to)}`;
  const rows = x.places.slice(0, 5).map((p, i) => { const text = p.file ? H.line(p.file, p.line).trim() : ''; return `<button type="button" class="bp-p" data-i="${i}"><b>${H.esc(p.name || p.file)}</b><span class="bp-f">${H.esc(p.file ? p.file.split('/').pop() + ':' + p.line : '')}</span>${text ? `<code>${H.esc(text.slice(0, 160))}</code>` : ''}</button>`; }).join('');
  const el = B.el.note; el.className = 'bd-note p-' + x.proof;
  el.innerHTML = `<div class="bp-h"><b>${H.esc(title)}</b><button type="button" class="bp-x" aria-label="${T('close')}">×</button></div>${x.label && !id ? `<div class="bp-n">${H.esc(x.label)}</div>` : ''}${x.note ? `<div class="bp-n">${named(x.note)}</div>` : ''}
    <div class="bp-w"><i></i>${H.esc(proofText(x))}</div>${rows}${x.places.length > 5 ? `<div class="bp-m">${T('left', x.places.length - 5)}</div>` : ''}
    ${id && H.server ? `<button type="button" class="btn small bp-c">${T('closer')}</button>` : ''}`;
  q('.bp-x', el).onclick = closeNote;
  el.querySelectorAll('.bp-p').forEach(b => { b.onclick = () => { const p = x.places[+b.dataset.i]; if (p.m || p.t) { H.openCode(p); say('open', p); } }; });
  const c = q('.bp-c', el); if (c) c.onclick = () => { closeNote(); ask(T('closerq', x.label), { picks: x.places.map(p => p.m || p.t).filter(Boolean).slice(0, 6) }); };
  el.hidden = false;
  const box = B.el.center.getBoundingClientRect(), at = id ? B.nodes.get(id).el.getBoundingClientRect() : (B.edges[edge].label || B.edges[edge].g).getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = Math.max(10, Math.min(box.width - w - 10, at.left - box.left + at.width / 2 - w / 2)) + 'px';
  const below = at.bottom - box.top + 8; el.style.top = (below + h < box.height - 8 ? below : Math.max(8, at.top - box.top - h - 8)) + 'px';
}

// ---------------------------------------------------------------------------------------------------------
// the narration
const parts = t => (String(t || '').match(/[^.!?…]+(?:[.!?…]+["”»)]*|$)(?:\s+|$)/g) || [String(t || '')]).map(x => x.trim()).filter(Boolean).reduce((a, x) => { if (a.length && (/^[\da-ząćęłńóśźż]/.test(x) || a[a.length - 1].length < 4)) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
function narration() {
  const d = B.d, el = B.el.say, n = d ? d.steps.length : 0; el.hidden = EMBED || !B.open || !n || B.draft; if (el.hidden) return;
  const N = n + (whole() ? 1 : 0), end = B.step >= n, s = d.steps[B.step] || d.steps[end ? n - 1 : 0], last = B.step >= N - 1, down = s.aha && !end && hidden(d), said = parts(s.say), by = s.by && !end ? `<b class="bs-by">${T(s.by)}</b>` : '';
  const text = end ? `<ol class="bs-w">${d.steps.map((x, i) => `<li${x.aha ? ' class="aha"' : ''}><button type="button" data-i="${i}">${x.by && i ? `<b class="bs-by">${T(x.by)}</b>` : ''}${H.esc(x.h)}</button></li>`).join('')}</ol>`
    : down ? `<button type="button" class="bs-veil"><i>${T('pull')}</i><b>${H.esc(d.pull || '?')}</b><span>${T('turn')}</span></button>${said.length > 1 ? `<p>${H.esc(said.slice(0, -1).join(' '))}</p>` : ''}`
      : `<h3>${H.esc(s.h)}</h3><p>${s.aha && said.length > 1 ? `${named(said.slice(0, -1).join(' '))} <b>${named(said[said.length - 1])}</b>` : named(s.say)}</p>${s.r ? `<p class="bs-r">${named(s.r)}</p>` : ''}`;
  el.innerHTML = `<div class="bs-n">${end ? T('whole') : T('step', B.step + 1, N)}${by}</div>${text}
    <div class="bs-b"><button type="button" class="btn small bs-prev"${B.step ? '' : ' disabled'}>${T('prev')}</button><button type="button" class="btn small bs-play">${T(B.playing ? 'pause' : 'play')}</button><button type="button" class="btn small bs-next"${last ? ' disabled' : ''}>${T('next')}</button></div>
    ${last && d.next.length && H.server ? `<div class="bs-q">${d.next.map(x => `<button type="button">${H.esc(x)}</button>`).join('')}</div>` : ''}`;
  q('.bs-prev', el).onclick = () => { stop(); go(B.step - 1); }; q('.bs-next', el).onclick = () => { stop(); go(B.step + 1); }; q('.bs-play', el).onclick = () => (B.playing ? stop() : start(last ? 0 : B.step));
  el.querySelectorAll('.bs-w button').forEach(b => { b.onclick = () => { stop(); go(+b.dataset.i); }; }); const veil = q('.bs-veil', el); if (veil) veil.onclick = () => reveal();
  el.querySelectorAll('.bs-q button').forEach(b => { b.onclick = () => ask(b.textContent); });
}
async function go(i, tell = true) {
  if (!B.open || !B.d.steps.length) return;
  const at = turnAt(B.d); B.step = Math.max(0, Math.min(B.d.steps.length - 1 + (whole() ? 1 : 0), i)); closeNote(); if (at >= 0 && B.step > at && hidden(B.d)) await reveal(); narration(); mark(); frame();
  if (tell) say('step', B.step);
  await light();
}
async function start(i = 0) {
  if (!B.open || !B.d.steps.length) return;
  const run = B.playing = B.turns = (B.turns || 0) + 1;
  for (; i < B.d.steps.length && B.playing === run; i++) {
    await go(i); if (B.playing !== run) return;
    const s = B.d.steps[i], alive = () => B.playing === run, tell = t => H.speak(t, B.d.lang || B.lang, alive), said = parts(s.say), rest = ms => new Promise(r => setTimeout(r, ms));
    if (s.aha && hidden(B.d)) { // the clues, a breath, and then the card turns over
      if (said.length > 1) await tell(said.slice(0, -1).join(' ')); if (!alive()) return; await rest(900); if (!alive()) return; await reveal(); await rest(500); if (!alive()) return; await tell(said[said.length - 1] || s.h);
    } else await tell(`${!i && B.d.kick ? B.d.kick + ' ' + (B.d.pull ? B.d.pull + ' ' : '') : ''}${s.h}. ${s.say}`);
    if (!alive()) return; await rest(380);
  }
  if (B.playing === run && whole()) { await go(B.d.steps.length); if (B.playing !== run) return; }
  if (B.playing === run) { B.playing = 0; narration(); }
}
function stop() { if (!B.playing) return; B.playing = 0; H.hush(); narration(); }
function close(tell = true) {
  if (!B.open) return;
  stop(); B.open = false; B.d = null; B.seq++; B.nodes.forEach(n => n.el.remove()); B.nodes.clear(); B.edges = []; B.el.board.hidden = true; closeNote(); narration(); B.el.say.hidden = true;
  document.body.classList.remove('boarded'); shine(); thread(); bar(); H.changed(true); if (tell) say('close');
}

// ---------------------------------------------------------------------------------------------------------
// lenses, kept drawings, and the agent
const current = () => (B.d ? B.d.lens || B.d.id : '');
function bar() {
  const off = !B.lenses.length && !B.drawings.length && !(H.ready && (H.ready() || []).length); if (H.slot) H.slot.parentElement.hidden = off; else B.el.bar.hidden = off; // the chips stand in the page's header when it has one
  H.asking(); if (off) { B.el.chips.innerHTML = ''; return; }
  const at = current(), chip = (id, text, cls, title) => `<button type="button" class="lc${cls}${id === at ? ' on' : ''}" data-id="${H.esc(id)}" title="${H.esc(title || text)}">${H.esc(text)}</button>`;
  const own = B.drawings.slice(0, 12).map(d => chip(d.id, d.title, ' own' + (B.fresh === d.id ? ' new' : ''), d.summary)).join(''), scenes = H.ready && H.ready(), ready = scenes && scenes.length ? scenes.map(x => `<button type="button" class="lc${x.on ? ' on' : ''}${x.changed ? ' ch' : ''}" data-id="scene:${H.esc(x.id)}" title="${H.esc(x.say)}">${H.esc(x.title)}</button>`).join('') : B.lenses.map(x => chip(x.id, x.title, ' k-' + x.kind + (x.changed && x.kind !== 'change' ? ' ch' : ''))).join('');
  B.el.chips.innerHTML = (EMBED ? [ready, own] : [own, ready]).filter(Boolean).join('<i class="lc-s"></i>'); // a conversation keeps its drawings in its own tree
}
async function load() {
  // the views change with the code, so they are read again whenever the model is
  if (!H.server) { const x = window.ARCHLENS_BOARD; if (x) { B.lenses = x.lenses[B.lang] || x.lenses.en || []; B.drawings = x.drawings || []; } bar(); return; }
  try {
    const [a, b] = await Promise.all([api('api/lenses'), api('api/drawings')]);
    B.lenses = a.lenses; B.drawings = b.drawings; B.stamp = b.stamp;
    if (!B.seen) B.seen = new Map(B.drawings.map(d => [d.id, d.made]));
    bar(); say('lenses', B.lenses, B.drawings);
    if (B.open && !B.draft && !B.run) { const d = B.d.lens ? await api('api/lens', { id: B.d.lens }).catch(() => null) : B.drawings.find(x => x.id === B.d.id); if (d && B.open && current() === (d.lens || d.id) && JSON.stringify(d) !== JSON.stringify(B.d)) show(d); }
  } catch (e) { console.warn(e); }
}
async function poll(stamp) {
  if (!stamp || stamp === B.stamp) return;
  B.stamp = stamp;
  const got = await api('api/drawings').catch(() => null); if (!got) return;
  B.drawings = got.drawings; B.stamp = got.stamp;
  const news = got.drawings.find(d => !B.seen || B.seen.get(d.id) !== d.made); B.seen = new Map(got.drawings.map(d => [d.id, d.made]));
  if (news && !B.run) {
    B.fresh = news.id;
    if (say('drawn', news) !== true) { if (!B.open || current() === news.id) { show(news); B.fresh = ''; } H.toast(T('drew', news.title)); }
  }
  bar();
}
async function lens(id, opts = {}) {
  try {
    const own = B.drawings.find(d => d.id === id); if (B.fresh === id) B.fresh = '';
    const d = own || (H.server ? await api('api/lens', { id }) : (window.ARCHLENS_BOARD.views[B.lang] || window.ARCHLENS_BOARD.views.en)[id]);
    if (!d) throw new Error(T('nolens'));
    await show(d, opts); return d;
  } catch (e) { H.toast(e.message, 'error'); }
}
function working(text) { B.el.work.hidden = !text; if (text) B.el.work.innerHTML = `<i class="bw-i"></i><span>${H.esc(text)}</span>`; }
/* an agent explains by drawing. What it reads lights up on the map, and the sheet fills while it draws */
async function ask(question, extra = {}) {
  question = String(question || '').trim();
  if (!H.server) { H.toast(T('offline'), 'error'); return; }
  if (!extra.direct && B.on.ask && say('ask', question, { start: current(), picks: extra.picks || H.picks() }) === true) return;
  cancel(); stop(); closeNote();
  const run = B.run = { stop: new AbortController() }, start = extra.start ?? (B.d && !B.draft ? current() : ''), body = { lang: B.lang, provider: H.provider(), tier: H.tier(), picks: H.picks(), ...extra, question, start, scope: H.scope() }; delete body.direct;
  B.reading = []; working(T('starts') + '…'); bar(); let done = null, failed = '';
  try {
    const r = await fetch('api/draw', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: run.stop.signal });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    const reader = r.body.getReader(), dec = new TextDecoder(); let rest = '';
    for (;;) {
      const { value, done: end } = await reader.read(); if (B.run !== run) return;
      rest += dec.decode(value || new Uint8Array(), { stream: !end }); const lines = rest.split('\n'); rest = lines.pop();
      for (const line of lines) if (line.trim()) { const e = JSON.parse(line); if (e.error) failed = e.error; if (e.done) done = e.drawing; await event(e, run); if (B.run !== run) return; }
      if (end) break;
    }
  } catch (e) { if (e.name !== 'AbortError') failed = e.message; }
  if (B.run !== run) return;
  if (!done && !failed) failed = T('broke'); // the stream has ended without a word, for example because the server was closed
  B.run = null; B.reading = null; working('');
  if (done) { B.seen && B.seen.set(done.id, done.made); await load(); bar(); }
  else if (failed) { H.toast(`${T('failed')} ${H.why(failed)}`, 'error', 20000, null, { text: T('retry'), run: () => ask(question, { ...extra, start, picks: body.picks, direct: true }) }); if (B.open && B.draft) close(); else { shine(); thread(); } }
  bar(); say('done', done, failed); return done;
}
async function event(e, run) {
  if (e.retry) { working(`${T('stumbled')} ${H.why(e.retry)}`); return; }
  if (e.step) {
    const p = e.step.places || []; say('work', e.step);
    working(`${T('starts')}: ${T(VERB[e.step.tool] || 'checks')} ${e.step.about || ''}`);
    if (p.length && !B.open) { B.reading = [...B.reading, ...p].slice(-4); await light(); }
  } else if (e.drawing_starts) working(T(e.again ? 'again' : 'draws') + '…');
  else if (e.draft && !e.again) { B.reading = null; await show({ ...e.draft }, { draft: true, step: Math.max(0, e.draft.steps.length - 1) }); }
  else if (e.drawing && B.run === run) { B.reading = null; await show(e.drawing, { step: B.d && !B.draft && B.d.id === e.drawing.id ? Math.max(0, Math.min(B.step, e.drawing.steps.length - 1)) : 0 }); }
}
function cancel() { if (B.run) { const r = B.run; B.run = null; r.stop.abort(); B.reading = null; working(''); if (B.open && B.draft) close(); shine(); thread(); bar(); } }

// ---------------------------------------------------------------------------------------------------------
/* the page has one language, the sheet too: Words keeps it and tells everybody */
const setLang = l => Words.set(l);
function relang() { B.lang = Words.lang; B.el.close.title = T('close'); B.el.size.title = T(B.tall ? 'smaller' : 'bigger'); bar(); if (B.open) { closeNote(); narration(); } return load(); }
function mount(host) {
  H = host; const c = B.el.center = document.querySelector('#center'); B.el.map = document.querySelector('#world');
  B.lang = Words.lang;
  const box = H.el('div', 'bd-root shown', `<svg class="threads" aria-hidden="true"></svg>
    <div class="lensbar" hidden><div class="lc-l"></div></div>
    <div class="bd-work" role="status" hidden></div>
    <section class="board" hidden><div class="bd-top"><b class="bd-title"></b><span class="bd-level"></span><span class="bd-proof"></span><span class="spacer"></span><button type="button" class="btn small bd-del"></button><button type="button" class="btn small bd-size" aria-label="size">⤢</button><button type="button" class="btn small bd-close" aria-label="close">×</button></div>
      <div class="bd-kick" hidden></div><div class="bd-sheet"><div class="bd-world"><svg class="bd-svg"></svg></div></div></section>
    <aside class="bd-say" hidden></aside><div class="bd-note" hidden></div>`);
  c.append(box);
  Object.assign(B.el, { root: box, threads: q('.threads', box), bar: q('.lensbar', box), chips: q('.lc-l', box), work: q('.bd-work', box), board: q('.board', box), top: q('.bd-top', box), title: q('.bd-title', box), kick: q('.bd-kick', box), level: q('.bd-level', box),
    proof: q('.bd-proof', box), remove: q('.bd-del', box), size: q('.bd-size', box), close: q('.bd-close', box), sheet: q('.bd-sheet', box), world: q('.bd-world', box), svg: q('.bd-svg', box), say: q('.bd-say', box), note: q('.bd-note', box), bands: [] });
  B.el.chips.addEventListener('click', ev => { const b = ev.target.closest('.lc'); if (!b) return; cancel(); stop(); if (b.dataset.id.startsWith('scene:')) { H.pick(b.dataset.id.slice(6)); return; } if (b.dataset.id === current()) close(); else if (say('lens', b.dataset.id) !== true) lens(b.dataset.id); });
  B.el.chips.addEventListener('wheel', ev => { if (ev.deltaY && !ev.deltaX) B.el.chips.scrollLeft += ev.deltaY; }, { passive: true });
  if (H.slot) H.slot.append(B.el.chips);
  B.el.close.onclick = () => { cancel(); close(); };
  B.el.size.onclick = async () => { B.tall = !B.tall; B.el.board.classList.toggle('tall', B.tall); B.el.size.title = T(B.tall ? 'smaller' : 'bigger'); await place(B.d); mark(); light(); };
  B.el.remove.onclick = async () => { const b = B.el.remove; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = T('sure'); return; } const id = B.d.id; await post('api/drawings/remove', { id }); B.drawings = B.drawings.filter(d => d.id !== id); say('removed', id); close(); };
  H.panZoom(B.el.sheet, () => B.tf, () => { B.el.world.classList.remove('glide'); closeNote(); apply(); });
  B.el.sheet.addEventListener('dblclick', ev => { if (!ev.target.closest('button')) { B.tf.k = B.fitK; const w = B.el.sheet.clientWidth, h = B.el.sheet.clientHeight; B.tf.x = (w - B.size.w * B.fitK) / 2 - B.org.x * B.fitK; B.tf.y = (h - B.size.h * B.fitK) / 2 - B.org.y * B.fitK; B.el.world.classList.add('glide'); apply(); } });
  B.el.sheet.addEventListener('click', ev => { if (!ev.target.closest('button')) closeNote(); });
  let timer = 0, was = c.clientWidth + 'x' + c.clientHeight;
  new ResizeObserver(() => { const now = c.clientWidth + 'x' + c.clientHeight; if (now === was) return; was = now; clearTimeout(timer); timer = setTimeout(async () => { if (!B.open) return; closeNote(); await place(B.d); mark(); light(); }, 120); }).observe(c);
  B.el.close.title = T('close'); B.el.size.title = T('bigger');
  Words.changed(relang);
}
/* the look changed: figures and measures belong to it */
async function relook() { if (B.open) { const d = B.d, s = B.step; B.nodes.forEach(n => n.el.remove()); B.nodes.clear(); await show(d, { step: s, draft: B.draft }); } }
/* light places on the map without a sheet, e.g. what an agent has just written */
async function places(list) { B.lit = list || []; if (!B.open) { await light(!!B.lit.length); } }
function key(ev) {
  if (!B.open) return false;
  if (ev.key === 'Escape') { if (!B.el.note.hidden) closeNote(); else if (B.playing) stop(); else { cancel(); close(); } }
  else if (ev.key === 'ArrowRight') { stop(); go(B.step + 1); } else if (ev.key === 'ArrowLeft') { stop(); go(B.step - 1); }
  else if (ev.key === 'p' || ev.key === 'P') { if (B.playing) stop(); else start(B.step); } else return false;
  ev.preventDefault(); return true;
}
return { mount, show, lens, bar, ask, cancel, close, go, stop, reveal, load, poll, thread, relook, places, key, setLang, embed: EMBED, mapDrawn: () => { if (B.el.map) { shine(); thread(); } },
  get open() { return B.open; }, get state() { return B; }, on: (name, f) => { B.on[name] = f; } };
})();
