/* here: one short answer about what is picked on the map (shot.js). It stands at the top of the right column, above the
   details, so the map stays free. The page already holds the code it shows, so it writes down itself what the model has to
   know: the picked code, how the pieces connect, who stands around them and what the change did.
   Names of the code inside an answer lead to their places on the map. An answer is kept while the page is open: the same
   button on the same place brings it back at once, and a new one is asked for only when the code there has changed. */
const Here = (() => {
'use strict';
let H = null, box = null, on = null, lead = false; const made = new Map(), MOST = 30, ROOM = 12000;

function mount(h) {
  H = h; box = h.box; box.addEventListener('click', ev => {
    const n = ev.target.closest('[data-place]'); if (!n || !box.contains(n)) return; ev.preventDefault(); ev.stopPropagation(); lead = true; try { H.go(n.dataset.place); } finally { lead = false; }
  }, true);
  /* the answer is still being written, so names are looked for whenever something was added */
  new MutationObserver(() => names()).observe(box, { childList: true, subtree: true, characterData: true });
}

/* ---------- which place of the code a word means ---------- */
let known = null, knownOf = null;
const simple = n => String(n || '').split('.').pop(), low = s => s.toLowerCase();
function index() {
  const ix = H.ix(); if (knownOf === ix) return known; knownOf = ix; known = new Map(); if (!ix) return known;
  const put = (k, id) => { if (k) known.set(k, known.has(k) && known.get(k) !== id ? '' : id); };  // a name that two places have leads nowhere
  for (const t of ix.types.values()) if (!t.synthetic) put(simple(t.name), t.id);
  for (const m of ix.members.values()) { const t = ix.types.get(m.t); if (t && !t.synthetic) put(simple(t.name) + '.' + m.name, m.id); if (!ix.types.has(m.name)) put('.' + m.name, m.id); }
  return known;
}
function place(text) {
  const s = String(text || '').trim().replace(/\(.*\)$/, ''); if (!/^[A-Za-z_$][\w$]*(\.[\w$]+)?$/.test(s)) return ''; const k = index();
  return k.get(s) || (s.length > 3 && k.get('.' + s)) || '';
}
function names() {
  if (box.hidden) return; box.querySelectorAll('.sx code:not([data-seen]), .sx .kt b:not([data-seen]), .sx .kt h4:not([data-seen])').forEach(e => {
    if (e.children.length || e.closest('button, pre, .kt-code')) return; const text = e.textContent; e.dataset.seen = '1'; const id = place(text);
    if (id) { e.dataset.place = id; e.title = H.tr('Show it on the map'); e.tabIndex = 0; e.setAttribute('role', 'link'); e.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); e.click(); } }; }
  });
}
/* the places a typed question speaks of. People write names in small letters and with an ending of their language */
function spoken(q) {
  const ix = H.ix(), all = new Map(), got = new Map(); for (const t of ix.types.values()) if (!t.synthetic) all.set(low(simple(t.name)), ['t', t.id]); for (const m of ix.members.values()) if (m.name.length > 4 && !all.has(low(m.name))) all.set(low(m.name), ['m', m.id]);
  for (const w of low(q).match(/[\p{L}_$][\p{L}\p{N}_$]{3,}/gu) || []) for (let n = 0; n < 4 && w.length - n >= (n ? 6 : 4); n++) { const hit = all.get(w.slice(0, w.length - n)); if (hit) { got.set(hit.join(':'), { kind: hit[0], id: hit[1] }); break; } }
  return new Map([...got].slice(0, 4));
}
/* nothing is picked and nothing has changed: the project as a list of its parts */
function project() {
  const { model, ix } = H.state(), name = id => (ix.modules.get(id) || {}).name || id;
  return `// The project ${model.meta.repo}, its modules and what each of them uses:\n` + model.modules.slice(0, 40).map(m => { const ts = model.types.filter(t => t.module === m.id && !t.synthetic); return `// - ${m.name} (${m.kind}${m.test ? ', tests' : ''}, ${ts.length} types${ts.length ? ': ' + ts.slice(0, 14).map(t => simple(t.name)).join(', ') : ''})${(m.deps || []).length ? ' uses ' + m.deps.map(name).join(', ') : ''}`; }).join('\n').slice(0, 9000);
}

