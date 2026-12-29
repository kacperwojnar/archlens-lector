/* mind: everything that was explained, as one map of thoughts that a person can walk through.
   A thought keeps the place it was given, because the place is what brings it back: a new one looks for free room near the
   one it grew from and never pushes another away. Solid threads say what grew from what. Dotted threads join thoughts that
   share something in different branches, and say what it is. A dashed slip is a question nobody has followed yet.
   Works in archlens and in Lector, which takes it from here when its page is built (npm run build in lector/web after an edit). */
const Mind = (() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const SIZE = { root: [344, 176], card: [292, 190], hub: [250, 104], ghost: [216, 86] };
  /* room between two cards: enough for the slip that says what joins them, and for two countries not to touch */
  const GAP = [104, 62], TIGHT = [30, 26];
  /* the first thoughts stand round the centre like hours on a clock: upper right first, then on with the hands */
  const CLOCK = [-32, 24, 90, 156, 212, 270, -4, 184, 60, 120, 302, 238];
  const size = n => SIZE[n.ghost ? 'ghost' : n.parent == null ? 'root' : n.hub ? 'hub' : 'card'];
  /* the marks that a model puts around code are no words of a card */
  const unticked = n => ['title', 'kick', 'via', 'how'].some(k => typeof n[k] === 'string' && n[k].includes('`')) ? { ...n, ...Object.fromEntries(['title', 'kick', 'via', 'how'].filter(k => typeof n[k] === 'string').map(k => [k, n[k].replace(/`/g, '')])) } : n;
  const near = (a, b, g, v = g) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + v && b.y < a.y + a.h + v;
  /* does the straight way from p to q lead across the rectangle */
  function cuts(p, q, r) {
    let a = 0, b = 1; const dx = q.x - p.x, dy = q.y - p.y;
    for (const [d, m] of [[-dx, p.x - r.x], [dx, r.x + r.w - p.x], [-dy, p.y - r.y], [dy, r.y + r.h - p.y]]) {
      if (!d) { if (m < 0) return false; continue; }
      const t = m / d; if (d < 0) { if (t > b) return false; if (t > a) a = t; } else { if (t < a) return false; if (t < b) b = t; }
    }
    return a < b;
  }
  /* Where every thought lies. nodes come in the order they were made, parents first. known holds places given before:
     they are kept as they are. The answer depends on nothing else, so the same thoughts always lie in the same places. */
  function layout(nodes, known = {}) {
    const at = {}, put = [], by = new Map(nodes.map(n => [n.id, n])), root = nodes.find(n => n.parent == null) || nodes[0], hour = {}; let hours = 0;
    const rect = (n, p) => { const [w, h] = size(n); return { id: n.id, x: p.x - w / 2, y: p.y - h / 2, w, h }; };
    const lay = (n, p) => { at[n.id] = { x: Math.round(p.x), y: Math.round(p.y) }; put.push(rect(n, at[n.id])); };
    for (const n of nodes) if (root && n.parent === root.id && !n.ghost) hour[n.id] = hours++;
    for (const n of nodes) if (known[n.id] && isFinite(known[n.id].x) && isFinite(known[n.id].y)) lay(n, known[n.id]);
    if (root && !at[root.id]) lay(root, { x: 0, y: 0 });
    const above = n => { let x = n, i = 0; while (x && i++ < 60) { const p = by.get(x.parent); if (!p || p === root) break; x = p; } return x; };
    const land = new Map(nodes.filter(n => n !== root && !n.ghost).map(n => [n.id, above(n).id])), mid = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    /* how often a country with this card in it would lie across a card of another country, or this card inside another country */
    const clash = (n, p, me) => {
      const mine = land.get(n.id); if (!mine) return 0; let c = 0; const own = put.filter(q => land.get(q.id) === mine), rest = put.filter(q => land.has(q.id) && land.get(q.id) !== mine);
      for (const a of own) for (const q of rest) if (cuts(mid(a), p, q)) c++;
      for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) if (land.get(rest[i].id) === land.get(rest[j].id) && cuts(mid(rest[i]), mid(rest[j]), me)) c++;
      return c;
    };
    const find = (n, from, angles, r0) => {
      let best = null; const [gx, gy] = n.ghost ? TIGHT : GAP;
      angles.forEach((deg, turn) => {
        const a = deg * Math.PI / 180, step = 26;
        for (let r = r0; r < r0 + 2600; r += step) {
          const p = { x: from.x + Math.cos(a) * r * 1.4, y: from.y + Math.sin(a) * r * .8 }, me = rect(n, p);
          if (put.some(q => near(me, q, gx, gy))) continue;
          const over = put.filter(q => q.id !== n.parent && cuts(from, p, q)).length, cost = r - r0 + turn * 34 + over * 280 + clash(n, p, me) * 340;
          if (!best || cost < best.cost) best = { cost, p };
          break;
        }
      });
      return best ? best.p : { x: from.x, y: from.y + r0 };
    };
    const left = nodes.filter(n => !at[n.id]), done = [...left.filter(n => !n.ghost), ...left.filter(n => n.ghost)];
    for (const n of done) {
      const up = by.get(n.parent), from = at[n.parent] || at[root.id];
      /* an answer grows where its question was, when there is room */
      if (n.near && !put.some(q => near(rect(n, n.near), q, 24))) { lay(n, n.near); continue; }
      if (!up || up === root) {
        const h = n.ghost ? hours++ : hour[n.id] ?? hours++, base = CLOCK[h % CLOCK.length];
        lay(n, find(n, from, n.ghost ? [base, base + 45, base - 45, base + 90, base - 90, base + 180] : [base, base + 14, base - 14], n.ghost ? 170 : 236)); continue;
      }
      const c = at[root.id], out = Math.atan2((from.y - c.y) / .8, (from.x - c.x) / 1.4) * 180 / Math.PI;
      lay(n, find(n, from, [0, 30, -30, 58, -58, 86, -86, 114, -114].map(d => out + d), n.ghost ? 120 : 150));
    }
    return at;
  }
  /* the shape that holds a group of cards: the hull of their corners, with a margin */
  function hull(rects, m) {
    const P = rects.flatMap(r => [[r.x - m, r.y - m], [r.x + r.w + m, r.y - m], [r.x + r.w + m, r.y + r.h + m], [r.x - m, r.y + r.h + m]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const side = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = L => { const H = []; for (const p of L) { while (H.length > 1 && side(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; };
    return half(P).concat(half(P.slice().reverse()));
  }
  /* the order of a walk: the centre, then branch after branch */
  function route(nodes) {
    const kids = {}, out = [], go = n => { if (!n.ghost) out.push(n); (kids[n.id] || []).forEach(go); };
    nodes.forEach(n => { if (n.parent != null) (kids[n.parent] = kids[n.parent] || []).push(n); });
    nodes.filter(n => n.parent == null).forEach(go); return out;
  }
  /* A card is found again by its picture, so no two cards share one while there is a choice. pick(n) names the pictures
     that would fit, the best first; whoever was here earlier keeps theirs */
  function own(nodes, pick) {
    const used = {};
    nodes.forEach(n => { if (n.ghost) return; const c = [...new Set([n.fig, ...(pick(n) || []), ...(typeof Press === 'object' && Press.fits ? Press.fits(n.title || '') : [])].filter(Boolean))], f = c.find(x => !used[x]) || c.sort((a, b) => used[a] - used[b])[0]; if (f) { n.fig = f; used[f] = (used[f] || 0) + 1; } });
    return nodes;
  }
  /* threads between branches that nobody had to write: the same real thing named in two thoughts. Each thing is followed
     from one thought to the next, so three thoughts give two threads. What is named nearly everywhere joins nothing. */
  function shared(nodes, things, told = [], max = 8) {
    const real = nodes.filter(n => !n.ghost), by = new Map(nodes.map(n => [n.id, n])), seen = new Map(), pair = (a, b) => [a, b].sort().join('|');
    const have = new Set(told.map(l => pair(l.a, l.b))); real.forEach(n => { if (n.parent != null) have.add(pair(n.id, n.parent)); });
    for (const n of real) for (const raw of things(n) || []) {
      const word = String(raw || '').trim(), key = word.toLowerCase().replace(/[\s_`'"()]+/g, ''); if (key.length < 3) continue;
      const s = seen.get(key) || { word, ids: [] }; if (!s.ids.includes(n.id)) s.ids.push(n.id); seen.set(key, s);
    }
    const out = [], many = Math.max(3, Math.ceil(real.length * .6));
    [...seen.values()].filter(s => s.ids.length > 1 && s.ids.length <= many).sort((a, b) => a.ids.length - b.ids.length || b.word.length - a.word.length).forEach(s => {
      for (let i = 1; i < s.ids.length && out.length < max; i++) {
        const a = s.ids[i - 1], b = s.ids[i], k = pair(a, b); if (have.has(k) || by.get(a).parent == null || by.get(b).parent == null) continue;
        have.add(k); out.push({ a, b, how: s.word, same: true });
      }
    });
    return out;
  }

  /* The dots between two thoughts: the shortest way along the threads. What joins two branches directly is worth more than going
     back through the centre, which joins everything and so says little. [{id, by: 'grew' | 'from' | 'link' | 'same', how}], the first without by */
  function dots(nodes, links, a, b) {
    const by = new Map(nodes.filter(n => !n.ghost).map(n => [n.id, n])), next = new Map([...by.keys()].map(id => [id, []])); if (!by.has(a) || !by.has(b)) return [];
    const root = id => by.get(id).parent == null, put = (p, q, cost, kind, how) => { if (next.has(p) && next.has(q)) next.get(p).push({ to: q, cost: cost + (root(p) || root(q) ? 1.5 : 0), by: kind, how: how || '' }); };
    by.forEach(n => { if (n.parent != null) { put(n.parent, n.id, 1, 'grew', n.via); put(n.id, n.parent, 1, 'from', n.via); } });
    links.forEach(l => { put(l.a, l.b, l.same ? 1.2 : .9, l.same ? 'same' : 'link', l.how); put(l.b, l.a, l.same ? 1.2 : .9, l.same ? 'same' : 'link', l.how); });
    const cost = new Map([[a, 0]]), came = new Map(), open = new Set([a]);
    while (open.size) {
      const at = [...open].reduce((x, y) => (cost.get(y) < cost.get(x) ? y : x)); open.delete(at); if (at === b) break;
      for (const e of next.get(at)) { const c = cost.get(at) + e.cost; if (c < (cost.get(e.to) ?? Infinity)) { cost.set(e.to, c); came.set(e.to, { from: at, e }); open.add(e.to); } }
    }
    if (!cost.has(b)) return []; const out = [];
    for (let id = b; ;) { const c = came.get(id); out.unshift(c && id !== a ? { id, by: c.e.by, how: c.e.how } : { id }); if (id === a || !c) return out; id = c.from; }
  }
  const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0142/g, 'l');

  const WORDS = {
    en: { walk: 'Walk the map', stop: 'Stop', fit: 'Show all of it', more: 'Closer', less: 'Further', tie: 'Connect', tieTo: 'Now pick the other thought', all: 'Map of thoughts', step: '{0} of {1}', ask: 'Question', next: 'Next', prev: 'Back', grew: 'How it grew', find: 'Find a thought', none: 'Nothing here', way: 'The way to…', wayTo: 'Now pick the thought to get to', dGrew: 'This grew from it', dFrom: 'It grew from this', dLink: 'What joins them: {0}', dSame: 'Both speak of {0}', dots: 'The whole way', save: 'Save as a picture', file: 'map-of-thoughts' },
    pl: { walk: 'Przejdź mapę', stop: 'Zatrzymaj', fit: 'Pokaż całość', more: 'Bliżej', less: 'Dalej', tie: 'Połącz', tieTo: 'Teraz wskaż drugą myśl', all: 'Mapa myśli', step: '{0} z {1}', ask: 'Pytanie', next: 'Dalej', prev: 'Wstecz', grew: 'Jak to rosło', find: 'Znajdź myśl', none: 'Nic takiego', way: 'Droga do…', wayTo: 'Teraz wskaż myśl, do której dojść', dGrew: 'Z tego wyrosło', dFrom: 'To wyrosło z tego', dLink: 'Łączy je: {0}', dSame: 'W obu jest {0}', dots: 'Cała droga', save: 'Zapisz jako obrazek', file: 'mapa-mysli' },
  };
  const css = `
.mind{--mi-ink:var(--ink,#1a1917);--mi-bg:var(--bg,#f7f4ed);--mi-sheet:var(--field,#fffdf7);--mi-mute:var(--mute,#67625a);--mi-red:var(--red,#b23a1a);--mi-td:var(--td,var(--serif,Georgia,serif));--mi-tc:var(--tc,var(--cas,Georgia,serif));--mi-tr:var(--tr,var(--text,system-ui,sans-serif));--mi-to:var(--ti,var(--mi-bg));
position:relative;overflow:hidden;touch-action:none;cursor:grab;outline:0;color:var(--mi-ink);font-family:var(--mi-tr);user-select:none;-webkit-user-select:none}
.mind.drag{cursor:grabbing}.mind.tying,.mind.tying *{cursor:crosshair}
.mi-world{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0;will-change:transform}
.mi-world>svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}
.mi-n{position:absolute;box-sizing:border-box}
.mi-card{position:absolute;inset:0;display:grid;grid-template-columns:74px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;gap:0 12px;width:100%;height:100%;margin:0;border:0;background:none;padding:13px 16px 10px 12px;text-align:left;color:inherit;font:inherit;cursor:pointer;border-radius:0}
.mi-card>svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.mi-card>*:not(svg){position:relative}
.mi-f{grid-area:1/1/3/2;width:74px;height:74px;align-self:start}
.mi-t{grid-area:1/2;font:400 20px/1.13 var(--mi-td);letter-spacing:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:break-word;hyphens:auto;padding-bottom:2px}
.mi-k{grid-area:2/2;font:400 13.5px/1.36 var(--mi-tr);margin-top:5px;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;align-self:start}
.mi-s{grid-area:3/1/4/3;display:flex;gap:7px;align-items:center;height:30px;margin-top:3px}
.mi-s .st{width:27px;height:27px;flex:none;opacity:.82}.mi-s .st:hover{opacity:1}
.mi-s b{font:italic 400 13px/1 var(--mi-tc);color:var(--mi-mute);margin-left:auto;white-space:nowrap}.mi-s b.back{color:var(--mi-red)}
.long .mi-t{font-size:17.5px;line-height:1.14;-webkit-line-clamp:3}.long .mi-k{-webkit-line-clamp:3}
.mi-root .mi-card{grid-template-columns:96px minmax(0,1fr);gap:0 14px;padding:16px 20px 12px 14px}.mi-root .mi-f{width:96px;height:96px}
.mi-root .mi-t{font-size:23.5px;line-height:1.08;-webkit-line-clamp:4}.mi-root .mi-k{-webkit-line-clamp:3}
.mi-hub .mi-card{grid-template-columns:62px minmax(0,1fr);padding:12px 16px 8px 14px}.mi-hub .mi-f{width:62px;height:62px}.mi-hub .mi-s{display:none}.mi-hub .mi-t{align-self:end}
.mi-ghost .mi-card{display:flex;align-items:center;gap:10px;padding:8px 14px}
.mi-ghost .mi-t{font:italic 400 15.5px/1.25 var(--mi-tc);-webkit-line-clamp:3;padding:0}
.mi-ghost .mi-q{flex:none;font:400 34px/1 var(--mi-td);opacity:.9}
.mi-ghost:hover .mi-t{text-decoration:underline;text-underline-offset:3px}
.mi-card:focus{outline:0}.mi-n .edge{fill:none;stroke:var(--mi-ink);stroke-width:1.7;stroke-linejoin:round}
.mi-n .sheet{fill:var(--mi-sheet)}.mi-n .shade{fill:var(--mi-ink);opacity:.9}
.mi-n.on .edge{stroke-width:3.6}.mi-card:focus-visible .edge{stroke-width:3.6;stroke-dasharray:9 5}
.mi-ghost .edge{stroke-dasharray:7 6}.mi-ghost .sheet{fill:var(--mi-bg)}.mi-ghost .shade{display:none}
.mi-n.gen .edge{stroke-dasharray:8 6;animation:mi-run .9s steps(5) infinite}@keyframes mi-run{to{stroke-dashoffset:-14}}
.mi-n.dim .mi-card>:not(svg){opacity:.22}.mi-n:hover{z-index:6}.mi-n.on{z-index:5}
.mi-do{position:absolute;left:0;top:100%;display:none;flex-wrap:wrap;gap:6px;padding-top:9px;width:max-content;max-width:380px;z-index:8}
.mi-n:hover>.mi-do,.mi-n:focus-within>.mi-do{display:flex}.walking .mi-do,.tying .mi-do,.drag .mi-do{display:none!important}
.mi-do button{font:500 13.5px/1 var(--mi-tr);height:32px;padding:0 13px;border:1.5px solid var(--mi-ink);background:var(--mi-sheet);color:var(--mi-ink);cursor:pointer;border-radius:99px;white-space:nowrap}
.mi-do button:hover,.mi-do button[aria-pressed=true]{background:var(--mi-ink);color:var(--mi-to)}
.mi-e{fill:none;stroke:var(--mi-ink);stroke-width:2.2;stroke-linecap:round}.mi-e.way{stroke-width:4.6}.mi-e.g{stroke-width:1.6;stroke-dasharray:6 7;opacity:.75}
.mi-l{fill:none;stroke:var(--mi-ink);stroke-width:3.4;stroke-linecap:round;stroke-dasharray:.1 9}.mi-l.hot{stroke-width:5.2;stroke-dasharray:.1 10}.mi-l.tie{stroke-dasharray:.1 8;animation:mi-run .7s steps(4) infinite}
.mi-tag{position:absolute;transform:translate(-50%,-50%);width:max-content;max-width:172px;padding:4px 10px 5px;border:0;background:var(--mi-ink);color:var(--mi-to);font:italic 400 13.5px/1.22 var(--mi-tc);text-align:center;cursor:pointer;z-index:4;clip-path:polygon(1.5% 6%,99% 0,98% 95%,0 100%)}
.mi-tag.same{background:var(--mi-sheet);color:var(--mi-ink);box-shadow:none}
.mi-tag:hover,.mi-tag.hot{z-index:9;text-decoration:underline;text-underline-offset:3px}
.mind[data-z=far] .mi-card{grid-template-columns:92px minmax(0,1fr)}.mind[data-z=far] :is(.mi-f){width:92px;height:92px}
.mind[data-z=far] .mi-n .mi-t{grid-row:1/4;font-size:30px;line-height:1.04;-webkit-line-clamp:4;align-self:center}.mind[data-z=far] .mi-root .mi-t{font-size:38px}.mind[data-z=far] .long .mi-t{font-size:25px}
.mind[data-z=far] :is(.mi-k,.mi-s,.mi-tag.same){display:none}.mind[data-z=far] .mi-n.mi-ghost .mi-t{font-size:20px;-webkit-line-clamp:3}.mind[data-z=far] .mi-tag{font-size:21px;max-width:260px}
.mind.walking .mi-n:not(.on) .mi-card>:not(svg){opacity:.4}.mind.walking .mi-tag:not(.hot){opacity:.3}
.mi-n.off{visibility:hidden}.mind.growing .mi-n .mi-card>:not(svg){opacity:1!important}.mind.growing .mi-cap h3{font-size:clamp(18px,1.7vw,24px)}
.mi-n.miss .mi-card>:not(svg){opacity:.22}.mi-n.miss .sheet{fill:var(--mi-bg)}.mi-n.miss .edge{opacity:.4}.mi-n.miss .shade{opacity:.16}.mi-n.miss:hover .mi-card>:not(svg){opacity:.8}.mind.trail .mi-n:not(.miss) .mi-card>:not(svg){opacity:1}.trail .mi-tag:not(.hot){opacity:.18}.trail .mi-e:not(.way),.trail .mi-l:not(.hot){opacity:.2}
.mi-find{position:absolute;left:16px;top:16px;z-index:12;display:flex;align-items:center;gap:10px;background:var(--mi-sheet);border:1.5px solid var(--mi-ink);padding:0 8px 0 14px;height:42px;max-width:calc(100% - 32px)}.mi-find[hidden]{display:none}
.mi-find input{border:0;outline:0;background:none;color:inherit;font:400 16px/1.2 var(--mi-tr);width:210px;min-width:0;height:100%}.mi-find b{font:italic 400 14px/1 var(--mi-tc);color:var(--mi-mute);white-space:nowrap}
.mi-find button{border:0;background:none;color:inherit;font:500 18px/1 var(--mi-tr);width:30px;height:34px;cursor:pointer}
.mi-cap .chain{display:flex;flex-wrap:wrap;gap:4px 10px;margin:8px 0 0}.mi-cap .chain span{font:500 16.5px/1.35 var(--mi-tr)}.mi-cap .chain i::before{content:'→ '}.mi-cap .chain i{line-height:1.6}
html:not([data-look=kolaz]) .mi-find{border-radius:12px}
.mi-hud{position:absolute;right:16px;bottom:16px;display:flex;gap:7px;z-index:12;align-items:center}
.mi-hud button{font:500 15px/1 var(--mi-tr);height:40px;min-width:40px;padding:0 12px;border:1.5px solid var(--mi-ink);background:var(--mi-bg);color:var(--mi-ink);border-radius:99px;cursor:pointer}
.mi-hud button:hover{background:var(--mi-ink);color:var(--mi-to)}
.mi-hud .go{display:inline-flex;gap:9px;align-items:center;padding:0 18px;background:var(--mi-ink);color:var(--mi-to)}.mi-hud .go::before{content:'';width:0;height:0;border:solid transparent;border-width:6px 0 6px 10px;border-left-color:currentColor}
.mi-hud .go.stop::before{width:10px;height:11px;border:0;background:currentColor}
.mi-cap{position:absolute;left:16px;right:16px;bottom:70px;margin:auto;max-width:760px;z-index:11;background:var(--mi-sheet);color:var(--mi-ink);padding:16px 24px 18px;clip-path:polygon(.4% 2%,99.7% 0,100% 97%,0 100%);cursor:default}
.mi-cap[hidden]{display:none}.mi-cap i{font:italic 400 14.5px/1.3 var(--mi-tc);color:var(--mi-mute)}
.mi-cap h3{font:400 clamp(21px,2.3vw,31px)/1.12 var(--mi-td);margin:3px 0 0}.mi-cap p{font:400 16.5px/1.42 var(--mi-tr);margin:6px 0 0}
html:not([data-look=kolaz]) .mi-cap{border:1px solid var(--mi-mute);border-radius:12px;clip-path:none}
html:not([data-look=kolaz]) :is(.mi-n .shade){display:none}html:not([data-look=kolaz]) .mi-tag{clip-path:none;border-radius:8px}html:not([data-look=kolaz]) .mi-tag.same{border:1px solid var(--mi-mute)}
@media (prefers-reduced-motion:no-preference){.mi-n.new{animation:mi-in .55s steps(6) both}.mi-tag.new{animation:mi-in .5s steps(5) .35s both}@keyframes mi-in{from{opacity:0;scale:.55;rotate:-7deg}60%{opacity:1;scale:1.06;rotate:1.5deg}}}
@media (prefers-reduced-motion:reduce){.mi-n.gen .edge,.mi-l.tie{animation:none}}
@media (max-width:640px){.mi-hud{left:16px;flex-wrap:wrap;justify-content:flex-end;pointer-events:none}.mi-hud>*{pointer-events:auto}.mi-hud .go{padding:0 13px;white-space:nowrap}.mi-cap{padding:12px 16px 14px;bottom:118px}}`;

  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const S = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) if (a[k] != null) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const print = () => document.documentElement.dataset.look === 'kolaz';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const idle = f => (window.requestIdleCallback || (g => setTimeout(g, 30)))(f);
  let serial = 0;

  /* an engraving of its own, in a shadow so that its marks do not meet those of another */
  function figure(name, px, color, box) {
    const r = box.shadowRoot || box.attachShadow({ mode: 'open' }), lineOf = () => getComputedStyle(box.isConnected ? box : document.documentElement).getPropertyValue('--ink').trim() || '#1a1917';
    box.setAttribute('aria-hidden', 'true');
    idle(() => { try { r.innerHTML = `<svg viewBox='0 0 ${px} ${px}' width='100%' height='100%' style='display:block;overflow:visible'>${Press.figure(name, px / 2, px / 2, px * .94, { color, line: print() ? '#1a1917' : lineOf(), res: Math.min(2, (window.devicePixelRatio || 1) * 1.2) })}</svg>`; } catch (e) { /* an unknown figure stays empty */ } });
  }

  /* o: lang, words, open(id), grow(ghost), tools(node) => [{label, run, on}], connect(a, b), moved(places), placed(places), speak(text, alive) => Promise, inks() => [ink, …] */
  function mount(host, o = {}) {
    if (!document.getElementById('mind-css')) { const s = h('style'); s.id = 'mind-css'; s.textContent = css; document.head.append(s); }
    const M = { nodes: [], links: [], at: {}, fixed: {}, els: new Map(), tf: { x: 0, y: 0, k: 1 }, on: null, walk: 0, tie: '', drag: null, seen: null, pts: new Map(), id: 'mi' + (++serial) }, T = k => (o.words && o.words[k]) || (WORDS[typeof o.lang === 'function' ? o.lang() : o.lang] || WORDS.en)[k];
    host.replaceChildren(); host.classList.add('mind'); host.tabIndex = 0; host.setAttribute('role', 'group'); host.setAttribute('aria-label', T('all'));
    const world = h('div', 'mi-world'), ground = S('svg', {}, world), lines = S('svg', {}, world), cards = h('div'), tags = h('div'), hud = h('div', 'mi-hud'), cap = h('div', 'mi-cap'), look = h('div', 'mi-find');
    world.append(cards, tags); cap.hidden = true; cap.setAttribute('aria-live', 'polite'); look.hidden = true; host.append(world, cap, look, hud);
    const but = (text, tip, run, cls) => { const b = h('button', cls || '', text); b.type = 'button'; b.title = tip; b.setAttribute('aria-label', tip); b.onclick = e => { e.stopPropagation(); run(); }; return b; };
    const walkB = but(T('walk'), T('walk'), () => (M.walking ? stop() : walk()), 'go');
    const grewB = but('↻', T('grew'), () => evolve()); const icon = (b, d) => { S('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, S('svg', { viewBox: '0 0 24 24', width: 19, height: 19, style: 'display:block;margin:auto', 'aria-hidden': 'true' }, b)); return b; };
    const findB = icon(but('', T('find') + ' (/)', () => (look.hidden ? seek() : unseek())), 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20'), saveB = icon(but('', T('save'), () => save()), 'M12 4v11M7 10.5l5 5 5-5M5 20h14'); hud.append(walkB, grewB, findB, saveB, but('−', T('less'), () => zoom(1 / 1.35)), but('+', T('more'), () => zoom(1.35)), but('⤢', T('fit'), () => fit()));

    const box = () => host.getBoundingClientRect(), inkOf = i => { const L = (o.inks && o.inks()) || Object.values(Press.INK).filter(c => c !== Press.INK.red); return L[i % L.length]; };
    function apply() {
      const { x, y, k } = M.tf, z = k < .5 ? 'far' : k < 1.2 ? 'mid' : 'near'; world.style.transform = `translate(${x}px,${y}px) scale(${k})`;
      if (host.dataset.z !== z) { host.dataset.z = z; if (M.big !== (z === 'far')) { M.big = z === 'far'; if (M.by && M.nodes.length) draw(); } } // the words on the threads are larger from far away, so they need another place
    }
    function to(tf, ms = 620) {
      M.fly = (M.fly || 0) + 1; const my = M.fly, a = { ...M.tf }; if (!ms || still() || !host.isConnected || document.hidden) { M.tf = tf; apply(); return Promise.resolve(); }
      return new Promise(done => { const t0 = performance.now(), go = now => { if (my !== M.fly) { done(); return; } const p = Math.min(1, (now - t0) / ms), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, lift = Math.sin(p * Math.PI) * Math.min(.16, Math.hypot(tf.x - a.x, tf.y - a.y) / 9000);
        const k = (a.k + (tf.k - a.k) * e) * (1 - lift), cx = (box().width / 2 - a.x) / a.k * (1 - e) + (box().width / 2 - tf.x) / tf.k * e, cy = (box().height / 2 - a.y) / a.k * (1 - e) + (box().height / 2 - tf.y) / tf.k * e;
        M.tf = p < 1 ? { k, x: box().width / 2 - cx * k, y: box().height / 2 - cy * k } : tf; apply(); if (p < 1) requestAnimationFrame(go); else done(); }; requestAnimationFrame(go); });
    }
    const rectOf = n => { const [w, hh] = size(n), p = M.at[n.id]; return { id: n.id, x: p.x - w / 2, y: p.y - hh / 2, w, h: hh }; };
    function fit(ms) {
      const b = box(), R = M.nodes.filter(n => M.at[n.id]).map(rectOf); if (!R.length || !b.width) return Promise.resolve();
      if (!M.only) R.push(...(M.reach || []));
      const x0 = Math.min(...R.map(r => r.x)) - 48, y0 = Math.min(...R.map(r => r.y)) - 40, x1 = Math.max(...R.map(r => r.x + r.w)) + 48, y1 = Math.max(...R.map(r => r.y + r.h)) + 46, low = b.height > 420 ? 52 : 0, k = Math.max(.16, Math.min(1.1, b.width / (x1 - x0), (b.height - low) / (y1 - y0))); // the buttons keep their strip at the bottom
      return to({ k, x: (b.width - (x1 - x0) * k) / 2 - x0 * k, y: (b.height - low - (y1 - y0) * k) / 2 - y0 * k }, ms);
    }
    function focus(id, k = Math.max(.86, Math.min(1.15, M.tf.k)), ms, low = 0) { const p = M.at[id], b = box(); return p ? to({ k, x: b.width / 2 - p.x * k, y: b.height * (.5 - low) - p.y * k }, ms) : Promise.resolve(); }
    function zoom(f, px, py) { const b = box(); if (px == null) { px = b.width / 2; py = b.height / 2; } const k = Math.max(.12, Math.min(2.6, M.tf.k * f)), r = k / M.tf.k; M.fly = (M.fly || 0) + 1; M.tf = { k, x: px - (px - M.tf.x) * r, y: py - (py - M.tf.y) * r }; apply(); }

    /* ---- drawing ---- */
    const top = n => { let x = n, i = 0; while (x && x.parent != null && i++ < 60) { const up = M.by.get(x.parent); if (!up || up.parent == null) return x.id; x = up; } return x ? x.id : ''; };
    function paper(svg, n) {
      const [w, hh] = size(n), sd = Press.hash(n.id), d = print() ? Press.cut(Press.box(0, 0, w, hh), sd, .9, 14) : `M10 0H${w - 10}Q${w} 0 ${w} 10V${hh - 10}Q${w} ${hh} ${w - 10} ${hh}H10Q0 ${hh} 0 ${hh - 10}V10Q0 0 10 0Z`;
      svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${w} ${hh}`); if (print()) S('path', { d: `M${w} 8l6 4V${hh + 7}H9l-4 -7H${w}Z`, class: 'shade', fill: 'currentColor' }, svg); S('path', { d, class: 'sheet' }, svg); S('path', { d, class: 'edge' }, svg);
    }
    function card(n) {
      const [w, hh] = size(n), e = h('div', 'mi-n'), b = h('button', 'mi-card'); b.type = 'button'; e.style.width = w + 'px'; e.style.height = hh + 'px'; e.dataset.id = n.id; e.append(b);
      paper(S('svg', {}, b), n);
      if (n.ghost) b.append(h('span', 'mi-q', '?'), h('span', 'mi-t', n.title));
      else {
        const f = h('span', 'mi-f'); figure(n.fig, 96, inkOf(n.hue), f); b.append(f, h('b', 'mi-t', n.title)); if (n.kick) b.append(h('span', 'mi-k', n.kick));
        const s = h('span', 'mi-s'); (n.stops || []).slice(0, 7).forEach((x, i) => { const p = h('span', 'st'); p.title = `${i + 1}. ${x.t}`; p.dataset.stop = i; figure(x.f, 34, inkOf(n.hue + 1), p); s.append(p); }); if (n.note) s.append(h('b', n.mark === 'back' ? 'back' : '', n.note)); b.append(s);
      }
      b.title = n.kick ? '' : n.title; b.setAttribute('aria-label', (n.ghost ? T('ask') + ': ' : '') + n.title + (n.kick ? '. ' + n.kick : ''));
      b.onclick = ev => { ev.stopPropagation(); if (M.moved) return; if (M.tie) { tieTo(n.id); return; } stop(); if (n.ghost) { if (o.grow) o.grow(n, M.at[n.id]); return; } const at = ev.target.closest('[data-stop]'); if (o.open) o.open(n.id, at ? +at.dataset.stop : null); };
      const T0 = !n.ghost && o.tools ? o.tools(n) : []; if (!n.ghost && o.connect && n.parent != null) T0.push({ label: T('tie'), run: () => tie(n.id) }); if (!n.ghost && M.nodes.filter(x => !x.ghost).length > 2) T0.push({ label: T('way'), run: () => tie(n.id, trail, 'wayTo') });
      if (T0.length) { const d = h('div', 'mi-do'); T0.forEach(t => { const x = h('button', '', t.label); x.type = 'button'; if (t.on != null) x.setAttribute('aria-pressed', String(!!t.on)); x.onclick = ev => { ev.stopPropagation(); t.run(ev); }; d.append(x); }); e.append(d); }
      return e;
    }
    /* the gentlest curve between two cards that runs over the fewest others */
    function curve(a, b, bends, skip) {
      const p = M.at[a], q = M.at[b], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L, R = M.nodes.filter(n => !skip.includes(n.id) && M.at[n.id]).map(rectOf); let best = null;
      for (const s of bends) {
        const c = { x: (p.x + q.x) / 2 + nx * L * s, y: (p.y + q.y) / 2 + ny * L * s }, on = t => ({ x: (1 - t) * (1 - t) * p.x + 2 * t * (1 - t) * c.x + t * t * q.x, y: (1 - t) * (1 - t) * p.y + 2 * t * (1 - t) * c.y + t * t * q.y });
        let over = 0; for (let i = 1; i < 20; i++) { const m = on(i / 20); if (R.some(r => m.x > r.x - 6 && m.x < r.x + r.w + 6 && m.y > r.y - 6 && m.y < r.y + r.h + 6)) over++; }
        const cost = over * 10 + Math.abs(s) * 12; if (!best || cost < best.cost) best = { cost, c, on };
      }
      return { d: `M${p.x} ${p.y}Q${best.c.x.toFixed(1)} ${best.c.y.toFixed(1)} ${q.x} ${q.y}`, on: best.on };
    }
    function draw() {
      ground.replaceChildren(); lines.replaceChildren(); tags.replaceChildren(); const reach = [];
      const fresh = M.seen, R = Object.fromEntries(M.nodes.map(n => [n.id, rectOf(n)])), way = new Set(), here = M.nodes.filter(n => !M.only || M.only.has(n.id)); if (!M.trail) for (let x = M.by.get(M.on), i = 0; x && i++ < 60; x = M.by.get(x.parent)) way.add(x.id);
      const step = (a, b) => !!M.trail && M.trail.some((s, i) => i && ((s.id === b && M.trail[i - 1].id === a) || (s.id === a && M.trail[i - 1].id === b)));
      /* a branch is a country of its own colour, so it is found again by its shape and place */
      const land = {}; here.forEach(n => { if (n.parent != null && !n.ghost) (land[n.top] = land[n.top] || []).push(n); });
      const defs = S('defs', {}, ground), inks = {};
      Object.entries(land).forEach(([id, L]) => {
        const hue = inkOf(L[0].hue), key = hue.replace('#', ''), sd = Press.hash(id);
        if (print() && !inks[key]) { inks[key] = 1; const p = S('pattern', { id: M.id + key, patternUnits: 'userSpaceOnUse', width: 170, height: 170 }, defs); S('image', { href: Press.tile(hue), width: 170, height: 170 }, p); }
        const H = hull(L.map(n => R[n.id]), 26), d = print() ? Press.cut(H, sd, 2.2, 30) : 'M' + H.map(p => p.map(v => v.toFixed(0)).join(' ')).join('L') + 'Z';
        S('path', { d, fill: print() ? `url(#${M.id}${key})` : hue, opacity: print() ? null : .2, stroke: print() ? null : hue, 'stroke-width': print() ? null : 14, 'stroke-linejoin': 'round' }, ground);
      });
      for (const n of here) if (n.parent != null && M.at[n.parent]) S('path', { d: curve(n.parent, n.id, [.05, -.05], [n.id, n.parent]).d, class: 'mi-e' + (n.ghost ? ' g' : '') + (way.has(n.id) || step(n.parent, n.id) ? ' way' : '') }, lines);
      const busy = Object.values(R).concat();
      const tag = (text, c, cls, tip, run) => {
        const [most, ch, row] = M.big ? [260, 10.2, 26] : [172, 6.6, 17], w = Math.min(most, 24 + text.length * ch), hh = 9 + row * Math.ceil(text.length * ch / (most - 24)); let at = null, least = 1e9;
        find: for (const off of [0, 1, -1, 2, -2]) for (const t of [.5, .42, .58, .34, .66, .27, .73, .2, .8]) { // on its line where it covers nothing, else close beside the line, else where it covers least
          const p = c.on(t), q = c.on(t + .02), len = Math.hypot(q.x - p.x, q.y - p.y) || 1, by = off * (hh * .5 + 8), x = p.x - (q.y - p.y) / len * by, y = p.y + (q.x - p.x) / len * by, r = { x: x - w / 2, y: y - hh / 2, w, h: hh };
          const over = busy.reduce((sum, b) => sum + (near(r, b, 4) ? Math.max(1, Math.min(r.x + w, b.x + b.w) - Math.max(r.x, b.x)) * Math.max(1, Math.min(r.y + hh, b.y + b.h) - Math.max(r.y, b.y)) : 0), 0);
          if (over < least) { least = over; at = { x, y }; } if (!over) break find;
        }
        if (least && cls.includes('same')) return; busy.push({ x: at.x - w / 2, y: at.y - hh / 2, w, h: hh }); const g = h('button', 'mi-tag' + cls, text.replace(/[a-z0-9](?=[A-Z])|[./_](?=\w)/g, '$&\u200b')); g.type = 'button'; g.style.left = at.x + 'px'; g.style.top = at.y + 'px'; g.title = tip; g.onclick = ev => { ev.stopPropagation(); if (!M.moved) run(); }; tags.append(g);
      };
      for (const n of here) if (n.via && n.parent != null && M.by.get(n.parent)) tag(n.via, curve(n.parent, n.id, [.05, -.05], [n.id, n.parent]), ' via' + (step(n.parent, n.id) ? ' hot' : ''), M.by.get(n.parent).title + ' → ' + n.title, () => pair({ a: n.parent, b: n.id }));
      for (const l of M.links) {
        if (M.only && !(M.only.has(l.a) && M.only.has(l.b))) continue;
        const c = curve(l.a, l.b, [.12, -.12, .24, -.24, .38, -.38, .55, -.55], [l.a, l.b]), hot = M.trail ? step(l.a, l.b) : l.a === M.on || l.b === M.on; S('path', { d: c.d, class: 'mi-l' + (hot ? ' hot' : '') }, lines); for (const t of [.25, .5, .75]) { const p = c.on(t); reach.push({ x: p.x, y: p.y - 8, w: 0, h: 0 }); }
        const A = M.by.get(l.a), B = M.by.get(l.b); if (l.how) tag(l.how, c, (l.same ? ' same' : '') + (hot ? ' hot' : '') + (fresh && !fresh.has(l.a + '|' + l.b) ? ' new' : ''), `${A.title} ↔ ${B.title}`, () => pair(l));
      }
      M.tieLine = S('path', { class: 'mi-l tie' }, lines); if (!M.only) M.reach = reach; // a thread that swings outside is still a part of the picture
    }
    /* some thoughts together on one screen, beside something that covers a part of it: over = {right, bottom} in pixels */
    function frame(ids, over = {}, ms) {
      const b = box(), P = ids.filter(i => M.by.has(i)).map(i => rectOf(M.by.get(i))); if (!P.length || !b.width) return Promise.resolve(); M.free = true;
      const w = b.width - (over.right || 0), hh = b.height - (over.bottom || 0), x0 = Math.min(...P.map(r => r.x)) - 40, x1 = Math.max(...P.map(r => r.x + r.w)) + 40, y0 = Math.min(...P.map(r => r.y)) - 40, y1 = Math.max(...P.map(r => r.y + r.h)) + 60, k = Math.max(.16, Math.min(1.05, w / (x1 - x0), hh / (y1 - y0)));
      return to({ k, x: (w - (x1 - x0) * k) / 2 - x0 * k, y: (hh - (y1 - y0) * k) / 2 - y0 * k }, ms);
    }
    /* both ends of a thread on one screen */
    function pair(l) { const b = box(), P = [l.a, l.b].map(i => rectOf(M.by.get(i))), x0 = Math.min(...P.map(r => r.x)) - 40, x1 = Math.max(...P.map(r => r.x + r.w)) + 40, y0 = Math.min(...P.map(r => r.y)) - 40, y1 = Math.max(...P.map(r => r.y + r.h)) + 60, k = Math.min(1.3, b.width / (x1 - x0), b.height / (y1 - y0)); to({ k, x: (b.width - (x1 - x0) * k) / 2 - x0 * k, y: (b.height - (y1 - y0) * k) / 2 - y0 * k }); }
    function select(id, quietly) {
      M.on = M.by && M.by.has(id) ? id : null; M.els.forEach((e, k) => e.el.classList.toggle('on', k === M.on)); if (M.by && !quietly) draw();
    }
    /* data: {nodes: [{id, parent, title, kick, fig, note, mark, gen, ghost, stops: [{t, f}], xy}], links: [{a, b, how, same}], on} */
    function set(data) {
      const nodes = (data.nodes || []).map(unticked); if (M.only || M.trail) stop(); M.by = new Map(nodes.map(n => [n.id, n])); M.nodes = nodes; M.links = (data.links || []).map(unticked).filter(l => M.by.has(l.a) && M.by.has(l.b) && l.a !== l.b);
      const known = {}; nodes.forEach(n => { const p = n.xy || M.fixed[n.id]; if (p) known[n.id] = p; }); M.at = layout(nodes, known);
      let hue = 0; nodes.forEach(n => { n.top = n.parent == null ? n.id : top(n); }); const hues = {}; nodes.forEach(n => { if (n.parent != null && !(n.top in hues) && !n.ghost) hues[n.top] = hue++; n.hue = n.parent == null ? 0 : hues[n.top] ?? 0; });
      const placed = {}; nodes.forEach(n => { if (!n.ghost) { M.fixed[n.id] = M.at[n.id]; if (!known[n.id]) placed[n.id] = M.at[n.id]; } });
      const live = new Set();
      nodes.forEach(n => {
        live.add(n.id); const sig = JSON.stringify([n.title, n.kick, n.fig, n.note, n.mark, n.ghost, n.hub, n.hue, n.stops, document.documentElement.dataset.look, T('ask')]), was = M.els.get(n.id), p = M.at[n.id], [w, hh] = size(n);
        let e = was && was.el; if (!was || was.sig !== sig) { e = card(n); if (was) was.el.replaceWith(e); else { if (M.seen && !M.seen.has(n.id)) e.classList.add('new'); cards.append(e); } M.els.set(n.id, { el: e, sig }); }
        e.className = 'mi-n' + (n.parent == null ? ' mi-root' : '') + (n.ghost ? ' mi-ghost' : '') + (n.hub ? ' mi-hub' : '') + (String(n.title).length > 32 ? ' long' : '') + (n.gen ? ' gen' : '') + (n.dim ? ' dim' : '') + (e.classList.contains('new') ? ' new' : ''); e.style.left = p.x - w / 2 + 'px'; e.style.top = p.y - hh / 2 + 'px';
      });
      M.els.forEach((e, id) => { if (!live.has(id)) { e.el.remove(); M.els.delete(id); } });
      M.on = null; if (data.on && M.by.has(data.on)) select(data.on, true); draw();
      M.seen = new Set([...nodes.map(n => n.id), ...M.links.map(l => l.a + '|' + l.b)]); walkB.hidden = grewB.hidden = findB.hidden = saveB.hidden = nodes.filter(n => !n.ghost).length < 2; if (!look.hidden) hits(true);
      if (o.placed && Object.keys(placed).length) o.placed(placed);
      if (!M.free) view();
    }
    /* how the map opens: all of it when it can be read that way, else the thought the person stands at. A map that asks for it (o.whole) is always shown whole. A hand on the map ends this */
    function view(ms = 0) { const b = box(); if (!b.width) return; fit(0); if (!o.whole && M.tf.k < .5 && M.nodes.length > 7) focus(M.on || (M.nodes[0] || {}).id, .72, ms); }
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => { if (!host.isConnected) { ro.disconnect(); return; } if (!M.free && M.by) view(); }); ro.observe(host); }

    /* ---- connecting two thoughts ---- */
    function tie(id, run, word) { stop(); M.tie = id; M.tieRun = run || null; host.classList.add('tying'); caption(T(word || 'tieTo'), M.by.get(id).title); }
    function untie() { M.tie = ''; host.classList.remove('tying'); if (M.tieLine) M.tieLine.removeAttribute('d'); cap.hidden = true; }
    function tieTo(id) { const a = M.tie, run = M.tieRun; untie(); const n = M.by.get(id); if (!a || a === id || !n || n.ghost) return; if (run) run(a, id); else if (n.parent != null) o.connect(a, id); }

    /* ---- the way between two thoughts: every dot of it is told together with what joins it to the one before ---- */
    async function trail(a, b) {
      const L = dots(M.nodes, M.links, a, b); if (L.length < 2) return; stop(); const run = ++M.walk, alive = () => run === M.walk && host.isConnected, on = new Set(L.map(s => s.id));
      M.trail = L; M.walking = true; host.classList.add('walking', 'trail'); walkB.textContent = T('stop'); walkB.classList.add('stop'); const dim = () => M.els.forEach((e, id) => e.el.classList.toggle('miss', !on.has(id))); dim(); draw();
      const join = s => (s.by ? T({ grew: 'dGrew', from: 'dFrom', link: s.how ? 'dLink' : 'tie', same: 'dSame' }[s.by]).replace('{0}', s.how) + (s.how && (s.by === 'grew' || s.by === 'from') ? ': ' + s.how : '') : '');
      M.jump = 0;
      for (let i = 0; i < L.length && alive();) {
        const s = L[i], n = M.by.get(s.id), word = join(s); select(n.id); dim(); caption([T('step').replace('{0}', i + 1).replace('{1}', L.length), word].filter(Boolean).join(' · '), n.title, n.kick); await focus(n.id, Math.min(1.1, Math.max(.62, box().width / 1250)), 900, .1); if (!alive()) return;
        const text = [word, n.title, n.kick].filter(Boolean).join('. '), said = o.speak ? await o.speak(text, alive) : false; if (!alive()) return; if (!said) for (let t = Math.max(1700, text.length * 48); t > 0 && alive() && !M.jump; t -= 80) await sleep(80); else await sleep(260);
        if (M.jump) { i = Math.max(0, i + M.jump); M.jump = 0; } else i++;
      }
      if (!alive()) return;
      /* at the end the whole way lies on one screen, with its dots in one line */
      const R = L.map(s => rectOf(M.by.get(s.id))), bx = box(), x0 = Math.min(...R.map(r => r.x)) - 50, x1 = Math.max(...R.map(r => r.x + r.w)) + 50, y0 = Math.min(...R.map(r => r.y)) - 40, y1 = Math.max(...R.map(r => r.y + r.h)) + 50;
      M.on = null; M.els.forEach(e => e.el.classList.remove('on')); draw(); const line = h('div', 'chain'); L.forEach(s => { if (s.by) line.append(h('i', '', join(s))); line.append(h('span', '', M.by.get(s.id).title)); }); caption(T('dots'), M.by.get(a).title + ' → ' + M.by.get(b).title); cap.append(line);
      const low = Math.min(bx.height * .62, bx.height - cap.offsetTop), k = Math.max(.16, Math.min(1.1, bx.width / (x1 - x0), (bx.height - low) / (y1 - y0))); // the words lie under the way, not on it
      await to({ k, x: (bx.width - (x1 - x0) * k) / 2 - x0 * k, y: (bx.height - low - (y1 - y0) * k) / 2 - y0 * k });
    }

    /* ---- finding a thought by a word: the others step back, Enter goes from one to the next ---- */
    const word = h('input'), many = h('b'); word.placeholder = T('find'); word.setAttribute('aria-label', T('find')); word.autocomplete = 'off'; look.append(word, many, but('×', T('stop'), () => unseek()));
    function hits(quiet) {
      const ws = plain(word.value).split(/\s+/).filter(Boolean), was = (M.hits || [])[M.hit]; M.hits = ws.length ? M.nodes.filter(n => { const s = plain([n.title, n.kick, n.via, n.words, ...(n.stops || []).map(x => x.t)].join(' ')); return ws.every(x => s.includes(x)); }).map(n => n.id) : []; M.hit = Math.max(0, M.hits.indexOf(was));
      const on = new Set(M.hits); M.els.forEach((e, id) => e.el.classList.toggle('miss', !!ws.length && !on.has(id))); many.textContent = !ws.length ? '' : M.hits.length ? `${M.hit + 1} / ${M.hits.length}` : T('none'); if (!quiet && M.hits.length) go(0);
    }
    function go(d) { if (!M.hits || !M.hits.length) return; M.free = true; M.hit = (M.hit + d + M.hits.length) % M.hits.length; many.textContent = `${M.hit + 1} / ${M.hits.length}`; select(M.hits[M.hit]); focus(M.hits[M.hit], Math.max(.7, Math.min(1.1, M.tf.k)), 420); }
    function seek(text) { stop(); look.hidden = false; if (text != null) word.value = text; word.focus(); word.select(); hits(); }
    function unseek() { look.hidden = true; word.value = ''; hits(true); host.focus({ preventScroll: true }); }
    word.addEventListener('input', () => hits());
    word.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); unseek(); } else if (ev.key === 'Enter' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (ev.key === 'Enter' && ev.ctrlKey && M.on) { M.els.get(M.on).el.querySelector('.mi-card').click(); return; } go(ev.key === 'ArrowUp' || ev.shiftKey ? -1 : 1); } });

    /* ---- the whole map as one picture to keep, in the letters and inks of the page ---- */
    async function poster(scale = 2) {
      const L = M.nodes.filter(n => !n.ghost && M.at[n.id]), R = L.map(rectOf), m = 70, x0 = Math.min(...R.map(r => r.x)) - m, y0 = Math.min(...R.map(r => r.y)) - m, x1 = Math.max(...R.map(r => r.x + r.w)) + m, y1 = Math.max(...R.map(r => r.y + r.h)) + m, W = x1 - x0, H = y1 - y0;
      const s = Math.min(scale, 7000 / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * s); cv.height = Math.round(H * s); const g = cv.getContext('2d'), st = getComputedStyle(host), v = k => st.getPropertyValue(k).trim(), ink = v('--mi-ink'), ground0 = v('--mi-bg'), sheet = v('--mi-sheet');
      const face = c => { const e = host.querySelector('.' + c); return e ? getComputedStyle(e).fontFamily : 'serif'; }, title = face('mi-t'), body = face('mi-k'), slip = tags.querySelector('.mi-tag') ? getComputedStyle(tags.querySelector('.mi-tag')).fontFamily : title;
      const pic = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
      const paint = async (name, px, color, x, y) => { if (!name) return; try { const i = await pic('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='${NS}' xmlns:xlink='http://www.w3.org/1999/xlink' width='${px * 3}' height='${px * 3}' viewBox='0 0 ${px} ${px}'>${Press.figure(name, px / 2, px / 2, px * .94, { color, line: print() ? '#1a1917' : ink, res: 2 })}</svg>`)); if (i) g.drawImage(i, x, y, px, px); } catch (e) { /* an unknown figure stays empty */ } };
      const write = (text, x, y, w, font, line, most, center) => {
        g.font = font; const out = []; let row = ''; for (const t of String(text).split(/\s+/)) { const next = row ? row + ' ' + t : t; if (row && g.measureText(next).width > w) { out.push(row); row = t; } else row = next; } if (row) out.push(row);
        if (out.length > most) { out.length = most; let l = out[most - 1]; while (l && g.measureText(l + '…').width > w) l = l.slice(0, -1); out[most - 1] = l.trimEnd() + '…'; }
        out.forEach((l, i) => g.fillText(l, center ? x + (w - g.measureText(l).width) / 2 : x, y + line * (i + .8))); return out.length * line;
      };
      g.scale(s, s); g.fillStyle = ground0; g.fillRect(0, 0, W, H); g.translate(-x0, -y0);
      for (const p of ground.querySelectorAll(':scope > path')) { const u = /url\(["']?#([^"')]+)/.exec(p.getAttribute('fill') || ''), im = u && ground.querySelector('#' + CSS.escape(u[1]) + ' image'), i = im && await pic(im.getAttribute('href')); g.globalAlpha = +(p.getAttribute('opacity') || 1); if (i) { const c = document.createElement('canvas'); c.width = c.height = 170; c.getContext('2d').drawImage(i, 0, 0, 170, 170); g.fillStyle = g.createPattern(c, 'repeat'); } else g.fillStyle = p.getAttribute('fill'); g.fill(new Path2D(p.getAttribute('d'))); g.globalAlpha = 1; }
      g.strokeStyle = ink; g.lineCap = 'round';
      for (const p of lines.querySelectorAll('path[d]')) { if (p.classList.contains('g') || p.classList.contains('tie')) continue; const l = p.classList.contains('mi-l'); g.lineWidth = l ? 3.4 : 2.2; g.setLineDash(l ? [.1, 9] : []); g.stroke(new Path2D(p.getAttribute('d'))); } g.setLineDash([]);
      for (const n of L) {
        const r = rectOf(n), svg = M.els.get(n.id).el.querySelector('.mi-card > svg'), q = k => { const e = svg.querySelector(k); return e && new Path2D(e.getAttribute('d')); }, root = n.parent == null, f = root ? 96 : n.hub ? 62 : 74, px = root ? 14 : 12, py = root ? 16 : 13, tx = px + f + (root ? 14 : 12), tw = r.w - tx - 16;
        g.save(); g.translate(r.x, r.y); const sh = q('.shade'); if (sh) { g.fillStyle = ink; g.fill(sh); } g.fillStyle = sheet; g.fill(q('.sheet')); g.lineWidth = 1.7; g.strokeStyle = ink; g.stroke(q('.edge')); await paint(n.fig, f, inkOf(n.hue), px, py); g.fillStyle = ink;
        const t = root ? 23.5 : String(n.title).length > 32 ? 17.5 : 20, used = write(n.title, tx, py, tw, `400 ${t}px ${title}`, t * 1.13, root ? 4 : 3); if (n.kick) write(n.kick, tx, py + used + 6, tw, `400 13.5px ${body}`, 18.4, Math.max(1, Math.floor((r.h - py - used - 6 - (n.stops && n.stops.length ? 42 : 12)) / 18.4)));
        let i = 0; for (const x of (n.stops || []).slice(0, 7)) await paint(x.f, 27, inkOf(n.hue + 1), px + 34 * i++, r.h - 40); g.restore();
      }
      for (const e of tags.children) { const w = e.offsetWidth, hh = e.offsetHeight, x = parseFloat(e.style.left) - w / 2, y = parseFloat(e.style.top) - hh / 2, same = e.classList.contains('same'); if (!w) continue; g.fillStyle = same ? sheet : ink; g.fillRect(x, y, w, hh); g.fillStyle = same ? ink : v('--mi-to'); write(e.textContent.replace(/\u200b/g, ''), x + 10, y + 5, w - 18, `italic 400 13.5px ${slip}`, 16.5, 3, true); }
      return cv;
    }
    async function save() {
      stop(); saveB.disabled = true;
      try { const cv = await poster(), blob = await new Promise(ok => cv.toBlob(ok, 'image/png')), a = h('a'), root = M.nodes.find(n => n.parent == null); a.href = URL.createObjectURL(blob); a.download = (plain(root && root.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || T('file')) + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } finally { saveB.disabled = false; }
    }

    /* ---- the walk: the camera goes from thought to thought, always the same way, and a voice says the heart of each ---- */
    function caption(small, title, text) { cap.replaceChildren(h('i', '', small), h('h3', '', title)); if (text) cap.append(h('p', '', text)); cap.hidden = false; }
    async function walk(from) {
      const L = route(M.nodes), run = ++M.walk, alive = () => run === M.walk && host.isConnected; if (!L.length) return; M.walking = true; host.classList.add('walking'); walkB.textContent = T('stop'); walkB.classList.add('stop');
      let i = Math.max(0, from ? L.findIndex(n => n.id === from) : 0); M.jump = 0;
      while (i < L.length && alive()) {
        const n = L[i]; select(n.id); const k = Math.min(1.1, Math.max(.62, box().width / 1250)); caption(T('step').replace('{0}', i + 1).replace('{1}', L.length) + (n.kick ? ' · ' + n.title : '') + (n.via ? ' · ' + n.via : ''), n.kick || n.title); await focus(n.id, k, 900, .1); if (!alive()) return;
        const text = [n.title, n.kick].filter(Boolean).join('. '), said = o.speak ? await o.speak(text, alive) : false; if (!alive()) return; if (!said) for (let t = Math.max(1700, text.length * 48); t > 0 && alive() && !M.jump; t -= 80) await sleep(80); else await sleep(260);
        if (M.jump) { i = Math.max(0, i + M.jump); M.jump = 0; } else i++;
      }
      if (alive()) { stop(); fit(); }
    }
    /* how the map grew: the thoughts come back one by one, in the order in which they were understood */
    async function evolve() {
      stop(); const L = M.nodes.filter(n => !n.ghost).map((n, i) => [n.when ?? i, i, n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]), run = ++M.walk, alive = () => run === M.walk && host.isConnected; if (L.length < 2) return;
      const order = [], put = n => { if (!n || order.includes(n)) return; put(M.by.get(n.parent)); order.push(n); }; L.forEach(put);
      M.walking = true; host.classList.add('walking', 'growing'); walkB.textContent = T('stop'); walkB.classList.add('stop'); M.only = new Set(); const pace = still() ? 350 : Math.max(420, Math.min(1300, 14000 / order.length)); await fit(500);
      for (const n of order) { if (!alive()) return; M.only.add(n.id); M.els.forEach((e, id) => { e.el.classList.toggle('off', !M.only.has(id)); e.el.classList.toggle('new', id === n.id); }); draw(); caption((order.indexOf(n) + 1) + ' / ' + order.length + (n.kick ? ' · ' + n.title : ''), n.kick || n.title); await sleep(pace); }
      if (alive()) { await sleep(500); stop(); }
    }
    function stop() { if (M.trail) { M.trail = null; host.classList.remove('trail'); M.els.forEach(e => e.el.classList.remove('miss')); if (M.by) draw(); if (!look.hidden) hits(true); } if (M.only) { M.only = null; host.classList.remove('growing'); M.els.forEach(e => e.el.classList.remove('off', 'new')); if (M.by) draw(); } if (!M.walking) return; M.walk++; M.walking = false; host.classList.remove('walking'); walkB.textContent = T('walk'); walkB.classList.remove('stop'); cap.hidden = true; if (o.hush) o.hush(); }

    /* ---- hands ---- */
    host.addEventListener('wheel', ev => { ev.preventDefault(); stop(); M.free = true; const b = box(); zoom(Math.exp(-ev.deltaY * (ev.ctrlKey ? .01 : .0016)), ev.clientX - b.left, ev.clientY - b.top); }, { passive: false });
    host.addEventListener('pointerdown', ev => {
      if (ev.button || ev.target.closest('.mi-hud,.mi-do,.mi-cap,.mi-find')) return; M.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); M.moved = false;
      if (M.pts.size === 2) { const [a, b] = [...M.pts.values()]; M.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: M.tf.k }; M.drag = null; return; }
      const c = ev.target.closest('.mi-n'), n = c && M.by.get(c.dataset.id); M.fly = (M.fly || 0) + 1;
      /* a card can be put elsewhere, and what grew from it goes along */
      const crew = n && !n.ghost && n.parent != null ? M.nodes.filter(x => { for (let y = x, i = 0; y && i++ < 60; y = M.by.get(y.parent)) if (y === n) return true; return false; }).map(x => [x, { ...M.at[x.id] }]) : null;
      M.drag = { x: ev.clientX, y: ev.clientY, tf: { ...M.tf }, crew };
    });
    const move = ev => {
      if (M.tie && M.at[M.tie]) { const b = box(), p = M.at[M.tie], x = (ev.clientX - b.left - M.tf.x) / M.tf.k, y = (ev.clientY - b.top - M.tf.y) / M.tf.k; M.tieLine.setAttribute('d', `M${p.x} ${p.y}L${x} ${y}`); }
      if (!M.pts.has(ev.pointerId)) return; M.pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (M.pts.size === 2 && M.pinch) { const [a, c] = [...M.pts.values()], b = box(); M.moved = true; zoom(M.pinch.k * Math.hypot(a.x - c.x, a.y - c.y) / (M.pinch.d || 1) / M.tf.k, (a.x + c.x) / 2 - b.left, (a.y + c.y) / 2 - b.top); return; }
      const D = M.drag; if (!D) return; const dx = ev.clientX - D.x, dy = ev.clientY - D.y; if (!M.moved && Math.hypot(dx, dy) < 6) return;
      if (!M.moved) { M.moved = true; host.classList.add('drag'); stop(); M.free = true; }
      if (D.crew && !M.tie) { D.crew.forEach(([n, p]) => { const [w, hh] = size(n), q = M.at[n.id] = { x: Math.round(p.x + dx / M.tf.k), y: Math.round(p.y + dy / M.tf.k) }, e = M.els.get(n.id); if (e) { e.el.style.left = q.x - w / 2 + 'px'; e.el.style.top = q.y - hh / 2 + 'px'; } }); draw(); return; }
      M.tf = { k: M.tf.k, x: D.tf.x + dx, y: D.tf.y + dy }; apply();
    };
    const up = ev => {
      if (!M.pts.delete(ev.pointerId)) return; if (M.pts.size < 2) M.pinch = null; const D = M.drag; if (M.pts.size) return; M.drag = null; host.classList.remove('drag');
      if (M.moved && D && D.crew && !M.tie) { const all = {}; M.nodes.forEach(n => { if (!n.ghost) all[n.id] = M.fixed[n.id] = M.at[n.id]; }); if (o.moved) o.moved(all); }
      if (M.moved) setTimeout(() => { M.moved = false; }, 0); else if (M.tie && !ev.target.closest?.('.mi-n')) untie();
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    /* arrows go to the nearest thought that way, Enter opens it, + and - change the distance, 0 shows all */
    function key(ev) {
      if (ev.altKey || ev.ctrlKey || ev.metaKey) return false; const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      if (ev.key === 'Escape') { if (M.tie) { untie(); return true; } if (M.walking) { stop(); return true; } return false; }
      if (ev.key === '/') { seek(); return true; }
      if (ev.key === ' ') { if (M.walking) stop(); else walk(M.on); return true; }
      if (ev.key === '+' || ev.key === '=') { zoom(1.3); return true; } if (ev.key === '-') { zoom(1 / 1.3); return true; } if (ev.key === '0') { fit(); return true; }
      if (M.walking && way && way[0]) { M.jump = way[0]; if (o.hush) o.hush(); return true; }
      if (ev.key === 'Enter' && M.on) { const e = M.els.get(M.on); if (e) e.el.querySelector('.mi-card').click(); return true; }
      if (!way) return false; const from = M.at[M.on] || M.at[(M.nodes[0] || {}).id]; if (!from) return false; let best = null;
      M.nodes.forEach(n => { if (n.id === M.on) return; const p = M.at[n.id], dx = p.x - from.x, dy = p.y - from.y, f = dx * way[0] + dy * way[1], s = Math.abs(dx * way[1] + dy * way[0]); if (f < 40) return; const c = f + s * 1.7; if (!best || c < best.c) best = { c, id: n.id }; });
      if (best) { select(best.id); const e = M.els.get(best.id), b = e && e.el.querySelector('.mi-card'); if (b) b.focus({ preventScroll: true }); focus(best.id, M.tf.k); } return true;
    }
    host.addEventListener('keydown', ev => { if (ev.target.closest('.mi-find')) return; if (ev.target.closest('.mi-do,.mi-hud,.mi-tag') && (ev.key === 'Enter' || ev.key === ' ')) return; if (key(ev)) { ev.preventDefault(); ev.stopPropagation(); } });
    apply();
    return { set, fit, focus, frame, walk, evolve, trail, seek, unseek, poster, save, stop, select, key, tie, pair, get walking() { return !!M.walking; }, get tying() { return !!M.tie; }, get tf() { return M.tf; }, set tf(t) { M.tf = t; apply(); }, get at() { return M.at; }, forget() { M.fixed = {}; M.seen = null; M.free = false; }, get nodes() { return M.nodes; }, destroy() { stop(); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); host.replaceChildren(); host.classList.remove('mind'); } };
  }
  return { mount, layout, shared, dots, own, route, hull, size, css };
})();
