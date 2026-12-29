/* The deck on the screen: the bar with the depths and the angles, the cards as slides or as one page, and what is made on request.
   The player (woPlay and its friends) belongs to the page and walks through the stops of a deck as it walks through scenes.
   Nothing here moves on its own: a deck waits on its first card until somebody turns the page or presses play. */

/* ---------- how somebody wants things explained: ready ways, and one of their own ---------- */
const DKWAY = {
  learn: {}, show: { len: 'mid', depth: 'mid' }, recall: { len: 'mid', depth: 'mid', angles: ['sheet', 'compare', 'asked'] }, quick: { len: 'short', depth: 'mid' }, easy: { len: 'mid', depth: 'easy' }, facts: { len: 'mid', depth: 'mid', angles: ['numbers'] },
  see: { len: 'mid', depth: 'mid' }, deep: { len: 'long', depth: 'deep' }, own: {}, world: {}
};
const dkMix = () => { const m = cfg.mix || {}; return { len: ['short', 'mid', 'long'].includes(m.len) ? m.len : 'mid', angles: (Array.isArray(m.angles) ? m.angles : []).filter(a => Deck.ANGLES[a] && a !== 'own').slice(0, 5) }; };
/* the depth at which the deck on the screen is read: where somebody has moved it, otherwise the one it was written for */
const dkDepth = () => { const st = wo.on && wo.node && woDeck(wo.node) ? dkOf(wo.node) : null, own = st && (st.at || st.who); return own || (Deck.DEPTHS.includes(cfg.depth) ? cfg.depth : (DKWAY[cfg.tell] || {}).depth || 'mid'); };
/* a way sets the depth once; the slider can move it afterwards */
function dkSetWay(w) { setCfg('tell', w); const d = (DKWAY[w] || {}).depth; if (d) setCfg('depth', d); } // for what was made before a deck knew its reader
const dkPlan = lean => { const w = DKWAY[lean] || DKWAY.show, m = dkMix(); return lean === 'own' ? { ...m } : { len: w.len || 'mid', angles: w.angles || [] }; };

/* a reminder is read at a glance on one page, everything else goes card by card, unless somebody has chosen */
const dkView = n => cfg.view === 'page' || cfg.view === 'slides' ? cfg.view : leanOf(n) === 'recall' ? 'page' : 'slides', dkLearns = n => leanOf(n) === 'learn';

/* ---------- what is there ---------- */
const woDeck = n => !!(n && n.world && n.world.stage), dkOf = n => n.world.stage, dkAt = c => Deck.at(c, dkDepth());
const dkJobs = new WeakMap(), dkFacts = new WeakMap(), jobsOf = n => dkJobs.get(n) || [];
function dkStops(n) { const st = dkOf(n); return Deck.stops({ cards: st.cards, depth: dkDepth(), jobs: jobsOf(n), frames: b => Stage.frames(b, b.steps), end: !genSet.has(n.id) && (st.cards.length > 0 || !!st.rule) }); }
function dkBlock(b) {
  if (!b || typeof b !== 'object') return null; const h = Deck.S(b.h, 120);
  if (b.block === 'run') { const c = Stage.clean(b, (f, x) => Plate.figure(String(f || '').trim(), x)); if (!c || c.parts.length < 2) return null; const steps = (Array.isArray(b.steps) ? b.steps : []).map(norm).filter(Boolean).slice(0, 14); steps.forEach(s => { s.in = s.in || []; s.do = Stage.doing(s.do, c); }); return { block: 'run', h, ...c, steps }; }
  if (b.block === 'live') { const v = liveOf(b.v); return v ? { block: 'live', h, v } : null; }
  return Deck.form(b) || blockOf(b);
}
/* a run that brought no headline is called after its cases */
const dkRunName = x => { const l = (Array.isArray(x.cases) ? x.cases : []).map(c => c && typeof c.l === 'string' ? c.l.trim() : '').filter(Boolean); return l.length > 1 ? l.join(' · ').replace(/^\p{Ll}/u, c => c.toUpperCase()) : l[0] || tt('toModel'); };
/* the cards of an explanation as it was saved; a page of blocks and a run on one stage, as they were kept before, open as cards too */
function dkSaved(s) {
  const run = !Array.isArray(s.cards) && Array.isArray(s.parts) && s.parts.length && Array.isArray(s.steps) && s.steps.length ? [{ a: 'how', block: 'run', h: dkRunName(s), parts: s.parts, cases: s.cases, knob: s.knob, steps: s.steps }] : [];
  return (Array.isArray(s.cards) ? s.cards : (Array.isArray(s.blocks) ? s.blocks : []).concat(run)).slice(0, 60).map((c, i) => Deck.card(c, dkBlock, 'mid', 'c' + (i + 1))).filter(Boolean);
}
/* the figures of what stands on its stages, and the real things it is about */
const dkForms1 = n => dkOf(n).cards.map(c => c.lv[c.base].b).filter(Boolean), dkParts = n => dkForms1(n).filter(b => b.block === 'run').flatMap(b => b.parts), dkThings = n => dkForms1(n).flatMap(b => b.block === 'run' || b.block === 'map' ? b.parts.map(p => p.n) : b.block === 'terms' || b.block === 'list' ? b.items.slice(0, 12).map(x => x.n) : []);
/* numbers that only make a case run are named on the last card, so nobody takes them for facts */
function dkMade(n, source) { dkOf(n).made = Stage.strange(dkForms1(n).filter(b => b.block === 'run').flatMap(b => [...b.cases.flatMap(c => [c.l, c.end]), ...b.steps.flatMap(x => [x.when, x.title, ...x.lines.map(l => l.t), ...x.do.map(d => d.t)])]), source).slice(0, 6); }
/* one line of the model that belongs to a deck; false when it is something else */
function dkTake(node, x, o, how, open) {
  const job = o.job, fresh = o.made = o.made || [];
  if (typeof x.level === 'string' && x.card != null) { const st = open(), k = +x.card - 1, c = (job && job.level ? job.cards : fresh)[k]; return !!(c && Deck.level(c, x.level, x, dkBlock)); }
  if (Array.isArray(x.parts) && !x.block) x = { ...x, a: 'how', block: 'run', h: dkRunName(x) };
  if (typeof x.a === 'string' || typeof x.block === 'string') {
    const st = open(); if (st.cards.length >= 40) return true; const c = Deck.card({ ...x, re: job && job.re || '', own: job && job.wish || '', id: '' }, dkBlock, o.depth || 'mid', 'c' + shortId()), grown = o.grows; o.grows = null; if (!c) { if (grown) st.cards = st.cards.filter(y => y !== grown); return true; }
    if (job) { if (job.wish) c.a = 'own'; else if (job.a) c.a = job.a; job.got = (job.got || 0) + 1; } if (!st.base) st.base = c.base; if (grown) { fresh.push(Object.assign(grown, c, { id: grown.id, grows: '' })); return true; } fresh.push(c); const at = Deck.place(st.cards, c); if (job && at >= 0) job.first = job.first || c.id; return true;
  }
  if (Array.isArray(x.do) && fresh.length) { const c = fresh[fresh.length - 1], b = c.lv[c.base].b; if (!b || b.block !== 'run') return false; const say = typeof x.say === 'string' ? sents(x.say) : [], s = norm({ title: x.h, lines: (say.length ? say : [x.h]).map(t => ({ t, s: 0 })), q: typeof x.q === 'string' ? x.q : '', at: x.c, by: x.by, code: Stage.real(x.code, how && how.source || ''), in: x.in, do: Stage.doing(x.do, b), when: x.at, guess: x.guess }); if (s) b.steps.push(s); return true; }
  return false;
}
/* a card is on the screen from its headline on and grows there, entry by entry; nobody waits for its last word. A form that says
   something only as a whole is announced and comes in one piece */
