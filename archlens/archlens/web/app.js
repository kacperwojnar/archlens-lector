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
// the letters of the map: cards are measured with them. The program around it has its own
let FONT = '', MONO = '';
function mapLetters() { const css = getComputedStyle($('#viewport')); FONT = css.getPropertyValue('--font'); MONO = css.getPropertyValue('--mono'); }
mapLetters();
const measureCtx = document.createElement('canvas').getContext('2d');
function textWidth(text, font) { measureCtx.font = font; return measureCtx.measureText(text).width; }

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
function toast(msg, kind = '', ms = 3500, link = null, act = null) {
  const t = $('#toast');
  t.textContent = msg;
  if (link) { const a = document.createElement('a'); a.href = link.url; a.target = 'lector'; a.textContent = link.text; t.append(' ', a); }
  if (act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pill sm'; b.textContent = act.text; b.onclick = () => { t.hidden = true; act.run(); }; t.append(' ', b); }
  t.className = 'toast ' + kind; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function busy(on, text = tr('Arranging the map…')) { $('#busy').hidden = !on; $('#busyText').textContent = text; }
const { tr, said, count } = Words;
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------------------------------------------------
// state
const S = {
  model: null, ix: null,
  collapsed: new Set(),
  partial: new Set(), // very large modules that are open only as far as somebody looked
  opts: { rev: 3, view: 'change', notes: false, impact: true, tests: false, small: true, dir: 'RIGHT',
          edges: { inherits: true, implements: true, calls: true, message: true, uses: false } },
  extra: new Set(), groupFocus: null, storyStep: null, list: 'changes',
  sel: { type: null, member: null, module: null },
  view: 'map',
  boxes: new Map(), bounds: null, dom: { cards: new Map(), rows: new Map(), edges: [], labels: [] },
  tf: { x: 40, y: 40, k: 1 },
  flow: { roots: [], depth: 3, callers: true, messages: true, external: false, tf: { x: 40, y: 40, k: 1 }, boxes: new Map() },
  layoutSeq: 0, scope: null, stamp: null, expanded: new Set(), codeMode: new Map(),
};
// inside another page the map keeps its own plain way of showing itself, whatever was chosen here
const saveOpts = () => { if (!Board.embed) try { localStorage.setItem('archlens.opts', JSON.stringify(S.opts)); } catch (_) { /* no storage */ } };
if (!Board.embed) try {
  const kept = JSON.parse(localStorage.getItem('archlens.opts') || '{}');
  if (kept.rev !== 3) { // the separate switches of the old panel became three views
    kept.view = kept.members === 'none' ? 'all' : localStorage.getItem('archlens.theme') === 'review' ? 'read' : 'change';
    kept.notes = kept.notesRev === 2 && !!kept.notes;
  }
  for (const k of ['view', 'notes', 'impact', 'tests', 'small', 'dir']) if (typeof kept[k] === typeof S.opts[k]) S.opts[k] = kept[k];
  Object.assign(S.opts.edges, kept.edges);
} catch (_) { /* no storage */ }
/* what a view shows. near: only what changed and what touches it; quiet: unchanged cards step back */
const VIEWS = {
  change: { near: true, members: 'all', quiet: true },
  read: { near: false, members: 'all', quiet: false },
  all: { near: false, members: 'none', quiet: true },
  whole: { near: false, members: 'all', quiet: true },
};
const viewName = () => (Board.embed ? 'whole' : !VIEWS[S.opts.view] || (S.opts.view === 'change' && S.ix && !S.ix.hasChanges) ? 'read' : S.opts.view);
const shown = () => VIEWS[viewName()];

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
  const ix = S.ix, out = new Set(), near = shown().near && ix.hasChanges;
  const changedModules = new Set([...ix.changedTypes].map(id => ix.types.get(id).module));
  for (const t of S.model.types) {
    const mod = ix.modules.get(t.module);
    if (!mod) continue;
    if (isTestType(t) && !S.opts.tests && !(t.status && mod.test) && !(near && mod.test && changedModules.has(mod.id))) continue;
    if (!S.opts.small && isSmall(t) && !t.status) continue;
    out.add(t.id);
  }
  const keep = new Set();
  const around = (id, kinds) => {
    for (const e of [...(ix.out.get(id) || []), ...(ix.in.get(id) || [])]) {
      const other = e.s === id ? e.t : e.s;
      if (out.has(other) && (!kinds || e.k.some(k => S.opts.edges[k]))) keep.add(other);
    }
  };
  if (S.groupFocus && ix.hasChanges) {
    for (const id of groupTypeIds(S.groupFocus)) if (ix.types.has(id)) keep.add(id);
    [...keep].forEach(id => around(id, false));
  } else if (near) {
    for (const id of out) if (ix.types.get(id).status || ix.impacted.has(id)) keep.add(id);
    [...keep].filter(id => ix.types.get(id).status).forEach(id => around(id, true));
  }
  const all = keep.size ? keep : out;
  if (S.partial.size) for (const id of all) { const t = ix.types.get(id); if (S.partial.has(t.module) && !t.status) all.delete(id); }
  for (const id of S.extra) if (ix.types.has(id)) all.add(id); // what somebody asked to see although the view leaves it out
  return all;
}
/* a very large project opens with its unchanged modules closed */
function closedModules() {
  S.collapsed = new Set(); S.partial = new Set();
  return visibleTypes().size > 450 ? new Set(S.model.modules.filter(mod => !S.model.types.some(t => t.module === mod.id && t.status)).map(mod => mod.id)) : new Set();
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
  if (shown().members === 'none') return { rows: [], more: 0 };
  const list = all;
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
const statusWord = t => { const st = typeStatus(t); return st ? tr(t.movedFrom && st === 'modified' ? 'moved' : st) : ''; };
function cardSub(t) {
  const parts = (t.stereo || []).filter(s => s !== 'test' || true).map(s => STEREO_LABEL[s] || s);
  return parts;
}
function cardSize(t) {
  const { rows, more } = cardRows(t);
  const sub = shown().members !== 'none' && (cardSub(t).length > 0 || t.kind !== 'class');
  const G = geo(), name = textWidth(t.synthetic || t.outer ? t.name : simple(t.name), G.name()), st = statusWord(t);
  // the head holds the name first; the word of the status and the figure stand there only when the whole name fits beside them
  let word = st ? (collage() ? textWidth(st, G.stat()) : textWidth(st.toUpperCase(), G.stat()) + st.length * .5) + G.gap : 0, fig = collage() ? cardFigure(t) : null;
  const head = () => Math.max(name + word, name * G.far) + (fig ? 46 : 0) + G.headRoom;
  if (head() > G.maxCard) fig = null;
  if (head() > G.maxCard) word = 0;
  let w = 0;
  for (const m of rows) {
    const r = rowLabel(m);
    w = Math.max(w, textWidth(r.name, G.member()) + textWidth(r.detail, G.detail()) + (r.verb ? 44 : 0) + G.rowRoom);
  }
  w = Math.max(Math.min(w, G.maxCard), Math.min(head(), 640));
  w = Math.max(Math.ceil(w), 170);
  const h = G.head + (sub ? G.sub : 0) + (rows.length + (more ? 1 : 0)) * G.row + (rows.length ? 6 : 0);
  return { w, h, rows, more, sub, fig, word: word ? st : '', big: Levels.bigName(t.synthetic || t.outer ? t.name : simple(t.name), w - 28 - (fig ? 44 : 0), h > 74 ? 2 : 1, Math.min(56, h > 74 ? (h - 16) / 2.1 : h * .74), collage() ? 19 : 14) };
}

// ---------------------------------------------------------------------------------------------------------
// Collage look: the map as cut paper, printed in several inks. press.js draws the figures and the grain.
const collage = () => document.documentElement.dataset.look === 'kolaz' && typeof Press !== 'undefined';
const stillLook = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const GEO = {
  plain: { head: 30, sub: 18, row: 18, headRoom: 50, gap: 9, far: 1.24, rowRoom: 44, maxCard: 380, closed: 64, maxClosed: 420, moduleRoom: 260, groupGap: 28, moduleGap: 70,
    mod: { top: 46, left: 16, right: 16, bottom: 16 }, grp: { top: 28, left: 12, right: 12, bottom: 12 }, stepH: 44, stepRoom: 0,
    name: () => `650 13px ${FONT}`, stat: () => `600 10.5px ${FONT}`, member: () => `12px ${FONT}`, detail: () => `11px ${MONO}`, module: () => `650 14px ${FONT}`, label: () => `650 14px ${FONT}`,
    step: () => `600 13px ${FONT}`, stepTop: () => `10.5px ${FONT}` },
  kolaz: { head: 38, sub: 20, row: 21, headRoom: 58, gap: 10, far: 1.12, rowRoom: 48, maxCard: 430, closed: 104, maxClosed: 560, moduleRoom: 400, groupGap: 34, moduleGap: 120,
    mod: { top: 104, left: 30, right: 30, bottom: 30 }, grp: { top: 36, left: 16, right: 16, bottom: 16 }, stepH: 58, stepRoom: 54,
    name: () => '400 19px Gloock, Georgia, serif', stat: () => 'italic 400 13px "Libre Caslon Text", Georgia, serif', member: () => `500 13px ${FONT}`, detail: () => `11.5px ${MONO}`, module: () => '400 36px Gloock, Georgia, serif', label: () => '400 17px Gloock, Georgia, serif',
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
/* the sheets alone, when a figure on them has changed */
function reprint() { const old = $('#world > .sheets'); if (old && collage() && S.bounds) old.replaceWith(printSheets()); }
function sheetInk(id) {
  const order = S.model.modules.map(m => m.id), i = Math.max(0, order.indexOf(id));
  return Press.INK[SHEET_INKS[(i + Press.hash(S.model.meta.repo || 'repo')) % SHEET_INKS.length]];
}
// each drawing carries its own patterns: a shared id would resolve to the first copy, which may sit in a hidden view
const ownDefs = (html, prefix) => html.replace(/(id='|id="|url\(#)px(?=\w)/g, `$1${prefix}`);
function inkPattern(id, color) { return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="170" height="170"><image href="${Press.tile(color, { holes: .022 })}" width="170" height="170"/></pattern>`; }
function cardFigure(t) {
  const name = simple(t.name).replace(/([a-z])([A-Z])/g, '$1 $2');
  return Press.byWord(name) && Press.named(name) || (typeStatus(t) ? Press.pick(name + ' ' + (t.stereo || []).join(' '), null, Press.hash(t.id)) : null);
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
  const used = new Map(), out = [], stand = [], mods = [...S.boxes].filter(([, b]) => b.kind === 'module').map(([id]) => S.ix.modules.get(id));
  const pics = Press.parts(mods.map(m => m.name), mods.map(m => (m.path || '') + ' ' + m.kind)).map((f, i) => { const own = Business.partOf({ id: mods[i].id, modules: [mods[i].id] }); return own && Press.has(own.f) ? own.f : f; }), figs = new Map(mods.map((m, i) => [m.id, pics[i]]));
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
    const fig = figs.get(id);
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
  return ownDefs(`<svg class="plate px shown" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(tr('Engraving: {0}', name))}">${Press.defs(1, A, B)}<path d="${Press.cut(Press.box(2, 6, W - 4, H - 10), seed, 1.2, 14)}" fill="url(#pxg)"/>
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
  if (!Levels.on) busy(true);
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
    const before = S.boxes;
    S.boxes = boxes;
    S.bounds = { w: root.w, h: root.h };
    renderMap(edges, before);
  } catch (err) {
    console.error(err);
    toast(tr('The map could not be arranged: {0}', err.message), 'error', 8000);
  } finally {
    if (seq === S.layoutSeq) busy(false);
  }
}

// ---------------------------------------------------------------------------------------------------------
// map rendering
/* the map was arranged anew: what stays glides to its new place, what is new comes in, what is gone goes out. The camera keeps
   the place it was looking at, so nobody has to search for it again */
function settle(before, cards, was) {
  const seen = b => { const p = $('#viewport').getBoundingClientRect(), x = b.x * was.k + was.x, y = b.y * was.k + was.y; return x < p.width && y < p.height && x + b.w * was.k > 0 && y + b.h * was.k > 0; };
  const sx = (was.x - S.tf.x) / S.tf.k, sy = (was.y - S.tf.y) / S.tf.k, ease = 'cubic-bezier(.3,.75,.2,1)', world = $('#world');
  for (const [id, b] of S.boxes) {
    const el = b.kind === 'type' ? S.dom.cards.get(id) : b.kind === 'module' ? S.dom.modules.get(id) : null, old = before.get(id); if (!el) continue;
    if (old) { const dx = old.x - b.x + sx, dy = old.y - b.y + sy; if (Math.abs(dx) + Math.abs(dy) > 1 && (seen(old) || seen({ ...b, x: b.x - sx, y: b.y - sy }))) el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 520, easing: ease }); }
    else if (seen({ ...b, x: b.x - sx, y: b.y - sy })) el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 0, transform: 'scale(.92)', offset: .35 }, {}], { duration: 560, easing: ease });
  }
  for (const [id, el] of cards) {
    const old = before.get(id); if (S.boxes.has(id) || !old || !seen(old)) continue;
    el.classList.add('ghost'); el.style.left = old.x + sx + 'px'; el.style.top = old.y + sy + 'px'; world.appendChild(el);
    el.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.92)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).onfinish = () => el.remove();
  }
  world.querySelectorAll('svg.edges, svg.sheets, .elabel, .group').forEach(e => e.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, {}], { duration: 620 }));
}
function renderMap(edges, before = new Map()) {
  const world = $('#world'), ix = S.ix, cards = S.dom.cards, was = { ...S.tf };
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
        <div class="module-head" title="${esc(mod.path || '.')}: ${esc(tr(b.collapsed ? 'double-click opens the module' : 'double-click closes the module'))}">
          <span class="mname">${esc(mod.name)}</span><span class="mkind">${esc(mod.kind)}${mod.langs && mod.langs.length ? ' · ' + esc(mod.langs.join(', ')) : ''}</span>
          <span class="mstats">${counts.added ? `<span class="chip st-added">+${counts.added}</span>` : ''}${counts.modified ? `<span class="chip st-modified">~${counts.modified}</span>` : ''}${counts.removed ? `<span class="chip st-removed">−${counts.removed}</span>` : ''}<span>${S.partial.has(id) ? tr('{0} of {1} types', types.filter(t => S.boxes.has(t.id)).length, types.length) : count(types.length, 'type')}</span><span>${b.collapsed ? '▸' : '▾'}</span></span>
        </div>${b.collapsed ? `<div class="module-sum">${esc(mod.path || tr('(root of the repository)'))}</div>` : ''}`;
      const head = d.querySelector('.module-head');
      head.addEventListener('click', ev => { ev.stopPropagation(); selectModule(id); });
      head.addEventListener('dblclick', ev => { ev.stopPropagation(); toggleModule(id); });
      if (b.collapsed) d.addEventListener('dblclick', ev => { ev.stopPropagation(); toggleModule(id); });
      frag.appendChild(d);
      S.dom.modules.set(id, d);
      // a label that keeps its screen size when zoomed far out, so the overview stays readable
      const lab = el('div', 'mlabel', `${esc(mod.name)}${changed ? ` <span class="ml-ch">${count(changed, 'change')}</span>` : ''}`);
      lab.style.left = b.x + 'px'; lab.style.top = b.y + 'px';
      frag.appendChild(lab);
      S.dom.labels.push({ el: lab, room: b.w * 0.96, natural: textWidth(mod.name + (changed ? ' ' + count(changed, 'change') : ''), geo().label()) + 8 });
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
    title.textContent = `${nameOf(e.s)} → ${nameOf(e.t)}: ${kinds.map(k => tr(k)).join(', ')}${e.labels.size ? ' (' + [...e.labels].join(', ') + ')' : ''}`;
    p.appendChild(title);
    svg.appendChild(p);
    const rec = { el: p, s: e.s, t: e.t, kinds, src: e.src };
    if (ix.types.has(e.s) && ix.types.has(e.t)) {
      const hit = document.createElementNS(SVGNS, 'path');
      hit.setAttribute('d', d); hit.setAttribute('class', 'ehit');
      hit.dataset.s = e.s; hit.dataset.t = e.t; hit._edge = p;
      const ht = document.createElementNS(SVGNS, 'title');
      ht.textContent = title.textContent + '. ' + tr('Click to ask about this connection');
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
  const moves = before.size && cards.size && !stillLook() && !Levels.on && S.view === 'map' && S.boxes.size < 700;
  if (!S._fitted && Board.open) S._fitted = true;
  if (S._fitted && !Levels.on) { // the card or the module that was in front of the eyes stays there
    const id = [S.anchor, S.sel.type, S.sel.module].find(i => i && S.boxes.has(i) && before.has(i)), a = id && before.get(id), b = id && S.boxes.get(id);
    if (a && (a.x !== b.x || a.y !== b.y)) { S.tf.x += (a.x - b.x) * S.tf.k; S.tf.y += (a.y - b.y) * S.tf.k; applyTransform(); }
  }
  S.anchor = null;
  if (moves) settle(before, cards, was);
  if (!S._fitted && Levels.on) { if (S.bounds) { S.tf = frameFor({ x: 0, y: 0, w: S.bounds.w, h: S.bounds.h }, mapPad(), 1.1); applyTransform(); } S._fitted = true; } // ready behind the picture of the system
  if (!S._fitted) { if (!(S.opts.notes && N.data && fitNotes())) fit(null, !!moves); S._fitted = true; }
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
// a long name may break where two of its words meet
const splitName = name => Levels.pieces(name).map(esc).join('<wbr>');
function renderCard(t, b) {
  const st = typeStatus(t);
  const d = el('div', 'card' + (st ? ' ' + st : ''));
  Object.assign(d.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
  d.dataset.id = t.id; d.style.setProperty('--big', b.size.big + 'px');
  const name = t.synthetic ? t.name : simple(t.name);
  let html = `<div class="card-head" title="${esc(t.id)}"><span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span>
    <span class="cname">${splitName(t.outer ? t.name : name)}</span>${b.size.word ? `<span class="cstat ${st}">${esc(b.size.word)}</span>` : ''}${b.size.fig ? cardPicture(b.size.fig, st) : ''}</div>`;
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
  if (b.size.more) d.appendChild(el('div', 'mrow more', esc(tr('and {0} more', b.size.more))));
  d.addEventListener('click', ev => { ev.stopPropagation(); if (ev.shiftKey || ev.ctrlKey || ev.metaKey) togglePick('t', t.id); else selectType(t.id); });
  d.addEventListener('dblclick', ev => { ev.stopPropagation(); const ms = (S.ix.typeMembers.get(t.id) || []).filter(m => m.calls && m.calls.length); if (ms.length) openFlow(ms.slice(0, 12).map(m => m.id)); });
  S.dom.cards.set(t.id, d);
  return d;
}

// ---------------------------------------------------------------------------------------------------------
// pan and zoom (shared by the map and the flow view)
/* the wheel sets where the zoom should end, and the camera goes there in a few frames, always round the pointer. beyond(from) may take
   the zoom over at the ends: from the map to the system and back */
function attachPanZoom(port, getTf, apply, { far = 0.04, near = 3, beyond = null, halt = null } = {}) {
  let drag = null, aim = null, raf = 0;
  const put = (tf, k, x, y) => { tf.x = x - (x - tf.x) * (k / tf.k); tf.y = y - (y - tf.y) * (k / tf.k); tf.k = k; apply(); };
  const glide = now => {
    raf = 0; const tf = getTf(); if (!aim || aim.tf !== tf) { aim = null; return; }
    const left = Math.log(aim.k / tf.k), step = Math.abs(left) < .004 ? left : left * (1 - Math.exp(-Math.min(64, now - aim.at) / 55)); aim.at = now;
    put(tf, tf.k * Math.exp(step), aim.x, aim.y);
    if (beyond && beyond({ in: left > 0, x: aim.x, y: aim.y })) { aim = null; return; }
    if (step !== left) raf = requestAnimationFrame(glide); else aim = null;
  };
  port._zoom = (f, x, y) => {
    if (halt && halt() === false) return;
    const tf = getTf(), k = clamp((aim && aim.tf === tf ? aim.k : tf.k) * f, far, near);
    if (stillLook()) { put(tf, k, x, y); if (beyond) beyond({ in: f > 1, x, y }); return; }
    aim = { tf, k, x, y, at: aim && raf ? aim.at : performance.now() - 16 };
    if (!raf) raf = requestAnimationFrame(glide);
  };
  port.addEventListener('wheel', ev => {
    ev.preventDefault();
    const r = port.getBoundingClientRect();
    port._zoom(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0016)), ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });
  port.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    aim = null; if (halt) halt();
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
  const w = $('#world'), { x, y, k } = S.tf, far = k < (collage() ? 0.36 : 0.42);
  w.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  w.classList.toggle('lod-far', far);
  const ls = far ? Math.min(9, 0.75 / k) : 1; // the map label counter-scales, up to nine times
  for (const l of S.dom.labels || []) l.el.style.transform = `translate(0,-100%) scale(${Math.max(1, Math.min(ls, l.room / l.natural))})`;
  Levels.moved(); Scenes.moved();
  scheduleNotes();
  Board.thread();
}
/* the camera goes to a new place: at once when nothing may move, else in one flight that takes the longer the further it is */
function goTo(to, smooth = true, ms = 0) {
  if (!smooth || stillLook()) { halt(); Levels.drop(); S.tf = to; applyTransform(); return Promise.resolve(); }
  return Levels.fly(to, ms);
}
const mapPad = () => { const p = Scenes.pad(); return Board.embed ? { left: 30, right: 30, top: 30, bottom: 30 } : { left: 30 + p.left, right: 30, top: 62, bottom: 74 + p.bottom }; };
function fit(boxes = null, smooth = true) {
  const b = boxes && boxes.length ? union(boxes) : S.bounds ? { x: 0, y: 0, w: S.bounds.w, h: S.bounds.h } : null;
  if (!b || !$('#viewport').getBoundingClientRect().width) return Promise.resolve();
  return goTo(frameFor(b, mapPad(), 1.1), smooth);
}
function centerOn(id, minK = 0.75) {
  const b = S.boxes.get(id);
  if (!b) return Promise.resolve();
  const port = $('#viewport').getBoundingClientRect(), p = Scenes.pad();
  const k = Math.max(Levels.on || Business.on ? 0 : Math.min(S.tf.k, 1.6), minK);
  const h = Math.min(b.h, port.height / k * 0.6);
  return goTo({ k, x: (port.width + p.left) / 2 - (b.x + b.w / 2) * k, y: port.height / 2 - (b.y + h / 2) * k });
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
  $$('#left [data-goto]').forEach(b => b.classList.toggle('on', b.dataset.goto === S.sel.type));
  markPicks(); renderAsk();
}
const moduleOf = id => (S.ix.types.has(id) ? S.ix.types.get(id).module : id);
function selectType(id, { center = false, member = null, inspect = true } = {}) {
  if (Pick.items.size) { Pick.items.clear(); markPicks(); }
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
    const ins = $('#rightIn'), e = !Here.open && $(`#inspector .mem[data-id="${CSS.escape(id)}"]`);
    if (e) ins.scrollTo({ top: e.getBoundingClientRect().top - ins.getBoundingClientRect().top + ins.scrollTop - 8, behavior: 'smooth' });
  });
  if (S.view === 'flow') markFlowSelection();
}
function selectModule(id) {
  if (Pick.items.size) { Pick.items.clear(); markPicks(); }
  S.sel = { type: null, member: null, module: id };
  applySelection();
  renderInspector();
}
function clearSelection() { Pick.items.clear(); markPicks(); S.sel = { type: null, member: null, module: null }; applySelection(); $('#inspector').innerHTML = ''; $('#right').hidden = !Here.open; } // an answer stays until it is closed
async function ensureVisible(ids) {
  // the view stays as it is; only the places that are asked for join it
  let relayout = false;
  for (const id of [ids].flat()) {
    const t = S.ix.types.get(id);
    if (!t) continue;
    if (S.collapsed.delete(t.module)) { relayout = true; if (S.model.types.filter(x => x.module === t.module).length > 240) S.partial.add(t.module); }
    if (!S.boxes.has(id) && !S.extra.has(id)) { S.extra.add(id); relayout = true; }
  }
  if (relayout) await layoutMap();
}
function toggleModule(id) {
  S.anchor = id; S.partial.delete(id);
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
  if (!lines) return `<div class="muted">${esc(tr('The source is not here.'))}</div>`;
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
      html += run.slice(0, 3).join('') + `<div class="l skip" data-hidden="${esc(encodeURIComponent(run.slice(3, -3).join('')))}"><span class="n"></span><span class="n n2"></span><span class="s">⋯ ${esc(tr('unchanged lines: {0}', run.length - 6))}</span></div>` + run.slice(-3).join('');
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
function statusChip(st) { return st ? `<span class="chip st-${st}">${esc(tr(st))}</span>` : ''; }
function locLine(file, line, end) { return `<div class="ins-loc">${esc(file)}:${line}${end && end !== line ? '–' + end : ''}<span class="copy" title="${esc(tr('Copy the path'))}" data-copy="${esc(file + ':' + line)}">⧉</span></div>`; }
function renderInspector() {
  const ins = $('#inspector');
  Here.moved();
  $('#right').hidden = false;
  if (S.sel.module) { ins.innerHTML = moduleInspector(S.sel.module); return; }
  const t = S.ix.types.get(S.sel.type);
  if (!t) { ins.innerHTML = ''; $('#right').hidden = !Here.open; return; }
  const ix = S.ix, st = typeStatus(t);
  const mod = ix.modules.get(t.module);
  let h = (collage() ? printPlate(simple(t.name), t.id) : '') + `<div class="ins-head"><span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span><h2>${esc(t.synthetic ? t.name : t.name)}</h2>${statusChip(st)}</div>${sayButton()}`;
  h += locLine(t.side === 'base' ? t.baseFile : t.file, t.side === 'base' ? t.baseLine : t.line, t.side === 'base' ? t.baseEnd : t.end);
  h += `<div class="chips"><span class="chip">${esc(t.kind)}</span>${t.ns && t.ns !== (mod ? mod.name : t.module) ? `<span class="chip" title="${esc(tr('namespace'))}">${esc(t.ns)}</span>` : ''}<span class="chip link" data-module="${esc(t.module)}">${esc(mod ? mod.name : t.module)}</span>${(t.stereo || []).map(s => `<span class="chip" style="color:var(--stereo)">${esc(STEREO_LABEL[s] || s)}</span>`).join('')}${(t.mods || []).map(s => `<span class="chip muted">${esc(s)}</span>`).join('')}</div>`;
  if (t.movedFrom) h += `<div class="ins-sec"><span class="chip st-modified">${esc(tr('moved from {0}', t.movedFrom.replace(/^\w+:/, '')))}</span></div>`;
  if (t.headerChanged) h += `<div class="ins-sec"><span class="chip st-modified">${esc(tr('the declaration changed'))}</span></div>`;
  if (t.doc) h += `<div class="ins-doc">${esc(t.doc)}</div>`;
  else h += `<div class="ins-doc muted">${esc(describeType(t))}</div>`;
  const bases = (t.bases || []);
  if (bases.length) h += sec(tr('Based on'), bases.map(([text, id, rel]) => id ? chip(id, text) : `<span class="chip" title="${esc(rel)}">${esc(text)}</span>`).join(''));
  const derived = ix.derived.get(t.id) || [];
  if (derived.length) h += sec(tr(t.kind === 'interface' ? 'Implemented by' : 'Extended by'), derived.map(id => chip(id)).join(''));
  const eps = (ix.typeMembers.get(t.id) || []).flatMap(m => (m.ep || []).map(e => ({ e, m })));
  if (eps.length) h += sec(tr('Addresses ({0})', eps.length), eps.map(({ e, m }) => `<div class="call res" data-member="${esc(m.id)}"><span class="verb ${esc(e[0])}">${esc(e[0])}</span>${esc(e[1])}${memberStatus(m) ? ' <span class="dot ' + memberStatus(m) + '"></span>' : ''}</div>`).join(''), 'calls-list');
  const does = Business.casesOf(t.id); if (does.length) h += sec(tr('What people do with it'), does.map(c => `<button type="button" class="chip link" data-case="${esc(c.id)}">${esc(c.n)}</button>`).join(''));
  const cons = t.consumes || [];
  if (cons.length) h += sec(tr('Listens to messages'), cons.map(([name, id]) => msgChip(name, id)).join(''));
  const pubs = [...new Map((ix.typeMembers.get(t.id) || []).flatMap(m => m.pub || []).map(p => [p[0], p])).values()];
  if (pubs.length) h += sec(tr('Sends messages'), pubs.map(([name, id]) => msgChip(name, id)).join(''));
  const outT = groupEdges(ix.out.get(t.id) || [], 't'), inT = groupEdges(ix.in.get(t.id) || [], 's');
  if (outT.length) h += sec(tr('Uses ({0})', outT.length), outT.map(([id, k]) => chip(id, nameOf(id), '', k)).join(''));
  if (inT.length) h += sec(tr('Used by ({0})', inT.length), inT.map(([id, k]) => chip(id, nameOf(id), '', k)).join(''));
  const members = ix.typeMembers.get(t.id) || [];
  h += `<div class="ins-sec"><h4>${esc(tr('Contents ({0})', members.length))}<span class="seg-toggle" style="margin-left:auto"><button data-act="expand-all">${esc(tr('open all'))}</button><button data-act="collapse-all">${esc(tr('close all'))}</button></span></h4>${members.map(memberBlock).join('')}</div>`;
  h += `<div class="ins-actions"><button class="btn small" data-act="type-source">${esc(tr(S.expanded.has('src:' + t.id) ? 'Hide the code' : t.status === 'modified' && t.diff ? 'Whole change' : 'Whole code'))}</button>${members.some(m => m.calls && m.calls.length) ? '<button class="btn small" data-act="type-flow">' + esc(tr('Flow from here')) + '</button>' : ''}<button class="btn small" data-act="center">${esc(tr('Show on the map'))}</button></div>`;
  if (S.expanded.has('src:' + t.id)) {
    if (t.status === 'modified' && t.diff) h += diffView(t.baseFile, t.baseLine, t.baseEnd, t.diffFile, (t.parts.find(p => p[0] === t.diffFile) || [0, t.line])[1], 0, t.diff);
    else if (t.side === 'base') h += codeView(t.baseFile, t.baseLine, t.baseEnd, true);
    else h += codeView(t.file, t.line, t.end);
  }
  ins.innerHTML = h;
  if (!Here.lead) $('#rightIn').scrollTop = 0;
}
const sayButton = () => (SERVER && !Board.embed ? `<div class="ins-say"><button type="button" class="pill sm k" data-act="say"><i class="star" aria-hidden="true"></i>${esc(tr('Explain'))}</button><kbd>E</kbd></div>` : '');
function sec(title, body, cls = 'chips') { return `<div class="ins-sec"><h4>${esc(title)}</h4><div class="${cls}">${body}</div></div>`; }
function msgChip(name, id) {
  const cons = S.ix.msgCons.get(name) || [], pubs = S.ix.msgPub.get(name) || [];
  const tip = tr('sent by: {0}, received by: {1}', pubs.length, cons.length);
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
  return [...m.entries()].map(([id, ks]) => [id, [...ks].map(k => tr(k)).join(', ')]).sort((a, b) => rank(a[0]) - rank(b[0]) || nameOf(a[0]).localeCompare(nameOf(b[0])));
}
function describeType(t) {
  const ix = S.ix, ms = ix.typeMembers.get(t.id) || [];
  const parts = [];
  const counts = {};
  ms.forEach(m => { counts[m.kind] = (counts[m.kind] || 0) + 1; });
  parts.push(Object.entries(counts).map(([k, n]) => count(n, k)).join(', ') || tr('nothing inside'));
  if (t.consumes && t.consumes.length) parts.push(tr('listens to {0}', t.consumes.map(c => c[0]).join(', ')));
  const deps = groupEdges(ix.out.get(t.id) || [], 't').slice(0, 5).map(([id]) => nameOf(id));
  if (deps.length) parts.push(tr('uses {0}', deps.join(', ')));
  return parts.join(' · ');
}
function memberBlock(m) {
  const st = memberStatus(m), open = S.expanded.has(m.id), sel = S.sel.member === m.id;
  const r = rowLabel(m);
  let h = `<div class="mem ${m.status || ''}${sel ? ' sel' : ''}" data-id="${esc(m.id)}"><div class="mem-head" data-toggle="${esc(m.id)}">
    ${r.verb ? `<span class="verb ${esc(r.verb)}">${esc(r.verb)}</span>` : `<span class="mi ${esc(m.kind)}" style="font:600 11px var(--mono);width:14px;text-align:center">${MEMBER_ICON[m.kind] ?? '·'}</span>`}
    <span class="nm">${esc(m.kind === 'endpoint' ? r.name : m.name)}</span><span class="sig">${esc(m.kind === 'endpoint' ? '' : m.sig)}</span>${st ? `<span class="dot ${st}" title="${esc(tr(st))}"></span>` : ''}<span class="muted">${open ? '▾' : '▸'}</span></div>`;
  if (open) h += `<div class="mem-body">${memberBody(m)}</div>`;
  return h + '</div>';
}
function memberBody(m) {
  const ix = S.ix;
  let h = '';
  if (m.status === 'modified' || m.status === 'removed' || m.status === 'added' || m.renamedFrom) {
    h += `<div class="row">${statusChip(m.status)}${m.renamedFrom ? `<span class="chip st-modified">${esc(tr('the signature changed'))}</span>` : ''}${ix.impactedMembers.has(m.id) ? `<span class="chip st-impacted">${esc(tr('calls changed code'))}</span>` : ''}</div>`;
  } else if (ix.impactedMembers.has(m.id)) h += `<div class="row"><span class="chip st-impacted">${esc(tr('calls changed code'))}</span></div>`;
  if (m.doc) h += `<div class="ins-doc">${esc(m.doc)}</div>`;
  h += locLine(m.side === 'base' ? m.baseFile : m.file, m.side === 'base' ? m.baseLine : m.line, m.side === 'base' ? m.baseEnd : m.end);
  const mode = S.codeMode.get(m.id) || (m.status === 'modified' ? 'diff' : 'code');
  if (m.status === 'modified' && m.diff) {
    h += `<div class="row"><span class="lbl">${esc(tr('code'))}</span><span class="seg-toggle"><button data-mode="diff" data-mid="${esc(m.id)}" class="${mode === 'diff' ? 'on' : ''}">${esc(tr('change'))}</button><button data-mode="code" data-mid="${esc(m.id)}" class="${mode === 'code' ? 'on' : ''}">${esc(tr('after'))}</button><button data-mode="old" data-mid="${esc(m.id)}" class="${mode === 'old' ? 'on' : ''}">${esc(tr('before'))}</button></span></div>`;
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
  if (m.ep && m.ep.length) h += `<div class="row"><span class="lbl">${esc(tr('address'))}</span>${m.ep.map(e => `<span class="verb ${esc(e[0])}">${esc(e[0])}</span> <span style="font-family:var(--mono)">${esc(e[1])}</span>`).join(' ')}</div>`;
  if (m.pub && m.pub.length) h += `<div class="row"><span class="lbl">${esc(tr('sends'))}</span>${m.pub.map(([n, id]) => msgChip(n, id)).join('')}</div>`;
  const calls = m.calls || [];
  const resolved = calls.filter(c => c[4] || c[5]), ext = calls.filter(c => !c[4] && !c[5]);
  if (resolved.length) {
    h += `<div class="row"><span class="lbl">${esc(tr('calls'))}</span></div><div class="calls-list">${resolved.map(c => {
      const target = c[4] ? ix.members.get(c[4]) : null;
      const st = target ? memberStatus(target) : (c[5] && ix.types.get(c[5]) ? typeStatus(ix.types.get(c[5])) : null);
      const label = target ? `${nameOf(target.t)}.${target.kind === 'endpoint' ? target.name : target.name}` : `${nameOf(c[5])}.${c[0]}`;
      return `<div class="call res" ${c[4] ? `data-member="${esc(c[4])}"` : `data-goto="${esc(c[5])}"`}><span class="ln">${c[2]}</span>${c[3] === 'new' ? '<span class="muted">new</span>' : ''}${c[3] === 'render' ? '<span class="muted">&lt;/&gt;</span>' : ''}<span>${esc(label)}</span>${st ? `<span class="dot ${st}"></span>` : ''}</div>`;
    }).join('')}</div>`;
  }
  const callers = ix.callers.get(m.id) || [];
  if (callers.length) h += `<div class="row"><span class="lbl">${esc(tr('called by'))}</span>${[...new Set(callers.map(c => c.from))].map(memberLink).join('')}</div>`;
  if (ext.length) h += `<details class="row"><summary class="muted" style="cursor:pointer">${esc(tr('calls outside this project: {0}', ext.length))}</summary><div class="calls-list">${ext.slice(0, 120).map(c => `<div class="call ext"><span class="ln">${c[2]}</span>${esc(c[1] && c[1] !== '…' ? c[1] + '.' : '')}${esc(c[0])}</div>`).join('')}</div></details>`;
  h += `<div class="ins-actions">${SERVER && !Board.embed ? `<button class="btn small" data-act="say" data-of="${esc(m.id)}">${esc(tr('Explain'))}</button>` : ''}${calls.length || callers.length || (m.pub && m.pub.length) ? `<button class="btn small" data-flow="${esc(m.id)}">${esc(tr('Flow from here'))}</button>` : ''}</div>`;
  return h;
}
function moduleInspector(id) {
  const ix = S.ix, mod = ix.modules.get(id);
  const types = S.model.types.filter(t => t.module === id);
  const changed = types.filter(t => t.status);
  const dependents = S.model.modules.filter(m => (m.deps || []).includes(id));
  let h = `<div class="ins-head"><span class="ki module">M</span><h2>${esc(mod.name)}</h2></div>${sayButton()}`;
  h += `<div class="ins-loc">${esc(mod.manifest || mod.path || tr('(root of the repository)'))}</div>`;
  h += `<div class="chips"><span class="chip">${esc(mod.kind)}</span>${(mod.langs || []).map(l => `<span class="chip">${esc(l)}</span>`).join('')}${mod.test ? `<span class="chip">${esc(tr('tests'))}</span>` : ''}<span class="chip">${count(types.length, 'type')}</span></div>`;
  if ((mod.deps || []).length) h += sec(tr('Uses'), mod.deps.map(d => `<span class="chip link" data-module="${esc(d)}">${esc((ix.modules.get(d) || {}).name || d)}</span>`).join(''));
  if (dependents.length) h += sec(tr('Used by'), dependents.map(d => `<span class="chip link" data-module="${esc(d.id)}">${esc(d.name)}</span>`).join(''));
  if (changed.length) h += sec(tr('Changed ({0})', changed.length), changed.map(t => chip(t.id)).join(''));
  const eps = types.flatMap(t => (ix.typeMembers.get(t.id) || []).flatMap(m => (m.ep || []).map(e => ({ e, m }))));
  if (eps.length) h += sec(tr('Addresses ({0})', eps.length), eps.map(({ e, m }) => `<div class="call res" data-member="${esc(m.id)}"><span class="verb ${esc(e[0])}">${esc(e[0])}</span>${esc(e[1])}</div>`).join(''), 'calls-list');
  h += `<div class="ins-actions"><button class="btn small" data-act="toggle-module" data-id="${esc(id)}">${esc(tr(S.collapsed.has(id) ? 'Open the module' : 'Close the module'))}</button></div>`;
  return h;
}
function wireInspector() {
  const ins = $('#inspector');
  ins.addEventListener('click', ev => {
    const t = ev.target;
    const go = t.closest('[data-goto]'); if (go) { const id = go.dataset.goto; if (S.ix.types.has(id)) selectType(id, { center: S.view === 'map' }); return; }
    const mem = t.closest('[data-member]'); if (mem) { selectMember(mem.dataset.member, { center: S.view === 'map' }); return; }
    const own = t.closest('[data-case]'); if (own) { Business.show(own.dataset.case); return; }
    const mod = t.closest('[data-module]'); if (mod) { selectModule(mod.dataset.module); return; }
    const copy = t.closest('[data-copy]'); if (copy) { navigator.clipboard && navigator.clipboard.writeText(copy.dataset.copy); toast(tr('Copied: {0}', copy.dataset.copy), '', 1500); return; }
    const mode = t.closest('[data-mode]'); if (mode) { S.codeMode.set(mode.dataset.mid, mode.dataset.mode); rerenderMember(mode.dataset.mid); return; }
    const fl = t.closest('[data-flow]'); if (fl) { openFlow([fl.dataset.flow]); return; }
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
    if (a === 'say') { const of = act.dataset.of; if (of && S.sel.member !== of) { S.sel.member = of; applySelection(); renderAsk(); } planOk().then(ok => ok && Here.ask()); return; }
    if (a === 'expand-all' && type) { (S.ix.typeMembers.get(type.id) || []).forEach(m => S.expanded.add(m.id)); renderInspector(); }
    if (a === 'collapse-all' && type) { (S.ix.typeMembers.get(type.id) || []).forEach(m => S.expanded.delete(m.id)); renderInspector(); }
    if (a === 'type-source' && type) { const k = 'src:' + type.id; if (S.expanded.has(k)) S.expanded.delete(k); else S.expanded.add(k); const port = $('#rightIn'), top = port.scrollTop; renderInspector(); port.scrollTop = top; }
    if (a === 'type-flow' && type) openFlow((S.ix.typeMembers.get(type.id) || []).filter(m => m.calls && m.calls.length).slice(0, 12).map(m => m.id));
    if (a === 'center' && type) { setView('map'); ensureVisible(type.id).then(() => centerOn(type.id)); }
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
    fitsGoal: true, summary: `${count(c.nodes.length, 'change')}, +${c.adds} −${c.dels}`,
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
  S.extra.clear(); S._fitted = false;
  renderChanges();
  layoutMap();
}

// ---------------------------------------------------------------------------------------------------------
// the list at the left: what changed, module by module, or all of the code
const SIGN = { added: '+', modified: '±', removed: '−', impacted: '' };
const head3 = (text, n) => `<h3>${esc(text)}${n == null ? '' : ` <span class="n">${n}</span>`}</h3>`;
const place = (t, sub, cls = '') => `<button type="button" class="pl ${cls}${S.sel.type === t.id ? ' on' : ''}" data-goto="${esc(t.id)}" title="${esc(t.id)}"><b>${esc(t.name)}</b>${sub}</button>`;
function memberLine(m) {
  const calls = ['method', 'function', 'ctor', 'component', 'operator', 'indexer'].includes(m.kind), args = calls ? '(' + short((m.params || []).map(p => p[1]).filter(Boolean).join(', '), 30) + ')' : '';
  return `<button type="button" class="pm ${m.status}" data-member="${esc(m.id)}" title="${esc(m.sig || m.name)}"><span aria-label="${esc(tr(m.status))}">${SIGN[m.status]}</span> ${esc(m.name + args)}</button>`;
}
function renderChanges() {
  const box = $('#tab-changes'), M = S.model, ix = S.ix, si = M.meta.scopeInfo || {}, keep = box.scrollTop;
  $('#listChanges').textContent = tr('Changes') + (ix.changedTypes.size ? ' ' + ix.changedTypes.size : '');
  let h = si.url || si.author ? `<p class="about">${esc(M.meta.label || '')}${si.author ? ' · ' + esc(si.author) : ''}${si.url ? ` <a href="${esc(si.url)}" target="_blank" rel="noreferrer">${esc(tr('Open on GitHub'))}</a>` : ''}</p>` : '';
  const goal = M.notes && M.notes.goal, srcFiles = M.files.filter(f => f.status), files = [...srcFiles, ...(M.otherChanges || [])], groups = groupList(), findings = M.findings || [];
  if (goal) h += `<p class="about">${esc(goal)}</p>`;
  if (!M.summary || (!ix.hasChanges && !files.length)) {
    box.innerHTML = h + `<p class="empty">${esc(tr(M.summary ? 'Nothing changed here.' : SERVER ? 'The map shows the project as it is. To see a change, choose above what to compare.' : 'This file shows the project as it is, without a change.'))}</p>`;
    return;
  }
  for (const mod of M.modules) {
    const types = M.types.filter(t => t.module === mod.id && t.status);
    if (!types.length) continue;
    types.sort((a, b) => STATUS.indexOf(a.status) - STATUS.indexOf(b.status) || nameOf(a.id).localeCompare(nameOf(b.id)));
    h += head3(mod.name) + types.map(t => {
      const ms = t.status === 'modified' ? (ix.typeMembers.get(t.id) || []).filter(m => m.status) : [];
      const word = t.status === 'modified' && !t.movedFrom ? '' : `<span class="st ${t.status}">${esc(statusWord(t))}</span>`;
      return `<div class="pg">${place(t, word)}${ms.slice(0, 30).map(memberLine).join('')}${ms.length > 30 ? `<span class="pm">${esc(tr('and {0} more', ms.length - 30))}</span>` : ''}</div>`;
    }).join('');
  }
  const hit = S.opts.impact ? [...ix.impacted].map(id => ix.types.get(id)) : [];
  if (hit.length) {
    const row = t => place(t, `<span class="sub">${esc((ix.modules.get(t.module) || {}).name || '')}</span>`);
    h += head3(tr('Affected by the change')) + hit.slice(0, 8).map(row).join('') + (hit.length > 8 ? `<details><summary>${esc(tr('and {0} more', hit.length - 8))}</summary>${hit.slice(8).map(row).join('')}</details>` : '');
  }
  if (findings.length) {
    h += head3(tr('Worth checking')) + findings.map(f => `<button type="button" class="pf" data-finding="${esc((f.targets || [])[0] || '')}" title="${esc((f.evidence || [])[0] || f.rule)}">${esc(said(f.message))}</button>`).join('');
  }
  if (groups.length > 1) {
    h += head3(tr('Parts of the change')) + groups.map((g, i) => {
      const n = (g.targets || []).length || ((clusterList().find(c => (g.clusters || []).includes(c.id)) || {}).nodes || []).length;
      return `<button type="button" class="pl group-chip${S.groupFocus === g.id ? ' on' : ''}" aria-pressed="${S.groupFocus === g.id}" data-group="${esc(g.id)}" style="--g:${g.color || GROUP_COLORS[i % GROUP_COLORS.length]}"><i class="swatch" aria-hidden="true"></i><b>${esc(g.title || g.id)}</b>
        <span class="sub">${count(n, 'change')}${g.suggestSplit ? ' · ' + esc(tr('better on its own')) : g.fitsGoal === false ? ' · ' + esc(tr('does not fit the goal')) : ''}</span></button>`;
    }).join('');
  }
  if (files.length) {
    h += `<details class="files"${S.filesOpen ? ' open' : ''}><summary>${head3(tr('Files'), files.length)}${icon('down')}${M.summary ? `<span class="nums"><span class="a">+${M.summary.adds}</span> <span class="r">−${M.summary.dels}</span></span>` : ''}</summary>` + files.sort((a, b) => a.path.localeCompare(b.path)).map(f => {
      const t = M.types.find(x => x.status && x.file === f.path);
      return `<button type="button" class="ch-file"${t ? ` data-goto="${esc(t.id)}"` : ' disabled'} title="${esc(f.oldPath ? f.oldPath + ' → ' + f.path : f.path)}"><span class="nm">${esc(f.path)}</span><span class="nums"><span class="a">+${f.adds || 0}</span> <span class="r">−${f.dels || 0}</span></span></button>`;
    }).join('') + '</details>';
  }
  box.innerHTML = h;
  const det = box.querySelector('.files');
  if (det) det.addEventListener('toggle', () => { S.filesOpen = det.open; });
  box.scrollTop = keep;
}
function showList(name) {
  S.list = name;
  $$('[data-list]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.list === name)));
  $('#tab-changes').hidden = name !== 'changes'; $('#tab-code').hidden = name !== 'code';
}
function openRail(on) { $('#left').classList.toggle('open', on); $('#scrim').hidden = !on; if (on) $('#listChanges').focus({ preventScroll: true }); }
function wireLeft() {
  const goto = (id, member) => { openRail(false); if (S.view !== 'map') setView('map'); if (member) selectMember(member, { center: true }); else selectType(id, { center: true }); };
  $('#left').addEventListener('click', ev => {
    const grp = ev.target.closest('[data-group]'), finding = ev.target.closest('[data-finding]'), mem = ev.target.closest('[data-member]'), go = ev.target.closest('[data-goto]'), mod = ev.target.closest('[data-module]'), list = ev.target.closest('[data-list]');
    if (list) showList(list.dataset.list);
    else if (grp) setGroupFocus(grp.dataset.group);
    else if (finding) { const ref = resolveRef(finding.dataset.finding); if (ref) goto(ref.type, ref.member); }
    else if (mem) goto(null, mem.dataset.member);
    else if (go) goto(go.dataset.goto);
    else if (mod) { ev.preventDefault(); openRail(false); selectModule(mod.dataset.module); }
  });
  $('#tab-code').addEventListener('input', ev => { if (ev.target.classList.contains('filter')) filterCode(ev.target.value); });
  $('#openLeft').addEventListener('click', () => openRail(true));
  $('#scrim').addEventListener('click', () => openRail(false));
}
function renderCode() {
  const typed = ($('#tab-code .filter') || {}).value || '';
  let h = `<input class="filter line" placeholder="${esc(tr('Filter the list'))}" aria-label="${esc(tr('Filter the list'))}" value="${esc(typed)}" autocomplete="off" spellcheck="false">`;
  for (const mod of S.model.modules) {
    const types = S.model.types.filter(t => t.module === mod.id);
    if (!types.length) continue;
    const groups = new Map();
    types.forEach(t => { const k = groupKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
    h += `<details class="tree"${S.model.modules.length < 12 ? ' open' : ''}><summary>${head3(mod.name, types.length)}<button type="button" class="ib small" data-module="${esc(mod.id)}" title="${esc(tr('About the module'))}" aria-label="${esc(tr('About the module'))}">${icon('back')}</button></summary>`;
    for (const [k, ts] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const rows = ts.sort((a, b) => a.name.localeCompare(b.name)).map(t => {
        const st = typeStatus(t);
        return `<button type="button" class="leaf${S.sel.type === t.id ? ' on' : ''}" data-goto="${esc(t.id)}" data-name="${esc(t.name.toLowerCase())}"><span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span><span class="nm">${esc(t.name)}</span>${st ? ` <span class="dot ${st}" title="${esc(tr(st))}"></span>` : ''}</button>`;
      }).join('');
      h += groups.size === 1 ? rows : `<details${groups.size < 4 ? ' open' : ''}><summary class="sub">${esc(groupLabel(k, mod))} (${ts.length})</summary>${rows}</details>`;
    }
    h += '</details>';
  }
  $('#tab-code').innerHTML = h;
  if (typed) filterCode(typed);
}
function filterCode(q) {
  q = q.trim().toLowerCase();
  $$('#tab-code .leaf').forEach(l => { l.hidden = q && !l.dataset.name.includes(q); });
  $$('#tab-code .tree').forEach(d => { d.hidden = q && ![...d.querySelectorAll('.leaf')].some(l => !l.hidden); });
  if (q) $$('#tab-code details').forEach(d => { d.open = true; });
}

// ---------------------------------------------------------------------------------------------------------
// search
function wireSearch() {
  const input = $('#search'), box = $('#searchResults');
  let results = [], active = 0;
  const render = () => {
    const none = !results.length && input.value.trim().length > 1;
    box.hidden = !results.length && !none;
    box.innerHTML = none ? `<p class="empty">${esc(tr('Nothing has that name.'))}</p>` : results.map((r, i) => `<div class="sr ${i === active ? 'active' : ''}" data-i="${i}">${r.html}<span class="where">${esc(r.where)}</span></div>`).join('');
    const on = box.querySelector('.active'); if (on) on.scrollIntoView({ block: 'nearest' });
  };
  const dot = st => (st ? `<span class="dot ${st}" title="${esc(tr(st))}"></span>` : '');
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    results = []; active = 0;
    if (q.length < 2) { render(); return; }
    const score = n => { const s = n.toLowerCase(); return s === q ? 0 : s.startsWith(q) ? 1 : s.includes(q) ? 2 : 9; };
    for (const t of S.model.types) {
      const sc = Math.min(score(simple(t.name)), score(t.name));
      if (sc < 9) results.push({ sc, kind: 0, id: t.id, html: `<span class="ki ${esc(t.kind)}">${KIND_LETTER[t.kind] || '?'}</span><b>${esc(t.name)}</b>${dot(t.status)}`, where: (S.ix.modules.get(t.module) || {}).name || '' });
    }
    for (const m of S.model.members) {
      const sc = score(m.name);
      if (sc < 9) results.push({ sc, kind: 1, member: m.id, html: `<span class="mi ${esc(m.kind)}">${MEMBER_ICON[m.kind] ?? '·'}</span>${esc(short(m.name, 50))}${dot(m.status)}`, where: nameOf(m.t) });
    }
    for (const f of S.model.files) {
      const sc = Math.min(score(f.path.split('/').pop()), score(f.path)), t = sc < 9 && S.model.types.find(x => x.file === f.path);
      if (t) results.push({ sc, kind: 2, id: t.id, html: `<span class="mi">▤</span>${esc(f.path)}${dot(t.status)}`, where: tr('file') });
    }
    results.sort((a, b) => a.sc - b.sc || a.kind - b.kind);
    results = results.slice(0, 40);
    render();
  });
  const choose = i => {
    const r = results[i];
    if (!r) return;
    popup(null);
    if (r.member) selectMember(r.member, { center: S.view === 'map' }); else selectType(r.id, { center: S.view === 'map' });
  };
  // say a name: results show as you speak; Enter or a click picks one
  micFor(input, { squash: true, title: 'Say the name', onFinal: () => { input.focus(); render(); } });
  input.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown') { active = Math.min(results.length - 1, active + 1); render(); ev.preventDefault(); }
    if (ev.key === 'ArrowUp') { active = Math.max(0, active - 1); render(); ev.preventDefault(); }
    if (ev.key === 'Enter') choose(active);
  });
  box.addEventListener('mousedown', ev => { const r = ev.target.closest('.sr'); if (r) { ev.preventDefault(); choose(+r.dataset.i); } });
}
/* one panel under the header at a time: the search or the view. A click elsewhere and Esc close it */
const POPS = { search: ['#openSearch', '#searchPop'], view: ['#openView', '#viewPop'] };
function popup(name) {
  let was = null;
  for (const [k, [button, box]] of Object.entries(POPS)) {
    if (!$(box).hidden) was = k;
    $(box).hidden = k !== name; $(button).setAttribute('aria-expanded', String(k === name));
  }
  if (name === 'search') { $('#search').focus(); $('#search').select(); }
  if (name === 'view') { S.viewMore = false; renderView(); }
  if (!name && was && $(POPS[was][1]).contains(document.activeElement)) $(POPS[was][0]).focus();
  return was;
}
const popped = () => Object.keys(POPS).find(k => !$(POPS[k][1]).hidden);

// ---------------------------------------------------------------------------------------------------------
// flow view: call graph from one or more members, through messages to their consumers
function setView(v) {
  S.view = v;
  $('#viewMap').setAttribute('aria-pressed', String(v === 'map'));
  $('#viewFlow').setAttribute('aria-pressed', String(v === 'flow'));
  $('#viewIdeas').setAttribute('aria-pressed', String(v === 'ideas'));
  $('#viewport').hidden = v !== 'map';
  $('#flowport').hidden = v !== 'flow';
  $('#ideas').hidden = v !== 'ideas'; $('#hud').hidden = v === 'ideas';
  if (v === 'ideas') { if (Board.open) Board.close(); drawIdeas(); } else if (ideas) ideas.stop();
  if (popped() === 'view') renderView();
  scheduleNotes();
  if (v === 'flow') {
    if (!S.flow.roots.length) {
      const sel = S.sel.member || (S.sel.type && ((S.ix.typeMembers.get(S.sel.type) || []).find(m => m.calls && m.calls.length) || {}).id);
      if (sel) S.flow.roots = [sel];
    }
    layoutFlow();
  }
}
/* the third face: what is thought about this code, on a map of its own. In the middle stands what the change is for; round
   it the notes of the review, the findings and the drawings, each with the picture of what it speaks about. Dots join two
   thoughts that point at the same code, and a dashed slip is a question nobody has followed yet */
let ideas = null;
const placesKey = () => 'archlens.ideas.' + S.model.meta.repo + '|' + (S.model.meta.label || '');
function ideaData() {
  const M = S.model, data = noteData(), items = ((data && data.notes) || []).map((n, i) => ({ n, i, targets: (n.targets || []).map(resolveRef).filter(Boolean) })), drawn = Board.state.drawings, ready = Board.state.lenses, all = [], links = [], real = new Map(), at = (() => { try { return JSON.parse(localStorage.getItem(placesKey()) || '{}'); } catch (_) { return {}; } })();
  const put = n => { if (at[n.id]) n.xy = { x: at[n.id][0], y: at[n.id][1] }; all.push(n); return n; };
  const fig = (text, id) => Press.named(text) || Press.pick(text, null, Press.hash(id)), names = targets => targets.map(t => nameOf(t.type));
  const goal = (data && data.goal) || (M.goal && (M.goal.title || M.goal.text)) || '', written = data && !data.auto, root = goal || (written && data.title) || (S.ix.hasChanges ? said(M.meta.label) : M.meta.repo);
  put({ id: 'root', parent: null, title: root, kick: (written && data.summary) || (goal ? '' : S.ix.hasChanges ? M.meta.repo : count(M.modules.length, 'module')), fig: fig(root, 'root') });
  const notes = items.filter(it => !it.n.finding), groups = written && M.notes && Array.isArray(M.notes.groups) ? M.notes.groups : [], hubOf = id => (groups.some(g => g.id === id) ? 'g:' + id : 'h:notes');
  const hub = (id, title, text) => put({ id, parent: 'root', hub: true, title, kick: text || '', fig: fig(title + ' ' + (text || ''), id) });
  if (notes.length) {
    const used = [...new Set(notes.map(it => hubOf(it.n.group)))];
    if (used.length > 1) for (const id of used) { const g = groups.find(x => 'g:' + x.id === id); hub(id, g ? g.title || g.id : tr('What changed'), g && g.summary); }
    notes.slice(0, 16).forEach(it => { const n = it.n, id = 'n:' + (n.id || it.i); real.set(id, names(it.targets));
      put({ id, parent: used.length > 1 ? hubOf(n.group) : 'root', title: n.title || '', kick: n.text || n.after || '', note: it.targets[0] ? nameOf(it.targets[0].type) : '', fig: fig((n.title || '') + ' ' + names(it.targets).join(' '), id), when: it.i, run: () => showNote(it) }); });
    ((data && data.links) || []).forEach(l => { if (all.some(x => x.id === 'n:' + l.from) && all.some(x => x.id === 'n:' + l.to)) links.push({ a: 'n:' + l.from, b: 'n:' + l.to, how: l.label === tr('then') ? '' : l.label || '' }); });
  }
  const finds = items.filter(it => it.n.finding);
  if (finds.length) { hub('h:finds', tr('Worth checking')); finds.slice(0, 8).forEach(it => { const id = 'f:' + it.i; real.set(id, names(it.targets)); put({ id, parent: 'h:finds', title: it.n.title, kick: it.n.why || '', fig: fig(it.n.title, id), when: 100 + it.i, run: () => showNote(it) }); }); }
  const pictures = d => d.steps.map(s => { const n = d.nodes.find(x => s.show[0] === x.id) || {}; return { t: s.h, f: Press.named(n.label || '') || Press.pick(s.h, null, Press.hash(s.h)) }; });
  if (drawn.length) {
    hub('h:drawn', tr('Drawings'));
    drawn.slice(0, 14).forEach(d => { const id = 'd:' + d.id; real.set(id, d.nodes.flatMap(n => (n.places || []).slice(0, 1).map(p => nameOf(p.t))).filter(Boolean));
      put({ id, parent: 'h:drawn', title: d.title, kick: d.kick || d.summary || '', fig: fig(d.title + ' ' + (d.kick || ''), id), stops: pictures(d), when: 200 + Date.parse(d.made || 0) / 1e12, run: k => { setView('map'); Board.lens(d.id, { step: k || 0 }); } });
      if (SERVER) (d.next || []).slice(0, 2).forEach((q, i) => { if (!drawn.some(x => x.title === q || x.question === q)) put({ id: '?' + d.id + i, parent: id, ghost: true, title: q, from: d.id }); }); });
  }
  const views = [...ready].sort((a, b) => !!b.changed - !!a.changed).slice(0, all.length > 4 ? 3 : 7);
  if (views.length) { hub('h:views', tr('Ready views')); views.forEach(v => { const id = 'v:' + v.id; put({ id, parent: 'h:views', title: v.title, hub: true, fig: fig(v.title, id), note: '', when: 50, run: () => { setView('map'); Board.lens(v.id); } }); }); }
  if (SERVER && all.filter(n => n.ghost).length < 2) [S.ix.hasChanges ? 'What does this change do, and why is it needed?' : 'What does this project do, and what are its main parts?', S.ix.hasChanges ? 'Which place here is the riskiest, and why?' : 'What is the life of the most important object here?'].forEach((q, i) => put({ id: '?r' + i, parent: 'root', ghost: true, title: tr(q) }));
  Mind.own(all, n => (n.stops || []).map(s => s.f).concat(Press.pick(n.title, null, Press.hash(n.id + 'b'))));
  return { nodes: all, links: links.concat(Mind.shared(all, n => real.get(n.id), links, 6)) };
}
/* a note is shown where it belongs: on the map, at its place in the code */
async function showNote(it) {
  setView('map'); if (!S.opts.notes) await toggleNotes(true);
  const steps = N.items.filter(o => !o.n.finding), k = steps.indexOf(it), now = N.items[it.i] || it; if (k >= 0) S.storyStep = k;
  if (!now.el) return; N.hover = now.i; N.items.forEach(o => o.el.classList.toggle('dimstep', o !== now));
  const t = now.targets[0]; if (t) { if (t.member) selectMember(t.member, { inspect: false, center: true }); else selectType(t.type, { inspect: false, center: true }); }
  scheduleNotes();
}
function drawIdeas() {
  if (!S.model || S.view !== 'ideas') return;
  const box = $('#ideas'), node = id => ideas.nodes.find(n => n.id === id), key = placesKey();
  if (ideas && ideas.key !== key) { ideas.map.destroy(); ideas = null; }
  if (!ideas) {
    const keep = at => { try { const was = JSON.parse(localStorage.getItem(key) || '{}'); for (const id in at) was[id] = [Math.round(at[id].x), Math.round(at[id].y)]; localStorage.setItem(key, JSON.stringify(was)); } catch (_) { /* no storage */ } };
    ideas = { key, nodes: [], stop: () => ideas.map.stop() };
    ideas.map = Mind.mount(box, { lang: () => Words.lang, placed: keep, moved: keep,
      open: (id, k) => { const n = node(id); if (n && n.run) n.run(k); else { ideas.map.select(id); ideas.map.focus(id); } },
      grow: n => { setView('map'); Board.ask(n.title, n.from ? { start: n.from } : { start: '' }); },
      tools: n => (n.id.startsWith('d:') ? [{ label: tr('Tell it'), run: () => { setView('map'); Board.lens(n.id.slice(2), { step: 0, play: true }); } }] : []),
      connect: SERVER ? (a, b) => { const A = node(a), B = node(b); setView('map'); Board.ask(tr('What joins "{0}" and "{1}"? Where does one meet the other, and what do we learn when we look at both at once?', A.title, B.title), { start: '' }); } : null,
      speak: (text, alive) => { const run = Play.run; return speak(text, Words.lang, run).then(() => alive()); }, hush: () => { if (window.speechSynthesis) speechSynthesis.cancel(); } });
  }
  const got = ideaData(); ideas.nodes = got.nodes; ideas.map.set(got);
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
  if (n.kind === 'msg') return { top: tr('message'), main: '✉ ' + n.name, status: null };
  if (n.kind === 'type') { const t = ix.types.get(n.id); return { top: t.kind, main: simple(t.name), status: typeStatus(t), kind: t.kind }; }
  return { top: tr('outside'), main: n.label, status: null };
}
async function layoutFlow() {
  const world = $('#flowworld');
  const F = S.flow;
  if (!F.roots.length) {
    world.innerHTML = '';
    ($('#flowview .fempty') || $('#flowview').appendChild(el('div', 'fempty'))).textContent = tr('Pick a function on the map or in the list, or double-click it. You will see here what it calls, which messages it sends and who receives them.');
    $('#flowTitle').textContent = tr('Flow');
    return;
  }
  const fe = $('#flowview .fempty'); if (fe) fe.remove();
  const { nodes, edges } = buildFlow();
  const r0 = S.ix.members.get(F.roots[0]);
  $('#flowTitle').textContent = tr('From {0}', nameOf(r0.t) + (F.roots.length > 1 ? '' : '.' + r0.name)) + ', ' + count(nodes.size, 'step');
  busy(true);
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
  try { res = await elk.layout(graph); } catch (err) { busy(false); toast(tr('The map could not be arranged: {0}', err.message), 'error'); return; }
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
const KINDS = { feature: 'new behaviour', flow: 'flow', refactor: 'clean-up', risk: 'watch out', info: 'info' };
// the notes' own language (a BCP 47 code such as en), used for the narrator's voice
const notesLang = () => (N.data && !N.data.auto && (N.data.lang || 'en')) || Words.lang;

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
      title: said(step.title), text: said(step.text), before: said(step.before), after: said(step.after),
      code: step.code ? [step.code] : [], why: step.why || '',
    }));
    const links = notes.slice(1).map((note, i) => ({ from: notes[i].id, to: note.id, label: tr('then') }));
    return { title: said(S.model.meta.label), summary: tr('Read the notes in the order of their numbers. They follow the calls in the code.'), notes, links, auto: true };
  }
  const rank = t => (t.status === 'added' ? 0 : t.status === 'modified' ? 1 : 2);
  const types = S.model.types.filter(t => t.status && !isTestType(t))
    .map(t => ({ t, n: (S.ix.typeMembers.get(t.id) || []).filter(m => m.status).length }))
    .sort((a, b) => rank(a.t) - rank(b.t) || b.n - a.n).slice(0, 8);
  const sign = { added: '+', modified: '~', removed: '−' };
  const notes = types.map(({ t }, i) => {
    const ms = (S.ix.typeMembers.get(t.id) || []).filter(m => m.status);
    return { id: 'a' + i, targets: [t.id], kind: t.status === 'removed' ? 'risk' : t.status === 'added' ? 'feature' : 'refactor',
      title: `${nameOf(t.id)}: ${statusWord(t)}`,
      text: ms.slice(0, 5).map(m => `${sign[m.status]} ${m.name}`).join(', ') + (ms.length > 5 ? ` … +${ms.length - 5}` : '') };
  });
  return { title: said(S.model.meta.label), summary: tr('This is a list of what changed, not an explanation yet. Ask below, or run /explain-changes in Claude Code.'), notes, links: [], auto: true };
}
/* what is known about the change: the notes of the review, or a list of what changed, and after them the findings of the rules */
function noteData() {
  if (!S.model) return null;
  const data = Array.isArray((S.model.notes || {}).notes) && S.model.notes.notes.length ? S.model.notes : autoNotes(), findings = S.model.ruleNotes && S.model.ruleNotes.notes || [];
  if (!findings.length) return data;
  const base = data || { title: said(S.model.meta.label), summary: '', notes: [], links: [], auto: true };
  return { ...base, notes: [...(base.notes || []), ...findings.map(n => ({ ...n, title: said(n.text || n.title).replace(/\.$/, ''), text: '', why: said(n.why), finding: true }))] };
}
function prepareNotes() {
  const layer = $('#notes');
  layer.querySelectorAll('.note, .story, .link-label').forEach(e => e.remove());
  N.items = [];
  const data = N.data = S.opts.notes ? noteData() : null;
  for (const c of S.dom.cards.values()) c.classList.remove('noted');
  if (!data) { scheduleNotes(); return; }
  data.notes.forEach((n, i) => {
    const targets = (n.targets || []).map(resolveRef).filter(Boolean);
    const kind = PEN[n.kind] ? n.kind : 'info';
    const code = noteCode(n, targets);
    const d = el('div', `note k-${kind}${n.finding ? ' finding' : ''}`);
    const gcol = n.group ? groupColor(n.group) : (n.finding ? 'var(--pen-risk)' : PEN[kind]);
    d.style.setProperty('--pen', gcol);
    d.innerHTML = `<div class="nh"><span class="nn">${i + 1}</span><span class="nt">${esc(n.title || '')}</span><span class="nk">${esc(tr(KINDS[kind]))}</span></div>
      ${targets.length ? `<div class="nwhere">${esc(whereLabel(targets))}</div>` : ''}
      ${n.text ? `<div class="nx">${esc(n.text)}</div>` : ''}
      ${n.before || n.after ? `<div class="nba">${n.before ? `<div><b>${esc(tr('Before'))}:</b> ${esc(n.before)}</div>` : ''}${n.after ? `<div><b>${esc(tr('After'))}:</b> ${esc(n.after)}</div>` : ''}</div>` : ''}
      ${code.length ? `<div class="ncode">${code.slice(0, 1).map(([c, s]) => `<div class="${c}">${c === 'add' ? '+' : c === 'del' ? '−' : ' '} ${esc(s)}</div>`).join('')}</div>` : ''}
      ${n.why ? `<div class="nw"><b>${esc(tr('Why'))}:</b> ${esc(n.why)}</div>` : ''}`;
    d.title = tr('Opens the code');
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
  const aim = data.goal || (S.model.goal && (S.model.goal.title || S.model.goal.text)) || '', goal = aim === S.model.meta.label ? '' : aim;
  story.innerHTML = `<div class="st">${esc(data.title || tr('Change'))}</div>${goal ? `<div class="ss">${esc(goal)}</div>` : ''}${data.summary ? `<div class="ss">${esc(data.summary)}</div>` : ''}
    ${data.stale ? `<div class="stale">${esc(tr('The code changed after these notes were written, so they may be out of date.'))}</div>` : ''}
    ${groups.length > 1 ? `<div class="legend">${groups.map((g, i) => `<span><i style="background:${g.color || GROUP_COLORS[i % GROUP_COLORS.length]}"></i>${esc(g.title || g.id)}</span>`).join('')}</div>` : ''}
    <div class="legend">${kindsUsed.map(k => `<span><i style="background:${PEN[k]}"></i>${esc(tr(KINDS[k]))}</span>`).join('')}${(data.links || []).length ? `<span><i class="story-line"></i>${esc(tr('order of steps'))}</span>` : ''}</div>
    <div class="sb"><button class="btn small prev" type="button">${esc(tr('Back'))}</button><button class="btn small play" type="button">${esc(tr('Tell it'))}</button><button class="btn small next" type="button">${esc(tr('Next'))}</button><button class="btn small allsteps" type="button" hidden>${esc(tr('All at once'))}</button></div>
    <div class="sh stepnow"></div>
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
    if (line) line.textContent = tr('Step {0} of {1}.', S.storyStep + 1, items.length) + (following && following.n.title ? ' ' + tr('Next: {0}', following.n.title) : '');
    story.querySelector('.allsteps').hidden = false;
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
    story.querySelector('.allsteps').hidden = true;
    scheduleNotes();
  });
  const list = story.querySelector('.note-list');
  if (list) {
    list.hidden = N.items.length < 9;
    list.replaceChildren(...N.items.map(it => {
      const row = el('button', 'note-jump', `${it.i + 1}. ${esc(it.n.title || '')}`);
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
      if (line && saved.title) line.textContent = tr('You stopped at: {0}', saved.title);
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
  const show = !!(S.view === 'map' && N.data && N.data.notes.length && S.boxes.size && !Board.open && !Levels.on && !Business.on && !Scenes.open);
  layer.hidden = !show;
  $('#center').style.setProperty('--notes', COL_W + 'px'); // the zoom buttons stand beside the callouts
  $('#world').classList.toggle('annotated', show);
  if (!show) return;
  const port = $('#viewport').getBoundingClientRect();
  svg.setAttribute('width', port.width); svg.setAttribute('height', port.height);
  for (const it of N.items) { it.rects = it.targets.map(t => toScreen(targetRect(t))).filter(Boolean); it.U = union(it.rects); }
  for (const it of N.items) it.el.classList.remove('folded');
  placeNotes(port);
  const narrow = port.width < 700; // a phone shows the story and one callout under it
  const crowded = narrow || notesCrowded(port);
  layer.classList.toggle('crowded', crowded);
  const steps = N.items.filter(it => !it.n.finding);
  const stepped = S.storyStep != null ? steps[S.storyStep] : null;
  const active = N.hover != null ? N.hover : (stepped ? stepped.i : (crowded && N.items[0] ? N.items[0].i : null));
  if (crowded && active != null) {
    const keep = N.items.filter(it => it.i === active);
    const all = N.items;
    N.items = keep;
    placeNotes(port);
    if (narrow) keep.forEach(it => { it.pos.x = 12; it.pos.y = port.height - it.pos.h - 12; it.side = 'right'; });
    N.items = all;
  }
  const list = N.story && N.story.querySelector('.note-list');
  if (list) list.hidden = narrow || !crowded && N.items.length < 9;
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
  return goTo({ k, x: pad.left + (W - r.w * k) / 2 - r.x * k, y: pad.top + (H - r.h * k) / 2 - r.y * k });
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
/* a flight between two cameras. A far one first goes up, crosses and comes down, so the eye can follow the way (van Wijk and
   Nuij, "Smooth and efficient zooming and panning"); each(p) hears how far it is */
function flight(a, b, port) {
  const w0 = port.width / a.k, w1 = port.width / b.k, ux0 = (port.width / 2 - a.x) / a.k, uy0 = (port.height / 2 - a.y) / a.k, dx = (port.width / 2 - b.x) / b.k - ux0, dy = (port.height / 2 - b.y) / b.k - uy0, d2 = dx * dx + dy * dy, r = 1.25;
  const camera = (cx, cy, w) => { const k = port.width / w; return { k, x: port.width / 2 - cx * k, y: port.height / 2 - cy * k }; };
  if (d2 < 1e-6 * w0 * w0) { const S1 = Math.log(w1 / w0) / r; return { size: Math.abs(S1), at: s => camera(ux0 + s * dx, uy0 + s * dy, w0 * Math.exp(r * s * S1)) }; }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r ** 4 * d2) / (2 * w0 * r * r * d1), b1 = (w1 * w1 - w0 * w0 - r ** 4 * d2) / (2 * w1 * r * r * d1), r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), S1 = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - r0) / r;
  return { size: Math.abs(S1), at: s => { const q = s * S1, c = Math.cosh(r0), u = w0 / (r * r * d1) * (c * Math.tanh(r * q + r0) - Math.sinh(r0)); return camera(ux0 + u * dx, uy0 + u * dy, w0 * c / Math.cosh(r * q + r0)); } };
}
function halt() { cancelAnimationFrame(Play.anim); if (Play.landed) { const f = Play.landed; Play.landed = null; f(); } }
function animateTo(target, ms = 0, each = null) {
  halt(); // a flight that another one replaces has ended too
  const way = flight(S.tf, target, $('#viewport').getBoundingClientRect()), t0 = performance.now(), last = Number.isFinite(way.size) ? clamp(way.size * 420, 260, 1050) : 500, time = ms ? (last + ms) / 2 : last;
  return new Promise(resolve => {
    Play.landed = resolve;
    const step = now => {
      const p = clamp((now - t0) / time, 0, 1), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      S.tf = p < 1 && Number.isFinite(way.size) ? way.at(e) : { ...target };
      applyTransform(); if (each) each(e);
      if (p < 1) Play.anim = requestAnimationFrame(step); else { Play.landed = null; resolve(); }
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
  const lang = notesLang();
  N.story && (N.story.querySelector('.play').textContent = tr('Stop'));
  if (N.data.summary) { N.hover = null; scheduleNotes(); await speak(`${N.data.title || ''}. ${N.data.summary}`, lang, run); }
  for (let i = from; i < N.items.length && Play.run === run; i++) {
    Play.i = i;
    const it = N.items[i];
    const rects = it.targets.map(t => { const b = S.boxes.get(t.type); return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null; }).filter(Boolean);
    N.hover = i;
    scheduleNotes();
    if (rects.length) await goTo(frameFor(union(rects), { ...notePad(), top: 120, bottom: 120 }, 0.85));
    if (Play.run !== run) break;
    const n = it.n;
    await speak(`${i + 1}. ${n.title || ''}. ${n.text || ''} ${n.why ? tr('Why') + ': ' + n.why : ''}`, lang, run);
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
  if (N.story) N.story.querySelector('.play').textContent = tr('Tell it');
  scheduleNotes();
  if (finished) goTo(frameFor({ x: 0, y: 0, w: S.bounds.w, h: S.bounds.h }, notePad(), 1));
}
function toggleNotes(on = !S.opts.notes) {
  S.opts.notes = on; saveOpts(); if (on) { Scenes.close(); Levels.drop(); }
  if (popped() === 'view') renderView();
  S._fitted = false;
  return layoutMap();
}

// ---------------------------------------------------------------------------------------------------------
// one field for every question. It is about what was picked: cards, single members and the connections (arrows) between
// them; else about what is selected; else about the whole change. The answer is told by Lector or drawn on the map.
// For Lector the page writes a pack: the picked code, how the pieces connect, what the change did to them and the
// neighbours they talk to. It lies in ~/.archlens/outbox until an open Lector takes it.
const Pick = { items: new Map() };
const nameT2 = id => { const t = S.ix.types.get(id); return t ? (t.synthetic ? t.name : simple(t.name)) : id; };
function pickLabel(p) {
  if (p.kind === 't') return nameT2(p.id);
  if (p.kind === 'm') { const m = S.ix.members.get(p.id); return m ? nameT2(m.t) + '.' + m.name : p.id; }
  return nameT2(p.s) + ' → ' + nameT2(p.t);
}
function subject() {
  const map = (kind, ids) => new Map(ids.map(id => [kind + ':' + id, { kind, id }])), { type, member, module } = S.sel;
  if (!S.ix) return { kind: 'none', items: new Map() };
  if (Pick.items.size) return { kind: 'picks', items: Pick.items };
  if (member) return { kind: 'place', items: map('m', [member]) };
  if (type) return { kind: 'place', items: map('t', [type]) };
  if (module) {
    const types = S.model.types.filter(t => t.module === module && !t.synthetic).sort((a, b) => !!b.status - !!a.status);
    return { kind: 'module', name: (S.ix.modules.get(module) || {}).name, items: map('t', types.slice(0, 12).map(t => t.id)) };
  }
  if (S.ix.hasChanges) return { kind: 'change', name: tr('The whole change'), items: map('t', [...S.ix.changedTypes].slice(0, 40)) };
  return { kind: 'none', items: new Map() };
}
function togglePick(kind, id) {
  const key = kind + ':' + id;
  if (Pick.items.has(key)) Pick.items.delete(key);
  else {
    // the place that is selected already belongs to what is being picked
    if (!Pick.items.size && S.sel.member && kind !== 'e') Pick.items.set('m:' + S.sel.member, { kind: 'm', id: S.sel.member });
    else if (!Pick.items.size && S.sel.type && kind !== 'e' && !(kind === 'm' && S.ix.members.get(id).t === S.sel.type)) Pick.items.set('t:' + S.sel.type, { kind: 't', id: S.sel.type });
    if (kind === 'e') { const [s, t] = id.split('>'); Pick.items.set(key, { kind, id, s, t }); } else Pick.items.set(key, { kind, id });
  }
  markPicks(); renderAsk();
}
function markPicks() {
  for (const [id, c] of S.dom.cards) c.classList.toggle('picked', Pick.items.has('t:' + id));
  for (const [id, r] of S.dom.rows) r.classList.toggle('picked', Pick.items.has('m:' + id));
  for (const e of S.dom.edges) e.el.classList.toggle('picked', Pick.items.has('e:' + e.s + '>' + e.t));
}
/* `beside`: the code of the neighbours goes in as well, as long as there is room. A short answer on this page has nothing else to
   look into; Lector reads on in the project by itself */
function buildPack(question, items, most = 30000, beside = false) {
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
  for (const p of items.values()) {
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
  for (const p of items.values()) {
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
    if (a === b || seen.has(a + '>' + b) || items.has('e:' + a + '>' + b)) continue;
    seen.add(a + '>' + b);
    const calls = callsBetween(a, b), msgs = messagesBetween(a, b), base = (ix.types.get(a).bases || []).find(x => x[1] === b);
    const other = calls.length ? [] : (ix.typeMembers.get(a) || []).flatMap(m => (m.calls || []).filter(c => !c[4] && c[5] === b && c[3] !== 'route')
      .map(c => `${m.name} ${c[3] === 'new' ? 'creates' : 'calls'} ${c[3] === 'new' ? nameT2(b) : c[0]}`));
    const tb = ix.types.get(b), consumes = (ix.types.get(a).consumes || []).some(x => x[0] === tb.name || x[0] === simple(tb.name));
    if (!calls.length && !msgs.length && !base && !other.length && !consumes) continue;
    links.push(`//  * ${nameT2(a)} → ${nameT2(b)}: ` + [base ? base[2] : '', consumes ? 'consumes this message' : '', calls.length ? calls.slice(0, 4).map(([m, tm]) => `${m.name} calls ${tm.name}`).join(', ') : '',
      [...new Set(other)].slice(0, 4).join(', '), msgs.map(([m, msg]) => `${m.name} publishes ${msg}`).join(', ')].filter(Boolean).join('; '));
  }
  const near = new Map(), alone = [];
  // what is around them: callers, callees and consumers outside the pick (signatures only)
  for (const tid of types) {
    for (const e of [...(ix.out.get(tid) || []), ...(ix.in.get(tid) || [])]) {
      const other = e.s === tid ? e.t : e.s;
      if (types.has(other) || !e.k.some(k => k === 'calls' || k === 'message' || k === 'inherits' || k === 'implements')) continue;
      const dir = e.s === tid ? '→' : '←', key = tid + dir + other;
      if (around.has(key)) continue;
      const pairs = e.s === tid ? callsBetween(tid, other) : callsBetween(other, tid);
      const msgs = e.s === tid ? messagesBetween(tid, other) : messagesBetween(other, tid);
      if (beside) {
        const mine = e.s === tid ? pairs.map(([, tm]) => tm) : pairs.map(([m]) => m), named = e.s === tid ? new Set(namesTo(tid, other)) : null;
        const them = mine.length ? mine : (ix.typeMembers.get(other) || []).filter(m => m.kind !== 'field' && (named ? !named.size || named.has(m.name) : (m.calls || []).some(c => c[5] === tid || (ix.members.get(c[4]) || {}).t === tid)));
        [...new Set(them)].slice(0, 6).forEach(m => { if (m.file && m.line && m.side !== 'base' && !near.has(m.id)) near.set(m.id, m); });
      }
      const bits = [...new Set(pairs.map(([m, tm]) => (e.s === tid ? tm : m)).map(x => x.sig || x.name))].slice(0, 3);
      if (!bits.length) { const n = e.s === tid ? namesTo(tid, other) : namesTo(other, tid); if (n.length) bits.push((e.s === tid ? 'calls ' : 'called as ') + n.slice(0, 5).join(', ')); }
      if (msgs.length) bits.push('message ' + [...new Set(msgs.map(x => x[1]))].join(', '));
      else if (e.label) bits.push('message ' + e.label);
      if (!bits.length) bits.push(e.k.filter(k => k !== 'uses').join(', ') || 'uses it');
      around.set(key, `//  ${nameT2(tid)} ${dir} ${nameT2(other)} (${ix.types.get(other).kind}): ` + bits.join(' | '));
      if (around.size >= 18) break;
    }
    if (beside && !(ix.in.get(tid) || []).some(e => e.s !== tid)) alone.push(nameT2(tid));
  }
  // the pack
  const meta = S.model.meta;
  const head = ['// Question: ' + question, `// From the archlens map of ${meta.repo}` + (meta.label ? ` (${meta.label})` : '') + '. Picked:'];
  for (const p of items.values()) {
    if (p.kind === 'e') { head.push('//  - connection ' + pickLabel(p)); continue; }
    const t = p.kind === 't' ? ix.types.get(p.id) : ix.types.get((ix.members.get(p.id) || {}).t);
    if (!t) continue;
    const st = p.kind === 'm' ? (ix.members.get(p.id).status || '') : (t.status || '');
    head.push(`//  - ${p.kind === 'm' ? 'member' : t.kind} ${pickLabel(p)}${st ? ' (' + st + ' in this change)' : ''}${p.kind === 't' && t.doc ? ': ' + t.doc : ''}`);
  }
  if (links.length) head.push('// How they connect:', ...links.slice(0, 30));
  if (around.size) head.push(beside ? '// What is around them:' : '// What is around them (shown only by signature):', ...[...around.values()]);
  if (alone.length) head.push(`// The whole project has been read for this map, its tests too: no code in it calls or uses ${alone.slice(0, 12).join(', ')}. That may come from outside (another program, a command, a framework that finds it by name).`);
  const MAX = most, blocks = [], byFile = new Map();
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
  let lead = '// The code of what is around them:' + NL;
  for (const m of near.values()) {
    if (code.has(m.id) || [...code.values()].some(d => d.decl && d.t === m.t)) continue;
    const part = `// --- ${m.file}: ${nameT2(m.t)}.${m.name}, lines ${m.line}-${m.end}` + NL + (linesOf(m.file) || []).slice(m.line - 1, m.end).join(NL) + NL;
    if (total + lead.length + part.length > MAX) continue;
    blocks.push(lead + part); total += lead.length + part.length; lead = '';
  }
  if (skipped.length) head.push('// Left out to keep the pack short: ' + skipped.slice(0, 20).join(', '));
  return head.join(NL) + NL + NL + blocks.join(NL);
}
function renderAsk() {
  const now = subject(), box = $('#askChips'), one = (key, text, cls = '') => `<button type="button" class="pill sm pick ${cls}" data-k="${esc(key)}" title="${esc(tr('Remove'))}" aria-label="${esc(tr('Remove {0} from the question', text))}">${esc(text)}${icon('close')}</button>`;
  const html = now.kind === 'picks' ? [...now.items].map(([k, p]) => one(k, pickLabel(p), p.kind === 'e' ? 'edgechip' : '')).join('') : now.kind === 'place' ? one('', pickLabel([...now.items.values()][0])) : now.kind === 'module' ? one('', now.name) : '';
  if (box._html !== html) { box._html = html; box.innerHTML = html; box.hidden = !html; }
  $('#askQ').placeholder = !Board.embed && ['change', 'none'].includes(now.kind) ? Scenes.example() : tr({ change: 'Ask about the whole change', none: 'Ask about this project' }[now.kind] || 'Ask about the place you picked');
  $('#askQ').setAttribute('aria-label', $('#askQ').placeholder);
  $('#askDraw').textContent = tr(Board.state.run ? 'Stop drawing' : 'Draw on the map'); $('#askDraw').hidden = !SERVER;
  $('#askReal').textContent = Shot.word(Words.lang, 'real'); $('#askReal').title = Shot.word(Words.lang, 'real_t'); $('#askReal').hidden = !SERVER;
  $('#askLector').hidden = !SERVER; $('#askSend span').textContent = tr(SERVER ? 'Explain' : 'Copy for Lector');
}
const pickedIds = () => { const now = subject(); return ['change', 'none'].includes(now.kind) ? [] : [...now.items.values()].flatMap(p => (p.kind === 'e' ? [p.s, p.t] : [p.id])); };
async function planOk() {
  if (Sets.cfg && !planReady(provider())) { await refreshCfg(); if (!planReady(provider())) { openSets(tr('Connect {0} first, then ask again.', provider() === 'cursor' ? 'Cursor' : 'Claude')); return false; } }
  return true;
}
/* the answer to the field: here, in one look. A question for the whole matter draws on the map, one for a story goes to Lector */
/* a question can be sent while the project is still being read: it stays in the field and is answered as soon as that is done. Only the last thing that was pressed counts */
let onMap = null;
function mapRead() {
  if (S.model) return Promise.resolve(true);
  if (onMap) onMap(false);
  toast(tr('The project is still being read. The answer comes right after that.'), '', 6000);
  return new Promise(go => { onMap = go; });
}
async function answerHere(want = '') {
  if (!SERVER) { sendPack(); return; }
  if (!await mapRead()) return;
  const q = $('#askQ').value.trim(); if (!await planOk()) return;
  $('#askQ').value = ''; Here.ask(q, want === 'real' ? want : '');
}
let beside = ''; // where the map stood after it had made room for an answer
const standsAt = () => { const t = Business.on ? Business.tf : Levels.on ? Levels.tf : S.tf; return Business.on + '|' + Levels.on + '|' + [t.x, t.y, t.k].map(n => Math.round(n * 100)).join('|'); };
const fitted = () => Promise.resolve(fitAll()).then(() => { beside = $('#right').hidden ? '' : standsAt(); });
function mountHere() {
  Here.mount({ box: $('#say'), tr, said, marks: { get: () => fetch('api/marks', { cache: 'no-store' }).then(r => r.json()).then(d => d.marks), put: item => postJson('api/marks', item).then(d => d.marks) }, subject: () => { const s = subject(), list = [...s.items.values()]; return { ...s, label: s.name || (list.length ? list.slice(0, 3).map(pickLabel).join(', ') + (list.length > 3 ? ' +' + (list.length - 3) : '') : S.model.meta.repo) }; },
    ix: () => S.ix, state: () => ({ model: S.model, ix: S.ix }), scope: () => S.scope || {}, lang: () => Words.lang, provider, sets: () => Sets, ever: keepWish, tier: long => (Sets.quality === 'best' || long && Sets.quality !== 'fast' ? 'best' : 'standard'), // a question that was written out is worth the better model
    pack: (items, most) => buildPack('', items, most, true).replace(/^\/\/ Question:[^\n]*\n/, ''),
    go: id => { if (S.ix.members.has(id)) selectMember(id, { center: S.view === 'map' }); else if (S.ix.types.has(id)) selectType(id, { center: S.view === 'map' }); },
    copy: text => { if (navigator.clipboard) navigator.clipboard.writeText(text); toast(tr('Copied.'), '', 1500); },
    help: () => { if (planReady(provider())) return null; const b = el('button', 'pill sm', esc(tr('Settings'))); b.type = 'button'; b.onclick = () => openSets(); return b; },
    slides: SERVER ? (q, told) => sendPack(q, told) : null, // the voice and the player are in Lector
    wide: (q, as) => { if (as === 'world') { $('#askQ').value = q; sendPack(); } else drawAnswer(q); },
    shown: (yes, kind) => { const was = $('#right').hidden; if (yes) { Scenes.shut(); $('#right').hidden = false; $('#rightIn').scrollTop = 0; if (Scenes.open && $('#viewport').getBoundingClientRect().width - Scenes.pad().left < 440) Scenes.close(); /* a map between two columns would be a strip that shows nothing */ if (was && kind !== 'place' && S.view === 'map' && !Board.open && !Scenes.open) fitted(); /* the column takes a part of the map's room */ } else if (!S.sel.type && !S.sel.module) { $('#right').hidden = true; if (beside && S.view === 'map' && !Board.open && !Scenes.open && beside === standsAt()) fitAll(); /* and gives it back, unless somebody has moved the map since */ beside = ''; } } });
}
async function drawAnswer(asked = '') {
  if (Board.state.run) { Board.cancel(); return; }
  if (!await mapRead()) return;
  const now = subject(), q = asked || $('#askQ').value.trim(), names = now.name || [...now.items.values()].slice(0, 3).map(pickLabel).join(', ');
  if (!await planOk()) return;
  if (S.view !== 'map') setView('map');
  $('#askQ').value = '';
  Board.ask(q || (now.kind === 'change' ? tr('What does this change do, and how do its parts work together?') : now.kind === 'none' ? tr('What does this project do, and what are its main parts?') : tr('What does {0} do here, and what depends on it?', names)), { picks: pickedIds() });
}
/* nothing is picked: the question is about the project, so the project itself goes along and not an error */
const wholePack = async q => `// Question: ${q}` + '\n' + `// About the whole project ${S.model.meta.repo}, read from its own files just now.` + '\n' + '\n' + ((SERVER && await Here.whole(q)) || Here.project());
async function sendPack(asked = '', told = '') {
  if (!await mapRead()) return;
  const now = subject();
  const none = !now.items.size, typed = (typeof asked === 'string' && asked) || $('#askQ').value.trim(), q = typed || tr(none ? 'How does this project work, from the beginning to the end?' : now.kind === 'change' ? 'Explain this change: what it does and how its parts work together.' : 'Explain what this does and how it connects with the rest.');
  const names = [...now.items.values()], material = (none ? await wholePack(q) : buildPack(q, now.items) + (typed && now.kind === 'change' ? '\n' + '\n' + await wholePack(q) : '')) + /* with a change on the map a typed question may be about the project itself */ (typeof told === 'string' && told ? '\n\n// They have just read this short answer; the slides show the same thing with drawings, and go on from there:\n' + told.split('\n').map(l => '// ' + l).join('\n') : ''), title = none ? S.model.meta.repo : now.name || names.slice(0, 3).map(pickLabel).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '');
  try { await navigator.clipboard.writeText(material); } catch (_) { /* clipboard may be blocked */ }
  if (!SERVER) { toast(tr('Copied. Paste it into Lector, in New.'), '', 5000); return; }
  let id;
  try {
    const r = await fetch('api/outbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, focus: q, lang: Words.lang, material }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || r.statusText);
    id = d.id;
  } catch (err) { toast(tr('It could not be saved: {0}. It is copied instead.', err.message), 'error', 6000); return; }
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
  toast(tr('Sending to Lector…'), '', 15000);
  let lector = {};
  try { lector = await (await fetch('api/lector', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); } catch (_) { /* told below */ }
  if (lector.pages && await taken(10)) { toast(tr('Lector has it. The explanation is starting in its tab.'), '', 7000); return; }
  if (lector.url) {
    if (window.open(lector.url, 'lector')) { if (await taken(25)) { toast(tr('Lector has it. The explanation is starting in its tab.'), '', 7000); return; } }
    else {
      toast(tr('It waits in Lector.'), '', 60000, { url: lector.url, text: tr('Open Lector') }); // the browser blocked the new tab
      if (await taken(140)) toast(tr('Lector has it. The explanation is starting in its tab.'), '', 7000);
      return;
    }
  }
  if (await taken(5)) { toast(tr('Lector has it. The explanation is starting there.'), '', 7000); return; } // the installed app
  toast((lector.why ? said(lector.why) + ' ' : '') + tr('It waits for Lector: open the Lector app, or run /to-lector in Claude Code. It is also copied: you can paste it into Lector, in New.'), 'error', 15000);
}
/* Lector opens in its own tab. The tab is asked for in the click itself, so the browser lets it open, and one that is
   open already is only brought to the front */
async function openLector(hash = '') {
  let tab = window.open('', 'lector'), fresh = false;
  try { fresh = !!tab && tab.location.href === 'about:blank'; } catch (_) { /* another page of this computer: Lector is there */ }
  let lector = {};
  try { lector = await (await fetch('api/lector', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); } catch (_) { /* told below */ }
  if (!lector.url) { if (fresh) tab.close(); toast(said(lector.why || 'Lector is not beside archlens on this computer.'), 'error', 9000); return; }
  if (!tab) { toast(tr('The browser did not let a new tab open.'), '', 20000, { url: lector.url + hash, text: tr('Open Lector') }); return; }
  if (fresh || hash) tab.location.href = lector.url + hash;
  tab.focus();
}
// ---------------------------------------------------------------------------------------------------------
// speak instead of typing: every field you can type a question or a search into has a microphone
let recog = null, recogBtn = null;
const SpeechRec = () => window.SpeechRecognition || window.webkitSpeechRecognition;
// listen once and write what is heard into the field; squash joins words, so "order service" finds OrderService
function listen(input, btn, { onFinal, squash } = {}) {
  const SR = SpeechRec();
  if (!SR) { toast(tr('Speaking works in Chrome and Edge.'), 'error', 3000); return; }
  if (recog) { const same = recogBtn === btn; recog.stop(); if (same) return; }
  const r = new SR(); recog = r; recogBtn = btn;
  r.lang = Words.lang === 'pl' ? 'pl-PL' : /^en/.test(navigator.language) ? navigator.language : 'en-US'; r.interimResults = true; r.maxAlternatives = 1;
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
  r.onerror = ev => { if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast(tr('The microphone: {0}', ev.error), 'error', 3000); };
  r.start();
}
// a microphone button right after a field; hidden where the browser cannot listen
function micFor(input, opts = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'ib mic'; b.innerHTML = icon('mic');
  b.dataset.tip = opts.title; Words.fill(b);
  b.hidden = !SpeechRec();
  b.addEventListener('mousedown', ev => ev.preventDefault());
  b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); listen(input, b, opts); });
  input.after(b);
  return b;
}
function wireAsk() {
  $('#askChips').addEventListener('click', ev => {
    const c = ev.target.closest('[data-k]'); if (!c) return;
    if (c.dataset.k) { Pick.items.delete(c.dataset.k); markPicks(); renderAsk(); } else clearSelection();
    $('#askQ').focus();
  });
  $('#ask').addEventListener('submit', ev => { ev.preventDefault(); Scenes.shut(); answerHere(); });
  $('#askLector').addEventListener('click', () => { Scenes.shut(); sendPack(); });
  $('#askDraw').addEventListener('click', () => { Scenes.shut(); drawAnswer(); });
  $('#askMic').hidden = !SpeechRec();
  $('#askReal').addEventListener('click', () => answerHere('real'));
  $('#askMic').addEventListener('click', () => listen($('#askQ'), $('#askMic'), { onFinal: () => $('#askQ').focus() }));
  $('#askQ').addEventListener('keydown', ev => { ev.stopPropagation(); if (Scenes.askKey(ev)) return; if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); if (SERVER) { Scenes.shut(); drawAnswer(); } } if (ev.key === 'Escape') Scenes.shut(); });
  Shot.grows($('#askQ')); // after the line above: a key that belongs to a scene is taken before the form is sent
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
  $('#scopeBase').placeholder = tr(kind === 'branch' ? 'The main one, or another' : 'From: a commit or a branch');
  $('#scopeBase').setAttribute('aria-label', $('#scopeBase').placeholder);
  $('#scopeHead').hidden = kind !== 'range';
}
const isLive = s => !!s && (['worktree', 'branch', 'none', 'staged'].includes(s.scope) || (s.scope === 'range' && !s.head));
/* what is still missing before a comparison can be read; '' when nothing is */
const missing = p => (p.scope === 'pr' && !p.pr ? '#scopePr' : p.scope === 'range' && !p.base ? '#scopeBase' : '');
/* a choice loads by itself; one that needs a number or a name waits for it */
function scopeChosen(again = false) {
  const p = scopeFromInputs(), gap = missing(p);
  if (gap) { $(gap).focus(); return; }
  if (!again && sameScope(p, S.asked)) return;
  loadScope(p);
}
function showWhen(failed = '') {
  const live = $('#live'), at = S.readAt ? new Date(S.readAt).toLocaleTimeString(Words.lang, { hour: '2-digit', minute: '2-digit' }) : '';
  live.hidden = !at && !failed;
  live.classList.toggle('on', isLive(S.scope) && !failed); live.classList.toggle('bad', !!failed);
  $('#liveText').textContent = failed ? tr(S.model ? 'The map still shows the previous comparison.' : 'The map could not be read.') : tr(isLive(S.scope) ? 'Live, refreshed {0}' : 'Read at {0}', at);
  $('#scopeAgain').hidden = isLive(S.scope) && !failed;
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
  if (missing(params)) { $(missing(params)).focus(); return; }
  const my = S.loading = (S.loading || 0) + 1;
  S.asked = params;
  if (!quiet) busy(true, tr(params.scope === 'pr' ? 'Fetching the pull request and reading the code…' : 'Reading the code…'));
  try {
    const res = await fetch('api/model?' + new URLSearchParams(params));
    const data = await res.json();
    if (my !== S.loading) return; // something else was chosen meanwhile
    if (!res.ok) throw new Error(data.error || res.statusText);
    S.scope = params; S.readAt = Date.now();
    const hash = '#' + new URLSearchParams(params).toString();
    if (Board.embed) history.replaceState(null, '', hash); else location.hash = hash; // inside another page this must not add steps to its Back button
    S.stamp = data.meta.stamp || null;
    setModel(data, keepView);
    if (quiet) toast(tr('The files changed, the map is up to date.'), '', 2000);
  } catch (err) {
    if (my !== S.loading) return;
    busy(false); S.asked = null; showWhen(err.message); if (onMap) { onMap(false); onMap = null; }
    toast(tr('This could not be read: {0}', said(err.message)), 'error', S.model ? 9000 : 36e5); // an empty map must not stay without a word
  }
}
function setModel(model, keepView = false) {
  if (!keepView) Here.hide();
  const prevSel = S.sel;
  S.model = model;
  S.ix = buildIndex(model);
  for (const [k, p] of [...Pick.items]) {
    const alive = p.kind === 't' ? S.ix.types.has(p.id) : p.kind === 'm' ? S.ix.members.has(p.id) : S.ix.types.has(p.s) && S.ix.types.has(p.t);
    if (!alive) Pick.items.delete(k);
  }
  S.dom.lines = null;
  $('#repoName').textContent = model.meta.repo;
  document.title = `${model.meta.repo} · archlens`;
  S.extra = new Set([...S.extra].filter(id => keepView && S.ix.types.has(id)));
  if (!keepView) {
    S.groupFocus = null;
    S.collapsed = closedModules();
    S.sel = { type: null, member: null, module: null };
    S._fitted = false;
    $('#right').hidden = true;
    S.flow.roots = [];
  } else {
    S.sel = { type: S.ix.types.has(prevSel.type) ? prevSel.type : null, member: S.ix.members.has(prevSel.member) ? prevSel.member : null, module: S.ix.modules.has(prevSel.module) ? prevSel.module : null };
    S.flow.roots = S.flow.roots.filter(id => S.ix.members.has(id));
  }
  applyView();
  renderChanges();
  renderCode();
  renderAsk();
  if (!keepView) showList(S.ix.hasChanges || !SERVER && model.summary ? 'changes' : 'code');
  if (popped() === 'view') renderView();
  if (S.sel.type || S.sel.module) renderInspector();
  if (S.view === 'flow') layoutFlow(); drawIdeas();
  const first = !keepView && !Board.embed && !S.opts.notes, system = Levels.build().then(() => { if (first && Levels.many && S.view === 'map' && !Scenes.open) Levels.open(); });
  S.laid = system.then(layoutMap).then(() => { Scenes.load(); Business.load(); return Board.load(); });
  if (onMap) { const go = onMap; onMap = null; S.laid.catch(() => {}).then(() => go(true)); }
  showWhen();
}
async function pollStamp() {
  if (!SERVER || !S.scope || document.hidden) return;
  if (!isLive(S.scope)) return;
  try {
    const res = await fetch('api/stamp?' + new URLSearchParams(S.scope));
    if (!res.ok) return;
    const { stamp, drawings, business } = await res.json();
    if (S.stamp && stamp && stamp !== S.stamp && sameScope(S.scope, S.asked)) { S.stamp = stamp; await loadScope(S.scope, { keepView: true, quiet: true }); }
    Board.poll(drawings); Business.poll(business);
  } catch (_) { /* server gone */ }
}

