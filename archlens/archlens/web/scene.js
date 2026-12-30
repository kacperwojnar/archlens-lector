/* Scenes: what moves through the code, played on the map itself.

   A scene (scenes.py) is a list of places, the ways between them and a story in steps. It is drawn over the map at whatever
   level the map shows: between the parts of the project, between classes, between single members. What travels looks like what
   it is: an envelope for a message, a ticket for a request, a parcel for something that is being stored, a person at a gate,
   rings for what feels a change. The things a place does with it are stamped on its corner.

   The second half of the file is the field "what do you want to see": it answers while somebody types (intent.py). */
const Scenes = (() => {
'use strict';
const { tr, count } = Words;
const C = { list: [], open: false, d: null, step: 0, play: 0, pin: null, only: null, within: null, from: null, others: [], segs: [], marks: new Map(), raf: 0, t0: 0, span: 1, added: [], seq: 0, lists: 0, el: {} };
let H = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), NS = 'http://www.w3.org/2000/svg', P = () => (typeof Press !== 'undefined' ? Press : null);
const node = (tag, attrs = {}, html = '') => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v); if (html) e.innerHTML = html; return e; };
const night = () => ['grafit', undefined].includes(document.documentElement.dataset.look);
const fig = (name, size, ink, frames = 1, line) => (P() ? P().figure(P().FIG[name] ? name : 'map', 0, 0, size, { color: P().INK[ink] || ink, res: 1.6, frames: H.still() ? 1 : frames, dur: 1.8, line }) : '');
const quote = t => (Words.lang === 'pl' ? `„${t}”` : `“${t}”`);
const picture = (name, size = 40, ink = 'orange', frames = 1) => `<svg class="sc-fig" viewBox="-22 -22 44 44" width="${size}" height="${size}" aria-hidden="true">${fig(name || 'map', 40, ink, frames, night() ? '#f2efe6' : undefined)}</svg>`;
/* what carries which way. gate: how it leaves and arrives */
const CARRY = {
  message: { fig: 'envelope', ink: 'yellow', size: 38 }, lost: { fig: 'envelope', ink: 'yellow', size: 38 }, http: { fig: 'ticket', ink: 'sky', size: 36, arc: 1 }, save: { fig: 'parcel', ink: 'kraft', size: 36, sink: 1 }, read: { fig: 'page', ink: 'mint', size: 34, rise: 1 },
  store: { fig: 'parcel', ink: 'kraft', size: 34, sink: 1 }, walk: { fig: 'person', ink: 'rose', size: 38, hop: 1 }, feel: { fig: 'bell', ink: 'lilac', size: 28, ring: 1 }, back: { fig: 'page', ink: 'mint', size: 30 }, call: { fig: '', ink: 'orange', size: 32 },
};
const ACT_INK = { show: 'sky', enter: 'sky', create: 'green', check: 'rose', change: 'orange', read: 'mint', save: 'kraft', send: 'yellow', hear: 'lilac', form: 'rose', carry: 'kraft' };

// ---------------------------------------------------------------------------------------------------------
// where the scenes come from: the server, or the exported file
const kept = () => (window.ARCHLENS_BOARD || {}).show;
async function api(path, args = {}) {
  const q = new URLSearchParams({ ...H.scope(), lang: Words.lang }); for (const [k, v] of Object.entries(args)) [v].flat().forEach(x => q.append(k, x));
  const r = await fetch(path + '?' + q), d = await r.json(); if (!r.ok) throw new Error(d.error || r.statusText); return d;
}
async function load() {
  if (H.embed || !H.S.model) return;
  const my = ++C.lists; // a count of its own: the list may come while a scene that somebody has asked for is being fetched
  try {
    const got = H.server ? await api('api/scenes') : kept() ? { scenes: kept().list[Words.lang] || kept().list.en, requests: kept().requests } : { scenes: [], requests: [] };
    if (my !== C.lists) return;
    C.list = got.scenes; if (got.requests.length) { Levels.requests(got.requests); await Levels.build(); }
    Board.bar(); hintAgain();
    if (C.open) { const again = await fetchScene(C.d.id).catch(() => null); if (!C.open) return; if (!again) close(); else if (JSON.stringify(again) !== JSON.stringify(C.d)) { C.d = again; C.step = Math.min(C.step, again.steps.length - 1); panel(); set(C.step, false); } else set(C.step, false); }
  } catch (e) { console.warn(e); }
}
async function fetchScene(id) {
  if (H.server) return api('api/scene', { id });
  const views = kept() && (kept().views[Words.lang] || kept().views.en), got = views && views[id]; if (!got) throw new Error(tr('This file does not carry that picture. Open the project with archlens to see it.')); return got;
}
/* the header offers the ones that say the most; the rest is found by asking */
const chips = () => C.list.slice(0, 9).map(x => ({ id: x.id, title: x.title, say: x.say, changed: x.changed && !['tour', 'ripple'].includes(x.kind), on: C.open && C.d.id === x.id }));

