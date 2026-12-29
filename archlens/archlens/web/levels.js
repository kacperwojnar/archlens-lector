/* Levels: the same project from far and from near, one step at a time.

   -1 What it does   the use cases of the product, on a sheet of their own (business.js)
   0 System   every part of the project as a poster: what it is for, in a sentence, and what the parts send each other
   1 Parts    the classes of a part, by name
   2 Details  the members of a class
   3 Code     the lines that say the most, inside the card

   The map itself (#world) carries 1 to 3 and only shows more of each card as the camera comes nearer. The system is a
   picture of its own (#sys) with its own camera. Between the two the camera flies through: the poster grows until it is
   the part of the map it stands for, so nobody loses the place they were looking at. */
const Levels = (() => {
'use strict';
const { tr, count } = Words;
const NAMES = [['What it does', 'What people do with this program, and the code behind each step'], ['System', 'The parts of the project and what they send each other'], ['Parts', 'The classes of a part'], ['Details', 'What a class can do'], ['Code', 'The lines that say the most']]; // the first one is level -1
const PARTS = .58, CODE = 1.75, FAR = .04, NEAR = 5; // where the camera passes from one level to the next, and how far it goes
const W = 366, H0 = 256, GX = 150, GY = 92, SMALL = .5; // a poster, the room between posters, and where only the names can be read
const L = { on: false, units: [], edges: [], byId: new Map(), of: new Map(), box: new Map(), size: { w: 0, h: 0 }, tf: { x: 0, y: 0, k: 1 }, fitK: 1, now: -1, el: {}, cards: new Map(), requests: [], seq: 0, flying: 0 };
let H = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), svg = (tag, attrs = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

// ---------------------------------------------------------------------------------------------------------
// the parts of the project: its modules; in a project of one module its folders; in a very large one the folders of modules
const isTest = t => (t.stereo || []).includes('test') || (H.S.ix.modules.get(t.module) || {}).test;
function parts() {
  const S = H.S, by = new Map(), types = S.model.types.filter(t => S.ix.modules.has(t.module) && (S.opts.tests || !isTest(t) || t.status));
  for (const t of types) { if (!by.has(t.module)) by.set(t.module, []); by.get(t.module).push(t); }
  const mods = S.model.modules.filter(m => by.has(m.id));
  if (mods.length === 1) { const got = folders(mods[0], types); return got.length < 2 || types.length < 7 ? [] : few(got); }
  if (mods.length <= 24) return mods.flatMap(m => {
    // a module that is most of the project says nothing as one poster: its folders do
    const own = by.get(m.id), got = own.length >= 40 && own.length > types.length * .45 ? folders(m, own) : [];
    return got.length > 1 && got.length + mods.length <= 13 ? got.map(u => ({ ...u, kick: m.name })) : [{ id: m.id, name: m.name, sub: m.path || '', kind: m.kind, types: own, modules: [m.id], test: m.test }];
  });
  // too many for one look: modules that share the beginning of their path or name stand together
  const cut = mods.map(m => (m.path || m.name).split(/[/.]/)), depth = Math.max(0, cut[0].findIndex((_, i) => cut.some(c => c[i] !== cut[0][i])));
  for (let d = depth + 1; ; d--) {
    const groups = new Map();
    mods.forEach((m, i) => { const key = cut[i].slice(0, d + 1).join('/'); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(m); });
    if (groups.size <= 24 || d <= depth) {
      const all = [...groups].sort((a, b) => b[1].length - a[1].length), keep = all.length > 24 ? all.slice(0, 23) : all, rest = all.slice(keep.length).flatMap(x => x[1]);
      if (rest.length) keep.push([tr('the rest'), rest]);
      return keep.map(([key, list]) => ({ id: list.length === 1 ? list[0].id : 'u:' + key, name: list.length === 1 ? list[0].name : key.split('/').pop(), sub: list.length === 1 ? list[0].path || '' : key, kind: 'folder', types: list.flatMap(m => by.get(m.id)), modules: list.map(m => m.id) }));
    }
  }
}
/* more than two dozen posters are a wall, so the smallest folders share one */
function few(list) {
  if (list.length <= 24) return list;
  const by = [...list].sort((a, b) => b.types.length - a.types.length), rest = by.slice(23), [r] = rest;
  return [...by.slice(0, 23), { ...r, id: r.home ? 'g:' + r.home + ':…' : 'u:…', name: tr('the rest'), sub: '', types: rest.flatMap(u => u.types), test: rest.every(u => u.test) }];
}
function folders(mod, types) {
  const groups = new Map(); for (const t of types) { const k = H.groupKey(t); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  return [...groups].map(([key, list]) => ({ id: 'g:' + mod.id + ':' + key, name: groupName(key, mod), sub: key, kind: 'folder', types: list, modules: [mod.id], home: mod.id, test: /(^|[/.])(tests?|__tests__|specs?|e2e)([/.]|$)/i.test(key) || list.every(isTest) }));
}
const groupName = (key, mod) => (key === '.' || key === '(global)' ? mod.name : key.startsWith(mod.name + '.') ? key.slice(mod.name.length + 1) : key.split('/').pop());

/* in the words of a model when somebody has had the product described, else from what its code does */
const said = u => (Business.partOf(u) || {}).say || purpose(u);
/* what a part is for, said from what its code does: who sees it, who it lets in, what it says and what it keeps */
function purpose(u) {
  const S = H.S, has = s => u.types.filter(t => (t.stereo || []).includes(s) && t.status !== 'removed'), ms = u.types.flatMap(t => S.ix.typeMembers.get(t.id) || []).filter(m => m.status !== 'removed');
  const gates = ms.filter(m => m.ep && m.ep.length && m.ep[0][0] !== 'PAGE' && !has('ui').some(t => t.id === m.t)).length, screens = ms.filter(m => m.kind === 'component').length;
  const says = new Set(ms.flatMap(m => (m.pub || []).map(p => p[0]))), hears = new Set(u.types.flatMap(t => (t.consumes || []).map(c => c[0])));
  const letters = has('message').length, keeps = [...has('db'), ...has('repository')].filter(t => t.kind !== 'interface');
  if (u.test || u.types.length && u.types.every(isTest)) return tr('Checks that the rest works.');
  const own = u.types.find(t => /(^|\/)(__init__\.py|index\.[jt]sx?|mod\.rs|doc\.go|package-info\.java)$/.test(t.file || '') && t.doc); if (own) return sentence(own.doc, u.name); // what the authors wrote about it
  if (letters && letters >= u.types.length * .6) return tr('The messages that the parts send each other.');
  const does = [];
  if (screens) does.push(tr('shows people {0}', count(screens, 'screen')));
  if (gates) does.push(tr('takes requests through {0}', count(gates, 'way in')));
  if (hears.size) does.push(tr('reacts to {0}', count(hears.size, 'message')));
  if (says.size) does.push(tr('announces {0}', count(says.size, 'message')));
  if (keeps.length) does.push(tr('reads and stores data'));
  if (does.length) { const two = does.slice(0, 3), last = two.pop(), text = two.length ? two.join(', ') + ' ' + tr('and') + ' ' + last : last; return text[0].toUpperCase() + text.slice(1) + '.'; }
  const told = heart(u).map(n => u.types.find(t => t.doc && H.nameOf(t.id) === n)).find(Boolean); if (told) return H.nameOf(told.id) + ': ' + sentence(told.doc, H.nameOf(told.id), 96);
  const main = heart(u).slice(0, 2);
  const files = u.types.every(t => t.synthetic || !main.includes(H.nameOf(t.id)));
  return main.length ? tr(files ? 'Inside: {0}.' : 'Its main notions: {0}.', (files ? heart(u) : main).join(', ')) : count(u.types.length, 'type');
}
/* the first sentence of what somebody wrote in the code, without the name it starts with */
function sentence(doc, name, most = 118) {
  const text = doc.trim().replace(/\s+/g, ' ').replace(/^([\w./ -]{1,40}):\s+/, (all, n) => (n.toLowerCase().endsWith(name.toLowerCase()) ? '' : all)), end = /[.!?](?=\s|$)/.exec(text.slice(12)), one = end ? text.slice(0, 13 + end.index) : text;
  return H.short(one[0].toUpperCase() + one.slice(1), most);
}
/* the classes of a part that the rest leans on the most */
function heart(u) {
  if (u.heart) return u.heart;
  const S = H.S, weight = t => (S.ix.in.get(t.id) || []).length * 2 + (S.ix.out.get(t.id) || []).length + (t.synthetic ? -9 : 0) + (t.status ? 2 : 0);
  return u.heart = u.types.filter(t => t.status !== 'removed' && !(t.stereo || []).includes('message')).map(t => [weight(t), H.nameOf(t.id)]).sort((a, b) => b[0] - a[0]).map(x => x[1]).filter((n, i, all) => all.indexOf(n) === i).slice(0, 3);
}
function wiring() {
  const S = H.S, out = new Map(), at = (s, t) => { const key = s + '→' + t; if (!out.has(key)) out.set(key, { s, t, n: 0, calls: 0, msg: new Set(), req: new Set(), changed: false }); return out.get(key); };
  const pair = (a, b) => { const s = L.of.get(a), t = L.of.get(b); return s && t && s !== t ? at(s, t) : null; };
  for (const e of S.model.edges) {
    const p = pair(e.s, e.t); if (!p) continue;
    p.n += e.w || 1;
    if (e.k.includes('message')) (e.label ? e.label.split(', ') : ['']).forEach(x => p.msg.add(x)); else p.calls += e.w || 1;
    if (e.status || (S.ix.types.get(e.s).status === 'added' || S.ix.types.get(e.t).status === 'added')) p.changed = true;
  }
  for (const [from, to, route] of L.requests) { const a = S.ix.members.get(from), b = S.ix.members.get(to), p = a && b && pair(a.t, b.t); if (p) p.req.add(route); }
  return [...out.values()];
}

// ---------------------------------------------------------------------------------------------------------
// the system as a picture
async function build() {
  const S = H.S, seq = ++L.seq;
  L.units = H.embed ? [] : parts();
  L.byId = new Map(L.units.map(u => [u.id, u])); L.of = new Map();
  for (const u of L.units) for (const t of u.types) L.of.set(t.id, u.id);
  // tests and small types that the view leaves out still belong somewhere, so a scene can point at their part
  for (const t of S.model.types) if (!L.of.has(t.id)) { const u = L.units.find(x => x.modules.includes(t.module) && (!x.home || x.sub === H.groupKey(t))); if (u) L.of.set(t.id, u.id); }
  L.edges = wiring();
  if (L.units.length < 2) { L.el.sys.innerHTML = ''; L.cards.clear(); if (L.on) land(false); mark(); return; }
  for (const u of L.units) { u.say = said(u); u.heart = heart(u); u.changed = u.types.filter(t => t.status); }
  const cells = seats(L.units, L.edges); if (seq !== L.seq) return;
  L.box = new Map(L.units.map((u, i) => [u.id, { x: cells[i][0] * (W + GX), y: cells[i][1] * (H0 + GY), w: W, h: H0 }]));
  const x0 = Math.min(...[...L.box.values()].map(b => b.x)), y0 = Math.min(...[...L.box.values()].map(b => b.y)); for (const b of L.box.values()) { b.x -= x0; b.y -= y0; }
  L.size = { w: Math.max(...[...L.box.values()].map(b => b.x + b.w)), h: Math.max(...[...L.box.values()].map(b => b.y + b.h)) };
  draw(); if (L.on) { fitSystem(false); apply(); } mark();
}
/* Where each poster stands. The grid is the one that lets the posters be the largest on this screen; the seats in it are changed two by
   two for as long as that makes the ways shorter, keeps them from going behind a third poster, and lets them run right or down */
function seats(units, edges) {
  const n = units.length, port = H.port(), pad = H.pad(), w = Math.max(320, port.width - pad.left - pad.right), h = Math.max(260, port.height - pad.top - pad.bottom); let grid = [n, 1], best = 0;
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), k = Math.min(w / (c * (W + GX) - GX), h / (r * (H0 + GY) - GY), 1.15) - (c * r - n) * .004; if (k > best + 1e-6) { best = k; grid = [c, r]; } }
  const [cols, rows] = grid, id = new Map(units.map((u, i) => [u.id, i])), ways = edges.filter(e => e.calls || e.msg.size || e.req.size).map(e => [id.get(e.s), id.get(e.t), 1 + Math.log2(1 + e.n) * .3 + (e.msg.size ? 1.5 : 0) + (e.req.size ? 1.2 : 0)]);
  // first by how far each part is from the ones that nobody uses: screens and ways in stand first
  const depth = units.map(() => 0); for (let i = 0; i < Math.min(n, 9); i++) for (const [a, b] of ways) if (depth[b] < depth[a] + 1 && depth[a] + 1 < n && !ways.some(x => x[0] === b && x[1] === a && b < a)) depth[b] = Math.min(depth[a] + 1, 8);
  const seat = Array(cols * rows).fill(-1); units.map((_, i) => i).sort((a, b) => depth[a] - depth[b] || a - b).forEach((u, i) => { seat[Math.floor(i / rows) + i % rows * cols] = u; });
  const at = Array(n); const place = () => seat.forEach((u, i) => { if (u >= 0) at[u] = [i % cols, Math.floor(i / cols)]; });
  const cost = () => {
    place(); let sum = 0;
    for (const [a, b, m] of ways) {
      const [ax, ay] = at[a], [bx, by] = at[b], dx = bx - ax, dy = by - ay; sum += m * (Math.hypot(dx * 1.15, dy) + (dx < 0 ? .9 : 0) + (dy < 0 && !dx ? .35 : 0));
      for (let u = 0; u < n; u++) { if (u === a || u === b) continue; const [x, y] = at[u], t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy); if (t > 0 && t < 1 && Math.hypot(ax + t * dx - x, ay + t * dy - y) < .42) sum += m * 1.6; }
    }
    for (let u = 0; u < n; u++) sum += (at[u][0] + at[u][1]) * .01; return sum;
  };
  let now = cost();
  for (let turn = 0, moved = true; moved && turn < 14; turn++) { moved = false; for (let i = 0; i < seat.length; i++) for (let j = i + 1; j < seat.length; j++) { if (seat[i] < 0 && seat[j] < 0) continue; [seat[i], seat[j]] = [seat[j], seat[i]]; const c = cost(); if (c < now - 1e-9) { now = c; moved = true; } else [seat[i], seat[j]] = [seat[j], seat[i]]; } }
  place(); return at;
}
/* the way from one box to another as one curve; ends spread along the side, so ten arrows do not share one point */
function route(a, b, sa = 0, sb = 0, gap = 0) {
  const ax = a.x + a.w / 2, bx = b.x + b.w / 2, ay = a.y + a.h / 2, by = b.y + b.h / 2, side = Math.abs(bx - ax) - (a.w + b.w) / 2 > 8 || Math.abs(bx - ax) / (a.w + b.w) > Math.abs(by - ay) / (a.h + b.h) * .9;
  let p;
  if (side) {
    const d = bx >= ax ? 1 : -1, x0 = ax + d * a.w / 2, x1 = bx - d * (b.w / 2 + gap), c = Math.max(28, Math.abs(x1 - x0) * .45), y0 = clamp(ay + sa, a.y + 4, a.y + a.h - 4), y1 = clamp(by + sb, b.y + 4, b.y + b.h - 4);
    p = [x0, y0, x0 + d * c, y0, x1 - d * c, y1, x1, y1];
  } else {
    const d = by >= ay ? 1 : -1, y0 = ay + d * a.h / 2, y1 = by - d * (b.h / 2 + gap), c = Math.max(24, Math.abs(y1 - y0) * .45), x0 = clamp(ax + sa, a.x + 6, a.x + a.w - 6), x1 = clamp(bx + sb, b.x + 6, b.x + b.w - 6);
    p = [x0, y0, x0, y0 + d * c, x1, y1 - d * c, x1, y1];
  }
  return { p, d: `M${p[0]} ${p[1]}C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]} ${p[7]}`, side };
}
const at = (p, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return { x: a * p[0] + b * p[2] + c * p[4] + d * p[6], y: a * p[1] + b * p[3] + c * p[5] + d * p[7] }; };
function spread() {
  // every side of a poster hands out its places in the order in which the other ends stand
  const sides = new Map(), put = (id, side, e, end, key) => { const k = id + '|' + side; if (!sides.has(k)) sides.set(k, []); sides.get(k).push({ e, end, key }); };
  for (const e of L.edges) {
    const a = L.box.get(e.s), b = L.box.get(e.t), r = route(a, b);
    if (r.side) { const right = b.x > a.x; put(e.s, right ? 'r' : 'l', e, 'sa', b.y); put(e.t, right ? 'l' : 'r', e, 'sb', a.y); } else { const down = b.y > a.y; put(e.s, down ? 'b' : 't', e, 'sa', b.x); put(e.t, down ? 't' : 'b', e, 'sb', a.x); }
  }
  for (const [k, list] of sides) { const room = /[lr]$/.test(k) ? H0 * .6 : W * .6, gap = Math.min(46, room / Math.max(1, list.length)); list.sort((x, y) => x.key - y.key || (x.end < y.end ? -1 : 1)).forEach((x, i) => { x.e[x.end] = (i - (list.length - 1) / 2) * gap; }); }
}
/* a net of many parts would be a ball of wool: every part keeps its strongest link, and then come the strongest of all */
function strongest(loud) {
  const most = Math.round(L.units.length * 1.4); if (L.edges.length <= Math.max(26, L.units.length * 1.8)) return new Set(L.edges);
  const main = new Set(L.edges.filter(e => e.changed)), met = new Set();
  for (const e of loud) if (!met.has(e.s) || !met.has(e.t)) { main.add(e); met.add(e.s).add(e.t); }
  for (const e of loud) { if (main.size >= most) break; main.add(e); }
  return main;
}
function draw() {
  const S = H.S, box = L.el.sys, print = H.collage(), still = H.still(), P = window.Press || (typeof Press !== 'undefined' ? Press : null);
  box.innerHTML = ''; box.style.width = L.size.w + 'px'; box.style.height = L.size.h + 'px'; L.cards.clear(); spread();
  const ways = svg('svg', { class: 'edges sys-ways', width: L.size.w + 200, height: L.size.h + 200 }), over = svg('svg', { class: 'edges sys-riders' });
  ways.innerHTML = `<defs><marker id="sys-tip" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 .6L10 5L0 9.4z" fill="var(--sys-line)"/></marker></defs>`;
  let labels = '', riders = '', n = 0;
  const loud = L.edges.filter(e => e.calls || e.msg.size || e.req.size).sort((a, b) => b.msg.size * 6 + b.req.size * 5 + b.n - (a.msg.size * 6 + a.req.size * 5 + a.n)), thin = loud.length > 26, main = strongest(loud);
  for (const e of L.edges) {
    const r = route(L.box.get(e.s), L.box.get(e.t), e.sa || 0, e.sb || 0, print ? 9 : 2), kind = e.msg.size ? 'message' : e.req.size ? 'request' : 'call';
    const g = svg('g', { class: `way ${kind}${e.changed ? ' changed' : ''}${main.has(e) ? '' : ' faint'}`, 'data-s': e.s, 'data-t': e.t });
    g.innerHTML = `${kind === 'message' ? `<path class="band" d="${r.d}"/>` : ''}<path class="line" d="${r.d}" style="stroke-width:${(1.3 + Math.min(3.2, Math.log2(1 + e.n) * .42)).toFixed(2)}" marker-end="url(#sys-tip)"/><title>${H.esc(wayText(e))}</title>`;
    ways.appendChild(g);
    const m = at(r.p, .5), names = [...e.msg].filter(Boolean), text = names.length ? H.short(names[0], 26) + (names.length > 1 ? ` +${names.length - 1}` : '') : e.req.size ? count(e.req.size, 'request') : '';
    if (text) labels += `<div class="sys-label" data-s="${H.esc(e.s)}" data-t="${H.esc(e.t)}" style="left:${m.x}px;top:${m.y}px" title="${H.esc(wayText(e))}">${H.esc(text)}</div>`;
    if (!still && n < 14 && main.has(e) && loud.indexOf(e) < 40 && P) {
      const s = (3.8 + n % 5 * .6).toFixed(1), begin = `-${(n * 1.37 % 4).toFixed(2)}s`, move = `<animateMotion dur="${s}s" begin="${begin}" repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keySplines=".45 0 .55 1" path="${r.d}"/>`;
      riders += `<g data-s="${H.esc(e.s)}" data-t="${H.esc(e.t)}">${kind === 'call' ? '<circle r="4.2" class="bead"/>' : `<circle r="19" class="disc"/>${P.figure(kind === 'message' ? 'envelope' : 'ticket', 0, 0, 34, { color: kind === 'message' ? P.INK.yellow : P.INK.sky, res: 1.6 })}`}${move}</g>`;
      n++;
    }
  }
  const sheets = svg('svg', { class: 'edges sheets px' }); let sheet = '', stand = '';
  if (print) {
    const inks = new Map(), figs = new Set(), pics = P.parts(L.units.map(u => u.name), L.units.map(u => u.sub + ' ' + u.heart.join(' '))).map((f, i) => { const own = Business.partOf(L.units[i]); return own && P.has(own.f) ? own.f : f; });
    for (const u of L.units) {
      const b = L.box.get(u.id), color = H.sheetInk(u.modules[0], u.home ? L.units.indexOf(u) : 0), seed = P.hash(u.id), pid = 'sys' + color.slice(1), d = P.cut(P.box(b.x, b.y, b.w, b.h), seed, 1.6, 16), hot = u.changed.length;
      inks.set(pid, color);
      sheet += `<g data-u="${H.esc(u.id)}"><path d="${d}" fill="${P.C.sheet}"/><path d="${d}" fill="url(#${pid})" transform="translate(-7 -6)"/>${hot ? `<path d="M${b.x + b.w} ${b.y + 12}l11 3V${b.y + b.h + 11}H${b.x + 12}l-4 -11H${b.x + b.w}Z" fill="url(#sysxh)"/>` : ''}<path d="${d}" fill="none" stroke="${P.C.ink}" stroke-width="${hot ? 3 : 1.6}"/></g>`;
      const fig = u.figure = pics[L.units.indexOf(u)]; figs.add(fig);
      stand += `<g class="mfig" data-u="${H.esc(u.id)}">${P.figure(fig, b.x + b.w - 64, b.y + 50, 134, { color: P.INK[['yellow', 'red', 'lilac', 'green', 'sky', 'rose', 'orange'].filter(k => P.INK[k] !== color)[seed % 6]], res: 1.5, frames: still || figs.size > 10 ? 1 : 8, dur: 2.6 + seed % 3 * .4 })}</g>`;
    }
    sheets.innerHTML = P.defs(1, P.INK.orange, P.INK.yellow).replace(/(id='|id="|url\(#)px(?=\w)/g, '$1sysx') + `<defs>${[...inks].map(([id, c]) => H.inkPattern(id, c)).join('')}</defs>` + sheet + stand;
  }
  over.innerHTML = riders;
  box.append(ways, sheets);
  for (const u of L.units) {
    const b = L.box.get(u.id), st = { added: 0, modified: 0, removed: 0 }; u.changed.forEach(t => { st[t.status]++; });
    const chips = u.changed.length ? `<span class="sys-ch">${['added', 'modified', 'removed'].filter(k => st[k]).map(k => `<span class="chip st-${k}">${H.esc(tr(k))}: ${st[k]}</span>`).join('')}</span>` : '';
    const news = u.changed.length ? tr('Changed: {0}', H.short(u.changed.map(t => H.nameOf(t.id)).join(', '), 54)) : u.heart.join(' · ');
    const c = H.el('div', 'unit' + (u.changed.length ? ' changed' : '') + (u.test ? ' test' : ''), `<div class="u-head">${u.kick ? `<small class="u-kick">${H.esc(u.kick)}</small>` : ''}<b class="u-name" style="--n:${bigName(u.name, W - (print ? 140 : 40), 2, print ? 38 : 30, 19)}px">${H.split(u.name)}</b>${chips}</div><p class="u-say">${H.esc(u.say)}</p><p class="u-heart">${H.esc(news)}</p>`);
    Object.assign(c.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px' });
    c.tabIndex = 0; c.setAttribute('role', 'button'); c.setAttribute('aria-label', `${u.name}. ${u.say} ${tr('Open this part')}`); c.dataset.u = u.id;
    c.addEventListener('click', ev => { ev.stopPropagation(); dive(u.id); });
    c.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); dive(u.id); } });
    c.addEventListener('pointerenter', () => near(u.id)); c.addEventListener('pointerleave', () => near(null)); c.addEventListener('focus', () => near(u.id)); c.addEventListener('blur', () => near(null));
    box.append(c); L.cards.set(u.id, c);
  }
  box.insertAdjacentHTML('beforeend', labels); box.append(over); box.classList.toggle('dense', thin);
  if (main.size < L.edges.length) box.insertAdjacentHTML('beforeend', `<p class="sys-note" style="top:${L.size.h + 24}px;width:${L.size.w}px">${H.esc(tr('Only the strongest links are drawn. Point at a part to see all of its links.'))}</p>`);
}
function wayText(e) {
  const out = [], names = [...e.msg].filter(Boolean);
  if (e.msg.size) out.push(tr('messages') + (names.length ? ': ' + names.join(', ') : ''));
  if (e.req.size) out.push(tr('requests') + ': ' + [...e.req].slice(0, 6).join(', '));
  if (e.calls) out.push(tr('uses its code ({0})', count(e.calls, 'time')));
  return `${L.byId.get(e.s).name} → ${L.byId.get(e.t).name}. ${out.join('; ')}`;
}
/* the largest size at which a name fits in so many lines; it may break only where two words meet */
function bigName(name, width, lines, most, least) {
  const font = H.nameFont(), full = H.textWidth(name, font.replace(/\d+px/, '20px')) / 20, word = Math.max(...pieces(name).map(p => H.textWidth(p, font.replace(/\d+px/, '20px')) / 20));
  const one = width / full, more = Math.min(width / word, width * lines * .86 / full);
  return Math.round(clamp(lines > 1 ? Math.max(one, more) : one, least, most) * 10) / 10;
}
const pieces = name => String(name).match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+[._/-]?|[^A-Za-z0-9]+|[A-Z]/g) || [String(name)];
function near(id) {
  // pointing at a poster shows what it talks to
  const box = L.el.sys, mates = new Set([id]); if (id) for (const e of L.edges) { if (e.s === id) mates.add(e.t); if (e.t === id) mates.add(e.s); }
  if (box.classList.contains('staged')) return;
  const u = L.byId.get(id), b = L.box.get(id); box.querySelectorAll('.sys-say').forEach(e => e.remove());
  if (u && u.say && L.tf.k < SMALL) box.insertAdjacentHTML('beforeend', `<p class="sys-say" style="left:${b.x + b.w / 2}px;top:${b.y + b.h + 10}px">${H.esc(u.say)}</p>`); // too small to be read inside
  box.classList.toggle('pointing', !!id);
  for (const [u, c] of L.cards) c.classList.toggle('mate', mates.has(u));
  box.querySelectorAll('[data-s]').forEach(e => e.classList.toggle('hl', !!id && (e.dataset.s === id || e.dataset.t === id)));
  box.querySelectorAll('.sheets [data-u]').forEach(e => e.classList.toggle('mate', mates.has(e.dataset.u)));
}