// ---------------------------------------------------------------------------------------------------------
// wiring
// how the map shows itself: three views, two switches, and the finer choices one step deeper
function applyView() {
  document.body.classList.toggle('theme-review', !shown().quiet);
  document.body.classList.toggle('theme-focus', shown().quiet);
}
function relayView() {
  saveOpts(); applyView();
  S.extra.clear(); S.collapsed = closedModules(); S._fitted = false;
  if (popped() === 'view') renderView();
  Levels.build();
  return layoutMap();
}
function chooseView(v) { S.opts.view = v; S.groupFocus = null; renderChanges(); return relayView().then(() => { if (Levels.on) fit(); }); }
const toggle = (key, on, name, sub = '') => `<div class="row"><span><b>${esc(tr(name))}</b>${sub ? `<small>${esc(tr(sub))}</small>` : ''}</span><button type="button" class="switch" role="switch" aria-checked="${!!on}" aria-label="${esc(tr(name))}" data-sw="${key}"></button></div>`;
const segment = (key, name, list, now) => `<div class="seg" role="group" aria-label="${esc(tr(name))}">${list.map(([v, text]) => `<button type="button" data-seg="${key}" data-v="${esc(v)}" aria-pressed="${String(v) === String(now)}">${esc(tr(text))}</button>`).join('')}</div>`;
function renderView() {
  const box = $('#viewPop'), at = box.contains(document.activeElement) && document.activeElement.dataset, F = S.flow, O = S.opts;
  if (S.view === 'flow') {
    box.innerHTML = `<h3>${esc(tr('Flow'))}</h3><div class="row"><span><b>${esc(tr('Steps from the start'))}</b></span>${segment('depth', 'Steps from the start', [1, 2, 3, 4, 5, 6].map(n => [n, String(n)]), F.depth)}</div>`
      + toggle('callers', F.callers, 'Who calls it') + toggle('messages', F.messages, 'Follow the messages') + toggle('external', F.external, 'Calls outside this project');
  } else if (S.viewMore) {
    const edge = (k, text) => `<div class="row"><span><i class="sw sw-${k} shown" aria-hidden="true"></i>${esc(tr(text))}</span><button type="button" class="switch" role="switch" aria-checked="${!!O.edges[k]}" aria-label="${esc(tr(text))}" data-edge="${k}"></button></div>`;
    box.innerHTML = `<div class="pop-h"><button type="button" class="ib small" data-act="back" title="${esc(tr('Back'))}" aria-label="${esc(tr('Back'))}">${icon('back')}</button><h3>${esc(tr('Arrows and layout'))}</h3></div>`
      + edge('calls', 'calls') + edge('message', 'message') + edge('inherits', 'inherits') + edge('implements', 'implements') + edge('uses', 'uses') + '<hr>'
      + toggle('impact', O.impact, 'Mark what the change affects', 'Unchanged code that uses something that changed') + toggle('small', O.small, 'Small data types') + '<hr>'
      + `<div class="row"><span><b>${esc(tr('Direction'))}</b></span>${segment('dir', 'Direction', [['RIGHT', 'To the right'], ['DOWN', 'Down']], O.dir)}</div>
      <div class="row acts"><button type="button" class="pill sm" data-act="open-mods">${esc(tr('Open all modules'))}</button><button type="button" class="pill sm" data-act="close-mods">${esc(tr('Close all'))}</button></div>
      <p class="keys">${esc(tr('Keys'))}: <kbd>/</kbd> ${esc(tr('search'))}, <kbd>F</kbd> ${esc(tr('fit'))}, <kbd>C</kbd> ${esc(tr('change or reading'))}, <kbd>N</kbd> ${esc(tr('notes'))}, <kbd>A</kbd> ${esc(tr('ask'))}, ${SERVER ? `<kbd>E</kbd> ${esc(tr('explain'))}, ` : ''}<kbd>Esc</kbd> ${esc(tr('close'))}</p>`;
  } else {
    const now = viewName(), has = !!(S.ix && S.ix.hasChanges);
    const view = (v, name, sub, off) => `<label class="opt${off ? ' off' : ''}"><input type="radio" name="optView" value="${v}"${now === v ? ' checked' : ''}${off ? ' disabled' : ''}><span><b>${esc(tr(name))}</b><small>${esc(tr(sub))}</small></span></label>`;
    box.innerHTML = view('change', 'Change', has ? 'What changed and what stands next to it' : 'Nothing changed in this comparison', !has) + view('read', 'Reading', 'Whole cards, nothing steps back') + view('all', 'Whole project', 'All modules, names only') + '<hr>'
      + toggle('notes', O.notes, 'Notes and rules on the map') + toggle('tests', O.tests, 'Test modules')
      + `<button type="button" class="pill sm more" data-act="more">${esc(tr('Arrows and layout'))}</button>`;
  }
  if (at) { const same = [...box.querySelectorAll('button, input')].find(b => ['sw', 'edge', 'seg', 'act'].some(k => at[k] && b.dataset[k] === at[k] && (k !== 'seg' || b.dataset.v === at.v))) || box.querySelector('input:checked, button'); if (same) same.focus(); }
}
function wireView() {
  const box = $('#viewPop');
  box.addEventListener('change', ev => { if (ev.target.name === 'optView') { chooseView(ev.target.value); const on = box.querySelector('input:checked'); if (on) on.focus(); } });
  box.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const { sw, edge, act, seg, v } = b.dataset, O = S.opts;
    if (act === 'more' || act === 'back') { S.viewMore = act === 'more'; renderView(); }
    else if (act) { S.collapsed = new Set(act === 'close-mods' ? S.model.modules.map(m => m.id) : []); S._fitted = false; layoutMap(); }
    else if (seg === 'depth') { S.flow.depth = +v; renderView(); layoutFlow(); }
    else if (seg === 'dir') { O.dir = v; relayView(); }
    else if (edge) { O.edges[edge] = !O.edges[edge]; saveOpts(); renderView(); layoutMap(); }
    else if (sw === 'notes') toggleNotes();
    else if (sw in S.flow) { S.flow[sw] = !S.flow[sw]; renderView(); layoutFlow(); }
    else if (sw) { O[sw] = !O[sw]; if (sw === 'impact') { renderChanges(); renderCode(); if (S.sel.type) renderInspector(); } relayView(); }
  });
}
/* the program around the map: light, dark, or as the system says. A look made for the dark keeps it dark unless somebody chose, and on AR glasses it is black.
   index.html says the same before the first paint, and Lector does it for its own page (shared/settings/theme.ts) */
