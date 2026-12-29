/* near: one answer inside the conversation (shot.js), under the words it is about. Here is what the page adds to it: where it
   stands, what the model may know, what is kept with the conversation, and when a question is too big for it.
   "Choose for me" and "Short" answer here. The other ways are decks and places, and open beside the conversation as they always did. */
const nr = { live: new Map(), last: '', was: null, focus: null }, NRMOST = 16;
const nrBrief = () => ['aim', 'quick', 'real'].includes(cfg.tell), nrOff = () => Array.isArray(cfg.toolsOff) ? cfg.toolsOff : [];

/* the forms of the deck are tools too: the shot may take them, drawn as the deck draws them */
const NRMORE = { map: ['how', 'show', 'where', 'what'], tree: ['show', 'what', 'where'], layers: ['how', 'show', 'what'], cycle: ['how', 'show'], bars: ['numbers', 'diff'], line: ['numbers', 'show', 'risk'], sim: ['numbers', 'rules'], scale: ['numbers'], dots: ['numbers', 'risk'], formula: ['numbers', 'what', 'rules'], decide: ['choose', 'rules', 'do'], quad: ['choose', 'diff'], time: ['numbers', 'why', 'show'], terms: ['remind', 'what'], quiz: ['check'], source: ['what', 'where', 'error'] };
let nrForms = null;
function nrMore() {
  if (nrForms) return nrForms; nrForms = {}; const text = dkForms().split('\n- ').map(x => x.replace(/^- /, ''));
  Object.entries(NRMORE).forEach(([n, wants]) => {
    const x = text.find(y => y.startsWith('"' + n + '":')); if (!x) return;
    nrForms[n] = { for: wants, spec: x.slice(n.length + 3).trim().replace('"block":"' + n + '",', ''), clean: b => { const r = Deck.form({ ...b, block: n }) || blockOf({ ...b, block: n }); return r ? { ...r, block: n, tool: n } : null; }, draw: (s, b) => { s.classList.add('bk', n); (DeckForms.DRAW[n] || BLOCK[n])(s, b); } };
  });
  return nrForms;
}
/* an engraving stands beside a name only when it shows that thing; the first one at hand would only be in the way */
const nrFig = (name, size) => { const f = Press.fig(name, { strict: true }); return f ? figEl(f, { size }) : null; };

/* the figures of a picture to remember, in the two inks of this conversation */
const nrArt = (name, size, i) => figEl(name, { size, ...(kolaz() ? { color: tkInks()[i % 2] } : {}) });
/* "from now on always ...": it is kept, and what it says about the page itself is done at once. Undo brings everything back */
function nrEver(q) {
  const a = Aim.read(q); if (!a.always) return null; const s = Aim.norm(q), to = {}, is = r => r.test(s);
  if (a.size === 'wide' && nrBrief()) to.tell = 'show'; else if (!nrBrief() && is(/krotk|krocej|szybk|zwiezl|short|brief|quick/)) to.tell = 'aim';
  if (is(/po angielsku|in english/)) to.lang = 'en'; else if (is(/po polsku|in polish/)) to.lang = 'pl'; if (is(/bez glosu|nie czytaj|without (?:a |the )?voice|no voice/)) to.sound = false; Object.keys(to).forEach(k => { if (cfg[k] === to[k]) delete to[k]; });
  if (!Object.keys(to).length || s.split(' ').length > 6) { const w = Shot.ever(cfg.wish, q); if (w) to.wish = w; } const keys = Object.keys(to); if (!keys.length) return null;
  const was = Object.fromEntries(keys.map(k => [k, cfg[k]])); keys.forEach(k => setCfg(k, to[k])); return () => { keys.forEach(k => setCfg(k, was[k])); if (view === 'sets') renderSets(); };
}
/* marking things on the cards of an explanation, beside its question field */
let nrMk = null;
function nrMarker() {
  if (!nrMk) { nrMk = Shot.marker({ word: k => Shot.word(cfg.lang, k), hosts: () => wo.on && wo.face === 'world' && view === 'chats' ? [$('woStage')] : [], go: q => woAskQ(q) }); $('woAsk').prepend(nrMk.button); $('woAsk').before(nrMk.bar); }
  nrMk.button.textContent = Shot.word(cfg.lang, 'mark'); nrMk.button.title = Shot.word(cfg.lang, 'mark_t'); nrMk.button.hidden = wo.face !== 'world' || !wo.node || !wo.node.world; if (nrMk.button.hidden && nrMk.on) nrMk.clear();
}