// ---------------------------------------------------------------------------------------------------------
// the camera of the system, and the flight through a poster
const apply = () => { const { x, y, k } = L.tf; L.el.sys.style.transform = `translate(${x}px,${y}px) scale(${k})`; L.el.sys.classList.toggle('far', k < SMALL); L.el.sys.style.setProperty('--k', k.toFixed(3)); H.moved(); };
function fitTf() {
  const port = H.port(), pad = H.pad(), w = port.width - pad.left - pad.right, h = port.height - pad.top - pad.bottom - (L.el.sys.querySelector('.sys-note') ? 34 : 0), k = clamp(Math.min(w / Math.max(1, L.size.w), h / Math.max(1, L.size.h)), FAR, 1.15);
  return { k, x: pad.left + (w - L.size.w * k) / 2, y: pad.top + (h - L.size.h * k) / 2 };
}
function fitSystem(smooth = true) { const to = fitTf(); L.fitK = to.k; if (!smooth || H.still()) { L.tf = to; apply(); return Promise.resolve(); } const from = { ...L.tf }; return H.run(420, e => { L.tf = mix(from, to, e); apply(); }); }
const mix = (a, b, e) => ({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, k: a.k + (b.k - a.k) * e });
/* where the part lies on the detailed map; null when the view leaves it out */
function place(u) {
  const S = H.S, own = u.home ? S.boxes.get(u.id) : null; if (own) return own;
  const rects = u.home ? u.types.map(t => S.boxes.get(t.id)).filter(Boolean) : u.modules.map(m => S.boxes.get(m)).filter(Boolean);
  return H.union(rects);
}
const share = (b, c) => Math.sqrt(b.w * b.h / (c.w * c.h)), mid = r => [r.x + r.w / 2, r.y + r.h / 2];
const asSystem = (T, b, c) => { const s = T.k * share(b, c), [bx, by] = mid(b), [cx, cy] = mid(c); return { k: s, x: T.x + bx * T.k - cx * s, y: T.y + by * T.k - cy * s }; };
const asWorld = (Z, b, c) => { const k = Z.k / share(b, c), [bx, by] = mid(b), [cx, cy] = mid(c); return { k, x: Z.x + cx * Z.k - bx * k, y: Z.y + cy * Z.k - by * k }; };
const veil = p => { const sys = L.el.sys.style, map = L.el.world.style; sys.opacity = 1 - p; map.opacity = p; };
function land(on) {
  // the end of a flight: one of the two pictures is there, the other one is out of the way
  L.on = on; L.next = null; document.body.classList.remove('flying'); const { sys, world } = L.el; sys.classList.remove('leaving');
  sys.style.opacity = world.style.opacity = ''; sys.hidden = !on; world.classList.toggle('away', on); document.body.classList.toggle('at-system', on); H.moved(); mark();
}
/* fly to a place of the detailed map, from wherever the camera is */
async function fly(to, ms = 760, through = null) {
  Business.off();
  const my = ++L.flying; if (L.next === 0) { L.next = null; L.on = true; } // it was on its way up and turns back
  if (!L.on) return H.animate(to, ms);
  const port = H.port(), here = { x: (port.width / 2 - to.x) / to.k, y: (port.height / 2 - to.y) / to.k };
  const all = L.units.map(u => [u, place(u)]).filter(x => x[1]), hit = through && all.find(x => x[0] === through) || all.find(([, b]) => here.x >= b.x && here.x <= b.x + b.w && here.y >= b.y && here.y <= b.y + b.h) || all[0];
  if (!hit || H.still()) { H.S.tf = to; land(false); H.apply(); return; }
  const b = hit[1], c = L.box.get(hit[0].id); near(null);
  H.S.tf = asWorld(L.tf, b, c); L.on = false; L.el.world.classList.remove('away'); document.body.classList.remove('at-system'); document.body.classList.add('flying'); L.el.sys.classList.add('leaving'); mark();
  await H.animate(to, ms, p => { L.tf = asSystem(H.S.tf, b, c); const { x, y, k } = L.tf; L.el.sys.style.transform = `translate(${x}px,${y}px) scale(${k})`; veil(clamp((p - .12) / .5, 0, 1)); });
  if (my !== L.flying) { if (!L.on && L.next !== 0) land(false); return; }
  document.body.classList.remove('flying'); L.el.sys.classList.remove('leaving'); land(false);
}
/* back up: the part in the middle of the screen shrinks into its poster */
async function rise(ms = 760) {
  Business.forget(); if (Business.on) { if (L.units.length > 1) return Business.down(); Business.off(); }
  if (L.on) return fitSystem();
  if (L.units.length < 2) return H.fit();
  const my = ++L.flying, port = H.port(), T = H.S.tf, c0 = { x: (port.width / 2 - T.x) / T.k, y: (port.height / 2 - T.y) / T.k }, away = b => Math.hypot(Math.max(b.x - c0.x, 0, c0.x - b.x - b.w), Math.max(b.y - c0.y, 0, c0.y - b.y - b.h));
  const hit = L.units.map(u => [u, place(u)]).filter(x => x[1]).sort((a, b) => away(a[1]) - away(b[1]))[0], Z = fitTf(); L.fitK = Z.k;
  if (!hit || H.still()) { H.halt(); L.tf = Z; land(true); apply(); return; }
  const b = hit[1], c = L.box.get(hit[0].id);
  L.tf = asSystem(T, b, c); L.el.sys.hidden = false; L.el.sys.classList.add('leaving'); L.next = 0; document.body.classList.add('flying'); mark();
  await H.animate(asWorld(Z, b, c), ms, p => { L.tf = asSystem(H.S.tf, b, c); const { x, y, k } = L.tf; L.el.sys.style.transform = `translate(${x}px,${y}px) scale(${k})`; veil(1 - clamp((p - .3) / .5, 0, 1)); });
  if (my !== L.flying) return;
  L.next = null; document.body.classList.remove('flying'); L.el.sys.classList.remove('leaving');
  L.tf = Z; land(true); apply();
}
/* the classes of a part join the map when it was closed, which it is in a very large project */
async function unfold(u) { if (!place(u) || u.types.length && !u.types.some(t => H.S.boxes.has(t.id))) await H.ensureVisible((u.home ? u.types : u.types.slice(0, 60)).map(t => t.id)); }
/* a poster opens into its own classes */
async function dive(id) {
  const u = L.byId.get(id); if (!u) return;
  if (!H.S.boxes.size) await window.Archlens.laid;
  await unfold(u);
  const b = place(u); if (!b) return;
  H.said('dive', u); await fly(H.frameFor(b, { left: 40, right: 40, top: 54, bottom: 74 }, 1), 760, u);
}
/* out of the way of the use cases, which have a sheet and a camera of their own */
function hide() { L.flying++; H.halt(); L.on = false; L.next = null; document.body.classList.remove('flying', 'at-system'); L.el.sys.hidden = true; L.el.sys.classList.remove('leaving'); L.el.world.classList.add('away'); mark(); }
/* leave the system without a flight, for something that brings its own camera */
function drop() { Business.off(); if (L.on || L.next === 0) { L.flying++; land(false); } }