const night = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(theme = Sets.theme) {
  Sets.theme = ['light', 'dark'].includes(theme) ? theme : 'auto';
  document.documentElement.dataset.app = lookNow() === 'current' ? 'black' : Sets.theme !== 'auto' ? Sets.theme : lookNow() === 'grafit' || night.matches ? 'dark' : 'light';
  try { localStorage.setItem('archlens.program', Sets.theme); } catch (_) { /* no storage */ }
}
function applyLook(id) {
  const look = ['current', 'porcelana', 'grafit', 'tusze'].includes(id) ? id : 'kolaz';
  if (look === 'current') delete document.documentElement.dataset.look;
  else document.documentElement.dataset.look = look;
  mapLetters(); applyTheme(); printPaper();
}
const lookNow = () => document.documentElement.dataset.look || 'current';
async function chooseLook(id) {
  const before = collage();
  applyLook(id);
  try { localStorage.setItem('archlens.look', document.documentElement.dataset.look || 'current'); localStorage.setItem('archlens.lookPicked', '1'); } catch (_) { /* no storage */ }
  if (before === collage() || !S.model) return; // the other looks share one card geometry
  if (collage()) await printFonts();
  S._fitted = false;
  await Levels.build();
  await layoutMap();
  if (S.view === 'flow') { S.flow.tf = null; await layoutFlow(); } if (S.view === 'ideas') drawIdeas();
  if (!$('#right').hidden) renderInspector();
  await Board.relook(); Scenes.relook(); Business.redraw();
}
const fitAll = () => { Scenes.touched(); return Business.on ? Business.fit() : Levels.on ? Levels.fitSystem() : fit(); };
function wire() {
  attachPanZoom($('#viewport'), () => (Business.on ? Business.tf : Levels.on ? Levels.tf : S.tf), () => { if (Business.on) { Business.touched(); Business.apply(); } else if (Levels.on) Levels.apply(); else applyTransform(); }, { far: Levels.FAR, near: Board.embed ? 3 : Levels.NEAR, beyond: Board.embed ? null : Levels.wheel, halt: () => { if (document.body.classList.contains('flying')) return false; halt(); Scenes.touched(); } });
  attachPanZoom($('#flowview'), () => S.flow.tf || (S.flow.tf = { x: 0, y: 0, k: 1 }), applyFlowTransform);
  $('#viewport').addEventListener('click', ev => { if (ev.target.closest('.card, .module-head')) return; clearSelection(); });
  $('#zoomIn').addEventListener('click', () => zoomBy(1.25));
  $('#zoomOut').addEventListener('click', () => zoomBy(0.8));
  $('#zoomFit').addEventListener('click', () => { if (S.view === 'map') fitAll(); else { S.flow.tf = null; layoutFlow(); } });
  for (const [k, [button]] of Object.entries(POPS)) $(button).addEventListener('click', () => popup(popped() === k ? null : k));
  document.addEventListener('pointerdown', ev => { const k = popped(); if (k && !ev.target.closest(POPS[k].join(','))) popup(null); });
  $('#openSets').addEventListener('click', () => openSets());
  $('#toLector').addEventListener('click', () => openLector());
  $('#closeInspector').addEventListener('click', () => { Here.hide(); clearSelection(); });
  $('#viewMap').addEventListener('click', () => setView('map'));
  $('#viewFlow').addEventListener('click', () => setView('flow'));
  $('#viewIdeas').addEventListener('click', () => setView('ideas'));
  Board.on('lenses', () => drawIdeas());
  // resizable inspector
  let rs = null;
  $('#rightResize').addEventListener('pointerdown', ev => { rs = { x: ev.clientX, w: $('#right').getBoundingClientRect().width }; ev.preventDefault(); });
  window.addEventListener('pointermove', ev => { if (rs) document.documentElement.style.setProperty('--right-w', clamp(rs.w + rs.x - ev.clientX, 320, window.innerWidth * 0.75) + 'px'); });
  window.addEventListener('pointerup', () => { rs = null; });
  document.addEventListener('keydown', ev => {
    if ($('#sets').open) return;
    if (ev.key === 'Escape' && (popup(null) || $('#left').classList.contains('open'))) { openRail(false); ev.preventDefault(); return; }
    if (ev.key === 'Escape' && Here.open) { ev.preventDefault(); Here.shut(); return; }
    if (ev.target.matches('input, select, textarea') || ev.ctrlKey || ev.metaKey || ev.altKey || Board.key(ev) || S.view === 'map' && Scenes.key(ev)) return;
    if (S.view === 'map' && !Board.embed && !Board.open && Levels.key(ev)) { ev.preventDefault(); return; }
    if (ev.key === 'm' || ev.key === 'M') { setView(S.view === 'ideas' ? 'map' : 'ideas'); return; }
    if (S.view === 'ideas' && !ev.target.matches('button') && ideas && ideas.map.key(ev)) { ev.preventDefault(); return; }
    if (ev.key === '/') { ev.preventDefault(); popup('search'); }
    else if (ev.key === 'f' || ev.key === 'F') { if (S.view === 'ideas') ideas.map.fit(); else if (S.view === 'map') fitAll(); else { S.flow.tf = null; layoutFlow(); } }
    else if (ev.key === 'c' || ev.key === 'C') { if (S.ix && S.ix.hasChanges) chooseView(viewName() === 'change' ? 'read' : 'change'); }
    else if (ev.key === 'n' || ev.key === 'N') toggleNotes();
    else if (ev.key === 'a' || ev.key === 'A') { ev.preventDefault(); $('#askQ').focus(); }
    else if ((ev.key === 'e' || ev.key === 'E') && SERVER && !Board.embed) { ev.preventDefault(); planOk().then(ok => ok && Here.ask()); }
    else if (ev.key === 'p' || ev.key === 'P') { if (Play.on) stopPlay(); else startPlay(); }
    else if (ev.key === 'ArrowRight' && N.story) { ev.preventDefault(); N.story.querySelector('.next').click(); }
    else if (ev.key === 'ArrowLeft' && N.story) { ev.preventDefault(); N.story.querySelector('.prev').click(); }
    else if (ev.key === 'Escape') { if (Play.on) stopPlay(); else if (S.view !== 'map') setView('map'); else { S.storyStep = null; N.items.forEach(it => it.el.classList.remove('dimstep')); clearSelection(); scheduleNotes(); } }
  });
  window.addEventListener('resize', () => { N.placedK = null; if (S.view === 'map') { if (Business.on) Business.resized(); else if (Levels.on) Levels.fitSystem(false); else if (!S.sel.type && !Board.open && !Scenes.open) fit(null, false); Levels.mark(); Scenes.resized(); } scheduleNotes(); });
  wireInspector(); wireLeft(); wireSearch(); wireView(); wireAsk(); wireSets();
  try { Sets.theme = localStorage.getItem('archlens.program') || 'auto'; } catch (_) { /* no storage */ }
  applyLook(lookNow()); applyView(); night.addEventListener('change', () => applyTheme());
  Words.fill(document.documentElement);
  Words.changed(relang);
}
/* the language changed: every word of the page is written anew */
async function relang() {
  document.documentElement.lang = Words.lang;
  Words.fill(document.documentElement);
  syncScopeInputs(); showWhen(); renderProjects();
  if ($('#sets').open) renderSets();
  if (!S.model) return;
  Here.drop(); scopeStatic(); renderChanges(); renderCode(); renderAsk();
  if (popped() === 'view') renderView();
  if (!$('#right').hidden) renderInspector();
  await layoutMap();
  if (S.view === 'flow') await layoutFlow(); drawIdeas();
}

