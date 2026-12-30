/* What the product does, above the map of its code: use cases, told by the people who use it.

   A model writes them (business.py) and the code has to bear them out. They lie on one large sheet with a camera of its own, built like
   the map below: an area is a sheet, a use case a card on it, a step a row of the card. From afar a card is a name and a figure, nearer it
   shows its steps, and nearer still the lines of code that carry them out. Whoever goes on, by the wheel or by a click, flies through the
   step into the map, to the member that does it, and can come back the same way.

   Nothing here is guessed from names. As long as nobody has asked a model, the level is empty and says how to fill it. */
const Business = (() => {
'use strict';
const { tr, count } = Words;
const W = 640, GAP = 34, PAD = 38, HEAD = 150, ROOM = 120, TOP = 215; // a card, the room between cards, around them, over them, between areas, and over everything
const FAR = .5, CODE = 1.45, IN = 3.4; // where a card opens, where its code can be read, and where the camera goes through it
const INKS = ['orange', 'sky', 'rose', 'olive', 'lilac', 'yellow', 'mint', 'clay', 'blue', 'kraft'];
const B = { on: false, book: null, stamp: null, run: null, other: false, see: '', tf: { x: 0, y: 0, k: 1 }, fitK: 1, size: { w: 0, h: 0 }, areas: new Map(), box: new Map(), cards: new Map(), el: {}, who: '', pop: false, back: null, touched: false, loads: 0, flying: 0, fresh: new Set() };
let H = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), esc = s => H.esc(s), has = () => !!(B.book && B.book.cases.length), P = () => (typeof Press !== 'undefined' ? Press : null);
const claims = c => ['steps', 'rules', 'fails'].flatMap(part => (c[part] || []).map((x, i) => ({ part, i, x })));
const caseOf = id => B.book && B.book.cases.find(c => c.id === id);

// ---------------------------------------------------------------------------------------------------------
// where it comes from: the server, or the file that carries it
const post = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
async function load() {
  if (H.embed) return;
  const my = ++B.loads;
  if (!H.server) { const all = (window.ARCHLENS_BOARD || {}).business || {}; take(all[Words.lang] || all.en || all.pl || null); return; }
  try {
    const r = await fetch('api/business?' + new URLSearchParams({ ...H.scope(), lang: Words.lang })), got = await r.json(); if (!r.ok) throw new Error(got.error || r.statusText);
    if (my !== B.loads || B.run) return;
    const again = B.stamp !== null && got.stamp !== B.stamp; B.stamp = got.stamp; B.other = got.making; take(got.business); if (again && !B.on && got.business && !got.making) news();
  } catch (e) { console.warn(e); }
}
function take(book) { const parts = B.book && JSON.stringify(B.book.parts); B.book = book; if (B.who && !(book && book.who.some(w => w.id === B.who))) B.who = ''; draw(); if (B.on && !B.touched) fit(false); ui(); if ((book && JSON.stringify(book.parts)) !== parts) H.redress(); Levels.mark(); }
/* somebody else has written them: another tab, or an agent through the tools */
function poll(stamp) { if (stamp !== undefined && !B.run && B.stamp !== null && stamp !== B.stamp) load(); else if (B.other && !B.run) load(); }
const news = () => H.toast(tr('What the product does has been written: {0}.', count(B.book.cases.length, 'case')), '', 7000, null, { text: tr('Show it'), run: () => show() });

/* a model writes them, or changes them after a remark. Each thing is on the sheet as soon as it is whole */
async function write({ remark = '', again = false } = {}) {
  if (B.run || !await H.planOk()) return;
  const stop = B.run = new AbortController(), was = B.book, same = was && was.lang === Words.lang; B.see = ''; B.pop = false; B.touched = false; B.fresh = new Set();
  let book = was && same && !again ? JSON.parse(JSON.stringify(was)) : { lang: Words.lang, title: '', kick: '', for: '', who: [], areas: [], cases: [], parts: {}, untold: [], count: {} }, timer = 0, end = null;
  const later = () => { if (!timer) timer = setTimeout(() => { timer = 0; B.book = book; draw(); if (B.on && !B.touched) fit(); ui(); }, 260); };
  const put = (kind, item) => {
    if (kind === 'app') Object.assign(book, item); else if (kind === 'part') book.parts[item.id] = item; else if (kind === 'gone') for (const k of ['who', 'areas', 'cases']) book[k] = book[k].filter(x => !item.ids.includes(x.id));
    else { const row = book[{ who: 'who', area: 'areas', case: 'cases' }[kind]], at = row.findIndex(x => x.id === item.id); if (at < 0) row.push(item); else row[at] = item; if (kind === 'case') B.fresh.add(item.id); }
    later();
  };
  if (!same || again) { B.book = null; draw(); } ui();
  try {
    const r = await fetch('api/business', { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: Words.lang, scope: H.scope(), remark, again, provider: H.provider(), tier: H.tier(), figures: Kit.shelf(), units: Levels.parts() }) });
    if (!r.ok || !r.body) throw new Error(((await r.json().catch(() => ({}))).error) || r.statusText);
    const reader = r.body.getReader(), dec = new TextDecoder(); let rest = '';
    for (;;) {
      const { done, value } = await reader.read(); rest += done ? '' : dec.decode(value, { stream: true });
      let n; while ((n = rest.indexOf('\n')) >= 0) {
        const line = rest.slice(0, n).trim(); rest = rest.slice(n + 1); if (!line) continue; const ev = JSON.parse(line);
        if (ev.error) throw new Error(ev.error); if (ev.see) { B.see = ev.see; ui(); } if (ev.add) put(ev.add, ev.item); if (ev.done || ev.stopped) end = ev;
      }
      if (done) break;
    }
    if (!end) throw new Error(tr('The connection broke off.'));
  } catch (e) { if (e.name !== 'AbortError') H.toast(H.said(e.message), 'error', 9000); }
  clearTimeout(timer); B.run = null; B.see = '';
  if (end && end.done) {
    if (end.stamp !== undefined) B.stamp = end.stamp; take(end.business);
    if (end.note === 'same') H.toast(tr('Nothing had to be changed.'), '', 5000); else if (end.note) H.toast(H.said(end.note), 'error', 9000); else if (!B.on) news();
  } else { B.book = null; B.stamp = null; take(was); await load(); }
}
function halt() { if (B.run) { const run = B.run; post('api/business/stop', { lang: Words.lang }).catch(() => {}); setTimeout(() => run.abort(), 1500); } }
async function undo() { try { const got = await (await post('api/business/back', { lang: Words.lang, scope: H.scope() })).json(); B.stamp = got.stamp; B.pop = false; take(got.business); } catch (e) { H.toast(e.message, 'error', 6000); } }