const DKFORM = { sheet: 'terms', compare: 'table', asked: 'asked', do: 'steps', source: 'source', try: 'sim' };
function dkGrow(node, tail, o, open) {
  const x = Deck.half(tail), job = o.job; if (!x || x.card != null || x.level || job && job.level || x.block === 'run' || Array.isArray(x.parts) || typeof x.a !== 'string' || typeof x.h !== 'string' || !x.h.trim()) return false;
  let soon = ''; if (typeof x.block === 'string' && !(Deck.GROW.has(x.block) && dkBlock(x))) { soon = x.block; delete x.block; } else if (!x.block) soon = DKFORM[x.a] || 'pair';
  const st = open(), c = st.cards.length < 40 && Deck.card({ ...x, re: job && job.re || '', own: job && job.wish || '', id: '' }, dkBlock, o.depth || 'mid', 'c' + shortId()); if (!c) return false; const k = JSON.stringify([c.lv, soon]); if (k === o.grewK) return false; o.grewK = k; c.grows = soon || 'on'; if (job) c.a = job.wish ? 'own' : job.a || c.a;
  if (o.grows) Object.assign(o.grows, c, { id: o.grows.id }); else { o.grows = c; Deck.place(st.cards, c); if (job) job.first = job.first || c.id; } return true;
}
function dkGrown(node, o) { const st = node.world && node.world.stage; if (o.grows && st) st.cards = st.cards.filter(c => c !== o.grows); o.grows = null; }
/* a scene of the player: what it is called, which words of the message it is about, and what is said */
function dkStep(n, i) { const s = dkStops(n)[i]; if (!s) return null; if (s.k !== 'card') return { title: dkName(n, s), q: '', who: [], points: [], lines: [] }; const x = dkAt(s.c); return { title: s.f ? Stage.fill(s.f.s.title, null) : x.h, q: s.f && s.f.s.q || s.c.q, at: s.c.at, who: [], points: [x.say], lines: [] }; }
const dkName = (n, s) => s.k === 'cover' ? tt('inOne') : s.k === 'end' ? dw('stays') : s.k === 'wait' ? dw('makingA', dkJobName(s.job)) : dkAt(s.c).h;
const dkJobName = j => j.wish || (j.a ? dw(j.a) : dw(j.how || 'another'));
function dkLines(n, i) {
  const s = dkStops(n)[i], w = n.world, st = w.stage, kick = w.kick || w.title || n.title; if (!s) return []; if (s.k === 'cover') return [kick, ...(w.gist === kick ? [] : sents(w.gist))]; if (s.k === 'end') return [st.rule || kick, ...(st.not ? [st.not] : []), ...(st.hook ? [st.hook.t] : [])]; if (s.k === 'wait') return [];
  if (s.f) { const l = woSheetEl(), x = l && l.run && l.run.value ? l.run.value() : null; return [Stage.fill(s.f.s.title, x), ...s.f.s.lines.map(y => Stage.fill(y.t, x)), ...dkOver(s.f, s.c)]; } const x = dkAt(s.c); if (x.rich) return [x.h, ...dkTold(x.say).lines]; return [x.h, ...x.say.split(/\n+/).filter(y => y.trim()).flatMap(sents)];
}
/* after the words the eye gets its time; what waits for an answer stops the player */
async function dkLook(n, i, my) {
  const l = woSheetEl(), s = dkStops(n)[i]; if (!l || !s || s.k !== 'card') return; const x = dkAt(s.c), sec = l.page ? l.querySelector('[data-id="' + s.id + '"] .bk') : l.querySelector('.dk-r .bk'); if (!x.b || !sec || s.f) return;
  if (sec.hold) return 'hold'; if (sec.beat) { for (let k = 0; k < sec.beat.n; k++) { sec.beat.show(k); await woWaitFor(1500 / woRate(), my); if (my !== wo.tok) return; } sec.beat.show(-1); return; } await woWaitFor((DeckForms.LOOK[x.b.block] || 2500) / woRate(), my);
}

/* ---------- where somebody stands ---------- */
function dkMark(n, i) { brStood(n, i); const l = dkStops(n), s = l[i]; if (s) wo.spot = { id: s.id, j: s.j, next: s.k === 'wait' && s.job.first || (l[i + 1] || {}).id, node: n.id }; }
function dkHold(n) { const w = wo.spot; if (!w || w.node !== n.id) return; const i = Deck.find(dkStops(n), w); if (i >= 0 && i !== wo.i) { wo.i = wo.last = i; } else if (i < 0) { const j = jobsOf(n).find(q => q.id === w.id), k = j && j.first ? dkStops(n).findIndex(s => s.id === j.first) : -1; wo.i = wo.last = k >= 0 ? k : Math.min(wo.i, dkStops(n).length - 1); } }
/* a job has written its first card: whoever waits for it is there already */
function dkCame(n, j) { if (wo.on && wo.node === n && wo.spot && wo.spot.id === j.id && j.first) { const i = dkStops(n).findIndex(s => s.id === j.first); if (i >= 0) { wo.i = wo.last = i; dkMark(n, i); } } }
function dkGo(n, id) { const i = dkStops(n).findIndex(s => s.id === id); if (i >= 0) { if (wo.face === 'tree') woFace(false, true); woGo(i); } }

/* ---------- the bar: depth, angles, view ---------- */
/* Above the cards stands what is needed while reading: how deep. The rest (another way, the angles, slides or a page) waits behind one button */
function dkBar(n) {
  const bar = $('dkBar'), on = wo.on && wo.face === 'world' && woDeck(n); bar.hidden = !on; if (!on) { bar.dataset.k = ''; return; }
  const st = dkOf(n), list = dkStops(n), s = list[wo.i] || list[0], own = s.c && (s.c.re ? st.cards.find(c => c.id === s.c.re) || s.c : s.c), angles = [...new Set(st.cards.filter(c => !c.re).map(c => c.a))], off = Deck.offers(st.cards, st.offer), jobs = jobsOf(n), gen = genSet.has(n.id), now = s.k === 'card' ? own.a : s.k === 'wait' ? s.job.a : '';
  const k = JSON.stringify([n.id, !!cfg.bar, s.k === 'cover', !!n.temp, dkDepth(), dkView(n), leanOf(n), now, angles, off.map(x => x.a).join(), jobs.map(j => [j.id, j.err, j.got]), gen, cfg.lang]); if (bar.dataset.k === k) return; bar.dataset.k = k;
  const depth = segEl(Deck.DEPTHS.map(d => [d, dw(d)]), dkDepth(), dkSetDepth, dw('depth')); depth.classList.add('dk-depth'); [...depth.children].forEach((b, i) => { b.title = dw(Deck.DEPTHS[i] + 'T') + ' (↑ ↓)'; });
  const rail = el('div', 'dk-rail'); rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', dw('angles'));
  angles.forEach(a => { const first = st.cards.find(c => c.a === a && !c.re), b = btn(a === 'own' ? short(first.own || dw('own'), 26) : dw(a), () => dkGo(n, first.id), 'dk-a'); b.title = dkAt(first).h; b.setAttribute('aria-pressed', String(a === now)); rail.append(b); });
  jobs.filter(j => !j.re && !j.level && !j.got).forEach(j => { const b = btn(dkJobName(j), () => dkGo(n, j.id), 'dk-a busy'); b.setAttribute('aria-pressed', String(s.id === j.id)); rail.append(b); });
  const free = off.filter(x => !jobs.some(j => j.a === x.a && !j.re)); if (!gen) free.filter((x, i) => x.t || i < 2).slice(0, 3).forEach(x => { const b = btn('+ ' + dw(x.a), () => dkWant({ a: x.a, t: x.t }), 'dk-a add'); b.title = x.t || dw(x.a + '_d'); rail.append(b); });
  const more = btn(gen ? '+' : dw('more'), () => dkMenu(n), 'dk-a add'); more.id = 'dkMore'; more.title = dw('moreT'); more.setAttribute('aria-haspopup', 'true'); more.setAttribute('aria-expanded', 'false'); rail.append(more);
  const see = segEl([['slides', dw('slides')], ['page', dw('page')]], dkView(n), v => { if (dkView(n) === v) return; setCfg('view', v); wo.shown = ''; woPause(); dkShow(n, wo.i, 'view'); woAll(); woBar(); }, dw('view')); see.classList.add('dk-view'); [['slides', '<rect x="1.5" y="1.5" width="16" height="12"/>'], ['page', '<rect x="1.5" y="1" width="16" height="5"/><rect x="1.5" y="9" width="16" height="5"/>']].forEach(([v, x], i) => { const b = see.children[i]; b.title = dw(v) + ': ' + dw(v + 'T'); b.setAttribute('aria-label', dw(v)); b.innerHTML = '<svg viewBox="0 0 19 15" aria-hidden="true">' + x + '</svg>'; });
  const at = bar.querySelector('.dk-rail'), left = at ? at.scrollLeft : 0, had = document.activeElement && bar.contains(document.activeElement) ? [...bar.querySelectorAll('button')].indexOf(document.activeElement) : -1; const way = btn('', () => dkWays(n), 'dk-way'); way.id = 'dkWay'; way.append(el('b', '', tt('way_' + (leanOf(n) || 'show')))); way.title = dw('way') + ': ' + dw('wayT'); way.setAttribute('aria-label', dw('way') + ': ' + way.textContent); way.setAttribute('aria-haspopup', 'true'); way.setAttribute('aria-expanded', 'false'); const tune = btn(dw('tune') + (cfg.bar ? ' ▴' : ' ▾'), () => setCfg('bar', !cfg.bar), 'tk-link dk-tune'); tune.id = 'dkTune'; tune.title = dw('barT'); tune.setAttribute('aria-expanded', String(!!cfg.bar)); const turn = !gen && !n.temp && s.k !== 'cover' ? [brTurnB('dkTurn', null, b => { brTurnMenu(b, $('dkMenu'), brRest); dkMenuAt(b); })] : []; bar.replaceChildren(...(cfg.bar ? dkLearns(n) ? [way, ...turn, el('i'), see] : [way, depth, rail, see] : dkLearns(n) ? [...turn, el('i')] : [depth, ...turn, el('i')]), tune); rail.scrollLeft = left; if (had >= 0) { const b = bar.querySelectorAll('button')[had]; if (b) b.focus({ preventScroll: true }); }
  const cur = rail.querySelector('[aria-pressed=true]'); if (cur && (cur.offsetLeft < rail.scrollLeft || cur.offsetLeft + cur.offsetWidth > rail.scrollLeft + rail.clientWidth)) rail.scrollLeft = cur.offsetLeft - 30;
}
function dkMenu(n) {
  const st = dkOf(n), b = $('dkMore'); if (!b) return; menuOpen(b, $('dkMenu'), [...Deck.offers(st.cards, st.offer).map(x => [dw(x.a), x.t || dw(x.a + '_d'), () => dkWant({ a: x.a, t: x.t })]), [dw('wishT'), dw('own_d'), dkWish]]);
  dkMenuAt(b);
}
/* the same question in another way: a second explanation beside this one, or the one that is there already */
function dkWays(n) {
  const b = $('dkWay'), now = leanOf(n) || 'show'; if (!b) return; menuOpen(b, $('dkMenu'), WAYS.filter(w => w !== 'aim' && (w !== 'quick' || now === 'quick') && (w !== 'own' || cfg.tell === 'own')).map(w => [tt('way_' + w), tt('wayD_' + w), () => { if (w === now) return; if (genSet.has(n.id)) { note(tt('waitOther')); return; } if (w === 'world') { woTo('world'); return; } const b = brOf(n) || {}; woExplain({ ...dkOrigin(n), exact: true, tell: w, brief: { ...b, who: b.who || (dkOf(n).who || '') } }); }, w === now ? 'on' : ''])); dkMenuAt(b);
}
function dkMenuAt(b) {
  if (!$('dkMenu').hidden) { const r = b.getBoundingClientRect(), w = $('wo').getBoundingClientRect(), m = $('dkMenu'); m.style.top = r.bottom - w.top + 6 + 'px'; m.style.left = Math.max(10, Math.min(w.width - m.offsetWidth - 10, r.left - w.left)) + 'px'; m.style.right = 'auto'; m.style.maxHeight = w.bottom - r.bottom - 24 + 'px'; }
}
/* a lesson that is not right yet is written once more, with what somebody has to say about it */
function dkRefine() { mdHeld.wo = 'whole'; mdBar(); $('woQ').focus(); }
/* the question field takes a wish for once */
function dkWish() { wo.wish = true; mdBar(); $('woQ').placeholder = dw('wish'); $('woQgo').textContent = dw('wishGo'); $('woQ').focus(); }
function dkWished(q) { wo.wish = false; woNames(); $('woQgo').textContent = tt('askMore'); mdBar(); if (q) dkWant({ a: 'own', wish: q }); }
/* up and down: the same card, said more simply or more exactly. It was written together with the first one, so it is there at once */
function dkSetDepth(d) {
  const n = wo.node, was = dkDepth(); if (!Deck.DEPTHS.includes(d) || d === was || wo.on && woDeck(n) && dkLearns(n)) return; const play = wo.playing; if (play) woPause(); if (!wo.on || !woDeck(n)) { setCfg('depth', d); return; } dkHold(n); { const st = dkOf(n); st.at = d; if (st.field) brKnow(st.field, { who: d, by: true }); else setCfg('depth', d); if (!genSet.has(n.id)) saveTree(wo.t, n.id); }
  if (dkOf(n).cards.some(c => !c.lv[d]) && !genSet.has(n.id) && !jobsOf(n).some(j => j.level === d && !j.err) && !n.temp) dkWant({ level: d });
  wo.shown = ''; dkShow(n, wo.i, Deck.DEPTHS.indexOf(d) > Deck.DEPTHS.indexOf(was) ? 'down' : 'up'); woAll(); woBar(); woChips(); if (play) { wo.playing = true; woPlay(wo.i); }
}
/* the run once more, from the step that is shown */
const dkReplay = () => { const l = woSheetEl(), s = l && (l.page ? (l.querySelector('.dk-sec.on') || {}).run : l.run); if (s) s.again(); };
/* on slides up and down change the depth; a page is scrolled with them, as every page is */
const dkUpDown = v => { const l = woSheetEl(); if (l && (l.page || l.reads || dkLearns(wo.node))) l.scrollBy({ top: v * 140, behavior: reduceMo() ? 'auto' : 'smooth' }); else dkStepDepth(v); };
const dkStepDepth = v => { const d = Deck.DEPTHS[Deck.DEPTHS.indexOf(dkDepth()) + v]; if (d) dkSetDepth(d); };