/* ---------- what the model has to know ---------- */
/* the project as it speaks about itself. Whoever asks "how does it work" asks about more than the map can hold; short: only as the background of another question */
async function whole(q, short) {
  try { const r = await fetch('api/brief?' + new URLSearchParams({ q: String(q || '').slice(0, 2000), ...(short ? { short: 1 } : {}) })); return r.ok ? (await r.json()).text || '' : ''; } catch (_) { return ''; }
}
async function material(x, req) {
  const q = req.q || req.of || x.d.q, ix = H.ix(); let items = x.items, said = q ? spoken(q) : new Map(), about;
  if (x.kind === 'none') { items = said; about = 'They look at a map of this project and have picked nothing on it, so the question is about the project.'; }
  else if (x.kind === 'change') about = 'They look at a map of the code with a change on it. <looking_at> is the whole change. Say what it does for the application and what they should know about it, not which files it touches.';
  else { about = `They look at a map of the code and have picked ${x.name} on it. <looking_at> is that place: its code, what it is connected with, and what the current change did to it. Say what it is for in this application, or what they ask about it. Do not retell the code line by line.`; if (said.size && items.size < 8) items = new Map([...items, ...said]); }
  items = new Map([...items].filter(([, p]) => (p.kind === 'm' ? ix.members.has(p.id) : p.kind === 'e' ? ix.types.has(p.s) && ix.types.has(p.t) : ix.types.has(p.id))));
  const here = items.size ? H.pack(items, ROOM) : project();
  const task = x.kind === 'change' || x.kind === 'none' ? '' : 'They asked nothing in words: they picked a place in the code and pressed "explain". The first line says what it is for in this application, in everyday words. Below it: when it comes into play, what it then does step by step with real values, and which of its neighbours it needs or serves. A mistake that you see in it stands last, in one or two sentences under a line of its own in **bold**, and never in the first line.\n';
  const none = x.kind === 'none', code = none ? 'The code, the project and its map are what counts.' : 'The code is what counts.', task0 = none && !q ? 'They asked nothing in words: they want to know what this project is and how it works.\n' : task;
  if (q && x.kind === 'change') about += ' But they typed a question, and it may be about the project itself and not about the change: then answer it from <project> alone. The change and what it touches are then not worth a word and are no example either: the example is an ordinary use of the program.';
  return { here, look: true, task: task0, project: none || q ? await whole(q, !none && (x.kind !== 'change' || said.size > 0)) : '', room: ROOM + 500, large: x.kind === 'change' && items.size > 4, about: about + ' There is no conversation with an agent here. ' + code + ' Write the names of types and functions in `backticks`, exactly as in the code: they lead to the map.' };
}

