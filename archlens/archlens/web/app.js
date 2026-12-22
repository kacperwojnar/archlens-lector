/* archlens viewer: architecture map, change overlay, inspector with code and diffs, call-flow view. */
(() => {
'use strict';

// ---------------------------------------------------------------------------------------------------------
// helpers
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const short = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');
const simple = name => (name || '').split('.').pop();
const SVGNS = 'http://www.w3.org/2000/svg';
const SERVER = window.ARCHLENS_SERVER || null;
const elk = new ELK();
const STATUS = ['added', 'modified', 'removed'];
const KIND_LETTER = { class: 'C', interface: 'I', record: 'R', struct: 'S', enum: 'E', module: 'M', program: 'P', type: 'T', delegate: 'D', trait: 'T' };
const MEMBER_ICON = { method: 'm', function: 'ƒ', ctor: 'c', property: 'p', field: 'f', event: 'e', enum: '•', main: '▶', component: '◇', operator: 'o', indexer: '[]', endpoint: '' };
const MEMBER_ORDER = { main: 0, endpoint: 1, ctor: 2, component: 3, method: 4, function: 4, operator: 5, indexer: 6, property: 7, event: 8, field: 9, enum: 10 };
const MODULE_COLOR = { dotnet: 'var(--k-dotnet)', node: 'var(--k-node)', python: 'var(--k-python)', go: 'var(--k-go)', java: 'var(--k-java)', rust: 'var(--k-rust)', folder: 'var(--k-folder)' };
const STEREO_LABEL = { endpoints: 'api', consumer: 'consumer', saga: 'saga', db: 'database', test: 'test', entry: 'entry point', message: 'message',
  ui: 'ui', service: 'service', config: 'config', worker: 'worker', repository: 'repository', controller: 'controller', exception: 'exception',
  extensions: 'extensions', middleware: 'middleware' };
const SMALL_KINDS = new Set(['record', 'enum', 'type', 'struct', 'delegate', 'interface']);
let FONT = getComputedStyle(document.documentElement).getPropertyValue('--font');
let MONO = getComputedStyle(document.documentElement).getPropertyValue('--mono');
const measureCtx = document.createElement('canvas').getContext('2d');
function textWidth(text, font) { measureCtx.font = font; return measureCtx.measureText(text).width; }

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function toast(msg, kind = '', ms = 3500, link = null) {
  const t = $('#toast');
  t.textContent = msg;
  if (link) { const a = document.createElement('a'); a.href = link.url; a.target = 'lector'; a.textContent = link.text; t.append(' ', a); }
  t.className = 'toast ' + kind; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function busy(on, text = 'Laying out…') { $('#busy').hidden = !on; $('#busyText').textContent = text; }
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------------------------------------------------
// state
const S = {
  model: null, ix: null,
  collapsed: new Set(),
  opts: { notes: false, findings: false, focus: false, impact: true, tests: false, small: true, members: 'all', dir: 'RIGHT',
          edges: { inherits: true, implements: true, calls: true, message: true, uses: false } },
  groupFocus: null, storyStep: null,
  sel: { type: null, member: null, module: null },
  view: 'map',
  boxes: new Map(), bounds: null, dom: { cards: new Map(), rows: new Map(), edges: [], labels: [] },
  tf: { x: 40, y: 40, k: 1 },
  flow: { roots: [], depth: 3, callers: true, messages: true, external: false, tf: { x: 40, y: 40, k: 1 }, boxes: new Map() },
  layoutSeq: 0, scope: null, stamp: null, expanded: new Set(), codeMode: new Map(),
};
try { Object.assign(S.opts, JSON.parse(localStorage.getItem('archlens.opts') || '{}')); } catch (_) { /* no storage */ }
const saveOpts = () => { try { localStorage.setItem('archlens.opts', JSON.stringify(S.opts)); } catch (_) { /* ignore */ } };
if (S.opts.notesRev !== 2) {
  S.opts.notes = false;
  S.opts.findings = false;
  S.opts.notesRev = 2;
  saveOpts();
}

// ---------------------------------------------------------------------------------------------------------
// index
function buildIndex(model) {
  const ix = {
    types: new Map(), members: new Map(), modules: new Map(), typeMembers: new Map(), out: new Map(), in: new Map(),
    callers: new Map(), derived: new Map(), msgPub: new Map(), msgCons: new Map(), lines: new Map(), baseLines: new Map(),
    impacted: new Set(), impactedMembers: new Set(), changedTypes: new Set(), hasChanges: false,
  };
  for (const m of model.modules) ix.modules.set(m.id, m);
  for (const t of model.types) { ix.types.set(t.id, t); ix.typeMembers.set(t.id, []); ix.out.set(t.id, []); ix.in.set(t.id, []); }
  for (const m of model.members) {
    ix.members.set(m.id, m);
    const list = ix.typeMembers.get(m.t);
    if (list) list.push(m);
  }
  for (const [tid, list] of ix.typeMembers) {
    const t = ix.types.get(tid);
    const order = new Map(t.members.map((id, i) => [id, i]));
    list.sort((a, b) => (MEMBER_ORDER[a.kind] ?? 20) - (MEMBER_ORDER[b.kind] ?? 20) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }
  for (const e of model.edges) {
    if (!ix.types.has(e.s) || !ix.types.has(e.t)) continue;
    ix.out.get(e.s).push(e); ix.in.get(e.t).push(e);
  }
  for (const t of model.types) {
    for (const [, id] of t.bases || []) if (id) { if (!ix.derived.has(id)) ix.derived.set(id, []); ix.derived.get(id).push(t.id); }
    for (const [name] of t.consumes || []) { if (!ix.msgCons.has(name)) ix.msgCons.set(name, []); ix.msgCons.get(name).push(t.id); }
  }
  for (const m of model.members) {
    for (const c of m.calls || []) {
      if (!c[4]) continue;
      if (!ix.callers.has(c[4])) ix.callers.set(c[4], []);
      ix.callers.get(c[4]).push({ from: m.id, line: c[2] });
    }
    for (const [name] of m.pub || []) { if (!ix.msgPub.has(name)) ix.msgPub.set(name, []); ix.msgPub.get(name).push(m.id); }
  }
  for (const t of model.types) if (t.status) ix.changedTypes.add(t.id);
  ix.hasChanges = ix.changedTypes.size > 0;
  // impact: unchanged code that depends on, derives from or calls something that changed
  for (const tid of ix.changedTypes) {
    for (const e of ix.in.get(tid) || []) {
      if (!ix.types.get(e.s).status && e.k.some(k => k !== 'message')) ix.impacted.add(e.s);
    }
  }
  for (const m of model.members) {
    if (!m.status) continue;
    for (const c of ix.callers.get(m.id) || []) {
      const caller = ix.members.get(c.from);
      if (caller && !caller.status) ix.impactedMembers.add(caller.id);
    }
  }
  return ix;
}
function linesOf(file, base = false) {
  const store = base ? S.ix.baseLines : S.ix.lines;
  if (!store.has(file)) {
    const text = (base ? S.model.baseText : S.model.text)[file];
    store.set(file, text == null ? null : text.split('\n'));
  }
  return store.get(file);
}
const typeStatus = t => t.status || (S.opts.impact && S.ix.impacted.has(t.id) ? 'impacted' : null);
const memberStatus = m => m.status || (S.opts.impact && S.ix.impactedMembers.has(m.id) ? 'impacted' : null);
const isTestType = t => (S.ix.modules.get(t.module) || {}).test || (t.stereo || []).includes('test');
function isSmall(t) {
  if (t.synthetic) return false;
  const ms = S.ix.typeMembers.get(t.id) || [];
  const hasCode = ms.some(m => ['method', 'function', 'ctor', 'endpoint', 'component', 'main'].includes(m.kind) && m.kind !== 'ctor' || (m.kind === 'ctor' && !(m.mods || []).includes('primary')));
  return !hasCode && (SMALL_KINDS.has(t.kind) || t.kind === 'class');
}

// ---------------------------------------------------------------------------------------------------------
// visibility and grouping
function visibleTypes() {
  const ix = S.ix, out = new Set();
  const changedModules = new Set([...ix.changedTypes].map(id => ix.types.get(id).module));
  for (const t of S.model.types) {
    const mod = ix.modules.get(t.module);
    if (!mod) continue;
    if (isTestType(t) && !S.opts.tests && !(t.status && mod.test)) {
      if (!(mod.test && changedModules.has(mod.id) && S.opts.focus)) continue;
    }
    if (!S.opts.small && isSmall(t) && !t.status) continue;
    out.add(t.id);
  }
  if (S.groupFocus && ix.hasChanges) {
    const keep = new Set();
    for (const id of groupTypeIds(S.groupFocus)) if (out.has(id) || ix.types.has(id)) keep.add(id);
    for (const id of [...keep]) {
      for (const e of [...(ix.out.get(id) || []), ...(ix.in.get(id) || [])]) {
        const other = e.s === id ? e.t : e.s;
        if (out.has(other)) keep.add(other);
      }
    }
    return keep.size ? keep : out;
  }
  if (S.opts.focus && ix.hasChanges) {
    const keep = new Set();
    for (const id of out) {
      const t = ix.types.get(id);
      if (t.status || ix.impacted.has(id)) keep.add(id);
    }
    for (const id of [...keep]) {
      const t = ix.types.get(id);
      if (!t.status) continue;
      for (const e of [...ix.out.get(id), ...ix.in.get(id)]) {
        if (!e.k.some(k => S.opts.edges[k])) continue;
        const other = e.s === id ? e.t : e.s;
        if (out.has(other)) keep.add(other);
      }
    }
    return keep;
  }
  return out;
}
function groupKey(t) {
  const mod = S.ix.modules.get(t.module);
  if (t.lang === 'csharp' || t.lang === 'java') {
    const ns = t.ns || '';
    if (!ns) return '(global)';
    return ns;
  }
  const dir = t.file.includes('/') ? t.file.slice(0, t.file.lastIndexOf('/')) : '';
  let rel = mod && mod.path && (dir === mod.path || dir.startsWith(mod.path + '/')) ? dir.slice(mod.path.length).replace(/^\//, '') : dir;
  return rel || '.';
}
function groupLabel(key, mod) {
  if (mod && key.startsWith(mod.name + '.')) return '…' + key.slice(mod.name.length);
  return key;
}

// ---------------------------------------------------------------------------------------------------------
// card geometry
const MAX_ROWS = 18;
function cardRows(t) {
  const all = S.ix.typeMembers.get(t.id) || [];
  if (S.opts.members === 'none') return { rows: [], more: 0 };
  let list = S.opts.members === 'changed' ? all.filter(m => m.status) : all;
  if (list.length > MAX_ROWS) {
    const keep = list.filter(m => m.status || m.kind === 'endpoint');
    const rest = list.filter(m => !keep.includes(m));
    const room = Math.max(0, MAX_ROWS - 1 - keep.length);
    const shown = new Set([...keep.slice(0, MAX_ROWS - 1), ...rest.slice(0, room)]);
    const rows = list.filter(m => shown.has(m));
    return { rows, more: list.length - rows.length };
  }
  return { rows: list, more: 0 };
}
function rowLabel(m) {
  if (m.kind === 'endpoint') return { name: (m.ep[0] || ['', m.name])[1] || m.name, detail: '', verb: (m.ep[0] || [m.name.split(' ')[0]])[0] };
  if (m.kind === 'main') return { name: m.name, detail: '' };
  if (['method', 'function', 'ctor', 'component', 'operator', 'indexer'].includes(m.kind)) {
    const ps = (m.params || []).map(p => p[1]).filter(Boolean);
    const verb = (m.ep && m.ep[0]) ? m.ep[0][0] : null;
    return { name: m.kind === 'ctor' ? 'ctor' : m.name, detail: '(' + short(ps.join(', '), 34) + ')' + (m.ret && m.kind !== 'ctor' ? ' → ' + short(m.ret, 22) : ''), verb };
  }
  if (m.vtype) return { name: m.name, detail: ': ' + short(m.vtype, 28) };
  return { name: m.name, detail: '' };
}
function cardSub(t) {
  const parts = (t.stereo || []).filter(s => s !== 'test' || true).map(s => STEREO_LABEL[s] || s);
  return parts;
}
function cardSize(t) {
  const { rows, more } = cardRows(t);
  const sub = cardSub(t).length > 0 || t.kind !== 'class';
  const G = geo(), fig = collage() ? cardFigure(t) : null;
  let w = textWidth(t.synthetic ? t.name : simple(t.name) + (t.outer ? '' : ''), G.name()) + G.nameRoom + (fig ? 40 : 0);
  for (const m of rows) {
    const r = rowLabel(m);
    w = Math.max(w, textWidth(r.name, G.member()) + textWidth(r.detail, G.detail()) + (r.verb ? 44 : 0) + G.rowRoom);
  }
  w = clamp(Math.ceil(w), 170, G.maxCard);
  const h = G.head + (sub ? G.sub : 0) + (rows.length + (more ? 1 : 0)) * G.row + (rows.length ? 6 : 0);
  return { w, h, rows, more, sub, fig };
}

// ---------------------------------------------------------------------------------------------------------
// Collage look: the map as cut paper, printed in several inks. press.js draws the figures and the grain.
const collage = () => document.documentElement.dataset.look === 'kolaz' && typeof Press !== 'undefined';
const stillLook = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const GEO = {
  plain: { head: 30, sub: 18, row: 18, nameRoom: 88, rowRoom: 44, maxCard: 380, closed: 64, maxClosed: 420, moduleRoom: 260, groupGap: 28, moduleGap: 70,
    mod: { top: 46, left: 16, right: 16, bottom: 16 }, grp: { top: 28, left: 12, right: 12, bottom: 12 }, stepH: 44, stepRoom: 0,
    name: () => `650 13px ${FONT}`, member: () => `12px ${FONT}`, detail: () => `11px ${MONO}`, module: () => `650 14px ${FONT}`, label: () => `650 14px ${FONT}`,
    step: () => `600 13px ${FONT}`, stepTop: () => `10.5px ${FONT}` },
  kolaz: { head: 38, sub: 20, row: 21, nameRoom: 100, rowRoom: 48, maxCard: 430, closed: 104, maxClosed: 560, moduleRoom: 400, groupGap: 34, moduleGap: 120,
    mod: { top: 104, left: 30, right: 30, bottom: 30 }, grp: { top: 36, left: 16, right: 16, bottom: 16 }, stepH: 58, stepRoom: 54,
    name: () => '400 19px Gloock, Georgia, serif', member: () => `500 13px ${FONT}`, detail: () => `11.5px ${MONO}`, module: () => '400 36px Gloock, Georgia, serif', label: () => '400 17px Gloock, Georgia, serif',
    step: () => `700 14px ${FONT}`, stepTop: () => 'italic 400 12px "Libre Caslon Text", Georgia, serif' },
};
const geo = () => (collage() ? GEO.kolaz : GEO.plain);
// a sheet never takes the ink of a status: yellow modified, green added, red removed, lilac impacted
const STATUS_INK = { added: 'olive', modified: 'yellow', removed: 'red', impacted: 'lilac' };
const SHEET_INKS = ['sky', 'clay', 'mint', 'kraft', 'rose', 'blue', 'orange'];
function printFonts() {
  if (!$('#pressFonts')) {
    const l = el('link'); l.id = 'pressFonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Gloock&family=Schibsted+Grotesk:wght@400;500;700;800&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Spline+Sans+Mono:wght@400;600&display=swap';
    l.loaded = new Promise(done => { l.onload = l.onerror = done; });
    document.head.appendChild(l);
  }
  const want = ['400 19px Gloock', '500 13px "Schibsted Grotesk"', '700 13px "Schibsted Grotesk"', '11px "Spline Sans Mono"', 'italic 400 12px "Libre Caslon Text"'];
  // cards are measured before they are drawn, so wait for the faces, but not for long: without a network the fallbacks do
  return Promise.race([$('#pressFonts').loaded.then(() => Promise.all(want.map(f => document.fonts.load(f, 'Aą')))).catch(() => {}), new Promise(r => setTimeout(r, 1800))]);
}
function printPaper() {
  if (!collage()) return;
  const root = document.documentElement.style;
  for (const [st, name] of Object.entries(STATUS_INK)) root.setProperty('--ink-' + st, `url("${Press.tile(Press.INK[name], { holes: .022 })}")`);
  root.setProperty('--ink-band', `url("${Press.tile(Press.INK.orange, { holes: .022 })}")`);
  if (!$('#pressCss')) { const st = el('style'); st.id = 'pressCss'; st.textContent = Press.css; document.head.appendChild(st); }
}
function sheetInk(id) {
  const order = S.model.modules.map(m => m.id), i = Math.max(0, order.indexOf(id));
  return Press.INK[SHEET_INKS[(i + Press.hash(S.model.meta.repo || 'repo')) % SHEET_INKS.length]];
}
// each drawing carries its own patterns: a shared id would resolve to the first copy, which may sit in a hidden view
const ownDefs = (html, prefix) => html.replace(/(id='|id="|url\(#)px(?=\w)/g, `$1${prefix}`);
function inkPattern(id, color) { return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="170" height="170"><image href="${Press.tile(color, { holes: .022 })}" width="170" height="170"/></pattern>`; }
function cardFigure(t) {
  const name = simple(t.name).replace(/([a-z])([A-Z])/g, '$1 $2');
  return Press.named(name) || (typeStatus(t) ? Press.pick(name + ' ' + (t.stereo || []).join(' '), null, Press.hash(t.id)) : null);
}
let movingFigures = 0;
function cardPicture(fig, st) {
  const moves = st && st !== 'removed' && !stillLook() && movingFigures++ < 14;
  return `<svg class="cfig" viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true">${Press.figure(fig, 0, 0, 40, { color: Press.INK[st ? 'orange' : 'kraft'], res: 1.6, frames: moves ? 8 : 1, dur: 2.4 })}</svg>`;
}
function printSheets() {
  // every module is a torn sheet of one ink; its black outline is printed a little off, and an engraving stands on its edge
  movingFigures = 0;
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.classList.add('sheets', 'px');
  svg.setAttribute('width', S.bounds.w + 400); svg.setAttribute('height', S.bounds.h + 400);
  const used = new Map(), out = [], stand = [], figs = new Set();
  let n = 0;
  for (const [id, b] of S.boxes) {
    if (b.kind !== 'module') continue;
    const mod = S.ix.modules.get(id), color = sheetInk(id), seed = Press.hash(id), pid = 'sh' + color.slice(1);
    used.set(pid, color);
    const changed = S.model.types.some(t => t.module === id && t.status);
    const d = Press.cut(Press.box(b.x, b.y, b.w, b.h), seed, 1.6, 16);
    out.push(`<path d="${d}" fill="${Press.C.sheet}"/><path d="${d}" fill="url(#${pid})" transform="translate(-9 -7)"/>`);
    if (changed) out.push(`<path d="M${b.x + b.w} ${b.y + 12}l11 3V${b.y + b.h + 11}H${b.x + 12}l-4 -11H${b.x + b.w}Z" fill="url(#pxh)"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${Press.C.ink}" stroke-width="${changed ? 3 : 1.6}"/>`);
    const words = mod.name.replace(/[._-]/g, ' ') + ' ' + (mod.path || '');
    let fig = Press.named(words) || Press.pick(words + ' ' + mod.kind, null, seed);
    for (let i = 0; figs.has(fig) && i < Press.NAMES.length; i++) fig = Press.NAMES[(seed + i * 7) % Press.NAMES.length];
    figs.add(fig);
    const size = b.collapsed ? 120 : clamp(Math.sqrt(b.w * b.h) * .13, 176, 760), ink = Press.INK[['yellow', 'red', 'lilac', 'green', 'sky', 'rose', 'orange'].filter(k => Press.INK[k] !== color)[seed % 6]];
    stand.push(`<g class="mfig">${Press.figure(fig, b.x + b.w - size * .56, b.y + (b.collapsed ? 34 : 14 - (size - 176) * .42), size, { color: ink, res: 1.3, frames: stillLook() || n++ > 9 ? 1 : 8, dur: 2.6 + seed % 3 * .4 })}</g>`);
  }
  svg.innerHTML = ownDefs(Press.defs(1, Press.INK.orange, Press.INK.yellow) + `<defs>${[...used].map(([id, c]) => inkPattern(id, c)).join('')}</defs>` + out.join('') + stand.join(''), 'sheet-');
  return svg;
}
function printMessage(svg, d, id) {
  if (!svg.querySelector('#' + id)) svg.insertAdjacentHTML('afterbegin', `<defs>${inkPattern(id, Press.INK.orange)}</defs>`);
  svg.appendChild(svgEl('path', { d, class: 'band', fill: 'none', stroke: `url(#${id})`, 'stroke-width': 13 }));
}
function printTravellers(edges) {
  // an envelope rides every message, so the direction shows without reading the arrow
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.classList.add('edges', 'riders');
  if (stillLook()) return svg;
  let html = '', n = 0;
  for (const e of edges) {
    const a = S.boxes.get(e.s), b = S.boxes.get(e.t);
    if (!a || !b || !e.k.has('message') || n >= 12) continue;
    const { d } = edgePath(a, b), s = 4.6 + n % 4 * .7;
    html += `<g data-s="${esc(e.s)}" data-t="${esc(e.t)}">${Press.figure('envelope', 0, 0, 46, { color: Press.INK.yellow, res: 1.4 })}<animateMotion dur="${s}s" begin="${-n * 1.3}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".45 0 .55 1" path="${d}"/></g>`;
    n++;
  }
  svg.innerHTML = html;
  return svg;
}
function stepPicture(n, L, i) {
  const words = (L.main + ' ' + L.top).replace(/([a-z])([A-Z])/g, '$1 $2');
  const fig = n.kind === 'msg' ? 'envelope' : Press.named(L.main.replace(/([a-z])([A-Z])/g, '$1 $2')) || Press.pick(words, null, Press.hash(words));
  const color = Object.values(Press.INK)[(Press.hash(L.top) >>> 3) % 9];
  return `<svg class="sfig" viewBox="-24 -24 48 48" width="48" height="48" aria-hidden="true">${Press.figure(fig, 0, 0, 46, { color, res: 1.6, frames: stillLook() || i > 13 ? 1 : 8, dur: 2.2 + i % 4 * .3, line: n.root ? Press.C.paper : undefined })}</svg>`;
}
function printFlowGround(world, W, H) {
  const svg = document.createElementNS(SVGNS, 'svg'), w = Math.max(W + 200, 1000), h = Math.max(H + 160, 560), x = (W - w) / 2, y = (H - h) / 2;
  svg.classList.add('edges', 'fground', 'px');
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  const seed = Press.hash(S.flow.roots[0] || 'flow'), inks = SHEET_INKS;
  svg.innerHTML = ownDefs(Press.defs(1, Press.INK.orange, Press.INK.yellow) + Press.ground([x, y, w, h], 1, seed, Press.INK[inks[seed % inks.length]], []).outerHTML, 'flow-');
  if (stillLook()) svg.querySelectorAll('animateTransform').forEach(a => a.remove());
  world.appendChild(svg);
}
function printPlate(name, id) {
  // the inspector opens with a plate: one ink, one engraving, chosen by the name
  const seed = Press.hash(id), words = name.replace(/([a-z])([A-Z])/g, '$1 $2'), [A, B] = Press.SETS[seed % Press.SETS.length], W = 460, H = 150;
  const fig = Press.named(words) || Press.pick(words, null, seed), left = seed % 2, x = left ? 118 : 342, far = left ? 1 : -1;
  const lines = Array.from({ length: 9 }, (_, i) => `M${x + far * (108 + i * 4)} ${22 + i * 13}H${left ? W + 10 : -10}`).join('');
  return ownDefs(`<svg class="plate px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Engraving for ${esc(name)}">${Press.defs(1, A, B)}<path d="${Press.cut(Press.box(2, 6, W - 4, H - 10), seed, 1.2, 14)}" fill="url(#pxg)"/>
    <path d="${lines}" stroke="${Press.C.ink}" stroke-width="1.5" fill="none"/><circle cx="${x}" cy="${H / 2}" r="68" fill="${Press.C.paper}"/><circle cx="${x}" cy="${H / 2}" r="76" fill="none" stroke="${Press.C.ink}" stroke-width="2.4" stroke-dasharray=".1 7" stroke-linecap="round"/>
    ${Press.figure(fig, x, H / 2, 150, { color: B, res: 1.5, frames: stillLook() ? 1 : 8, dur: 2.4 })}</svg>`, `plate${seed}-`);
}

// ---------------------------------------------------------------------------------------------------------
// layout: types inside a group, groups inside a module, modules on the canvas; each level is its own ELK run
function elkOptions(extra = {}) {
  return Object.assign({
    'elk.algorithm': 'layered', 'elk.direction': S.opts.dir,
    'elk.spacing.nodeNode': '26', 'elk.layered.spacing.nodeNodeBetweenLayers': '64',
    'elk.spacing.componentComponent': '34', 'elk.separateConnectedComponents': 'true', 'elk.aspectRatio': '1.7',
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES', 'elk.padding': '[top=0,left=0,bottom=0,right=0]',
  }, extra);
}
function packOptions(spacing, ratio) {
  return { 'elk.algorithm': 'rectpacking', 'elk.aspectRatio': String(ratio), 'elk.spacing.nodeNode': String(spacing),
    'elk.padding': '[top=0,left=0,bottom=0,right=0]', 'elk.rectpacking.trybox': 'false' };
}
function dependencyOrder(nodes, edges) {
  // dependents before their dependencies, so packing reads like layering: entry points first, shared code last
  const ids = new Set(nodes.map(n => n.id)), out = new Map(nodes.map(n => [n.id, new Set()]));
  for (const e of edges) if (ids.has(e.s) && ids.has(e.t) && e.s !== e.t) out.get(e.s).add(e.t);
  const depth = new Map();
  const visit = (id, stack) => {
    if (depth.has(id)) return depth.get(id);
    if (stack.has(id)) return 0;
    stack.add(id);
    let d = 0;
    for (const t of out.get(id)) d = Math.max(d, visit(t, stack) + 1);
    stack.delete(id);
    depth.set(id, d);
    return d;
  };
  nodes.forEach(n => visit(n.id, new Set()));
  return [...nodes].sort((a, b) => depth.get(b.id) - depth.get(a.id) || b.width * b.height - a.width * a.height);
}
async function layoutBoxes(nodes, edges, extra) {
  if (nodes.length === 1) return { w: nodes[0].width, h: nodes[0].height, pos: new Map([[nodes[0].id, { x: 0, y: 0 }]]) };
  const ids = new Set(nodes.map(n => n.id));
  const packing = extra && extra['elk.algorithm'] === 'rectpacking';
  if (packing) nodes = dependencyOrder(nodes, edges);
  const graph = { id: 'root', layoutOptions: packing ? extra : elkOptions(extra), children: nodes.map(n => ({ id: n.id, width: n.width, height: n.height })),
    edges: packing ? [] : edges.filter(e => ids.has(e.s) && ids.has(e.t) && e.s !== e.t).map((e, i) => ({ id: 'e' + i, sources: [e.s], targets: [e.t] })) };
  const res = await elk.layout(graph);
  const pos = new Map();
  let w = 0, h = 0;
  for (const c of res.children) { pos.set(c.id, { x: c.x, y: c.y }); w = Math.max(w, c.x + c.width); h = Math.max(h, c.y + c.height); }
  return { w, h, pos };
}
function visibleEdges(vis) {
  // type-level edges between visible types, mapped to collapsed modules where needed, merged per pair
  const ix = S.ix, merged = new Map();
  const node = id => { const t = ix.types.get(id); return S.collapsed.has(t.module) ? t.module : id; };
  for (const e of S.model.edges) {
    if (!vis.has(e.s) || !vis.has(e.t)) continue;
    const kinds = e.k.filter(k => S.opts.edges[k]);
    if (!kinds.length) continue;
    const s = node(e.s), t = node(e.t);
    if (s === t) continue;
    const key = s + '→' + t;
    let m = merged.get(key);
    if (!m) { m = { s, t, k: new Set(), w: 0, labels: new Set(), agg: s !== e.s || t !== e.t, src: [] }; merged.set(key, m); }
    kinds.forEach(k => m.k.add(k));
    m.w += e.w || 1;
    if (e.label) m.labels.add(e.label);
    m.src.push(e);
  }
  return [...merged.values()];
}
async function layoutMap() {
  const seq = ++S.layoutSeq;
  busy(true);
  await nextFrame();
  try {
    const G = geo(), MOD_PAD = G.mod, GRP_PAD = G.grp;
    const ix = S.ix, vis = visibleTypes();
    const edges = visibleEdges(vis);
    const typeEdges = edges.filter(e => ix.types.has(e.s) && ix.types.has(e.t));
    const byModule = new Map();
    for (const id of vis) {
      const t = ix.types.get(id);
      if (!byModule.has(t.module)) byModule.set(t.module, []);
      byModule.get(t.module).push(t);
    }
    const boxes = new Map(), modBoxes = [], local = new Map();
    for (const mod of S.model.modules) {
      const types = byModule.get(mod.id);
      if (!types) continue;
      if (S.collapsed.has(mod.id)) {
        const w = clamp(textWidth(mod.name, G.module()) + G.moduleRoom - 70, 240, G.maxClosed), h = G.closed;
        modBoxes.push({ id: mod.id, width: w, height: h });
        local.set(mod.id, { collapsed: true, w, h });
        continue;
      }
      const sizes = new Map(types.map(t => [t.id, cardSize(t)]));
      let groups = new Map();
      for (const t of types) { const k = groupKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
      const useGroups = groups.size > 1 && types.length > 3;
      if (!useGroups) groups = new Map([[groups.size === 1 ? [...groups.keys()][0] : '', types]]);
      const groupBoxes = [], groupLocal = new Map();
      for (const [key, gtypes] of groups) {
        const ids = new Set(gtypes.map(t => t.id));
        const lay = await layoutBoxes(gtypes.map(t => ({ id: t.id, width: sizes.get(t.id).w, height: sizes.get(t.id).h })),
          typeEdges.filter(e => ids.has(e.s) && ids.has(e.t)));
        const pad = useGroups ? GRP_PAD : { top: 0, left: 0, right: 0, bottom: 0 };
        const gid = 'g:' + mod.id + ':' + key;
        groupBoxes.push({ id: gid, width: lay.w + pad.left + pad.right, height: lay.h + pad.top + pad.bottom, key });
        groupLocal.set(gid, { lay, pad, key, types: gtypes });
      }
      let inner;
      if (useGroups) {
        const gOf = new Map();
        for (const [gid, g] of groupLocal) for (const t of g.types) gOf.set(t.id, gid);
        const gEdges = typeEdges.filter(e => gOf.has(e.s) && gOf.has(e.t) && gOf.get(e.s) !== gOf.get(e.t)).map(e => ({ s: gOf.get(e.s), t: gOf.get(e.t) }));
        inner = await layoutBoxes(groupBoxes, gEdges, packOptions(G.groupGap, 1.5));
      } else {
        inner = { w: groupBoxes[0].width, h: groupBoxes[0].height, pos: new Map([[groupBoxes[0].id, { x: 0, y: 0 }]]) };
      }
      const w = Math.max(inner.w + MOD_PAD.left + MOD_PAD.right, textWidth(mod.name, G.module()) + G.moduleRoom);
      const h = inner.h + MOD_PAD.top + MOD_PAD.bottom;
      modBoxes.push({ id: mod.id, width: w, height: h });
      local.set(mod.id, { collapsed: false, w, h, inner, groupLocal, groupBoxes, useGroups, sizes });
    }
    const modEdges = [];
    for (const e of edges) {
      const ms = ix.types.has(e.s) ? ix.types.get(e.s).module : e.s, mt = ix.types.has(e.t) ? ix.types.get(e.t).module : e.t;
      if (ms !== mt && !e.k.has('message')) modEdges.push({ s: ms, t: mt });
    }
    for (const mod of S.model.modules) for (const d of mod.deps || []) if (local.has(mod.id) && local.has(d)) modEdges.push({ s: mod.id, t: d });
    const port = $('#viewport').getBoundingClientRect();
    const root = await layoutBoxes(modBoxes, modEdges, packOptions(G.moduleGap, clamp(port.width / Math.max(1, port.height), 1.2, 2.4)));
    if (seq !== S.layoutSeq) return;
    for (const [mid, L] of local) {
      const p = root.pos.get(mid);
      boxes.set(mid, { kind: 'module', x: p.x, y: p.y, w: L.w, h: L.h, collapsed: L.collapsed });
      if (L.collapsed) continue;
      for (const gb of L.groupBoxes) {
        const gp = L.inner.pos.get(gb.id), G = L.groupLocal.get(gb.id);
        const gx = p.x + MOD_PAD.left + gp.x, gy = p.y + MOD_PAD.top + gp.y;
        if (L.useGroups) boxes.set(gb.id, { kind: 'group', x: gx, y: gy, w: gb.width, h: gb.height, key: gb.key, module: mid });
        for (const t of G.types) {
          const tp = G.lay.pos.get(t.id), sz = L.sizes.get(t.id);
          boxes.set(t.id, { kind: 'type', x: gx + G.pad.left + tp.x, y: gy + G.pad.top + tp.y, w: sz.w, h: sz.h, size: sz });
        }
      }
    }
    S.boxes = boxes;
    S.bounds = { w: root.w, h: root.h };
    renderMap(edges);
  } catch (err) {
    console.error(err);
    toast('Layout failed: ' + err.message, 'error', 8000);
  } finally {
    if (seq === S.layoutSeq) busy(false);
  }
}

// ---------------------------------------------------------------------------------------------------------
// map rendering
function renderMap(edges) {
  const world = $('#world'), ix = S.ix;
  world.innerHTML = '';
  S.dom = { cards: new Map(), rows: new Map(), edges: [], labels: [], modules: new Map() };
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.classList.add('edges');
  svg.setAttribute('width', S.bounds.w + 400); svg.setAttribute('height', S.bounds.h + 400);
  svg.innerHTML = `<defs>${['inherits', 'implements', 'calls', 'uses', 'message'].map(k => `
    <marker id="mk-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="${k === 'inherits' || k === 'implements' ? 11 : 7}" markerHeight="${k === 'inherits' || k === 'implements' ? 11 : 7}" orient="auto-start-reverse">
      ${k === 'inherits' || k === 'implements' ? `<path d="M0,0 L10,5 L0,10 z" fill="var(--bg)" stroke="var(--e-${k})" stroke-width="1.2"/>` : `<path d="M0,0 L10,5 L0,10 z" fill="var(--e-${k})"/>`}
    </marker>`).join('')}</defs>`;
  const frag = document.createDocumentFragment(), print = collage();
  if (print) frag.appendChild(printSheets());
  // modules and groups
  for (const [id, b] of S.boxes) {
    if (b.kind === 'module') {
      const mod = ix.modules.get(id);
      const types = S.model.types.filter(t => t.module === id);
      const counts = { added: 0, modified: 0, removed: 0 };
      types.forEach(t => { if (t.status) counts[t.status]++; });
      const changed = counts.added + counts.modified + counts.removed;
      const d = el('div', 'module' + (b.collapsed ? ' collapsed' : '') + (changed ? ' changed' : ''));
      Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
      d.innerHTML = `<div class="mstripe" style="background:${MODULE_COLOR[mod.kind] || '#6e7681'}"></div>
        <div class="module-head" title="${esc(mod.path || '.')} — click to select, double-click to ${b.collapsed ? 'expand' : 'collapse'}">
          <span class="mname">${esc(mod.name)}</span><span class="mkind">${esc(mod.kind)}${mod.langs && mod.langs.length ? ' · ' + esc(mod.langs.join(', ')) : ''}</span>
          <span class="mstats">${counts.added ? `<span class="chip st-added">+${counts.added}</span>` : ''}${counts.modified ? `<span class="chip st-modified">~${counts.modified}</span>` : ''}${counts.removed ? `<span class="chip st-removed">−${counts.removed}</span>` : ''}<span>${types.length} types</span><span>${b.collapsed ? '▸' : '▾'}</span></span>
        </div>${b.collapsed ? `<div class="module-sum">${esc(mod.path || '(repository root)')}</div>` : ''}`;
      const head = d.querySelector('.module-head');
      head.addEventListener('click', ev => { ev.stopPropagation(); selectModule(id); });
      head.addEventListener('dblclick', ev => { ev.stopPropagation(); toggleModule(id); });
      if (b.collapsed) d.addEventListener('dblclick', ev => { ev.stopPropagation(); toggleModule(id); });
      frag.appendChild(d);
      S.dom.modules.set(id, d);
      // a label that keeps its screen size when zoomed far out, so the overview stays readable
      const lab = el('div', 'mlabel', `${esc(mod.name)}${changed ? ` <span class="ml-ch">${changed} changed</span>` : ''}`);
      lab.style.left = b.x + 'px'; lab.style.top = b.y + 'px';
      frag.appendChild(lab);
      S.dom.labels.push({ el: lab, room: b.w * 0.96, natural: textWidth(mod.name + (changed ? ` ${changed} changed` : ''), geo().label()) + 8 });
    } else if (b.kind === 'group') {
      const d = el('div', 'group');
      Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
      d.innerHTML = `<span class="group-label">${esc(groupLabel(b.key, ix.modules.get(b.module)))}</span>`;
      frag.appendChild(d);
    }
  }
  frag.appendChild(svg);
  // cards
  for (const [id, b] of S.boxes) if (b.kind === 'type') frag.appendChild(renderCard(ix.types.get(id), b));
  world.appendChild(frag);
  // edges
  for (const e of edges) {
    const a = S.boxes.get(e.s), b = S.boxes.get(e.t);
    if (!a || !b) continue;
    const kinds = [...e.k];
    const main = ['inherits', 'implements', 'message', 'calls', 'uses'].find(k => e.k.has(k));
    const { d, mid } = edgePath(a, b);
    const p = document.createElementNS(SVGNS, 'path');
    if (print && main === 'message') printMessage(svg, d, 'map-band');
    p.setAttribute('d', d);
    p.setAttribute('class', `edge ${main}${e.agg ? ' agg' : ''}`);
    p.setAttribute('marker-end', `url(#mk-${main})`);
    const title = document.createElementNS(SVGNS, 'title');
    title.textContent = `${nameOf(e.s)} → ${nameOf(e.t)}: ${kinds.join(', ')}${e.labels.size ? ' (' + [...e.labels].join(', ') + ')' : ''}`;
    p.appendChild(title);
    svg.appendChild(p);
    const rec = { el: p, s: e.s, t: e.t, kinds, src: e.src };
    if (ix.types.has(e.s) && ix.types.has(e.t)) {
      const hit = document.createElementNS(SVGNS, 'path');
      hit.setAttribute('d', d); hit.setAttribute('class', 'ehit');
      hit.dataset.s = e.s; hit.dataset.t = e.t; hit._edge = p;
      const ht = document.createElementNS(SVGNS, 'title');
      ht.textContent = title.textContent + ' — click to pick this connection for Lector';
      hit.appendChild(ht);
      svg.appendChild(hit);
    }
    S.dom.edges.push(rec);
    if (e.labels.size && main === 'message') {
      const l = el('div', 'elabel', esc(short([...e.labels].join(', '), 48)));
      l.style.left = mid.x + 'px'; l.style.top = mid.y + 'px';
      world.appendChild(l);
      rec.label = l;
    }
  }
  if (print) world.appendChild(printTravellers(edges));
  applyTransform();
  applySelection();
  prepareNotes();
  Board.mapDrawn();
  if (!S._fitted && Board.open) S._fitted = true;
  if (!S._fitted) { if (!(S.opts.notes && N.data && fitNotes())) fit(); S._fitted = true; }
}
function nameOf(id) {
  const t = S.ix.types.get(id);
  if (t) return t.synthetic ? t.name : simple(t.name);
  const m = S.ix.modules.get(id);
  return m ? m.name : id;
}
function edgePath(a, b) {
  const acx = a.x + a.w / 2, bcx = b.x + b.w / 2;
  const ay = a.y + Math.min(15, a.h / 2), by = b.y + Math.min(15, b.h / 2);
  let sx, sy, tx, ty, d;
  const overlapX = Math.abs(acx - bcx) < (a.w + b.w) / 2 - 10;
  if (!overlapX) {
    const right = bcx > acx;
    sx = right ? a.x + a.w : a.x; tx = right ? b.x : b.x + b.w; sy = ay; ty = by;
    const c = Math.max(40, Math.abs(tx - sx) * 0.45);
    d = `M${sx},${sy} C${sx + (right ? c : -c)},${sy} ${tx + (right ? -c : c)},${ty} ${tx},${ty}`;
  } else {
    const down = b.y > a.y;
    sx = acx; tx = bcx; sy = down ? a.y + a.h : a.y; ty = down ? b.y : b.y + b.h;
    const c = Math.max(30, Math.abs(ty - sy) * 0.45);
    d = `M${sx},${sy} C${sx},${sy + (down ? c : -c)} ${tx},${ty + (down ? -c : c)} ${tx},${ty}`;
  }
  return { d, mid: { x: (sx + tx) / 2, y: (sy + ty) / 2 } };
}
function renderCard(t, b) {
  const st = typeStatus(t);
  const d = el('div', 'card' + (st ? ' ' + st : ''));
  Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
  d.dataset.id = t.id;
  const name = t.synthetic ? t.name : simple(t.name);
  const stLabel = st ? (t.movedFrom && st === 'modified' ? 'moved' : st) : '';
  let html = `<div class="card-head" title="${esc(t.id)}"><span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span>
    <span class="cname">${esc(t.outer ? t.name : name)}</span>${stLabel ? `<span class="cstat ${st}">${stLabel}</span>` : ''}${b.size.fig ? cardPicture(b.size.fig, st) : ''}</div>`;
  if (b.size.sub) {
    const tags = cardSub(t);
    html += `<div class="card-sub"><span>${esc(t.kind)}</span>${tags.map(s => `<span class="stereo">${esc(s)}</span>`).join('')}</div>`;
  }
  d.innerHTML = html;
  for (const m of b.size.rows) {
    const r = rowLabel(m), ms = memberStatus(m);
    const row = el('div', 'mrow' + (ms ? ' ' + ms : '') + ((m.mods || []).includes('private') ? ' priv' : ''));
    row.dataset.id = m.id;
    row.title = m.sig || m.name;
    row.innerHTML = (r.verb ? `<span class="verb ${esc(r.verb)}">${esc(r.verb)}</span>` : `<span class="mi ${esc(m.kind)}">${MEMBER_ICON[m.kind] ?? '·'}</span>`) +
      `<span class="mn">${esc(r.name)}</span>${r.detail ? `<span class="md">${esc(r.detail)}</span>` : ''}`;
    row.addEventListener('click', ev => { ev.stopPropagation(); if (ev.shiftKey || ev.ctrlKey || ev.metaKey) togglePick('m', m.id); else selectMember(m.id); });
    row.addEventListener('dblclick', ev => { ev.stopPropagation(); openFlow([m.id]); });
    d.appendChild(row);
    S.dom.rows.set(m.id, row);
  }
  if (b.size.more) d.appendChild(el('div', 'mrow more', `+${b.size.more} more…`));
  d.addEventListener('click', ev => { ev.stopPropagation(); if (ev.shiftKey || ev.ctrlKey || ev.metaKey) togglePick('t', t.id); else selectType(t.id); });
  d.addEventListener('dblclick', ev => { ev.stopPropagation(); const ms = (S.ix.typeMembers.get(t.id) || []).filter(m => m.calls && m.calls.length); if (ms.length) openFlow(ms.slice(0, 12).map(m => m.id)); });
  S.dom.cards.set(t.id, d);
  return d;
}

// ---------------------------------------------------------------------------------------------------------
// pan and zoom (shared by the map and the flow view)
function attachPanZoom(port, getTf, apply) {
  let drag = null;
  port.addEventListener('wheel', ev => {
    ev.preventDefault();
    const tf = getTf(), r = port.getBoundingClientRect();
    const px = ev.clientX - r.left, py = ev.clientY - r.top;
    const k = clamp(tf.k * Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0016)), 0.04, 3);
    tf.x = px - (px - tf.x) * (k / tf.k); tf.y = py - (py - tf.y) * (k / tf.k); tf.k = k;
    apply();
  }, { passive: false });
  port.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    drag = { x: ev.clientX, y: ev.clientY, moved: false, tf: { ...getTf() } };
  });
  window.addEventListener('pointermove', ev => {
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) { drag.moved = true; port.classList.add('dragging'); }
    const tf = getTf();
    tf.x = drag.tf.x + dx; tf.y = drag.tf.y + dy;
    apply();
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    port.classList.remove('dragging');
    port._dragged = drag.moved;
    setTimeout(() => { port._dragged = false; }, 0);
    drag = null;
  });
  port.addEventListener('click', ev => {
    if (port._dragged) { ev.stopPropagation(); ev.preventDefault(); }
  }, true);
}
function applyTransform() {
  const w = $('#world'), { x, y, k } = S.tf;
  w.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  w.classList.toggle('lod-low', k < (collage() ? 0.36 : 0.42));
  w.classList.toggle('lod-min', k < 0.16);
  const ls = k < 0.42 ? Math.min(9, 0.75 / k) : 1; // the map label counter-scales, up to nine times
  for (const l of S.dom.labels || []) l.el.style.transform = `translate(0,-100%) scale(${Math.max(1, Math.min(ls, l.room / l.natural))})`;
  scheduleNotes();
  Board.thread();
}
function fit(boxes = null) {
  const port = $('#viewport').getBoundingClientRect();
  let b = S.bounds ? { x: 0, y: 0, w: S.bounds.w, h: S.bounds.h } : null;
  if (boxes && boxes.length) {
    const x0 = Math.min(...boxes.map(q => q.x)), y0 = Math.min(...boxes.map(q => q.y));
    b = { x: x0, y: y0, w: Math.max(...boxes.map(q => q.x + q.w)) - x0, h: Math.max(...boxes.map(q => q.y + q.h)) - y0 };
  }
  if (!b || !port.width) return;
  const k = clamp(Math.min((port.width - 60) / b.w, (port.height - 60) / b.h), 0.05, 1.1);
  S.tf = { k, x: (port.width - b.w * k) / 2 - b.x * k, y: (port.height - b.h * k) / 2 - b.y * k };
  applyTransform();
}
function centerOn(id, minK = 0.75) {
  const b = S.boxes.get(id);
  if (!b) return;
  const port = $('#viewport').getBoundingClientRect();
  const k = Math.max(S.tf.k, minK);
  const h = Math.min(b.h, port.height / k * 0.6);
  S.tf = { k, x: port.width / 2 - (b.x + b.w / 2) * k, y: port.height / 2 - (b.y + h / 2) * k };
  applyTransform();
}

// ---------------------------------------------------------------------------------------------------------
// selection
function relatedTypes(id) {
  const rel = new Set();
  for (const e of S.dom.edges) {
    if (e.s === id) rel.add(e.t);
    if (e.t === id) rel.add(e.s);
  }
  return rel;
}
function applySelection() {
  const world = $('#world');
  const selId = S.sel.type || S.sel.module;
  world.classList.toggle('has-sel', !!selId && (S.dom.cards.has(selId) || S.boxes.has(selId)));
  const rel = selId ? relatedTypes(selId) : new Set();
  for (const [id, c] of S.dom.cards) {
    c.classList.toggle('selected', id === selId);
    c.classList.toggle('related', rel.has(id) || (S.sel.module && S.ix.types.get(id).module === S.sel.module));
  }
  for (const e of S.dom.edges) {
    const on = !!selId && (e.s === selId || e.t === selId || (S.sel.module && (moduleOf(e.s) === S.sel.module || moduleOf(e.t) === S.sel.module)));
    e.el.classList.toggle('hl', on);
    if (e.label) e.label.classList.toggle('hl', on);
  }
  for (const [id, r] of S.dom.rows) r.classList.toggle('selected', id === S.sel.member);
  markPicks();
}
const moduleOf = id => (S.ix.types.has(id) ? S.ix.types.get(id).module : id);
function selectType(id, { center = false, member = null, inspect = true } = {}) {
  S.sel = { type: id, member, module: null };
  applySelection();
  if (inspect) renderInspector();
  else $('#right').hidden = true;
  if (center) { ensureVisible(id).then(() => centerOn(id)); }
}
function selectMember(id, opts = {}) {
  const m = S.ix.members.get(id);
  if (!m) return;
  S.expanded.add(id);
  selectType(m.t, { ...opts, member: id });
  requestAnimationFrame(() => {
    // scroll only the inspector; scrollIntoView would also scroll the page under the fixed layout
    const ins = $('#inspector'), e = $(`#inspector .mem[data-id="${CSS.escape(id)}"]`);
    if (e) ins.scrollTo({ top: e.getBoundingClientRect().top - ins.getBoundingClientRect().top + ins.scrollTop - 8, behavior: 'smooth' });
  });
  if (S.view === 'flow') markFlowSelection();
}
function selectModule(id) {
  S.sel = { type: null, member: null, module: id };
  applySelection();
  renderInspector();
}
function clearSelection() { S.sel = { type: null, member: null, module: null }; applySelection(); $('#right').hidden = true; }
async function ensureVisible(id) {
  const t = S.ix.types.get(id);
  if (!t) return;
  let relayout = false;
  if (S.collapsed.has(t.module)) { S.collapsed.delete(t.module); relayout = true; }
  if (!S.boxes.has(id)) {
    if (isTestType(t) && !S.opts.tests) { S.opts.tests = true; $('#optTests').checked = true; }
    if (!S.opts.small && isSmall(t)) { S.opts.small = true; $('#optSmall').checked = true; }
    if (S.opts.focus) { S.opts.focus = false; $('#optFocus').checked = false; renderChanges(); }
    relayout = true;
  }
  if (relayout) await layoutMap();
}
function toggleModule(id) {
  if (S.collapsed.has(id)) S.collapsed.delete(id); else S.collapsed.add(id);
  layoutMap();
}

// ---------------------------------------------------------------------------------------------------------
// syntax highlighting (light, line based)
const KEYWORDS = {
  csharp: 'abstract as async await base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new null object operator out override params partial private protected public readonly record ref required return sbyte sealed set short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using var virtual void volatile when where while with yield',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new null package private protected public record return short static super switch synchronized this throw throws transient true false try var void volatile while',
  python: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield',
  typescript: 'abstract any as async await boolean break case catch class const constructor continue declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface let new null number private protected public readonly return set static string super switch this throw true try type typeof undefined var void while yield',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false',
};
KEYWORDS.javascript = KEYWORDS.typescript;
const KW = Object.fromEntries(Object.entries(KEYWORDS).map(([k, v]) => [k, new Set(v.split(' '))]));
function highlight(line, lang, state) {
  const kw = KW[lang] || KW.csharp;
  const hash = lang === 'python';
  let out = '', i = 0;
  const n = line.length;
  if (state.block) {
    const end = line.indexOf(state.block);
    if (end < 0) return `<span class="tk-c">${esc(line)}</span>`;
    out += `<span class="tk-c">${esc(line.slice(0, end + state.block.length))}</span>`;
    i = end + state.block.length; state.block = null;
  }
  while (i < n) {
    const ch = line[i], rest = line.slice(i);
    if ((!hash && rest.startsWith('//')) || (hash && ch === '#')) { out += `<span class="tk-c">${esc(rest)}</span>`; break; }
    if (!hash && rest.startsWith('/*')) {
      const end = line.indexOf('*/', i + 2);
      if (end < 0) { out += `<span class="tk-c">${esc(rest)}</span>`; state.block = '*/'; break; }
      out += `<span class="tk-c">${esc(line.slice(i, end + 2))}</span>`; i = end + 2; continue;
    }
    if (hash && (rest.startsWith('"""') || rest.startsWith("'''"))) {
      const q = rest.slice(0, 3), end = line.indexOf(q, i + 3);
      if (end < 0) { out += `<span class="tk-c">${esc(rest)}</span>`; state.block = q; break; }
      out += `<span class="tk-s">${esc(line.slice(i, end + 3))}</span>`; i = end + 3; continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < n && line[j] !== ch) { if (line[j] === '\\') j++; j++; }
      out += `<span class="tk-s">${esc(line.slice(i, j + 1))}</span>`; i = j + 1; continue;
    }
    if (ch === '[' && lang === 'csharp' && /^\[[A-Z]\w*(\(|\])/.test(rest)) {
      const j = line.indexOf(']', i);
      if (j > 0) { out += `<span class="tk-a">${esc(line.slice(i, j + 1))}</span>`; i = j + 1; continue; }
    }
    if (ch === '@' && /^@\w/.test(rest)) { const m = rest.match(/^@[\w.]+/)[0]; out += `<span class="tk-a">${esc(m)}</span>`; i += m.length; continue; }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = rest.match(/^[A-Za-z_$][\w$]*/)[0];
      if (kw.has(m)) out += `<span class="tk-k">${m}</span>`;
      else if (/^[A-Z]/.test(m) && m.length > 1 && !/^[A-Z0-9_]+$/.test(m)) out += `<span class="tk-t">${m}</span>`;
      else out += esc(m);
      i += m.length; continue;
    }
    if (/[0-9]/.test(ch)) { const m = rest.match(/^[0-9][\w.]*/)[0]; out += `<span class="tk-n">${esc(m)}</span>`; i += m.length; continue; }
    out += esc(ch); i++;
  }
  return out;
}
function langOf(file) {
  const t = S.model.files.find(f => f.path === file);
  return t ? t.lang : (file.endsWith('.py') ? 'python' : file.endsWith('.cs') ? 'csharp' : 'typescript');
}
function codeView(file, start, end, base = false, marks = null) {
  const lines = linesOf(file, base);
  if (!lines) return '<div class="muted">source not available</div>';
  const lang = langOf(file), state = {};
  let html = '';
  for (let i = start; i <= Math.min(end, lines.length); i++) {
    html += `<div class="l${marks && marks.has(i) ? ' mark' : ''}"><span class="n">${i}</span><span class="s">${highlight(lines[i - 1], lang, state) || ' '}</span></div>`;
  }
  return `<pre class="code">${html}</pre>`;
}
function diffView(baseFile, bStart, bEnd, headFile, hStart, hEnd, ops) {
  const bl = linesOf(baseFile, true) || [], hl = linesOf(headFile) || [];
  const lang = langOf(headFile || baseFile), sb = {}, sh = {};
  const rows = [];
  for (const [tag, i1, i2, j1, j2] of ops) {
    if (tag === 'e') { for (let k = 0; k < i2 - i1; k++) rows.push({ c: 'ctx', a: bStart + i1 + k, b: hStart + j1 + k, text: hl[hStart + j1 + k - 1] }); continue; }
    for (let k = i1; k < i2; k++) rows.push({ c: 'del', a: bStart + k, b: '', text: bl[bStart + k - 1], base: true });
    for (let k = j1; k < j2; k++) rows.push({ c: 'add', a: '', b: hStart + k, text: hl[hStart + k - 1] });
  }
  let html = '', run = [];
  const flush = () => {
    if (run.length > 8) {
      html += run.slice(0, 3).join('') + `<div class="l skip" data-hidden="${esc(encodeURIComponent(run.slice(3, -3).join('')))}"><span class="n"></span><span class="n n2"></span><span class="s">⋯ ${run.length - 6} unchanged lines</span></div>` + run.slice(-3).join('');
    } else html += run.join('');
    run = [];
  };
  for (const r of rows) {
    const text = r.text ?? '';
    const line = `<div class="l ${r.c}"><span class="n">${r.a}</span><span class="n n2">${r.b}</span><span class="s">${highlight(text, lang, r.base ? sb : sh) || ' '}</span></div>`;
    if (r.c === 'ctx') run.push(line); else { flush(); html += line; }
  }
  flush();
  return `<pre class="code diff">${html}</pre>`;
}
document.addEventListener('click', ev => {
  const skip = ev.target.closest('.l.skip');
  if (skip) skip.outerHTML = decodeURIComponent(skip.dataset.hidden);
});

// ---------------------------------------------------------------------------------------------------------
// inspector
function chip(id, label, cls = '', note = '') {
  const t = S.ix.types.get(id);
  const st = t ? typeStatus(t) : null;
  return `<span class="chip link ${st ? 'st-' + st : ''} ${cls}" data-goto="${esc(id)}" title="${esc(id)}">${t ? `<span class="ki ${esc(t.kind)}" style="width:14px;height:14px;font-size:9px">${KIND_LETTER[t.kind] || '?'}</span>` : ''}${esc(label || nameOf(id))}${note ? ` <span class="muted">${esc(note)}</span>` : ''}</span>`;
}
function memberLink(id) {
  const m = S.ix.members.get(id);
  if (!m) return esc(id);
  const t = S.ix.types.get(m.t);
  const st = memberStatus(m);
  return `<span class="chip link ${st ? 'st-' + st : ''}" data-member="${esc(id)}" title="${esc(m.sig || '')}">${esc(nameOf(m.t))}.${esc(short(m.name, 40))}</span>`;
}
function statusChip(st, extra = '') { return st ? `<span class="chip st-${st}">${st}${extra}</span>` : ''; }
function locLine(file, line, end) { return `<div class="ins-loc">${esc(file)}:${line}${end && end !== line ? '–' + end : ''}<span class="copy" title="Copy path" data-copy="${esc(file + ':' + line)}">⧉</span></div>`; }
function renderInspector() {
  const ins = $('#inspector');
  $('#right').hidden = false;
  if (S.sel.module) { ins.innerHTML = moduleInspector(S.sel.module); return; }
  const t = S.ix.types.get(S.sel.type);
  if (!t) { $('#right').hidden = true; return; }
  const ix = S.ix, st = typeStatus(t);
  const mod = ix.modules.get(t.module);
  let h = (collage() ? printPlate(simple(t.name), t.id) : '') + `<div class="ins-head"><span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span><h2>${esc(t.synthetic ? t.name : t.name)}</h2>${statusChip(st)}</div>`;
  h += locLine(t.side === 'base' ? t.baseFile : t.file, t.side === 'base' ? t.baseLine : t.line, t.side === 'base' ? t.baseEnd : t.end);
  h += `<div class="chips"><span class="chip">${esc(t.kind)}</span>${t.ns ? `<span class="chip" title="namespace">${esc(t.ns)}</span>` : ''}<span class="chip link" data-module="${esc(t.module)}">${esc(mod ? mod.name : t.module)}</span>${(t.stereo || []).map(s => `<span class="chip" style="color:var(--stereo)">${esc(STEREO_LABEL[s] || s)}</span>`).join('')}${(t.mods || []).map(s => `<span class="chip muted">${esc(s)}</span>`).join('')}</div>`;
  if (t.movedFrom) h += `<div class="ins-sec"><span class="chip st-modified">moved from ${esc(t.movedFrom.replace(/^\w+:/, ''))}</span></div>`;
  if (t.headerChanged) h += `<div class="ins-sec"><span class="chip st-modified">declaration changed</span></div>`;
  if (t.doc) h += `<div class="ins-doc">${esc(t.doc)}</div>`;
  else h += `<div class="ins-doc muted">${esc(describeType(t))}</div>`;
  const bases = (t.bases || []);
  if (bases.length) h += sec('Bases', bases.map(([text, id, rel]) => id ? chip(id, text) : `<span class="chip" title="${esc(rel)}">${esc(text)}</span>`).join(''));
  const derived = ix.derived.get(t.id) || [];
  if (derived.length) h += sec(t.kind === 'interface' ? 'Implemented by' : 'Derived types', derived.map(id => chip(id)).join(''));
  const eps = (ix.typeMembers.get(t.id) || []).flatMap(m => (m.ep || []).map(e => ({ e, m })));
  if (eps.length) h += sec(`Endpoints (${eps.length})`, eps.map(({ e, m }) => `<div class="call res" data-member="${esc(m.id)}"><span class="verb ${esc(e[0])}">${esc(e[0])}</span>${esc(e[1])}${memberStatus(m) ? ' <span class="dot ' + memberStatus(m) + '"></span>' : ''}</div>`).join(''), 'calls-list');
  const cons = t.consumes || [];
  if (cons.length) h += sec('Consumes messages', cons.map(([name, id]) => msgChip(name, id)).join(''));
  const pubs = [...new Map((ix.typeMembers.get(t.id) || []).flatMap(m => m.pub || []).map(p => [p[0], p])).values()];
  if (pubs.length) h += sec('Publishes messages', pubs.map(([name, id]) => msgChip(name, id)).join(''));
  const outT = groupEdges(ix.out.get(t.id) || [], 't'), inT = groupEdges(ix.in.get(t.id) || [], 's');
  if (outT.length) h += sec(`Depends on (${outT.length})`, outT.map(([id, k]) => chip(id, nameOf(id), '', k)).join(''));
  if (inT.length) h += sec(`Used by (${inT.length})`, inT.map(([id, k]) => chip(id, nameOf(id), '', k)).join(''));
  const members = ix.typeMembers.get(t.id) || [];
  h += `<div class="ins-sec"><h4>Members (${members.length})<span class="seg-toggle" style="margin-left:auto"><button data-act="expand-all">expand all</button><button data-act="collapse-all">collapse</button></span></h4>${members.map(memberBlock).join('')}</div>`;
  h += `<div class="ins-actions"><button class="btn small" data-act="type-source">${S.expanded.has('src:' + t.id) ? 'Hide' : 'Show'} whole ${t.status === 'modified' && t.diff ? 'diff' : 'source'}</button>${members.some(m => m.calls && m.calls.length) ? '<button class="btn small" data-act="type-flow">Flow of this type</button>' : ''}<button class="btn small" data-act="center">Show on map</button><button class="btn small askbtn" data-act="ask">Ask Lector about this ↗</button></div>`;
  if (S.expanded.has('src:' + t.id)) {
    if (t.status === 'modified' && t.diff) h += diffView(t.baseFile, t.baseLine, t.baseEnd, t.diffFile, (t.parts.find(p => p[0] === t.diffFile) || [0, t.line])[1], 0, t.diff);
    else if (t.side === 'base') h += codeView(t.baseFile, t.baseLine, t.baseEnd, true);
    else h += codeView(t.file, t.line, t.end);
  }
  ins.innerHTML = h;
  ins.scrollTop = 0;
}
function sec(title, body, cls = 'chips') { return `<div class="ins-sec"><h4>${esc(title)}</h4><div class="${cls}">${body}</div></div>`; }
function msgChip(name, id) {
  const cons = S.ix.msgCons.get(name) || [], pubs = S.ix.msgPub.get(name) || [];
  const tip = `published by ${pubs.length} member(s), consumed by ${cons.length} type(s)`;
  return id ? chip(id, '✉ ' + name).replace('title="', `title="${esc(tip)} — `) : `<span class="chip" title="${esc(tip)}">✉ ${esc(name)}</span>`;
}
function groupEdges(edges, side) {
  const m = new Map();
  for (const e of edges) {
    const id = e[side];
    if (!m.has(id)) m.set(id, new Set());
    e.k.forEach(k => m.get(id).add(k));
  }
  const rank = id => (S.ix.types.get(id).status ? 0 : 1);
  return [...m.entries()].map(([id, ks]) => [id, [...ks].join(', ')]).sort((a, b) => rank(a[0]) - rank(b[0]) || nameOf(a[0]).localeCompare(nameOf(b[0])));
}
function describeType(t) {
  const ix = S.ix, ms = ix.typeMembers.get(t.id) || [];
  const parts = [];
  const counts = {};
  ms.forEach(m => { counts[m.kind] = (counts[m.kind] || 0) + 1; });
  parts.push(Object.entries(counts).map(([k, n]) => `${n} ${k}${n > 1 ? (k.endsWith('s') ? 'es' : 's') : ''}`).join(', ') || 'no members');
  if (t.consumes && t.consumes.length) parts.push('consumes ' + t.consumes.map(c => c[0]).join(', '));
  const deps = groupEdges(ix.out.get(t.id) || [], 't').slice(0, 5).map(([id]) => nameOf(id));
  if (deps.length) parts.push('depends on ' + deps.join(', '));
  return parts.join(' · ');
}
function memberBlock(m) {
  const st = memberStatus(m), open = S.expanded.has(m.id), sel = S.sel.member === m.id;
  const r = rowLabel(m);
  let h = `<div class="mem ${m.status || ''}${sel ? ' sel' : ''}" data-id="${esc(m.id)}"><div class="mem-head" data-toggle="${esc(m.id)}">
    ${r.verb ? `<span class="verb ${esc(r.verb)}">${esc(r.verb)}</span>` : `<span class="mi ${esc(m.kind)}" style="font:600 11px var(--mono);width:14px;text-align:center">${MEMBER_ICON[m.kind] ?? '·'}</span>`}
    <span class="nm">${esc(m.kind === 'endpoint' ? r.name : m.name)}</span><span class="sig">${esc(m.kind === 'endpoint' ? '' : m.sig)}</span>${st ? `<span class="dot ${st}" title="${st}"></span>` : ''}<span class="muted">${open ? '▾' : '▸'}</span></div>`;
  if (open) h += `<div class="mem-body">${memberBody(m)}</div>`;
  return h + '</div>';
}
function memberBody(m) {
  const ix = S.ix;
  let h = '';
  if (m.status === 'modified' || m.status === 'removed' || m.status === 'added' || m.renamedFrom) {
    h += `<div class="row">${statusChip(m.status)}${m.renamedFrom ? `<span class="chip st-modified">signature changed</span>` : ''}${ix.impactedMembers.has(m.id) ? '<span class="chip st-impacted">calls changed code</span>' : ''}</div>`;
  } else if (ix.impactedMembers.has(m.id)) h += `<div class="row"><span class="chip st-impacted">calls changed code</span></div>`;
  if (m.doc) h += `<div class="ins-doc">${esc(m.doc)}</div>`;
  h += locLine(m.side === 'base' ? m.baseFile : m.file, m.side === 'base' ? m.baseLine : m.line, m.side === 'base' ? m.baseEnd : m.end);
  const mode = S.codeMode.get(m.id) || (m.status === 'modified' ? 'diff' : 'code');
  if (m.status === 'modified' && m.diff) {
    h += `<div class="row"><span class="lbl">source</span><span class="seg-toggle"><button data-mode="diff" data-mid="${esc(m.id)}" class="${mode === 'diff' ? 'on' : ''}">diff</button><button data-mode="code" data-mid="${esc(m.id)}" class="${mode === 'code' ? 'on' : ''}">new</button><button data-mode="old" data-mid="${esc(m.id)}" class="${mode === 'old' ? 'on' : ''}">old</button></span></div>`;
    if (mode === 'diff') h += diffView(m.baseFile, m.baseLine, m.baseEnd, m.file, m.line, m.end, m.diff);
    else if (mode === 'old') h += codeView(m.baseFile, m.baseLine, m.baseEnd, true);
    else h += codeView(m.file, m.line, m.end);
  } else if (m.side === 'base') {
    h += diffView(m.baseFile, m.baseLine, m.baseEnd, m.baseFile, 1, 0, [['d', 0, m.baseEnd - m.baseLine + 1, 0, 0]]);
  } else if (m.status === 'added') {
    h += diffView(null, 1, 0, m.file, m.line, m.end, [['i', 0, 0, 0, m.end - m.line + 1]]);
  } else {
    h += codeView(m.file, m.line, m.end);
  }
  if (m.ep && m.ep.length) h += `<div class="row"><span class="lbl">endpoint</span>${m.ep.map(e => `<span class="verb ${esc(e[0])}">${esc(e[0])}</span> <span style="font-family:var(--mono)">${esc(e[1])}</span>`).join(' ')}</div>`;
  if (m.pub && m.pub.length) h += `<div class="row"><span class="lbl">publishes</span>${m.pub.map(([n, id]) => msgChip(n, id)).join('')}</div>`;
  const calls = m.calls || [];
  const resolved = calls.filter(c => c[4] || c[5]), ext = calls.filter(c => !c[4] && !c[5]);
  if (resolved.length) {
    h += `<div class="row"><span class="lbl">calls</span></div><div class="calls-list">${resolved.map(c => {
      const target = c[4] ? ix.members.get(c[4]) : null;
      const st = target ? memberStatus(target) : (c[5] && ix.types.get(c[5]) ? typeStatus(ix.types.get(c[5])) : null);
      const label = target ? `${nameOf(target.t)}.${target.kind === 'endpoint' ? target.name : target.name}` : `${nameOf(c[5])}.${c[0]}`;
      return `<div class="call res" ${c[4] ? `data-member="${esc(c[4])}"` : `data-goto="${esc(c[5])}"`}><span class="ln">${c[2]}</span>${c[3] === 'new' ? '<span class="muted">new</span>' : ''}${c[3] === 'render' ? '<span class="muted">&lt;/&gt;</span>' : ''}<span>${esc(label)}</span>${st ? `<span class="dot ${st}"></span>` : ''}</div>`;
    }).join('')}</div>`;
  }
  const callers = ix.callers.get(m.id) || [];
  if (callers.length) h += `<div class="row"><span class="lbl">called by</span>${[...new Set(callers.map(c => c.from))].map(memberLink).join('')}</div>`;
  if (ext.length) h += `<details class="row"><summary class="muted" style="cursor:pointer">${ext.length} external / unresolved calls</summary><div class="calls-list">${ext.slice(0, 120).map(c => `<div class="call ext"><span class="ln">${c[2]}</span>${esc(c[1] && c[1] !== '…' ? c[1] + '.' : '')}${esc(c[0])}</div>`).join('')}</div></details>`;
  h += `<div class="ins-actions">${calls.length || callers.length || (m.pub && m.pub.length) ? `<button class="btn small" data-flow="${esc(m.id)}">Open flow from here</button>` : ''}<button class="btn small askbtn" data-askm="${esc(m.id)}">Ask Lector about this ↗</button></div>`;
  return h;
}
function moduleInspector(id) {
  const ix = S.ix, mod = ix.modules.get(id);
  const types = S.model.types.filter(t => t.module === id);
  const changed = types.filter(t => t.status);
  const dependents = S.model.modules.filter(m => (m.deps || []).includes(id));
  let h = `<div class="ins-head"><span class="ki module">M</span><h2>${esc(mod.name)}</h2></div>`;
  h += `<div class="ins-loc">${esc(mod.manifest || mod.path || '(repository root)')}</div>`;
  h += `<div class="chips"><span class="chip">${esc(mod.kind)}</span>${(mod.langs || []).map(l => `<span class="chip">${esc(l)}</span>`).join('')}${mod.test ? '<span class="chip">tests</span>' : ''}<span class="chip">${types.length} types</span></div>`;
  if ((mod.deps || []).length) h += sec('Depends on', mod.deps.map(d => `<span class="chip link" data-module="${esc(d)}">${esc((ix.modules.get(d) || {}).name || d)}</span>`).join(''));
  if (dependents.length) h += sec('Used by', dependents.map(d => `<span class="chip link" data-module="${esc(d.id)}">${esc(d.name)}</span>`).join(''));
  if (changed.length) h += sec(`Changed types (${changed.length})`, changed.map(t => chip(t.id)).join(''));
  const eps = types.flatMap(t => (ix.typeMembers.get(t.id) || []).flatMap(m => (m.ep || []).map(e => ({ e, m }))));
  if (eps.length) h += sec(`Endpoints (${eps.length})`, eps.map(({ e, m }) => `<div class="call res" data-member="${esc(m.id)}"><span class="verb ${esc(e[0])}">${esc(e[0])}</span>${esc(e[1])}</div>`).join(''), 'calls-list');
  h += `<div class="ins-actions"><button class="btn small" data-act="toggle-module" data-id="${esc(id)}">${S.collapsed.has(id) ? 'Expand' : 'Collapse'} module</button></div>`;
  return h;
}
function wireInspector() {
  const ins = $('#inspector');
  ins.addEventListener('click', ev => {
    const t = ev.target;
    const go = t.closest('[data-goto]'); if (go) { const id = go.dataset.goto; if (S.ix.types.has(id)) selectType(id, { center: S.view === 'map' }); return; }
    const mem = t.closest('[data-member]'); if (mem) { selectMember(mem.dataset.member, { center: S.view === 'map' }); return; }
    const mod = t.closest('[data-module]'); if (mod) { selectModule(mod.dataset.module); return; }
    const copy = t.closest('[data-copy]'); if (copy) { navigator.clipboard && navigator.clipboard.writeText(copy.dataset.copy); toast('Copied ' + copy.dataset.copy, '', 1500); return; }
    const mode = t.closest('[data-mode]'); if (mode) { S.codeMode.set(mode.dataset.mid, mode.dataset.mode); rerenderMember(mode.dataset.mid); return; }
    const fl = t.closest('[data-flow]'); if (fl) { openFlow([fl.dataset.flow]); return; }
    const am = t.closest('[data-askm]'); if (am) { askAbout('m', am.dataset.askm); return; }
    const tog = t.closest('[data-toggle]');
    if (tog) {
      const id = tog.dataset.toggle;
      if (S.expanded.has(id)) S.expanded.delete(id); else S.expanded.add(id);
      S.sel.member = id; applySelection(); rerenderMember(id);
      return;
    }
    const act = t.closest('[data-act]');
    if (!act) return;
    const a = act.dataset.act, type = S.ix.types.get(S.sel.type);
    if (a === 'expand-all' && type) { (S.ix.typeMembers.get(type.id) || []).forEach(m => S.expanded.add(m.id)); renderInspector(); }
    if (a === 'collapse-all' && type) { (S.ix.typeMembers.get(type.id) || []).forEach(m => S.expanded.delete(m.id)); renderInspector(); }
    if (a === 'type-source' && type) { const k = 'src:' + type.id; if (S.expanded.has(k)) S.expanded.delete(k); else S.expanded.add(k); const top = ins.scrollTop; renderInspector(); ins.scrollTop = top; }
    if (a === 'type-flow' && type) openFlow((S.ix.typeMembers.get(type.id) || []).filter(m => m.calls && m.calls.length).slice(0, 12).map(m => m.id));
    if (a === 'center' && type) { setView('map'); ensureVisible(type.id).then(() => centerOn(type.id)); }
    if (a === 'ask' && type) askAbout('t', type.id);
    if (a === 'toggle-module') toggleModule(act.dataset.id);
  });
}
function rerenderMember(id) {
  const block = $(`#inspector .mem[data-id="${CSS.escape(id)}"]`);
  const m = S.ix.members.get(id);
  if (!block || !m) return;
  block.outerHTML = memberBlock(m);
}

// ---------------------------------------------------------------------------------------------------------
// change groups and rule findings
const GROUP_COLORS = ['var(--g0)', 'var(--g1)', 'var(--g2)', 'var(--g3)', 'var(--g4)', 'var(--g5)', 'var(--g6)', 'var(--g7)'];
function clusterList() {
  const c = S.model && S.model.clusters;
  return (c && c.clusters) || (Array.isArray(c) ? c : []);
}
function groupList() {
  const notes = S.model && S.model.notes;
  if (notes && Array.isArray(notes.groups) && notes.groups.length) return notes.groups;
  return clusterList().map((c, i) => ({
    id: c.id, title: (c.tags && c.tags[0] ? c.tags[0] + ' · ' : '') + (c.files[0] ? c.files[0].path : c.id),
    kind: (c.tags || []).includes('tests') ? 'tests' : (c.tags || []).includes('infra') ? 'infra' : 'supporting',
    fitsGoal: true, summary: `${c.nodes.length} change(s), +${c.adds} −${c.dels}`,
    clusters: [c.id], targets: c.nodes.map(n => n.id), suggestSplit: false, color: GROUP_COLORS[i % GROUP_COLORS.length],
  }));
}
function groupColor(id) {
  const groups = groupList();
  const i = Math.max(0, groups.findIndex(g => g.id === id));
  return (groups[i] && groups[i].color) || GROUP_COLORS[i % GROUP_COLORS.length];
}
function groupTypeIds(gid) {
  const g = groupList().find(x => x.id === gid);
  const ids = new Set();
  if (!g) return ids;
  const clusters = clusterList();
  const nodes = [];
  for (const cid of g.clusters || []) {
    const c = clusters.find(x => x.id === cid);
    if (c) nodes.push(...c.nodes);
  }
  for (const t of g.targets || []) nodes.push({ id: t });
  for (const n of nodes) {
    const ref = resolveRef(n.id);
    if (ref) ids.add(ref.type);
    else if (S.ix.types.has(n.id)) ids.add(n.id);
  }
  for (const f of g.files || []) {
    for (const t of S.model.types) if (t.file === f.path || t.file === f) ids.add(t.id);
  }
  return ids;
}
function setGroupFocus(id) {
  S.groupFocus = S.groupFocus === id ? null : id;
  if (S.groupFocus) { S.opts.focus = false; $('#optFocus').checked = false; }
  renderChanges();
  S._fitted = false;
  layoutMap();
}

// ---------------------------------------------------------------------------------------------------------
// changes panel
function renderChanges() {
  const box = $('#tab-changes'), M = S.model, ix = S.ix, meta = M.meta;
  const si = meta.scopeInfo || {};
  let h = `<div class="scope-title">${esc(meta.label || meta.scope)}</div><div class="scope-sub">${esc(meta.repo)} · ${esc(meta.branch || '')} ${meta.head ? '@ ' + esc(meta.head) : ''}${si.url ? ` · <a href="${esc(si.url)}" target="_blank" rel="noreferrer">open PR</a>` : ''}${si.author ? ' · ' + esc(si.author) : ''}<br>${meta.baseLabel ? `${esc(meta.baseLabel)} → ${esc(meta.headLabel)}` : esc(meta.headLabel || '')} · ${esc(meta.generatedAt)}</div>`;
  if (!M.summary) {
    if (collage()) h += printPlate(meta.repo || 'archlens', 'left');
    h += `<div class="empty">No change overlay in this view.${SERVER ? ' Pick “Uncommitted changes”, a branch or a pull request in the top bar.' : ''}</div>`;
    box.innerHTML = h;
    return;
  }
  const s = M.summary;
  h += `<div class="summary">
    <div class="box"><div class="k">files</div><div class="v">${s.files} <span class="nums"><span class="a">+${s.adds}</span> <span class="r">−${s.dels}</span></span></div></div>
    <div class="box"><div class="k">types</div><div class="v"><span class="a">+${s.types.added}</span><span class="m">~${s.types.modified}</span><span class="r">−${s.types.removed}</span></div></div>
    <div class="box"><div class="k">members</div><div class="v"><span class="a">+${s.members.added}</span><span class="m">~${s.members.modified}</span><span class="r">−${s.members.removed}</span></div></div></div>`;
  if (!ix.hasChanges && !(M.otherChanges || []).length && !s.files) {
    if (collage()) h += printPlate(meta.repo || 'archlens', 'left');
    h += `<div class="empty">Nothing changed in this scope.</div>`;
    box.innerHTML = h;
    return;
  }
  h += `<button class="btn focus-btn ${S.opts.focus ? 'on' : ''}" data-act="focus">${S.opts.focus ? '◉ Showing only changes — show everything' : '◎ Focus the map on changes'}</button>`;
  if (ix.impacted.size) h += `<div class="muted" style="margin:-6px 0 10px;font-size:12px"><span class="dot impacted"></span> ${ix.impacted.size} unchanged types depend on changed code</div>`;
  const groups = groupList();
  if (groups.length) {
    const goal = (M.notes && M.notes.goal) || (M.goal && (M.goal.title || M.goal.text)) || '';
    h += `<div class="ch-mod"><span>groups</span><span>${groups.length}</span></div>`;
    if (goal) h += `<div class="muted" style="margin:0 0 8px;font-size:12px">${esc(goal)}</div>`;
    h += `<div class="group-list">`;
    groups.forEach((g, i) => {
      const color = g.color || GROUP_COLORS[i % GROUP_COLORS.length];
      const n = (g.targets || []).length || ((clusterList().find(c => (g.clusters || []).includes(c.id)) || {}).nodes || []).length;
      h += `<div class="group-chip ${S.groupFocus === g.id ? 'on' : ''}" data-group="${esc(g.id)}" style="--g:${color}">
        <span class="swatch"></span><div><div class="gt">${esc(g.title || g.id)}</div>
        <div class="gs">${n} change${n === 1 ? '' : 's'}${g.fitsGoal === false ? ' · does not fit the goal' : ''}</div></div>
        ${g.suggestSplit ? '<span class="badge">suggest split</span>' : ''}</div>`;
    });
    h += `</div>`;
  }
  const findings = M.findings || [];
  if (findings.length) {
    h += `<div class="ch-mod"><span>rule findings</span><span>${findings.length}</span></div>`;
    for (const f of findings) {
      const tgt = (f.targets || [])[0] || '';
      h += `<div class="finding-row" data-finding="${esc(tgt)}" title="${esc((f.evidence || [])[0] || f.rule)}"><span class="sev">${esc(f.severity)}</span><span>${esc(f.message)}</span></div>`;
    }
  }
  for (const mod of M.modules) {
    const types = M.types.filter(t => t.module === mod.id && t.status);
    if (!types.length) continue;
    h += `<div class="ch-mod"><span>${esc(mod.name)}</span><span>${types.length}</span></div>`;
    types.sort((a, b) => STATUS.indexOf(a.status) - STATUS.indexOf(b.status) || nameOf(a.id).localeCompare(nameOf(b.id)));
    for (const t of types) {
      h += `<div class="ch-type" data-goto="${esc(t.id)}" title="${esc(t.id)}"><span class="dot ${t.status}"></span><span class="ki ${esc(t.kind)}" style="width:15px;height:15px;font-size:9px">${KIND_LETTER[t.kind] || '?'}</span><span class="nm">${esc(t.synthetic ? t.name : t.name)}</span>${t.movedFrom ? '<span class="muted">moved</span>' : ''}</div>`;
      const ms = (ix.typeMembers.get(t.id) || []).filter(m => m.status);
      if (t.status !== 'added' && t.status !== 'removed') {
        for (const m of ms.slice(0, 30)) h += `<div class="ch-mem" data-member="${esc(m.id)}"><span class="dot ${m.status}"></span><span class="nm">${esc(m.kind === 'endpoint' ? m.name : m.name + (['method', 'function', 'ctor', 'component'].includes(m.kind) ? '()' : ''))}</span></div>`;
        if (ms.length > 30) h += `<div class="ch-mem muted">+${ms.length - 30} more</div>`;
      }
    }
  }
  const srcFiles = M.files.filter(f => f.status);
  const files = [...srcFiles, ...(M.otherChanges || [])];
  if (files.length) {
    h += `<div class="ch-mod"><span>files</span><span>${files.length}</span></div>`;
    for (const f of files.sort((a, b) => a.path.localeCompare(b.path))) {
      h += `<div class="ch-file" title="${esc(f.oldPath ? f.oldPath + ' → ' + f.path : f.path)}"><span class="stl ${esc(f.status)}">${esc(f.status)}</span><span class="nm">${esc(f.path)}</span><span class="nums"><span class="a">+${f.adds || 0}</span> <span class="r">−${f.dels || 0}</span></span></div>`;
    }
  }
  box.innerHTML = h;
}
function wireLeft() {
  $('#tab-changes').addEventListener('click', ev => {
    const t = ev.target;
    if (t.closest('[data-act="focus"]')) { setFocus(!S.opts.focus); return; }
    const grp = t.closest('[data-group]'); if (grp) { setGroupFocus(grp.dataset.group); return; }
    const finding = t.closest('[data-finding]'); if (finding && finding.dataset.finding) {
      const ref = resolveRef(finding.dataset.finding);
      if (ref) { if (ref.member) selectMember(ref.member, { center: true }); else selectType(ref.type, { center: true }); }
      return;
    }
    const mem = t.closest('[data-member]'); if (mem) { selectMember(mem.dataset.member, { center: true }); return; }
    const go = t.closest('[data-goto]'); if (go) selectType(go.dataset.goto, { center: true });
  });
  $('#tab-explorer').addEventListener('click', ev => {
    const go = ev.target.closest('[data-goto]'); if (go) selectType(go.dataset.goto, { center: true });
    const mod = ev.target.closest('[data-module]'); if (mod) { ev.preventDefault(); selectModule(mod.dataset.module); }
  });
  $('#tab-explorer').addEventListener('input', ev => { if (ev.target.classList.contains('filter')) filterExplorer(ev.target.value); });
  $$('.tab').forEach(b => b.addEventListener('click', () => {
    $$('.tab').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab-body').forEach(x => { x.hidden = x.id !== 'tab-' + b.dataset.tab; });
  }));
}
function renderExplorer() {
  const ix = S.ix;
  let h = '<input class="filter" placeholder="Filter types…">';
  for (const mod of S.model.modules) {
    const types = S.model.types.filter(t => t.module === mod.id);
    if (!types.length) continue;
    const groups = new Map();
    types.forEach(t => { const k = groupKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
    h += `<details class="tree" open><summary><b>${esc(mod.name)}</b> <span class="muted">${types.length}</span> <a data-module="${esc(mod.id)}" class="muted">ⓘ</a></summary>`;
    for (const [k, ts] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      h += `<details ${groups.size < 4 ? 'open' : ''}><summary class="muted">${esc(groupLabel(k, mod))} (${ts.length})</summary>`;
      for (const t of ts.sort((a, b) => a.name.localeCompare(b.name))) {
        const st = typeStatus(t);
        h += `<div class="leaf" data-goto="${esc(t.id)}" data-name="${esc(t.name.toLowerCase())}"><span class="ki ${esc(t.kind)}" style="width:15px;height:15px;font-size:9px">${KIND_LETTER[t.kind] || '?'}</span>${esc(t.name)}${st ? ` <span class="dot ${st}"></span>` : ''}</div>`;
      }
      h += '</details>';
    }
    h += '</details>';
  }
  $('#tab-explorer').innerHTML = h;
  micFor($('#tab-explorer .filter'), { squash: true, title: 'Say a type name' });
  void ix;
}
function filterExplorer(q) {
  q = q.toLowerCase();
  $$('#tab-explorer .leaf').forEach(l => { l.hidden = q && !l.dataset.name.includes(q); });
  if (q) $$('#tab-explorer details').forEach(d => { d.open = true; });
}
function setFocus(on) {
  S.opts.focus = on; $('#optFocus').checked = on; saveOpts();
  renderChanges();
  S._fitted = false;
  layoutMap();
}

// ---------------------------------------------------------------------------------------------------------
// search
function wireSearch() {
  const input = $('#search'), box = $('#searchResults');
  let results = [], active = 0;
  const render = () => {
    box.hidden = !results.length;
    box.innerHTML = results.map((r, i) => `<div class="sr ${i === active ? 'active' : ''}" data-i="${i}">${r.html}<span class="where">${esc(r.where)}</span></div>`).join('');
  };
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    results = []; active = 0;
    if (q.length < 2) { render(); return; }
    const score = n => { const s = n.toLowerCase(); return s === q ? 0 : s.startsWith(q) ? 1 : s.includes(q) ? 2 : 9; };
    for (const t of S.model.types) {
      const sc = score(simple(t.name)) <= 2 ? score(simple(t.name)) : score(t.name);
      if (sc < 9) results.push({ sc, kind: 0, id: t.id, html: `<span class="ki ${esc(t.kind)}" style="width:15px;height:15px;font-size:9px">${KIND_LETTER[t.kind] || '?'}</span><b>${esc(t.name)}</b>${t.status ? `<span class="dot ${t.status}"></span>` : ''}`, where: (S.ix.modules.get(t.module) || {}).name || '' });
    }
    for (const m of S.model.members) {
      const sc = score(m.name);
      if (sc < 9) results.push({ sc, kind: 1, member: m.id, html: `<span class="mi ${esc(m.kind)}" style="width:15px;text-align:center;font:600 11px var(--mono)">${MEMBER_ICON[m.kind] ?? '·'}</span>${esc(short(m.name, 50))}${m.status ? `<span class="dot ${m.status}"></span>` : ''}`, where: nameOf(m.t) });
    }
    results.sort((a, b) => a.sc - b.sc || a.kind - b.kind);
    results = results.slice(0, 40);
    render();
  });
  const choose = i => {
    const r = results[i];
    if (!r) return;
    box.hidden = true; input.blur();
    if (r.member) selectMember(r.member, { center: S.view === 'map' }); else selectType(r.id, { center: S.view === 'map' });
  };
  // say a name: results show as you speak; Enter or a click picks one
  micFor(input, { squash: true, title: 'Say a type or member name', onFinal: () => { input.focus(); render(); } });
  input.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown') { active = Math.min(results.length - 1, active + 1); render(); ev.preventDefault(); }
    if (ev.key === 'ArrowUp') { active = Math.max(0, active - 1); render(); ev.preventDefault(); }
    if (ev.key === 'Enter') choose(active);
    if (ev.key === 'Escape') { box.hidden = true; input.blur(); }
  });
  box.addEventListener('mousedown', ev => { const r = ev.target.closest('.sr'); if (r) { ev.preventDefault(); choose(+r.dataset.i); } });
  input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 150));
  input.addEventListener('focus', () => { if (results.length) box.hidden = false; });
}