// ---------------------------------------------------------------------------------------------------------
// the sheet
const where = p => p.name.length > 46 ? H.short(p.name, 46) : p.name;
function row(x, i, part) {
  const p = x.places[0], goes = !!(p && p.t), way = part === 'steps' && x.way ? (x.way.how || 'none') : '';
  const tip = way === 'none' ? tr('No way in the code is seen from the steps before to this one.') : way === 'one' ? tr('Both begin at {0}', x.way.via[0]) : way === 'name' ? tr('Called in {0}', x.way.via[0]) : x.way && x.way.via && x.way.via.length > 1 ? tr('The way in the code: {0}', x.way.via.join(' → ')) : '';
  const foot = goes ? `<span class="bz-at">${esc(where(p))}</span><span class="bz-code" data-lines="${part === 'steps' ? 4 : 3}"></span>` : x.proof === 'none' ? `<span class="bz-at none">${esc(tr('The code does not show this.'))}</span>` : '';
  return `<li class="bz-row${part === 'steps' ? ' by-' + x.by : ''}${way ? ' w-' + way : ''}${x.change ? ' st-' + x.change : ''}${goes ? ' goes' : ''}" data-part="${part}" data-i="${i}"${tip ? ` title="${esc(tip)}"` : ''}><i>${part === 'steps' ? i + 1 : ''}</i><div${goes ? ` role="button" tabindex="0" aria-label="${esc(x.t)} ${esc(tr('Open the code: {0}', p.name))}"` : ''}><span class="bz-t">${esc(x.t)}</span>${foot}</div></li>`;
}
function card(c) {
  const list = (part, title) => (c[part].length ? `<section class="bz-${part}"><h4>${esc(tr(title))}</h4><ul>${c[part].map((x, i) => row(x, i, part)).join('')}</ul></section>` : ''), whos = c.who.map(w => B.book.who.find(x => x.id === w)).filter(Boolean).map(w => w.n);
  const next = c.next.map(caseOf).filter(Boolean), far = `<div class="bz-far" aria-hidden="true"><b style="--n:${Levels.bigName(c.n, W - 210, 3, 86, 44)}px">${H.split(c.n)}</b></div>`;
  const e = H.el('article', `bz-card${c.change ? ' st-' + c.change : ''}${B.fresh.has(c.id) ? ' new' : ''}`, `${far}<header><h3>${esc(c.n)}</h3>${c.change ? `<span class="chip st-${c.change}">${esc(tr(c.change))}</span>` : ''}${c.gain ? `<p class="bz-gain">${esc(c.gain)}</p>` : ''}${whos.length || c.start ? `<p class="bz-who">${whos.length ? `<b>${esc(whos.join(', '))}</b>` : ''}${whos.length && c.start ? ' · ' : ''}${esc(c.start)}</p>` : ''}</header>
    <div class="bz-body"><ol>${c.steps.map((x, i) => row(x, i, 'steps')).join('')}</ol><aside>${list('rules', 'What holds')}${list('fails', 'When it does not work')}</aside></div>
    ${c.end || next.length ? `<footer>${c.end ? `<p>${esc(c.end)}</p>` : ''}${next.length ? `<p class="bz-next">${esc(tr('Then'))} ${next.map(n => `<button type="button" data-go="${esc(n.id)}">${esc(n.n)}</button>`).join('')}</p>` : ''}</footer>` : ''}`);
  e.dataset.case = c.id; e.tabIndex = 0; e.setAttribute('role', 'group'); e.setAttribute('aria-label', `${c.n}. ${c.gain}`); return e;
}
/* cards in columns: each goes to the shortest one, and there are as many as make the area about as wide as a screen */
function columns(list, tall) {
  if (!list.length) return { w: PAD * 2 + W, h: HEAD + 130, at: [] };
  let best = null;
  for (let n = 1; n <= Math.min(5, list.length); n++) {
    const ends = Array(n).fill(0), at = list.map(c => { const i = ends.indexOf(Math.min(...ends)), y = ends[i]; ends[i] += tall.get(c.id) + GAP; return { id: c.id, x: PAD + i * (W + GAP), y: HEAD + y }; });
    const w = PAD * 2 + n * W + (n - 1) * GAP, h = HEAD + Math.max(...ends) - GAP + PAD, off = Math.abs(Math.log(w / h / 1.5)); if (!best || off < best.off) best = { w, h, at, off };
  }
  return best;
}
/* the areas in the width at which all of them together are the largest on this screen, each as high up as there is room, in their order */
function pack(areas) {
  const port = H.port(), pad = H.pad(), room = { w: Math.max(300, port.width - pad.left - pad.right), h: Math.max(240, port.height - pad.top - pad.bottom) }, widest = Math.max(...areas.map(a => a.w)), all = areas.reduce((s, a) => s + a.w + ROOM, -ROOM); let best = null;
  for (let t = 0; t <= 16; t++) {
    const limit = widest + (all - widest) * t / 16, put = [];
    for (const a of areas) {
      let spot = null; for (const x of [0, ...put.map(p => p.x + p.w + ROOM)]) { if (x && x + a.w > limit + 1) continue; const y = Math.max(0, ...put.filter(p => p.x < x + a.w + ROOM && x < p.x + p.w + ROOM).map(p => p.y + p.h + ROOM)); if (!spot || y < spot.y - 1 || Math.abs(y - spot.y) <= 1 && x < spot.x) spot = { x, y }; }
      put.push({ id: a.id, ...spot, w: a.w, h: a.h });
    }
    const w = Math.max(...put.map(p => p.x + p.w)), h = Math.max(...put.map(p => p.y + p.h)) + TOP, k = Math.min(room.w / w, room.h / h); if (!best || k > best.k + 1e-6) best = { put, w, h, k };
  }
  return best;
}
function draw() {
  const box = B.el.biz, b = B.book; box.innerHTML = ''; B.cards.clear(); B.areas.clear(); B.box.clear(); box.classList.toggle('empty', !b || !b.areas.length && !b.cases.length); if (box.classList.contains('empty')) { B.size = { w: 0, h: 0 }; return; }
  const print = H.collage(), still = H.still(), press = P(), areas = [...b.areas], tall = new Map(); for (const c of b.cases) if (!areas.some(a => a.id === c.area)) areas.push({ id: c.area, n: '', is: '', f: '' });
  const probe = H.el('div', 'bz-probe'); box.append(probe); for (const c of b.cases) { const e = card(c); probe.append(e); B.cards.set(c.id, e); } for (const [id, e] of B.cards) tall.set(id, e.offsetHeight);
  const laid = areas.map(a => ({ id: a.id, ...columns(b.cases.filter(c => c.area === a.id), tall) })), whole = pack(laid); B.size = { w: Math.max(whole.w, 1100), h: whole.h };
  whole.put.forEach((p, i) => { p.y += TOP; B.areas.set(p.id, p); for (const c of laid[i].at) B.box.set(c.id, { x: p.x + c.x, y: p.y + c.y, w: W, h: tall.get(c.id) }); });
  const svg = c => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('class', c); return e; }, sheets = svg('edges sheets px'), figs = svg('edges bz-figs'), ways = svg('edges sys-ways bz-ways'); let sheet = '', stand = '', line = '', moving = 0; const inks = new Map(), used = new Set();
  const figure = (name, x, y, size, color, cls, id) => { if (!print || !press || !name || !press.has(name)) return ''; const moves = !still && moving++ < 10; return `<g class="${cls}" data-f="${esc(id)}" style="transform-origin:${x}px ${y}px">${press.figure(name, x, y, size, { color, res: 1.6, frames: moves ? 8 : 1, dur: 2.6 + moving % 3 * .4 })}</g>`; };
  areas.forEach((a, i) => {
    const p = B.areas.get(a.id), ink = INKS[i % INKS.length], color = press ? press.INK[ink] : '';
    if (print) { const pid = 'bz' + color.slice(1), d = press.cut(press.box(p.x, p.y, p.w, p.h), press.hash(a.id), 1.6, 16); inks.set(pid, color); sheet += `<g data-area="${esc(a.id)}"><path d="${d}" fill="${press.C.sheet}"/><path d="${d}" fill="url(#${pid})" transform="translate(-9 -7)"/><path d="${d}" fill="none" stroke="${press.C.ink}" stroke-width="2"/></g>`; stand += figure(a.f, p.x + p.w - 104, p.y + 50, 176, press.INK[INKS[(i + 5) % INKS.length]], 'bz-afig', a.id); }
    const e = H.el('div', 'bz-area', `<b style="--n:${a.n ? Levels.bigName(a.n, p.w - 270, 1, 66, 34) : 40}px">${esc(a.n)}</b><p>${esc(a.is)}</p>`); Object.assign(e.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', height: p.h + 'px' }); e.dataset.area = a.id; box.append(e);
    b.cases.filter(c => c.area === a.id).forEach((c, n) => {
      const r = B.box.get(c.id); if (used.has(c.f)) return; used.add(c.f); stand += figure(c.f, r.x + r.w - 84, r.y + 72, 122, press ? press.INK[INKS[(i + 2 + n * 3) % INKS.length]] : '', 'bz-fig', c.id);
    });
  });
  for (const c of b.cases) if (c.change && print) { const r = B.box.get(c.id); sheet += `<path data-hot="${esc(c.id)}" d="M${r.x + r.w} ${r.y + 12}l11 3V${r.y + r.h + 11}H${r.x + 12}l-4 -11H${r.x + r.w}Z" fill="url(#bzxh)"/>`; }
  for (const c of b.cases) for (const n of c.next) if (B.box.has(n)) line += `<g class="way call" data-s="${esc(c.id)}" data-t="${esc(n)}"><path class="line" d="${Levels.route(B.box.get(c.id), B.box.get(n), 0, 0, 8).d}" style="stroke-width:4" marker-end="url(#bz-tip)"/></g>`;
  if (print && press) sheets.innerHTML = press.defs(1, press.INK.orange, press.INK.yellow).replace(/(id='|id="|url\(#)px(?=\w)/g, '$1bzx') + `<defs>${[...inks].map(([id, c]) => H.inkPattern(id, c)).join('')}</defs>` + sheet;
  ways.innerHTML = `<defs><marker id="bz-tip" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="26" markerHeight="26" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .6L10 5L0 9.4z" fill="var(--sys-line)"/></marker></defs>${line}`; figs.innerHTML = stand;
  const by = [['person', 'the person'], ['system', 'the program'], ['outside', 'something outside']].filter(([k]) => b.cases.some(c => c.steps.some(s => s.by === k)));
  box.insertAdjacentHTML('beforeend', `<div class="bz-top" style="width:${B.size.w}px"><h2>${esc(b.title || H.S.model.meta.repo)}</h2><p>${esc(b.kick)}${b.for ? ` <em>${esc(b.for)}</em>` : ''}</p><p class="bz-key">${by.map(([k, t]) => `<span class="by-${k}"><i></i>${esc(tr(t))}</span>`).join('')}</p></div>`);
  box.prepend(sheets); for (const [id, e] of B.cards) { const r = B.box.get(id); Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', height: r.h + 'px' }); box.append(e); } probe.remove(); box.append(figs, ways);
  if (b.untold && b.untold.length) {
    const e = H.el('aside', 'bz-untold', `<h4>${esc(tr('Ways into the program that no use case speaks of'))}</h4><p>${b.untold.map((u, i) => `<button type="button" data-u="${i}" title="${esc(u.route)}">${esc(u.n)}</button>`).join('')}${H.server ? `<button type="button" class="k" data-b="untold">${esc(tr('Describe them too'))}</button>` : ''}</p>`);
    Object.assign(e.style, { top: B.size.h + 70 + 'px', width: B.size.w + 'px' }); box.append(e); B.size.h += 70 + e.offsetHeight;
  }
  filter(); apply();
}
/* only what one kind of person does stays bright */
function filter() { for (const c of (B.book && B.book.cases) || []) { const off = !!B.who && !c.who.includes(B.who); B.cards.get(c.id).classList.toggle('off', off); B.el.biz.querySelectorAll(`[data-f="${CSS.escape(c.id)}"], [data-hot="${CSS.escape(c.id)}"]`).forEach(e => e.classList.toggle('off', off)); } }
function near(id) {
  const box = B.el.biz, mates = new Set([id]); box.classList.toggle('pointing', !!id && box.querySelector(`.bz-ways [data-s="${CSS.escape(id || '')}"], .bz-ways [data-t="${CSS.escape(id || '')}"]`) !== null);
  box.querySelectorAll('.bz-ways [data-s]').forEach(e => { const hl = !!id && (e.dataset.s === id || e.dataset.t === id); e.classList.toggle('hl', hl); if (hl) mates.add(e.dataset.s).add(e.dataset.t); }); for (const [c, e] of B.cards) e.classList.toggle('mate', mates.has(c));
}
/* the lines of code under the steps that are on the screen */
function peek() {
  if (!B.on || B.tf.k < FAR) return; const port = H.port(), { x, y, k } = B.tf;
  for (const [id, r] of B.box) {
    const e = B.cards.get(id); if (e.peeked || r.x * k + x > port.width || r.y * k + y > port.height || (r.x + r.w) * k + x < 0 || (r.y + r.h) * k + y < 0) continue; e.peeked = true; const c = caseOf(id);
    e.querySelectorAll('.bz-code').forEach(s => { const li = s.closest('.bz-row'), claim = c[li.dataset.part][+li.dataset.i]; s.innerHTML = H.code(claim.places[0], +s.dataset.lines, claim.proof === 'line').map(l => `<span${l.st ? ` class="${l.st}"` : ''}>${l.html}</span>`).join(''); });
  }
}

// ---------------------------------------------------------------------------------------------------------
// the camera, and the ways up and down
const turn = ({ x, y, k }) => { B.el.biz.style.transform = `translate(${x}px,${y}px) scale(${k})`; };
function apply() { const { k } = B.tf; turn(B.tf); B.el.biz.classList.toggle('far', k < FAR); B.el.biz.classList.toggle('near', k >= CODE); B.el.biz.style.setProperty('--k', k.toFixed(3)); if (B.on) H.moved(); clearTimeout(B.soon); B.soon = setTimeout(peek, 60); }
const frame = (r, most) => H.frameFor(r, { ...H.pad(), top: H.pad().top + 44 }, most), all = () => frame({ x: -20, y: 0, w: B.size.w + 40, h: Math.max(1, B.size.h) }, 1.05);
const mix = (a, b, e) => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e });
function move(to, ms = 460) { const my = ++B.flying; if (H.still() || !ms) { B.tf = to; apply(); return Promise.resolve(); } const from = { ...B.tf }; return H.run(ms, e => { if (my === B.flying) { B.tf = mix(from, to, e); apply(); } }); }
function fit(smooth = true) { if (!B.size.w) return Promise.resolve(); const to = all(); B.fitK = to.k; return move(to, smooth ? 420 : 0); }
const goCase = id => { const r = B.box.get(id); if (!r) return Promise.resolve(); B.touched = true; return move(frame(r, 1.25)); };
const goArea = id => { const r = B.areas.get(id); if (!r) return Promise.resolve(); B.touched = true; return move(frame(r, 1)); };
function stage(on) { B.on = on; if (!on) near(B.at = ''); B.el.biz.classList.toggle('away', !on); document.body.classList.toggle('at-biz', on); B.el.biz.style.opacity = ''; ui(); }
/* leave at once, for something that brings its own camera */
function off() { if (!B.on) return; B.flying++; stage(false); Levels.land(false); }
/* up to this level. From a place that a step speaks of the camera goes back through that step; from anywhere else the sheet comes forward */
async function show(id = '') {
  if (H.embed) return; if (H.view() !== 'map') H.setView('map'); H.leave();
  if (B.on) { if (id) await goCase(id); else await fit(); return; }
  const from = B.back || stepOf(H.S.sel); B.back = null; if (id && !(from && from.id === id)) { rise(all()); if (caseOf(id)) await goCase(id); return; }
  if (from && caseOf(from.id) && !Levels.on) return out(from); rise(all()); if (id) await goCase(id);
}
function rise(to) {
  const sys = Levels.on, other = sys ? B.el.sys : B.el.world; B.touched = false; B.fitK = to.k; B.tf = to; stage(true); Levels.hide(); apply(); if (H.still()) return;
  B.el.biz.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); other.animate([{ opacity: .7, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], { duration: 260 });
}
/* down to the parts of the project */
function down() { stage(false); Levels.open(); if (!H.still()) { B.el.sys.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); B.el.biz.animate([{ opacity: 1, visibility: 'visible' }, { opacity: 0, visibility: 'visible' }], { duration: 240 }); } }
const rectOf = e => { let x = 0, y = 0; for (let n = e; n && n !== B.el.biz; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w: e.offsetWidth, h: e.offsetHeight }; };
const rowOf = (id, part, i) => { const c = B.cards.get(id); return c && c.querySelector(`.bz-row[data-part="${part}"][data-i="${i}"]`); };
/* through a step into the code: the step grows until it is the member that carries it out */
async function into(id, part, i, { inspect = true, k = 2.2 } = {}) {
  const c = caseOf(id), claim = c && c[part][i], p = claim && claim.places[0], li = rowOf(id, part, i); if (!p || !p.t || !li) return;
  if (!H.S.boxes.size) await window.Archlens.laid; const before = { ...B.tf }, sheet = rectOf(li), wide = window.innerWidth > 900; B.flying++;
  if (!await land(p, sheet, { inspect: inspect && wide, k })) return; B.back = { id, part, i, tf: before }; Levels.moved();
}
async function land(p, sheet, { inspect, k }) {
  if (!H.S.ix.types.has(p.t)) { H.toast(tr('The map does not show this place.'), '', 5000); return false; }
  await H.ensureVisible([p.t]); const box = H.S.boxes.get(p.t); if (!box) { H.toast(tr('The map does not show this place.'), '', 5000); return false; }
  if (p.m) H.selectMember(p.m, { inspect }); else H.select(p.t, { inspect });
  const row = H.rowRect(p), port = H.port(), to = { k, x: port.width / 2 - (box.x + box.w / 2) * k, y: port.height * .46 - (row.y + row.h / 2) * k };
  if (box.w * k > port.width - 60) { to.k = Math.max(1, (port.width - 60) / box.w); to.x = port.width / 2 - (box.x + box.w / 2) * to.k; to.y = port.height * .46 - (row.y + row.h / 2) * to.k; }
  if (H.still()) { stage(false); Levels.land(false); H.S.tf = to; H.apply(); return true; }
  H.S.tf = Levels.asWorld(B.tf, row, sheet); B.el.biz.classList.add('leaving'); stage(false); B.el.biz.classList.remove('away'); Levels.land(false); document.body.classList.add('flying');
  await H.animate(to, 900, e => { turn(Levels.asSystem(H.S.tf, row, sheet)); veil(clamp((e - .1) / .5, 0, 1)); });
  document.body.classList.remove('flying'); B.el.biz.classList.remove('leaving'); B.el.biz.style.opacity = B.el.world.style.opacity = ''; B.el.biz.classList.toggle('away', !B.on); return true;
}
const veil = e => { B.el.biz.style.opacity = 1 - e; B.el.world.style.opacity = e; };
/* and back out of the code into the step */
async function out(from) {
  const li = rowOf(from.id, from.part, from.i), p = caseOf(from.id)[from.part][from.i].places[0], box = p && H.S.boxes.get(p.t); if (!li || !box || H.still()) { rise(all()); B.touched = true; if (from.tf) return move(from.tf, 0); return goCase(from.id); }
  const row = H.rowRect(p), sheet = rectOf(li), to = from.tf || frame(B.box.get(from.id), 1.25); B.fitK = all().k; B.touched = true;
  B.tf = Levels.asSystem(H.S.tf, row, sheet); turn(B.tf); B.el.biz.classList.remove('away', 'far'); B.el.biz.classList.add('leaving'); document.body.classList.add('flying'); H.clear();
  await H.animate(Levels.asWorld(to, row, sheet), 900, e => { turn(Levels.asSystem(H.S.tf, row, sheet)); veil(1 - clamp((e - .25) / .5, 0, 1)); });
  document.body.classList.remove('flying'); B.el.biz.classList.remove('leaving'); B.el.world.style.opacity = ''; B.tf = to; stage(true); Levels.hide(); apply(); li.classList.add('was'); setTimeout(() => li.classList.remove('was'), 1600);
}
/* the case in the middle of the screen, and the claim nearest to a point */
function middle() { const port = H.port(), x = (port.width / 2 - B.tf.x) / B.tf.k, y = (port.height / 2 - B.tf.y) / B.tf.k, off = r => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)), pick = m => [...m].map(([id, r]) => [id, off(r)]).sort((a, b) => a[1] - b[1])[0] || ['', Infinity]; return { area: pick(B.areas), card: pick(B.box) }; }
function nearest(x, y) {
  let best = null; for (const [id, r] of B.box) { if (x < r.x - 60 || x > r.x + r.w + 60 || y < r.y - 60 || y > r.y + r.h + 60) continue; for (const li of B.cards.get(id).querySelectorAll('.bz-row.goes')) { const q = rectOf(li), d = Math.hypot(Math.max(q.x - x, 0, x - q.x - q.w), Math.max(q.y - y, 0, y - q.y - q.h)); if (!best || d < best.d) best = { d, id, part: li.dataset.part, i: +li.dataset.i }; } }
  return best;
}
/* one of the levels of the code was asked for: the step in the middle leads there */
async function go(n) {
  if (n === 0) return Levels.many ? down() : (off(), H.fit()); const port = H.port(), at = nearest((port.width / 2 - B.tf.x) / B.tf.k, (port.height / 2 - B.tf.y) / B.tf.k) || firstPlace(); if (!at) { off(); return Levels.go(n); }
  await into(at.id, at.part, at.i, { inspect: false, k: n === 1 ? Levels.PARTS * .95 : n === 2 ? 1 : 2.5 });
}
function firstPlace() { const near = middle().card[0], c = caseOf(near) || (has() && B.book.cases[0]), hit = c && claims(c).find(({ x }) => x.places[0] && x.places[0].t); return hit && { id: c.id, part: hit.part, i: hit.i }; }
function wheel(from) {
  B.touched = true; if (!from.in || B.tf.k < IN) return false; const hit = nearest((from.x - B.tf.x) / B.tf.k, (from.y - B.tf.y) / B.tf.k); if (!hit || hit.d > 220) return false; into(hit.id, hit.part, hit.i, { inspect: false }); return true;
}