/* the words of the browser for a server that is gone say nothing to a person */
const run = (prompt, o) => answer(prompt, o).catch(e => { throw e && e.name === 'AbortError' ? e : new Error(H.said(String(e && e.message || ''))); });
async function answer(prompt, o) {
  if (o.asked && !o.web) { prompt += Real.lookup({ asked: o.asked, lang: H.lang() }); o = { ...o, web: true }; }
  const r = await fetch('api/shot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt, provider: H.provider(), tier: o.kind === 'draw' ? 'standard' : o.kind === 'free' ? (H.sets().quality === 'fast' ? 'standard' : 'best') : H.tier(o.long), ...(o.kind === 'free' ? { free: true } : {}), ...(o.pictures ? { pictures: o.pictures } : {}), ...(o.web ? { web: true } : {}), ...(o.look ? { look: true } : {}) }), signal: o.signal });
  if (!r.ok || !r.body) { let why = r.statusText; try { why = (await r.json()).error || why; } catch (_) { /* the status says it */ } throw new Error(why); }
  const reader = r.body.getReader(), dec = new TextDecoder(); let rest = '', text = '';
  for (;;) {
    const { value, done } = await reader.read(); rest += done ? dec.decode() : dec.decode(value, { stream: true }); const lines = rest.split('\n'); rest = lines.pop();
    for (const l of done && rest ? [...lines, rest] : lines) { if (!l.trim()) continue; const e = JSON.parse(l); if (e.error) throw new Error(e.error); if (e.look != null) { text = ''; if (o.onLook) o.onLook(e.look); } if (e.see != null) { text = ''; if (o.onSee) o.onSee(e.see); } if (e.read && o.onRead) o.onRead(e.read); if (e.text) text += e.text; }
    if (o.onText && text) o.onText(text); if (done) return text;
  }
}

/* ---------- the answer and its place ---------- */
const keyOf = s => s.kind + ':' + (s.kind === 'change' || s.kind === 'none' ? '' : [...s.items.keys()].join('|')) + '@' + JSON.stringify(H.scope());
const print = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + '.' + h; };
function make(s, key, sum) {
  const d = { id: 'h' + Date.now().toString(36), q: '', cards: [], now: '', shut: false }, x = { d, key, sum, kind: s.kind, items: new Map(s.items), name: s.label };
  x.api = Shot.mount(d, { lang: H.lang(), say: { wait: H.tr('Reading the code for the point…'), wide: H.tr('Draw on the map'), wide_t: H.tr('The whole matter, step by step, on the map') }, material: r => material(x, r), run, get wish() { return Guide.words(H.sets(), ['map', 'pictures']); }, get memo() { return H.sets().memo; }, get off() { return H.sets().toolsOff; }, get how() { return H.sets().answer; }, get draws() { return H.sets().draw !== false; }, get freehand() { return H.sets().freehand === true; }, get sees() { return H.provider() === 'claude'; }, marks: H.marks, get web() { return H.sets().web !== false && H.provider() === 'claude'; }, always: q => H.ever(q),
    art: (f, size, i) => { const e = document.createElement('span'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" style="display:block;overflow:visible">${Press.figure(f, size / 2, size / 2, size * .94, { color: Object.values(Press.INK)[[1, 5, 2, 0][i % 4]], res: 1.6 })}</svg>`; return e; },
    copy: s2 => H.copy(s2), help: () => H.help(), wide: r => { const c = r.card; hide(); H.wide(Shot.subject(r.q, c && c.q, d.q) || c && c.key !== 'point' && c.got || '', r.as || '', [...x.items.values()]); }, close: () => { if (!d.cards.length) made.delete(key); hide(); }, ...(H.slides ? { slides: r => { const c = r.card; H.slides(Shot.subject(r.q, c && c.q, d.q) || c && c.key !== 'point' && c.got || '', Shot.said(c)); } } : {}) });
  made.set(key, x); while (made.size > MOST) { const [k, old] = made.entries().next().value; if (old === on) break; old.api.drop(); made.delete(k); } return x;
}
function show(x) {
  on = x; const head = document.createElement('p'); head.className = 'say-of'; const b = document.createElement('button'); b.type = 'button'; b.className = 'say-go'; b.textContent = x.name;
  const first = [...x.items.values()][0]; if (x.kind === 'place' && first) { b.title = H.tr('Show it on the map'); b.onclick = () => { lead = true; try { H.go(first.id); } finally { lead = false; } }; } else b.disabled = true;
  const paper = document.createElement('div'); paper.className = 'shown'; paper.append(x.api.root); // the answer is shown, the name over it is not
  head.append(b); box.replaceChildren(head, paper); box.hidden = false; x.api.open(); H.shown(true, x.kind); names();
}
function hide() { if (!on) return; on = null; box.hidden = true; box.replaceChildren(); H.shown(false); }
/* asked: with words, or only for the place that is picked */
function ask(q = '', want = '') {
  const s = H.subject(), a = q ? Aim.read(q) : null; if (a && a.always) H.ever(q); if (!want && a && (a.as || a.size === 'wide' && !Aim.bare(q))) { H.wide(q, a.as, [...s.items.values()]); return; }
  const key = keyOf(s), sum = print(s.items.size ? H.pack(s.items, ROOM) : 'none'); let x = made.get(key);
  if (x && x.sum !== sum && (x !== on || !q)) { x.api.drop(); made.delete(key); x = null; } // the code there is not the same any more
  if (!x) { x = make(s, key, sum); x.d.q = q; show(x); x.api.ask(want ? { want, q, key: want, bare: !q } : Shot.start(q)); } else { if (x !== on) show(x); if (want && !q) x.api.pick(Shot.keyAt(want, Shot.subjectOf(x.d.now))); else if (want) { const c = x.api.card; if (c && c.want === want) x.api.fix(q); else x.api.ask({ want, q, key: Shot.keyOf(want, q) }); } else if (q) x.api.type(q); else x.api.open(); }
  x.api.root.focus({ preventScroll: true });
}
/* somebody picked another place by themselves: the answer steps aside. When they came there through the answer, it stays */
function moved() { if (on && !lead && keyOf(H.subject()) !== on.key) hide(); }
function drop() { hide(); made.forEach(x => x.api.drop()); made.clear(); }
return { mount, ask, run, hide, moved, drop, place, spoken, whole, project, get open() { return !!on; }, get lead() { return lead; }, shut() { if (on) on.api.shut(); } };
})();