/* the box of tools in the settings: folded, because the choice is the model's. What is switched off is not even named to it */
let nrBoxOpen = false;
function nrBox(after) {
  const all = [...Kit.NAMES, ...Object.keys(nrMore())], off = nrOff(), box = el('div', 'dk-pick'), b = btn(tt(nrBoxOpen ? 'less1' : 'details'), () => { nrBoxOpen = !nrBoxOpen; after(); }, 'tk-link'); b.setAttribute('aria-expanded', String(nrBoxOpen)); if (!nrBoxOpen) { box.append(b); return box; }
  const list = el('div', 'dk-ways nr-tools'); all.forEach(n => { const x = btn(Kit.title(n, cfg.lang), () => { const now = nrOff(), next = now.includes(n) ? now.filter(y => y !== n) : now.concat(n); if (all.length - next.length < 8) { note(tt('toolsMin')); return; } setCfg('toolsOff', next); after(); }, 'dk-a'); x.setAttribute('aria-pressed', String(!off.includes(n))); list.append(x); });
  box.append(list, b); return box;
}

/* does this question belong here? One that asks for the whole matter, for each thing of a kind or for a story opens what is made for that */
/* A big answer to typed words is a lesson, or cards for who has chosen them in the settings or asks for slides. The link under a short answer says itself which one it opens */
const nrCards = q => /slajd|prezentacj|\bkart(y|ach|ami)?\b|slides?\b|\bcards\b/i.test(q || '');
const nrSlides = q => /slajd|prezentacj|slides?\b|\bpresentation\b/i.test(q || '');
const nrWide = (a, o = {}) => { const learn = o.learn != null ? o.learn : cfg.wide !== 'cards' && !nrCards(o.q); return { tell: a.as === 'world' ? 'world' : 'show', lean: a.as === 'world' ? undefined : o.learn ? 'learn' : a.want === 'remind' ? 'recall' : a.plain && !learn ? 'easy' : a.want === 'numbers' ? 'facts' : a.want === 'show' ? 'see' : learn ? 'learn' : '', plain: a.plain }; };
/* concretes: asked for by name in the question, or chosen for every question that does not say what else it wants */
const nrHard = q => { const a = Aim.read(q); return a.want === 'real' && a.size !== 'wide' && !a.as || cfg.tell === 'real' && !a.want && !a.as && a.size !== 'wide' && !a.always; };
/* the button "Concretes": about the question that was typed, about the answer on the screen, or about the whole conversation */
function nrReal(o) {
  const q = (o.q || '').trim(), x = nrOn(), on = nrSeen(x) && x.api.card ? x : null; if (o.node && o.node.world) { nrGo({ q, node: o.node, want: 'real' }); return; }
  if (on && !q) { on.follow = true; on.api.pick(Shot.keyAt('real', Shot.subjectOf(on.d.now))); return; }
  woExplain(q ? { q, want: 'real', at: o.at, ...(tkTopic() ? { topic: true } : {}) } : { want: 'real', whole: !tkTopic() && tk.turns.length > 1, turn: tkTopic() ? tk.turns[0] : null, at: o.at });
}
function nrTakes(o) {
  if (dgBroad(o)) { Object.assign(o, { tell: 'show', lean: 'learn', exact: true, brief: { ...(o.brief || {}), kind: 'tour' } }); return false; } // a broad question gets the show of what matters most
  if (o.want) return true; if (!o.tell && !o.again && !o.swap && !o.tree && !(wo.on && wo.face === 'tree') && (o.q ? nrHard(o.q) : cfg.tell === 'real' && !o.parent)) { o.want = 'real'; return true; } if (o.q) { const undo = nrEver(o.q); if (undo) note(tt('nrEver'), { run: undo }); }
  if (!nrBrief() || o.tell || o.lean !== undefined || o.again || o.deep || o.swap || o.tree || o.joins || o.parent || wo.on && wo.face === 'tree') return false;
  if (!o.q) return true; if (!tkLone() && asksAll(o.q)) return false; // a typed topic has no project and no reply to list from; the short answer goes through each of them
  const a = Aim.read(o.q); if (a.as !== 'world' && (a.size !== 'wide' || cfg.tell !== 'aim')) return true;
  Object.assign(o, nrWide(a, { q: o.q })); const x = nrOn(); if (!o.turn && !o.frag && nrSeen(x)) { o.short = Shot.said(x.api.card); o.q = Shot.subject(o.q, x.api.card && x.api.card.q, x.d.q) || o.q; } return false;
}
/* A question inside an open explanation. Who reads a card and asks about one thing on it wants that thing, and not more cards */
function nrInside(q, n) {
  const undo = nrEver(q); if (undo) note(tt('nrEver'), { run: undo }); if (nrHard(q) && wo.face === 'world') { nrGo({ q, node: n, want: 'real' }); return true; } if (!nrBrief() || wo.face !== 'world' || asksAll(q)) return false; const a = Aim.read(q), d = nrDeck(), x = d && nr.live.get(d.id);
  if (a.as === 'world' || a.size === 'wide') { if (x && !d.shut && x.api.card) { x.H.wide({ q, card: x.api.card, as: a.as }); return true; } return false; } nrGo({ q, node: n }); return true;
}