// ---------------------------------------------------------------------------------------------------------
// settings: the ones both apps share lie in one file on this computer, so what is chosen here holds in Lector too
const Sets = { plan: 'talk', quality: 'auto', memo: 'auto', wish: '', toolsOff: [], answer: 'auto', draw: true, freehand: false, web: true, theme: 'auto', cfg: null };
const LOOKS = [['kolaz', 'Collage'], ['grafit', 'Night'], ['current', 'AR glasses']], THEMES = [['auto', 'As the system'], ['light', 'Light'], ['dark', 'Dark']];
const PLANS = { talk: 'Claude explains the map. If only Cursor is connected, Cursor does.', claude: 'Claude explains everything.', cursor: 'Cursor explains everything.' };
const QUALITY = { fast: 'Drawings come sooner and are simpler.', auto: 'The model fits the question: a stronger one draws the map, a quick one answers short questions in Lector.', best: 'The strongest model every time. It takes longer.' };
const ANSWERS = { auto: 'Words, and beside them what shows it best: a picture drawn for it, or something to move.', text: 'Words, code and tables. The quickest.', tools: 'One sentence and a ready-made diagram, with an example at once.' };
const planReady = p => !!(Sets.cfg && Sets.cfg.providers && Sets.cfg.providers[p] && Sets.cfg.providers[p].available);
const provider = () => (Sets.plan !== 'talk' ? Sets.plan : !planReady('claude') && planReady('cursor') ? 'cursor' : 'claude');
async function useSets(got) {
  if (['talk', 'claude', 'cursor'].includes(got.plan)) Sets.plan = got.plan;
  if (['fast', 'auto', 'best'].includes(got.quality)) Sets.quality = got.quality;
  for (const k of ['memo', 'wish', 'toolsOff', 'answer', 'draw', 'freehand', 'web', 'guides', 'saved']) if (k in got) Sets[k] = got[k];
  if ('theme' in got) applyTheme(got.theme);
  if (got.look && got.look !== lookNow()) await chooseLook(got.look);
  if (got.lang && got.lang !== Words.lang) await Board.setLang(got.lang);
  if ($('#sets').open) renderSets();
}
async function readSets() {
  if (!SERVER || Board.embed) return;
  try { const got = await (await fetch('api/settings', { cache: 'no-store' })).json(); await useSets(got.settings || {}); } catch (_) { /* the page keeps what it has */ }
}
async function putSet(key, value, quiet = false) {
  if (quiet) Sets[key] = value; else await useSets({ [key]: value }); // quiet: somebody is writing in the next field, so nothing is drawn anew under their hands
  if (!SERVER) return;
  try {
    const r = await fetch('api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ [key]: value }) });
    if (!r.ok) throw new Error((await r.json()).error || r.statusText);
  } catch (err) { setsNote(tr('The setting could not be saved: {0}', err.message)); }
}
/* "from now on always ..." in a question: kept for both apps, and one click takes it back */
function keepWish(q) {
  const was = Sets.wish, now = Shot.ever(was, q); if (!now) return null;
  const undo = () => putSet('wish', was); putSet('wish', now); toast(tr('Noted, from now on I explain like this.'), '', 9000, null, { text: tr('Undo'), run: undo }); return undo;
}
const setsNote = text => { Sets.note = text; if ($('#sets').open) renderSets(); };
function openSets(note = '') { Sets.note = note; renderSets(); if (!$('#sets').open) $('#sets').showModal(); openRail(false); if (SERVER) refreshCfg(); }
function renderSets() {
  const box = $('#sets'), at = box.contains(document.activeElement) ? document.activeElement.dataset : {}, typed = (box.querySelector('#signCode') || {}).value || '';
  const row = (name, sub, control) => `<div class="set"><div><h3>${esc(tr(name))}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${control}</div>`;
  const account = p => { const name = p === 'cursor' ? 'Cursor' : 'Claude', on = planReady(p); return `<span class="acc${on ? ' on' : ''}"><i aria-hidden="true"></i>${name}: ${esc(tr(!Sets.cfg ? 'checking' : on ? 'connected' : 'not connected'))}</span>${Sets.cfg && !on ? `<button type="button" class="pill sm" data-act="sign" data-p="${p}"${Sign.on === p ? ' disabled' : ''}>${esc(tr('Connect {0}', name))}</button>` : ''}`; };
  const looks = LOOKS.some(x => x[0] === lookNow()) ? LOOKS : [...LOOKS, [lookNow(), lookNow()]];
  box.innerHTML = `<header><h2 id="setsH">${esc(tr('Settings'))}</h2><button type="button" class="ib" data-act="close" title="${esc(tr('Close'))}" aria-label="${esc(tr('Close'))}">${icon('close')}</button></header>
    ${Sets.note ? `<p class="sets-note" role="status">${esc(Sets.note)}</p>` : ''}
    ${row('Language', '', segment('lang', 'Language', [['pl', 'Polski'], ['en', 'English']], Words.lang))}
    ${row('The program', tr('The lists, the bars, the settings and the details, here and in Lector.'), segment('theme', 'The program', THEMES, Sets.theme))}
    ${row('Look', tr('The map, its drawings and the explanations.'), segment('look', 'Look', looks, lookNow()))}
    ${SERVER ? row('Whose plan', tr(PLANS[Sets.plan]), segment('plan', 'Whose plan', [['talk', 'Same as the conversation'], ['claude', 'Claude'], ['cursor', 'Cursor']], Sets.plan))
      + row('Quality', provider() === 'cursor' ? tr('Cursor answers with its own model: {0}.', ((Sets.cfg && Sets.cfg.providers && Sets.cfg.providers.cursor) || {}).label || 'Cursor') : tr(QUALITY[Sets.quality]), segment('quality', 'Quality', [['fast', 'Faster'], ['auto', 'Choose for me'], ['best', 'More precise']], Sets.quality))
      + row('A short answer', tr(ANSWERS[Sets.answer] || ANSWERS.auto), segment('answer', 'A short answer', [['auto', 'Choose for me'], ['text', 'Words only'], ['tools', 'Diagrams']], Sets.answer))
      + row('Pictures of the matter', tr('They are drawn by themselves beside an answer. Each one costs as much as a short question.'), `<button type="button" class="switch" role="switch" aria-checked="${Sets.draw !== false}" aria-label="${esc(tr('Pictures of the matter'))}" data-act="draw"></button>`)
      + row('"Show me" drawn from nothing', tr('The model invents the picture for this very matter, looks at it and puts it right. It takes a minute or two. Off: from the ready forms, as before.'), `<button type="button" class="switch" role="switch" aria-checked="${Sets.freehand === true}" aria-label="${esc(tr('"Show me" drawn from nothing'))}" data-act="freehand"></button>`)
      + guideBox()
      + row('Accounts', '', `<div class="accs">${account('claude')}${account('cursor')}</div>`) + signBox(typed)
      + (Fresh.state() ? row('Version', Fresh.text(), Fresh.button() ? `<button type="button" class="pill sm k" data-act="fresh">${esc(Fresh.button())}</button>` : '') : '')
      + `<footer><p>${esc(tr('These settings are shared with Lector.'))}</p><button type="button" class="pill sm" data-act="lector">${esc(tr('All settings in Lector'))}</button></footer>` : ''}`;
  const same = [...box.querySelectorAll('button, input')].find(b => (at.seg && b.dataset.seg === at.seg && b.dataset.v === at.v) || (at.act && b.dataset.act === at.act && b.dataset.p === at.p) || (at.code && b.dataset.code));
  if (same) same.focus();
}
/* what a model can work out is a text here and not a switch: said in one field, put where it belongs by a model, and open to be read and changed */
const Own = { open: false, busy: false, said: '', draft: '', back: null };
function guideBox() {
  const g = Guide.ui(Words.lang), all = Guide.guides(Sets), saved = Guide.saved(Sets), now = Guide.holds(Sets);
  const field = (k, name, about, hint, most, value) => `<label class="own"><b>${esc(name)}</b><small>${esc(about)}</small><textarea class="line" rows="1" data-act="own" data-p="${k}" maxlength="${most}" placeholder="${esc(hint)}">${esc(value)}</textarea></label>`;
  return `<div class="set wide" id="setOwn"><h3>${esc(g.h)}</h3><p>${esc(g.about)}</p>
    <form class="own-say"><textarea class="line" id="setSay" rows="1" maxlength="6000" placeholder="${esc(g.sayP)}" aria-label="${esc(g.say)}"${Own.busy ? ' disabled' : ''}>${esc(Own.draft)}</textarea><button class="pill sm k"${Own.busy ? ' disabled' : ''}>${esc(Own.busy ? g.busy : g.go)}</button></form>
    ${Own.said ? `<p class="own-done" role="status">${esc(Own.said)}${Own.back ? ` <button type="button" class="link" data-act="own-undo">${esc(g.undo)}</button>` : ''}</p>` : ''}
    ${saved.length ? `<div class="own-sets">${saved.map(x => `<span class="own-set"><button type="button" class="pill sm" data-act="own-take" data-p="${esc(x.n)}" aria-pressed="${x.n === now}" title="${esc(g.use(x.n))}">${esc(x.n)}</button><button type="button" class="ib small" data-act="own-drop" data-p="${esc(x.n)}" aria-label="${esc(g.drop(x.n))}" title="${esc(g.drop(x.n))}">${icon('close')}</button></span>`).join('')}</div>` : ''}
    <details${Own.open ? ' open' : ''}><summary>${esc(tr('What the model is told'))}</summary>${field('wish', g.wish, g.wishD, g.wishP, Guide.WISH, Sets.wish || '')}${Guide.TOPICS.map(k => Guide.topic(k, Words.lang)).map(t => field(t.k, t.name, t.about, t.hint, Guide.MOST, all[t.k])).join('')}
      <form class="own-keep"><input class="line" id="setName" maxlength="60" placeholder="${esc(g.name)}" aria-label="${esc(g.name)}"><button class="pill sm">${esc(g.keep)}</button><button type="button" class="pill sm" data-act="own-copy">${esc(g.copy)}</button></form></details></div>`;
}
async function setOwn(set, said) { const { next, back } = Guide.join(Sets, set); for (const [k, v] of Object.entries(next)) await putSet(k, v); if (Object.keys(next).length) Own.back = back; Own.said = said; renderSets(); }
async function sayOwn(said) {
  Own.draft = said; if (!said || Own.busy || !await planOk()) return; const g = Guide.ui(Words.lang); Own.busy = true; Own.said = ''; Own.back = null; renderSets();
  try { const got = Guide.read(await Here.run(Guide.ask({ said, sets: { ...Sets, look: lookNow(), lang: Words.lang }, lang: Words.lang }), { kind: 'ask' })); Own.busy = false; if (got) Own.draft = ''; await setOwn(got ? got.set : {}, got && got.say || g.none); }
  catch (e) { Own.busy = false; Own.said = said_(e.message); renderSets(); }
}
const said_ = text => said(String(text || ''));
function signBox(typed) {
  const s = Sign.view; if (!s) return '';
  return `<div class="sign"><p role="status">${esc(said(s.detail))}</p>${s.url && Sign.on ? `<a href="${esc(s.url)}" target="_blank" rel="noreferrer">${esc(tr('Open the sign-in page'))}</a>` : ''}
    ${s.needsCode && Sign.on ? `<form><input id="signCode" class="line" data-code="1" value="${esc(typed)}" placeholder="${esc(tr('Paste the code from the browser'))}" aria-label="${esc(tr('Paste the code from the browser'))}" autocomplete="off"><button class="pill sm k">${esc(tr('Send code'))}</button></form>` : ''}</div>`;
}
function wireSets() {
  const box = $('#sets');
  box.addEventListener('click', ev => {
    if (ev.target === box) { box.close(); return; } // beside the panel
    const b = ev.target.closest('button'); if (!b) return;
    const { seg, v, act, p } = b.dataset;
    if (seg) { Sets.note = ''; putSet(seg, v); }
    else if (act === 'close') box.close();
    else if (act === 'freehand') { Sets.note = ''; putSet('freehand', Sets.freehand !== true); }
    else if (act === 'draw') { Sets.note = ''; putSet('draw', Sets.draw === false); }
    else if (act === 'lector') { box.close(); openLector('#settings'); }
    else if (act === 'sign') startSignIn(p);
    else if (act === 'fresh') Fresh.act();
    else if (act === 'own-undo') { const back = Own.back; Own.back = null; setOwn(back, '').then(() => { Own.back = null; }); }
    else if (act === 'own-take') setOwn(Guide.take(Guide.saved(Sets).find(x => x.n === p)), Guide.ui(Words.lang).now(p));
    else if (act === 'own-drop') { const was = Sets.saved; putSet('saved', Guide.drop(Sets, p)).then(() => { Own.back = { saved: was }; }); }
    else if (act === 'own-copy') navigator.clipboard.writeText(Guide.text(Sets, Words.lang)).then(() => { Own.said = Guide.ui(Words.lang).copied; Own.back = null; renderSets(); }, () => {});
  });
  box.addEventListener('toggle', ev => { if (ev.target.closest('#setOwn')) Own.open = ev.target.open; }, true);
  box.addEventListener('input', ev => { if (ev.target.id === 'setSay') Own.draft = ev.target.value; });
  box.addEventListener('change', ev => { const { act, p } = ev.target.dataset; if (act !== 'own') return; const text = ev.target.value.trim();
    if (p === 'wish') putSet('wish', text, true); else putSet('guides', { ...Guide.guides(Sets), [p]: text }, true);
    const now = Guide.holds(Sets); box.querySelectorAll('[data-act=own-take]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === now)));
  });
  box.addEventListener('keydown', ev => { if (ev.target.id === 'setSay' && ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); ev.target.form.requestSubmit(); } });
  box.addEventListener('submit', ev => { ev.preventDefault(); if (ev.target.matches('.own-say')) { sayOwn($('#setSay').value.trim()); return; } if (ev.target.matches('.own-keep')) { const name = $('#setName').value.trim(), all = Guide.keep(Sets, name); if (all) putSet('saved', all).then(() => { Own.back = null; Own.said = Guide.ui(Words.lang).kept(name); renderSets(); }); return; } const code = $('#signCode').value.trim(); if (code) { postJson('api/login', { provider: Sign.on, code }).catch(err => setsNote(err.message)); $('#signCode').value = ''; } });
}
const postJson = (path, body) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || r.statusText); return d; });
function showCfg(cfg) {
  Sets.cfg = cfg;
  if ($('#sets').open) renderSets();
  for (const p of ['claude', 'cursor']) { const s = cfg.login && cfg.login[p]; if (s && (s.state === 'installing' || s.state === 'waiting')) followSignIn(p); } // the page was reloaded meanwhile
}
const refreshCfg = () => fetch('api/config', { cache: 'no-store' }).then(r => r.json()).then(showCfg).catch(() => {});
/* Signing in happens in the browser, in the program's own page. The server asks the program whether it is done; this page
   asks the server, one question after another, and says what is going on for as long as it lasts. */