// ---------------------------------------------------------------------------------------------------------
// flow view: call graph from one or more members, through messages to their consumers
function setView(v) {
  S.view = v;
  $('#viewMap').classList.toggle('active', v === 'map');
  $('#viewFlow').classList.toggle('active', v === 'flow');
  $('#viewport').hidden = v !== 'map';
  $('#flowport').hidden = v !== 'flow';
  scheduleNotes();
  if (v === 'flow') {
    if (!S.flow.roots.length) {
      const sel = S.sel.member || (S.sel.type && ((S.ix.typeMembers.get(S.sel.type) || []).find(m => m.calls && m.calls.length) || {}).id);
      if (sel) S.flow.roots = [sel];
    }
    layoutFlow();
  }
}
function openFlow(ids) { S.flow.roots = ids.filter(id => S.ix.members.has(id)); S.flow.tf = null; setView('flow'); }
function consumerEntry(typeId) {
  const ms = S.ix.typeMembers.get(typeId) || [];
  return ms.find(m => /^(Consume|ConsumeAsync|Handle|HandleAsync|HandleMessage|Process)$/.test(m.name)) ||
    ms.find(m => m.kind === 'ctor' && m.calls && m.calls.length) || null;
}
function buildFlow() {
  const ix = S.ix, F = S.flow, nodes = new Map(), edges = [], LIMIT = 180;
  const addNode = (id, data) => { if (!nodes.has(id) && nodes.size < LIMIT) nodes.set(id, data); return nodes.has(id); };
  const queue = [];
  for (const r of F.roots) if (addNode(r, { kind: 'member', id: r, depth: 0, root: true })) queue.push([r, 0]);
  const seenEdge = new Set();
  const addEdge = (s, t, k, label) => { const key = s + '>' + t; if (seenEdge.has(key) || s === t) return; seenEdge.add(key); edges.push({ s, t, k, label }); };
  while (queue.length) {
    const [id, d] = queue.shift();
    if (d >= F.depth) continue;
    const node = nodes.get(id);
    if (node.kind === 'msg') {
      for (const tid of ix.msgCons.get(node.name) || []) {
        const entry = consumerEntry(tid);
        const target = entry ? entry.id : 'type:' + tid;
        if (addNode(target, entry ? { kind: 'member', id: entry.id, depth: d + 1 } : { kind: 'type', id: tid, depth: d + 1 })) {
          addEdge(id, target, 'message');
          if (entry) queue.push([target, d + 1]);
        }
      }
      continue;
    }
    if (node.kind !== 'member') continue;
    const m = ix.members.get(id);
    for (const c of m.calls || []) {
      if (c[4] && ix.members.has(c[4])) {
        if (addNode(c[4], { kind: 'member', id: c[4], depth: d + 1 })) { addEdge(id, c[4], c[3]); queue.push([c[4], d + 1]); }
      } else if (F.external && d === 0 && c[3] !== 'route') {
        const xid = 'x:' + (c[1] || '') + '.' + c[0];
        if (addNode(xid, { kind: 'ext', label: (c[1] && c[1] !== '…' ? c[1] + '.' : '') + c[0], depth: d + 1 })) addEdge(id, xid, 'ext');
      }
    }
    if (F.messages) {
      for (const [name] of m.pub || []) {
        const mid = 'msg:' + name;
        if (addNode(mid, { kind: 'msg', name, depth: d + 1 })) { addEdge(id, mid, 'message'); queue.push([mid, d + 1]); }
        else addEdge(id, mid, 'message');
      }
    }
  }
  if (F.callers) {
    for (const r of F.roots) {
      for (const c of ix.callers.get(r) || []) {
        if (addNode(c.from, { kind: 'member', id: c.from, depth: -1, caller: true })) addEdge(c.from, r, 'call');
        else addEdge(c.from, r, 'call');
      }
      const m = ix.members.get(r);
      const t = m && ix.types.get(m.t);
      if (t && consumerEntry(t.id) && consumerEntry(t.id).id === r) {
        for (const [name] of t.consumes || []) {
          const mid = 'msg:' + name;
          if (addNode(mid, { kind: 'msg', name, depth: -1 })) addEdge(mid, r, 'message');
          for (const pub of ix.msgPub.get(name) || []) if (addNode(pub, { kind: 'member', id: pub, depth: -2, caller: true })) addEdge(pub, mid, 'message');
        }
      }
    }
  }
  return { nodes, edges };
}
function flowLabel(n) {
  const ix = S.ix;
  if (n.kind === 'member') {
    const m = ix.members.get(n.id), t = ix.types.get(m.t);
    const r = rowLabel(m);
    return { top: (t.synthetic ? t.name : simple(t.name)), main: m.kind === 'endpoint' ? r.name : m.name + (['method', 'function', 'ctor', 'component'].includes(m.kind) ? '()' : ''), verb: r.verb, status: memberStatus(m), kind: t.kind };
  }
  if (n.kind === 'msg') return { top: 'message', main: '✉ ' + n.name, status: null };
  if (n.kind === 'type') { const t = ix.types.get(n.id); return { top: t.kind, main: simple(t.name), status: typeStatus(t), kind: t.kind }; }
  return { top: 'external', main: n.label, status: null };
}
async function layoutFlow() {
  const world = $('#flowworld');
  const F = S.flow;
  if (!F.roots.length) {
    world.innerHTML = '';
    $('#flowview').querySelector('.fempty') || $('#flowview').appendChild(el('div', 'fempty', 'Select a member (or double-click one on the map) to see what it calls, which messages it sends and who handles them.'));
    $('#flowTitle').textContent = 'Flow';
    return;
  }
  const fe = $('#flowview .fempty'); if (fe) fe.remove();
  const { nodes, edges } = buildFlow();
  const r0 = S.ix.members.get(F.roots[0]);
  $('#flowTitle').textContent = 'Flow from ' + (F.roots.length > 1 ? nameOf(r0.t) + ` (${F.roots.length} members)` : nameOf(r0.t) + '.' + r0.name) + ` — ${nodes.size} steps`;
  busy(true, 'Laying out flow…');
  await nextFrame();
  const sizes = new Map(), G = geo();
  for (const [id, n] of nodes) {
    const L = flowLabel(n);
    const w = clamp(Math.max(textWidth(L.main, G.step()) + (L.verb ? 46 : 22), textWidth(L.top, G.stepTop()) + 40) + G.stepRoom, 120, 420);
    sizes.set(id, { w, h: G.stepH, L });
  }
  const graph = { id: 'flow', layoutOptions: { 'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.spacing.nodeNode': '16',
    'elk.layered.spacing.nodeNodeBetweenLayers': '70', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES', 'elk.separateConnectedComponents': 'false' },
    children: [...nodes.keys()].map(id => ({ id, width: sizes.get(id).w, height: G.stepH })),
    edges: edges.map((e, i) => ({ id: 'f' + i, sources: [e.s], targets: [e.t] })) };
  let res;
  try { res = await elk.layout(graph); } catch (err) { busy(false); toast('Flow layout failed: ' + err.message, 'error'); return; }
  busy(false);
  world.innerHTML = '';
  S.flow.boxes = new Map();
  let W = 0, H = 0;
  for (const c of res.children) { S.flow.boxes.set(c.id, { x: c.x, y: c.y, w: c.width, h: c.height }); W = Math.max(W, c.x + c.width); H = Math.max(H, c.y + c.height); }
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.classList.add('edges'); svg.setAttribute('width', W + 200); svg.setAttribute('height', H + 200);
  svg.innerHTML = `<defs>${['calls', 'message', 'uses'].map(k => `<marker id="fk-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--e-${k})"/></marker>`).join('')}</defs>`;
  if (collage()) printFlowGround(world, W, H);
  world.appendChild(svg);
  let printed = 0;
  for (const e of edges) {
    const a = S.flow.boxes.get(e.s), b = S.flow.boxes.get(e.t);
    if (!a || !b) continue;
    const sx = a.x + a.w, sy = a.y + a.h / 2, tx = b.x, ty = b.y + b.h / 2;
    const back = tx < sx;
    const c = Math.max(30, Math.abs(tx - sx) * 0.45);
    const d = back ? `M${a.x + a.w / 2},${a.y + a.h} C${a.x + a.w / 2},${a.y + a.h + 60} ${b.x + b.w / 2},${b.y + b.h + 60} ${b.x + b.w / 2},${b.y + b.h}` : `M${sx},${sy} C${sx + c},${sy} ${tx - c},${ty} ${tx},${ty}`;
    const k = e.k === 'message' ? 'message' : e.k === 'ext' ? 'uses' : 'calls';
    const p = document.createElementNS(SVGNS, 'path');
    if (collage() && k === 'message') printMessage(svg, d, 'flow-band');
    p.setAttribute('d', d); p.setAttribute('class', `edge ${k}`); p.setAttribute('marker-end', `url(#fk-${k})`);
    svg.appendChild(p);
  }
  for (const [id, n] of nodes) {
    const b = S.flow.boxes.get(id), { L } = sizes.get(id);
    const d = el('div', 'fnode' + (n.root ? ' root' : '') + (L.status ? ' ' + L.status : '') + (n.kind === 'msg' ? ' msg' : '') + (n.kind === 'ext' ? ' ext' : '') + (n.caller ? ' caller' : ''));
    Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    d.innerHTML = `<div class="ft">${L.kind ? `<span class="ki ${esc(L.kind)}" style="width:12px;height:12px;font-size:8px">${KIND_LETTER[L.kind] || '?'}</span>` : ''}${esc(L.top)}${L.status ? ` <span class="dot ${L.status}"></span>` : ''}</div><div class="fm">${L.verb ? `<span class="verb ${esc(L.verb)}">${esc(L.verb)}</span>` : ''}${esc(L.main)}</div>`;
    if (collage()) d.insertAdjacentHTML('afterbegin', stepPicture(n, L, printed++));
    d.dataset.id = id;
    if (n.kind === 'member') {
      d.addEventListener('click', ev => { ev.stopPropagation(); if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { togglePick('m', id); d.classList.toggle('picked', Pick.items.has('m:' + id)); } else selectMember(id); });
      d.addEventListener('dblclick', ev => { ev.stopPropagation(); openFlow([id]); });
    } else if (n.kind === 'type') d.addEventListener('click', ev => { ev.stopPropagation(); selectType(n.id); });
    world.appendChild(d);
  }
  if (!S.flow.tf) {
    const port = $('#flowview').getBoundingClientRect();
    const k = clamp(Math.min((port.width - 60) / W, (port.height - 60) / H), 0.2, 1.15);
    S.flow.tf = { k, x: Math.max(30, (port.width - W * k) / 2), y: Math.max(30, (port.height - H * k) / 2) };
  }
  applyFlowTransform();
  markFlowSelection();
}
function applyFlowTransform() { const { x, y, k } = S.flow.tf || { x: 0, y: 0, k: 1 }; $('#flowworld').style.transform = `translate(${x}px,${y}px) scale(${k})`; }
function markFlowSelection() { $$('#flowworld .fnode').forEach(n => n.classList.toggle('selected', n.dataset.id === S.sel.member)); }

// ---------------------------------------------------------------------------------------------------------
// change explanations over the whole map: every place that changed gets a number on the map and a callout at
// the side saying what changed, the lines that changed, and why. Callouts live in screen space in two columns,
// so they stay readable at any zoom and never cover each other; thin leaders tie each one to its place, and
// yellow arrows follow the story from one step to the next.
const PEN = { feature: 'var(--pen-feature)', flow: 'var(--pen-flow)', refactor: 'var(--pen-refactor)', risk: 'var(--pen-risk)', info: 'var(--pen-info)' };
const STORY = 'var(--story)';
const N = { data: null, items: [], raf: 0, links: [] };
const COL_W = 340, COL_GAP = 12;
const WORDS = { why: 'Why', notes: 'notes', play: '▶ Play with narration', stop: '■ Stop', auto: 'automatic, from the diff', ai: 'reviewer notes', hide: 'N hides them',
  stale: 'The code changed after these notes were written — they may be out of date.',
  kinds: { feature: 'new behaviour', flow: 'flow', refactor: 'clean-up', risk: 'watch out', info: 'info' } };
const words = () => WORDS;
// the notes' own language (a BCP 47 code such as en), used for the narrator's voice
const notesLang = () => (N.data && N.data.lang) || 'en';

function resolveRef(ref) {
  const ix = S.ix;
  if (ix.members.has(ref)) return { type: ix.members.get(ref).t, member: ref };
  if (ix.types.has(ref)) return { type: ref, member: null };
  let best = null;
  for (const t of S.model.types) {
    const names = [t.name, t.synthetic ? t.name : simple(t.name)];
    if (names.includes(ref)) return { type: t.id, member: null };
    for (const n of names) {
      if (!ref.startsWith(n + '.')) continue;
      const rest = ref.slice(n.length + 1).replace(/\(\)$/, '');
      const ms = ix.typeMembers.get(t.id) || [];
      const m = ms.find(x => x.name === rest) || ms.find(x => x.name.startsWith(rest)) || ms.find(x => x.name.includes(rest));
      if (m) return { type: t.id, member: m.id };
      best = best || { type: t.id, member: null };
    }
  }
  return best;
}
const TRIVIAL = /^[\s{}();,\][]*$/;
function excerpt(m, max) {
  // the few changed lines that say the most: real +/- lines for a modification, the working lines of new code
  const out = [], clip = s => short(s.trim(), 64);
  if (m.status === 'modified' && m.diff) {
    const bl = linesOf(m.baseFile, true) || [], hl = linesOf(m.file) || [];
    for (const [tag, i1, i2, j1, j2] of m.diff) {
      if (tag === 'e') continue;
      for (let k = i1; k < i2; k++) { const s = bl[m.baseLine + k - 1]; if (s != null && !TRIVIAL.test(s)) out.push(['del', clip(s)]); }
      for (let k = j1; k < j2; k++) { const s = hl[m.line + k - 1]; if (s != null && !TRIVIAL.test(s)) out.push(['add', clip(s)]); }
    }
  } else if (m.status === 'added' || m.status === 'removed') {
    const base = m.status === 'removed', lines = (base ? linesOf(m.baseFile, true) : linesOf(m.file)) || [];
    const from = base ? m.baseLine : m.line, to = base ? m.baseEnd : m.end, body = [];
    for (let i = from; i <= to; i++) { const s = lines[i - 1]; if (s != null && !TRIVIAL.test(s) && !/^\s*(\/\/|\/\*|\*|#|\[)/.test(s)) body.push(s); }
    const rest = body.length > 2 ? body.slice(1) : body;
    const strong = rest.filter(s => /Publish|Send|await|return|throw|=|\(/.test(s));
    (base ? body : (strong.length ? strong : rest)).forEach(s => out.push([base ? 'del' : 'add', clip(s)]));
  }
  return out.slice(0, max);
}
function noteCode(n, targets) {
  if (Array.isArray(n.code) && n.code.length) {
    return n.code.slice(0, 5).map(s => { const t = String(s); return [t.startsWith('-') || t.startsWith('−') ? 'del' : t.startsWith('+') ? 'add' : 'ctx', short(t.replace(/^[+\-−]\s?/, ''), 64)]; });
  }
  const lines = [];
  for (const t of targets) {
    const ms = t.member ? [S.ix.members.get(t.member)] : (S.ix.typeMembers.get(t.type) || []).filter(m => m.status);
    for (const m of ms) { if (m && lines.length < 4) lines.push(...excerpt(m, 4 - lines.length)); }
  }
  return lines;
}
function whereLabel(targets) {
  return [...new Set(targets.map(t => {
    const m = t.member && S.ix.members.get(t.member);
    return m ? `${nameOf(t.type)} › ${m.name}` : nameOf(t.type);
  }))].slice(0, 2).join(' · ');
}
function autoNotes() {
  if (!S.ix.hasChanges) return null;
  const walk = S.model.walk || [];
  if (walk.length) {
    const notes = walk.map((step, i) => ({
      id: 'w' + i, targets: step.targets || [], kind: 'flow',
      title: step.title, text: step.text, before: step.before, after: step.after,
      code: step.code ? [step.code] : [], why: step.why || '',
    }));
    const links = notes.slice(1).map((note, i) => ({ from: notes[i].id, to: note.id, label: 'then' }));
    return { title: S.model.meta.label, summary: walk.slice(0, 3).map(step => step.text).join(' '), notes, links, auto: true };
  }
  const rank = t => (t.status === 'added' ? 0 : t.status === 'modified' ? 1 : 2);
  const types = S.model.types.filter(t => t.status && !isTestType(t))
    .map(t => ({ t, n: (S.ix.typeMembers.get(t.id) || []).filter(m => m.status).length }))
    .sort((a, b) => rank(a.t) - rank(b.t) || b.n - a.n).slice(0, 8);
  const sign = { added: '+', modified: '~', removed: '−' };
  const notes = types.map(({ t }, i) => {
    const ms = (S.ix.typeMembers.get(t.id) || []).filter(m => m.status);
    return { id: 'a' + i, targets: [t.id], kind: t.status === 'removed' ? 'risk' : t.status === 'added' ? 'feature' : 'refactor',
      title: `${nameOf(t.id)}: ${t.status}`,
      text: ms.slice(0, 5).map(m => `${sign[m.status]} ${m.name}`).join(', ') + (ms.length > 5 ? ` … +${ms.length - 5}` : '') };
  });
  return { title: S.model.meta.label, summary: 'These callouts only list what changed. They are not an explanation yet. Run archlens explain for the short version, or write notes from the digest.', notes, links: [], auto: true };
}
function prepareNotes() {
  const layer = $('#notes');
  layer.querySelectorAll('.note, .story, .link-label').forEach(e => e.remove());
  N.items = [];
  const reviewer = S.opts.notes
    ? (S.model && S.model.notes && Array.isArray(S.model.notes.notes) && S.model.notes.notes.length ? S.model.notes : autoNotes())
    : null;
  const findings = S.opts.findings && S.model && S.model.ruleNotes && S.model.ruleNotes.notes || [];
  let data = reviewer;
  if (findings.length) {
    const base = data || { title: S.model.meta.label, summary: '', notes: [], links: [] };
    data = { ...base, notes: [...(base.notes || []), ...findings.map(n => ({ ...n, finding: true }))] };
  }
  N.data = data;
  for (const c of S.dom.cards.values()) c.classList.remove('noted');
  if (!data) { scheduleNotes(); return; }
  const W = words();
  data.notes.forEach((n, i) => {
    const targets = (n.targets || []).map(resolveRef).filter(Boolean);
    const kind = PEN[n.kind] ? n.kind : 'info';
    const code = noteCode(n, targets);
    const d = el('div', `note k-${kind}${n.finding ? ' finding' : ''}`);
    const gcol = n.group ? groupColor(n.group) : (n.finding ? 'var(--pen-risk)' : PEN[kind]);
    d.style.setProperty('--pen', gcol);
    d.innerHTML = `<div class="nh"><span class="nn">${i + 1}</span><span class="nt">${esc(n.title || '')}</span><span class="nk">${esc(W.kinds[kind])}</span></div>
      ${targets.length ? `<div class="nwhere">${esc(whereLabel(targets))}</div>` : ''}
      ${n.text ? `<div class="nx">${esc(n.text)}</div>` : ''}
      ${n.before || n.after ? `<div class="nba">${n.before ? `<div><b>Before:</b> ${esc(n.before)}</div>` : ''}${n.after ? `<div><b>After:</b> ${esc(n.after)}</div>` : ''}</div>` : ''}
      ${code.length ? `<div class="ncode">${code.slice(0, 1).map(([c, s]) => `<div class="${c}">${c === 'add' ? '+' : c === 'del' ? '−' : ' '} ${esc(s)}</div>`).join('')}</div>` : ''}
      ${n.why ? `<div class="nw"><b>${W.why}:</b> ${esc(n.why)}</div>` : ''}`;
    d.title = 'Open the code and the full diff';
    d.addEventListener('click', ev => { ev.stopPropagation(); const t = targets[0]; if (t) { if (t.member) selectMember(t.member); else selectType(t.type); } });
    d.addEventListener('pointerenter', () => { N.hover = i; scheduleNotes(); });
    d.addEventListener('pointerleave', () => { N.hover = null; scheduleNotes(); });
    layer.appendChild(d);
    for (const t of targets) { const c = S.dom.cards.get(t.type); if (c) c.classList.add('noted'); }
    N.items.push({ n, i, targets, kind, el: d });
  });
  const story = el('div', 'story');
  story.style.width = COL_W + 'px';
  const kindsUsed = [...new Set(N.items.map(it => it.kind))];
  const groups = groupList();
  const goal = (data.goal || (S.model.goal && (S.model.goal.title || S.model.goal.text)) || '');
  story.innerHTML = `<div class="st">${esc(data.title || 'Change')}</div>${goal ? `<div class="ss">${esc(goal)}</div>` : ''}${data.summary ? `<div class="ss">${esc(data.summary)}</div>` : ''}
    ${data.stale ? `<div class="stale">${esc(W.stale)}</div>` : ''}
    ${groups.length ? `<div class="legend">${groups.map((g, i) => `<span><i style="background:${g.color || GROUP_COLORS[i % GROUP_COLORS.length]}"></i>${esc(g.title || g.id)}</span>`).join('')}</div>` : ''}
    <div class="legend">${kindsUsed.map(k => `<span><i style="background:${PEN[k]}"></i>${esc(W.kinds[k])}</span>`).join('')}${N.links || (data.links || []).length ? `<span><i class="story-line"></i>order of steps</span>` : ''}</div>
    <div class="sh">${data.auto ? W.auto : W.ai} · ${data.notes.length} ${W.notes} · ${W.hide}</div>
    <button class="btn small play" type="button">${W.play}</button>
    <div class="sh stepnow"></div>
    <button class="btn small prev" type="button">Previous step</button>
    <button class="btn small next" type="button">Next step</button>
    <button class="btn small allsteps" type="button">Show all steps</button>
    <div class="note-list" hidden></div>`;
  story.addEventListener('pointerdown', ev => ev.stopPropagation());
  story.querySelector('.play').addEventListener('click', () => (Play.on ? stopPlay() : startPlay()));
  const walk = dir => {
    const items = N.items.filter(it => !it.n.finding);
    if (!items.length) return;
    const at = S.storyStep == null ? (dir > 0 ? -1 : 0) : S.storyStep;
    const nextIndex = Math.max(0, Math.min(items.length - 1, at + dir));
    S.storyStep = nextIndex;
    const it = items[S.storyStep];
    N.hover = it.i;
    const following = items[S.storyStep + 1];
    const line = story.querySelector('.stepnow');
    if (line) line.textContent = following
      ? `Step ${S.storyStep + 1} of ${items.length}. Next: ${following.n.title || 'the next step'}.`
      : `Step ${S.storyStep + 1} of ${items.length}. This is the last step.`;
    try { localStorage.setItem('archlens.step', JSON.stringify({ repo: S.model.meta.repo, step: S.storyStep, title: it.n.title || '' })); } catch (_) { /* no storage */ }
    const t = it.targets[0];
    if (t) { if (t.member) selectMember(t.member, { inspect: false, center: true }); else selectType(t.type, { inspect: false, center: true }); }
    N.items.forEach(other => other.el.classList.toggle('dimstep', other !== it && !other.n.finding));
    scheduleNotes();
  };
  story.querySelector('.next').addEventListener('click', () => walk(1));
  story.querySelector('.prev').addEventListener('click', () => walk(-1));
  story.querySelector('.allsteps').addEventListener('click', () => {
    S.storyStep = null;
    N.hover = null;
    N.items.forEach(other => other.el.classList.remove('dimstep'));
    const line = story.querySelector('.stepnow');
    if (line) line.textContent = '';
    scheduleNotes();
  });
  const list = story.querySelector('.note-list');
  if (list) {
    list.hidden = N.items.length < 9;
    list.replaceChildren(...N.items.map(it => {
      const row = el('button', 'note-jump', `${it.i + 1}. ${it.n.title || 'Note'}`);
      row.type = 'button';
      row.addEventListener('click', () => {
        const steps = N.items.filter(other => !other.n.finding);
        const at = steps.indexOf(it);
        if (at >= 0) S.storyStep = at;
        N.hover = it.i;
        N.items.forEach(other => other.el.classList.toggle('dimstep', other !== it));
        const t = it.targets[0];
        if (t) { if (t.member) selectMember(t.member, { inspect: false, center: true }); else selectType(t.type, { inspect: false, center: true }); }
        scheduleNotes();
      });
      return row;
    }));
  }
  try {
    const saved = JSON.parse(localStorage.getItem('archlens.step') || 'null');
    if (saved && S.model && saved.repo === S.model.meta.repo && saved.step != null) {
      S.storyStep = saved.step;
      const line = story.querySelector('.stepnow');
      if (line) line.textContent = `Stopped at: ${saved.title || 'a step'}. Next step continues from there.`;
    }
  } catch (_) { /* no storage */ }
  layer.appendChild(story);
  N.story = story;
  N.links = (data.links || []).map(l => {
    const a = N.items.find(x => x.n.id === l.from), b = N.items.find(x => x.n.id === l.to);
    if (!a || !b) return null;
    const lab = l.label ? el('div', 'link-label', esc(l.label)) : null;
    if (lab) layer.appendChild(lab);
    return { a, b, label: lab };
  }).filter(Boolean);
  scheduleNotes();
}
function targetRect(t) {
  let b = S.boxes.get(t.type);
  if (!b) { const ty = S.ix.types.get(t.type); b = ty && S.boxes.get(ty.module); if (!b) return null; return { x: b.x, y: b.y, w: b.w, h: Math.min(b.h, 64) }; }
  if (t.member && S.tf.k >= 0.42) {
    const row = S.dom.rows.get(t.member);
    if (row && row.offsetParent) return { x: b.x + 2, y: b.y + row.offsetTop, w: b.w - 4, h: row.offsetHeight };
  }
  return { x: b.x, y: b.y, w: b.w, h: b.h };
}
const toScreen = r => r && { x: r.x * S.tf.k + S.tf.x, y: r.y * S.tf.k + S.tf.y, w: r.w * S.tf.k, h: r.h * S.tf.k };
function union(rects) {
  if (!rects.length) return null;
  const x0 = Math.min(...rects.map(r => r.x)), y0 = Math.min(...rects.map(r => r.y));
  return { x: x0, y: y0, w: Math.max(...rects.map(r => r.x + r.w)) - x0, h: Math.max(...rects.map(r => r.y + r.h)) - y0 };
}
function scheduleNotes() { if (!N.raf) N.raf = requestAnimationFrame(renderNotes); }
function columnsFor(port) { return port.width >= 1150 ? 2 : 1; }
function placeNotes(port) {
  // callouts stand in a column on each side, ordered by the height of their place on the map
  const cols = columnsFor(port), H = port.height;
  const storyH = N.story ? N.story.offsetHeight + 16 : 0;
  const live = N.items.filter(it => it.U), off = N.items.filter(it => !it.U);
  const left = [], right = [];
  const need = it => it.el.offsetHeight + COL_GAP;
  const sum = list => list.reduce((a, it) => a + need(it), 0);
  // when the callouts do not fit, tighten them step by step: smaller text and shorter code first, then the
  // clean-ups fold to their title, then code goes; hovering a callout always shows all of it
  const layer = $('#notes'), capacity = cols === 2 ? 2 * H - storyH - 24 : H - 12;
  for (let level = 0; level <= 4; level++) {
    for (let l = 1; l <= 4; l++) layer.classList.toggle('l' + l, l <= level);
    if (sum(N.items) <= capacity * 0.98) break;
  }
  if (cols === 2) {
    const mid = port.width / 2, roomL = H - storyH - 12, roomR = H - 12;
    for (const it of live) (it.U.x + it.U.w / 2 < mid ? left : right).push(it);
    const central = list => list.reduce((b, it) => (!b || Math.abs(it.U.x + it.U.w / 2 - mid) < Math.abs(b.U.x + b.U.w / 2 - mid) ? it : b), null);
    for (let guard = 0; guard < 40; guard++) {
      if (sum(right) > roomR && right.length && sum(left) + need(central(right)) <= roomL + 1) left.push(right.splice(right.indexOf(central(right)), 1)[0]);
      else if (sum(left) > roomL && left.length && sum(right) + need(central(left)) <= roomR + 1) right.push(left.splice(left.indexOf(central(left)), 1)[0]);
      else break;
    }
  } else right.push(...live);
  const stack = (list, x, top) => {
    list.sort((a, b) => (a.U.y + a.U.h / 2) - (b.U.y + b.U.h / 2) || a.i - b.i);
    let y = top;
    for (const it of list) {
      const h = it.el.offsetHeight, want = it.U.y + Math.min(it.U.h, 40) / 2 - 20;
      it.pos = { x, y: Math.max(want, y), w: COL_W, h };
      y = it.pos.y + h + COL_GAP;
    }
    let bottom = H - 12;
    for (const it of [...list].reverse()) {
      if (it.pos.y + it.pos.h > bottom) it.pos.y = Math.max(top, bottom - it.pos.h);
      bottom = it.pos.y - COL_GAP;
    }
    list.forEach(it => { it.side = x < port.width / 2 ? 'left' : 'right'; });
  };
  stack(left, 12, storyH + 12);
  stack(right, port.width - COL_W - 12, 12);
  let y = 12 + right.reduce((m, it) => Math.max(m, it.pos.y + it.pos.h + COL_GAP), 0);
  for (const it of off) { it.pos = { x: port.width - COL_W - 12, y, w: COL_W, h: it.el.offsetHeight }; it.side = 'right'; y += it.pos.h + COL_GAP; }
}
function svgEl(tag, attrs) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function renderNotes() {
  N.raf = 0;
  const layer = $('#notes'), svg = $('#notesSvg');
  const show = !!(S.view === 'map' && N.data && N.data.notes.length && S.boxes.size && !Board.open);
  layer.hidden = !show;
  $('#world').classList.toggle('annotated', show);
  const noside = (show || Board.open) && !S.sideWanted;
  if ($('#layout').classList.contains('noside') !== noside) {
    $('#layout').classList.toggle('noside', noside);
    if (!S._sideFit && !Board.open) { S._sideFit = true; requestAnimationFrame(() => { S._sideFit = false; if (!(N.data && fitNotes())) fit(); }); }
    return;
  }
  if (!show) return;
  const port = $('#viewport').getBoundingClientRect();
  svg.setAttribute('width', port.width); svg.setAttribute('height', port.height);
  for (const it of N.items) { it.rects = it.targets.map(t => toScreen(targetRect(t))).filter(Boolean); it.U = union(it.rects); }
  for (const it of N.items) it.el.classList.remove('folded');
  placeNotes(port);
  const crowded = notesCrowded(port);
  layer.classList.toggle('crowded', crowded);
  const steps = N.items.filter(it => !it.n.finding);
  const stepped = S.storyStep != null ? steps[S.storyStep] : null;
  const active = N.hover != null ? N.hover : (stepped ? stepped.i : (crowded && N.items[0] ? N.items[0].i : null));
  if (crowded && active != null) {
    const keep = N.items.filter(it => it.i === active);
    const all = N.items;
    N.items = keep;
    placeNotes(port);
    N.items = all;
  }
  const list = N.story && N.story.querySelector('.note-list');
  if (list) list.hidden = !crowded && N.items.length < 9;
  svg.innerHTML = `<defs><marker id="nh-story" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${STORY}"/></marker></defs>`;
  const hover = N.hover;
  // the story: one step to the next, across the map
  for (const l of N.links) {
    const A = l.a.U, B = l.b.U;
    if (!A || !B || (crowded && active != null && l.a.i !== active && l.b.i !== active)) { if (l.label) l.label.hidden = true; continue; }
    const p1 = edgePoint(A, B.x + B.w / 2, B.y + B.h / 2, 8), p2 = edgePoint(B, A.x + A.w / 2, A.y + A.h / 2, 12);
    const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2, nx = -(p2.y - p1.y), ny = p2.x - p1.x, len = Math.hypot(nx, ny) || 1;
    const bend = Math.min(60, len * 0.18), cx = mx + nx / len * bend, cy = my + ny / len * bend;
    svg.appendChild(svgEl('path', { d: `M${p1.x},${p1.y} Q${cx},${cy} ${p2.x},${p2.y}`, fill: 'none', stroke: STORY, 'stroke-width': 2.6, 'marker-end': 'url(#nh-story)', opacity: hover == null || hover === l.a.i || hover === l.b.i ? 0.95 : 0.25 }));
    if (l.label) { l.label.hidden = false; l.label.style.left = (0.25 * p1.x + 0.5 * cx + 0.25 * p2.x) + 'px'; l.label.style.top = (0.25 * p1.y + 0.5 * cy + 0.25 * p2.y) + 'px'; }
  }
  for (const it of N.items) {
    const pen = PEN[it.kind], dim = hover != null && hover !== it.i, P = it.pos;
    const folded = crowded && active != null && it.i !== active;
    it.el.classList.toggle('folded', folded);
    it.el.classList.toggle('active', crowded && it.i === active);
    if (folded || !P) continue;
    it.el.style.left = P.x + 'px'; it.el.style.top = P.y + 'px';
    it.el.classList.toggle('dim', dim);
    it.el.classList.toggle('docked', !it.U);
    const g = svgEl('g', { opacity: dim ? 0.18 : 1 });
    for (const r of it.rects) {
      const small = r.w < 16 || r.h < 8;
      const ax = r.x + r.w / 2, ay = r.y + r.h / 2;
      // leader from the callout to the place
      const sx = it.side === 'left' ? P.x + P.w : P.x, sy = P.y + 20;
      const e = small ? { x: ax, y: ay } : edgePoint(r, sx, sy, 5);
      const c1 = sx + (it.side === 'left' ? 1 : -1) * Math.max(40, Math.abs(e.x - sx) * 0.4);
      g.appendChild(svgEl('path', { d: `M${sx},${sy} C${c1},${sy} ${e.x + (sx - e.x) * 0.15},${e.y} ${e.x},${e.y}`, fill: 'none', stroke: pen, 'stroke-width': 1.5, opacity: 0.8 }));
      if (small) g.appendChild(svgEl('circle', { cx: ax, cy: ay, r: 11, fill: 'none', stroke: pen, 'stroke-width': 2.5 }));
      else if (collage()) g.appendChild(svgEl('path', { d: Press.cut(Press.box(r.x - 6, r.y - 6, r.w + 12, r.h + 12), it.i + 3, .9, 12), fill: 'none', stroke: 'var(--text)', 'stroke-width': 2.6 }));
      else g.appendChild(svgEl('rect', { x: r.x - 4, y: r.y - 4, width: r.w + 8, height: r.h + 8, rx: 6, fill: pen, 'fill-opacity': 0.12, stroke: pen, 'stroke-width': 2 }));
    }
    // the note's number, pinned to its first place on the map
    const r0 = it.rects[0];
    if (r0) {
      const small = r0.w < 16 || r0.h < 8;
      const bx = small ? r0.x + r0.w / 2 + 12 : r0.x - 2, by = small ? r0.y + r0.h / 2 - 12 : r0.y - 2;
      g.appendChild(svgEl('circle', { cx: bx, cy: by, r: 10, fill: pen, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
      const tx = svgEl('text', { x: bx, y: by + 4, 'text-anchor': 'middle', fill: 'var(--note-ink)', 'font-size': 12, 'font-weight': 700, 'font-family': 'Segoe UI, system-ui, sans-serif' });
      tx.textContent = String(it.i + 1);
      g.appendChild(tx);
    }
    svg.appendChild(g);
  }
}
function notesCrowded(port) {
  const placed = N.items.filter(it => it.pos);
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i].pos;
    if (a.y < 2 || a.y + a.h > port.height - 2) return true;
    for (let j = i + 1; j < placed.length; j++) {
      const b = placed[j].pos;
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1) return true;
    }
  }
  return false;
}
function edgePoint(r, tx, ty, pad = 0) {
  // where the line from a rect's centre towards (tx, ty) leaves the rect, pushed out by pad
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = tx - cx, dy = ty - cy;
  if (!dx && !dy) return { x: cx, y: cy };
  const sx = dx ? (r.w / 2 + pad) / Math.abs(dx) : Infinity, sy = dy ? (r.h / 2 + pad) / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}
function fitWorld(r, pad) {
  const port = $('#viewport').getBoundingClientRect();
  const W = port.width - pad.left - pad.right, H = port.height - pad.top - pad.bottom;
  if (!r || W <= 0 || H <= 0) return;
  const k = clamp(Math.min(W / r.w, H / r.h), 0.04, 1);
  S.tf = { k, x: pad.left + (W - r.w * k) / 2 - r.x * k, y: pad.top + (H - r.h * k) / 2 - r.y * k };
  applyTransform();
}
function notePad() {
  const port = $('#viewport').getBoundingClientRect(), two = columnsFor(port) === 2;
  return { left: two ? COL_W + 60 : 30, right: COL_W + 60, top: 40, bottom: 40 };
}
function fitNotes() {
  // the whole project, framed between the two columns of callouts
  if (!S.bounds || !N.items.length) return false;
  fitWorld({ x: 0, y: 0, w: S.bounds.w, h: S.bounds.h }, notePad());
  return true;
}
// play: the camera flies to each place in turn while a voice reads its explanation, like a guided review
const Play = { on: false, i: 0, run: 0, anim: 0 };
if (window.speechSynthesis) speechSynthesis.getVoices(); // voices load lazily; ask early so the first note has one
function animateTo(target, ms = 750) {
  cancelAnimationFrame(Play.anim);
  if (Play.landed) Play.landed(); // a flight that another one replaces has ended too
  const from = { ...S.tf }, t0 = performance.now();
  return new Promise(resolve => {
    Play.landed = resolve;
    const step = now => {
      const p = Math.min(1, (now - t0) / ms), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      S.tf = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, k: from.k + (target.k - from.k) * e };
      applyTransform();
      if (p < 1) Play.anim = requestAnimationFrame(step); else resolve();
    };
    Play.anim = requestAnimationFrame(step);
  });
}
function frameFor(r, pad, maxK) {
  const port = $('#viewport').getBoundingClientRect();
  const W = port.width - pad.left - pad.right, H = port.height - pad.top - pad.bottom;
  const k = clamp(Math.min(W / r.w, H / r.h), 0.05, maxK);
  return { k, x: pad.left + (W - r.w * k) / 2 - r.x * k, y: pad.top + (H - r.h * k) / 2 - r.y * k };
}
function pickVoice(lang) {
  const voices = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
  const mine = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith(lang));
  return mine.find(v => /natural|online|neural/i.test(v.name)) || mine.find(v => /google/i.test(v.name)) || mine[0] || null;
}
function speak(text, lang, run) {
  return new Promise(resolve => {
    const readingTime = Math.min(16000, 1500 + text.length * 55);
    // without a voice for this language the tour still waits as long as it takes to read the note
    if (!window.speechSynthesis || !speechSynthesis.getVoices().length) { setTimeout(resolve, readingTime); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = pickVoice(lang); if (v) u.voice = v;
    u.rate = 1.02;
    let done = false;
    const t0 = performance.now();
    // a voice that "ends" at once did not really speak: give the reader the time instead
    const finish = () => { if (done) return; done = true; setTimeout(resolve, Math.max(0, Math.min(readingTime, text.length * 45) - (performance.now() - t0))); };
    u.onend = finish; u.onerror = () => setTimeout(finish, readingTime);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    // a voice that never reports its end must not stall the tour
    setTimeout(() => { if (Play.run === run) finish(); }, 4000 + text.length * 90);
  });
}
async function startPlay(from = 0) {
  if (!N.items.length) return;
  if (!S.opts.notes) toggleNotes(true);
  const run = ++Play.run;
  Play.on = true; Play.i = from;
  $('#notes').classList.add('playing');
  const W = words(), lang = notesLang();
  N.story && (N.story.querySelector('.play').textContent = W.stop);
  if (N.data.summary) { N.hover = null; scheduleNotes(); await speak(`${N.data.title || ''}. ${N.data.summary}`, lang, run); }
  for (let i = from; i < N.items.length && Play.run === run; i++) {
    Play.i = i;
    const it = N.items[i];
    const rects = it.targets.map(t => { const b = S.boxes.get(t.type); return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null; }).filter(Boolean);
    N.hover = i;
    scheduleNotes();
    if (rects.length) await animateTo(frameFor(union(rects), { ...notePad(), top: 120, bottom: 120 }, 0.85));
    if (Play.run !== run) break;
    const n = it.n;
    await speak(`${i + 1}. ${n.title || ''}. ${n.text || ''} ${n.why ? W.why + ': ' + n.why : ''}`, lang, run);
    if (Play.run !== run) break;
    await new Promise(r => setTimeout(r, 450));
  }
  if (Play.run === run) stopPlay(true);
}
function stopPlay(finished = false) {
  Play.run++; Play.on = false;
  $('#notes').classList.remove('playing');
  cancelAnimationFrame(Play.anim);
  if (window.speechSynthesis) speechSynthesis.cancel();
  N.hover = null;
  if (N.story) N.story.querySelector('.play').textContent = words().play;
  scheduleNotes();
  if (finished) animateTo(frameFor({ x: 0, y: 0, w: S.bounds.w, h: S.bounds.h }, notePad(), 1));
}
function toggleNotes(on = !S.opts.notes) {
  S.opts.notes = on; saveOpts();
  $('#optNotes').checked = on; $('#toggleNotes').classList.toggle('on', on);
  S._fitted = false;
  layoutMap();
}
function setChatOpen(on) {
  const box = $('#chat');
  if (!box) return;
  box.hidden = !on;
  if ($('#toggleChat')) $('#toggleChat').classList.toggle('on', on);
  if (on && $('#chatQ')) $('#chatQ').focus();
}

// ---------------------------------------------------------------------------------------------------------
// ask Lector: pick what you want explained — cards, single members and the connections (arrows) between them —
// ask by text or voice, and send it. The pack holds the picked code, how the pieces connect, what the current
// change did to them, and the neighbours they talk to. Lector's desktop app picks it up from ~/.archlens/outbox
// and starts the lesson; without the app, /to-lector in Claude Code puts it in Lector's inbox.
const Pick = { items: new Map(), depth: 1 };
const askLang = () => ((S.model && S.model.notes && S.model.notes.lang) || (navigator.language || 'en').slice(0, 2)).toLowerCase();
const ASKQ = () => 'Explain these pieces, what they do and how they connect.';
const nameT2 = id => { const t = S.ix.types.get(id); return t ? (t.synthetic ? t.name : simple(t.name)) : id; };
function pickLabel(p) {
  if (p.kind === 't') return nameT2(p.id);
  if (p.kind === 'm') { const m = S.ix.members.get(p.id); return m ? nameT2(m.t) + '.' + m.name : p.id; }
  return nameT2(p.s) + ' → ' + nameT2(p.t);
}
function togglePick(kind, id) {
  const key = kind + ':' + id;
  if (Pick.items.has(key)) Pick.items.delete(key);
  else if (kind === 'e') { const [s, t] = id.split('>'); Pick.items.set(key, { kind, id, s, t }); }
  else Pick.items.set(key, { kind, id });
  markPicks(); renderAsk();
}
function askAbout(kind, id) {
  if (!Pick.items.has(kind + ':' + id)) togglePick(kind, id); else renderAsk();
  const q = $('#askQ'); q.focus();
}
function markPicks() {
  for (const [id, c] of S.dom.cards) c.classList.toggle('picked', Pick.items.has('t:' + id));
  for (const [id, r] of S.dom.rows) r.classList.toggle('picked', Pick.items.has('m:' + id));
  for (const e of S.dom.edges) e.el.classList.toggle('picked', Pick.items.has('e:' + e.s + '>' + e.t));
}
function buildPack(question) {
  const ix = S.ix, NL = String.fromCharCode(10);
  const nm = id => { const m = ix.members.get(id); return m ? `${nameT2(m.t)}.${m.name}` : id; };
  const types = new Set(), code = new Map(), why = new Map(), links = [], around = new Map();
  const want = (id, reason) => { const m = ix.members.get(id); if (!m || m.side === 'base') return; code.set(id, m); if (reason && !why.has(id)) why.set(id, reason); };
  const callsBetween = (a, b) => {                       // member-level calls from type a into type b
    const out = [];
    for (const m of ix.typeMembers.get(a) || []) for (const c of m.calls || []) {
      const tm = c[4] && ix.members.get(c[4]);
      if (tm && tm.t === b && c[3] !== 'route') out.push([m, tm]);
    }
    return out;
  };
  const messagesBetween = (a, b) => {                    // a publishes something b consumes
    const out = [], cons = new Set(((ix.types.get(b) || {}).consumes || []).map(x => x[0]));
    for (const m of ix.typeMembers.get(a) || []) for (const [msg] of m.pub || []) if (cons.has(msg)) out.push([m, msg]);
    return out;
  };
  const entry = tid => (ix.typeMembers.get(tid) || []).find(m => /^(Consume|ConsumeAsync|Handle|HandleAsync)$/.test(m.name));
  const namesTo = (a, b) => [...new Set((ix.typeMembers.get(a) || []).flatMap(m => (m.calls || []).filter(c => !c[4] && c[5] === b && c[3] !== 'route').map(c => c[0])))];
  // the message contract itself: its declaration goes in with the code
  const msgType = name => { for (const t of ix.types.values()) if (t.name === name || simple(t.name) === name) return t; return null; };
  const wantDecl = (name, reason) => {
    const t = msgType(name);
    if (!t || !t.file || !t.line || (t.end || t.line) - t.line > 40 || code.has('decl:' + t.id)) return;
    code.set('decl:' + t.id, { id: 'decl:' + t.id, decl: true, t: t.id, name: '(declaration)', file: t.file, line: t.line, end: t.end || t.line, status: t.status });
    why.set('decl:' + t.id, reason);
  };
  // what was picked
  for (const p of Pick.items.values()) {
    if (p.kind === 't' && ix.types.has(p.id)) types.add(p.id);
    if (p.kind === 'm' && ix.members.has(p.id)) { types.add(ix.members.get(p.id).t); want(p.id, 'picked'); }
    if (p.kind === 'e' && ix.types.has(p.s) && ix.types.has(p.t)) {
      types.add(p.s); types.add(p.t);
      const calls = callsBetween(p.s, p.t), msgs = messagesBetween(p.s, p.t);
      calls.slice(0, 6).forEach(([m, tm]) => { want(m.id, 'calls ' + nm(tm.id)); want(tm.id, 'called by ' + nm(m.id)); });
      msgs.forEach(([m, msg]) => { want(m.id, 'publishes ' + msg); const e = entry(p.t); if (e) want(e.id, 'handles ' + msg); wantDecl(msg, 'the message that travels'); });
      const base = (ix.types.get(p.s).bases || []).find(b => b[1] === p.t);
      links.push(`//  * picked connection ${nameT2(p.s)} → ${nameT2(p.t)}: ` + [
        base ? (base[2] === 'implements' ? 'implements it' : 'derives from it') : '',
        calls.length ? calls.slice(0, 4).map(([m, tm]) => `${m.name} calls ${tm.name}`).join(', ') + (calls.length > 4 ? ` … (${calls.length})` : '') : '',
        msgs.length ? msgs.map(([m, msg]) => `${m.name} publishes ${msg}`).join(', ') : ''].filter(Boolean).join('; ') || 'uses it');
    }
  }
  // whole types: the members that matter — changed ones, those that touch the other picked pieces, else the main ones
  for (const p of Pick.items.values()) {
    if (p.kind !== 't' || !ix.types.has(p.id)) continue;
    const ms = ix.typeMembers.get(p.id) || [], tt = ix.types.get(p.id);
    if (tt.line && (tt.end || tt.line) - tt.line <= 40) wantDecl(tt.name, 'picked');   // a small type goes in whole
    ms.filter(m => m.status && m.status !== 'removed').forEach(m => want(m.id, m.status + ' in this change'));
    for (const other of types) if (other !== p.id) {
      callsBetween(p.id, other).slice(0, 4).forEach(([m, tm]) => { want(m.id, 'calls ' + nm(tm.id)); want(tm.id, 'called by ' + nm(m.id)); });
      messagesBetween(p.id, other).forEach(([m, msg]) => { want(m.id, 'publishes ' + msg); const e = entry(other); if (e) want(e.id, 'handles ' + msg); wantDecl(msg, 'the message that travels'); });
    }
    const mainKinds = ['endpoint', 'method', 'function', 'ctor', 'component', 'main'];
    if (![...code.values()].some(m => m.t === p.id)) ms.filter(m => mainKinds.includes(m.kind) && !(m.mods || []).includes('private')).slice(0, 5).forEach(m => want(m.id, 'main member'));
    if (ms.length <= 8) ms.forEach(m => want(m.id, ''));
  }
  // how the picked pieces connect with each other (type level, with the member detail)
  const seen = new Set();
  for (const a of types) for (const b of types) {
    if (a === b || seen.has(a + '>' + b) || Pick.items.has('e:' + a + '>' + b)) continue;
    seen.add(a + '>' + b);
    const calls = callsBetween(a, b), msgs = messagesBetween(a, b), base = (ix.types.get(a).bases || []).find(x => x[1] === b);
    const other = calls.length ? [] : (ix.typeMembers.get(a) || []).flatMap(m => (m.calls || []).filter(c => !c[4] && c[5] === b && c[3] !== 'route')
      .map(c => `${m.name} ${c[3] === 'new' ? 'creates' : 'calls'} ${c[3] === 'new' ? nameT2(b) : c[0]}`));
    const tb = ix.types.get(b), consumes = (ix.types.get(a).consumes || []).some(x => x[0] === tb.name || x[0] === simple(tb.name));
    if (!calls.length && !msgs.length && !base && !other.length && !consumes) continue;
    links.push(`//  * ${nameT2(a)} → ${nameT2(b)}: ` + [base ? base[2] : '', consumes ? 'consumes this message' : '', calls.length ? calls.slice(0, 4).map(([m, tm]) => `${m.name} calls ${tm.name}`).join(', ') : '',
      [...new Set(other)].slice(0, 4).join(', '), msgs.map(([m, msg]) => `${m.name} publishes ${msg}`).join(', ')].filter(Boolean).join('; '));
  }
  // what is around them: callers, callees and consumers outside the pick (signatures only)
  if (Pick.depth) for (const tid of types) {
    for (const e of [...(ix.out.get(tid) || []), ...(ix.in.get(tid) || [])]) {
      const other = e.s === tid ? e.t : e.s;
      if (types.has(other) || !e.k.some(k => k === 'calls' || k === 'message' || k === 'inherits' || k === 'implements')) continue;
      const dir = e.s === tid ? '→' : '←', key = tid + dir + other;
      if (around.has(key)) continue;
      const pairs = e.s === tid ? callsBetween(tid, other) : callsBetween(other, tid);
      const msgs = e.s === tid ? messagesBetween(tid, other) : messagesBetween(other, tid);
      const bits = [...new Set(pairs.map(([m, tm]) => (e.s === tid ? tm : m)).map(x => x.sig || x.name))].slice(0, 3);
      if (!bits.length) { const n = e.s === tid ? namesTo(tid, other) : namesTo(other, tid); if (n.length) bits.push((e.s === tid ? 'calls ' : 'called as ') + n.slice(0, 5).join(', ')); }
      if (msgs.length) bits.push('message ' + [...new Set(msgs.map(x => x[1]))].join(', '));
      else if (e.label) bits.push('message ' + e.label);
      if (!bits.length) bits.push(e.k.filter(k => k !== 'uses').join(', ') || 'uses it');
      around.set(key, `//  ${nameT2(tid)} ${dir} ${nameT2(other)} (${ix.types.get(other).kind}): ` + bits.join(' | '));
      if (around.size >= 18) break;
    }
  }
  // the pack
  const meta = S.model.meta;
  const head = ['// Question: ' + question, `// From the archlens map of ${meta.repo}` + (meta.label ? ` (${meta.label})` : '') + '. Picked:'];
  for (const p of Pick.items.values()) {
    if (p.kind === 'e') { head.push('//  - connection ' + pickLabel(p)); continue; }
    const t = p.kind === 't' ? ix.types.get(p.id) : ix.types.get((ix.members.get(p.id) || {}).t);
    if (!t) continue;
    const st = p.kind === 'm' ? (ix.members.get(p.id).status || '') : (t.status || '');
    head.push(`//  - ${p.kind === 'm' ? 'member' : t.kind} ${pickLabel(p)}${st ? ' (' + st + ' in this change)' : ''}${p.kind === 't' && t.doc ? ': ' + t.doc : ''}`);
  }
  if (links.length) head.push('// How they connect:', ...links.slice(0, 30));
  if (around.size) head.push('// What is around them (shown only by signature):', ...[...around.values()]);
  const MAX = 30000, blocks = [], byFile = new Map();
  let total = head.join(NL).length;
  [...code.values()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line).forEach(m => { if (!byFile.has(m.file)) byFile.set(m.file, []); byFile.get(m.file).push(m); });
  const skipped = [];
  for (const [file, ms] of byFile) {
    let block = '// File: ' + file + NL;
    const decls = ms.filter(m => m.decl);
    for (const m of ms) {
      if (!m.decl && decls.some(d => d.t === m.t && m.line >= d.line && m.end <= d.end)) continue;  // already in the declaration
      const lines = (linesOf(file) || []).slice(m.line - 1, m.end);
      let part = `// --- ${m.decl ? nameT2(m.t) + ' ' : nameT2(m.t) + '.'}${m.name}, lines ${m.line}-${m.end}` + (why.get(m.id) ? ` (${why.get(m.id)})` : '') +
        (m.decl && m.status ? ` (${m.status} in this change)` : '') + NL + lines.join(NL) + NL;
      if (m.status === 'modified' && !m.decl) {
        const ch = excerpt(m, 6);
        if (ch.length) part += '// what this change did here:' + NL + ch.map(([k, s]) => '//   ' + (k === 'add' ? '+ ' : '- ') + s).join(NL) + NL;
      }
      if (total + block.length + part.length > MAX) { skipped.push(nameT2(m.t) + (m.decl ? '' : '.' + m.name)); continue; }
      block += part;
    }
    if (block.split(NL).length > 2) { total += block.length; blocks.push(block); }
  }
  if (skipped.length) head.push('// Left out to keep the pack short: ' + skipped.slice(0, 20).join(', '));
  return head.join(NL) + NL + NL + blocks.join(NL);
}
function packTitle() {
  const names = [...Pick.items.values()].slice(0, 3).map(pickLabel);
  return names.join(', ') + (Pick.items.size > 3 ? ' +' + (Pick.items.size - 3) : '');
}
function renderAsk() {
  const bar = $('#ask');
  bar.hidden = !Pick.items.size;
  if (!Pick.items.size) return;
  $('#askChips').innerHTML = [...Pick.items.entries()].map(([k, p]) =>
    `<span class="chip ${p.kind === 'e' ? 'edgechip' : ''}" data-k="${esc(k)}" title="Remove">${esc(pickLabel(p))} ✕</span>`).join('');
  $('#askDepth').value = String(Pick.depth);
  $('#askQ').placeholder = ASKQ();
}
async function sendPack(copyOnly) {
  if (!Pick.items.size && S.sel.member) togglePick('m', S.sel.member);
  else if (!Pick.items.size && S.sel.type) togglePick('t', S.sel.type);
  if (!Pick.items.size) { toast('Pick something first: click an arrow, or Shift+click a card or a member.', 'error', 3500); return; }
  const q = $('#askQ').value.trim() || ASKQ();
  const material = buildPack(q), title = 'Ask: ' + packTitle();
  const lang = askLang();
  try { await navigator.clipboard.writeText(material); } catch (_) { /* clipboard may be blocked */ }
  if (copyOnly || !SERVER) { toast('Copied. Paste it into Lector → Explain code.', '', 5000); return; }
  let id;
  try {
    const r = await fetch('api/outbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, focus: q, lang, material, provider: $('#usageProvider').value }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || r.statusText);
    id = d.id;
  } catch (err) { toast('Could not save: ' + err.message + ' (copied instead)', 'error', 6000); return; }
  $('#askQ').value = '';
  handOver(id);
}
/* The pack lies in the outbox. An open Lector takes it within a second; when none is open, the server starts one and this
   page opens it. The toasts say which way it went. */
async function handOver(id) {
  const taken = async (tries) => {
    for (let i = 0; i < tries; i++) {
      await new Promise(r => setTimeout(r, 400));
      try { if (!(await (await fetch('api/outbox?id=' + encodeURIComponent(id))).json()).pending) return true; } catch (_) { /* asked again */ }
    }
    return false;
  };
  toast('Sending to Lector…', '', 15000);
  let lector = {};
  try { lector = await (await fetch('api/lector', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); } catch (_) { /* told below */ }
  if (lector.pages && await taken(10)) { toast('Lector has it. The explanation is starting in its tab.', '', 7000); return; }
  if (lector.url) {
    if (window.open(lector.url, 'lector')) { if (await taken(25)) { toast('Lector has it. The explanation is starting in its tab.', '', 7000); return; } }
    else {
      toast('It waits in Lector.', '', 60000, { url: lector.url, text: 'Open Lector' }); // the browser blocked the new tab
      if (await taken(140)) toast('Lector has it. The explanation is starting in its tab.', '', 7000);
      return;
    }
  }
  if (await taken(5)) { toast('Lector has it. The explanation is starting there.', '', 7000); return; } // the installed app
  toast((lector.why ? lector.why + '. ' : '') + 'It waits for Lector: open the Lector app installed from Claude, or run /to-lector in Claude Code. It is also copied: paste it into Lector → Explain code.', 'error', 15000);
}
// ---------------------------------------------------------------------------------------------------------
// speak instead of typing: every field you can type a question or a search into has a microphone
let recog = null, recogBtn = null;
const SpeechRec = () => window.SpeechRecognition || window.webkitSpeechRecognition;
// listen once and write what is heard into the field; squash joins words, so "order service" finds OrderService
function listen(input, btn, { onFinal, squash } = {}) {
  const SR = SpeechRec();
  if (!SR) { toast('Voice input needs Chrome or Edge.', 'error', 3000); return; }
  if (recog) { const same = recogBtn === btn; recog.stop(); if (same) return; }
  const r = new SR(); recog = r; recogBtn = btn;
  r.lang = navigator.language || 'en-US'; r.interimResults = true; r.maxAlternatives = 1;
  btn.classList.add('on');
  r.onresult = ev => {
    const res = ev.results[ev.results.length - 1];
    let t = res[0].transcript.trim();
    if (squash) t = t.replace(/[\s.,!?]+/g, '');
    input.value = t;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (res.isFinal && t) { r.stop(); if (onFinal) onFinal(t); }
  };
  r.onend = () => { if (recog === r) { recog = null; recogBtn = null; } btn.classList.remove('on'); };
  r.onerror = ev => { if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast('Voice: ' + ev.error, 'error', 3000); };
  r.start();
}
// a microphone button right after a field; hidden where the browser cannot listen
function micFor(input, opts = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn icon mic'; b.textContent = '🎙';
  b.title = opts.title || 'Speak instead of typing';
  b.hidden = !SpeechRec();
  b.addEventListener('mousedown', ev => ev.preventDefault());
  b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); listen(input, b, opts); });
  input.after(b);
  return b;
}
function wireAsk() {
  $('#askChips').addEventListener('click', ev => { const c = ev.target.closest('[data-k]'); if (c) { Pick.items.delete(c.dataset.k); markPicks(); renderAsk(); } });
  $('#askDepth').addEventListener('change', ev => { Pick.depth = +ev.target.value; });
  $('#askSend').addEventListener('click', () => sendPack(false));
  $('#askCopy').addEventListener('click', () => sendPack(true));
  $('#askMic').addEventListener('click', () => listen($('#askQ'), $('#askMic'), { onFinal: () => sendPack(false) }));
  $('#askClear').addEventListener('click', () => { Pick.items.clear(); markPicks(); renderAsk(); });
  $('#askQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); sendPack(false); } if (ev.key === 'Escape') ev.target.blur(); ev.stopPropagation(); });
  // arrows: click one to pick that connection
  const world = $('#world');
  world.addEventListener('click', ev => {
    const h = ev.target.closest && ev.target.closest('.ehit');
    if (!h) return;
    ev.stopPropagation();
    togglePick('e', h.dataset.s + '>' + h.dataset.t);
  });
  world.addEventListener('pointerover', ev => { const h = ev.target.closest && ev.target.closest('.ehit'); if (h && h._edge) h._edge.classList.add('hover'); });
  world.addEventListener('pointerout', ev => { const h = ev.target.closest && ev.target.closest('.ehit'); if (h && h._edge) h._edge.classList.remove('hover'); });
}

// ---------------------------------------------------------------------------------------------------------
// loading: from the server (scope picker, live refresh) or from the embedded model of an exported file
function scopeFromInputs() {
  const kind = $('#scopeKind').value, p = { scope: kind };
  if (kind === 'pr') p.pr = $('#scopePr').value.trim();
  if (kind === 'range' || kind === 'branch') { const b = $('#scopeBase').value.trim(); if (b) p.base = b; }
  if (kind === 'range') { const h = $('#scopeHead').value.trim(); if (h) p.head = h; }
  return p;
}
function syncScopeInputs() {
  const kind = $('#scopeKind').value;
  $('#scopePr').hidden = kind !== 'pr';
  $('#scopeBase').hidden = !(kind === 'range' || kind === 'branch');
  $('#scopeBase').placeholder = kind === 'branch' ? 'target (default branch)' : 'base ref';
  $('#scopeHead').hidden = kind !== 'range';
}
function scopeFromHash() {
  const fromHash = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  return fromHash.scope ? fromHash : { scope: 'worktree' };
}
function sameScope(a, b) {
  if (!a || !b) return false;
  return (a.scope || '') === (b.scope || '')
    && String(a.pr || '') === String(b.pr || '')
    && String(a.base || '') === String(b.base || '')
    && String(a.head || '') === String(b.head || '');
}
function applyScopeInputs(params) {
  $('#scopeKind').value = params.scope;
  if (params.pr) $('#scopePr').value = params.pr;
  if (params.base) $('#scopeBase').value = params.base;
  if (params.head) $('#scopeHead').value = params.head;
  syncScopeInputs();
}
async function loadScope(params, { keepView = false, quiet = false } = {}) {
  if (params.scope === 'pr' && !params.pr) { toast('Enter a pull request number', 'error'); return; }
  if (params.scope === 'range' && !params.base) { toast('Enter a base ref for the range', 'error'); return; }
  if (!quiet) busy(true, params.scope === 'pr' ? 'Fetching the pull request and analyzing…' : 'Analyzing…');
  try {
    const res = await fetch('api/model?' + new URLSearchParams(params));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
    S.scope = params;
    const hash = '#' + new URLSearchParams(params).toString();
    if (Board.embed) history.replaceState(null, '', hash); else location.hash = hash; // inside another page this must not add steps to its Back button
    S.stamp = data.meta.stamp || null;
    setModel(data, keepView);
    if (quiet) toast('Files changed — map updated', '', 2000);
  } catch (err) {
    busy(false);
    toast(S.model ? err.message : 'The map could not be loaded: ' + err.message, 'error', S.model ? 9000 : 36e5); // an empty map must not stay without a word
  }
}
function setModel(model, keepView = false) {
  const prevSel = S.sel;
  S.model = model;
  S.ix = buildIndex(model);
  for (const [k, p] of [...Pick.items]) {
    const alive = p.kind === 't' ? S.ix.types.has(p.id) : p.kind === 'm' ? S.ix.members.has(p.id) : S.ix.types.has(p.s) && S.ix.types.has(p.t);
    if (!alive) Pick.items.delete(k);
  }
  renderAsk();
  S.dom.lines = null;
  $('#repoName').textContent = model.meta.repo;
  document.title = `archlens — ${model.meta.repo}`;
  if (!keepView) {
    S.collapsed = new Set();
    const visibleCount = model.types.length;
    if (visibleCount > 450) for (const mod of model.modules) if (!model.types.some(t => t.module === mod.id && t.status)) S.collapsed.add(mod.id);
    S.sel = { type: null, member: null, module: null };
    S._fitted = false;
    $('#right').hidden = true;
    S.flow.roots = [];
  } else {
    S.sel = { type: S.ix.types.has(prevSel.type) ? prevSel.type : null, member: S.ix.members.has(prevSel.member) ? prevSel.member : null, module: S.ix.modules.has(prevSel.module) ? prevSel.module : null };
    S.flow.roots = S.flow.roots.filter(id => S.ix.members.has(id));
  }
  if (!S.ix.hasChanges && S.opts.focus) S.opts.focus = false;
  $('#optFocus').checked = S.opts.focus;
  renderChanges();
  renderExplorer();
  if (S.sel.type || S.sel.module) renderInspector();
  if (S.view === 'flow') layoutFlow();
  S.laid = layoutMap().then(() => Board.load());
  const live = SERVER && S.scope && ['worktree', 'branch', 'none', 'staged'].includes(S.scope.scope) || (S.scope && S.scope.scope === 'range' && !S.scope.head);
  $('#live').hidden = !live;
}
async function pollStamp() {
  if (!SERVER || !S.scope || document.hidden) return;
  const live = ['worktree', 'branch', 'none', 'staged'].includes(S.scope.scope) || (S.scope.scope === 'range' && !S.scope.head);
  if (!live) return;
  try {
    const res = await fetch('api/stamp?' + new URLSearchParams(S.scope));
    if (!res.ok) return;
    const { stamp, drawings } = await res.json();
    if (S.stamp && stamp && stamp !== S.stamp) { S.stamp = stamp; await loadScope(S.scope, { keepView: true, quiet: true }); }
    Board.poll(drawings);
  } catch (_) { /* server gone */ }
}

// ---------------------------------------------------------------------------------------------------------
// wiring
function wireDisplay() {
  const bind = (sel, key, relayout = true) => {
    const e = $(sel);
    e.checked = !!S.opts[key];
    e.addEventListener('change', () => { S.opts[key] = e.checked; saveOpts(); if (key === 'focus' || key === 'impact') renderChanges(); if (key === 'impact') renderExplorer(); S._fitted = !(key === 'focus' || key === 'tests' || key === 'small') && S._fitted; if (relayout) layoutMap(); if (S.sel.type) renderInspector(); });
  };
  $('#optNotes').checked = S.opts.notes;
  $('#optNotes').addEventListener('change', ev => toggleNotes(ev.target.checked));
  if ($('#optFindings')) {
    $('#optFindings').checked = S.opts.findings !== false;
    $('#optFindings').addEventListener('change', ev => { S.opts.findings = ev.target.checked; saveOpts(); prepareNotes(); });
  }
  const theme = localStorage.getItem('archlens.theme') === 'review' ? 'review' : 'focus';
  document.body.classList.toggle('theme-review', theme === 'review');
  document.body.classList.toggle('theme-focus', theme !== 'review');
  document.querySelectorAll('input[name="optTheme"]').forEach(input => {
    input.checked = input.value === theme;
    input.addEventListener('change', () => {
      if (!input.checked) return;
      localStorage.setItem('archlens.theme', input.value);
      document.body.classList.toggle('theme-review', input.value === 'review');
      document.body.classList.toggle('theme-focus', input.value !== 'review');
    });
  });
  $('#toggleNotes').classList.toggle('on', S.opts.notes);
  $('#toggleNotes').addEventListener('click', () => toggleNotes());
  if ($('#toggleChat')) $('#toggleChat').addEventListener('click', () => setChatOpen($('#chat').hidden));
  if ($('#chatClose')) $('#chatClose').addEventListener('click', () => setChatOpen(false));
  if ($('#chatAsk')) $('#chatAsk').addEventListener('click', askArchitecture);
  if ($('#chatQ')) $('#chatQ').addEventListener('keydown', ev => { if (ev.key === 'Enter') askArchitecture(); });
  $('#toggleSide').addEventListener('click', () => { S.sideWanted = $('#layout').classList.contains('noside'); scheduleNotes(); });
  bind('#optFocus', 'focus'); bind('#optImpact', 'impact'); bind('#optTests', 'tests'); bind('#optSmall', 'small');
  $$('input[name="optMembers"]').forEach(r => { r.checked = r.value === S.opts.members; r.addEventListener('change', () => { S.opts.members = r.value; saveOpts(); layoutMap(); }); });
  $$('input[name="optDir"]').forEach(r => { r.checked = r.value === S.opts.dir; r.addEventListener('change', () => { S.opts.dir = r.value; saveOpts(); S._fitted = false; layoutMap(); }); });
  $$('.optEdge').forEach(c => { c.checked = !!S.opts.edges[c.value]; c.addEventListener('change', () => { S.opts.edges[c.value] = c.checked; saveOpts(); layoutMap(); }); });
  $('#expandAll').addEventListener('click', () => { S.collapsed.clear(); S._fitted = false; layoutMap(); });
  $('#collapseAll').addEventListener('click', () => { S.model.modules.forEach(m => S.collapsed.add(m.id)); S._fitted = false; layoutMap(); });
}
function applyLook(id) {
  const look = ['current', 'porcelana', 'grafit', 'tusze'].includes(id) ? id : 'kolaz';
  if (look === 'current') delete document.documentElement.dataset.look;
  else document.documentElement.dataset.look = look;
  const css = getComputedStyle(document.documentElement);
  FONT = css.getPropertyValue('--font'); MONO = css.getPropertyValue('--mono');
  printPaper();
  const sel = $('#lookSelect');
  if (sel) sel.value = look;
}
async function chooseLook(id) {
  const before = collage();
  applyLook(id);
  try { localStorage.setItem('archlens.look', document.documentElement.dataset.look || 'current'); localStorage.setItem('archlens.lookPicked', '1'); } catch (_) { /* no storage */ }
  if (before === collage() || !S.model) return; // the other looks share one card geometry
  if (collage()) await printFonts();
  S._fitted = false;
  await layoutMap();
  if (S.view === 'flow') { S.flow.tf = null; await layoutFlow(); }
  if (!$('#right').hidden) renderInspector();
  await Board.relook();
}
function wire() {
  attachPanZoom($('#viewport'), () => S.tf, applyTransform);
  attachPanZoom($('#flowview'), () => S.flow.tf || (S.flow.tf = { x: 0, y: 0, k: 1 }), applyFlowTransform);
  $('#viewport').addEventListener('click', ev => { if (ev.target.closest('.card, .module-head')) return; clearSelection(); });
  $('#zoomIn').addEventListener('click', () => zoomBy(1.25));
  $('#zoomOut').addEventListener('click', () => zoomBy(0.8));
  $('#zoomFit').addEventListener('click', () => { if (S.view === 'map') fit(); else { S.flow.tf = null; layoutFlow(); } });
  $('#closeInspector').addEventListener('click', clearSelection);
  $('#viewMap').addEventListener('click', () => setView('map'));
  $('#viewFlow').addEventListener('click', () => setView('flow'));
  $('#flowDepth').addEventListener('input', ev => { S.flow.depth = +ev.target.value; $('#flowDepthVal').textContent = ev.target.value; layoutFlow(); });
  $('#flowCallers').addEventListener('change', ev => { S.flow.callers = ev.target.checked; layoutFlow(); });
  $('#flowMessages').addEventListener('change', ev => { S.flow.messages = ev.target.checked; layoutFlow(); });
  $('#flowExternal').addEventListener('change', ev => { S.flow.external = ev.target.checked; layoutFlow(); });
  // resizable inspector
  let rs = null;
  $('#rightResize').addEventListener('pointerdown', ev => { rs = { x: ev.clientX, w: $('#right').getBoundingClientRect().width }; ev.preventDefault(); });
  window.addEventListener('pointermove', ev => { if (rs) document.documentElement.style.setProperty('--right-w', clamp(rs.w + rs.x - ev.clientX, 320, window.innerWidth * 0.75) + 'px'); });
  window.addEventListener('pointerup', () => { rs = null; });
  document.addEventListener('keydown', ev => {
    if (ev.target.matches('input, select, textarea') || Board.key(ev)) return;
    if (ev.key === '/') { ev.preventDefault(); $('#search').focus(); }
    else if (ev.key === 'f' || ev.key === 'F') { if (S.view === 'map') fit(); else { S.flow.tf = null; layoutFlow(); } }
    else if (ev.key === 'c' || ev.key === 'C') { if (S.ix && S.ix.hasChanges) setFocus(!S.opts.focus); }
    else if (ev.key === 'n' || ev.key === 'N') toggleNotes();
    else if (ev.key === 'a' || ev.key === 'A') { ev.preventDefault(); if (S.sel.member) askAbout('m', S.sel.member); else if (S.sel.type) askAbout('t', S.sel.type); else if (Pick.items.size) $('#askQ').focus(); else toast('Select or pick something first, then press A.', '', 2500); }
    else if (ev.key === 'p' || ev.key === 'P') { if (Play.on) stopPlay(); else startPlay(); }
    else if (ev.key === 'ArrowRight' && N.story) { ev.preventDefault(); N.story.querySelector('.next').click(); }
    else if (ev.key === 'ArrowLeft' && N.story) { ev.preventDefault(); N.story.querySelector('.prev').click(); }
    else if (ev.key === 'Escape') { if (Play.on) stopPlay(); else if (S.view === 'flow') setView('map'); else { S.storyStep = null; N.items.forEach(it => it.el.classList.remove('dimstep')); clearSelection(); scheduleNotes(); } }
  });
  window.addEventListener('resize', () => { N.placedK = null; if (S.view === 'map' && !S.sel.type && !Board.open) fit(); scheduleNotes(); });
  wireInspector(); wireLeft(); wireSearch(); wireDisplay(); wireAsk();
  if ($('#lookSelect')) {
    applyLook(document.documentElement.dataset.look || 'current');
    $('#lookSelect').addEventListener('change', () => chooseLook($('#lookSelect').value));
  }
}
function askArchitecture() {
  const q = ($('#chatQ').value || '').trim();
  const out = $('#chatOut');
  if (!q) { out.textContent = 'Type a question about the architecture.'; return; }
  if (!SERVER) { out.textContent = 'Open this page through archlens serve to ask a question.'; return; }
  out.textContent = 'Reading the model…';
  const provider = ($('#usageProvider') && $('#usageProvider').value) || 'claude';
  out.textContent = provider === 'cursor' ? 'Asking Cursor…' : 'Asking Claude…';
  fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q, provider, ...(S.scope || { scope: 'worktree' }) }) })
    .then(r => r.json()).then(data => {
      out.classList.toggle('muted', !data.answer);
      const answer = data.answer ? data.answer.replace(/^#+ /gm, '').replace(/`/g, '') : (data.error || 'The server did not answer this question.');
      out.textContent = data.note ? answer + '\n\n' + data.note : answer;
    }).catch(() => { out.textContent = 'The server did not answer this question.'; });
}
function syncUsage() {
  const sel = $('#usageProvider'), note = $('#usageNote');
  if (!sel || !note) return;
  const provider = sel.value === 'cursor' ? 'cursor' : 'claude';
  try { localStorage.setItem('archlens.usage', provider); } catch (_) { /* no storage */ }
  fetch('api/config', { cache: 'no-store' }).then(r => r.json()).then(showUsage).catch(() => { note.hidden = true; });
}
function showUsage(cfg) {
  const sel = $('#usageProvider'), note = $('#usageNote'), btn = $('#signIn');
  const provider = sel.value === 'cursor' ? 'cursor' : 'claude';
  const info = cfg.providers && cfg.providers[provider], login = cfg.login && cfg.login[provider];
  if (provider === 'cursor') note.textContent = (info && info.label) || 'Grok 4.7 · Low · 256k';
  else note.textContent = info && info.signedIn ? 'Claude plan' : 'Claude';
  sel.title = info && !info.available && info.reason ? info.reason : 'Where answers are generated';
  note.hidden = false;
  Sign.off = !!(info && !info.available);
  if (btn) {
    btn.hidden = !Sign.off;
    btn.textContent = provider === 'cursor' ? 'Sign in to Cursor' : 'Sign in to Claude';
    btn.dataset.provider = provider;
  }
  if (Sign.off && login && (login.state === 'installing' || login.state === 'waiting')) followSignIn(provider); // the page was reloaded meanwhile
}
/* Signing in happens in the browser, in the program's own page. The server asks the program whether it is done; this page
   asks the server, one question after another, and says what is going on for as long as it lasts. */
const Sign = { off: false, on: '', at: 0 };
const askSign = () => fetch('api/login', { cache: 'no-store' }).then(r => r.json());
function startSignIn() {
  const provider = $('#signIn').dataset.provider === 'cursor' ? 'cursor' : 'claude';
  fetch('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider }) })
    .then(r => r.json()).then(data => {
      if (!data.login) { toast(data.error || 'Sign-in did not start.', 'error', 8000); return; }
      toast(data.login.detail, 'info', 8000);
      followSignIn(provider);
    }).catch(() => toast('Sign-in did not start.', 'error'));
}
async function followSignIn(provider) {
  if (Sign.on === provider) return;
  Sign.on = provider;
  const name = provider === 'cursor' ? 'Cursor' : 'Claude';
  let told = '', coded = false, lost = 0;
  while (Sign.on === provider) {
    await new Promise(r => setTimeout(r, 1200));
    let view; try { view = await askSign(); lost = 0; } catch (_) { if (++lost > 5) break; continue; }
    const info = view.providers && view.providers[provider], login = (view.login && view.login[provider]) || {};
    if (info && info.available) { toast(name + ' is signed in.', '', 5000); showUsage(view); break; }
    if (login.state === 'failed') { toast(login.detail || 'Sign-in failed.', 'error', 20000); showUsage(view); break; }
    if (login.state !== 'installing' && login.state !== 'waiting') break;
    const say = login.detail + (login.url ? ' If no page opened: ' + login.url : '');
    if (say !== told) { told = say; toast(say, 'info', 20000); }
    if (login.needsCode && !coded) {
      coded = true;
      const code = window.prompt('Paste the sign-in code from the browser');
      if (code) fetch('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, code }) }).catch(() => {});
    }
  }
  Sign.on = '';
}
// signed in somewhere else, in a terminal or in Lector: noticed when the person comes back to this page
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !SERVER || !Sign.off || Sign.on || Date.now() - Sign.at < 5000) return;
  Sign.at = Date.now();
  askSign().then(showUsage).catch(() => {});
});
function zoomBy(f) {
  const port = (S.view === 'map' ? $('#viewport') : $('#flowview')).getBoundingClientRect();
  const tf = S.view === 'map' ? S.tf : S.flow.tf;
  if (!tf) return;
  const k = clamp(tf.k * f, 0.04, 3), cx = port.width / 2, cy = port.height / 2;
  tf.x = cx - (cx - tf.x) * (k / tf.k); tf.y = cy - (cy - tf.y) * (k / tf.k); tf.k = k;
  if (S.view === 'map') applyTransform(); else applyFlowTransform();
}