// ---------------------------------------------------------------------------------------------------------
// opening and closing
async function show(id, { step = 0, only = null, within = null, from = null, others = [] } = {}) {
  if (C.open && C.d.id === id && !from && !step) { close(); return null; }
  let d; const my = ++C.seq;
  try { d = await fetchScene(id); } catch (e) { H.toast(H.said(e.message), 'error', 6000); return null; }
  if (my !== C.seq) return null;
  stop(); if (Board.open) Board.close(); if (H.S.view !== 'map') H.setView('map'); H.popup(null);
  const fresh = !C.open; Object.assign(C, { open: true, d, step: 0, only: only && d.places.some(p => p.status) ? only : null, within, from, others });
  if (fresh) { C.pin = null; C.before = { on: Levels.on, tf: { ...H.S.tf } }; }
  document.body.classList.add('staging'); $('#right').hidden = true;
  // places the view leaves out join the map for as long as the scene runs
  const had = new Set(H.S.extra); await H.ensureVisible([...new Set(d.places.map(p => p.t))].filter(t => H.S.ix.types.has(t))); for (const t of H.S.extra) if (!had.has(t)) C.added.push(t);
  if (!C.open || C.d !== d) return d;
  C.el.stage.removeAttribute('hidden'); C.el.panel.hidden = false; panel(); Board.bar(); H.apply(); set(clamp(step, 0, d.steps.length - 1)); run();
  if (fresh && !H.still()) C.el.panel.animate([{ opacity: 0, transform: 'translateX(-18px)' }, {}], { duration: 260, easing: 'ease-out' });
  return d;
}
const $ = s => document.querySelector(s);
function close(quiet = false) {
  if (!C.open) return;
  stop(); C.open = false; C.d = null; C.segs = []; C.marks.clear(); C.el.panel.hidden = true; C.el.stage.setAttribute('hidden', ''); C.el.stage.innerHTML = ''; C.el.strip.hidden = true;
  document.body.classList.remove('staging'); cast(); Board.bar(); H.apply();
  const added = C.added; C.added = []; added.forEach(t => H.S.extra.delete(t));
  if (!quiet && added.length && H.S.model) H.relayout();
}

// ---------------------------------------------------------------------------------------------------------
// one step of the story: what is lit, what travels, and where the camera stands
const passes = p => (!C.only || !!p.status || p.core) && (!C.within || (H.S.ix.types.get(p.t) || {}).module === C.within || p.core);
const cur = () => C.d.steps[C.step], byId = () => new Map(C.d.places.map(p => [p.id, p])), whole = s => !s.show.length && !s.legs.length;
function shown() {
  const s = cur(), all = byId(), legs = C.d.legs.filter(l => whole(s) || s.legs.includes(l.id)).filter(l => [l.from, l.to].some(x => x && all.has(x) && passes(all.get(x))));
  const ids = whole(s) ? C.d.places.map(p => p.id) : [...new Set([...s.show, ...legs.flatMap(l => [l.from, l.to])])];
  const order = new Map(whole(s) ? [] : s.legs.map((x, i) => [x, i])); if (order.size) legs.sort((a, b) => order.get(a.id) - order.get(b.id));
  return { s, legs, places: ids.map(i => all.get(i)).filter(p => p && passes(p)), all };
}
function set(i, move = true) {
  if (!C.open) return;
  C.step = clamp(i, 0, C.d.steps.length - 1); C.t0 = performance.now();
  steps(); cast(); compose(); if (move) camera(); if (H.still()) paint(Infinity);
}
const pad = () => { if (!C.open || C.el.panel.hidden) return { left: 0, bottom: 0 }; const wide = C.el.panel.offsetWidth < H.port().width * .75; /* beside the map or below it: the style sheet decides, by the width of the window and not of the map */ return { left: wide ? C.el.panel.offsetWidth + 22 : 0, bottom: wide ? (C.d.strip ? 146 : 0) : C.el.panel.offsetHeight }; };
function camera() {
  const { s, places } = shown(), sys = Levels.many && C.pin !== 1;
  if (sys && (whole(s) || s.level === 'system' || C.pin === 0)) return Levels.on ? Levels.fitSystem() : Levels.rise();
  const boxes = (rows) => H.union(places.map(p => H.S.boxes.has(p.t) && H.frame({ t: p.t, m: rows ? p.m : null })).filter(Boolean)), r = boxes(true); if (!r) return null;
  const room = pad(), all = H.whole && H.whole();
  /* when all of the map can be read beside the panel, all of it stays in sight: nothing is cut and nothing jumps between the steps */
  if (all) { const to = H.frameFor(all, { left: 40 + room.left, right: 76, top: 44, bottom: 72 + room.bottom }, 1); if (to.k >= .72) return H.go(to); }
  let to = H.frameFor(r, { left: 60 + room.left, right: 90, top: 70, bottom: 80 + room.bottom }, places.length < 3 ? 1.15 : 1);
  if (to.k < .58) to = H.frameFor(boxes(false), { left: 60 + room.left, right: 90, top: 50, bottom: 80 + room.bottom }, .57); // from here a card is read by its name, so all of it has to be seen
  // places that stand far apart are seen better as parts of the project than as a crowd of small cards
  if (sys && to.k < .34 && new Set(places.map(p => Levels.unitOf(p.t))).size > 1) return Levels.on ? Levels.fitSystem() : Levels.rise();
  return H.go(to);
}
function cast() {
  // the ones that play are lit, the others step back
  const world = $('#world'), sys = $('#sys'), on = C.open; world.classList.toggle('staged', on); sys.classList.toggle('staged', on);
  const { places } = on ? shown() : { places: [] }, types = new Set(places.map(p => p.t)), members = new Set(places.map(p => p.m)), units = new Set(places.map(p => Levels.unitOf(p.t)));
  for (const [id, c] of H.S.dom.cards) c.classList.toggle('cast', types.has(id));
  for (const [id, r] of H.S.dom.rows) r.classList.toggle('cast', members.has(id));
  sys.querySelectorAll('[data-u]').forEach(e => e.classList.toggle('cast', units.has(e.dataset.u)));
}

