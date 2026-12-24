/* Brings the conversations of the person who is signed in to claude.ai in this browser to Lector on the same computer.

   It only reads, one request after another, and only while Lector is running. Which conversation is missing or has grown is
   known to Lector: it is told what there is and answers with what it needs, so nothing is fetched twice and a browser that was
   closed in the middle goes on where it stopped. What is read goes to 127.0.0.1 and nowhere else. */
importScripts('where.js');

const WHOLE = 6 * 36e5, PAGE = 100, PIECE = 400, MOST = 400;
const wait = ms => new Promise(done => setTimeout(done, ms));
const mine = chrome.runtime.getManifest().version;
let running = false, again = false;

/* ---------- Lector ---------- */
async function tell(item) {
  const r = await fetch(LECTOR + '/api/claude/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ v: mine, ...item }) });
  if (!r.ok) throw Object.assign(new Error('Lector ' + r.status), { lector: true });
  return r.json();
}
const say = (on, done = 0, total = 0, error = '') => tell({ do: 'state', on, done, total, error });

/* ---------- Claude ---------- */
class Refused extends Error { constructor(status, path) { super(status + ' ' + path); this.status = status; } }
read.gap = 350;  // a pause between two questions, so that Claude is not asked faster than a person clicks through a list
let last = 0;
async function read(path, headers) {
  for (let turn = 0; ; turn++) {
    const rest = last + read.gap - Date.now(); if (rest > 0) await wait(rest); last = Date.now();
    const r = await fetch(CLAUDE + path, { credentials: 'include', headers: { Accept: 'application/json', ...headers } });
    if (r.status === 429 && turn < 3) { await wait(Math.min(60, +r.headers.get('retry-after') || 10 * (turn + 1)) * 1000); continue; }
    /* the path without its ids: it is shown to the person when something does not work */
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Refused(r.ok ? 'no JSON' : r.status, path.split('?')[0].replace(/[\w-]{20,}/g, '…'));
    return r.json();
  }
}
const rowsOf = x => Array.isArray(x) ? x : x && (Array.isArray(x.data) ? x.data : x.sessions || x.events || x.items) || [];
const idOf = x => String(x && (x.uuid || x.id) || '');

/* the lists: page after page while there is something Lector does not have, and to the very end now and then */
async function list(kind, whole, page) {
  const need = {}, seen = new Set();
  for (let n = 0; n < MOST; n++) {
    const got = await page(n), rows = rowsOf(got.rows).filter(x => idOf(x) && !seen.has(idOf(x)));
    rows.forEach(x => seen.add(idOf(x)));
    if (!rows.length) break;
    const ask = (await tell({ do: 'list', kind, rows: rows.map(slimRow) })).need; Object.assign(need, ask);
    if (!got.more || !whole && !Object.keys(ask).length) break;
  }
  return need;
}
const slimRow = x => Object.fromEntries(Object.entries(x).filter(([k, v]) => v == null || typeof v !== 'object' || ['session_context', 'sources', 'config', 'outcomes'].includes(k)));

async function chats(org, whole) {
  const at = '/api/organizations/' + org + '/chat_conversations', updated = {};
  const need = await list('chat', whole, async n => { const r = await read(`${at}?limit=${PAGE}&offset=${n * PAGE}`), rows = rowsOf(r); rows.forEach(x => { updated[idOf(x)] = x.updated_at || ''; }); return { rows, more: rows.length >= PAGE }; });
  const ids = Object.keys(need); let i = 0;
  for (const id of ids) {
    await say('chat', i++, ids.length); let talk = null;
    try { talk = await read(`${at}/${id}?tree=True&rendering_mode=messages&render_all_tools=true`); } catch (e) { if (![400, 403, 404].includes(e.status)) throw e; }
    await tell({ do: 'text', kind: 'chat', id, talk, updated: updated[id] || '' });
  }
}

/* ---------- Claude Code in the cloud ---------- */
const CODE = ['/v1/code/sessions', '/v1/sessions'];
async function code(org, whole) {
  const headers = { 'anthropic-version': '2023-06-01', 'anthropic-beta': 'ccr-byoc-2025-07-29', 'x-organization-uuid': org }, known = (await chrome.storage.local.get('code')).code;
  let base = '', first = null, no = null;
  for (const path of known ? [known, ...CODE.filter(x => x !== known)] : CODE) try { first = await read(path + '?limit=50', headers); base = path; break; } catch (e) { if (!(e instanceof Refused)) throw e; no = no || e; }
  if (!base) throw no;
  if (base !== known) await chrome.storage.local.set({ code: base });
  const updated = {}; let now = first;
  const need = await list('code', whole, async n => {
    if (n) now = await read(base + '?limit=50&' + (now.next_cursor ? 'cursor=' + encodeURIComponent(now.next_cursor) : 'after_id=' + encodeURIComponent(now.last_id || idOf(rowsOf(now).at(-1)))), headers);
    rowsOf(now).forEach(x => { updated[idOf(x)] = x.updated_at || x.last_event_at || x.created_at || ''; });
    return { rows: rowsOf(now), more: !!(now.next_cursor || now.has_more) };
  });
  const ids = Object.keys(need); let i = 0;
  for (const id of ids) {
    await say('code', i++, ids.length); let got = { events: [], at: need[id] };
    try { got = await events(base + '/' + id + '/events', headers, need[id]); } catch (e) { if (![400, 403, 404].includes(e.status)) throw e; }
    for (let k = 0; k === 0 || k < got.events.length; k += PIECE) await tell({ do: 'text', kind: 'code', id, events: got.events.slice(k, k + PIECE), last: k + PIECE >= got.events.length, at: got.at, updated: updated[id] || '' });
  }
}
/* Everything said in a session after the event `from`, in order. Without `from` the server may begin at either end of the
   session, so the way that brings something new is the way to go on. */
async function events(path, headers, from) {
  const all = new Map(), time = x => String(x && x.created_at || ''), key = x => String(x.uuid || x.id || (x.user || x.assistant || {}).uuid || JSON.stringify(x).slice(0, 300)); let at = from, newest = '';
  const ask = async more => {
    const r = await read(path + '?limit=500' + more, headers), rows = rowsOf(r), fresh = rows.filter(x => !all.has(key(x))), top = rows.map(time).sort().at(-1) || ''; fresh.forEach(x => all.set(key(x), slim(x)));
    const p = { fresh: fresh.length, more: !!(r.next_cursor || r.has_more), cursor: r.next_cursor || '', first: r.first_id || rows.length && key(rows[0]), last: r.last_id || rows.length && key(rows.at(-1)) };
    if (rows.length && top >= newest) { newest = top; at = p.last; } return p;
  };
  const on = p => p.cursor ? '&cursor=' + encodeURIComponent(p.cursor) : '&after_id=' + encodeURIComponent(p.last), back = p => '&before_id=' + encodeURIComponent(p.first);
  const walk = async (p, step) => { for (let n = 0; p.more && p.fresh && n < MOST; n++) p = await ask(step(p)); };
  if (from) await walk(await ask('&after_id=' + encodeURIComponent(from)), on);
  if (!all.size) { const p = await ask(''); if (p.more) { const q = await ask(on(p)); if (q.fresh) await walk(q, on); else await walk(await ask(back(p)), back); } }
  return { events: [...all.values()].filter(x => x.said).sort((a, b) => time(a) < time(b) ? -1 : time(a) > time(b) ? 1 : 0), at };
}
/* results of tools and pictures stay in the browser: Lector does not show them, and they are most of the weight */
function slim(x) {
  const kind = ['user', 'assistant'].find(k => x.type === k || x[k]); if (!kind) return { created_at: x.created_at };
  const cut = v => Array.isArray(v) ? v.map(cut) : v && typeof v === 'object' ? v.type === 'tool_result' ? { type: 'tool_result' } : v.type === 'image' || v.type === 'document' || v.type === 'thinking' ? { type: v.type } : Object.fromEntries(Object.entries(v).map(([k, y]) => [k, cut(y)])) : v;
  return { ...cut(x), said: true };
}

/* ---------- one round ---------- */
async function round() {
  let hello; try { hello = await tell({ do: 'hello' }); } catch (e) { return; }  // Lector is not running
  const kept = await chrome.storage.local.get(['whole', 'renewed']);
  if (hello.v && hello.v !== mine && kept.renewed !== hello.v) { await chrome.storage.local.set({ renewed: hello.v }); chrome.runtime.reload(); return; }  // Lector was updated, and this add-on with it
  const wrong = [];
  try {
    let orgs; try { orgs = rowsOf(await read('/api/organizations')); } catch (e) { if ([401, 403].includes(e.status)) { await say('signin', 0, 0, e.message); return; } throw e; }
    orgs = orgs.filter(o => idOf(o) && (!Array.isArray(o.capabilities) || o.capabilities.some(c => /chat|claude|raven/.test(c))));
    if (!orgs.length) { await say('signin'); return; }
    const whole = !(kept.whole > Date.now() - WHOLE);
    for (const o of orgs) for (const part of [code, chats]) try { await part(idOf(o), whole); } catch (e) { if (!(e instanceof Refused)) throw e; wrong.push(e.message); }
    if (whole && !wrong.length) await chrome.storage.local.set({ whole: Date.now() });
    await say('ready', 0, 0, wrong.slice(0, 2).join(', '));
  } catch (e) { if (!e.lector) try { await say('ready', 0, 0, String(e && e.message || e)); } catch (x) { /* Lector was closed meanwhile */ } }
}
async function go() {
  if (running) { again = true; return; } running = true;
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 2e4);  // the browser stops an add-on that looks idle
  try { do { again = false; await round(); } while (again); } finally { running = false; clearInterval(awake); }
}
chrome.alarms.get('look', a => { if (!a) chrome.alarms.create('look', { periodInMinutes: 1 }); });
chrome.alarms.onAlarm.addListener(go);
chrome.runtime.onInstalled.addListener(go);
chrome.runtime.onStartup.addListener(go);
chrome.action.onClicked.addListener(() => { chrome.tabs.create({ url: LECTOR }); go(); });