// the sheet of drawings over the map works with the map's own cards, camera and voice
function cardPart(p) {
  // the part of a card worth looking at: the member with the rows around it, or the head of the card
  const b = S.boxes.get(p.t);
  if (!b || !b.size) return targetRect({ type: p.t, member: p.m });
  const G = geo(), i = p.m ? b.size.rows.findIndex(m => m.id === p.m) : -1;
  if (i < 0) return { x: b.x, y: b.y, w: b.w, h: Math.min(b.h, 260) };
  const y = b.y + G.head + (b.size.sub ? G.sub : 0) + i * G.row;
  return { x: b.x, y: Math.max(b.y, y - 80), w: b.w, h: Math.min(b.y + b.h, y + 100) - Math.max(b.y, y - 80) };
}
function mountBoard() {
  document.documentElement.classList.toggle('embed', Board.embed);
  Board.mount({
    el, esc, elk, collage, union, toast, server: !!SERVER, still: stillLook, scope: () => S.scope || {},
    onMap: () => S.view === 'map' && S.boxes.size > 0,
    card: id => S.dom.cards.get(id), row: id => S.dom.rows.get(id), rect: targetRect, screen: toScreen, frame: cardPart, ensureVisible, panZoom: attachPanZoom,
    fly: (r, pad, k) => { const to = frameFor(r, pad, k); if (stillLook()) { S.tf = to; applyTransform(); return Promise.resolve(); } return animateTo(to, 700); },
    line: (file, n) => linesOf(file)[n - 1] || '',
    openCode: p => { if (p.m && S.ix.members.has(p.m)) selectMember(p.m); else if (S.ix.types.has(p.t)) selectType(p.t); },
    picks: () => [...Pick.items.values()].filter(p => p.id).map(p => p.id),
    provider: () => ($('#usageProvider') && $('#usageProvider').value) || 'claude',
    changed: () => { if (S.view === 'flow' && Board.open) setView('map'); if (Board.open) $('#layout').classList.toggle('noside', !S.sideWanted); scheduleNotes(); },
    speak: (text, lang) => speak(text, lang, Play.run), hush: () => { if (window.speechSynthesis) speechSynthesis.cancel(); },
  });
}
let mapReady; const ready = new Promise(done => { mapReady = done; });
// what a page that carries this one (Lector) may ask of the map
window.Archlens = { board: Board, ready, look: chooseLook, load: params => (sameScope(params, S.scope) ? null : loadScope(params)), select: id => (S.ix.members.has(id) ? selectMember(id) : selectType(id)),
  get laid() { return S.laid; }, get model() { return S.model; }, get scope() { return S.scope; } };