// ---------------------------------------------------------------------------------------------------------
// what the rest of the page asks: which cases a place belongs to, and what a model has said about a part of the project
function casesOf(tid, mid = '') { return !has() ? [] : B.book.cases.filter(c => claims(c).some(({ x }) => x.places.some(p => p.t === tid && (!mid || p.m === mid || !p.m)))); }
function stepOf({ type, member }) {
  if (!type || !has()) return null; let loose = null;
  for (const c of B.book.cases) for (const { part, i, x } of claims(c)) { const p = x.places[0]; if (!p || p.t !== type) continue; if (member && p.m === member) return { id: c.id, part, i }; if (!loose && (!member || !p.m)) loose = { id: c.id, part, i }; } return loose;
}
const partOf = u => { const all = (B.book && B.book.parts) || {}; return all[u.id] || !u.home && u.modules.length === 1 && all[u.modules[0]] || null; };
function crumbs() {
  const items = [['up', H.S.model.meta.repo, ''], ['b', tr('What it does'), '']]; if (!has() || B.tf.k < Math.max(FAR * .8, B.fitK * 1.25)) return items; const at = middle(), c = at.card[1] < 40 && caseOf(at.card[0]), a = B.book.areas.find(x => x.id === (c ? c.area : at.area[0]));
  if (a && a.n) items.push(['ba', a.n, a.id]); if (c && B.tf.k >= FAR) items.push(['bc', H.short(c.n, 40), c.id]); return items;
}

