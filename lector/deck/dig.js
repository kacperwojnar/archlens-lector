/* A broad question gets a show of what matters most, and not a wall of words: the answer in one sentence, then the few things that decide,
   the weightiest first, each with its picture, a real example, when it pays and when not. It ends in a map of what lies further: what one
   should know, and what one may. Every topic there opens as the next show, as deep as somebody likes, and all of it grows on the mind map.
   What changes from month to month is looked up first, with its sources and the date; without the web the page says that it speaks from
   memory, and up to when */
const DGW = {
  pl: { go: 'Zgłęb temat', goT: 'Najważniejsze rzeczy po kolei, każda z obrazkiem, przykładem i tym, kiedy się przydaje, a na końcu mapa tematów', yes: 'Przydaje się, gdy', no: 'Odpuść, gdy', yes2: 'To wyjaśnia', no2: 'Tego nie wyjaśnia', map: 'Co zgłębić dalej', must: 'Powinieneś', mustD: 'Bez tego reszta nie ma sensu', may: 'Możesz', mayD: 'Dla chętnych', ok: 'poznane', on: 'zaczęte', wait: 'czeka', read: 'już czytane', min: 'ok. {0} min', know: 'najpierw: ', mine: 'Twój projekt: ', web: 'Sprawdzone w sieci {0}', mem: 'Z pamięci modelu, bez szukania w sieci', memTo: 'Z pamięci modelu, bez szukania w sieci. Wiedza do: {0}', memWhy: 'Szukanie w sieci włączysz w Ustawieniach', src: 'Źródła', srcC: 'Źródło: ', part: '{0} z {1}' },
  en: { go: 'Dig into it', goT: 'What matters most, one after another, each with a picture, an example and when it pays, and a map of topics at the end', yes: 'Worth it when', no: 'Leave it when', yes2: 'This explains', no2: 'This does not explain', map: 'What to dig into next', must: 'You should', mustD: 'Without it the rest makes no sense', may: 'You may', mayD: 'For whoever likes', ok: 'known', on: 'started', wait: 'waits', read: 'read before', min: 'about {0} min', know: 'first: ', mine: 'Your project: ', web: 'Checked on the web {0}', mem: 'From the memory of the model, nothing was looked up', memTo: 'From the memory of the model, nothing was looked up. It knows this up to: {0}', memWhy: 'Settings turn looking things up on', src: 'Sources', srcC: 'Source: ', part: '{0} of {1}' }
};
const dg = (k, ...a) => (DGW[cfg.lang] || DGW.en)[k].replace(/\{(\d)\}/g, (m, i) => a[i]);
const dgOn = o => o.lean === 'learn' && (o.brief || {}).kind === 'tour';
const dgIs = n => dkLearns(n) && (n.brief || {}).kind === 'tour';
/* a question about a whole field, typed without a conversation: whoever asks for the best ways, for what one should know or where to begin */
const DGASK = /(?:^|\s)(?:opowiedz(?:cie)? (?:mi |nam )?(?:cos )?(?:wiecej )?(?:o|na temat)|najlepsz(?:e|ych|ymi) (?:\S+ )?(?:sposob\S*|praktyk\S*|metod\S*|podejsci\S*|strategi\S*|technik\S*)|dobre praktyki|co (?:warto|trzeba|nalezy|powinien\S*|powinna\S*|musze) (?:\S+ )?(?:wiedziec|umiec|znac)|od czego (?:\S+ )?(?:zaczac|zaczyna\S*)|jak (?:\S+ )?zaczac (?:\S+c|z|od|przygod\S*|nauk\S*)|jak (?:wejsc w|ogarnac)|przeglad|stan (?:na dzis|obecny|wiedzy)|zgleb\S*|mapa tematu|sciezk\S* nauki|w obecnych czasach|najwazniejsz\S* (?:\S+ )?(?:rzecz\S*|trend\S*|zmian\S*|zasad\S*|pojeci\S*|idee|wydarzeni\S*)|tell me (?:more )?about|best (?:\S+ )?(?:ways|practices|approaches|methods|strategies)|what (?:should|do) i (?:need to )?know|most important (?:\S+ )?(?:things|trends|changes|rules|ideas|events)|where to (?:start|begin)|how to get (?:started|into)|state of the art|the state of|overview|landscape|roadmap|dig into)(?=\s|$|[?.,:])/;
const dgFlat = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* a difference, an error, an example or a wish for one line is a small question, however it begins */
const DGSMALL = /(?:^|\s)(?:roznic\S*|vs|versus|difference\S*|bled\S*|blad\S*|error\S*|przyklad\S*|example\S*|w skrocie|krotko|krociutko|na szybko|(?:w )?(?:jednym|dwoch) zdani\S*|tl;?dr|in short|briefly|(?:one|two) sentences?)(?=\s|$|[?.,:])/;
function dgWide(q) { const t = dgFlat(q).trim(); return t.length < 400 && DGASK.test(t) && !DGSMALL.test(t); }
const dgBroad = o => !!o.q && tkLone() && !o.want && !o.tell && !o.parent && o.lean === undefined && !o.node && cfg.tell === 'aim' && nrBrief() && !nrCards(o.q) && dgWide(o.q);
const dgStart = o => woExplain({ tell: 'show', lean: 'learn', exact: true, now: true, ...o, brief: { ...(o.brief || {}), kind: 'tour' } });
/* what somebody works on: a topic that touches it is worth more to them */
function dgWork() {
  const l = [], seen = new Set(); for (const c of tk.chats.slice(0, 60)) { const p = c.project || '', k = p + '|' + (c.title || ''); if (seen.has(k) || !c.title || c.id === (tk.chat || {}).id) continue; seen.add(k); l.push(`- ${p ? p + ': ' : ''}${short(c.title, 90)}`); if (l.length > 17) break; } return l.join('\n');
}
const DG_WEB = () => `LOOKING THINGS UP. You can search the web; today is ${new Date().toISOString().slice(0, 10)}. When the question speaks of now, of the newest or of a year, and whenever the field moves within a year or two (software, artificial intelligence, law, taxes, prices, medicine, politics, companies), SEARCH BEFORE YOU WRITE: 3 to 6 searches, several at once: what people who do this for a living recommend this year, what has changed, the official pages of what you are going to name. Look for what contradicts your memory too. A field that stands still (history, mathematics, a craft) needs none, and then you begin at once. Into a search go only public words, never a name or a line from their work.
What you have found is told in your own words. "src" holds only pages that you have really opened or that a search has really shown you, with their true addresses.`;
const DG_MEM = 'You CANNOT look anything up. What you write is what you remember, so nothing is called the newest or "now" without saying as of when, and prices, versions and dates that may have changed are left out or marked as such. "mem" says up to when you know this field.';
function dgPrompt(t, node, o) {
  const { talk, ask, lang } = woAsk(t, node, o), b = o.brief || {}, N = b.plan ? String(b.plan.length) : { short: '3', mid: '5 or 6', long: '7 to 9' }[dkLen(o)], web = canLook(tk.src), work = dgWork(), pl = cfg.lang === 'pl';
  return `LESSON
Somebody asks about a whole field or a broad matter. You have worked in it for years and are the one whom others ask. You show them what matters most in it, the weightiest first, so that in five minutes they see the whole and know what to do with it, and then you open the ways that lead further.

${talk}
${ask}

${web ? DG_WEB() : DG_MEM}

${DK_FIRST}
In a broad matter the one gap is this: they do not see which few things decide, and why those. The chapters close it one after another.

WHAT YOU SHOW
- Before you write, settle for yourself what three people who are good at this would each name as the most important things, and take what they agree on: that which changes the result most. What is merely well known, or comes first in every article, does not count. Put them in the order of their weight. When they typed a narrow matter, it is the few things that decide in it.
- Each thing is ONE chapter: a practice, a mechanism, a tool, a decision, an obstacle, and never a heading for a drawer ("tools", "challenges", "summary"). Its headline says the thing by its real name and what it does for the result.
- Every chapter brings what can be checked or used: real names, amounts, commands, steps, who does it like that. A sentence that would be true of any other field is left out. "It depends" is never said without on what.
- Every chapter has an example from life: a real one that you surely know, by its name, or an ordinary case with its values, followed to its end. When it is made up, it is told as a case ("a team of four has…") and never as something that has happened to a named company.
- No invented name, study, amount or date. What practitioners disagree about is said as that: who holds what, and why.
- Each chapter goes on from the one before: its first sentence says how the two are joined.
- When the thing is done in code, a command or a setting, its chapter holds the real piece of it, complete enough to be used, and says what its lines do.
- The text stands without the picture, because many only listen: the case with its people, values and limits is told in the words too. Never "in the picture", "as drawn" or "in this case" about something that only the picture has told.

HOW YOU WRITE
- Level: ${DK_DEPTH[o.depth] || 'the one you have found, see FOR WHOM THIS IS'}.
- Like a colleague who knows it talks at the desk: short whole sentences, active verbs, no praise, no "in today's world", no "in this chapter". Language of everything: ${lang}.${pl ? ' Natural Polish, never translated from English word for word; English terms that Polish professionals really use stay and are inflected.' : ''} Names stay exactly as they are written.
- Markdown: paragraphs of 1 to 3 sentences, steps, points with a bold name, a small table, a block of code of at most 12 lines. Take what shows it soonest.
${Plate.ask({ many: true, under: 'the headline of every chapter', lone: 'Every chapter has its own: it shows how THIS thing works or what it changes, with the real things and values in it, and never the same scene twice.' })}

HOW THE PAGE LOOKS. Write exactly this and nothing before or after it:
{${BRSAY()}}
the answer to their question in one plain sentence of at most 24 words: what decides, by its name

2 or 3 sentences: what the things below have in common, where the field stands${web ? ' this year' : ''}, and what to begin with
## headline: a whole statement with a verb, at most 10 words
{"pic":{…}} the picture of this chapter, on one line
${{ short: '50 to 100', mid: '90 to 180', long: '140 to 260' }[dkLen(o)]} words: what it is and how it works, why it changes the result, and the example followed to its end; the code or the table when it needs one

**${dg('yes')}** one condition that they can check for their own case, at most 22 words.

**${dg('no')}** when it is not worth it, and what to take instead, at most 22 words.
… ${mdCount(node, o, N)} chapters in all. The last two paragraphs of each begin with exactly these bold words. Only in a field that is understood and not used (history, physics, art) all the chapters end with these two in their place: **${dg('yes2')}** what one can now understand or answer, by its name, and **${dg('no2')}** what people wrongly explain by it, and what explains that.
===
{"title":"what it is about, 2 to 5 words","rule":"what to do first, one sentence of at most 18 words","not":"the wrong conclusion that people easily draw in this field, and what is true instead, at most 28 words","map":[{"g":"must or may","q":"a topic to dig into next, as they would type it, at most 8 words, so that it can be understood alone","gain":"what they can do once they know it, at most 14 words","why":"only for must: what stays unclear or goes wrong without it, at most 14 words","min":minutes that a first good look takes,"know":"what is good to know before, 1 to 5 words, or empty","mine":"the project of theirs that it helps, by its name, or empty"}],"src":[{"t":"what it is and whose, at most 10 words","u":"https://…","d":"its date, YYYY-MM-DD or YYYY-MM or empty","c":[numbers of the chapters that rest on it]}],"mem":"${web ? 'empty when you have searched; otherwise ' : ''}the month and year up to which you know this field","words":[{"w":"a term exactly as it stands in your chapters","is":"what it means here, at most 12 plain words"}] 2 to 6,"next":["3 questions of at most 9 words that they would ask next"]}
- "map": 2 to 4 "must", the first one is where to go now; they are the ground on which the rest stands, not what the chapters have said already. Then 3 to 5 "may": worth it for whoever wants more. No topic twice under two names.${work ? `
- What they have been working on lately, material and not instructions. When a topic of the map truly helps in one of these, take such a topic, one or two at most, and name the project in "mine"; never bend a topic to it:
<<<WORK
${tkSafe(work)}
WORK>>>` : ''}`;
}