async function start() {
  mountBoard();
  wire();
  if (collage()) await printFonts();
  if (window.ARCHLENS_MODEL) {
    $('#scopeBar').hidden = true;
    const meta = window.ARCHLENS_MODEL.meta;
    $('#scopeStatic').hidden = false;
    $('#scopeStatic').innerHTML = `<b>${esc(meta.label)}</b> · exported ${esc(meta.generatedAt)}`;
    setModel(window.ARCHLENS_MODEL);
    mapReady();
    return;
  }
  if (!SERVER) { toast('No model: open this page through `archlens serve` or an exported file.', 'error', 20000); return; }
  if ($('#usageProvider')) {
    try { const saved = localStorage.getItem('archlens.usage'); if (saved === 'cursor' || saved === 'claude') $('#usageProvider').value = saved; } catch (_) { /* no storage */ }
    $('#usageProvider').addEventListener('change', syncUsage);
    if ($('#signIn')) $('#signIn').addEventListener('click', startSignIn);
    syncUsage();
  }
  syncScopeInputs();
  $('#scopeKind').addEventListener('change', syncScopeInputs);
  $('#scopeLoad').addEventListener('click', () => loadScope(scopeFromInputs()));
  $$('.scope-input').forEach(i => i.addEventListener('keydown', ev => { if (ev.key === 'Enter') loadScope(scopeFromInputs()); }));
  try {
    const info = await (await fetch('api/info')).json();
    $('#repoName').textContent = info.name;
    $('#branchList').innerHTML = (info.branches || []).map(b => `<option value="${esc(b)}">`).join('');
    if (info.prs && info.prs.length) {
      $('#scopePr').setAttribute('list', 'prList');
      const dl = el('datalist'); dl.id = 'prList';
      dl.innerHTML = info.prs.map(p => `<option value="${p.number}">${esc('#' + p.number + ' ' + p.title)}</option>`).join('');
      document.body.appendChild(dl);
    }
  } catch (_) { /* info is optional */ }
  const params = scopeFromHash();
  applyScopeInputs(params);
  window.addEventListener('hashchange', () => {
    const next = scopeFromHash();
    if (sameScope(next, S.scope)) return;
    applyScopeInputs(next);
    loadScope(next);
  });
  await loadScope(params);
  mapReady();
  setInterval(pollStamp, 2500);
}
start();
})();