// ---------------------------------------------------------------------------------------------------------
// the stage: ways, stamps and travellers, in the coordinates of the screen
function spot(p) {
  if (Levels.on) { const u = Levels.unitOf(p.t), b = u && Levels.rect(u); if (!b) return null; const { x, y, k } = Levels.tf; return { key: 'u:' + u, x: b.x * k + x, y: b.y * k + y, w: b.w * k, h: b.h * k }; }
  const { x, y, k } = H.S.tf, r = H.rect({ type: p.t, member: Levels.level >= 2 ? p.m : null }); if (!r) return null;
  const row = p.m && Levels.level >= 2 && H.S.dom.rows.has(p.m) && r.h < 40;
  return { key: H.S.boxes.has(p.t) ? (row ? 'm:' + p.m : 't:' + p.t) : 'o:' + (H.S.ix.types.get(p.t) || {}).module, x: r.x * k + x, y: r.y * k + y, w: r.w * k, h: r.h * k };
}
function compose() {
  const stage = C.el.stage; stage.innerHTML = '<defs><marker id="sc-tip" viewBox="0 0 10 10" refX="8.4" refY="5" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .4L10 5L0 9.6z" fill="var(--sc-ink)"/></marker></defs>';
  C.segs = []; C.marks = new Map(); if (!C.open) return;
  const { s, legs, places, all } = shown(), full = whole(s), ways = node('g'), marks = node('g'), riders = node('g', { class: 'sc-riders' }), numbered = full && ['way', 'between'].includes(C.d.kind) || H.still();
  C.key = Levels.on ? 'sys' : Levels.level >= 2 ? 'row' : 'card';
  // several legs can run between the same two boxes when the map is seen from far: they are one way then, with a number
  const seen = new Map(); let turn = -1, last = '';
  for (const l of legs) {
    const a = l.from && all.get(l.from), b = l.to && all.get(l.to), A = a && spot(a), B = b && spot(b); if (l.from && !A || l.to && !B) continue;
    const how = s.back ? 'back' : l.how, from = s.back ? b : a, to = s.back ? a : b, inside = A && B && A.key === B.key, key = [A && A.key, B && B.key, how, C.key === 'sys' ? '' : l.label].join('|');
    const together = how === 'message' ? how + l.from + l.label : how === 'feel' || how === 'walk' ? how + (full && how === 'feel' ? (all.get(l.to) || {}).wave : '') : l.id; if (together !== last) { turn++; last = together; }
    const old = seen.get(key); if (old) { old.n++; if (l.label && !old.labels.includes(l.label)) old.labels.push(l.label); continue; }
    const seg = { how, from, to, inside, turn, n: 1, labels: l.label ? [l.label] : [], open: l.open, mute: l.mute, no: turn + 1 }; seen.set(key, seg); C.segs.push(seg);
  }
  const act = s.act;
  for (const p of places) {
    const r = spot(p); if (!r) continue;
    const m = C.marks.get(r.key) || { p, acts: new Map(), n: 0, core: false, ids: [], who: new Set(), warn: false }; C.marks.set(r.key, m); m.n++; m.ids.push(p); m.core = m.core || !!p.core && !full === false || !!p.core;
    for (const a of p.acts) if (!act || a === act) m.acts.set(a, (m.acts.get(a) || 0) + 1);
    if (p.who) m.who.add(p.who); if (p.wave != null) m.wave = Math.min(m.wave ?? 9, p.wave);
  }
  const verbs = new Map(C.d.acts.map(a => [a.id, a])), most = Levels.on ? 5 : 3;
  for (const m of C.marks.values()) {
    m.g = node('g', { class: 'sc-mark' }); let x = 0, html = '';
    const list = [...m.acts].filter(([a]) => verbs.has(a)).sort((a, b) => b[1] - a[1]), put = list.slice(0, most);
    if (m.core && C.d.figure) { html += `<g class="st" transform="translate(${x})"><circle r="19" class="disc strong"/>${fig(C.d.figure, 32, 'orange')}</g>`; x -= 32; }
    for (const [a, n] of put) { html += `<g class="st" transform="translate(${x})"><circle r="14" class="disc"/>${fig(verbs.get(a).figure, 23, ACT_INK[a])}${n > 1 ? `<g transform="translate(10 -11)"><circle r="7.5" class="nr"/><text class="nt" y="3.2">${n}</text></g>` : ''}<title>${H.esc(verbs.get(a).title)}</title></g>`; x -= 25; }
    if (!put.length && !m.core) { html += `<g class="st">${C.d.kind === 'ripple' ? `<circle r="13" class="disc${m.wave ? '' : ' strong'}"/>${fig(m.wave ? 'bell' : 'quill', 21, m.wave ? 'lilac' : 'orange')}` : `<circle r="${m.n > 1 ? 10 : 6}" class="nr"/>${m.n > 1 ? `<text class="nt" y="3.8" style="font-size:11px">${m.n}</text>` : ''}`}</g>`; }
    m.g.innerHTML = html; marks.appendChild(m.g);
  }
  for (const g of C.segs) {
    const c = CARRY[g.how] || CARRY.call; g.c = c;
    g.back = node('path', { class: `sc-way ${g.how}` }); g.ink = node('path', { class: `sc-ink ${g.how}${g.open ? ' open' : ''}`, 'marker-end': g.how === 'lost' || g.how === 'walk' ? null : 'url(#sc-tip)' }); if (!g.inside) ways.append(g.back, g.ink);
    const name = c.fig || (C.d.kind === 'thing' ? C.d.figure : C.d.kind === 'store' ? 'parcel' : 'ticket');
    g.rider = node('g', { class: 'sc-rider', opacity: 0 }, (c.ring ? '<circle class="ring" r="0"/><circle class="ring" r="0"/>' : '') + `<g class="body"><circle r="${c.size * .56}" class="disc${g.open ? ' open' : ''}"/>${fig(name, c.size * .92, c.ink, 4)}</g>`); riders.appendChild(g.rider);
    if (g.how === 'lost') { g.cross = node('g', { class: 'sc-cross', opacity: 0 }, '<path d="M-7 -7L7 7M7 -7L-7 7"/>'); riders.appendChild(g.cross); }
    const text = !full && ['message', 'lost', 'http'].includes(g.how) && g.labels[0] || full && Levels.on && g.how === 'message' && C.segs.length < 9 && g.labels[0] || '';
    if (text) { g.tag = node('g', { class: 'sc-tag' }); const t = H.short(text, 40) + (g.labels.length > 1 ? ` +${g.labels.length - 1}` : ''); g.tag.innerHTML = `<rect x="${-t.length * 3.5 - 8}" y="-11" width="${t.length * 7 + 16}" height="22"/><text y="4.2">${H.esc(t)}</text>`; ways.appendChild(g.tag); }
    if (numbered && !g.inside) { g.num = node('g', { class: 'sc-num' }, `<circle r="9"/><text y="3.8">${g.no}</text>`); ways.appendChild(g.num); }
  }
  stage.append(ways, marks, riders); tempo(full); strip(); measure();
  if (!H.still()) stage.animate([{ opacity: 0 }, {}], { duration: 260 });
}
/* when each traveller sets out: in the order of the code; a message leaves for all its listeners at once */
function tempo(full) {
  const n = C.segs.length ? Math.max(...C.segs.map(g => g.turn)) + 1 : 0, gap = full && n > 6 ? .55 : full ? .95 : 1.35; for (const g of C.segs) { g.start = .35 + g.turn * gap; g.dur = g.how === 'walk' ? 1.7 : g.how === 'feel' ? .9 : 1.25; }
  C.legsEnd = C.segs.reduce((a, g) => Math.max(a, g.start + g.dur), .4); const moves = C.d.strip ? (whole(cur()) ? Math.min(12, C.d.strip.moves.length) : cur().move ? 1 : 0) : 0;
  C.span = C.legsEnd + (moves ? (whole(cur()) ? 0 : 1) + moves * 1.1 : 0) + 1.5;
}
function measure() {
  // positions follow the camera; nothing is created here
  if (!C.open) return;
  const spots = new Map(), get = p => { if (!p) return null; if (!spots.has(p.id)) spots.set(p.id, spot(p)); return spots.get(p.id); }, port = H.port();
  const taken = new Map();
  for (const [key, m] of C.marks) { const r = get(m.p); if (!r || r.key !== key) { m.g.setAttribute('display', 'none'); continue; } m.g.removeAttribute('display'); m.k = clamp(Math.min(r.w / 150, 1), .5, 1); m.x = r.x + r.w - (Levels.on ? 26 * m.k : r.h < 40 ? 6 : 10); m.y = Levels.on ? r.y + r.h - 26 * m.k : r.h < 40 ? r.y + r.h / 2 : r.y + 2; m.g.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${m.k.toFixed(2)})`); }
  for (const g of C.segs) {
    let a = get(g.from), b = get(g.to); if (!a && !b) { g.p = null; continue; }
    if (g.inside) { g.p = [a.x + a.w / 2, a.y + 8, a.x + a.w / 2, a.y + 8, a.x + a.w / 2, a.y + 8, a.x + a.w / 2, a.y + 8]; g.len = 1; continue; }
    // from outside, or into nothing: a short way beside the box
    if (!a && Levels.on) { const n = taken.get(b.key + '<') || 0; taken.set(b.key + '<', n + 1); const x = b.x + b.w * .22 + n * 40; g.p = [x - 34, b.y - 84, x - 24, b.y - 50, x, b.y - 30, x, b.y - 2]; } // from outside: in a street between the posters nobody comes from the neighbour
    else if (!a) { const n = taken.get(b.key) || 0; taken.set(b.key, n + 1); const y = b.y + Math.min(b.h / 2, 26) + n * 34; g.p = [b.x - 150, y + 14, b.x - 100, y + 14, b.x - 50, y, b.x - 4, y]; }
    else if (!b && Levels.on) { const n = taken.get(a.key) || 0; taken.set(a.key, n + 1); const x = a.x + a.w * .3 + n * 46; g.p = [x, a.y, x, a.y - 22, x + 6, a.y - 40, x + 12, a.y - 50]; }
    else if (!b) { const right = a.x + a.w + 170 < port.width || a.x < 180, d = right ? 1 : -1, x = right ? a.x + a.w : a.x, y = a.y + a.h / 2; g.p = [x, y, x + d * 50, y - 26, x + d * 96, y - 30, x + d * 128, y - 6]; }
    else { const twin = C.segs.some(o => o !== g && o.from && o.to && o.from === g.to && o.to === g.from), n = [g.from.id, g.to.id].sort().join() + ''; const i = taken.get(n) || 0; taken.set(n, i + 1); g.p = Levels.route(a, b, (twin ? 9 : 0) + i * 9, (twin ? 9 : 0) + i * 9).p; }
    const p = g.p, d = `M${p[0].toFixed(1)} ${p[1].toFixed(1)}C${p[2].toFixed(1)} ${p[3].toFixed(1)} ${p[4].toFixed(1)} ${p[5].toFixed(1)} ${p[6].toFixed(1)} ${p[7].toFixed(1)}`;
    g.back.setAttribute('d', d); g.ink.setAttribute('d', d); let len = 0, q = { x: p[0], y: p[1] }; for (let i = 1; i <= 12; i++) { const r = Levels.at(p, i / 12); len += Math.hypot(r.x - q.x, r.y - q.y); q = r; } g.len = len * 1.01;
    if (g.tag) { const m = Levels.at(p, .5); g.tag.setAttribute('transform', `translate(${m.x} ${m.y - 24})`); } if (g.num) { const m = Levels.at(p, .3); g.num.setAttribute('transform', `translate(${m.x} ${m.y})`); }
  }
}
const soft = x => (x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
function paint(now) {
  // one frame of the play; at Infinity it is the end of the step, which is also what somebody sees who wants no movement
  const end = now === Infinity, t = end ? Infinity : (now - C.t0) / 1000 % C.span, out = end ? 1 : clamp((C.span - t) / .35, 0, 1), presses = new Map();
  for (const g of C.segs) {
    if (!g.p) { g.rider.setAttribute('opacity', 0); continue; }
    const x = end ? 1 : clamp((t - g.start) / g.dur, 0, 1), started = end || t >= g.start, done = x >= 1, e = soft(x), c = g.c, after = end ? 9 : t - g.start - g.dur;
    if (!g.inside) { const dots = g.how === 'walk' || g.how === 'back'; if (dots) g.ink.setAttribute('opacity', started ? out : 0); else { g.ink.setAttribute('stroke-dasharray', `${(g.len * e).toFixed(1)} ${(g.len + 40).toFixed(1)}`); g.ink.setAttribute('opacity', started && e > .02 ? out : 0); } g.ink.classList.toggle('done', done); }
    const at = Levels.at(g.p, end && !g.inside ? .56 : e); let { x: px, y: py } = at, s = 1, rot = 0, o = started ? out : 0;
    if (g.inside) { s = started && !end ? .7 + .3 * Math.sin(Math.min(1, x) * Math.PI) : .8; o = started && !done && !end ? 1 : 0; py -= Math.sin(x * Math.PI) * 16; }
    else if (!end) {
      if (c.arc) { py -= Math.sin(x * Math.PI) * Math.min(56, g.len * .16); rot = (.5 - x) * -16; }
      if (c.hop) { py -= Math.abs(Math.sin(x * Math.PI * 5)) * 7; rot = Math.sin(x * Math.PI * 5) * 5; }
      if (c.fig === 'envelope') rot = Math.sin(x * Math.PI * 3) * 7;
      if (c.sink && x > .78) s = 1 - (x - .78) / .22 * .75; if (c.rise && x < .22) s = .25 + x / .22 * .75;
      if (g.how === 'lost' && done) { const f = Math.min(1, after / .7); py += f * f * 70; rot = f * 80; o = (1 - f) * out; }
      else if (done) { const f = clamp(after / .25, 0, 1); if (!c.hop) { o = (1 - f) * out; s *= 1 - f * .5; } }
    }
    if (end && g.how === 'lost') { const q = Levels.at(g.p, .7); px = q.x; py = q.y; }
    g.rider.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${s.toFixed(2)})`); g.rider.setAttribute('opacity', o.toFixed(2));
    if (c.ring) g.rider.querySelectorAll('.ring').forEach((r, i) => { const f = end ? .4 : ((t * 1.1 + i * .5) % 1); r.setAttribute('r', (12 + f * 26).toFixed(1)); r.setAttribute('opacity', (end ? 0 : (1 - f) * .8).toFixed(2)); });
    if (g.cross) { const q = g.p; g.cross.setAttribute('transform', `translate(${q[6]} ${q[7]}) scale(${end ? 1 : clamp(after / .2, 0, 1)})`); g.cross.setAttribute('opacity', done ? out : 0); }
    if (g.tag) g.tag.setAttribute('opacity', started ? out : 0);
    if (!end && done && after < .5) { const r = g.to && spotKey(g.to); if (r) presses.set(r, Math.min(presses.get(r) ?? 9, after)); }
  }
  // a stamp comes down when something arrives
  for (const [key, m] of C.marks) if (m.x != null) { const a = presses.get(key), s = a == null ? 1 : 1 + Math.max(0, 1 - a / .32) * .55, w = a == null ? 0 : Math.sin(a * 26) * Math.max(0, 1 - a / .5) * 7; if (m.pressed || a != null) m.g.setAttribute('transform', `translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${w.toFixed(1)}) scale(${(m.k * s).toFixed(3)})`); m.pressed = a != null; }
  token(t, end);
}
const spotKey = p => { for (const [k, m] of C.marks) if (m.ids.includes(p)) return k; return null; };
function run() { cancelAnimationFrame(C.raf); if (H.still()) return; const loop = now => { if (!C.open) return; if (H.S.view === 'map') { if (C.dirty) { C.dirty = false; if ((Levels.on ? 'sys' : Levels.level >= 2 ? 'row' : 'card') !== C.key) { const t0 = C.t0; compose(); C.t0 = t0; } else measure(); } paint(now); } C.raf = requestAnimationFrame(loop); }; C.raf = requestAnimationFrame(loop); }
function moved() { if (!C.open) return; if (H.still()) { if ((Levels.on ? 'sys' : Levels.level >= 2 ? 'row' : 'card') !== C.key) compose(); else measure(); paint(Infinity); } else C.dirty = true; }