/* ---------- a card ---------- */
function dkLayer(cls, how) {
  const st = $('woStage'), old = [...st.querySelectorAll('.wo-sc')], l = el('div', 'wo-sc dk ' + cls), back = wo.i < (wo.last || 0); wo.last = wo.i; st.append(l); old.forEach(x => x.remove());
  const from = { up: 'translateY(-22px)', down: 'translateY(22px)', fresh: '', view: '' }[how]; if (!reduceMo() && old.length && from !== '') l.animate([{ transform: from || `translateX(${back ? -34 : 34}px)`, opacity: .15 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2,.7,.2,1)' }); return l;
}
const dkSig = (n, s) => { const x = s.c && dkAt(s.c); return [n.id, s.k, s.id, x ? [dkDepth(), x.has, s.c.grows || '', JSON.stringify([x.h, x.say, x.b]).length, s.c.rich && !s.c.grows && s.c.draw ? 1 : 0, s.c.pic ? 1 : s.c.inking ? 2 : 0] : s.k === 'wait' ? s.job.err || '' : '', cfg.lang, document.documentElement.dataset.look, dkView(n), s.c && dkOf(n).src ? 'src' : ''].join('|'); };
function dkHead(c, tag) { if (c.story) return el('p', 'dk-k dk-part', dw('storyK')); if (c.rich && !c.re) { const l = dkOf(wo.node).cards.filter(x => x.rich && !x.re && !x.story); return el('p', 'dk-k dk-part', dw('part', l.indexOf(c) + 1, genSet.has(wo.node.id) ? 0 : l.length)); } const p = el('p', 'dk-k'), a = c.re ? (dkOf(wo.node).cards.find(x => x.id === c.re) || c).a : c.a; p.append(figEl(Deck.ANGLES[a], { size: 34, now: true, color: tkInks(wo.t)[0] }), el(tag || 'span', '', c.own ? short(c.own, 60) : dw(a))); if (c.re) p.append(el('i', '', dw(c.a === a ? 'another' : c.a).toLowerCase())); return p; }
/* what can be done with this very card; the answer comes in right behind it */
function dkActs(n, c, sec) {
  const d = el('div', 'dk-acts'), put = (k, f) => { const b = btn(dw(k), f, 'dk-act'); b.title = dw(k + 'T'); d.append(b); }; if (n.temp || c.story) return d; if (dkLearns(n)) put('simple', () => dkWant({ re: c.id, how: 'simple' })); put('another', () => dkWant({ re: c.id, how: 'another' })); put('ex', () => dkWant({ re: c.id, how: 'ex', a: 'example' })); put('draw', () => dkWant({ re: c.id, how: 'draw', a: 'picture' })); put('whyQ', () => dkWant({ re: c.id, how: 'whyQ', a: 'why' })); return d;
}
/* one thought has the whole screen, so what is small is set larger until the screen is used, and what is a little too long, smaller */
/* a card that is told step by step: a case that runs, or code and a drawing taken apart */
const dkSteps = b => !!b && (b.block === 'run' || b.block === 'walk');
/* what somebody may want to know beyond the card waits behind a click */
const dkMoreIn = (box, t) => { if (!t) return; const d = el('details', 'dk-more'), p = el('div'); t.split(/\n+/).filter(x => x.trim()).forEach(x => p.append(codeIn(el('p'), x))); d.append(el('summary', '', dw('moreK')), p); box.append(d); };
const DKOWN = new Set(['walk', 'pic', 'run', 'map', 'live', 'cycle', 'quad']);
function dkFit(r, s) {
  let was = ''; const fit = () => { if (!r.isConnected || !r.clientHeight) return; const k = r.clientWidth + 'x' + r.clientHeight; if (k === was) return; was = k; s.style.zoom = ''; if (getComputedStyle(r).overflowY === 'visible') return; for (const z of [1.34, 1.26, 1.18, 1.1, 1, .94, .88]) { s.style.zoom = z; if (r.scrollHeight <= r.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1) return; } s.style.zoom = ''; };
  if (window.ResizeObserver) new ResizeObserver(fit).observe(r); fit();
}
function dkDraw(host, b, n) { const s = el('section', 'bk ' + (b.block === 'talk' ? 'says' : b.block)); host.append(s); /* .talk is the whole screen of a conversation */ (DeckForms.DRAW[b.block] || BLOCK[b.block])(s, b); if (b.from) s.append(el('p', 'bk-from' + (b.from === 'memory' ? ' memory' : ''), tt('from_' + b.from))); shWords(s, n); return s; }
/* this depth is not written yet: said on the card, and shown as soon as it comes */
function dkMissing(n, c, x) { if (x.has) return null; const busy = genSet.has(n.id) || jobsOf(n).some(j => j.level === dkDepth() && !j.err), p = el('p', 'dk-miss', dw(busy ? 'levelWait' : 'levelNone') + ' '); if (!busy && !n.temp) p.append(btn(dw('levelMake'), () => { dkWant({ level: dkDepth() }); wo.shown = ''; dkShow(n, wo.i, 'fresh'); woAll(); }, 'tk-link')); return p; }
function dkShow(n, i, how) {
  const list = dkStops(n), s = list[i]; if (!s) return; shTip(); $('woCast').hidden = true; wo.shown = n.id + '|' + i; dkMark(n, i); dkBar(n); const l0 = woSheetEl();
  if (dkView(n) === 'page') { dkPage(n, list, i, how); woQuote(true); dkPens(n); return; }
  const sig = dkSig(n, s); if (l0 && l0.dk && l0.dataset.sig === sig && how !== 'fresh') { const back = i < (wo.last || 0); wo.last = i; if (s.f && l0.run) l0.run.go(s.j, !back); woQuote(true); return; }
  if (s.c && (s.c.rich || dkPicData(s.c))) { dkRead(n, s.c, l0, sig, how); woQuote(true); dkPens(n); return; }
  if (s.k === 'cover') dkCover(n, dkLayer('ds-cover', how)); else if (s.k === 'end') dkEnd(n, dkLayer('ds-end', how)); else if (s.k === 'wait') dkWaitCard(n, s.job, dkLayer('ds-waits gb', how));
  else {
    const c = s.c, x = dkAt(c), b = x.b, soon = !b && c.grows, l = dkLayer((!b && !soon ? 'ds-only' : dkLearns(n) || (b ? DeckForms.over(b) : DeckForms.WIDE.has(soon)) || b && b.block === 'run' && Math.max(...b.parts.map(p => p.at[0])) > 2 ? 'ds-over' : 'ds-side') + (b ? ' f-' + b.block + (b.block === 'walk' && b.code && b.scene ? ' two' : '') : '') + (c.grows ? ' grows' : '') + ' ' + (Object.keys(Deck.ANGLES).indexOf(c.a) % 2 ? 'gb' : 'ga'), how), left = el('div', 'dk-l'), text = el('div', 'dk-t'), h = el('h2'), say = el('div', 'dk-say');
    left.append(dkHead(c)); h.style.setProperty('--n', x.h.length); text.append(h, say); left.append(text); const miss = dkMissing(n, c, x), foot = el('div', 'dk-foot'); if (c.at) foot.append(el('p', 'wo-loc', c.at)); foot.append(dkActs(n, c)); if (miss) text.append(miss); left.append(foot); l.append(left);
    if (b) { const r = el('div', 'dk-r'); l.append(r); const sec = dkDraw(r, b, n); if (!DKOWN.has(b.block) && !c.grows) dkFit(r, sec); if (dkSteps(b) && s.f) { l.run = sec; const fill = (j, v) => dkRunSay(n, sec.fs[j], v, h, say, c); sec.say = fill; sec.pick = j => { woPause(); const k = dkStops(n).findIndex(q => q.id === c.id && q.j === j); if (k >= 0) { wo.i = wo.last = k; wo.shown = n.id + '|' + k; dkMark(n, k); sec.go(j, true); woAll(); woBar(); woQuote(true); } }; sec.go(s.j, how !== 'fresh'); } }
    else if (soon) l.append(dkSoon()); else if (kolaz()) { const art = el('div', 'dk-art'); art.append(figEl(Press.named(x.h) || Press.pick(x.h, null, Press.hash(c.id)), { size: 260, move: true, color: tkInks(wo.t)[1] })); l.append(art); }
    if (!(dkSteps(b) && s.f)) { shText(h, [x.h]); if (x.say) dkSayIn(say, x.say, x.rich); shWords(left, n); dkMoreIn(text, x.more); }
  }
  const l = woSheetEl(); l.dk = true; l.dataset.sig = sig; l.dataset.card = s.c ? s.c.id : ''; woQuote(true); if (dkLearns(n)) dkPens(n);
}
/* ---------- a chapter of a lesson ----------
   It is read like a page: the headline, the text in its parts, and below it a picture of this very thing. What is still being written grows
   where it stands, so nobody loses the line that they are reading */
function dkRead(n, c, l0, sig, how) {
  let l = l0 && l0.dk && l0.reads === c.id ? l0 : null; const x = dkAt(c), fresh = !l;
  if (fresh) { l = dkLayer('ds-read ' + (dkOf(n).cards.indexOf(c) % 2 ? 'gb' : 'ga'), how); l.dk = true; l.reads = c.id; l.dataset.card = c.id; }
  const top = l.scrollTop, a = el('div', 'dk-l'), t = el('div', 'dk-t'), h = el('h2'), say = el('div', 'dk-say'), pic = !c.grows && c.rich && dkPic(c), plate = dkPlate(c), foot = el('div', 'dk-foot'); h.style.setProperty('--n', x.h.length); shText(h, [x.h]); dkSayIn(say, x.say, true); const who = c.rich && !c.story && dkLegend(n), miss = !c.rich && dkMissing(n, c, x); t.append(h, ...(who ? [who] : []), ...(plate ? [plate] : []), say, ...(miss ? [miss] : []), ...(pic ? [pic] : []), ...[dgSrcLine(n, c)].filter(Boolean)); a.classList.toggle('pl', !!plate); if (c.at) foot.append(el('p', 'wo-loc', c.at));
  if (c.grows) t.append(el('p', 'dk-soon', dw('making') + '…')); else { const list = dkStops(n), k = list.findIndex(s => s.id === c.id), nx = list[k + 1]; foot.append(dkActs(n, c)); if (nx && dkLearns(n)) { const b = btn('', () => woGo(k + 1), 'btn dk-next'); b.append(el('b', '', dw('nextOne')), codeIn(el('span'), nx.k === 'card' ? dkAt(nx.c).h : dkName(n, nx))); foot.append(b); } } a.append(dkHead(c), t, foot); shWords(a, n); l.replaceChildren(a); l.dataset.sig = sig; if (!fresh) l.scrollTop = top;
}
/* the example of a lesson, at hand in every chapter: nobody has to remember what the first page said */
const dkStory = n => { const c = woDeck(n) && dkOf(n).cards.find(x => x.story); if (!c) return null; const items = [], say = dkAt(c).say.split('\n').filter(l => { const m = /^- \*\*(.+?)\*\*: (.+)$/.exec(l); if (m) items.push({ n: m[1], is: m[2] }); return !m; }).join('\n').trim(); return { say, items }; };
function dkLegend(n) {
  const s = dkStory(n); if (!s || !s.items.length) return null; const d = el('details', 'dk-legend'), top = el('summary'), names = el('span', '', s.items.map(x => x.n).join(' · ')), l = el('dl'); d.open = !!cfg.legend; top.title = dw('legendT'); top.append(el('b', '', dw('legend')), names);
  s.items.forEach(x => l.append(codeIn(el('dt'), x.n), codeIn(el('dd'), x.is))); const say = el('div', 'dk-tale'); if (s.say) Shot.rich(say, s.say); d.append(top, say, l); d.addEventListener('toggle', () => { if (d.isConnected && !!cfg.legend !== d.open) { cfg.legend = d.open; put('cfg', cfg); } }); return d;
}
/* the text of a chapter as elements, and as the lines that the voice reads: one for each paragraph and each point, none for code */
let dkToldOf = null;
function dkTold(text) {
  if (dkToldOf && dkToldOf.text === text && dkToldOf.box.childNodes.length) return dkToldOf; const box = Shot.rich(el('div'), text), lines = [];
  box.querySelectorAll('p, li').forEach(e => { const s = el('span'), own = [...e.childNodes].filter(x => !/^(OL|UL|PRE|DIV)$/.test(x.nodeName)); if (!own.length) return; e.insertBefore(s, own[0]); s.append(...own); e.dataset.say = '1'; const t = s.textContent.replace(/\s+/g, ' ').trim(); lines.push(/[.!?:…]$/.test(t) ? t : t + '.'); });
  return dkToldOf = { text, box, lines };
}
/* The picture from the engravings, which comes with the chapter and stands above its words. It is made once: the page is built anew with every
   line that is written, and the picture only moves over */
const dkPlates = new WeakMap();
/* what the picture of a card holds: that of a chapter, or the form "pic" of a card at this depth */
const dkPicData = c => { if (c.pic) return c.pic; const b = dkAt(c).b; return b && b.block === 'pic' ? b.pic : null; };
function dkPlate(c) {
  const data = dkPicData(c);
  if (cfg.draw === false && cfg.answer === 'text') return null; if (!data) return c.inking ? el('div', 'sx-plate dk-plate on', dw('drawing')) : null; const k = JSON.stringify(data) + cfg.lang + document.documentElement.dataset.look, was = dkPlates.get(c); if (was && was.k === k) return was.e;
  const e = el('div', 'sx-plate dk-plate'); dkPlates.set(c, { k, e }); Plate.draw(e, data, { lang: cfg.lang, still: reduceMo() }); return e;
}
/* The picture of a chapter is drawn when somebody comes near it, by the quicker model, and kept with the lesson */
const dkPen = new Map(), dkPicOf = c => { const p = dkPen.get(c.id); return c.svg || p && p.svg || ''; };
function dkPic(c) {
  if (!c.draw && !c.svg || c.pic && !c.svg || c.nopic || cfg.draw === false && !c.svg) return null; const f = el('figure', 'sx-pic dk-pic'), box = el('div', 'sx-canvas'); f.dataset.pic = c.id; f.append(box, el('figcaption')); dkPicIn(f, c); return f;
}
function dkPicIn(f, c) { const s = dkPicOf(c); f.classList.toggle('busy', !c.svg); if (s) Shot.picture(f.firstChild, s, c.seen || c.draw); codeIn((f.lastChild.replaceChildren(), f.lastChild), c.svg ? c.seen || '' : dw('drawing')); }
function dkPicNew(c) { document.querySelectorAll('#woStage [data-pic="' + c.id + '"]').forEach(f => { if (c.nopic && !c.svg) f.remove(); else dkPicIn(f, c); }); }
function dkPens(n) {
  if (!woDeck(n) || n.temp) return; const l = dkOf(n).cards, s = dkStops(n)[wo.i], at = s && s.c ? Math.max(0, l.indexOf(s.c)) : 0; l.slice(at, at + 3).filter(c => c.rich && c.draw && !c.pic && !c.svg && !c.grows && !c.nopic && !dkPen.has(c.id)).slice(0, Math.max(0, 2 - dkPen.size)).forEach(c => dkDrawIt(wo.t, n, c));
}
async function dkDrawIt(t, n, c, o = {}) {
  if (cfg.draw === false) return; const pen = { svg: '' }, x = o.x || Deck.at(c, c.base), news = o.news || dkPicNew; dkPen.set(c.id, pen); news(c);
  try {
    const p = Shot.drawing({ lang: cfg.lang, of: c.draw, about: x.h + '\n' + x.say }), r = await callAI(p, { src: tk.src, kind: 'draw', onText: ({ text }) => { const s = Shot.svgOf(text); if (s.length > pen.svg.length + 160) { pen.svg = s.slice(0, s.lastIndexOf('>') + 1); news(c); } } }), got = Shot.read(r.text, {}); addUsage(t, r, p);
    if (got.svg && Shot.picture(el('div'), got.svg)) { c.svg = got.svg; c.seen = got.h; } else c.nopic = true;
  } catch (e) { c.nopic = true; } // the words stand, and "Draw it" asks again
  dkPen.delete(c.id); if (c.svg && o.keep) o.keep(c); if (c.svg && t.nodes[n.id]) saveTree(t, n.id); news(c); if (wo.on && wo.node === n) (o.more || dkPens)(n);
}
/* A scene of the World gets a picture of its own too: the place, and in it the things that stand for the real ones. The moving picture made of ready forms
   stands there from the first moment, and stays one click away */
const wdCards = new WeakMap();
function wdOf(n, i) {
  const s = n.slides[i - woHead(n)], w = n.world; if (!s || !w || !w.place || woDeck(n) || woEach(n) || s.plate && !s.pic) return null; let c = wdCards.get(s); if (c) return c;
  const cast = w.cast || [], who = (s.who.length ? s.who.map(k => cast[k]) : cast).filter(Boolean), say = s.lines.map(x => x.t).join(' '), fact = s.points.join(' ');
  c = { id: n.id + '-' + i, svg: s.pic || '', seen: s.seen || '', s, draw: `One moment in an imagined place, "${w.place}"${s.spot ? ', at "' + s.spot + '"' : ''}: ${s.title}. ${say}${who.length ? ' What stands for what: ' + who.map(x => `${x.a} = ${x.r}`).join('; ') + '.' : ''} Draw this place and these things, so that one sees what happens in it, and write the real name in small letters under each thing that stands for one.`.slice(0, 690), x: { h: s.title, say: say + (fact ? '\nWhat it really is: ' + fact : '') } };
  wdCards.set(s, c); return c;
}
function wdPens(n) {
  if (n.temp || cfg.draw === false || !wo.on || wo.node !== n) return; const at = Math.max(wo.i, woHead(n));
  for (let i = at; i < at + 2 && dkPen.size < 2; i++) { const c = wdOf(n, i); if (c && !c.svg && !c.nopic && !dkPen.has(c.id)) dkDrawIt(wo.t, n, c, { x: c.x, news: wdNew, more: wdPens, keep: () => { c.s.pic = c.svg; c.s.seen = c.seen; } }); }
}
function wdNew(c) { document.querySelectorAll('#woStage [data-scene="' + c.id + '"]').forEach(f => wdIn(f, c)); }
function wdIn(f, c) {
  const pic = f.parentNode, s = dkPicOf(c), is = !!s && Shot.picture(f.firstChild, s, c.seen || c.s.title), off = wo.moving && !!c.svg; if (!pic) return;
  f.hidden = !is || off; pic.classList.toggle('drawn', is && !off); codeIn((f.lastChild.replaceChildren(), f.lastChild), c.seen || ''); const b = pic.querySelector('.wd-alt'); b.hidden = !c.svg && !dkPen.has(c.id); b.disabled = !c.svg; b.textContent = c.svg ? dw(off ? 'toDrawn' : 'toMoving') : dw('drawing');
}
function wdPut(pic, n) {
  const c = wdOf(n, wo.i); if (!c || cfg.draw === false && !c.svg) return; const f = el('figure', 'sx-pic wd'), b = btn('', () => { wo.moving = !wo.moving; wdIn(f, c); }, 'tk-link wd-alt'); f.dataset.scene = c.id; f.append(el('div', 'sx-canvas'), el('figcaption')); pic.append(f, b); wdIn(f, c); wdPens(n);
}
/* a lesson as it is being written */
function dkLearn(t, node, text, o, how, end) {
  const x = Deck.lesson(text, end); if (x.aim && !o.whom) brTold(node, x.aim, o); if (!x.kick) return;
  if (!node.world) {
    if (!x.gist && !x.ready) { if (!node.early) woShowLine(t, node, { kick: x.kick }, o, how); return; }
    node.world = worldOf({ kick: Deck.print(x.kick), gist: Deck.print(x.gist || x.kick), title: o.q ? short(o.q, 60) : node.title, stage: { lean: 'learn' } }); if (!node.world) return; brPut(node, o); woNews(t, node, true);
  } else if (!o.job && x.gist && node.world.gist !== x.gist) { node.world.gist = Deck.print(x.gist).slice(0, 700); const g = wo.on && wo.node === node && $('woStage').querySelector('.wo-gist'); if (g) shText((g.replaceChildren(), g), sents(node.world.gist)); }
  if (x.story && x.story.whole && !o.told && (x.story.say || x.story.items.length)) {
    o.told = true; const c = Deck.card({ a: 'known', rich: true, story: true, h: dw('storyH'), say: [x.story.say, x.story.items.map(i => `- **${i.n}**: ${i.is}`).join('\n')].filter(Boolean).join('\n\n'), pic: x.story.pic, id: '' }, dkBlock, o.depth || 'mid', 'c' + shortId()); if (c) { dkOf(node).cards.unshift(c); woNews(t, node); }
  }
  if (dkChapters(node, x.cards, o)) woNews(t, node);
  const e = x.tail; if (!e || o.ended) return; o.ended = true; const st = dkOf(node), S = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '', q = e.quiz && Deck.card({ a: 'check', block: 'quiz', h: dw('quizH'), ask: e.quiz.ask, options: e.quiz.options, id: '' }, dkBlock, o.depth || 'mid', 'c' + shortId());
  if (q) st.cards.push(q); st.words = Stage.wordsOf(e.words); st.rule = Deck.print(S(e.rule, 200)); st.not = Deck.print(S(e.not, 260)); st.hook = Deck.hook(e.hook); st.ways = brWay(e.ways); dgTail(node, e, o); node.world.next = (Array.isArray(e.next) ? e.next : []).filter(q => typeof q === 'string' && q.trim()).map(q => q.trim().slice(0, 120)).slice(0, 3);
  if (S(e.title, 70)) { node.world.title = S(e.title, 70); woNamed(t, node); if (wo.on && wo.node === node) woTitle(); } woNews(t, node);
}
/* the chapters that have come so far, each in its place: those of the lesson itself, or those that somebody has asked for at one of them */
function dkChapters(n, list, o) {
  const st = dkOf(n), job = o.job, mine = o.chapters = o.chapters || []; let news = false;
  list.slice(0, 24).forEach((x, i) => {
    const k = [x.h, x.say, x.draw, x.whole, x.pic ? 1 : x.inking ? 2 : 0].join('|'), was = mine[i]; if (was && was.k === k) return; const c = Deck.card({ a: 'core', rich: true, h: x.h, say: x.say, draw: x.draw, pic: x.pic, re: job && job.re || '', own: job && job.wish || '', id: '' }, dkBlock, o.depth || 'mid', 'c' + shortId()); if (!c) return;
    c.grows = x.whole ? '' : 'on'; if (x.inking) c.inking = true; news = true; if (was) { Object.assign(was.c, { lv: c.lv, draw: c.draw, grows: c.grows, inking: c.inking }, c.pic && !was.c.pic ? { pic: c.pic } : {}); was.k = k; } else { mine.push({ k, c }); if (!st.base) st.base = c.base; Deck.place(st.cards, c); if (job) { job.first = job.first || c.id; job.got = (job.got || 0) + 1; } }
  });
  return news;
}
const dkSoon = () => { const r = el('div', 'dk-r'), p = el('p', 'dk-soon', dw('making') + '…'); r.append(p); return r; };
/* sentences as spans that the voice can follow; a new line of the model stays a new line */
function dkSayIn(box, t, rich) { if (rich) { box.classList.add('sx-say'); box.replaceChildren(...dkTold(t).box.childNodes); dgMark(box); return box; } t.split(/\n+/).filter(x => x.trim()).forEach(x => box.append(shText(el('p'), sents(x)))); return box; }
/* what the whole run shows: at the first step, and at every step once somebody asked for another depth, because that is where it was written */
const dkOver = (f, c) => { const x = dkAt(c), d = dkDepth(); return x.say && (d !== c.base && x.has || f.j === 0 && (x.b.block === 'walk' || f.c === x.b.cases[0].id)) ? sents(x.say.replace(/\n+/g, ' ')) : []; };
function dkRunSay(n, f, v, h, say, c) {
  const s = f.s, at = el('p', 'wo-at'); if (s.when) at.append(el('time', '', Stage.fill(s.when, v))); if (s.by && !f.first) at.append(el('b', '', tt('by_' + s.by))); if (f.first && f.same) at.append(el('i', '', tt('sameStart'))); if (s.guess) at.append(el('u', '', tt('unsure')));
  h.replaceChildren(); shText(h, [Stage.fill(s.title, v)]); say.replaceChildren(...(at.childElementCount ? [at] : [])); say.append(shText(el('p'), s.lines.map(y => y.t), v)); if (s.code) say.append(el('pre', 'sh-code', s.code)); if (s.at) say.append(el('p', 'wo-loc', s.at)); dkMoreIn(say, s.more); const over = el('div', 'dk-over'); over.append(el('b', '', dkAt(c).h)); if (dkOver(f, c).length) over.append(shText(el('p'), dkOver(f, c))); say.append(over); shWords(say, n); if (!wo.playing) woAll();
}

/* ---------- the first and the last card, and one that is being made ---------- */
function dkCover(n, l) {
  if (dkLearns(n)) l.classList.add('dk-learns');
  const w = n.world, kick = w.kick || w.title || n.title, a = el('div', 'dk-l'), h = el('h1', 'kick'), r = el('div', 'dk-r'); h.style.setProperty('--n', kick.length); shText(h, [kick]); a.append(el('p', 'wo-kick', tt('inOne')), h); if (w.gist && w.gist !== kick) a.append(el('p', 'dk-whom'), shText(el('p', 'wo-gist'), sents(w.gist))); a.append(el('dl', 'dk-words'), el('div', 'dk-foot')); r.append(el('div', 'dk-came'), el('ol', 'dk-toc')); l.append(a, r); shWords(a, n); dkCoverFill(n, l);
}
/* the figure on which the picture of each card turns, small beside its headline on the first page: one that no other card has, where there is one */
const dkMinis = cards => { const used = new Set(); return new Map(cards.map(c => { const p = dkPicData(c), l = p && p.panels ? p.who.map(w => w.f).filter(Boolean) : p ? [...p.items.filter(y => y.x === 'main' || y.x === 'bad'), ...(p.of ? [p.of] : []), ...p.items].map(y => y.f) : [], f = l.find(y => !used.has(y)) || l[0] || ''; used.add(f); return [c.id, f]; })); };
function dkCoverFill(n, l) {
  const st = dkOf(n), came = l.querySelector('.dk-came'), toc = l.querySelector('.dk-toc'), foot = l.querySelector('.dk-foot'), gen = genSet.has(n.id); if (!came || !toc) return; brWhomLine(n, l.querySelector('.dk-whom')); const ck = JSON.stringify([st.came, cfg.lang]);
  /* the words that will be used, said at the start and not only under a click; who has them in the head goes on */
  const book = l.querySelector('.dk-words'), bk = JSON.stringify([st.words, cfg.lang]); if (book && book.dataset.k !== bk) { book.dataset.k = bk; const list = (st.words || []).filter(x => x.w && x.is); book.hidden = !list.length; book.setAttribute('aria-label', dw('wordsK')); book.replaceChildren(...(list.length ? [el('p', '', dw('wordsK')), ...list.map(x => { const d = el('div'); d.append(codeIn(el('dt'), x.w), codeIn(el('dd'), x.is)); return d; })] : [])); }
  if (came.dataset.k !== ck) { came.dataset.k = ck; came.replaceChildren(...(st.came.length ? [shCame(n)] : [])); }
  const cards = st.cards, mini = dkMinis(cards), k = JSON.stringify([cards.map(c => [c.id, dkAt(c).h, mini.get(c.id)]), gen, cfg.lang]); if (toc.dataset.k === k) return; toc.dataset.k = k; toc.classList.toggle('many', cards.length > 7);
  toc.replaceChildren(...cards.map(c => { const li = el('li', c.re ? 'sub' : c.story ? 'story' : ''), b = el('button'), t = el('span'); b.type = 'button'; b.append(...(c.rich && !c.own ? c.story ? [el('i', '', dw('storyK'))] : [] : [el('i', '', c.own ? short(c.own, 30) : dw(c.a))]), codeIn(t, dkAt(c).h)); const f = mini.get(c.id); if (f) { b.classList.add('pic'); b.append(figEl(f, { size: 62, color: tkInks(wo.t)[cards.indexOf(c) % 2] })); } b.onclick = () => dkGo(n, c.id); li.append(b); return li; }), ...(gen ? [el('li', 'gen', dw('making') + '…')] : []));
  if (foot) { const go = cards.length ? btn(dkLearns(n) ? dw('learnGo') : gen ? dw('start') : dw('startN', cards.length), () => dkGo(n, cards[0].id), 'btn dk-go') : null; foot.replaceChildren(...(go ? [go] : []), ...(matchMedia('(pointer:coarse)').matches || !cards.length ? [] : [el('p', 'dk-keys', dw(dkLearns(n) ? 'keysL' : 'keys'))])); }
}
function dkEnd(n, l) {
  const st = dkOf(n), w = n.world, a = el('div', 'dk-l'), h = el('h2'), said = st.rule || w.kick, r = el('div', 'dk-r'), t = el('div', 'dk-t'); h.style.setProperty('--n', said.length); shText(h, [said]); t.append(h); if (st.not) { const p = el('p', 'dk-not'); p.append(el('i', '', dw('notThis') + ' ')); const q = el('span'); q.dataset.say = '1'; q.append(codeIn(el('span'), st.not)); p.append(q); t.append(p); }
  const hk = Deck.hook(st.hook); if (hk) { const d = el('div', 'dk-hook'), x = el('div'), q = el('p'); q.dataset.say = '1'; q.append(codeIn(el('span'), hk.t)); x.append(el('i', '', dw('hookK')), q); d.append(figEl(Press.named(hk.f) || Press.pick(hk.t), { size: 112, move: true, color: tkInks(wo.t)[0] }), x); t.append(d); }
  a.append(el('p', 'wo-kick', dw('stays')), t); if (w.todo) { const p = el('p', 'wo-todo'); p.append(el('b', '', tt('move'))); t.append(codeIn(p, w.todo)); } if (st.made && st.made.length) t.append(el('p', 'dk-made', tt('madeK') + ' ' + st.made.join(', '))); l.append(a, r);
  /* after a lesson: what somebody would ask next, a branch of its own each time, and the way back to what it all began with */
  if (!n.temp && dkLearns(n)) {
    r.append(...brEnd(n)); const g = el('div', 'dk-on'), q = (w.next || []).filter(Boolean).slice(0, 3), up = woWayUp(n), root = up[0], from = up[up.length - 1]; if (q.length) r.append(el('h3', '', dw('askNext')), g);
    q.forEach(x => { const row = el('div'), b = btn(x, () => woAskQ(x), 'dk-q'), l = btn(tt('learn'), () => woLearn({ q: x, parent: n.id, turn: mapTurn(n) }), 'dk-act'); l.title = tt('learnT'); row.append(b, l); g.append(row); });
    const back = el('div', 'dk-back'); if (from && from !== root) back.append(btn('← ' + short(from.title, 40), () => woOpen(from.id), 'btn')); else if (root && root.world) back.append(btn('← ' + tt('mainT'), () => woOpen(root.id), 'btn')); back.append(btn(tt('treeB'), () => woFace(true), 'sm')); const fix = btn(dw('refine'), dkRefine, 'sm'); fix.title = dw('refineT'); back.append(fix); if (wo.t && tk.turns.length && !tkTopic()) back.append(btn(tt('toTalk'), () => woClose(), 'sm')); r.append(back);
  } else if (!n.temp) { r.append(...brEnd(n)); const g = el('div', 'dk-tiles'); Deck.offers(st.cards, st.offer).slice(0, 8).forEach(x => { const b = el('button', 'dk-tile'); b.type = 'button'; const s = el('span'); s.append(el('b', '', dw(x.a)), el('small', '', x.t || dw(x.a + '_d'))); b.append(figEl(Deck.ANGLES[x.a], { size: 46, color: tkInks(wo.t)[0] }), s); b.onclick = () => dkWant({ a: x.a, t: x.t }); g.append(b); }); const b = el('button', 'dk-tile'), s = el('span'); b.type = 'button'; s.append(el('b', '', dw('wishT')), el('small', '', dw('own_d'))); b.append(figEl(Deck.ANGLES.own, { size: 46, color: tkInks(wo.t)[0] }), s); b.onclick = dkWish; g.append(b); r.append(el('h3', '', dw('seeAlso')), g); }
  const ties = woTies(n); if (ties.length) { const p = el('p', 'dk-ties'); p.append(el('i', '', tt('tiesK') + ' '), ...ties.map(([x, how]) => btn(x.title + (how ? ' · ' + how : ''), () => woOpen(x.id), 'tk-link'))); r.append(p); } shWords(a, n);
}
function dkWaitCard(n, j, l) {
  const d = el('div', 'dk-wait'), g = el('div'); d.append(figEl(Deck.ANGLES[j.a] || 'lens', { size: 200, move: !j.err, now: true, dur: 1.3 }), el('h2', '', j.err ? dw('failed') : dw('makingA', dkJobName(j))), el('p', '', j.err ? j.err : j.t || dw('goOn')));
  if (j.err) g.append(btn(dw('again'), () => { j.err = ''; dkRun(n, j); wo.shown = ''; dkShow(n, wo.i, 'fresh'); }, 'btn'), btn(dw('dropIt'), () => dkDrop(n, j), 'sm')); else g.append(btn(dw('cancel'), () => dkDrop(n, j), 'sm')); d.append(g); l.append(d);
}

/* ---------- all cards on one page; the player goes down the page with the voice ---------- */
function dkPage(n, list, i, how) {
  let l = woSheetEl(); const sig = [n.id, cfg.lang, document.documentElement.dataset.look, 'page'].join('|');
  if (!l || !l.page || l.dataset.sig !== sig) { l = dkLayer('pg', 'view'); l.page = true; l.dk = true; l.dataset.sig = sig; const c = el('section', 'dk-sec ds-cover'); c.dataset.id = 'cover'; dkCover(n, c); l.append(c); how = how || 'view'; dkFollow(n, l); }
  dkPageFill(n, l, list); const s = list[i], sec = l.querySelector('[data-id="' + s.id + '"]'), back = i < (wo.last || 0); wo.last = i; l.querySelectorAll('.dk-sec').forEach(x => x.classList.toggle('on', x === sec)); if (s.f && sec && sec.run) sec.run.go(s.j, !back && how !== 'fresh');
  if (sec && how !== 'fresh') { l.quiet = performance.now() + 900; const y = sec.offsetTop - (i ? 14 : 200); if (how === 'view' || reduceMo()) l.scrollTop = Math.max(0, y); else l.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); }
}
/* read by scrolling, the page takes the player along: play, the arrows and the depth then speak of the card before the eyes */
function dkFollow(n, l) {
  let due = 0; const see = () => {
    due = 0; if (!l.isConnected || wo.node !== n || wo.playing || performance.now() < (l.quiet || 0)) return;
    const secs = [...l.querySelectorAll('.dk-sec')], y = l.scrollTop, line = y + l.clientHeight * .3, end = y + l.clientHeight >= l.scrollHeight - 4, sec = end ? secs[secs.length - 1] : secs.filter(x => x.offsetTop <= line).pop(); if (!sec || sec.classList.contains('on')) return;
    const list = dkStops(n), i = list.findIndex(s => s.id === sec.dataset.id && (s.j == null || !sec.run || s.j === (sec.run.now || 0))); if (i < 0 || i === wo.i) return; wo.i = wo.last = i; wo.k = 0; wo.shown = n.id + '|' + i; dkMark(n, i); secs.forEach(x => x.classList.toggle('on', x === sec)); woAll(); woBar(); dkPens(n);
  };
  l.addEventListener('scroll', () => { if (!due) due = setTimeout(see, 120); }, { passive: true });
}
function dkPageFill(n, l, list) {
  const st = dkOf(n), want = [...new Map(list.map(s => [s.id, s])).values()]; dkCoverFill(n, l.firstChild); let at = l.firstChild;
  want.slice(1).forEach(s => {
    const sig = dkSig(n, s); let sec = l.querySelector('[data-id="' + s.id + '"]');
    if (!sec || sec.dataset.sig !== sig) {
      const x = el('section', 'dk-sec ds-' + s.k); x.dataset.id = s.id; x.dataset.sig = sig; if (sec) sec.replaceWith(x); sec = x;
      if (s.k === 'end') dkEnd(n, x); else if (s.k === 'wait') dkWaitCard(n, s.job, x); else {
        const c = s.c, v = dkAt(c), b = v.b, a = el('div', 'dk-l'), t = el('div', 'dk-t'), h = el('h2'), say = el('div', 'dk-say'), run = dkSteps(b) && s.f; if (c.re) x.classList.add('ds-sub'); a.append(dkHead(c)); t.append(h, say); a.append(t); const m = dkMissing(n, c, v); if (m) t.append(m); if (c.at) a.append(el('p', 'wo-loc', c.at)); a.append(dkActs(n, c)); x.append(a); if (!run) { shText(h, [v.h]); if (v.say) dkSayIn(say, v.say, v.rich); shWords(a, n); if (c.rich) { const p = dkPic(c), u = dgSrcLine(n, c); if (p) t.append(p); if (u) t.append(u); } } const pl = dkPlate(c); if (pl) say.before(pl);
        if (at) at.after(x); if (b && b.block !== 'pic') { const r = el('div', 'dk-r'); x.append(r); const q = dkDraw(r, b, n); if (run) { x.run = q; q.say = (j, y) => dkRunSay(n, q.fs[j], y, h, say, c); const nav = el('div', 'df-steps'), move = d => q.pick(Math.max(0, Math.min(q.fs.length - 1, (q.now || 0) + d))); q.pick = j => { woPause(); q.now = j; const k = dkStops(n).findIndex(y => y.id === c.id && y.j === j); if (k >= 0) { wo.i = wo.last = k; wo.shown = n.id + '|' + k; dkMark(n, k); } q.go(j, true); woAll(); woBar(); }; const go = q.go; q.go = (j, mv) => { q.now = j; go(j, mv); num.textContent = dw('stepOf', j + 1, q.fs.length); }; const num = el('span'); nav.append(btn('‹', () => move(-1), 'df-b'), btn(dw('nextOne'), () => move(1), 'df-n'), num); r.append(nav); q.go(0, false); } }
      }
    }
    if (at.nextElementSibling !== sec) at.after(sec); at = sec;
  });
  [...l.children].forEach(x => { if (!want.some(s => s.id === x.dataset.id)) x.remove(); }); if (!wo.playing) l.querySelectorAll('[data-say] span').forEach(s => { s.className = 'done'; });
}
/* something new was written: only what has changed is drawn again */
function dkFresh(n) {
  if (!wo.on || wo.node !== n || wo.face !== 'world' || !woDeck(n)) return; const l = woSheetEl(), list = dkStops(n), s = list[wo.i]; dkBar(n); if (!l || !l.dk || !s) return;
  if (l.page) { dkPageFill(n, l, list); return; } if (s.k === 'cover') { dkCoverFill(n, l); return; } if (l.dataset.sig !== dkSig(n, s)) { const at = ['', '.dk-l', '.dk-r'].map(q => (q ? l.querySelector(q) : l) || {}).map(e => e.scrollTop || 0), seen = [...l.querySelectorAll('details')].map(d => d.open), same = l.dataset.card === (s.c || {}).id; dkShow(n, wo.i, 'fresh'); if (!wo.playing) woAll(); const m = woSheetEl(); if (same && m) { ['', '.dk-l', '.dk-r'].forEach((q, i) => { const e = q ? m.querySelector(q) : m; if (e && at[i]) e.scrollTop = at[i]; }); m.querySelectorAll('details').forEach((d, i) => { if (seen[i]) d.open = true; }); } }
}

/* ---------- more on request: an angle, another way to say one card, a depth ---------- */
const dkOrigin = n => ({ whole: n.id === wo.t.rootId || !!n.all, q: n.kind === 'question' ? n.label : '', frag: n.frag, turn: mapTurn(n), parent: n.parent, brief: brOf(n) || undefined, more: n.since >= 0 ? n.since : undefined, joins: n.joins || undefined, tell: 'show' });
function dkWant(j) {
  const n = wo.node, st = woDeck(n) && dkOf(n); if (!st || n.temp) return; const jobs = jobsOf(n), same = jobs.find(x => x.a === j.a && x.re === j.re && x.how === j.how && x.wish === j.wish && x.level === j.level); if (same) { if (!same.level) dkGo(n, same.id); return; }
  if (!j.re && !j.level && j.a !== 'own') { const c = st.cards.find(x => x.a === j.a && !x.re); if (c) { dkGo(n, c.id); return; } }
  if (jobs.filter(x => !x.err).length >= 3) { note(tt('waitOther')); return; }
  j = { id: 'j' + shortId(), ...j }; dkJobs.set(n, jobs.concat(j)); woPause(); dkRun(n, j); if (!j.level) { const i = dkStops(n).findIndex(s => s.id === j.id); if (i >= 0) woGo(i); } woBar(); woChips();
}
function dkDrop(n, j) { if (j.ac) j.ac.abort(); dkJobs.set(n, jobsOf(n).filter(x => x !== j)); if (wo.on && wo.node === n) { const i = wo.i; dkHold(n); wo.i = wo.last = Math.min(i, dkStops(n).length - 1); if (wo.spot && wo.spot.id === j.id && j.re) wo.i = wo.last = Math.max(0, dkStops(n).findIndex(s => s.id === j.re)); wo.shown = ''; dkShow(n, wo.i, 'fresh'); woAll(); woBar(); woChips(); } }
async function dkRun(n, j) {
  const t = wo.t, o = Object.assign(dkOrigin(n), { job: j, depth: dkDepth() }), ac = j.ac = new AbortController(); let seen = 0, count = 0; const rich = dkLearns(n) && !j.level; j.o = o; o.brief = brOf(n); if (j.how === 'mend') j.snap = mdSnap(n); if (j.level) j.cards = dkOf(n).cards.filter(c => !c.lv[j.level]);
  const news = () => { dkCame(n, j); if (wo.on && wo.node === n) { dkHold(n); woBar(); woChips(); if (wo.waiting) woAfter(); } }, how = { source: '' }, open = () => dkOf(n);
  try {
    if (!dkFacts.has(n)) dkFacts.set(n, woFacts(o)); const facts = await dkFacts.get(n), prompt = (rich ? dkLessonMore : dkMorePrompt)(t, n, o, j).split(WOCODE).join(facts) + woLooks(o, !j.level); how.source = prompt; if (ac.signal.aborted) return;
    const take = (s, end) => { if (rich) { if (dkChapters(n, Deck.lesson(s.trimStart().startsWith('#') ? 'x\n\n' + s : s, end).cards, o)) { count++; news(); } return; } const r = jsonRun(s, seen); seen = r.end; let got = false; for (const x of r.out) if (dkTake(n, x, o, how, open)) { got = true; count++; } if (dkGrow(n, s.slice(seen), o, open)) got = true; if (got) news(); }, r = await callAI(prompt, { signal: ac.signal, src: tk.src, kind: 'clear', asked: j.wish || woTyped(o), look: woEyes(o, !j.level), onText: ({ text }) => take(text) }); take(r.text + '\n', true); addUsage(t, r, prompt); if (!count) throw new Error(tt('failed')); if (j.how === 'mend') { dkGrown(n, o); mdSwap(n, j); }
    dkJobs.set(n, jobsOf(n).filter(x => x !== j)); saveTree(t, n.id); if (!j.level && !(wo.on && wo.node === n)) note(tt('readyS') + dkJobName(j), { label: tt('opens'), run: () => { if (tk.tree !== t) tkOpenTree(t, n.id); else { woOpen(n.id); if (j.first) dkGo(n, j.first); } } });
  } catch (e) { if (ac.signal.aborted) return; if (j.got || j.level && count) { dkJobs.set(n, jobsOf(n).filter(x => x !== j)); saveTree(t, n.id); } else if (j.level) { dkJobs.set(n, jobsOf(n).filter(x => x !== j)); note(tt('failed') + ': ' + why(e)); } else j.err = why(e); }
  dkGrown(n, o); if (wo.on && wo.node === n) { dkHold(n); woBar(); woChips(); dkFresh(n); }
}

/* ---------- the choice before somebody asks ---------- */
let dkTune = false;
let dkAlways = false;
function dkWayPick(after, all) {
  const box = el('div', 'dk-pick'), ways = el('div', 'dk-ways'), tune = btn(dw('tune') + (dkTune ? ' ▴' : ' ▾'), () => { dkTune = !dkTune; after(); }, 'tk-link'); ways.setAttribute('role', 'group'); ways.setAttribute('aria-label', tt('wayH')); tune.title = dw('tuneT'); tune.setAttribute('aria-expanded', String(dkTune));
  /* an answer in place comes first; the ways that always open slides or a story stand behind it, under their own name */
  const more = all || dkAlways || !nrBrief(); WAYS.filter(w => more || w === 'aim' || w === 'quick').forEach(w => { const b = btn(tt('way_' + w), () => { dkSetWay(w); if (w === 'own') dkTune = true; after(); const on = document.querySelector('.dk-ways [aria-pressed=true]'); if (on) on.focus({ preventScroll: true }); }, 'dk-a'); b.title = tt('wayD_' + w); b.setAttribute('aria-pressed', String(w === cfg.tell)); if (w === 'show') ways.append(el('i', 'dk-or', tt('wayOr'))); ways.append(b); });
  if (!more) { const b = btn(tt('wayOr').replace(':', '…'), () => { dkAlways = true; after(); }, 'tk-link'); b.setAttribute('aria-expanded', 'false'); ways.append(b); }
  box.append(ways, el('p', '', tt('wayD_' + cfg.tell))); if (cfg.tell === 'slides') box.append(slHow(after)); else if (!nrBrief()) { box.append(tune); if (dkTune && cfg.tell !== 'world') box.append(dkMixer(after)); } return box;
}
function dkMixer(after) {
  const box = el('div', 'dk-mix'), m = dkMix(), row = (k, x, d) => { const r = el('div', 'dk-mr'); r.append(el('b', '', dw(k)), x); if (d) r.append(el('small', '', d)); box.append(r); }, save = o => { setCfg('mix', { ...m, ...o }); setCfg('tell', 'own'); after(); };
  const who = BR.who.includes(cfg.who) ? cfg.who : ''; row('depth', segEl([['', br('sAuto')], ...Deck.DEPTHS.map(d => [d, dw(d)])], who, d => { setCfg('who', d); after(); }, dw('depth')), who ? dw(who + 'T') : br('sWhoD'));
  row('len', segEl([['short', dw('short')], ['mid', dw('normal')], ['long', dw('long')]], cfg.tell === 'own' ? m.len : dkPlan(cfg.tell).len, v => save({ len: v }), dw('len')), dw('lenT')[cfg.tell === 'own' ? m.len : dkPlan(cfg.tell).len]);
  const chips = el('div', 'dk-chips'), now = cfg.tell === 'own' ? m.angles : dkPlan(cfg.tell).angles; Object.keys(Deck.ANGLES).filter(a => a !== 'own').forEach(a => { const b = btn(dw(a), () => save({ angles: now.includes(a) ? now.filter(x => x !== a) : now.concat(a).slice(-5) }), 'dk-a'); b.title = dw(a + '_d'); b.setAttribute('aria-pressed', String(now.includes(a))); chips.append(b); }); row('first', chips, now.length ? '' : dw('firstT'));
  const see = ['slides', 'page'].includes(cfg.view) ? cfg.view : 'auto'; row('view', segEl(['auto', 'slides', 'page'].map(v => [v, dw(v)]), see, v => { setCfg('view', v); after(); }, dw('view')), dw(see + 'T')); return box;
}

/* ---------- a finger on the slides ---------- */
function dkSwipe(st) {
  let p = null; st.addEventListener('pointerdown', e => { p = e.pointerType !== 'mouse' && woDeck(wo.node) && dkView(wo.node) !== 'page' && !e.target.closest('input,pre,.bk-wrap,.bk-line,.df-plane,.df-plot') ? { x: e.clientX, y: e.clientY } : null; });
  st.addEventListener('pointerup', e => { if (!p) return; const x = e.clientX - p.x, y = e.clientY - p.y; p = null; if (Math.abs(x) > 56 && Math.abs(x) > Math.abs(y) * 1.6) woGo(wo.i + (x < 0 ? 1 : -1)); }); st.addEventListener('pointercancel', () => { p = null; });
}
/* the deck as text, for the notes */
function dkNotes(n) { const out = [], st = dkOf(n); st.cards.forEach(c => { const x = dkAt(c); out.push((c.re ? '#### ' : '### ') + x.h, '', '*' + (c.own || dw(c.a)) + '*', ''); if (x.say) out.push(x.say, ''); if (x.b) out.push(...dkBlockNotes(x.b)); }); return out; }
function dkBlockNotes(b) {
  const f = {
    terms: () => b.items.flatMap(x => ['- **' + x.n + '**: ' + x.is + (x.for ? ' ' + dw('forWhat') + ' ' + x.for : '') + (x.not ? ' ' + dw('notWith') + ' ' + x.not : ''), ...(x.code ? ['', '```', x.code, '```', ''] : [])]), asked: () => b.items.flatMap(x => ['- **' + x.q + '**', '  ' + x.a]), sim: () => b.out.map(o => '- ' + o.t + ' = `' + o.f + '`' + (o.u ? ' ' + o.u : '')), quiz: () => [b.ask, '', ...(b.code ? ['```', b.code, '```', ''] : []), ...b.options.map(o => '- ' + (o.ok ? '✓ ' : '') + o.t + (o.why ? ': ' + o.why : ''))], decide: () => b.nodes.map(x => x.end ? '- **' + x.end + '**' + (x.why ? ': ' + x.why : '') : '- ' + x.ask), time: () => b.ev.map(e => '- ' + e.t + (e.to == null ? '' : '–' + e.to) + ' ' + b.u + (e.who ? ' · ' + e.who : '') + ': ' + e.l),
    talk: () => b.items.map((x, i) => (i + 1) + '. ' + b.who[x.from] + ' → ' + b.who[x.to] + ': ' + x.t), tree: () => { const l = []; (function w(x, d) { l.push('  '.repeat(d) + '- ' + x.n + (x.is ? ': ' + x.is : '')); x.in.forEach(y => w(y, d + 1)); })(b.root, 0); return l; }, layers: () => b.items.map((x, i) => (i + 1) + '. ' + x.n + (x.is ? ': ' + x.is : '')), cycle: () => b.items.map((x, i) => (i + 1) + '. ' + x.n + (x.is ? ': ' + x.is : '')), chain: () => b.items.map(x => '- ' + (x.by ? tt('by_' + x.by) + ' ' : '') + x.t),
    formula: () => ['`' + b.f + '`', '', ...b.parts.map(p => '- `' + p.q + '`: ' + p.is + (p.v ? ' (' + p.v + ')' : '')), ...(b.out ? ['', b.out] : [])], dots: () => b.groups.map(g => '- ' + g.l + ': ' + dw('outOf', g.n, g.of)), scale: () => b.items.map(x => '- ' + x.l + ': ' + (x.s || x.v + ' ' + b.u)), quad: () => b.items.map(q => '- ' + q.n + (q.is ? ': ' + q.is : '')), myth: () => b.items.map(x => '- ' + dw('seems') + ': ' + x.no + ' ' + dw('really') + ': ' + x.yes), like: () => [...b.items.map(x => '- ' + x.a + ' → ' + x.r), ...(b.limit ? ['', b.limit] : [])],
    walk: () => Walk.notes(b), pic: () => [Plate.told(b.pic)], live: () => [], run: () => [...b.parts.map(p => '- ' + p.n + ': ' + p.is), '', ...b.steps.map((s, i) => (i + 1) + '. ' + s.title + ': ' + s.lines.map(l => l.t).join(' '))]
  }[b.block]; return f ? [...f(), ''] : bkNotes({ ...b, h: '' });
}