/* ---------- what the model has to know: less than for a deck, so that the first sentence comes at once ---------- */
function nrTalk(turn, q) {
  const ts = tk.turns, ix = turn ? ts.indexOf(turn) : ts.length, got = new Map(), add = (i, n) => { if (ts[i] && i !== ix && (got.get(i) || 0) < n) got.set(i, n); }, text = ts.map(t => tkAnswer(t).slice(0, 6000));
  for (let i = ix - 1; i >= Math.max(0, ix - 4); i--) add(i, 1300); add(ix + 1, 420); add(ix + 2, 420); add(ts.findIndex(t => t.role === 'user' && t.kind !== 'summary'), 900);
  /* older messages that speak of what the question names */
  const ask = Aim.norm(q), words = [...new Set(ask.split(' ').filter(w => w.length > 3).map(w => w.slice(0, 6)))].slice(0, 12);
  if (words.length) text.map((x, i) => { const s = i === ix ? '' : Aim.norm(x); return [i, words.filter(w => s.includes(w)).length]; }).filter(x => x[1]).sort((a, b) => b[1] - a[1] || b[0] - a[0]).slice(0, 3).forEach(([i]) => add(i, 1500));
  /* "the second option" names nothing that could be searched for: it is on a list that somebody has written */
  if (/\b(pierwsz|drug|trzeci|czwart|ostatni|opcj|wariant|sposob|punkt|krok|first|second|third|last|option|other one|point|step)/.test(ask)) text.map((x, i) => i !== ix && /^\s*(?:[-*]|\d+[.)])\s[^]*\n\s*(?:[-*]|\d+[.)])\s/m.test(x) ? i : -1).filter(i => i >= 0).slice(-3).forEach(i => add(i, 1900));
  /* and a little of all the others, the newest first, so that nothing that was said is unknown */
  let left = 13000 - [...got].reduce((n, [i, m]) => n + Math.min(m, text[i].length), 0); for (let i = ts.length - 1; i >= 0 && left > 0; i--) if (i !== ix && !got.has(i)) { add(i, 380); left -= Math.min(380, text[i].length); }
  const t = tk.tree; return (t && t.goal && !t.note ? `What they are after, as noted earlier: ${t.goal}\n\n` : '') + [...got].sort((a, b) => a[0] - b[0]).map(([i, n]) => tkTell(ts[i], n)).join('\n\n');
}
/* What has been understood of this conversation: what they are after, what is really so, what does not hold, what nobody has answered. The first
   explanation writes it down before it explains anything (Shot.noteAsk), and every one after it, short or long, begins from it. It is asked for
   again when the conversation has gone on, so it is paid for once */
const grKey = () => { const l = tk.turns[tk.turns.length - 1]; return l && !tkTopic() ? l.n + ':' + tkAnswer(l).length : ''; }, grNew = t => { const k = grKey(); return k && (!t.note || t.note.key !== k) ? k : ''; };
function grTake(t, note, key) { if (!note || !key) return; t.note = { ...note, key }; tkNoted(t, note, parseInt(key, 10)); saveTree(t, t.rootId); if (t === tk.tree) { tkRail(); tkStrip(); } }
/* the same for the long explanations: what is known, and how to go about it */
const grSay = t => tkTopic() || !tk.turns.length ? '' : `${t.note ? `What has been understood of this conversation, your own note. It goes before the wording of the replies, and is never mentioned:\n<<<NOTE\n${tkSafe(Shot.noteTold(t.note))}\nNOTE>>>\n` : ''}HOW TO GO ABOUT IT\n${Shot.GRASP}\n`;
const grAsk = (t, o) => (o.grasp = grNew(t)) ? `\n\nONE LINE BEFORE ALL OF THIS. The very first line of what you write, before the first line described above, is this JSON, on one line:\n${Shot.noteAsk(langName(cfg.lang), !!t.note)}\nThen everything as described above.` : '';
/* takes the note off what is being written; nothing is there yet while it is still being written */
function grCut(t, o, s) { const g = o.grasp ? Shot.noteCut(s) : null; if (!g) return s; if (g.note && !o.noted) { o.noted = true; grTake(t, g.note, o.grasp); } return g.text; }