// ---------------------------------------------------------------------------------------------------------
// the strip of states: stations in a row, and the thing itself hopping from one to the next
function strip() {
  const box = C.el.strip, d = C.d && C.d.strip; box.hidden = !d; if (!d) return;
  const room = pad(), W = Math.max(320, H.port().width - room.left - 110), n = d.stations.length, step = W / n, w = Math.min(150, step - 18), y = 92, at = new Map(d.stations.map((s, i) => [s.id, step * (i + .5)])), now = cur().move;
  box.style.left = room.left + 20 + 'px'; box.style.width = W + 'px'; const hit = (id, html, cls) => `<g class="${cls}" data-move="${id}">${html}</g>`;
  C.hops = [];
  let arcs = '';
  for (const m of d.moves) {
    const x1 = at.get(m.to), x0 = m.from === '*' ? null : at.get(m.from); if (x1 == null) continue; const on = m.id === now, cls = `mv${on ? ' on' : ''}${m.warn ? ' warn' : ''}${m.status ? ' ' + m.status : ''}`, tip = `<title>${H.esc(m.by)}</title>`;
    let dpath; if (x0 == null) { const x = x1 + w * .28; dpath = `M${x} ${y - 62}L${x} ${y - 22}`; C.hops.push({ id: m.id, x0: x, y0: y - 74, x1, high: 8 }); }
    else { const back = x1 < x0, high = clamp(20 + Math.abs(x1 - x0) / step * 13, 26, 64); dpath = back ? `M${x0} ${y + 21}C${x0} ${y + 21 + high * .8} ${x1} ${y + 21 + high * .8} ${x1} ${y + 23}` : `M${x0} ${y - 19}C${x0} ${y - 19 - high} ${x1} ${y - 19 - high} ${x1} ${y - 23}`; C.hops.push({ id: m.id, x0, y0: y, x1, high: back ? -high * .6 : high * .75 }); }
    arcs += hit(m.id, `<path class="hit" d="${dpath}"/><path class="arc" d="${dpath}" marker-end="url(#sc-tip2)"/>${on ? (t => `<text x="${clamp(x0 == null ? x1 : (x0 + x1) / 2, t.length * 3.6 + 6, W - t.length * 3.6 - 6)}" y="${x0 == null ? y + 42 : 14}" class="by">${H.esc(t)}</text>`)(H.short(x0 == null ? tr('any state') + ' · ' + m.by : m.by, 34)) : ''}${tip}`, cls);
  }
  const move = d.moves.find(m => m.id === now);
  box.innerHTML = `<svg width="${W}" height="150" role="img" aria-label="${H.esc(d.stations.map(s => s.label).join(' → '))}"><defs><marker id="sc-tip2" viewBox="0 0 10 10" refX="8.4" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .4L10 5L0 9.6z" fill="var(--sc-ink)"/></marker></defs>${arcs}
    ${d.stations.map(s => { const x = at.get(s.id), lit = move && (move.to === s.id || move.from === s.id); return `<g class="stn${s.edge ? ' edge' : ''}${lit ? ' on' : ''}${s.status ? ' ' + s.status : ''}" transform="translate(${x} ${y})"><rect x="${-w / 2}" y="-19" width="${w}" height="38"/><text y="5" ${s.label.length * 8 > w - 12 ? `textLength="${w - 14}" lengthAdjust="spacingAndGlyphs"` : ''}>${H.esc(s.label)}</text></g>`; }).join('')}<g class="token" opacity="0"><circle r="19" class="disc"/>${fig(C.d.figure, 32, 'orange', 4)}</g></svg>`;
  C.token = box.querySelector('.token'); C.stationY = y;
}
function token(t, end) {
  if (!C.d.strip || !C.token) return; const full = whole(cur()), hops = full ? (C.hops || []).slice(0, 12) : (C.hops || []).filter(h => h.id === cur().move); if (!hops.length) { C.token.setAttribute('opacity', 0); return; }
  const from = full ? .4 : C.legsEnd + .1, each = 1.1, i = end ? hops.length - 1 : clamp(Math.floor((t - from) / each), 0, hops.length - 1), h = hops[i], x = end ? 1 : clamp((t - from - i * each) / .8, 0, 1), e = soft(x);
  C.token.setAttribute('transform', `translate(${(h.x0 + (h.x1 - h.x0) * e).toFixed(1)} ${((h.y0 + (C.stationY - h.y0) * e) - Math.sin(e * Math.PI) * h.high * 1.1 - 26).toFixed(1)}) rotate(${(Math.sin(e * Math.PI) * 14).toFixed(1)})`); C.token.setAttribute('opacity', 1);
}