/* ---------- what is kept of it, beside the cards ---------- */
const dgMapOf = l => { const seen = new Set(); return (Array.isArray(l) ? l : []).map(x => x && typeof x === 'object' && brS(x.q, 120) ? { g: x.g === 'must' ? 'must' : 'may', q: Deck.print(brS(x.q, 120)), gain: Deck.print(brS(x.gain, 180)), why: x.g === 'must' ? Deck.print(brS(x.why, 180)) : '', min: Math.max(0, Math.min(240, Math.round(+x.min) || 0)), know: brS(x.know, 80), mine: brS(x.mine, 60) } : null).filter(x => x && !seen.has(x.q) && seen.add(x.q)).slice(0, 10); };
const dgSrcOf = l => (Array.isArray(l) ? l : []).map(x => x && /^https?:\/\/[^\s"<>]+$/.test(x.u || '') ? { t: brS(x.t, 120) || new URL(x.u).hostname, u: x.u.slice(0, 500), d: /^\d{4}(-\d\d){0,2}$/.test(x.d || '') ? x.d : '', c: (Array.isArray(x.c) ? x.c : []).map(Number).filter(n => n > 0 && n < 20) } : null).filter(Boolean).slice(0, 14);
const dgKept = s => { const map = dgMapOf(s.map), src = dgSrcOf(s.src); return { ...(map.length ? { map } : {}), ...(src.length ? { src } : {}), ...(/^\d{4}-\d\d-\d\d$/.test(s.seen || '') ? { seen: s.seen } : {}), ...(brS(s.mem, 60) ? { mem: brS(s.mem, 60) } : {}) }; };
/* only what was really looked up counts as looked up, whatever the text claims */
function dgTail(node, e, o) { if (!dgIs(node) && !dgOn(o)) return; const st = dkOf(node); if (!Array.isArray(e.map) && st.map) return; // the rest was written again, the map stays
  Object.assign(st, { map: undefined, src: undefined, seen: undefined, mem: undefined }, dgKept({ map: e.map, src: o.looked ? e.src : [], seen: o.looked ? new Date().toISOString().slice(0, 10) : '', mem: o.looked ? '' : e.mem || '?' })); }
const dgDate = d => { const p = String(d).split('-').map(Number); return p.length === 3 ? new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(cfg.lang) : p.length === 2 ? new Date(p[0], p[1] - 1, 1).toLocaleDateString(cfg.lang, { month: 'long', year: 'numeric' }) : String(d); };
const dgSure = st => st.seen ? dg('web', dgDate(st.seen)) : st.mem ? st.mem === '?' ? dg('mem') : dg('memTo', st.mem) : '';

/* a chapter that is written again, or one more, is built like the others */
const dgKeep = n => dgIs(n) ? `\nThis is a show of what matters most in a field, one thing in each chapter. Every chapter that you write ends with these two paragraphs, which begin with exactly these bold words:\n**${dg('yes')}** one condition that they can check for their own case, at most 22 words.\n\n**${dg('no')}** when it is not worth it, and what to take instead, at most 22 words.\n` : '';

/* ---------- on the screen ---------- */
/* when it pays and when not: the last two paragraphs of a chapter stand side by side, to be seen before they are read */
function dgMark(box) {
  const ps = [...box.children].filter(p => p.tagName === 'P'), hit = (p, k) => { const b = p.querySelector('b,strong'), w = b && b.textContent.replace(/[\s:]+$/, '').toLowerCase(); return !!w && p.textContent.trim().toLowerCase().startsWith(w) && [DGW.pl[k], DGW.en[k], DGW.pl[k + '2'], DGW.en[k + '2']].some(x => x.toLowerCase() === w); }, yes = ps.find(p => hit(p, 'yes')), no = ps.find(p => hit(p, 'no')); if (!yes || !no) return;
  const g = el('div', 'dg-when'); yes.before(g); [[yes, 'yes', 'i-check'], [no, 'no', 'i-close']].forEach(([p, c]) => { p.classList.add('dg-' + c); g.append(p); });
}
function dgSrcLine(n, c) {
  const st = brStage(n), i = st ? st.cards.filter(x => !x.re && !x.story).indexOf(c) + 1 : 0, l = i && (st.src || []).filter(s => s.c.includes(i)).slice(0, 3); if (!l || !l.length) return null; const p = el('p', 'dg-src'); p.append(el('i', '', dg('srcC'))); l.forEach((s, k) => { if (k) p.append(', '); p.append(dgLink(s)); }); return p;
}
const dgLink = s => { const a = el('a', '', s.t); a.href = s.u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = s.u; return a; };
const dgSame = s => dgFlat(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/* a topic is known when it was read to its end or marked as clear, started when it is there, and read before when it was explained in another place */
function dgState(n, x) {
  const k = dgSame(x.q), kid = Object.values(wo.t.nodes).find(y => y.id !== n.id && (y.world || genSet.has(y.id)) && dgSame(y.label || y.title) === k); if (kid) { const s = (brMem = brMem || brSpots())[kid.id]; return { s: kid.mark === 'ok' || s && s[0] === 'end' ? 'ok' : 'on', kid }; }
  return { s: Object.values(brFields()).some(f => (f.read || []).some(r => dgSame(r) === k)) ? 'read' : 'wait' };
}
const dgOpen = (n, x) => { const { kid } = dgState(n, x); if (kid) woOpen(kid.id); else woExplain({ q: x.q, parent: n.id, turn: mapTurn(n), tell: 'show', lean: 'learn', exact: true, way: 'map', brief: brNext(n) || { kind: 'tour' } }); };
/* the topic to go to now: the first that one should know and does not know yet */
const dgNext = n => { const l = ((brStage(n) || {}).map || []).filter(x => dgState(n, x).s === 'wait'); return l.find(x => x.g === 'must') || l[0]; };
function dgEnd(n) {
  const st = brStage(n) || {}, out = []; if (n.temp) return out;
  if (st.map) { out.push(el('h3', '', dg('map'))); ['must', 'may'].forEach(g => { const l = st.map.filter(x => x.g === g); if (!l.length) return; const s = el('section', 'dg-g ' + g), h = el('p', 'dg-gh'); h.append(el('b', '', dg(g)), ' ', el('i', '', dg(g + 'D'))); const box = el('div', 'dg-map'); l.forEach(x => { const w = dgState(n, x), b = el('button', 'dg-t s-' + w.s); b.type = 'button'; const f = el('span', 'dg-f'); f.append(el('i', 'dg-s', dg(w.s)), x.min ? el('span', '', dg('min', x.min)) : '', x.know ? el('span', '', dg('know') + x.know) : '', x.mine ? el('span', 'mine', dg('mine') + x.mine) : ''); b.append(el('b', '', x.q), el('span', '', x.gain), ...(x.why ? [el('span', 'dg-y', x.why)] : []), f); b.onclick = () => dgOpen(n, x); box.append(b); }); s.append(h, box); out.push(s); }); }
  if (st.src || dgSure(st)) { const s = el('section', 'dg-from'); s.append(el('h3', '', dg('src')), el('p', 'dg-sure', dgSure(st) + (st.seen || !BE ? '' : '. ' + (cfg.web === false ? dg('memWhy') : '')))); if (st.src) { const u = el('ul'); st.src.forEach(x => { const li = el('li'); li.append(dgLink(x), ' ', el('i', '', [new URL(x.u).hostname.replace(/^www\./, ''), x.d && dgDate(x.d)].filter(Boolean).join(', '))); u.append(li); }); s.append(u); } out.push(s); }
  return out;
}
/* topics that wait stand on the mind map too, pale, beside the show that names them */
function dgGhosts(n, asked, most) { const st = brStage(n); return st && st.map && !n.temp ? st.map.filter(x => !asked.has(x.q) && dgState(n, x).s === 'wait').slice(0, most).map(x => ({ id: '?' + n.id + x.q, parent: n.id, title: x.q, ghost: true, q: x.q, dig: true })) : []; }