/* the card on the screen in words, and what the other ones are about */
function nrCard(n) {
  const w = n && n.world; if (!w) return ''; const data = b => b ? ' ' + JSON.stringify(b, (k, v) => k === 'fp' || k === 'raw' ? undefined : v).slice(0, 2600) : '', all = l => l.length > 1 ? `\n\nThe explanation has these cards: ${l.map((x, i) => `${i + 1}. ${x}`).join(' ').slice(0, 1200)}` : '';
  if (woDeck(n)) { const st = dkOf(n), s = dkStops(n)[wo.i], c = s && s.c && dkAt(s.c); return (c ? `${c.h}\n${c.say || ''}${data(c.b)}` : `${w.kick || ''} ${w.gist || ''}${data(st.came && st.came.length ? { ledger: st.came } : null)}${st.rule ? ' ' + st.rule : ''}`) + all(st.cards.map(x => dkAt(x).h)); }
  const s = !woEach(n) && n.slides[wo.i - 1]; return (s ? `${s.title}: ${woSaid(s)}${s.real ? ' In reality: ' + s.real : ''}` : `${w.kick || ''} ${w.gist || ''}`) + all(n.slides.map(x => x.title));
}
/* what somebody types may be about any part of the conversation, and not about the message that happens to be the last one */
const nrLoose = (d, turn) => !d.frag && (d.ask || !!turn && turn === [...tk.turns].reverse().find(x => x.role === 'assistant'));
/* What the code says about this very question. The next question names other things, so it is looked up anew; what was found for the last one stays beside it, because an answer often goes on from there.
   It is worth a moment and not more: what comes later serves the next question */
async function nrFacts(x, o) {
  if (!x) return ''; const all = x.facts || (x.facts = new Map()), k = o.q; if (!all.has(k)) { const f = { s: '' }; f.wait = woNear(o).then(s => { f.s = s; }, () => {}); all.set(k, f); }
  const f = all.get(k); all.delete(k); all.set(k, f); await Promise.race([f.wait, new Promise(r => setTimeout(r, 1300))]);
  const last = [...all.values()].filter(y => y !== f && y.s && y.s !== f.s).pop(); return !last ? f.s : f.s ? `${f.s.slice(0, 3600)}\n${last.s.slice(0, 1300)}` : last.s;
}
async function nrKnow(t, d, req) {
  const turn = tk.turns.find(x => x.id === d.turn), q = req.q || req.of || d.q, title = `Title: ${tk.chat && tk.chat.title || t.topic}\nProject: ${woProject(t) || 'unknown'}\n\n`;
  const x = nr.live.get(d.id);
  if (tkTopic() && woAt()) { const f = await nrFacts(x, { q: q || tk.turns[0].text, tell: 'show' }); return { talk: '', look: !!BE, facts: f, project: await woEntire(q || tk.turns[0].text), room: 100, here: '', about: `There is no conversation with an agent here: they ask about their project ${woProject(t)}, and it is read for you below.${req.q ? '' : ` They typed: ${tkSafe(turn ? tkAnswer(turn) : d.q).slice(0, 1500)}`}` }; }
  if (tkTopic()) return { talk: '', typed: req.q ? '' : tkAnswer(turn || tk.turns[0]).slice(0, 600), about: 'There is no conversation: they typed only this, perhaps as one bare word. Answer from what is widely known, and say what you are not sure of.' + (req.q ? '' : ` They typed: ${tkSafe(turn ? tkAnswer(turn) : d.q).slice(0, 1500)}`) };
  const o = { turn: d.whole ? null : turn, q: q || '', frag: d.frag, tell: 'show', ...(d.whole ? { tree: true } : {}) };
  /* a question that was typed may be about the project itself, whatever the last message was about */
  const [facts, project] = await Promise.all([nrFacts(x, o), q ? woEntire(q, true) : '']);
  const msg = turn ? tkTell(turn, d.frag ? 3600 : 5600) : '';
  if (d.node) return { look: !!BE && !!woAt(), talk: tkSafe(title + nrTalk(turn, q) + (turn ? `\n\nThe message that the explanation is about:\n${tkTell(turn, 3000)}` : '')), facts, project, here: tkSafe(nrCard(wo.on && nrHome(wo.node) === d.node ? wo.node : t.nodes[d.node]) || msg), about: 'They are reading an explanation that was made for them, and asked this about the card that is open. <looking_at> is that card, and a short word in the question points at it.' };
  return { look: !!BE && !!woAt(), talk: tkSafe(title + (d.whole ? tkWhole(14500 - title.length) : nrTalk(turn, q))), facts, project, frag: d.frag || (turn && !req.q ? tkAnswer(turn) : ''), marked: !!d.frag, points: d.points || 0, here: tkSafe(d.whole ? '' : d.frag ? `They marked these words:\n«${d.frag}»\n\nin this message:\n${msg}` : msg), about: d.whole ? 'They ask about the whole conversation. The first line says what it was for and how far it has come, and nothing repeats it. Then: what is done, the plan that was agreed with its steps in their order, each with how large it is when that is known (how many files, how long), and what waits for them. A thing is called ready only when nothing of it is left to do. What was decided later goes before what was said earlier. None of these may be missing, so points are better here than paragraphs, and 160 words are allowed; what a thing is called in the code is left out, unless they have to look for it. That a result is known only from what the agent said is not worth a word, unless it goes against something.' : req.q && nrLoose(d, turn) ? 'They typed the question. It may be about any part of the conversation; <looking_at> is only the last message.' : '' };
}

