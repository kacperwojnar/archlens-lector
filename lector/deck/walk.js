/* The walk: real code, a drawing that is arranged freely, or both side by side, taken apart one step at a time.

   A matter with several parts is not understood at one look. So nothing stands there before it is spoken of: every step brings one new
   thing, shows it in the drawing and in the lines of code that it is about, and keeps what was there before in the background. What
   somebody may want to know beyond that waits behind a click ("more").

     { code:  { lang, at, lines: [] },
       scene: { items: [{ id, k, n, t, f: an engraving, rows, cells, at: [column, row], size: [w, h], tone }], links: [{ id, from, to, t, tone }] },
       steps: [{ h, say, show, hide, on, set, lines: [first, last], note, more }] }

   The first half of this file is plain data and is tested without a browser; the second half draws it. It is copied into
   lector/index.html by lector/sync_press.py. */
const Walk = (() => {
  const S = (x, n) => typeof x === 'string' || typeof x === 'number' && Number.isFinite(x) ? String(x).trim().slice(0, n) : '', A = x => Array.isArray(x) ? x : [], int = x => Number.isInteger(+x) && x !== null && x !== '' ? +x : NaN;
  const KINDS = ['box', 'group', 'list', 'value', 'cells', 'bars', 'plot', 'note'], TONES = ['main', 'good', 'bad', 'quiet'], tone = x => TONES.includes(x) ? x : '';
  const COLS = 6, ROWS = 6, MOST = { items: 18, links: 18, steps: 12, lines: 34, cells: 400 };

  /* ---------- what a model wrote, made safe to draw ---------- */
  function codeOf(c) {
    if (!c || typeof c !== 'object') return null; const text = typeof c.text === 'string' ? c.text : A(c.lines).map(l => typeof l === 'string' ? l : '').join('\n'); // what was saved has its lines already
    const lines = text.replace(/\r/g, '').replace(/\t/g, '    ').replace(/^(?:[ ]*\n)+|\s+$/g, '').split('\n').slice(0, MOST.lines).map(l => l.replace(/\s+$/, '').slice(0, 120));
    return lines.some(Boolean) ? { lang: S(c.lang, 16), at: S(c.at, 120), lines } : null;
  }
  const rowsOf = x => A(x).map(r => r && typeof r === 'object' ? [S(r.n, 40), S(r.t, 60)].filter(Boolean).join(': ') : S(r, 90)).filter(Boolean).slice(0, 9);
  const barsOf = x => A(x).filter(r => r && S(r.l, 40) && r.v !== null && r.v !== '' && Number.isFinite(+r.v) && +r.v >= 0).slice(0, 7).map(r => ({ l: S(r.l, 40), v: +r.v, k: tone(r.k) }));
  const plotOf = x => A(x).filter(r => r && S(r.n, 40) && A(r.v).filter(v => v !== null && v !== '' && Number.isFinite(+v)).length > 1).slice(0, 7).map(r => ({ n: S(r.n, 40), v: A(r.v).slice(0, 24).map(v => v === null || v === '' || !Number.isFinite(+v) ? null : +v), k: tone(r.k) }));
  /* ---------- where things stand ----------
     Two things that are seen at the same time never lie on each other: the one that comes second goes to the nearest place that is free.
     Things that are never seen together may share a place, for one can take the place of the other. */
  function sights(items, steps) {
    const later = new Set(steps.flatMap(s => s.show)), seen = new Set(items.filter(x => !later.has(x.id)).map(x => x.id));
    return steps.map(s => { s.hide.forEach(x => seen.delete(x)); s.show.forEach(x => seen.add(x)); return new Set(seen); });
  }
  function settle(items, steps) {
    const see = sights(items, steps), when = new Map(items.map(x => [x.id, see.map((v, i) => v.has(x.id) ? i : -1).filter(i => i >= 0)])), taken = new Map();
    const cells = (c, r, w, h) => { const l = []; for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) l.push(x + ',' + y); return l; }, met = (p, q) => when.get(p).some(i => when.get(q).includes(i));
    const free = (id, c, r, w, h) => c >= 0 && r >= 0 && c + w <= COLS && r + h <= ROWS && cells(c, r, w, h).every(k => !(taken.get(k) || []).some(o => met(o, id)));
    for (const it of items) {
      if (it.k === 'group') continue;
      let [c, r] = it.at, [w, h] = it.size;
      const near = (w, h) => { const l = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (free(it.id, x, y, w, h)) l.push([Math.abs(x - c) + Math.abs(y - r) * 1.1, x, y]); return l.sort((p, q) => p[0] - q[0])[0]; };
      if (!free(it.id, c, r, w, h)) { const at = near(w, h) || near(w = 1, h = 1); if (!at) { it.lost = true; continue; } [, c, r] = at; }
      it.at = [c, r]; it.size = [w, h]; cells(c, r, w, h).forEach(k => taken.set(k, [...(taken.get(k) || []), it.id]));
    }
    return items.filter(x => !x.lost);
  }
  /* A step that takes away all that was there begins a new picture, and that one gets the whole room. Inside one picture nothing moves:
     it has the columns and the rows of everything that stands in it at any time */
  function acts(b) {
    if (!b.scene) return []; const own = b.scene.items.filter(x => x.k !== 'group'), see = sights(b.scene.items, b.steps).map(v => own.filter(x => v.has(x.id)));
    const out = []; see.forEach((v, i) => { const was = out[i - 1]; if (was && (!v.length || v.some(x => see[i - 1].includes(x)))) { v.forEach(x => was.has.add(x)); out.push(was); } else out.push({ has: new Set(v), from: i }); });
    [...new Set(out)].forEach(a => {
      const cols = new Set(), rows = new Set(); a.has.forEach(x => { for (let i = 0; i < x.size[0]; i++) cols.add(x.at[0] + i); for (let i = 0; i < x.size[1]; i++) rows.add(x.at[1] + i); });
      const C = [...cols].sort((p, q) => p - q), R = [...rows].sort((p, q) => p - q); a.cols = Math.max(1, C.length); a.rows = Math.max(1, R.length); a.place = new Map();
      const put = (list, from, n) => { const k = list.filter(v => v >= from && v < from + n); return k.length ? [list.indexOf(k[0]), k.length] : null; };
      b.scene.items.forEach(x => { if (x.k !== 'group' && !a.has.has(x)) return; const c = put(C, x.at[0], x.size[0]), r = put(R, x.at[1], x.size[1]); if (c && r) a.place.set(x.id, { at: [c[0], r[0]], size: [c[1], r[1]] }); });
    });
    return out.map((a, i) => ({ ...a, key: a.from, bare: !see[i].length }));
  }
  /* Things of one kind that are looked at one after another: the places of a table, the pairs of two loops. How each one stands is said by its
     number, counted from 0, or by a stretch of numbers ("4-9"); what nobody has said anything about lies there quietly */
  const HOW = ['on', 'good', 'bad', 'off'];
  function cellsOf(v) { const n = int(v); return Array.isArray(v) ? v.slice(0, MOST.cells).map(x => S(x, 8)) : n > 0 ? Array(Math.min(MOST.cells, n)).fill('') : []; }
  function howOf(v) {
    const o = {}; if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
    HOW.forEach(k => { const l = (Array.isArray(v[k]) ? v[k] : v[k] === undefined ? [] : [v[k]]).map(x => S(x, 12)).filter(x => /^\d+(\s*-\s*\d+)?$/.test(x)).slice(0, MOST.cells); if (l.length) o[k] = l; }); return o;
  }
  /* the state of every cell, for the drawing */
  function stand(n, how) {
    const out = Array(n).fill(''); [...HOW].reverse().forEach(k => A(how && how[k]).forEach(x => { const [a, z] = String(x).split('-').map(Number); for (let i = a; i <= Math.min(n - 1, z === undefined ? a : z); i++) out[i] = k; })); return out;
  }
  function itemOf(x) {
    const k = KINDS.includes(x.k) ? x.k : 'box', at = A(x.at), size = A(x.size), num = (v, lo, hi, or) => { const n = int(v); return Number.isNaN(n) ? or : Math.max(lo, Math.min(hi, n)); };
    const it = { id: S(x.id, 24), k, n: S(x.n, 48), t: S(x.t, 140), tone: tone(x.tone), f: k === 'box' ? S(x.f, 24) : '', at: [num(at[0], 0, COLS - 1, 0), num(at[1], 0, ROWS - 1, 0)], size: [num(size[0], 1, COLS, 1), num(size[1], 1, ROWS, 1)] };
    if (k === 'list') it.rows = rowsOf(x.rows); if (k === 'bars') { it.rows = barsOf(x.rows); it.u = S(x.u, 14); }
    if (k === 'cells') { it.cells = cellsOf(x.cells); it.cols = num(x.cols, 1, 40, Math.min(20, it.cells.length)); it.how = howOf(x.how || x); }
    if (k === 'plot') { it.rows = plotOf(x.rows); it.x = A(x.x).slice(0, 24).map(v => S(v, 12)); it.xn = S(x.xn, 30); it.top = +x.top > 0 && Number.isFinite(+x.top) ? +x.top : 0; }
    return it.id && (it.n || it.t) && !(k === 'cells' && it.cells.length < 2) && !(k === 'bars' && it.rows.length < 2) && !(k === 'plot' && !it.rows.length) ? it : null;
  }
  function sceneOf(s) {
    if (!s || typeof s !== 'object') return null; const ids = new Set();
    const items = A(s.items).filter(x => x && typeof x === 'object').slice(0, MOST.items).map(itemOf).filter(x => x && !ids.has(x.id) && ids.add(x.id)); if (!items.some(x => x.k !== 'group')) return null;
    const names = new Set(ids), links = A(s.links).filter(x => x && ids.has(S(x.from, 24)) && ids.has(S(x.to, 24)) && S(x.from, 24) !== S(x.to, 24)).slice(0, MOST.links).map((x, i) => { let id = S(x.id, 24); if (!id || names.has(id)) id = '~' + i; names.add(id); return { id, from: S(x.from, 24), to: S(x.to, 24), t: S(x.t, 40), tone: tone(x.tone) }; });
    return { items, links };
  }
  function clean(b) {
    const code = codeOf(b.code), scene = sceneOf(b.scene); if (!code && !scene) return null;
    const things = new Map(scene ? [...scene.items, ...scene.links].map(x => [x.id, x]) : []), ids = x => [...new Set(A(x).map(y => S(y, 24)).filter(y => things.has(y)))];
    const steps = A(b.steps).filter(x => x && typeof x === 'object' && (S(x.h, 130) || S(x.say, 900))).slice(0, MOST.steps).map(x => {
      const l = A(x.lines).map(int), n = code ? code.lines.length : 0, a = Math.min(l[0], l.length > 1 ? l[1] : l[0]), z = Math.max(l[0], l.length > 1 ? l[1] : l[0]), set = {};
      if (x.set && typeof x.set === 'object') for (const [k, v] of Object.entries(x.set)) { const it = things.get(k); if (!it) continue; if (it.k === 'cells') { const h = howOf(v), c = v && cellsOf(v.cells); if (c && c.length === it.cells.length) h.cells = c; if (v && typeof v === 'object') set[k] = h; } else if (it.k === 'list' && Array.isArray(v)) set[k] = rowsOf(v); else if (S(v, 140)) set[k] = S(v, 140); }
      return { h: S(x.h, 130) || S(x.say, 900).split(/(?<=[.!?…])\s/)[0].slice(0, 130), say: S(x.say, 900), show: ids(x.show), hide: ids(x.hide), on: ids(x.on), set, lines: a >= 1 && a <= n ? [a, Math.min(z, n)] : null, note: S(x.note, 110), more: S(x.more, 900) };
    });
    if (!steps.length) return null;
    if (scene) {
      const n = scene.items.length; scene.items = settle(scene.items, steps);
      if (scene.items.length < n) { const left = new Set(scene.items.map(x => x.id)); scene.links = scene.links.filter(l => left.has(l.from) && left.has(l.to)); scene.links.forEach(l => left.add(l.id)); steps.forEach(s => { for (const k of ['show', 'hide', 'on']) s[k] = s[k].filter(x => left.has(x)); Object.keys(s.set).forEach(x => { if (!left.has(x)) delete s.set[x]; }); }); }
    }
    return { code, scene, steps };
  }

  /* ---------- what is seen at a step ---------- */
  /* the step in which each line of the code is first spoken of. A line that nobody speaks of comes with the one before it */
  function born(b) {
    if (!b.code) return []; const out = b.code.lines.map((_, i) => b.steps.findIndex(s => s.lines && i + 1 >= s.lines[0] && i + 1 <= s.lines[1]));
    if (out.every(x => x < 0)) return out.map(() => 0); const first = out.find(x => x >= 0);
    for (let i = 0, was = -1; i < out.length; i++) if (out[i] < 0) out[i] = was < 0 ? first : was; else was = out[i];
    return out;
  }
  function at(b, j) {
    const seen = new Set(), text = {}, now = b.steps[j]; let fresh = [], link = null;
    if (b.scene) {
      const later = new Set(b.steps.flatMap(s => s.show)), both = l => seen.has(l.from) && seen.has(l.to); b.scene.items.forEach(x => { if (!later.has(x.id)) seen.add(x.id); });
      const joins = first => b.scene.links.forEach(l => { if (!seen.has(l.id) && both(l) && !later.has(l.id)) { seen.add(l.id); if (first) fresh.push(l.id); } }); joins(false); let gone = new Set();
      for (let i = 0; i <= j; i++) { fresh = []; const s = b.steps[i]; s.hide.forEach(x => { seen.delete(x); gone.add(x); }); s.show.forEach(x => { if (!seen.has(x)) { seen.add(x); fresh.push(x); } gone.delete(x); }); joins(true); gone.forEach(x => seen.delete(x)); Object.assign(text, s.set); }
      link = new Set(b.scene.links.filter(l => !both(l)).map(l => l.id)); link.forEach(x => seen.delete(x));
    }
    const asked = now.on.concat(Object.keys(now.set)).filter(x => seen.has(x)), on = new Set(asked.length ? asked.concat(fresh) : fresh);
    return { seen, on, fresh: new Set(fresh), text, lines: now.lines, born: born(b).map(x => x <= j) };
  }
  const sentences = t => (t.match(/\S[\s\S]*?(?:[.!?…]+["”»)]*(?=\s|$)|$)\s*/g) || [t]).map(x => x.trim()).filter(Boolean);
  /* the steps as the stops of a walk through the deck, in the form in which a case that runs has them too */
  const frames = b => b.steps.map((s, j) => ({ c: '', j, first: !j, same: 0, s: { title: s.h, lines: sentences(s.say).map(t => ({ t, s: 0 })), say: s.say, more: s.more, q: '', at: '', by: '', when: '', code: '', guess: false, in: [], do: [] } }));

  /* the whole of it in Markdown: for the notes to keep, and for a model that is to write it again */
  const notes = b => [...(b.code ? ['```' + b.code.lang.toLowerCase().replace(/[^a-z0-9+#]/g, ''), ...b.code.lines, '```', ''] : []), ...(b.scene ? [...b.scene.items.filter(x => x.k !== 'note').map(x => `- ${x.n}${x.t ? ': ' + x.t : ''}${x.k === 'list' && x.rows.length ? ` [${x.rows.join(', ')}]` : ''}`), ...b.scene.links.map(l => { const n = id => b.scene.items.find(x => x.id === id).n; return `- ${n(l.from)} → ${n(l.to)}${l.t ? ': ' + l.t : ''}`; }), ''] : []), ...b.steps.flatMap((s, i) => [`${i + 1}. **${s.h}** ${s.say}`, ...(s.note ? [`   ${s.note}`] : []), ...(s.more ? [`   ${s.more}`] : [])])];

  /* ---------- code in its colours ---------- */
  const WORDS = new Set('abstract as async await base bool break case catch char class const continue decimal def default del delegate do double elif else enum event except export extends false finally float fn for foreach from func function get if implements import in init int interface internal is lambda let lock long match new None not null object of or override params pass private protected public raise readonly record ref return sealed select self set static string struct super switch this throw True False true try type typeof using var virtual void when where while with yield and SELECT FROM WHERE JOIN LEFT INNER ON GROUP ORDER BY INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE INDEX BEGIN COMMIT ROLLBACK AND OR NOT NULL AS LIMIT'.split(' '));
  function tokens(line, lang) {
    const hash = /^(?:py|python|sh|bash|shell|yaml|yml|toml|ruby|rb|docker|dockerfile|powershell|ps1?)$/i.test(lang || ''), sql = /sql/i.test(lang || ''), re = new RegExp(`(${hash ? '#.*' : sql ? '--.*' : '//.*|/\\*.*?(?:\\*/|$)'})|(\\$?@?"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)|(\\b\\d[\\d_.]*(?:[a-zA-Z]{1,2})?\\b)|([\\p{L}_][\\p{L}\\p{N}_]*)`, 'gu'), out = []; let i = 0, m;
    while ((m = re.exec(line))) { if (m.index > i) out.push(['', line.slice(i, m.index)]); const t = m[0]; out.push([m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : WORDS.has(t) ? 'k' : /^\p{Lu}[\p{L}\p{N}_]*[\p{Ll}]/u.test(t) ? 't' : line[m.index + t.length] === '(' ? 'f' : '', t]); i = m.index + t.length; }
    if (i < line.length) out.push(['', line.slice(i)]); return out;
  }

  /* ---------- the way of an arrow ----------
     f, t: the two boxes, as { x, y, w, h }. An arrow goes from edge to edge at right angles. Of all the ways there are, it takes the one that goes over no
     other box, does not lie on an arrow that is there already, and is short with few corners. off: how far two arrows between the same two things keep apart */
  const GAP = 5, sides = pts => pts.slice(1).map((p, i) => [pts[i], p]), meets = ([[ax, ay], [bx, by]], o, more = 0) => o.x - more < Math.max(ax, bx) && o.x + o.w + more > Math.min(ax, bx) && o.y - more < Math.max(ay, by) && o.y + o.h + more > Math.min(ay, by);
  const grown = ([a, b]) => [[Math.min(a[0], b[0]) - .5, Math.min(a[1], b[1]) - .5], [Math.max(a[0], b[0]) + .5, Math.max(a[1], b[1]) + .5]];
  function ways(f, t, off, others) {
    const out = [], mid = (a, n, c, m) => (Math.max(a, c) + Math.min(a + n, c + m)) / 2, shared = (a, n, c, m) => Math.min(a + n, c + m) - Math.max(a, c), row = shared(f.y, f.h, t.y, t.h) > 12, col = shared(f.x, f.w, t.x, t.w) > 12;
    const right = t.x + t.w / 2 > f.x + f.w / 2, down = t.y + t.h / 2 > f.y + f.h / 2, fx = f.x + f.w / 2 + off, fy = f.y + f.h / 2 + off / 2, tx = t.x + t.w / 2 + off, ty = t.y + t.h / 2 + off / 2;
    const x1 = right ? f.x + f.w + GAP : f.x - GAP, x2 = right ? t.x - GAP : t.x + t.w + GAP, y1 = down ? f.y + f.h + GAP : f.y - GAP, y2 = down ? t.y - GAP : t.y + t.h + GAP, part = [0, -.25, .25];
    if (row && !col) part.forEach(k => { const y = mid(f.y, f.h, t.y, t.h) + off + k * shared(f.y, f.h, t.y, t.h); out.push([[x1, y], [x2, y]]); });
    if (col) part.forEach(k => { const x = mid(f.x, f.w, t.x, t.w) + off + k * shared(f.x, f.w, t.x, t.w); out.push([[x, y1], [x, y2]]); });
    /* neither beside nor below: out at the side and in from above or below, or the other way round */
    if (!row && !col) part.forEach(k => { out.push([[x1, fy + k * f.h], [tx, fy + k * f.h], [tx, y2]]); out.push([[fx + k * f.w, y1], [fx + k * f.w, ty], [x2, ty]]); });
    /* with a step in the room between the two */
    const between = (a, b) => [(a + b) / 2, a + (b - a) * .3, a + (b - a) * .7];
    part.forEach(k => part.forEach(m => {
      if (!col) between(x1, x2).concat(right ? [x1 + 14, x2 - 20] : [x1 - 14, x2 + 20]).forEach(g => out.push([[x1, fy + k * f.h], [g, fy + k * f.h], [g, ty + m * t.h], [x2, ty + m * t.h]]));
      if (!row) between(y1, y2).concat(down ? [y1 + 14, y2 - 20] : [y1 - 14, y2 + 20]).forEach(g => out.push([[fx + k * f.w, y1], [fx + k * f.w, g], [tx + m * t.w, g], [tx + m * t.w, y2]]));
    }));
    /* around everything that stands in the way */
    const all = [f, t, ...others], near = [f, t]; [near, all].forEach(l => {
      const e = Math.max(...l.map(o => o.x + o.w)) + 18, w = Math.min(...l.map(o => o.x)) - 18, s = Math.max(...l.map(o => o.y + o.h)) + 20, n = Math.min(...l.map(o => o.y)) - 20;
      out.push([[fx, f.y + f.h + GAP], [fx, s], [tx, s], [tx, t.y + t.h + GAP]], [[f.x + f.w + GAP, fy], [e, fy], [e, ty], [t.x + t.w + GAP, ty]], [[fx, f.y - GAP], [fx, n], [tx, n], [tx, t.y - GAP]], [[f.x - GAP, fy], [w, fy], [w, ty], [t.x - GAP, ty]]);
    });
    return out.map(pts => pts.filter((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) + Math.abs(p[1] - pts[i - 1][1]) > 1)).filter(pts => pts.length > 1);
  }
  const outside = (x, y, W, H) => x < -22 || y < -22 || x > W + 22 || y > H + 22;
  function way(f, t, { off = 0, others = [], past = [], W = 1e6, H = 1e6 } = {}) {
    let best = null, least = Infinity; const was = past.flatMap(o => sides(o.pts).map(s => ({ s, kin: o.kin }))), flat = ([a, b]) => Math.abs(a[1] - b[1]) < 1;
    ways(f, t, off, others).forEach((pts, i) => {
      let cost = i * .2 + (pts.length - 2) * 22; const l = sides(pts), [a, b] = l[l.length - 1]; if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 13) cost += 80; if (pts.some(([x, y]) => outside(x, y, W, H))) cost += 700;
      l.forEach(s => {
        const g = grown(s); cost += (Math.abs(s[0][0] - s[1][0]) + Math.abs(s[0][1] - s[1][1])) * .15; others.forEach(o => { if (meets(g, o, 3)) cost += 1000; }); [f, t].forEach(o => { if (meets(g, o, -1)) cost += 600; });
        was.forEach(o => { const h = flat(s), [p, q] = grown(o.s); if (h !== flat(o.s)) { if (meets(g, { x: p[0], y: p[1], w: q[0] - p[0], h: q[1] - p[1] })) cost += o.kin ? 6 : 45; return; } const k = h ? 0 : 1; if (Math.abs(s[0][1 - k] - o.s[0][1 - k]) < 9 && Math.min(g[1][k], q[k]) - Math.max(g[0][k], p[k]) > 8) cost += o.kin ? 24 : 420; });
      });
      if (cost < least) { least = cost; best = pts; }
    });
    return best;
  }
  /* the line itself, round at its corners */
  function drawn(pts) {
    let d = `M${pts[0].join(' ')}`; const to = ([ax, ay], [bx, by], r) => { const n = Math.hypot(bx - ax, by - ay) || 1; return [ax + (bx - ax) / n * r, ay + (by - ay) / n * r]; }, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    pts.slice(1, -1).forEach((c, i) => { const r = Math.min(12, far(pts[i], c) / 2, far(c, pts[i + 2]) / 2); d += `L${to(c, pts[i], r).join(' ')}Q${c.join(' ')} ${to(c, pts[i + 2], r).join(' ')}`; }); return d + `L${pts[pts.length - 1].join(' ')}`;
  }
  /* Where the words of an arrow stand: over it, under it, beside it or on it, wherever they cover no box, no other words and no other arrow.
     size: how large they are on one line, and which share of it the longest word takes */
  function spot(pts, size, { boxes = [], put = [], lines = [], W = 1e6, H = 1e6 } = {}) {
    let best = null, least = Infinity; const l = sides(pts), long = s => Math.abs(s[0][0] - s[1][0]) + Math.abs(s[0][1] - s[1][1]), most = Math.max(...l.map(long)), whole = l.length === 1, word = Math.min(size.w, size.word * size.w + 8);
    const shares = (a, o) => Math.max(0, Math.min(a.x + a.w, o.x + o.w) - Math.max(a.x, o.x)) * Math.max(0, Math.min(a.y + a.h, o.y + o.h) - Math.max(a.y, o.y)) / (a.w * a.h || 1);
    const tryAt = (how, x, y, max, less) => {
      const w = Math.min(size.w, Math.max(max, word)), rows = size.w <= w + 1 ? 1 : Math.ceil(size.w / w * 1.12), h = size.h * rows, box = { x: how === 'beside' ? x + 10 : how === 'before' ? x - 10 - w : x - w / 2, y: how === 'over' ? y - 6 - h : how === 'under' ? y + 6 : y - h / 2, w, h };
      let cost = less + (rows - 1) * 5 + (max < word ? 60 : 0); if (outside(box.x, box.y, W, H) || outside(box.x + w, box.y + h, W, H)) cost += 300; [...boxes, ...put].forEach(o => { const k = shares(box, o); if (k > .01) cost += 110 + 500 * k; });
      [...lines.flatMap(sides), ...(how ? l : [])].forEach(s => { if (meets(grown(s), box)) cost += 30; }); if (cost < least) { least = cost; best = { how, x, y, max: w, box }; }
    };
    l.forEach(s => {
      const [[ax, ay], [bx, by]] = s, n = long(s), x = (ax + bx) / 2, y = (ay + by) / 2, less = (most - n) * .08;
      if (Math.abs(ay - by) < 1) { const room = whole ? n + GAP * 2 - 4 : n - 10; tryAt('over', x, y, Math.min(260, room), less); tryAt('under', x, y, Math.min(260, room), less + 3); tryAt('', x, y, Math.min(170, n - 24), less + (whole ? 14 : 2)); }
      else [.5, .3, .7].forEach((k, i) => { const v = ay + (by - ay) * k; [260, 118, 76].forEach((m, j) => { tryAt('beside', x, v, m, less + i * 3 + j); tryAt('before', x, v, m, less + i * 3 + j + 4); }); tryAt('', x, v, 118, less + i * 3 + (n < size.h + 30 ? 40 : whole ? 14 : 2)); });
    });
    return best;
  }

  /* ---------- on the page ----------
     h: { el, codeIn, fig } of the page; fig gives the engraving of a thing, by which it is known again. s.go(j) shows a step, s.fs are its steps */
  const NS = 'http://www.w3.org/2000/svg';
  function draw(s, b, h) {
    const { el, codeIn } = h, box = el('div', 'wk' + (b.code ? ' has-code' : '') + (b.scene ? ' has-scene' : '')), parts = new Map(); let now = 0, set = null, pane = null, list = null, grid = null, svg = null, state = at(b, 0); s.append(box);
    if (b.scene) {
      const host = el('div', 'wk-scene'); grid = el('div', 'wk-grid'); if (b.scene.links.some(l => l.t && across(l))) grid.classList.add('says');
      /* the longest word in a box and at an arrow: a page may leave as much room as they need */
      const longest = l => Math.max(1, ...l.flatMap(t => String(t || '').split(/\s+/)).map(w => w.length)); grid.style.setProperty('--iw', longest(b.scene.items.flatMap(x => x.size[0] > 1 ? [] : [x.n, x.t]))); grid.style.setProperty('--lw', longest(b.scene.links.filter(l => l.t && across(l)).map(l => l.t)));
      [...b.scene.items].sort((x, y) => (y.k === 'group') - (x.k === 'group')).forEach(x => { const e = el('div', `wk-i k-${x.k} ${x.tone}`); e.dataset.id = x.id; grid.append(e); parts.set(x.id, { x, e, was: null }); });
      svg = document.createElementNS(NS, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('wk-links'); grid.append(svg); b.scene.links.forEach(l => { const g = document.createElementNS(NS, 'g'), p = document.createElementNS(NS, 'path'), tip = document.createElementNS(NS, 'path'), t = l.t ? codeIn(el('span', 'wk-t ' + l.tone), l.t) : null; g.setAttribute('class', l.tone); tip.setAttribute('class', 'tip'); g.append(p, tip); svg.append(g); if (t) grid.append(t); parts.set(l.id, { l, g, p, tip, t }); }); host.append(grid); box.append(host);
    }
    if (b.code) {
      pane = el('div', 'wk-code'); const head = el('p', 'wk-file'); head.append(el('b', '', b.code.at || b.code.lang), el('span', '', b.code.at ? b.code.lang : '')); list = el('ol'); pane.tabIndex = 0;
      b.code.lines.forEach((t, i) => { const li = el('li'), c = el('code'); tokens(t, b.code.lang).forEach(([k, x]) => c.append(k ? el('span', 'c-' + k, x) : x)); if (!t) c.append('\u00a0'); c.style.setProperty('--n', t.search(/\S|$/)); /* a long line goes on below itself, a little further in */ li.append(el('i', '', i + 1), c); list.append(li); }); pane.append(head, list); box.append(pane);
    }
    function across(l) { const f = b.scene.items.find(x => x.id === l.from), t = b.scene.items.find(x => x.id === l.to); return f.at[1] < t.at[1] + t.size[1] && t.at[1] < f.at[1] + f.size[1]; }
    /* the picture of this step: who stands in it, and how many columns and rows it has */
    const scenes = acts(b);
    function place() {
      const a = scenes[now]; box.classList.toggle('bare', a.bare); if (set === a.key) return; set = a.key; grid.style.setProperty('--c', a.cols); grid.style.setProperty('--r', a.rows);
      parts.forEach((p, id) => { if (!p.x) return; const at = a.place.get(id); p.e.hidden = !at; if (at) p.e.style.gridArea = `${at.at[1] + 1} / ${at.at[0] + 1} / span ${at.size[1]} / span ${at.size[0]}`; });
    }
    /* lines over one ruler. What goes beyond the top leaves the picture there, and each line has its name where it ends */
    function plot(x) {
      const o = el('div', 'wk-plot'), g = document.createElementNS(NS, 'svg'), n = Math.max(...x.rows.map(r => r.v.length)), top = x.top || Math.max(...x.rows.flatMap(r => r.v.filter(v => v !== null))) || 1, X = i => i / Math.max(1, n - 1) * 100, Y = v => 100 - v / top * 100;
      g.setAttribute('viewBox', '0 0 100 100'); g.setAttribute('preserveAspectRatio', 'none'); const area = el('div', 'wk-area'); area.append(g); o.append(el('span', 'wk-top', top.toLocaleString(h.lang)), area);
      x.rows.forEach(r => {
        const p = document.createElementNS(NS, 'polyline'), pts = []; let end = null;
        r.v.some((v, i) => { if (v === null) return false; if (v > top) { const was = pts[pts.length - 1]; if (was) { const k = (was[1]) / (was[1] - Y(v)); pts.push([was[0] + (X(i) - was[0]) * k, 0]); } end = pts[pts.length - 1]; return true; } pts.push([X(i), Y(v)]); return false; });
        p.setAttribute('points', pts.map(q => q.join(',')).join(' ')); p.setAttribute('class', r.k || 'plain'); g.append(p); end = end || pts[pts.length - 1]; if (!end) return;
        const t = codeIn(el('span', 'wk-end ' + (r.k || 'plain')), r.n); t.style.left = end[0] + '%'; t.style.top = end[1] + '%'; t.dataset.y = end[1]; t.dataset.x = end[0]; area.append(t);
      });
      const f = el('div', 'wk-x'); x.x.forEach((v, i) => { if (!v) return; const e = el('span', '', v); e.style.left = X(i) + '%'; f.append(e); }); o.append(f); if (x.xn) o.append(codeIn(el('p', 'wk-xn'), x.xn)); return o;
    }
    /* names at the ends of lines keep apart: the lower one goes further down, or all of them up when the bottom is reached */
    function names() {
      grid.querySelectorAll('.wk-area').forEach(a => {
        const H = a.clientHeight, W = a.clientWidth, l = [...a.querySelectorAll('.wk-end')].map(e => ({ e, x: +e.dataset.x / 100 * W, y: +e.dataset.y / 100 * H, w: e.offsetWidth })).sort((p, q) => p.y - q.y); if (!H) return;
        l.forEach((p, i) => { const over = l.slice(0, i).filter(q => q.x < p.x + p.w && p.x < q.x + q.w); p.y = Math.max(p.y, ...over.map(q => q.y + 19)); });
        for (let i = l.length - 1, low = H; i >= 0; i--) { if (l[i].y > low) l[i].y = low; if (l[i].x > W * .8) low = l[i].y - 19; } l.forEach(p => { p.e.style.top = p.y + 'px'; });
      });
    }
    /* what one thing of the drawing holds; written again only when that has changed */
    function fill(p) {
      const { x, e } = p, v = state.text[x.id], key = JSON.stringify(v === undefined ? '' : v); if (p.was === key) return; const changed = p.was !== null; p.was = key; e.replaceChildren(); const said = typeof v === 'string' ? v : x.t, art = x.f && h.fig ? h.fig(x.f) : null; if (art) { e.classList.add('has-fig'); e.append(art); }
      if (x.n) e.append(codeIn(el(x.k === 'value' ? 'i' : 'b'), x.n)); if (x.k === 'value') e.append(codeIn(el('strong'), said || '?')); else if (said) e.append(codeIn(el('span'), said));
      if (x.k === 'list') { const o = el('ol'); (Array.isArray(v) ? v : x.rows).forEach(r => o.append(codeIn(el('li'), r))); e.append(o); }
      if (x.k === 'cells') {
        const o = el('div', 'wk-cells' + (x.cells.every(c => !c) ? ' bare' : '') + (x.cells.length > 120 ? ' many' : '')), now = v && v.cells || x.cells; o.style.setProperty('--cc', Math.min(x.cols, x.cells.length));
        stand(now.length, v || x.how).forEach((k, i) => o.append(el('i', k, now[i]))); e.append(o);
      }
      if (x.k === 'plot') e.append(plot(x));
      if (x.k === 'bars') { const top = Math.max(...x.rows.map(r => r.v)) || 1; x.rows.forEach(r => { const q = el('div', 'wk-bar ' + r.k), i = el('i'); i.style.width = Math.max(1.5, r.v / top * 100) + '%'; q.append(el('span', '', r.l), i, el('em', '', r.v.toLocaleString(h.lang) + (x.u ? '\u00a0' + x.u : ''))); e.append(q); }); }
      if (changed && !h.still) { e.classList.remove('turn'); void e.offsetWidth; e.classList.add('turn'); }
    }
    let pale = new Set(); // what comes later and is there already, see ahead()
    const rect = id => { const { e } = parts.get(id); return { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }; };
    /* Each arrow takes the way on which it crosses nothing, see ways(); its words stand where they cover nothing, see spots() */
    function lay() {
      if (!grid || !grid.clientWidth) return; names(); const W = grid.clientWidth, H = grid.scrollHeight, there = id => state.seen.has(id) || pale.has(id); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
      const links = b.scene.links.filter(l => there(l.id)), boxes = [...parts.values()].filter(p => p.x && p.x.k !== 'group' && there(p.x.id)).map(p => ({ id: p.x.id, ...rect(p.x.id) })), done = [], size = new Map(), put = [];
      links.forEach(l => { const { t } = parts.get(l.id); if (t) { t.style.left = t.style.top = '0'; t.style.maxWidth = 'none'; t.classList.remove('over', 'under', 'beside', 'before'); } });
      /* a little more, for the words get bolder when they are spoken of */
      links.forEach(l => { const { t } = parts.get(l.id); if (t) size.set(l.id, { w: t.offsetWidth * 1.05 + 2, h: t.offsetHeight, word: Math.max(...l.t.split(/\s+/).map(x => x.length)) / l.t.length }); });
      links.forEach(l => {
        const twins = b.scene.links.filter(o => o.from === l.from && o.to === l.to || o.from === l.to && o.to === l.from), off = twins.length > 1 ? (twins.indexOf(l) - (twins.length - 1) / 2) * 30 : 0;
        done.push({ l, pts: way(rect(l.from), rect(l.to), { off, others: boxes.filter(o => o.id !== l.from && o.id !== l.to), past: done.map(o => ({ pts: o.pts, kin: o.l.from === l.from || o.l.to === l.to })), W, H }) });
      });
      done.forEach(({ l, pts }) => {
        const q = parts.get(l.id), n = pts.length, [ex, ey] = pts[n - 1], [bx, by] = pts[n - 2]; q.p.setAttribute('d', drawn(pts)); q.tip.setAttribute('d', 'M0 0L-11 -5.5L-11 5.5Z'); q.tip.setAttribute('transform', `translate(${ex} ${ey}) rotate(${Math.atan2(ey - by, ex - bx) * 180 / Math.PI})`); if (!q.t) return;
        const c = spot(pts, size.get(l.id), { boxes, put, lines: done.filter(o => o.l !== l).map(o => o.pts), W, H }); put.push(c.box); if (c.how) q.t.classList.add(c.how); q.t.style.left = c.x + 'px'; q.t.style.top = c.y + 'px'; q.t.style.maxWidth = Math.ceil(c.max) + 'px';
      });
    }
    function show(j, move) {
      now = Math.max(0, Math.min(b.steps.length - 1, j)); state = at(b, now); if (grid) { place(); box.classList.toggle('early', state.born.length > 0 && !state.born.some(Boolean)); } const st = b.steps[now], look = (e, id) => { const seen = state.seen.has(id); e.classList.toggle('out', !seen); e.classList.toggle('on', seen && state.on.has(id)); e.classList.toggle('faint', seen && state.on.size > 0 && !state.on.has(id)); e.classList.toggle('new', !!move && !h.still && state.fresh.has(id)); };
      parts.forEach((p, id) => { if (p.x) { fill(p); look(p.e, id); } else { look(p.g, id); if (p.t) look(p.t, id); } });
      /* a frame stays as it is while something inside it is spoken of */
      if (b.scene) b.scene.items.filter(x => x.k === 'group').forEach(x => { const { e } = parts.get(x.id), over = y => y.k !== 'group' && state.seen.has(y.id) && y.at[0] < x.at[0] + x.size[0] && x.at[0] < y.at[0] + y.size[0] && y.at[1] < x.at[1] + x.size[1] && x.at[1] < y.at[1] + y.size[1]; e.classList.remove('faint'); if (!b.scene.items.some(over)) e.classList.add('out'); }); // a frame with nothing in it is no frame
      lay();
      if (!list) return; const [a, z] = st.lines || [0, 0]; list.querySelectorAll('.wk-note').forEach(e => e.remove()); const rows = [...list.children]; rows.forEach((li, i) => { const on = i + 1 >= a && i + 1 <= z; li.classList.toggle('out', !state.born[i]); li.classList.toggle('on', on); li.classList.toggle('faint', a > 0 && !on); });
      if (a && st.note) rows[z - 1].after(codeIn(el('li', 'wk-note'), st.note));
      if (a) { const top = rows[a - 1].offsetTop - 40, low = rows[z - 1].offsetTop + rows[z - 1].offsetHeight + 40; if (top < pane.scrollTop || low > pane.scrollTop + pane.clientHeight) pane.scrollTo({ top: Math.max(0, Math.min(top, low - pane.clientHeight / 2)), behavior: move && !h.still ? 'smooth' : 'auto' }); } else pane.scrollTop = 0;
    }
    /* all of it at once, as it stands at the end: each thing has the number of the step that speaks of it first */
    function whole(from) {
      pale = new Set(); box.querySelectorAll('.later').forEach(e => e.classList.remove('later')); show(from === undefined ? b.steps.length - 1 : from, false); box.classList.add('whole'); if (!grid) return;
      const first = new Map(); b.steps.forEach((st, i) => { const l = [...st.show, ...st.on].filter(id => parts.has(id)); (l.length ? l : Object.keys(st.set)).forEach(id => { if (!first.has(id)) first.set(id, i); }); });
      parts.forEach((p, id) => { if (!p.x || !first.has(id) || b.steps.length < 2 || p.e.querySelector('.wk-no')) return; const no = el('u', 'wk-no', first.get(id) + 1); no.dataset.j = first.get(id); p.e.append(no); });
    }
    /* one step, with what comes later already in its place, pale: nobody has to look at an empty sheet and wait */
    function ahead(j, move) {
      box.classList.remove('whole'); show(j, move); if (!grid) return;
      const over = (x, y) => y.k !== 'group' && x.k !== 'group' && x.at[0] < y.at[0] + y.size[0] && y.at[0] < x.at[0] + x.size[0] && x.at[1] < y.at[1] + y.size[1] && y.at[1] < x.at[1] + x.size[1], there = b.scene.items.filter(x => state.seen.has(x.id));
      pale = new Set(); for (let i = now + 1; i < b.steps.length; i++) { const { seen } = at(b, i); b.scene.items.forEach(x => { if (seen.has(x.id) && !there.includes(x) && !there.some(y => over(x, y))) { there.push(x); pale.add(x.id); } }); }
      const is = id => pale.has(id) || state.seen.has(id); b.scene.links.forEach(l => { if (!state.seen.has(l.id) && is(l.from) && is(l.to)) pale.add(l.id); });
      parts.forEach((p, id) => (p.x ? [p.e] : [p.g, p.t]).forEach(e => { if (e) e.classList.toggle('later', pale.has(id)); })); lay();
    }
    s.whole = whole; s.ahead = ahead; s.fs = frames(b); s.go = (j, move) => { box.classList.remove('whole'); pale = new Set(); box.querySelectorAll('.later').forEach(e => e.classList.remove('later')); show(j, move !== false); }; show(0, false); if (grid && window.ResizeObserver) new ResizeObserver(() => lay()).observe(grid);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (s.isConnected) lay(); });
  }
  return { clean, at, acts, born, frames, notes, tokens, way, spot, draw, stand, KINDS };
})();