// ---------------------------------------------------------------------------------------------------------
// the panel beside the map: what is shown, the story step by step, and the other ways to look at the same thing
function panel() {
  const d = C.d, box = C.el.panel, angles = (d.angles || []).filter(a => a.id !== d.id || d.angles.length > 1), status = d.places.some(p => p.status) && d.places.some(p => !p.status) && !['ripple', 'tour'].includes(d.kind);
  const read = C.from && C.from.length ? `<p class="sc-read">${H.esc(tr('Read as'))}: ${C.from.map(w => `<q>${H.esc(w)}</q>`).join(' ')}${C.others.length ? ` <button type="button" class="sc-link" data-act="other" aria-expanded="false">${H.esc(tr('I meant something else'))}</button>` : ''}</p><div class="sc-others" hidden>${C.others.map((r, i) => `<button type="button" class="pill sm" data-other="${i}">${H.esc(r.title)}</button>`).join('')}</div>` : '';
  box.innerHTML = `<header>${picture(d.figure, 54, 'orange', 8)}<h2>${H.esc(d.title)}</h2><button type="button" class="ib small" data-act="close" title="${H.esc(tr('Close'))}" aria-label="${H.esc(tr('Close'))}">${H.icon('close')}</button></header>${read}
    ${angles.length > 1 ? `<div class="sc-angles" role="group" aria-label="${H.esc(tr('Look at it another way'))}">${angles.map(a => `<button type="button" data-angle="${H.esc(a.id)}" aria-pressed="${!!a.on || a.kind === d.kind}">${H.esc(a.title)}</button>`).join('')}</div>` : ''}
    <ol class="sc-steps"></ol>
    ${C.within ? `<p class="sc-within">${H.esc(tr('Only in {0}', (H.S.ix.modules.get(C.within) || {}).name || ''))} <button type="button" class="sc-link" data-act="everywhere">${H.esc(tr('show everywhere'))}</button></p>` : ''}
    ${status ? `<div class="row sc-only"><span>${H.esc(tr('Only what changed'))}</span><button type="button" class="switch" role="switch" aria-checked="${!!C.only}" aria-label="${H.esc(tr('Only what changed'))}" data-act="only"></button></div>` : ''}
    <footer><button type="button" class="ib" data-act="prev" title="${H.esc(tr('Previous'))} (←)" aria-label="${H.esc(tr('Previous'))}">${H.icon('back')}</button><button type="button" class="pill k" data-act="play"></button><button type="button" class="ib flip" data-act="next" title="${H.esc(tr('Next'))} (→)" aria-label="${H.esc(tr('Next'))}">${H.icon('back')}</button><span class="spacer"></span>${d.lens ? `<button type="button" class="sc-link" data-act="lens">${H.esc(tr('As a diagram'))}</button>` : ''}</footer>
    ${(d.others || []).length ? `<details class="sc-more"><summary>${H.esc(tr('Other things people can do here'))}</summary>${d.others.map(o => `<button type="button" class="sc-link" data-angle="${H.esc(o.id)}">${H.esc(o.title)}</button>`).join('')}</details>` : ''}`;
  steps();
}
function steps() {
  const list = C.el.panel.querySelector('.sc-steps'); if (!list) return; const d = C.d, acts = new Map(d.acts.map(a => [a.id, a]));
  if (list.children.length !== d.steps.length || list._d !== d || list._lang !== Words.lang) {
    list._d = d; list._lang = Words.lang;
    list.innerHTML = d.steps.map((s, i) => `<li><button type="button" data-step="${i}">${s.act && acts.get(s.act) ? picture(acts.get(s.act).figure, 26, ACT_INK[s.act]) : `<i>${i || '✶'}</i>`}<b>${H.esc(s.h)}</b>${s.act ? `<em>${s.show.length}</em>` : ''}${s.warn ? `<span class="sc-warn" title="${H.esc(tr('Worth checking'))}">!</span>` : ''}</button><p>${H.esc(s.say)}${s.go && s.go !== d.id ? ` <button type="button" class="sc-link" data-angle="${H.esc(s.go)}">${H.esc(tr('See it whole'))}</button>` : ''}</p></li>`).join('');
  }
  [...list.children].forEach((li, i) => { li.classList.toggle('on', i === C.step); li.firstChild.setAttribute('aria-current', i === C.step ? 'step' : 'false'); });
  const on = list.children[C.step]; if (on) { const a = on.offsetTop - list.offsetTop, b = a + on.offsetHeight; if (a < list.scrollTop || b > list.scrollTop + list.clientHeight) list.scrollTo({ top: Math.max(0, a - 40), behavior: H.still() ? 'auto' : 'smooth' }); }
  C.el.panel.querySelector('[data-act=play]').textContent = tr(C.play ? 'Stop' : 'Tell it'); C.el.panel.querySelector('[data-act=prev]').disabled = !C.step; C.el.panel.querySelector('[data-act=next]').disabled = C.step === d.steps.length - 1;
}
async function play() {
  if (C.play) { stop(); return; }
  const run = C.play = 1e6 + performance.now(); if (C.step === C.d.steps.length - 1) C.step = 0; steps();
  for (let i = C.step; C.open && C.play === run && i < C.d.steps.length; i++) {
    set(i); const s = cur(); await Promise.all([H.speak(s.h + '. ' + s.say, run), new Promise(r => setTimeout(r, Math.min(9000, C.span * 1000)))]); if (C.play !== run) return; await new Promise(r => setTimeout(r, 250));
  }
  if (C.play === run) { C.play = 0; if (C.open) steps(); }
}
function stop() { if (!C.play) return; C.play = 0; H.hush(); if (C.open) steps(); }
const go = i => { stop(); set(i); };
function click(ev) {
  const b = ev.target.closest('button'); if (!b || !C.open) return; const { act, step, angle, other } = b.dataset;
  if (step != null) go(+step); else if (angle) show(angle, { from: null }); else if (other != null) choose(C.others[+other], C.from);
  else if (act === 'close') close(); else if (act === 'prev') go(C.step - 1); else if (act === 'next') go(C.step + 1); else if (act === 'play') play(); else if (act === 'lens') { const id = C.d.lens; close(); Board.lens(id); }
  else if (act === 'only') { C.only = C.only ? null : 'changed'; panel(); set(C.step); } else if (act === 'everywhere') { C.within = null; panel(); set(C.step); } else if (act === 'other') { const o = C.el.panel.querySelector('.sc-others'); o.hidden = !o.hidden; b.setAttribute('aria-expanded', String(!o.hidden)); }
}
function key(ev) {
  if (!C.open) return false;
  if (ev.key === 'ArrowRight') go(C.step + 1); else if (ev.key === 'ArrowLeft') go(C.step - 1); else if (ev.key === 'p' || ev.key === 'P') play(); else if (ev.key === 'Escape') { if (C.play) stop(); else close(); } else return false;
  ev.preventDefault(); return true;
}
/* the levels tell what they do: a level somebody chose stays for the rest of the story */
function level(what, v) { if (!C.open) return; if (what === 'go') C.pin = v === 0 ? 0 : 1; else if (what === 'dive') C.pin = 1; }