/* the first sentence about a whole conversation says where it stands: it is noted for the list and for the line above the conversation */
function nrStands(t, d) {
  const c = d.whole && d.cards.find(x => x.h && !x.q); if (!c || t !== tk.tree || d.end !== tk.turns.length) return; const last = tk.turns[tk.turns.length - 1].n;
  if (t.now === c.h || t.seen === last && t.todo) return; if (t.seen !== last) t.todo = ''; t.now = c.h.slice(0, 300); t.seen = last; tkRail(); tkStrip();
}

/* ---------- one answer and its place ---------- */
function nrMount(t, d) {
  let x = nr.live.get(d.id); if (x) return x; x = { t, d }; nr.live.set(d.id, x); const src = tk.src;
  const fix = () => { const p = providerOf(src); return BE && !provReady(p) ? btn(tt('connect_' + p), () => beginSign(p), 'btn') : null; };
  const H = x.H = { lang: cfg.lang, more: nrMore(), get off() { return nrOff(); }, get how() { return cfg.answer; }, get draws() { return cfg.draw !== false; }, get web() { return canLook(src); }, get wish() { return cfg.wish; }, get memo() { return cfg.memo; }, get adapt() { return cfg.tell === 'aim'; }, always: nrEver, fig: nrFig, art: nrArt, copy: s => tkCopy(s, tt('copied')), help: fix, near: () => { const all = $('tkCol'); return t === tk.tree && all ? { all, first: d.whole ? null : [...$('tkTurns').children].find(e => e.dataset.id === d.turn) || null } : null; }, material: async r => { const m = await nrKnow(t, d, r), who = brReader(t, d); return { ...m, ...(m.talk ? { note: t.note || null, grasp: grNew(t) } : {}), ...(who ? { about: [m.about, who].filter(Boolean).join('\n') } : {}) }; }, noted: (note, key) => grTake(t, note, key), save: () => { if (d.cards.length) { nrStands(t, d); saveTree(t, t.rootId); if (t === tk.tree) tkHead(); } },
    run: async (p, o) => { let saw = false; try { const r = await callAI(p, { signal: o.signal, src, kind: o.kind || 'shot', web: o.web, asked: o.asked, look: o.look ? woAt() : null, onWait: w => { if (w.on === 'look') { saw = true; if (o.onSee) o.onSee(w.q || ''); } else if (w.on === 'search') { if (o.onLook) o.onLook(w.q || ''); } else if (o.onWait && (w.on === 'retry' || !o.web && !saw)) o.onWait(w.on === 'retry' ? tt('nrRetry') : ''); }, onText: ({ text }) => { if (o.onText) o.onText(text); } }); addUsage(t, r, p); if (o.onRead && r.usage) o.onRead(r.usage.read); return r.text; } catch (e) { if (o.signal.aborted) { const a = new Error(''); a.name = 'AbortError'; throw a; } throw new Error(why(e)); } },
    wide: r => { x.api.shut(); const n = d.node && t.nodes[d.node], c = r.card, q = Shot.subject(r.q, c && c.q, d.q), at = tk.turns.find(y => y.id === (n ? n.turn : d.turn)) || null, turn = tkTopic() || q && nrLoose(d, at) ? null : at, a = Aim.read(r.q || q), short = Shot.said(c);
      if (n) { const way = r.as === 'world' || n.world && !woEach(n) && tellOf(n) === 'world' ? 'world' : 'show'; woExplain({ q: q || r.q || d.q, parent: n.id, turn, short, ...nrWide({ ...a, as: way === 'world' && !r.learn ? way : '' }, { q: r.q, learn: r.learn }) }); return; }
      woExplain({ short, ...(d.whole && !q ? { whole: true } : { turn, frag: d.frag, ...(q ? { q } : {}), ...(tkTopic() ? { topic: true, q: q || turn && tkAnswer(turn) } : {}) }), ...nrWide({ ...a, as: r.as || '' }, { q: r.q, learn: r.learn }), at: tkAt({ currentTarget: x.api.root }) }); },
    learn: r => H.wide({ ...r, learn: true }), slides: r => slFrom({ shot: d, card: r.card }),
    /* each of six things by itself has no room in a short answer: it opens as slides when they say so, else beside the conversation */
    each: r => { if (nrSlides(r.q)) slFrom({ shot: d, card: r.card, q: r.q }); else H.wide(r); },
    remove: () => { t.shots = (t.shots || []).filter(y => y !== d); nrDrop(d.id); saveTree(t, t.rootId); tkHead(); },
    close: () => { if (!d.cards.length) { t.shots = (t.shots || []).filter(y => y !== d); nrDrop(d.id); } if (nr.last === d.id) nr.last = ''; $('tkScroll').focus({ preventScroll: true }); } };
  x.api = Shot.mount(d, H); x.slot = el(d.frag ? 'div' : 'div', 'nr'); x.slot.dataset.id = d.id; x.slot.append(x.api.root);
  /* it grows while it is written: the page follows as long as nobody scrolls */
  x.ro = new ResizeObserver(() => { if (x.follow) nrSee(x); }); x.ro.observe(x.slot); return x;
}
function nrDrop(id) { const x = nr.live.get(id); if (!x) return; x.api.drop(); x.ro.disconnect(); x.slot.remove(); const li = x.li; if (li) li.remove(); nr.live.delete(id); }
/* under the block that holds the words, or under the whole message */
function nrPut(a, x) {
  const m = a.querySelector('[data-ans]'), flat = s => String(s || '').replace(/\s+/g, ''), want = flat(x.d.frag); x.li = null;
  if (want && m) {
    const tail = want.slice(-44), head = want.slice(0, 44), kids = [...m.children].filter(c => !c.classList.contains('nr')), has = (c, s) => flat(c.textContent).includes(s), b = kids.find(c => has(c, want)) || kids.filter(c => has(c, head) || has(c, tail)).pop();
    if (b) { const li = /^[OU]L$/.test(b.tagName) && [...b.children].find(c => has(c, tail)); if (li) { x.li = el('li', 'nr nr-li'); x.li.dataset.id = x.d.id; x.li.append(x.slot); li.after(x.li); } else b.after(x.slot); return; }
  }
  a.append(x.slot);
}
/* before a message is painted anew its answers step aside, and afterwards they come back as they were, also the word that is being typed */
function nrLift(a) { a.querySelectorAll('.nr').forEach(e => { if (e.contains(document.activeElement)) nr.focus = document.activeElement; }); a.querySelectorAll('.nr').forEach(e => e.remove()); }
/* the explanation on the screen, and the answer that stands over its cards. It has one: further questions go on in it */
const nrHome = n => n ? n.temp && n.of || n.id : '', nrDeck = () => wo.on && wo.face === 'world' && wo.t === tk.tree && wo.node && (tk.tree.shots || []).find(d => d.node === nrHome(wo.node)) || null;
function nrIn() {
  const box = $('woNear'), d = nrDeck(), x = d && nrMount(tk.tree, d); if (!x) { box.replaceChildren(); box.hidden = true; return; }
  if (x.slot.parentNode !== box) box.replaceChildren(x.slot); box.hidden = false;
}
function nrPlace() {
  const t = tk.tree, box = $('tkTurns'), list = t && t.shots || []; if (!box) return;
  nr.live.forEach((x, id) => { if (x.t !== t) { x.slot.remove(); if (x.li) x.li.remove(); if (!x.api.busy) nrDrop(id); } });
  nrIn(); nrMarker(); list.forEach(d => { if (d.node) return; const a = [...box.children].find(x => x.dataset.id === d.turn); if (!a) return; const x = nrMount(t, d); if (!a.contains(x.slot)) nrPut(a, x); });
  if (nr.focus) { const f = nr.focus; nr.focus = null; if (f.isConnected) f.focus({ preventScroll: true }); }
}
/* the answer comes to the eyes: all of it when there is room, else from its beginning */
function nrSee(x, how) {
  if (x.d.node) { $('woNear').scrollTop = 0; return; } const s = $('tkScroll'); if (!x.slot.isConnected || view !== 'chats') return; const r = x.slot.getBoundingClientRect(), b = s.getBoundingClientRect(), low = r.bottom - b.bottom + 14, high = r.top - b.top - 56;
  const by = high < 0 ? high : low > 0 ? Math.min(low, high) : 0; if (Math.abs(by) > 2) { x.quiet = performance.now() + 700; s.scrollBy({ top: by, behavior: how === 'now' || reduceMo() ? 'auto' : 'smooth' }); }
}
const nrStill = () => nr.live.forEach(x => { x.follow = false; }); // somebody scrolls: from now on they lead
const nrOn = () => { const x = nr.live.get(nr.last); return x && !x.d.node && x.t === tk.tree && !x.d.shut && x.slot.isConnected ? x : null; };
const nrSeen = x => { if (!x) return false; const r = x.slot.getBoundingClientRect(), b = $('tkScroll').getBoundingClientRect(); return r.bottom > b.top + 30 && r.top < b.bottom - 30; };

