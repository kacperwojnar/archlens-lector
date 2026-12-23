/* Which version this page and its server are, and the way to the newest one. Both apps use it: the server says what it runs
   (version.py), start.py fetches and restarts, and this part says it in words and waits for the server to come back.
   The same block lives in lector/index.html between the FRESH marks; a test keeps the two identical. */
const Fresh = (() => {
'use strict';
const WORDS = {
  pl: { newest: 'Masz najnowszą wersję.', here: 'Ta wersja działa teraz.', newer: 'Jest nowsza wersja.', old: 'W folderze jest nowszy kod, a program działa jeszcze na starym.', page: 'Ta strona jest starsza niż program. Odśwież ją.',
    busy: 'Pobieram najnowszą wersję i uruchamiam obie aplikacje jeszcze raz. Strona odświeży się sama.', failed: 'Aktualizacja się nie udała.', slow: 'Program nie wrócił po trzech minutach. Uruchom start.cmd (Windows) albo start.py z folderu projektu.',
    hand: 'Uruchom start.cmd (Windows) albo start.py z folderu projektu.', update: 'Zaktualizuj', restart: 'Uruchom ponownie', reload: 'Odśwież', from: 'z' },
  en: { newest: 'This is the newest version.', here: 'This version is running now.', newer: 'There is a newer version.', old: 'The folder holds newer code, and the program still runs the old one.', page: 'This page is older than the program. Refresh it.',
    busy: 'Fetching the newest version and starting both apps again. The page refreshes by itself.', failed: 'The update failed.', slow: 'The program did not come back within three minutes. Run start.cmd (Windows) or start.py from the project folder.',
    hand: 'Run start.cmd (Windows) or start.py from the project folder.', update: 'Update', restart: 'Restart', reload: 'Refresh', from: 'from' },
};
const EVERY = 3e5, SOON = 6e4, WAIT = 18e4;
let view = null, page = '', asked = 0, busy = false, trouble = '', lang = () => 'pl', changed = () => {}, tell = () => {};
const w = key => (WORDS[lang()] || WORDS.en)[key];
const ask = () => fetch('api/version', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);

function state() {
  if (busy) return 'busy';
  if (!view) return '';
  return view.old ? 'old' : view.newer ? 'newer' : page && view.page && view.page !== page ? 'page' : view.checked ? 'newest' : 'here';
}
function day() {
  const d = new Date(view.date + 'T12:00:00');
  return isNaN(d) ? '' : d.toLocaleDateString(lang() === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
function text() {
  const now = state(); if (!now) return '';
  if (now === 'busy') return w('busy');
  const which = view.commit ? ` ${view.commit}${day() ? ' ' + w('from') + ' ' + day() : ''}.` : '';
  if (trouble) return w('failed') + ' ' + trouble.trim().replace(/[^.!?]$/, '$&.');
  return w(now) + ((now === 'old' || now === 'newer') && !view.canUpdate ? ' ' + w('hand') : '') + which;
}
/* what the button beside the text does now; nothing when there is nothing to do */
function button() {
  const now = state();
  return now === 'page' ? w('reload') : now === 'old' && view.canUpdate ? w('restart') : now === 'newer' && view.canUpdate ? w('update') : '';
}
const due = () => ['old', 'newer', 'page'].includes(state());

async function look() {
  if (busy || Date.now() - asked < SOON) return;
  asked = Date.now();
  const was = state(), got = await ask();
  if (!got || busy) return;
  view = got; page = page || got.page;
  if (state() !== was) { changed(); if (due()) told(); }
}
/* said once a day for each version, and always there in the settings */
function told() {
  const key = [state(), view.stamp, view.page, new Date().toDateString()].join(' ');
  try { if (localStorage.getItem('fresh.told') === key) return; localStorage.setItem('fresh.told', key); } catch (_) { /* no storage: say it */ }
  tell(w(state()), button());
}
async function act() {
  if (state() === 'page') { location.reload(); return; }
  if (busy || !button()) return;
  const pid = view.pid, before = (view.start || {}).at || 0, since = Date.now();
  busy = true; trouble = ''; changed();
  try {
    const r = await fetch('api/update', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    if (!r.ok) throw new Error((await r.json()).error || r.statusText);
    for (;;) {
      await new Promise(done => setTimeout(done, 700));
      const got = await ask(), start = (got && got.start) || {};
      if (got && start.at && start.at !== before) {
        view = got;
        if (start.ok && (got.pid !== pid || got.page !== page)) { location.reload(); return; }
        if (!start.ok) trouble = ((start.said || []).pop() || {}).text || '';
        break;
      }
      if (Date.now() - since > WAIT) { trouble = w('slow'); break; }
    }
  } catch (err) { trouble = err.message; }
  busy = false; changed();
}
function start(o) {
  lang = o.lang || lang; changed = o.changed || changed; tell = o.tell || tell;
  look().then(() => { if (view && !view.checked) setTimeout(() => { asked = 0; look().then(changed); }, 8000); }); // the first question to the remote repository takes a moment
  setInterval(() => { if (!document.hidden) look(); }, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
}
return { start, look, act, state, text, button, due, get trouble() { return trouble; } };
})();