// ---------------------------------------------------------------------------------------------------------
// what stands over the sheet: who does it, how it is changed with words, and the invitation while there is nothing yet
const busy = () => !!(B.run || B.other);
function ui() {
  const box = B.el.ui; box.hidden = !B.on; if (!B.on) return;
  const b = B.book, typed = [...box.querySelectorAll('textarea')].map(t => [t.name, t.value]), held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.name : '';
  const work = busy() ? `<span class="bz-busy" role="status"><span class="spinner"></span><span>${esc(B.see ? tr('Reading: {0}', H.short(B.see, 48)) : tr(b && b.cases.length ? 'Writing: {0}' : 'Reading the code and thinking about who uses this…', b ? count(b.cases.length, 'case') : ''))}</span>${B.run ? `<button type="button" class="pill sm" data-b="stop">${esc(tr('Stop'))}</button>` : ''}</span>` : '';
  const whos = b && b.who.filter(w => b.cases.some(c => c.who.includes(w.id))), chips = whos && whos.length > 1 ? `<div class="bz-whos" role="group" aria-label="${esc(tr('Who does it'))}">${whos.map(w => `<button type="button" class="pill sm" data-who="${esc(w.id)}" aria-pressed="${B.who === w.id}" title="${esc(w.is)}">${esc(w.n)}</button>`).join('')}</div>` : '';
  if (!has() && !busy()) {
    box.innerHTML = `<div class="bz-none shown">${H.collage() && P() ? `<svg viewBox="-90 -90 180 180" width="150" height="150" aria-hidden="true">${P().figure('signpost', 0, 0, 170, { color: P().INK.orange, res: 1.5, frames: H.still() ? 1 : 8 })}</svg>` : ''}<h2>${esc(tr('What does this program do for people?'))}</h2><p>${esc(tr('A model reads the code and describes it from the side of the people who use it: who comes, what for, what happens step by step and what is not allowed. Each step leads into the code that carries it out.'))}</p>
      ${H.server ? `<form><textarea name="remark" class="line" rows="1" maxlength="2000" placeholder="${esc(tr('What should it know? e.g. customers are called guests'))}" aria-label="${esc(tr('What should it know? e.g. customers are called guests'))}"></textarea><button class="pill k">${esc(tr('Describe it'))}</button></form><small>${esc(tr('It takes a minute or two and uses your plan.'))}</small>` : ''}</div>`;
  } else {
    const n = b && b.count || {}, old = n.none ? `<button type="button" class="pill sm bz-old" data-b="old" title="${esc(tr('The code does not show these sentences. It may have changed since they were written.'))}">${esc(tr('Not in the code: {0}', n.none))}</button>` : '';
    box.innerHTML = `<div class="bz-bar">${work}${chips}${busy() ? '' : old}${H.server && !busy() ? `<button type="button" class="pill sm k" data-b="pop" aria-expanded="${B.pop}">${esc(tr('Change it with words'))}</button>` : ''}</div>${B.pop && !busy() ? `<form class="pop bz-pop"><h3>${esc(tr('What should be different?'))}</h3>
      <textarea name="remark" class="line" rows="3" maxlength="2000" placeholder="${esc(tr('e.g. Join the two cases about payments. Refunds are missing.'))}" aria-label="${esc(tr('What should be different?'))}"></textarea><div class="row acts"><button class="pill sm k">${esc(tr('Change'))}</button><button type="button" class="pill sm" data-b="fresh">${esc(tr('Compare with the code again'))}</button><button type="button" class="pill sm" data-b="again">${esc(tr('Write it anew'))}</button>${b.undo ? `<button type="button" class="pill sm" data-b="undo">${esc(tr('Back to the one before'))}</button>` : ''}</div>
      <hr><h3>${esc(tr('What always holds'))}</h3><small>${esc(tr('The model gets these words every time. Empty means: it decides by itself.'))}</small><textarea name="guide" class="line" rows="3" maxlength="2000" placeholder="${esc(tr('e.g. Customers are called guests. Leave out the screens of the administrators.'))}" aria-label="${esc(tr('What always holds'))}">${esc(H.guide())}</textarea>
      <p class="keys">${esc(tr('{0} in {1}. Sentences about the code: {2}. Proved by a line: {3}, by a place: {4}, not found: {5}.', count(b.cases.length, 'case'), count(b.areas.length, 'area'), n.all || 0, n.line || 0, n.place || 0, n.none || 0))}</p></form>` : ''}`;
  }
  for (const [name, value] of typed) { const t = box.querySelector(`textarea[name="${name}"]`); if (t && value) { t.value = value; if (held === name) t.focus(); } }
}
function wire() {
  const { biz, ui: over } = B.el;
  const claimAt = t => { const li = t.closest('.bz-row.goes'), c = li && li.closest('.bz-card'); return li && t.closest('[role=button]') ? [c.dataset.case, li.dataset.part, +li.dataset.i] : null; };
  biz.addEventListener('click', ev => {
    ev.stopPropagation(); const t = ev.target, b = t.closest('button'); if (b && b.dataset.go) { goCase(b.dataset.go); return; } if (b && b.dataset.u) { const u = B.book.untold[+b.dataset.u]; land({ t: u.t, m: u.m }, rectOf(b), { inspect: window.innerWidth > 900, k: 1.6 }); return; } if (b && b.dataset.b === 'untold') { write({ remark: 'Describe these ways into the program too, as cases of their own or as steps of cases where they belong: ' + B.book.untold.map(u => `${u.n} (${u.route})`).join('; ') }); return; }
    const c = t.closest('.bz-card'); if (!c) { const a = t.closest('.bz-area'); if (a) goArea(a.dataset.area); return; } const hit = B.tf.k >= FAR && claimAt(t); if (hit) into(...hit); else goCase(c.dataset.case);
  });
  biz.addEventListener('keydown', ev => { if (ev.key !== 'Enter' && ev.key !== ' ' || ev.target.closest('button')) return; const c = ev.target.closest('.bz-card'), hit = claimAt(ev.target); if (!c) return; ev.preventDefault(); ev.stopPropagation(); if (hit) into(...hit); else goCase(c.dataset.case); });
  biz.addEventListener('pointerover', ev => { const c = ev.target.closest('.bz-card'), id = c ? c.dataset.case : ''; if (id !== B.at) near(B.at = id); });
  biz.addEventListener('focusin', ev => { const c = ev.target.closest('.bz-card'); if (c && ev.target.matches(':focus-visible')) { const r = B.box.get(c.dataset.case), { x, y, k } = B.tf, port = H.port(); if (r.x * k + x < 0 || r.y * k + y < 0 || (r.x + r.w) * k + x > port.width || (r.y + Math.min(r.h, 200)) * k + y > port.height) goCase(c.dataset.case); } B.el.biz.parentNode.scrollTo(0, 0); });
  over.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return; const { who, b: what } = b.dataset; if (who) { B.who = B.who === who ? '' : who; filter(); ui(); const own = B.who ? [...B.box].filter(([id]) => caseOf(id).who.includes(who)).map(x => x[1]) : null; move(own ? frame(H.union(own), 1) : all()); }
    else if (what === 'pop') { B.pop = !B.pop; ui(); const t = over.querySelector('textarea'); if (t) t.focus(); } else if (what === 'stop') halt(); else if (what === 'undo') undo(); else if (what === 'again') write({ again: true, remark: over.querySelector('[name=remark]').value.trim() }); else if (what === 'fresh') write();
    else if (what === 'old') { const list = [...biz.querySelectorAll('.bz-at.none')], e = list[B.old = ((B.old ?? -1) + 1) % list.length], c = e && e.closest('.bz-card'); if (c) goCase(c.dataset.case).then(() => { const li = e.closest('.bz-row'); li.classList.add('was'); setTimeout(() => li.classList.remove('was'), 1800); }); }
  });
  over.addEventListener('submit', ev => { ev.preventDefault(); const remark = over.querySelector('[name=remark]').value.trim(); if (B.pop && !remark) { over.querySelector('[name=remark]').focus(); return; } over.querySelector('[name=remark]').value = ''; write({ remark }); });
  over.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey && ev.target.name === 'remark') { ev.preventDefault(); ev.target.form.requestSubmit(); } else if (ev.key === 'Escape' && B.pop) { ev.preventDefault(); ev.stopPropagation(); B.pop = false; ui(); } });
  over.addEventListener('change', ev => { if (ev.target.name === 'guide') H.setGuide(ev.target.value.trim()); });
}
function mount(host) { H = host; const $ = s => document.querySelector(s); B.el = { biz: $('#biz'), ui: $('#bizui'), sys: $('#sys'), world: $('#world') }; wire(); Words.changed(() => { if (H.S.model) { B.stamp = null; return load(); } }); }
return { mount, load, poll, show, down, off, go, fit, apply, wheel, write, goCase, goArea, casesOf, partOf, crumbs, redraw: () => { draw(); if (B.on) fit(false); ui(); }, resized: () => { if (B.on) { if (B.touched) apply(); else fit(false); } }, forget: () => { B.back = null; }, touched: () => { B.touched = true; },
  back: () => (B.back ? { name: caseOf(B.back.id) ? caseOf(B.back.id).n : '' } : null), get on() { return B.on; }, get has() { return has(); }, get can() { return !H.embed && (H.server || has()); }, get tf() { return B.tf; }, get state() { return B; } };
})();