// ---------------------------------------------------------------------------------------------------------
// "what do you want to see": the field answers while somebody types, and says how it understood them
const A = { box: null, got: null, at: 0, seq: 0, timer: 0, q: '' };
const example = () => { const t = C.list.find(x => x.kind === 'thing'); return t ? tr('What do you want to see? For example: {0}', t.title.toLowerCase().replace(t.id.split(/[.#/]/).pop().toLowerCase(), t.id.split(/[.#/]/).pop())) : tr('What do you want to see?'); };
const fold = t => t.toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
/* without a server the words are compared with the ones that the file carries */
function guess(q) {
  const show = kept(); if (!show) return { q, readings: [], unknown: [], enter: false };
  const text = fold(q), stop = new Set(show.stop), words = [...text.matchAll(/[a-z0-9]+/g)].map(m => m[0]).filter(w => w.length > 1 && !stop.has(w)), asked = show.cues.filter(([, p]) => new RegExp(`(?<!\\w)(?:${p})`).test(text)).map(c => c[0]), list = show.views[Words.lang] || show.views.en, out = [];
  for (const [id, keys] of Object.entries(show.keys)) { const d = list[id]; if (!d) continue; const hit = words.filter(w => keys.some(k => w.startsWith(k) || k.length > 4 && k.startsWith(w) && w.length > 3)); const kind = d.kind, cue = asked.includes(kind); if (!hit.length && !(cue && !words.length)) continue; const own = hit.length ? .5 + .3 * hit.length / Math.max(1, words.length) : .6; out.push({ id, kind, title: d.title, say: d.say, figure: d.figure, n: d.places.length, score: own + (cue ? .35 : 0) + (kind === 'thing' && !asked.length ? .2 : 0) - (id.includes(':') && !hit.length ? .2 : 0), from: hit }); }
  out.sort((a, b) => b.score - a.score); return { q, readings: out.slice(0, 4), unknown: words.filter(w => !out.slice(0, 4).some(r => r.from.includes(w)) && !show.cues.some(([, p]) => new RegExp(`^(?:${p})$`).test(w))), enter: !!out.length && !asked.includes('explain'), explain: asked.includes('explain') };
}
async function understand() {
  const input = H.ask(), q = input.value.trim(), at = H.pickedIds().slice(0, 4), my = ++A.seq;
  if (!q && !at.length) { A.got = null; A.at = 0; hint(); A.box.classList.remove('old'); return; }
  try { const got = H.server ? await api('api/understand', { q, at }) : guess(q); if (my !== A.seq) return; const kept = A.moved && A.got && A.got.readings[A.at], i = kept ? got.readings.findIndex(r => r.id === kept.id) : -1; A.got = got; A.at = Math.max(0, i); if (i < 0) A.moved = false; hint(); A.box.classList.remove('old'); } catch (e) { console.warn(e); }
}
const typed = () => { A.box.classList.add('old'); clearTimeout(A.timer); A.timer = setTimeout(understand, 130); };
function hint() {
  const box = A.box, input = H.ask(), on = !H.embed && !!H.S.model && A.on; if (!on) { box.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
  const q = input.value.trim(), g = A.got, row = (r, i, first) => `<button type="button" class="hn${i === A.at ? ' at' : ''}" role="option" id="hn${i}" aria-selected="${i === A.at}" data-i="${i}"><i class="hn-f shown">${picture(r.figure, 44, ['orange', 'sky', 'rose', 'mint'][i % 4])}</i><span><b>${H.esc(r.title)}</b><small>${H.esc(r.say)}</small>${r.only || r.withinName ? `<small class="hn-more">${[r.only ? tr('Only what changed') : '', r.withinName ? tr('Only in {0}', r.withinName) : ''].filter(Boolean).map(H.esc).join(' · ')}</small>` : ''}</span>${first ? '<kbd>Enter</kbd>' : ''}</button>`;
  let html = '';
  if (g && (q || g.readings.length)) {
    A.rows = g.readings; if (!g.enter && A.at === 0 && !A.moved) A.at = -1;
    const no = g.unknown.length ? `<p class="hn-no">${H.esc(tr('I did not find in this code: {0}.', g.unknown.map(quote).join(', ')))}</p>` : '';
    html = g.readings.length ? `<h3>${H.esc(tr(g.enter && !Aim.read(q).long ? 'I can show it like this' : 'Perhaps one of these'))}</h3>${no}<div class="hn-list">${g.readings.map((r, i) => row(r, i, i === A.at)).join('')}</div>` : no;
    if (q && (!g.enter || Aim.read(q).long)) html += `<p class="hn-no">${H.esc(tr(H.server ? 'Enter answers it here, in short.' : 'Enter copies the question with its code for Lector.'))}</p>`;
  } else if (!q && C.list.length) { A.rows = C.list.slice(0, 8); A.at = A.moved ? A.at : -1; html = `<h3>${H.esc(tr('What do you want to see?'))}</h3><div class="hn-list two">${A.rows.map((r, i) => row(r, i, false)).join('')}</div>`; }
  box.innerHTML = html; box.hidden = !html; input.setAttribute('aria-expanded', String(!!html)); input.setAttribute('aria-activedescendant', A.at >= 0 ? 'hn' + A.at : '');
}
const hintAgain = () => { if (A.on && !H.ask().value.trim()) hint(); const input = H.ask(); if (C.list.length && H.subject().kind !== 'place') H.placeholder(); return input; };
function choose(r, words) { if (!r) return; const all = (A.got && A.got.readings || []).concat(C.others || []), rest = all.filter((x, i) => x.id !== r.id && all.findIndex(y => y.id === x.id) === i).slice(0, 4); shut(); return show(r.id, { step: r.step || 0, only: r.only, within: r.within, from: words || r.from || null, others: rest }); }
function shut() { A.on = false; A.moved = false; A.box.hidden = true; H.ask().blur(); }
function askKey(ev) {
  // true: the key was for the list of readings
  if (H.embed) return false; const rows = A.box.hidden ? [] : A.rows || [], long = Aim.read(H.ask().value).long || H.ask().value.includes('\n'); // in a text of several lines the arrows belong to the text
  if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp') && rows.length && !long) { ev.preventDefault(); A.moved = true; A.at = (A.at + (ev.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; hint(); return true; }
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.isComposing) {
    const q = H.ask().value.trim();
    if (A.moved && rows[A.at]) { ev.preventDefault(); choose(rows[A.at]); return true; }
    if (!q) return false;
    ev.preventDefault(); clearTimeout(A.timer); // the answer to the last letters may still be on its way
    (long || A.got && A.got.q === q.replace(/\s+/g, ' ') ? Promise.resolve() : understand()).then(() => { const g = A.got; if (g && g.enter && g.readings.length && !long) choose(g.readings[0]); else { shut(); H.answer(); } });
    return true;
  }
  return false;
}
function wireAsk() {
  const input = H.ask(); if (H.embed) return;
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-controls', 'hint'); input.setAttribute('aria-autocomplete', 'list'); A.box.setAttribute('role', 'listbox'); A.box.setAttribute('aria-label', tr('What do you want to see?'));
  input.addEventListener('focus', () => { A.on = true; A.moved = false; if (input.value.trim() || H.pickedIds().length) understand(); else { A.got = null; hint(); } });
  input.addEventListener('input', () => { A.on = true; A.moved = false; typed(); if (!input.value.trim()) understand(); });
  document.addEventListener('pointerdown', ev => { if (A.on && !ev.target.closest('#hint, #ask')) shut(); });
  A.box.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (b) choose((A.rows || [])[+b.dataset.i]); });
}

// ---------------------------------------------------------------------------------------------------------
function mount(host) {
  H = host; C.el = { stage: $('#stage'), panel: $('#scene'), strip: document.createElement('div') }; C.el.strip.id = 'strip'; C.el.strip.className = 'shown'; C.el.strip.hidden = true; $('#center').append(C.el.strip); A.box = $('#hint');
  C.el.panel.addEventListener('click', click);
  C.el.strip.addEventListener('click', ev => { const m = ev.target.closest('[data-move]'); if (!m) return; const i = C.d.steps.findIndex(s => s.move === m.dataset.move); if (i >= 0) go(i); });
  wireAsk();
  Words.changed(() => load());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && C.open) { C.t0 = performance.now(); run(); } });
}
return { mount, load, show, close, chips, key, level, moved, pad, askKey, shut, example, step: go, relook: () => { if (C.open) { panel(); compose(); run(); } }, resized: () => { if (C.open) { strip(); C.dirty = true; if (H.still()) moved(); } }, touched: () => { if (C.play) stop(); },
  get open() { return C.open; }, get state() { return C; } };
})();