const Sign = { on: '', at: 0, view: null };
const askSign = () => fetch('api/login', { cache: 'no-store' }).then(r => r.json());
async function startSignIn(p) {
  Sets.note = '';
  try { const d = await postJson('api/login', { provider: p }); Sign.view = d.login; followSignIn(p); }
  catch (err) { setsNote(tr('The sign-in did not start.') + ' ' + said(err.message)); }
}
async function followSignIn(p) {
  if (Sign.on === p) return;
  Sign.on = p; if ($('#sets').open) renderSets();
  const name = p === 'cursor' ? 'Cursor' : 'Claude';
  let lost = 0, said = '', end = '';
  while (Sign.on === p) {
    await new Promise(r => setTimeout(r, 1200));
    let view; try { view = await askSign(); lost = 0; } catch (_) { if (++lost > 5) break; continue; }
    if (Sign.on !== p) return; // the other account is being connected now
    const info = view.providers && view.providers[p], login = (view.login && view.login[p]) || {}, now = JSON.stringify(login);
    if (view.providers) Sets.cfg = { ...(Sets.cfg || {}), providers: view.providers };
    if (info && info.available) { Sign.view = null; end = tr('{0} is connected.', name); break; }
    Sign.view = login;
    if (login.state !== 'installing' && login.state !== 'waiting') break;
    if (now !== said) { said = now; if ($('#sets').open) renderSets(); }
  }
  Sign.on = '';
  if (end) { if ($('#sets').open) setsNote(end); else toast(end, '', 5000); } else if ($('#sets').open) renderSets(); else if (Sign.view && Sign.view.state === 'failed') openSets();
}
// chosen or signed in somewhere else, in Lector or in a terminal: noticed when the person comes back to this page
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !SERVER || Board.embed || Date.now() - Sign.at < 3000) return;
  Sign.at = Date.now();
  readSets();
  if (!Sign.on && !planReady(provider())) askSign().then(view => { if (view.providers) showCfg({ ...(Sets.cfg || {}), providers: view.providers, login: view.login }); }).catch(() => {});
});
function zoomBy(f) {
  const port = S.view === 'map' ? $('#viewport') : $('#flowview'), r = port.getBoundingClientRect();
  port._zoom(f, r.width / 2, r.height / 2);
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
    fly: (r, pad, k) => goTo(frameFor(r, pad, k)),
    line: (file, n) => linesOf(file)[n - 1] || '',
    openCode: p => { if (p.m && S.ix.members.has(p.m)) selectMember(p.m); else if (S.ix.types.has(p.t)) selectType(p.t); },
    picks: () => [...Pick.items.values()].filter(p => p.id).map(p => p.id),
    provider, tier: () => (Sets.quality === 'fast' ? 'standard' : 'best'), slot: Board.embed ? null : $('#lensSlot'), asking: renderAsk, why: said,
    changed: () => { if (S.view !== 'map' && Board.open) setView('map'); if (Board.open) Scenes.close(true); scheduleNotes(); },
    ready: () => (Board.embed ? null : Scenes.chips()), pick: id => Scenes.show(id),
    speak: (text, lang) => speak(text, lang, Play.run), hush: () => { if (window.speechSynthesis) speechSynthesis.cancel(); },
  });
}
function mountLevels() {
  const shared = { S, el, esc, short, embed: Board.embed, collage, still: stillLook, nameOf, union, port: () => $('#viewport').getBoundingClientRect(), pad: mapPad, frameFor, ensureVisible, animate: animateTo, halt, apply: applyTransform, fit, view: () => S.view };
  Levels.mount({ ...shared, groupKey, layoutBoxes, textWidth, split: splitName, nameFont: () => geo().name(), inkPattern, busyMap: () => Board.open,
    sheetInk: (id, shift) => { if (!shift) return sheetInk(id); const at = SHEET_INKS.findIndex(n => Press.INK[n] === sheetInk(id)); return Press.INK[SHEET_INKS[(at + shift) % SHEET_INKS.length]]; },
    moved: () => { Levels.moved(); Scenes.moved(); }, clear: clearSelection, select: id => selectType(id, { inspect: !$('#right').hidden }), center: centerOn,
    said: (what, v) => Scenes.level(what, v),
    lines: (m, n) => { // the lines a member is worth reading for: what the change did to it, else what it does
      const got = excerpt(m.status ? m : { ...m, status: 'added' }, n), lang = langOf(m.file); return got.map(([st, text]) => ({ st: m.status ? st : '', html: highlight(text, lang, {}) }));
    },
    run: (ms, each) => new Promise(done => { const t0 = performance.now(), step = now => { const p = clamp((now - t0) / ms, 0, 1); each(p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2); if (p < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }) });
  Business.mount({ ...shared, server: !!SERVER && !Board.embed, toast, said, inkPattern, split: splitName, short, scope: () => S.scope || {}, setView, planOk, provider, tier: () => (Sets.quality === 'fast' ? 'standard' : 'best'),
    clear: clearSelection, select: selectType, selectMember, moved: () => { Levels.moved(); Scenes.moved(); }, leave: () => { Scenes.close(true); if (Board.open) Board.close(); popup(null); },
    guide: () => (Sets.guides || {}).cases || '', setGuide: text => putSet('guides', { ...(Sets.guides || {}), cases: text }), redress: () => { Levels.said(); reprint(); },
    rowRect: p => { const b = S.boxes.get(p.t), r = p.m && S.dom.rows.get(p.m); return r && r.offsetHeight ? { x: b.x + 2, y: b.y + r.offsetTop, w: b.w - 4, h: r.offsetHeight } : { x: b.x, y: b.y, w: b.w, h: Math.min(b.h, 200) }; },
    code: (p, n, line) => { // the line that proves it with what stands around it, or what the member does
      const m = S.ix.members.get(p.m), all = linesOf(p.file) || [], lang = langOf(p.file), plain = !line && m && excerpt(m.status ? m : { ...m, status: 'added' }, n); if (plain && plain.length) return plain.map(([st, text]) => ({ st: m.status ? st : '', html: highlight(text, lang, {}) }));
      const first = m && m.line || 1, last = m && m.end || all.length, at = clamp(p.line - 1, first, Math.max(first, last - n + 1)), rows = all.slice(at - 1, at - 1 + n).filter(x => x.trim()), off = Math.min(...rows.map(x => /^\s*/.exec(x)[0].length));
      return rows.map(x => ({ st: x === all[p.line - 1] ? 'hot' : '', html: highlight(x.slice(off, off + 96), lang, {}) }));
    },
    run: (ms, each) => new Promise(done => { const t0 = performance.now(), step = now => { const p = clamp((now - t0) / ms, 0, 1); each(p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2); if (p < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }) });
  Scenes.mount({ ...shared, server: !!SERVER, icon, toast, said, scope: () => S.scope || {}, go: goTo, rect: targetRect, whole: () => S.bounds ? { x: 0, y: 0, w: S.bounds.w, h: S.bounds.h } : null, setView, selectType, selectMember, speak: (text, run) => { Play.run = run; return speak(text, Words.lang, run); }, hush: () => { if (window.speechSynthesis) speechSynthesis.cancel(); },
    pickedIds, subject, sendPack, answer: answerHere, ask: () => $('#askQ'), popup, frame: cardPart, relayout: () => { S.anchor = null; return layoutMap(); }, placeholder: renderAsk });
}
// which project the map shows: one opened before, one that lies beside this one, or any folder of this computer.
// Every project has its own address, so choosing one goes to another page and never changes the map under an open tab
let projects = null;
function renderProjects() {
  if (!projects) return;
  const box = $('#project'), option = p => `<option value="${esc(p.root)}" title="${esc(p.root)}">${esc(p.name)}</option>`;
  box.innerHTML = projects.projects.map(option).join('') + (projects.beside.length ? `<optgroup label="${esc(tr('Beside this one'))}">${projects.beside.map(option).join('')}</optgroup>` : '') + `<option value="">${esc(tr('Another folder…'))}</option>`;
  box.value = projects.here; box.title = projects.here;
  $('#projectPath').hidden = true;
  $('#projectFirst').setAttribute('aria-checked', String(projects.isDefault));
  $('#projectFirst').parentNode.hidden = projects.projects.length + projects.beside.length < 2; // with one project there is nothing to put first
  $('#projectBar').hidden = false; $('#repoName').hidden = true;
}
async function openProject(folder) {
  try { location.assign('../' + (await postJson('api/projects', { open: folder })).key + '/'); }
  catch (err) { toast(tr('The project could not be opened: {0}', said(err.message)), 'error', 9000); if ($('#projectPath').hidden) renderProjects(); }
}
async function wireProjects() {
  if (Board.embed) return; // inside Lector the conversation says which project it is
  try { const r = await fetch('api/projects', { cache: 'no-store' }); if (!r.ok) return; projects = await r.json(); } catch (_) { return; }
  renderProjects();
  $('#project').addEventListener('change', ev => {
    const folder = ev.target.value, path = $('#projectPath');
    path.hidden = !!folder;
    if (folder) openProject(folder); else path.focus();
  });
  $('#projectPath').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.value.trim()) openProject(ev.target.value); else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); renderProjects(); $('#project').focus(); } });
  $('#projectFirst').addEventListener('click', async () => {
    try { projects = await postJson('api/projects', { default: !projects.isDefault }); renderProjects(); toast(tr(projects.isDefault ? 'archlens opens this project first.' : 'No project is the default one now.'), '', 4000); }
    catch (err) { toast(tr('The setting could not be saved: {0}', err.message), 'error', 9000); }
  });
  window.addEventListener('pagehide', renderProjects); // the Back button may show this page as it was left
}
let mapReady; const ready = new Promise(done => { mapReady = done; });
// what a page that carries this one (Lector) may ask of the map
window.Archlens = { board: Board, ready, look: chooseLook, program: applyTheme, load: params => (sameScope(params, S.scope) ? null : loadScope(params)), select: id => (S.ix.members.has(id) ? selectMember(id) : selectType(id)),
  get laid() { return S.laid; }, get model() { return S.model; }, get scope() { return S.scope; } };