function nrGo(o) {
  const t = woTree(); if (!t) return; tkStarAt(null); const ts = tk.turns, n = o.node, home = nrHome(n), whole = !!o.whole || o.more >= 0, turn = !whole && o.turn || n && n.turn && ts.find(x => x.id === n.turn) || [...ts].reverse().find(x => x.role === 'assistant') || ts[ts.length - 1]; if (!turn) return;
  const frag = whole ? '' : (o.frag || '').slice(0, 1500).trim(), size = woSize(turn), open = o.q && !frag && !whole && !o.turn && !n && nrOn(); t.shots = t.shots || [];
  /* a question typed below goes on in the answer that is before their eyes; the same place asked twice is one answer */
  let d = nrSeen(open) ? open.d : n ? t.shots.find(x => x.node === home) : t.shots.find(x => !x.node && x.turn === turn.id && x.frag === frag && !!x.whole === whole);
  if (d && !o.q && (d.size !== size || whole && d.end !== ts.length)) { nrDrop(d.id); t.shots = t.shots.filter(x => x !== d); d = null; } // the message has gone on since
  const fresh = !d; if (fresh) { d = { id: 'n' + shortId(), turn: turn.id, node: home, frag, points: +o.points || 0, q: o.q || '', whole, ask: !!o.q && !o.turn, size, end: ts.length, at: Date.now(), now: '', shut: false, cards: [] }; t.shots.push(d); while (t.shots.length > NRMOST) { const k = t.shots.findIndex(x => x !== d); nrDrop(t.shots[k].id); t.shots.splice(k, 1); } }
  const i = ts.indexOf(turn); if (!n && i >= 0 && i < tk.low) { tk.low = i; tkPaint(); } const x = nrMount(t, d); nrPlace(); x.follow = !o.self; if (!o.self && !n) { nr.last = d.id; tk.stick = false; }
  if (fresh || !d.cards.length && !x.api.busy) x.api.ask(o.want ? { want: o.want, q: o.q || '', key: o.q && o.want !== 'real' ? 'point' : o.want, bare: !o.q } : whole && !o.q ? { want: 'sum', q: '', key: 'point', bare: false } : Shot.start(o.q)); else { x.api.open(); if (o.want && !o.q) x.api.pick(o.want); else if (o.q && o.want) { const c = x.api.card, k = Shot.keyOf(o.want, o.q); if (o.want === 'real' && c && c.want === 'real') x.api.fix(o.q); else x.api.ask({ want: o.want, q: o.q, key: k }); } else if (o.q) x.api.type(o.q); }
  if (!o.self) { nrSee(x); x.api.root.focus({ preventScroll: true }); } return x;
}
/* when it was asked for in the settings: the agent has just finished a longer reply, and its point is there before they have read it */
function nrSelf() {
  const c = tk.chat, now = c ? { id: tk.src + tk.id, st: c.state } : null, was = nr.was; nr.was = now; if (!cfg.selfShot || !now || !was || was.id !== now.id || !/^(working|writing)$/.test(was.st) || /^(working|writing)$/.test(now.st)) return;
  const l = tk.turns[tk.turns.length - 1]; if (l && l.role === 'assistant' && tkAnswer(l).length > 420 && !(tk.tree && (tk.tree.shots || []).some(d => d.turn === l.id))) nrGo({ turn: l, self: true });
}
/* what was kept with the conversation, read with care; everything comes back folded */
/* The answers in place as branches of the tree: the first one grows from its message, or from the explanation over which it stands, and what they went on
   to ask grows from it. Another look at the same thing (an example, simpler words) is a tab there and no branch. `shot` is what is kept: the mark and the place */