// ---------------------------------------------------------------------------------------------------------
// which level it is, the switch that shows it, and the path to where the camera stands
const level = () => (Business.on ? -1 : L.next === 0 || L.on ? 0 : H.S.tf.k < PARTS ? 1 : H.S.tf.k < CODE ? 2 : 3);
function moved() {
  const now = level(), k = H.S.tf.k, w = L.el.world;
  if (now !== L.now) { L.now = now; mark(); w.classList.toggle('lod-low', now <= 1); w.classList.toggle('lod-code', now === 3); H.said('level', now); }
  w.classList.toggle('lod-min', k < .1); path();
  clearTimeout(L.soon); if (now === 3) L.soon = setTimeout(peek, 90);
}
function mark() {
  const { lift } = L.el; if (!lift) return;
  const now = level(), has = L.units.length > 1;
  lift.hidden = !H.S.model || H.embed;
  lift.querySelectorAll('button').forEach(b => { const n = +b.dataset.level; b.setAttribute('aria-pressed', String(n === now)); b.hidden = n === 0 && !has || n < 0 && !Business.can; });
  const on = lift.querySelector('[aria-pressed=true]'), pin = lift.querySelector('.lift-pin'); if (on && on.offsetWidth) Object.assign(pin.style, { width: on.offsetWidth + 'px', transform: `translateX(${on.offsetLeft}px)` });
}
/* the card in the middle of the screen, or the one that is selected */
function focus() {
  const S = H.S, own = S.sel.type && S.boxes.get(S.sel.type); if (own) return { id: S.sel.type, b: own };
  const port = H.port(), x = (port.width / 2 - S.tf.x) / S.tf.k, y = (port.height / 2 - S.tf.y) / S.tf.k; let best = null, far = Infinity;
  for (const [id, b] of S.boxes) if (b.kind === 'type') { const d = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)); if (d < far) { far = d; best = { id, b }; } }
  return best;
}
async function go(n) {
  const S = H.S; if (!S.model) return;
  H.said('go', n);
  if (n < 0) return Business.show(); if (Business.on) return Business.go(n); if (n === 0) return rise();
  if (n === 1) { // all the parts with their classes when they can be read together, else the part in front of the eyes
    const all = H.frameFor({ x: 0, y: 0, w: S.bounds.w, h: S.bounds.h }, H.pad(), PARTS * .97); if (all.k > .3 && !S.sel.type && !(L.on && !S.dom.cards.size)) return fly(all);
  }
  let f = focus();
  if (L.on) { // from the system: into the part with the change, or the one that everybody talks to
    const deg = u => L.edges.reduce((a, e) => a + (e.s === u.id || e.t === u.id ? 1 : 0), 0), u = S.sel.type && L.byId.get(L.of.get(S.sel.type)) || [...L.units].sort((a, b) => b.changed.length - a.changed.length || !!place(b) - !!place(a) || !!a.test - !!b.test || deg(b) - deg(a))[0];
    if (u) await unfold(u); if (!u || !place(u)) { drop(); return H.fit(); }
    const pick = u.types.filter(t => S.boxes.has(t.id)).sort((a, b) => !!b.status - !!a.status || (S.ix.in.get(b.id) || []).length - (S.ix.in.get(a.id) || []).length)[0]; if (pick) f = { id: pick.id, b: S.boxes.get(pick.id) };
  }
  if (!f) { drop(); return H.fit(); }
  const pad = { left: 40, right: 40, top: 54, bottom: 74 }, port = H.port();
  if (n === 1) { const home = S.boxes.get(L.of.get(f.id)) || S.boxes.get(S.ix.types.get(f.id).module) || f.b, to = H.frameFor(home, pad, PARTS * .95); if (to.k < .3) { to.k = .32; to.x = port.width / 2 - (f.b.x + f.b.w / 2) * to.k; to.y = port.height / 2 - (f.b.y + f.b.h / 2) * to.k; } return fly(to); }
  const k = n === 2 ? 1 : 2.5, row = S.sel.member && S.dom.rows.get(S.sel.member), y = row && row.offsetTop ? f.b.y + row.offsetTop : f.b.y + Math.min(f.b.h / 2, port.height * .42 / k);
  return fly({ k, x: port.width / 2 - (f.b.x + f.b.w / 2) * k, y: port.height / 2 - y * k });
}
/* repository › part › class › member: where the camera stands, and the way back up */
function path() {
  const box = L.el.crumbs, S = H.S; if (!box || !S.model || H.embed) return;
  const now = level(), from = Business.back(), items = now < 0 ? Business.crumbs() : [['up', S.model.meta.repo, '']];
  if (now > 0) {
    const f = focus(), t = f && S.ix.types.get(f.id), in1 = f && (() => { const p = H.port(), x = (p.width / 2 - S.tf.x) / S.tf.k, y = (p.height / 2 - S.tf.y) / S.tf.k; return S.sel.type || x >= f.b.x - 160 && x <= f.b.x + f.b.w + 160 && y >= f.b.y - 160 && y <= f.b.y + f.b.h + 160; })();
    const m = t && S.ix.modules.get(t.module), whole = m && S.boxes.get(m.id), alone = whole && (whole.w * S.tf.k > H.port().width * .45 || whole.h * S.tf.k > H.port().height * .6 || S.sel.type);
    const u = t && L.byId.get(L.of.get(t.id)), part = u && u.home && (S.partial.has(m.id) || L.units.every(x => x.home)) ? ['u', u.name, u.id] : m && ['m', m.name, m.id];
    if (m && alone) items.push(part);
    if (t && in1 && (now >= 2 || S.sel.type) && (alone || S.sel.type)) items.push(['t', H.nameOf(t.id), t.id]);
    const mem = S.sel.member && S.ix.members.get(S.sel.member); if (mem && t && mem.t === t.id) items.push(['x', H.short(mem.name, 34), mem.id]);
  }
  const html = items.map(([k, name, id], i) => `<button type="button" data-c="${k}" data-id="${H.esc(id)}"${i === items.length - 1 ? ' aria-current="true"' : ''}>${H.esc(name)}</button>`).join('<i aria-hidden="true">›</i>') + (from && now > 0 ? `<button type="button" class="from" data-c="b" data-id="">${H.esc(tr('Back to: {0}', H.short(from.name, 40)))}</button>` : '');
  if (box._html !== html) { box._html = html; box.innerHTML = html; }
}
/* near enough, a row opens and shows the lines of the code that say the most; only for the cards on the screen */
function peek() {
  const S = H.S; if (level() !== 3) return;
  const port = H.port();
  for (const [id, b] of S.boxes) {
    if (b.kind !== 'type' || b.peeked) continue;
    const x = b.x * S.tf.k + S.tf.x, y = b.y * S.tf.k + S.tf.y; if (x > port.width || y > port.height || x + b.w * S.tf.k < 0 || y + b.h * S.tf.k < 0) continue;
    b.peeked = true;
    for (const m of (b.size && b.size.rows) || []) {
      const row = S.dom.rows.get(m.id); if (!row || m.kind === 'property' || m.kind === 'field' || m.kind === 'enum') continue;
      const lines = H.lines(m, 2); if (!lines.length) continue;
      const p = document.createElement('span'); p.className = 'peek'; p.innerHTML = lines.map(l => `<span${l.st ? ` class="${l.st}"` : ''}>${l.html}</span>`).join(''); row.appendChild(p); row.classList.add('peeks');
    }
  }
}
function wheel(from) {
  if (Business.on) return Business.wheel(from);
  // further in than a poster can go is the part itself; further out than the whole map is the system
  if (L.on) { if (from.in && L.tf.k > Math.max(L.fitK * 1.55, L.fitK + .32)) { const x = (from.x - L.tf.x) / L.tf.k, y = (from.y - L.tf.y) / L.tf.k, u = L.units.map(v => [v, L.box.get(v.id)]).map(([v, b]) => [v, Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h))]).sort((a, b) => a[1] - b[1])[0]; if (u && u[1] < 90) { dive(u[0].id); return true; } } if (!from.in && Business.has && L.tf.k < L.fitK * .62) { Business.show(); return true; } return false; }
  if (!from.in && L.units.length > 1 && !H.busyMap() && H.S.bounds) { const port = H.port(), all = Math.min(port.width / H.S.bounds.w, port.height / H.S.bounds.h); if (H.S.tf.k < Math.min(all * .72, PARTS * .8)) { rise(); return true; } }
  return false;
}
function key(ev) {
  if (ev.key === '0' && Business.can) { go(-1); return true; }
  if (ev.key >= '1' && ev.key <= '4' && !(ev.key === '1' && L.units.length < 2)) { go(+ev.key - 1); return true; }
  if (ev.key === 'Backspace') { up(); return true; }
  return false;
}
/* one step out */
function up() { const n = level(); if (n === 0 && Business.has) Business.show(); if (n <= 0) { if (n < 0) Business.fit(); return; } const list = [...L.el.crumbs.querySelectorAll('button')], to = list[list.length - 2]; if (to && n > 1) to.click(); else go(L.units.length > 1 ? n - 1 : Math.max(1, n - 1)); }
function mount(host) {
  H = host; const E = L.el; E.world = document.querySelector('#world'); E.sys = document.querySelector('#sys'); E.crumbs = document.querySelector('#crumbs'); E.lift = document.querySelector('#lift');
  E.lift.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) go(+b.dataset.level); });
  E.crumbs.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return; const { c, id } = b.dataset, S = H.S;
    if (c === 'b') Business.show(); else if (c === 'ba') Business.goArea(id); else if (c === 'bc') Business.goCase(id); else if (c === 'up') { if (Business.on) { rise(); return; } H.said('go', 0); H.clear(); if (L.units.length > 1) rise(); else H.fit(); } else if (c === 'u') { H.clear(); dive(id); } else if (c === 'm') { H.clear(); const r = S.boxes.get(id); if (r) fly(H.frameFor(r, { left: 40, right: 40, top: 54, bottom: 74 }, 1)); } else if (c === 't') { H.select(id); H.center(id); } else H.center(S.sel.type);
  });
  words(); Words.changed(() => { words(); if (H.S.model && L.units.length > 1) { for (const u of L.units) u.say = said(u); draw(); } mark(); });
  if (H.embed) { E.lift.hidden = true; E.crumbs.hidden = true; }
}
function words() {
  L.el.lift.innerHTML = '<i class="lift-pin" aria-hidden="true"></i>' + NAMES.map(([n, tip], i) => `<button type="button" data-level="${i - 1}" aria-pressed="false" title="${H.esc(tr(tip))} (${i})">${H.esc(tr(n))}</button>`).join('');
}
return { mount, build, fly, rise, dive, drop, go, hide, land, asWorld, asSystem, parts: () => L.units.map(u => ({ id: u.id, name: u.name, has: u.types.slice(0, 14).map(t => H.nameOf(t.id)).join(', ') })), said: () => { if (L.units.length > 1) { for (const u of L.units) u.say = said(u); draw(); } }, up, key, wheel, moved, mark, route, at, apply, bigName, pieces, place, fitSystem, draw: () => L.units.length > 1 && draw(), PARTS, CODE, FAR, NEAR,
  get on() { return L.on; }, get level() { return level(); }, get tf() { return L.tf; }, get many() { return L.units.length > 1; }, get state() { return L; }, unitOf: tid => L.of.get(tid), rect: uid => L.box.get(uid), card: uid => L.cards.get(uid),
  open: () => { L.on = true; const to = fitTf(); L.fitK = to.k; L.tf = to; land(true); apply(); }, requests: list => { L.requests = list || []; } };
})();