const scopeStatic = () => { if (!SERVER && S.model) $('#scopeStatic').textContent = tr('Saved {0}', String(S.model.meta.generatedAt).slice(0, 16)) + (S.model.meta.label ? ' · ' + said(S.model.meta.label) : ''); };
async function start() {
  mountBoard(); mountLevels(); mountHere();
  wire();
  if (window.ARCHLENS_MODEL) {
    if (collage()) await printFonts();
    $('#scopeBar').hidden = true; $('#toLector').hidden = true;
    $('#scopeStatic').hidden = false;
    setModel(window.ARCHLENS_MODEL); scopeStatic();
    mapReady();
    return;
  }
  if (!SERVER) { toast(tr('There is no map here: open this page through archlens serve, or open an exported file.'), 'error', 36e5); return; }
  if (!Board.embed) {
    try { if (localStorage.getItem('archlens.usage') === 'cursor') Sets.plan = 'cursor'; } catch (_) { /* no storage */ } // chosen in the old top bar
    await readSets();
    refreshCfg();
    Fresh.start({ lang: () => Words.lang, changed: () => { $('#openSets').classList.toggle('due', Fresh.due()); if ($('#sets').open) renderSets(); }, tell: text => { if (!$('#sets').open) toast(text + ' ' + tr('It is in Settings.'), '', 9000); } });
  }
  wireProjects();
  if (collage()) await printFonts();
  syncScopeInputs();
  $('#scopeKind').addEventListener('change', () => { syncScopeInputs(); scopeChosen(); });
  $('#scopeAgain').addEventListener('click', () => scopeChosen(true));
  $$('.scope-input').forEach(i => { i.addEventListener('change', () => scopeChosen()); i.addEventListener('keydown', ev => { if (ev.key === 'Enter') scopeChosen(); }); });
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