function nrNodes(t) {
  return (t && Array.isArray(t.shots) ? t.shots : []).filter(d => d && Array.isArray(d.cards) && d.cards.some(c => c && c.h)).flatMap(d => {
    const cards = d.cards.filter(c => c && c.h), one = cards.find(c => !/^q:/.test(c.key)) || cards[0], id = 'nr:' + d.id, home = d.node && (!t.nodes || t.nodes[d.node]) ? d.node : t.rootId;
    const node = (c, id, parent, keep, q) => ({ id, parent, kind: 'shot', shot: keep, d0: d, c, title: q ? q.length > 80 && c.got ? c.got : short(q, 90) : c.h, kick: c.h, label: q || '', frag: '', slides: [], turn: parent === t.rootId ? d.turn : '', mark: keep.mark || '', at: +keep.at || +d.at || 0, xy: keep.xy || null, things: [...`${c.h} ${c.say || ''}`.matchAll(/`([^`]{3,40})`/g)].map(m => m[1]) });
    return [node(one, id, home, d, one.q && one.q !== one.h ? one.q : d.q)].concat(cards.filter(c => c !== one && /^q:/.test(c.key)).map(c => node(c, id + ':' + c.key, id, c, c.q)));
  });
}
/* from the tree back to the place where it was asked, with that answer open */
function nrShow(n, ask) {
  const t = tk.tree, d = n.d0; if (!t || !(t.shots || []).includes(d)) return; if (d.node) woOpen(d.node); else { if (wo.on) woClose(true); const i = tk.turns.findIndex(x => x.id === d.turn); if (i < 0) { note(tt('nrGone')); return; } if (i < tk.low) { tk.low = i; tkPaint(); } nr.last = d.id; tk.stick = false; }
  nrPlace(); const x = nrMount(t, d); x.follow = false; if (n.c.key !== d.now) x.api.pick(n.c.key); x.api.open(); nrSee(x, 'now'); if (ask) x.api.focus(); else x.api.root.focus({ preventScroll: true });
}
const nrKept = l => (Array.isArray(l) ? l : []).map(x => { const d = Shot.tidy(x, nrMore()); return d && d.turn ? { ...d, node: typeof x.node === 'string' ? x.node.slice(0, 40) : '', whole: x.whole === true, ask: x.ask === true, size: +x.size || 0, end: +x.end || 0, shut: true } : null; }).filter(Boolean).slice(-NRMOST);
const nrDoc = t => (t.shots || []).filter(d => d.cards.length && (!d.node || t.nodes[d.node])).slice(-NRMOST).map(d => ({ ...d, cards: Shot.few(d.cards, d.now, Shot.MOST) }));
/* keys that work without a click into the answer: 1 to 6 and Esc, which first leaves marking */
function nrKey(k) { if (k === 'Escape' && nrMk && nrMk.on) { nrMk.clear(); return true; } const d = nrDeck(), x = !wo.on ? nrOn() : d && !d.shut && nr.live.get(d.id); if (!x || !wo.on && !nrSeen(x)) return false; if (k === 'Escape') { x.api.shut(); return true; } if (k >= '1' && k <= String(Shot.TABS.length)) { x.follow = true; x.api.pick(Shot.keyAt(Shot.TABS[k - 1], Shot.subjectOf(x.d.now))); return true; } return false; }
