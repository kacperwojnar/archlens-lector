/* kit: the box of tools that an answer can be shown with. One answer uses one tool, the one that shows this matter fastest.

   A tool is four things in one place:
     for    the wishes it can serve (see Aim.WANTS); a wish for an example is only ever given tools that give an example
     spec   how the model writes it, one line
     clean  what came from the model, made safe and true to its form; null when it cannot be shown honestly
     asked  only for a wish that was said, and never when the words leave it open
     draw   its picture, made of elements; nothing a model wrote is ever run or read as markup

   To add one, write these four, its name in TITLE and a case in lector/tests/kit_cases.json. Works in archlens and
   in Lector (npm run build in lector/web after an edit). The styles are in shot.css. */
const Kit = (() => {
  'use strict';
  /* what is too long ends behind a whole word, with a sign that something is missing; code keeps its lines as they are */
  const S = (x, n) => { if (typeof x !== 'string' && !(typeof x === 'number' && Number.isFinite(x))) return ''; const s = String(x).trim(); if (s.length <= n) return s; const c = s.slice(0, n - 1), i = c.lastIndexOf(' '); return n < 30 || n > 400 || c.includes('\n') ? s.slice(0, n) : (i > n * .6 ? c.slice(0, i) : c).replace(/[\s,;:(]+$/, '') + '…'; };
  const A = x => Array.isArray(x) ? x : [], K = (x, ...ok) => (ok.length ? ok : ['good', 'bad']).includes(x) ? x : '', num = x => x === null || x === '' || typeof x === 'boolean' ? NaN : +x;
  /* code keeps its spaces; more lines than fit in one look are no small example, so then there is no tool at all */
  const code = (x, most = 12) => { if (typeof x !== 'string') return ''; const t = x.replace(/\r/g, '').replace(/\t/g, '    ').replace(/^\s*\n|\s+$/g, ''); return t && t.split('\n').length <= most && t.length <= 1400 ? t : ''; };
  const FROM = ['talk', 'code', 'sum', 'memory', 'made'], from = x => FROM.includes(x) ? x : '';
  const some = (list, n) => list.length >= n ? list : null;

  /* ---------- drawing ---------- */
  const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k != null && k !== '') e.append(k); return e; };
  /* words with `names of the code` in them */
  const tx = (e, s) => { String(s).split('`').forEach((x, i) => { if (x) e.append(i % 2 ? h('code', '', x) : x); }); return e; };
  const t = (tag, cls, s) => tx(h(tag, cls), s);
  const btn = (cls, s, go) => { const b = h('button', cls, s); b.type = 'button'; b.onclick = go; return b; };
  const W = {
    pl: { cover: 'Zakryj nazwy', uncover: 'Odkryj', left: n => 'Nazwij je po kolei. Zakryte: ' + n, allseen: 'Masz wszystkie.', large: 'Cały ekran', out: 'Wychodzi', step: (a, b) => a + ' z ' + b, whole: n => 'Całość, kroków: ' + n, next: 'Dalej', back: 'Wstecz', again: 'Od początku', print: 'wypisuje', gain: 'Zyskujesz', pay: 'Płacisz', now: 'Teraz', can: 'Co może się stać:', end: 'Stąd nie ma dalszej drogi.', both: 'Wspólne', only: n => 'Tylko ' + n, take: 'Weź', unless: 'Chyba że', limit: 'Tu podobieństwo się kończy:', seems: 'Wydaje się', really: 'Naprawdę', copy: 'Kopiuj', copied: 'Skopiowane', ok: 'Udało się, gdy', yes: 'tak', no: 'nie', done: 'zrobione', said: 'agent tak mówi', open: 'otwarte', you: 'Twój ruch', flip: 'Przełącz i zobacz:', press: 'Kliknij podkreślone słowa.', cut: 'tu przerwij', breaks: 'tu się psuje', tap: 'Kliknij przycisk w okienku.', undo: 'Cofnij', from_talk: 'Liczby z rozmowy', from_code: 'Z kodu projektu', from_sum: 'Policzone z podanych liczb', from_memory: 'Z pamięci modelu, sprawdź przed decyzją', from_made: 'Liczby przykładowe', hole: 'Co wpisać w lukę?', all: 'Razem' },
    en: { cover: 'Cover the names', uncover: 'Uncover', left: n => 'Name them one by one. Covered: ' + n, allseen: 'You have them all.', large: 'Full screen', out: 'Result', step: (a, b) => a + ' of ' + b, whole: n => 'All of it, steps: ' + n, next: 'Next', back: 'Back', again: 'From the start', print: 'prints', gain: 'You gain', pay: 'You pay', now: 'Now', can: 'What can happen:', end: 'There is no way on from here.', both: 'Shared', only: n => 'Only ' + n, take: 'Take', unless: 'Unless', limit: 'Here the likeness ends:', seems: 'It seems', really: 'In fact', copy: 'Copy', copied: 'Copied', ok: 'It worked when', yes: 'yes', no: 'no', done: 'done', said: 'the agent says so', open: 'open', you: 'your move', flip: 'Switch and see:', press: 'Click the underlined words.', cut: 'cut it here', breaks: 'it breaks here', tap: 'Click the button in the window.', undo: 'Undo', from_talk: 'Numbers from the conversation', from_code: 'From the code of the project', from_sum: 'Worked out from the given numbers', from_memory: 'From the memory of the model, check it before you decide', from_made: 'Example numbers', hole: 'What goes into the gap?', all: 'Together' }
  };
  /* what the settings call them, also those that only Lector has */
  const TITLE = {
    pl: { memo: 'Obraz do zapamiętania', code: 'Fragment kodu', trace: 'Kod linijka po linijce', io: 'Wejście i wyjście', pair: '„Bez” i „z”', build: 'Kod, który rośnie', screen: 'Okienko aplikacji', stretch: 'Zdanie do rozwijania', anatomy: 'Rozbiór na części', like: 'Porównanie z życia', cast: 'Kto za co odpowiada', myth: 'Wydaje się i naprawdę', number: 'Jedna liczba', path: 'Droga i miejsce awarii', chain: 'Łańcuch przyczyn', lanes: 'Dwa tory w czasie', talk: 'Kto co komu mówi', states: 'Stany do przeklikania', switches: 'Przełączniki warunków', table: 'Tabela', matrix: 'Kto co może', sets: 'Wspólne i różne', trade: 'Zysk i koszt', verdict: 'Werdykt', diff: 'Zmienione linie', where: 'Miejsca w plikach', steps: 'Kroki do zrobienia', came: 'Co wróciło', fall: 'Gdzie ucieka czas', fill: 'Luka do uzupełnienia', map: 'Mapa części', tree: 'Drzewo', layers: 'Warstwy', cycle: 'Cykl', bars: 'Słupki', line: 'Wykres', sim: 'Suwak z wynikiem', scale: 'Skala', dots: 'Kropki', formula: 'Wzór', decide: 'Pytania tak i nie', quad: 'Cztery ćwiartki', time: 'Oś czasu', terms: 'Pojęcia', quiz: 'Pytanie kontrolne', source: 'Oryginał z dopiskami' },
    en: { memo: 'A picture to remember', code: 'A piece of code', trace: 'Code line by line', io: 'What goes in and out', pair: 'Without and with', build: 'Code that grows', screen: 'A window of the application', stretch: 'A sentence that opens', anatomy: 'Taken apart', like: 'Like something known', cast: 'Who does what', myth: 'It seems, in fact', number: 'One number', path: 'The way and where it breaks', chain: 'A chain of causes', lanes: 'Two lanes in time', talk: 'Who says what', states: 'States to click through', switches: 'Switches of conditions', table: 'A table', matrix: 'Who may do what', sets: 'Shared and different', trade: 'Gain and cost', verdict: 'A verdict', diff: 'Changed lines', where: 'Places in the files', steps: 'Steps to do', came: 'What came back', fall: 'Where the time goes', fill: 'A gap to fill', map: 'A map of parts', tree: 'A tree', layers: 'Layers', cycle: 'A cycle', bars: 'Bars', line: 'A chart', sim: 'A slider with a result', scale: 'A scale', dots: 'Dots', formula: 'A formula', decide: 'Yes and no questions', quad: 'Four quarters', time: 'A timeline', terms: 'Terms', quiz: 'A control question', source: 'The original with notes' }
  };
  let lang = 'en';
  const w = (k, ...a) => { const v = (W[lang] || W.en)[k]; return typeof v === 'function' ? v(...a) : v == null ? k : v; };
  const mark = { good: '✓', bad: '✕' };
  const say = (tag, cls, s, k) => { const e = h(tag, cls + (k ? ' ' + k : '')); if (k && mark[k]) { const i = h('i', 'kt-k', mark[k]); i.setAttribute('aria-label', k === 'good' ? '+' : '-'); e.append(i); } return tx(e, s); };
  const nf = v => (Math.abs(v) >= 100 ? Math.round(v) : +(+v).toPrecision(3)).toLocaleString(lang);

  /* lines of code; notes stand at the end of the very line they are about */
  function lines(text, o = {}) {
    const box = h('div', 'kt-code'), notes = o.notes || {}, rows = text.split('\n');
    rows.forEach((l, i) => {
      const r = h('div', 'kt-ln' + (o.cls && o.cls(i) ? ' ' + o.cls(i) : '')), c = h('span', 'kt-src'), cuts = A(o.marks).map(m => [l.indexOf(m.q), m.q.length]).filter(m => m[0] >= 0).sort((a, b) => a[0] - b[0]); let at = 0;
      cuts.forEach(([a, n]) => { if (a < at) return; c.append(l.slice(at, a), h('mark', '', l.slice(a, a + n))); at = a + n; }); c.append(l.slice(at) || (at ? '' : ' ')); r.append(c);
      if (notes[i]) r.append(t('span', 'kt-note', notes[i])); box.append(r);
    });
    return box;
  }
  /* something that is read in an order: one button goes on, one goes back, and nothing moves by itself. words: what is said at a step; it stands right above the
     button, because a step without a word is a riddle. whole: before the first step all of it is there */
  function walk(s, n, show, words, whole) {
    const now = h('p', 'kt-what'); now.setAttribute('aria-live', 'polite'); if (words) s.append(now); if (whole) n++;
    let at = 0; const bar = h('div', 'kt-walk'), count = h('span', ''), back = btn('kt-b', '‹', () => go(at - 1)), on = btn('kt-b kt-on', '', () => go(at + 1 >= n ? 0 : at + 1)); back.setAttribute('aria-label', w('back'));
    const go = v => { at = Math.max(0, Math.min(n - 1, v)); show(at); if (words) { now.replaceChildren(); const say = whole && !at ? '' : words(whole ? at - 1 : at); if (say) tx(now, say); now.hidden = !say; } count.textContent = whole ? at ? w('step', at, n - 1) : w('whole', n - 1) : w('step', at + 1, n); back.disabled = !at; on.textContent = at + 1 >= n ? '↺ ' + w('again') : w('next') + ' ›'; };
    bar.append(back, on, count); s.append(bar); s.walk = { n, go, at: () => at }; go(0); return go;
  }

  /* conditions of the switches: names, !, &&, || and brackets, read by a small grammar and never run */
  function rule(src, names) {
    const s = String(src || '').trim(), toks = s.match(/\s*(?:[a-zA-Z_]\w*|&&|\|\||[!()])/g) || []; if (!s || toks.join('').replace(/\s/g, '') !== s.replace(/\s/g, '') || toks.length > 40) return null; let i = 0; const T = toks.map(x => x.trim());
    const one = () => { const k = T[i++]; if (k === '!') { const a = one(); return e => !a(e); } if (k === '(') { const a = or(); if (T[i++] !== ')') throw 0; return a; } if (!names.includes(k)) throw 0; return e => !!e[k]; };
    const and = () => { let a = one(); while (T[i] === '&&') { i++; const l = a, r = one(); a = e => l(e) && r(e); } return a; }, or = () => { let a = and(); while (T[i] === '||') { i++; const l = a, r = and(); a = e => l(e) || r(e); } return a; };
    try { const f = or(); return i === T.length ? f : null; } catch (e) { return null; }
  }

  /* the engravings a picture can be made of; both apps have the same printing press */
  const engraved = f => { f = S(f, 60).toLowerCase(); if (typeof Press !== 'object') return f; if (f === 'clock') return 'dial'; return f && Press.has(f) ? f : Press.ICON[f] || ''; }; // the figure "clock" is a dandelion: whoever asks for a clock means the time
  /* their names, each with what it shows where the name alone does not say it: a "rose" is a compass */
  const shelf = () => Press.NAMES.filter(n => n !== 'clock').map(n => { const d = String((Press.IS || {})[n] || ''); return d && !new RegExp('^(an? |the )?' + n + '(e?s)?\\b', 'i').test(d) ? `${n} (${d})` : n; }).join(', ');
  const flat = s => String(s || '').replace(/`/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').normalize('NFKD').replace(/[^\p{L}\p{N} ]+/gu, '').toUpperCase().trim();
  /* does the word really stand for these things, letter by letter? A word that does not is worse than none */
  const spells = (word, items) => { const say = flat(word), first = items.map(x => flat(x.n)[0] || '').join(''), words = say.split(/\s+/); return !!first && (say.replace(/\s/g, '') === first || words.length === items.length && words.map(x => x[0]).join('') === first); };

  const TOOLS = {
    memo: {
      for: ['keep', 'show', 'remind'], asked: true,
      spec: () => `{"tool":"memo","by":"scene","place":"one everyday place where all of it happens, at most 5 words","hook":"one whole sentence that says who is in this place and what the rule is there, clear to somebody who has not looked at the figures yet, at most 18 words","word":"","items":[{"n":"the point itself in their own words, at most 7 words","f":"one name from FIGURES, without what stands in brackets","x":"none|two|many|huge|tiny|upside|broken, or empty","t":"what it does in the picture: one whole sentence of at most 14 words","g":""}]}
  One picture to keep in the head. 2 to 9 items: EVERY point of what they gave, none left out and none added. It is no decoration: who sees only the picture has to be able to say the point again. So each figure IS or DOES what the point means, and "x" changes the figure to say it: an empty list is a basket with x "none", duplicates are a ticket with x "two", a broken promise is x "broken".
  It is whole: it begins with what goes wrong without the thing and its last item shows what comes of it for whoever it is all for, the thing done and arrived. When their points stop before that end, the last "t" says it. A picture that ends while something still waits is not finished.
  Everybody who does something in a "t" was named in "hook" or is the figure of that item: nobody turns up unsaid, and one person does one job from beginning to end.
  Everything stands in the one place that "place" names, and could be seen from one spot: no bridge in a post office. "t" is told so that somebody who has never heard of the matter sees it before their eyes: who does what with which thing, and what comes of it.
  "by": "scene" (nearly always the best) one familiar place in which every item is a person or a thing that behaves like its point, for instance the queue at a till; "places" the same as a walk, when the order matters: from the door to the exit; "word" only when the first letters of the names, in their order, really spell a word or a short phrase, which goes to "word"; "story" when one leads to the next: each "t" goes on from the one before; "groups" for more than 6 points that fall into 2 to 4 kinds, named in "g".
  The picture has to be true: what a figure does there is what its point does in reality. When one point names two different things, "n" names both and the picture shows the one that is easier to forget; two things never melt into one. "hook" begins with the place or the person in it, as a story begins, and never in the middle.
  A little odd is good, a joke that needs explaining is not. Never the same figure twice.
  FIGURES: ${typeof Press === 'object' ? shelf() : 'any thing'}`,
      clean(b) {
        let by = K(b.by, 'scene', 'places', 'word', 'story', 'groups') || 'scene', word = S(b.word, 60), items = A(b.items).filter(x => x && S(x.n, 90)).slice(0, 9).map(x => ({ n: S(x.n, 90), f: engraved(x.f), x: K(x.x, 'none', 'two', 'many', 'huge', 'tiny', 'upside', 'broken'), t: S(x.t, 150), g: S(x.g, 34) }));
        if (items.length < 2) return null; if (!spells(word, items)) { word = ''; if (by === 'word') by = 'scene'; }
        const kinds = [...new Set(items.map(x => x.g))]; if (by === 'groups' && (kinds.includes('') || kinds.length < 2 || kinds.length > 4)) by = 'scene'; if (by === 'groups') items = kinds.flatMap(g => items.filter(x => x.g === g));
        return { by, place: S(b.place, 60), hook: S(b.hook, 160), word, items };
      },
      draw(s, b, H) {
        const box = h('div', 'kt-memo by-' + b.by), top = h('div', 'top'), grid = h('div', 'in'), n = b.items.length; let left = 0;
        /* nine things in two rows of five and four, never eight and one */
        box.style.setProperty('--row', String(b.by === 'groups' ? 4 : n <= 5 ? n : Math.ceil(n / 2)));
        if (b.place) top.append(h('i', '', b.place)); if (b.word) { const l = h('p', 'word'); l.setAttribute('aria-label', b.word); b.word.split('').forEach(c => l.append(h('b', /\s/.test(c) ? 'gap' : '', c))); top.append(l); } if (b.hook) top.append(t('p', 'hook', b.hook));
        const pic = (x, i) => { const f = h('div', 'f' + (x.x ? ' x-' + x.x : '')), one = () => x.f && H.art ? H.art(x.f, 96, i) : null, n = { two: 2, many: 5, broken: 2 }[x.x] || 1; for (let k = 0; k < n; k++) { const e = one(); if (e) f.append(e); } if (!f.childNodes.length) f.append(h('b', 'big', (flat(x.n)[0] || '•'))); return f; };
        b.items.forEach((x, i) => {
          if (b.by === 'groups' && (!i || b.items[i - 1].g !== x.g)) grid.append(h('h4', '', x.g));
          const m = h('div', 'm'), name = t('b', 'n', x.n); m.dataset.mark = x.n; if (b.by === 'word' || b.by === 'places' || b.by === 'story') m.append(h('span', 'no', b.by === 'word' ? flat(x.n)[0] : String(i + 1))); m.append(pic(x, i), name, x.t ? t('span', 't', x.t) : ''); grid.append(m);
          m.onclick = () => { if (!box.classList.contains('hid') || m.classList.contains('seen')) return; m.classList.add('seen'); left--; tell(); };
        });
        const count = h('span', ''), cover = btn('kt-b', w('cover'), () => { const on = box.classList.toggle('hid'); [...grid.children].forEach(m => m.classList.remove('seen')); left = b.items.length; tell(); cover.textContent = w(on ? 'uncover' : 'cover'); }), tell = () => { const on = box.classList.contains('hid'); count.textContent = on ? left ? w('left', left) : w('allseen') : ''; };
        const bar = h('div', 'kt-walk', cover); if (s.requestFullscreen) bar.append(btn('kt-b', w('large'), () => { if (document.fullscreenElement) document.exitFullscreen(); else s.requestFullscreen().catch(() => {}); })); bar.append(count);
        box.append(top, grid); if (H.paper) H.paper(box); s.append(box, bar);
      }
    },
    /* ---------- one small case ---------- */
    code: {
      for: ['example', 'what', 'simple', 'error', 'do', 'where', 'remind'], spec: 'the smallest piece of code that shows it, with a word at the lines that matter. {"code":"2 to 8 lines, at most 60 characters each","notes":[{"l":line number from 1,"t":"at most 8 words"}],"out":"what comes out of it with these very values, or empty","at":"file:line when it is copied from the project, otherwise empty"}',
      clean(b) { const c = code(b.code); if (!c) return null; const n = c.split('\n').length, notes = {}; A(b.notes).slice(0, 4).forEach(x => { if (x && Number.isInteger(+x.l) && +x.l >= 1 && +x.l <= n && S(x.t, 90)) notes[+x.l - 1] = S(x.t, 90); }); return { code: c, notes, out: S(b.out, 160), at: S(b.at, 140) }; },
      draw(s, b) { if (b.at) s.append(h('p', 'kt-at', b.at)); s.append(lines(b.code, { notes: b.notes })); if (b.out) s.append(h('p', 'kt-res', h('i', '', '→ '), t('b', '', b.out))); }
    },
    trace: {
      for: ['example', 'how', 'why'], spec: 'a few lines of code run one after another, with the values they leave. Only when the values explain it. {"code":"2 to 8 lines that really run in this order","steps":[{"l":line number from 1,"v":{"name in the code":"its value after this line"},"t":"what happened, at most 8 words","out":"what is printed, or empty"}]} 2 to 8 steps, each value worked out with care',
      clean(b) {
        const c = code(b.code, 10); if (!c) return null; const n = c.split('\n').length, steps = A(b.steps).filter(x => x && Number.isInteger(+x.l) && +x.l >= 1 && +x.l <= n).slice(0, 10).map(x => {
          /* a value of something that the code does not name is not a value of this code */
          const v = {}; Object.entries(x.v && typeof x.v === 'object' && !Array.isArray(x.v) ? x.v : {}).slice(0, 6).forEach(([k, y]) => { const base = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(k), val = typeof y === 'object' && y ? JSON.stringify(y).slice(0, 60) : typeof y === 'boolean' ? String(y) : S(y, 60); if (base && c.includes(base[0]) && val) v[k.slice(0, 40)] = val; });
          return { l: +x.l - 1, v, t: S(x.t, 90), out: S(x.out, 80) };
        });
        return steps.length > 1 && steps.some(x => Object.keys(x.v).length || x.out) ? { code: c, steps } : null;
      },
      draw(s, b) {
        const box = h('div', 'kt-two'), src = lines(b.code), side = h('div', 'kt-vals'), rows = b.code.split('\n'); box.append(src, side); s.append(box);
        walk(s, b.steps.length, at => {
          const now = {}, was = {}; let out = ''; b.steps.slice(0, at + 1).forEach((x, i) => { if (i < at) Object.assign(was, x.v); Object.assign(now, x.v); if (x.out) out += (out ? '\n' : '') + x.out; });
          [...src.children].forEach((r, i) => { r.classList.toggle('on', i === b.steps[at].l); r.classList.toggle('past', b.steps.slice(0, at).some(x => x.l === i)); });
          side.replaceChildren(...Object.entries(now).map(([k, v]) => { const r = h('div', k in was && was[k] === v ? '' : 'new', h('code', '', k), h('b', '', v)); if (k in was && was[k] !== v) r.insertBefore(h('s', '', was[k]), r.lastChild); return r; }), ...(out ? [h('div', 'kt-out', h('i', '', w('print')), h('pre', '', out))] : []));
        }, at => b.steps[at].t || '`' + rows[b.steps[at].l].trim() + '`');
      }
    },
    io: {
      for: ['example', 'what', 'simple', 'rules'], spec: 'what goes in and what comes out, for a function, a rule or a format. {"f":"its name, at most 22 characters","rows":[{"in":"a real value","out":"what comes back","k":"good, bad or empty","t":"why, at most 8 words, or empty"}]} 2 to 4 rows, the ordinary case first, then the one that surprises',
      clean(b) { const rows = some(A(b.rows).filter(x => x && S(x.in, 80) && S(x.out, 80)).slice(0, 5).map(x => ({ in: S(x.in, 80), out: S(x.out, 80), k: K(x.k), t: S(x.t, 100) })), 2); return S(b.f, 40) && rows ? { f: S(b.f, 40), rows } : null; },
      draw(s, b) { const long = k => Math.max(...b.rows.map(r => r[k].length)), g = h('div', 'kt-io' + (long('in') + long('out') < 37 ? ' few' : ''), h('b', 'cap', b.f)); b.rows.forEach(r => { g.append(h('code', 'in', r.in), h('span', 'f', h('b', '', b.f)), say('span', 'out', r.out, r.k), r.t ? t('small', '', r.t) : h('small', '')); }); s.append(g); }
    },
    pair: {
      for: ['example', 'simple', 'diff', 'what', 'point', 'error'], spec: 'the same small task twice, without and with, before and now, wrong and right. {"task":"the one task both do, at most 10 words","sides":[{"n":"at most 3 words","text":"the real thing: code, a sentence, a sum; at most 7 lines of 44 characters","end":"what comes of it, at most 9 words","k":"good, bad or empty"},{the other one, lines in the same order}]}',
      clean(b) { const sides = A(b.sides).map(x => x && S(x.n, 50) && code(x.text) ? { n: S(x.n, 50), text: code(x.text), end: S(x.end, 130), k: K(x.k) } : null).filter(Boolean).slice(0, 2); return sides.length === 2 && sides[0].text !== sides[1].text ? { task: S(b.task, 120), sides } : null; },
      draw(s, b) {
        if (b.task) s.append(t('p', 'kt-task', b.task)); const g = h('div', 'kt-pair'), other = i => new Set(b.sides[1 - i].text.split('\n').map(x => x.trim()));
        b.sides.forEach((x, i) => { const o = other(i), f = h('figure', x.k, t('figcaption', '', x.n), lines(x.text, { cls: n => { const l = x.text.split('\n')[n].trim(); return l && !o.has(l) ? 'diff' : ''; } })); if (x.end) f.append(say('p', 'kt-end', x.end, x.k)); g.append(f); }); s.append(g);
      }
    },
    build: {
      for: ['example', 'how', 'do'], spec: 'code that grows from the plainest version to the real one, each step with its reason. {"steps":[{"code":"the whole code at this step, at most 8 lines","t":"why this was needed, at most 12 words"}]} 2 to 4 steps, unchanged lines stay letter for letter',
      clean(b) { const steps = A(b.steps).map(x => x && code(x.code, 10) && S(x.t, 140) ? { code: code(x.code, 10), t: S(x.t, 140) } : null).filter(Boolean).slice(0, 5); return steps.length > 1 ? { steps } : null; },
      draw(s, b) { const box = h('div', 'kt-grow'), what = h('p', 'kt-what'); what.setAttribute('aria-live', 'polite'); s.append(what, box); walk(s, b.steps.length, at => { const old = new Set(at ? b.steps[at - 1].code.split('\n') : []), rows = b.steps[at].code.split('\n'); what.replaceChildren(); tx(what, b.steps[at].t); box.replaceChildren(lines(b.steps[at].code, { cls: i => at && rows[i].trim() && !old.has(rows[i]) ? 'new' : '' })); }); }
    },
    screen: {
      for: ['example', 'show', 'do', 'simple'], spec: 'what a person sees on the screen, when the matter is about using the application. {"title":"name of the window","rows":[{"k":"text, field, button, error or ok","t":"the words on it"}],"then":{"title":"…","rows":[what stands there after the button is clicked]} or null} 2 to 5 rows',
      clean(b) { const one = x => { const rows = A(x && x.rows).filter(r => r && S(r.t, 90)).slice(0, 6).map(r => ({ k: K(r.k, 'text', 'field', 'button', 'error', 'ok') || 'text', t: S(r.t, 90) })); return rows.length ? { title: S(x.title, 50), rows } : null; }, a = one(b), n = b.then && one(b.then); return a && (a.rows.length > 1 || n) ? { ...a, then: n && a.rows.some(r => r.k === 'button') ? n : null } : null; },
      draw(s, b) {
        const box = h('div', 'kt-win'); let on = false; const show = () => { const x = on ? b.then : b; box.replaceChildren(h('header', '', h('i', ''), h('i', ''), h('i', ''), h('span', '', x.title || b.title)), h('div', '', ...x.rows.map(r => r.k === 'button' ? (() => { const e = btn('kt-wb', r.t, () => { if (b.then) { on = !on; show(); } }); e.disabled = !b.then || on; return e; })() : say('p', r.k, r.t, r.k === 'error' ? 'bad' : r.k === 'ok' ? 'good' : '')), ...(on ? [btn('kt-link', '↺ ' + w('again'), () => { on = false; show(); })] : []))); };
        show(); s.append(box); if (b.then) s.append(h('p', 'kt-hint', w('tap')));
      }
    },
    /* ---------- what it is, in words ---------- */
    stretch: {
      for: ['what', 'how', 'sum', 'simple', 'point', 'remind'], spec: 'one sentence that opens where somebody wants more. {"t":"the whole matter in one or two sentences, with [[words]] that can be opened","more":[{"w":"the same words","t":"what they mean, at most 22 words, and again [[words]] when needed"}]} 2 to 6 places',
      clean(b) {
        const more = {}; A(b.more).slice(0, 9).forEach(x => { if (x && S(x.w, 60) && S(x.t, 240)) more[S(x.w, 60)] = S(x.t, 240); });
        /* words that open nothing are plain words; what leads back to itself stays closed */
        const seen = new Set(), read = (s, path) => S(s, 420).split(/(\[\[[^\]]+\]\])/).filter(Boolean).map(x => { const m = /^\[\[([^\]]+)\]\]$/.exec(x), k = m && m[1].trim(); if (!m) return x; if (!Object.prototype.hasOwnProperty.call(more, k) || path.includes(k) || path.length > 3) return k; seen.add(k); return { w: k, in: read(more[k], path.concat(k)) }; });
        const root = read(b.t, []); return seen.size >= 1 && S(b.t, 420).length > 20 ? { root, n: seen.size } : null;
      },
      draw(s, b) {
        const p = h('p', 'kt-str'), put = (box, list) => list.forEach(x => { if (typeof x === 'string') { tx(box, x); return; } const open = h('span', 'kt-more'), k = btn('kt-w', x.w, () => { const on = k.getAttribute('aria-expanded') === 'true'; k.setAttribute('aria-expanded', String(!on)); open.hidden = on; if (!on && !open.childNodes.length) { open.append(' '); put(open, x.in); open.append(' '); } }); k.setAttribute('aria-expanded', 'false'); open.hidden = true; box.append(k, open); });
        put(p, b.root); s.append(p, h('p', 'kt-hint', w('press')));
      }
    },
    anatomy: {
      for: ['what', 'error', 'example', 'remind'], spec: 'something short that is hard to read, taken apart: a command, an address, an error, a setting. {"text":"copied letter for letter, at most 6 lines","parts":[{"q":"a piece of it, letter for letter","t":"what it says, at most 12 words","k":"bad for the piece that is the trouble, otherwise empty"}]} 2 to 6 parts in their order',
      clean(b) { const text = code(b.text, 9); if (!text) return null; let at = 0; const parts = A(b.parts).filter(x => x && typeof x.q === 'string' && x.q.trim() && S(x.t, 160)).slice(0, 8).map(x => { const q = x.q.trim(), i = text.indexOf(q, at), j = i < 0 ? text.indexOf(q) : i; if (j < 0) return null; at = Math.max(at, j + q.length); return { a: j, n: q.length, t: S(x.t, 160), k: K(x.k) }; }).filter(Boolean).sort((p, q) => p.a - q.a).filter((x, i, all) => !i || x.a >= all[i - 1].a + all[i - 1].n); return parts.length > 1 || parts.length && text.length < 90 ? { text, parts } : null; },
      draw(s, b) {
        const pre = h('pre', 'kt-ana' + (b.text.length < 46 ? ' big' : '')), list = h('ol', 'kt-parts'); let at = 0; const lit = (i, on) => s.querySelectorAll('[data-i="' + i + '"]').forEach(e => e.classList.toggle('on', on)), both = (e, i) => { e.dataset.i = i; e.onpointerenter = () => lit(i, true); e.onpointerleave = () => lit(i, false); return e; };
        b.parts.forEach((x, i) => { pre.append(b.text.slice(at, x.a), both(h('mark', x.k, b.text.slice(x.a, x.a + x.n), h('sup', '', String(i + 1))), i)); at = x.a + x.n; list.append(both(t('li', x.k, x.t), i)); }); pre.append(b.text.slice(at)); s.append(pre, list);
      }
    },
    like: {
      for: ['simple', 'what'], spec: 'one ordinary thing they surely know, part by part. {"to":"the known thing, at most 4 words","items":[{"a":"a part of it","r":"what it is here"}],"limit":"where the likeness ends, one short sentence"} 2 to 4 parts, only when it fits without bending',
      clean(b) { const items = A(b.items).filter(x => x && S(x.a, 80) && S(x.r, 120)).slice(0, 5).map(x => ({ a: S(x.a, 80), r: S(x.r, 120) })); return S(b.to, 60) && items.length > 1 ? { to: S(b.to, 60), items, limit: S(b.limit, 200) } : null; },
      draw(s, b, H) { const g = h('div', 'kt-like'); b.items.forEach(x => { const a = h('div', 'a'); const f = H.fig && H.fig(x.a, 54); if (f) a.append(f); a.append(t('span', '', x.a)); g.append(a, h('i', '', '='), t('div', 'r', x.r)); }); s.append(t('p', 'kt-task', b.to), g); if (b.limit) s.append(h('p', 'kt-foot', h('i', '', w('limit') + ' '), t('span', '', b.limit))); }
    },
    cast: {
      for: ['what', 'how', 'show', 'simple', 'where', 'point'], spec: 'who answers for what, when a few parts share the work. {"items":[{"n":"real name","does":"the one thing it does, at most 10 words","k":"bad for the one where the trouble is, otherwise empty"}]} 2 to 5',
      clean(b) { const items = A(b.items).filter(x => x && S(x.n, 50) && S(x.does, 130)).slice(0, 6).map(x => ({ n: S(x.n, 50), does: S(x.does, 130), k: K(x.k) })); return items.length > 1 ? { items } : null; },
      draw(s, b, H) { const g = h('div', 'kt-cast'); b.items.forEach(x => { const c = h('div', x.k), f = H.fig && H.fig(x.n, 64); if (f) c.append(f); c.append(t('b', '', x.n), t('p', '', x.does)); g.append(c); }); s.append(g); }
    },
    myth: {
      for: ['why', 'what', 'diff', 'risk'], spec: 'what it looks like, and what it is, when people usually get this wrong. {"no":"what one thinks, at most 16 words","yes":"what is true instead, at most 22 words"}',
      clean(b) { const x = A(b.items)[0] || b; return S(x.no, 180) && S(x.yes, 240) ? { no: S(x.no, 180), yes: S(x.yes, 240) } : null; },
      draw(s, b) { s.append(h('div', 'kt-myth', h('i', '', w('seems')), t('p', 'no', b.no), h('i', '', w('really')), t('p', '', b.yes))); }
    },
    number: {
      for: ['numbers', 'point'], spec: 'one amount and what it means to a person. {"v":"the amount as people write it","u":"unit","t":"what that means here, at most 12 words","vs":[{"l":"at most 4 words","v":number}],"from":"talk, code, sum, memory or made"} "vs" has 0 or 2 to 4 amounts in one unit, this one among them',
      clean(b) { const vs = A(b.vs).filter(x => x && S(x.l, 50) && num(x.v) >= 0).slice(0, 5).map(x => ({ l: S(x.l, 50), v: +x.v })); return S(b.v, 20) && S(b.t, 140) ? { v: S(b.v, 20), u: S(b.u, 16), t: S(b.t, 140), vs: vs.length > 1 && vs.some(x => x.v > 0) ? vs : [], from: from(b.from) } : null; },
      draw(s, b) { s.append(h('div', 'kt-num', h('b', '', b.v + (b.u ? '\u00a0' + b.u : '')), t('p', '', b.t))); if (b.vs.length) { const top = Math.max(...b.vs.map(x => x.v)), g = h('div', 'kt-bars'); b.vs.forEach(x => { const i = h('i', ''); i.style.width = Math.max(.8, x.v / top * 100) + '%'; g.append(t('span', '', x.l), h('div', '', i, h('b', '', nf(x.v) + (b.u ? '\u00a0' + b.u : '')))); }); s.append(g); } }
    },
    /* ---------- how it comes about ---------- */
    path: {
      for: ['why', 'how', 'where', 'risk', 'show', 'point', 'error'], spec: 'the way something goes, station by station, and the place where it breaks or is decided. {"stops":[{"n":"real name, at most 3 words","t":"what happens there, at most 8 words"}],"at":index of the station that matters, from 0,"k":"bad when it breaks there, otherwise good","t":"what exactly happens at that station, at most 16 words"} 3 to 6 stations',
      clean(b) { const stops = A(b.stops).filter(x => x && S(x.n, 40)).slice(0, 7).map(x => ({ n: S(x.n, 40), t: S(x.t, 100) })), at = Number.isInteger(b.at) && b.at >= 0 && b.at < stops.length ? b.at : -1; return stops.length > 2 && stops.length === A(b.stops).slice(0, 7).length ? { stops, at, k: K(b.k) || 'good', t: S(b.t, 170) } : null; },
      draw(s, b) { const o = h('ol', 'kt-path ' + b.k); b.stops.forEach((x, i) => { const li = h('li', i === b.at ? 'at' : b.at >= 0 && b.k === 'bad' && i > b.at ? 'dead' : '', h('i', '', i === b.at ? mark[b.k] : ''), t('b', '', x.n), t('span', '', x.t)); o.append(li); }); s.append(o); if (b.t) s.append(h('p', 'kt-foot at', t('span', '', b.t))); }
    },
    chain: {
      for: ['why', 'risk', 'error', 'point'], spec: 'one thing leads to the next. {"items":[{"t":"one link, a short whole sentence","by":"because, so, but or then; empty in the first"}],"cut":index of the link where it can be stopped, or -1} 3 to 5 links',
      clean(b) { const items = A(b.items).filter(x => x && S(x.t, 170)).slice(0, 6).map((x, i) => ({ t: S(x.t, 170), by: i ? K(x.by, 'because', 'so', 'but', 'then') || 'so' : '' })); return items.length > 1 ? { items, cut: Number.isInteger(b.cut) && b.cut >= 0 && b.cut < items.length ? b.cut : -1 } : null; },
      draw(s, b) { const by = lang === 'pl' ? { because: 'bo', so: 'więc', but: 'ale', then: 'potem' } : { because: 'because', so: 'so', but: 'but', then: 'then' }, o = h('ol', 'kt-chain'); b.items.forEach((x, i) => { const li = h('li', i === b.cut ? 'cut' : ''); if (x.by) li.append(h('i', '', by[x.by])); li.append(t('p', '', x.t)); if (i === b.cut) li.append(h('em', '', '✂ ' + w('cut'))); o.append(li); }); s.append(o); }
    },
    lanes: {
      for: ['why', 'how', 'example', 'risk', 'show'], spec: 'two or three that act at the same time, when their order is the point: a race, a retry, a wait. {"who":["2 or 3 names"],"items":[{"w":index of who acts,"t":"what it does, with the values, at most 9 words","at":"the moment, or empty","k":"bad where it goes wrong, good where it is saved, otherwise empty"}]} 3 to 8 in the order of time',
      clean(b) { const who = A(b.who).map(x => S(x, 34)).filter(Boolean).slice(0, 3), items = A(b.items).filter(x => x && Number.isInteger(x.w) && who[x.w] && S(x.t, 110)).slice(0, 9).map(x => ({ w: x.w, t: S(x.t, 110), at: S(x.at, 16), k: K(x.k) })); return who.length > 1 && items.length > 2 && new Set(items.map(x => x.w)).size > 1 ? { who, items } : null; },
      draw(s, b) { const g = h('div', 'kt-lanes n' + b.who.length); g.style.setProperty('--n', b.who.length); b.who.forEach(x => g.append(t('b', '', x))); b.items.forEach((x, i) => { const c = say('div', '', x.t, x.k); c.style.gridColumn = x.w + 1; c.style.gridRow = i + 2; if (x.at) c.prepend(h('time', '', x.at)); g.append(c); }); s.append(g); walk(s, b.items.length, at => { [...g.querySelectorAll(':scope>div')].forEach((c, i) => { c.classList.toggle('on', at && i === at - 1); c.classList.toggle('later', !!at && i >= at); }); }, k => b.who[b.items[k].w] + ': ' + b.items[k].t, true); }
    },
    talk: {
      for: ['how', 'show', 'example'], spec: 'who says what to whom, in order: a request, a protocol, a handover. {"who":["2 to 4 names"],"items":[{"from":index,"to":index,"t":"what is said, at most 6 words","k":"good, bad, lost when it never arrives, or empty"}]} 2 to 7',
      clean(b) { const who = A(b.who).map(x => S(x, 30)).filter(Boolean).slice(0, 4), items = A(b.items).filter(x => x && Number.isInteger(x.from) && Number.isInteger(x.to) && who[x.from] && who[x.to] && x.from !== x.to && S(x.t, 90)).slice(0, 8).map(x => ({ from: x.from, to: x.to, t: S(x.t, 90), k: x.k === 'lost' ? 'lost' : K(x.k) })); return who.length > 1 && items.length > 1 ? { who, items } : null; },
      draw(s, b) { const g = h('div', 'kt-talk'), n = b.who.length; g.style.setProperty('--n', n); g.append(h('div', 'who', ...b.who.map(x => t('b', '', x)))); b.items.forEach(x => { const a = Math.min(x.from, x.to), z = Math.max(x.from, x.to), m = h('div', 'm ' + x.k + (x.to < x.from ? ' back' : '')); m.style.marginLeft = (a + .5) / n * 100 + '%'; m.style.width = (z - a) / n * 100 + '%'; m.append(tx(h('span', '', x.k === 'bad' ? '✕ ' : ''), x.t)); g.append(m); }); s.append(g); }
    },
    states: {
      for: ['how', 'rules', 'show', 'what'], spec: 'the states of one thing and what moves it on. They click through it. {"items":[{"id":"short id","n":"at most 3 words","t":"what is true then, at most 10 words"}],"moves":[{"from":"id","to":"id","t":"what happens, at most 4 words"}],"at":"id where it begins"} 3 to 7 states',
      clean(b) { const items = A(b.items).filter(x => x && S(x.id, 24) && S(x.n, 40)).slice(0, 8).map(x => ({ id: S(x.id, 24), n: S(x.n, 40), t: S(x.t, 120) })), has = i => items.some(x => x.id === S(i, 24)), moves = A(b.moves).filter(x => x && has(x.from) && has(x.to) && S(x.t, 50)).slice(0, 16).map(x => ({ from: S(x.from, 24), to: S(x.to, 24), t: S(x.t, 50) })), at = has(b.at) ? S(b.at, 24) : items[0] && items[0].id; return items.length > 1 && moves.some(m => m.from === at) ? { items, moves, at } : null; },
      draw(s, b) {
        const all = h('div', 'kt-sts'), now = h('div', 'kt-st'), way = [b.at], by = id => b.items.find(x => x.id === id); now.setAttribute('aria-live', 'polite');
        const show = () => { const at = by(way[way.length - 1]), out = b.moves.filter(m => m.from === at.id); all.replaceChildren(...b.items.map(x => t('span', x === at ? 'on' : way.includes(x.id) ? 'past' : '', x.n))); now.replaceChildren(h('i', '', w('now')), t('b', '', at.n), t('p', '', at.t), h('div', 'kt-go', ...(out.length ? [h('em', '', w('can')), ...out.map(m => { const e = btn('kt-b', '', () => { way.push(m.to); show(); }); tx(e, m.t); e.append(h('small', '', ' → ' + by(m.to).n)); return e; })] : [h('em', '', w('end'))]), ...(way.length > 1 ? [btn('kt-link', '↶ ' + w('undo'), () => { way.pop(); show(); })] : []))); };
        show(); s.append(all, now);
      }
    },
    switches: {
      for: ['rules', 'risk', 'how', 'example'], spec: 'conditions they switch themselves, and what follows. {"on":[{"k":"a","t":"the condition, at most 6 words","at":true or false}],"rules":[{"if":"a && !b","t":"what happens then, at most 14 words","k":"good or bad"},{"if":"","t":"what happens otherwise","k":"…"}]} 2 to 4 conditions; the first rule that is true counts; "if" uses only the names from "k" with ! && || ( )',
      clean(b) {
        const on = A(b.on).filter(x => x && /^[a-zA-Z_]\w{0,11}$/.test(S(x.k, 12)) && S(x.t, 70)).slice(0, 5).map(x => ({ k: S(x.k, 12), t: S(x.t, 70), at: x.at === true })), names = on.map(x => x.k); if (on.length < 1 || new Set(names).size !== names.length) return null;
        const rules = A(b.rules).filter(x => x && S(x.t, 160)).slice(0, 8).map(x => ({ if: S(x.if, 120), t: S(x.t, 160), k: K(x.k) })); if (rules.some(x => x.if && !rule(x.if, names))) return null;
        /* every setting has to say something, and the switches have to make a difference */
        const ends = new Set(); for (let m = 0; m < 1 << on.length; m++) { const e = Object.fromEntries(names.map((k, i) => [k, !!(m >> i & 1)])), r = rules.findIndex(x => !x.if || rule(x.if, names)(e)); if (r < 0) return null; ends.add(r); }
        return ends.size > 1 ? { on, rules } : null;
      },
      draw(s, b) {
        const set = Object.fromEntries(b.on.map(x => [x.k, x.at])), names = b.on.map(x => x.k), out = h('p', 'kt-then'), g = h('div', 'kt-sw'); out.setAttribute('aria-live', 'polite');
        const show = () => { const r = b.rules.find(x => !x.if || rule(x.if, names)(set)); out.className = 'kt-then ' + r.k; out.replaceChildren(); if (r.k) out.append(h('i', 'kt-k', mark[r.k])); tx(out, r.t); };
        b.on.forEach(x => { const e = btn('kt-tog', '', () => { set[x.k] = !set[x.k]; e.setAttribute('aria-checked', String(set[x.k])); show(); }); e.setAttribute('role', 'switch'); e.setAttribute('aria-checked', String(x.at)); e.append(h('i', ''), t('span', '', x.t)); g.append(e); }); s.append(h('p', 'kt-hint', w('flip')), g, out); show();
      }
    },
    /* ---------- side by side ---------- */
    table: {
      for: ['diff', 'choose', 'remind', 'rules'], spec: 'the same questions put to each; only those on which they differ. {"cols":["2 or 3 things"],"rows":[{"l":"the question, at most 5 words","c":["the answer for each, at most 9 words"]}],"pick":index of the one to take, or -1} 2 to 5 rows',
      clean(b) { const cols = A(b.cols).map(x => S(x, 50)).filter(Boolean).slice(0, 4), cell = x => x && typeof x === 'object' ? S(x.t, 130) : S(x, 130), rows = A(b.rows).filter(r => r && S(r.l, 80) && Array.isArray(r.c)).slice(0, 7).map(r => ({ l: S(r.l, 80), c: cols.map((_, i) => cell(r.c[i])) })); return cols.length > 1 && rows.length ? { cols, rows, pick: Number.isInteger(b.pick) && b.pick >= 0 && b.pick < cols.length ? b.pick : -1 } : null; },
      draw(s, b) { const e = h('table', 'kt-tab'), hd = h('tr', '', h('td', '')); b.cols.forEach((c, i) => { const x = t('th', i === b.pick ? 'pick' : '', c); x.scope = 'col'; hd.append(x); }); e.append(hd); b.rows.forEach(r => { const l = t('th', '', r.l); l.scope = 'row'; e.append(h('tr', '', l, ...r.c.map((c, i) => t('td', i === b.pick ? 'pick' : '', c)))); }); s.append(h('div', 'kt-scroll', e)); }
    },
    matrix: {
      for: ['rules', 'diff', 'remind'], spec: 'who may do what, what supports what. {"rows":["2 to 6 names"],"cols":["2 to 5 names"],"cells":[[true, false or "the condition, at most 4 words"]]} one list for each row',
      clean(b) { const rows = A(b.rows).map(x => S(x, 40)).filter(Boolean).slice(0, 8), cols = A(b.cols).map(x => S(x, 30)).filter(Boolean).slice(0, 6), cells = A(b.cells); if (rows.length < 2 || cols.length < 2 || cells.length < rows.length || rows.some((_, i) => !Array.isArray(cells[i]) || cells[i].length < cols.length)) return null; return { rows, cols, cells: rows.map((_, i) => cols.map((_, j) => { const c = cells[i][j]; return c === true || c === 1 ? true : c === false || c === 0 || c == null ? false : S(c, 50) || false; })) }; },
      draw(s, b) { const e = h('table', 'kt-tab kt-mx'), hd = h('tr', '', h('td', ''), ...b.cols.map(c => { const x = t('th', '', c); x.scope = 'col'; return x; })); e.append(hd); b.rows.forEach((r, i) => { const l = t('th', '', r); l.scope = 'row'; e.append(h('tr', '', l, ...b.cells[i].map(c => { const d = h('td', c === true ? 'yes' : c === false ? 'no' : 'if'); if (typeof c === 'string') tx(d, c); else { d.append(c ? '✓' : '–'); d.setAttribute('aria-label', w(c ? 'yes' : 'no')); } return d; }))); }); s.append(h('div', 'kt-scroll', e)); }
    },
    sets: {
      for: ['diff', 'show', 'what'], spec: 'what two things share and what only one of them has. {"a":"name","b":"name","only_a":["at most 5 words each"],"both":["…"],"only_b":["…"]} 1 to 4 in each',
      clean(b) { const l = x => A(x).map(y => S(y, 70)).filter(Boolean).slice(0, 5), r = { a: S(b.a, 40), b: S(b.b, 40), onlyA: l(b.only_a || b.onlyA), both: l(b.both), onlyB: l(b.only_b || b.onlyB) }; return r.a && r.b && r.both.length && r.onlyA.length + r.onlyB.length > 0 ? r : null; },
      draw(s, b) { const col = (c, n, l) => h('div', c, t('b', '', n), ...l.map(x => t('p', '', x))); s.append(h('div', 'kt-sets', col('a', w('only', b.a), b.onlyA), col('ab', w('both'), b.both), col('b', w('only', b.b), b.onlyB))); }
    },
    trade: {
      for: ['choose', 'risk', 'numbers', 'what'], spec: 'what they gain and what they pay for it. {"gain":[{"t":"at most 9 words","w":1 to 3, how much it weighs}],"pay":[the same],"sum":"when it is worth it, at most 14 words"} 1 to 3 on each side',
      clean(b) { const l = x => A(x).filter(y => y && S(y.t, 110)).slice(0, 4).map(y => ({ t: S(y.t, 110), w: Math.max(1, Math.min(3, Math.round(num(y.w)) || 1)) })), g = l(b.gain), p = l(b.pay); return g.length && p.length ? { gain: g, pay: p, sum: S(b.sum, 160) } : null; },
      draw(s, b) { const sum = l => l.reduce((a, x) => a + x.w, 0), d = Math.max(-7, Math.min(7, (sum(b.pay) - sum(b.gain)) * 2)), side = (k, l) => h('div', k, h('i', '', w(k)), ...l.map(x => { const p = t('p', '', x.t), e = h('small', '', '●'.repeat(x.w) + '○'.repeat(3 - x.w)); p.append(e); return p; })), beam = h('div', 'kt-beam', h('i', ''), h('b', '')); beam.style.setProperty('--d', d + 'deg'); s.append(h('div', 'kt-trade', side('gain', b.gain), side('pay', b.pay)), beam); if (b.sum) s.append(t('p', 'kt-foot at', b.sum)); }
    },
    verdict: {
      for: ['choose', 'do', 'point'], spec: 'which one to take. {"take":"at most 6 words","why":"the reason that decides, at most 18 words","not":[{"t":"the other one","when":"when it would be the better one, at most 12 words"}]} 1 to 3 others',
      clean(b) { const not = A(b.not).filter(x => x && S(x.t, 60) && S(x.when, 140)).slice(0, 3).map(x => ({ t: S(x.t, 60), when: S(x.when, 140) })); return S(b.take, 70) && S(b.why, 200) ? { take: S(b.take, 70), why: S(b.why, 200), not } : null; },
      draw(s, b) { s.append(h('div', 'kt-ver', h('i', '', w('take')), t('b', '', b.take), t('p', '', b.why))); if (b.not.length) { const d = h('dl', 'kt-not', h('i', '', w('unless') + '…')); b.not.forEach(x => d.append(h('div', '', t('dt', '', x.when), t('dd', '', '→ ' + x.t)))); s.append(d); } }
    },
    /* ---------- what changed, where, and what now ---------- */
    diff: {
      for: ['diff', 'where', 'point'], spec: 'the changed lines themselves with a word on each. {"at":"file","lines":[{"k":"+ or - or a space","t":"the line, letter for letter","n":"what it does, at most 9 words, or empty"}]} 2 to 10 lines, only those that matter',
      clean(b) { const l = A(b.lines).filter(x => x && typeof x.t === 'string' && x.t.trim()).slice(0, 14).map(x => ({ k: x.k === '+' || x.k === '-' ? x.k : ' ', t: x.t.replace(/\s+$/, '').slice(0, 150), n: S(x.n, 100) })); return l.length > 1 && l.some(x => x.k !== ' ') ? { at: S(b.at, 140), lines: l } : null; },
      draw(s, b) { if (b.at) s.append(h('p', 'kt-at', b.at)); const g = h('div', 'kt-code kt-dif'); b.lines.forEach(x => { const r = h('div', 'kt-ln ' + (x.k === '+' ? 'plus' : x.k === '-' ? 'minus' : ''), h('span', 'kt-src', h('i', '', x.k), x.t)); if (x.n) r.append(t('span', 'kt-note', x.n)); g.append(r); }); s.append(g); }
    },
    where: {
      for: ['where', 'show'], spec: 'the places in the project, with their real paths. {"items":[{"p":"path/to/file:line","t":"what stands there, at most 10 words","hit":true for the one to open first}]} 1 to 6',
      clean(b) { const items = A(b.items).filter(x => x && S(x.p, 160)).slice(0, 7).map(x => ({ p: S(x.p, 160).replace(/\\/g, '/'), t: S(x.t, 120), hit: x.hit === true })); return items.length ? { items } : null; },
      draw(s, b, H) { const u = h('ul', 'kt-where'); let last = ''; b.items.forEach(x => { const i = x.p.lastIndexOf('/'), dir = i < 0 ? '' : x.p.slice(0, i + 1), li = h('li', x.hit ? 'hit' : ''); if (dir && dir !== last) li.append(h('small', '', dir)); last = dir; const c = btn('', '', () => H.copy && H.copy(x.p, c)); c.title = w('copy'); c.append(h('b', '', x.p.slice(i + 1))); li.append(c); if (x.t) li.append(t('span', '', x.t)); u.append(li); }); s.append(u); }
    },
    steps: {
      for: ['do', 'error', 'example'], spec: 'what to do, one after another. {"items":[{"t":"what to do, a verb first, at most 16 words","code":"the command or text to enter, or empty","ok":"what shows that it worked, at most 10 words, or empty"}]} 1 to 5',
      clean(b) { const items = A(b.items).filter(x => x && S(x.t, 220)).slice(0, 6).map(x => ({ t: S(x.t, 220), code: code(x.code, 14), ok: S(x.ok, 130) })); return items.length ? { items } : null; },
      draw(s, b, H) { const o = h('ol', 'kt-steps'); b.items.forEach(x => { const li = h('li', ''), c = h('input', ''); c.type = 'checkbox'; c.setAttribute('aria-label', x.t); c.onchange = () => li.classList.toggle('done', c.checked); li.append(c, t('p', '', x.t)); if (x.code) { const d = h('div', 'kt-cmd', h('pre', '', x.code)), k = btn('kt-link', w('copy'), () => H.copy && H.copy(x.code, k)); d.append(k); li.append(d); } if (x.ok) li.append(h('small', '', h('i', '', '✓ ' + w('ok') + ' '), t('span', '', x.ok))); o.append(li); }); s.append(o); }
    },
    came: {
      for: ['point', 'sum'], spec: 'what came back, when a long reply did several things. {"items":[{"k":"done when a test or a run shows it, said when the agent only claims it, open when it is not done or not known, you when it waits for the person","t":"at most 12 words"}]} 2 to 6, "you" last',
      clean(b) { const items = A(b.items).filter(x => x && K(x.k, 'done', 'said', 'open', 'you') && S(x.t, 170)).slice(0, 7).map(x => ({ k: x.k, t: S(x.t, 170) })); return items.length > 1 ? { items } : null; },
      draw(s, b) { const u = h('ul', 'kt-came'), m = { done: '✓', said: '„”', open: '…', you: '→' }; b.items.forEach(x => u.append(h('li', x.k, h('i', '', m[x.k]), h('em', '', w(x.k)), t('span', '', x.t)))); s.append(u); }
    },
    fall: {
      for: ['numbers', 'show', 'why'], spec: 'where the time or the money goes. {"u":"unit","items":[{"l":"at most 4 words","v":number}],"from":"talk, code, sum, memory or made"} 2 to 6 parts of one whole, in their order',
      clean(b) { const items = A(b.items).filter(x => x && S(x.l, 50) && num(x.v) > 0).slice(0, 7).map(x => ({ l: S(x.l, 50), v: +x.v })); return items.length > 1 ? { u: S(b.u, 12), items, from: from(b.from) } : null; },
      draw(s, b) { const all = b.items.reduce((a, x) => a + x.v, 0), top = Math.max(...b.items.map(x => x.v)), g = h('div', 'kt-fall'); let at = 0; b.items.forEach(x => { const i = h('i', x.v === top ? 'top' : ''); i.style.left = at / all * 100 + '%'; i.style.width = Math.max(.6, x.v / all * 100) + '%'; at += x.v; g.append(t('span', x.v === top ? 'top' : '', x.l), h('div', '', i), h('b', '', nf(x.v) + (b.u ? '\u00a0' + b.u : '')), h('small', '', Math.round(x.v / all * 100) + '%')); }); s.append(g, h('p', 'kt-hint', w('all') + ': ' + nf(all) + (b.u ? '\u00a0' + b.u : ''))); }
    },
    fill: {
      for: ['check'], spec: 'a small gap they fill themselves. {"code":"at most 6 lines with one ___ in it","options":[{"t":"what could stand there","ok":true for the right one only,"why":"at most 14 words"}]} 3 options',
      clean(b) { const c = code(b.code, 8), options = A(b.options).filter(x => x && S(x.t, 80)).slice(0, 4).map(x => ({ t: S(x.t, 80), ok: x.ok === true, why: S(x.why, 170) })); return c && c.split('___').length === 2 && options.length > 1 && options.filter(x => x.ok).length === 1 ? { code: c, options } : null; },
      draw(s, b) { const box = h('div', ''), why = h('p', 'kt-what'), row = h('div', 'kt-opts'), show = x => box.replaceChildren(lines(b.code.replace('___', x ? x.t : '▁▁▁'), { marks: [{ q: x ? x.t : '▁▁▁' }] })); why.setAttribute('aria-live', 'polite'); show(); b.options.forEach(x => { const e = btn('kt-b', '', () => { show(x); e.classList.add(x.ok ? 'good' : 'bad'); why.replaceChildren(h('i', 'kt-k ' + (x.ok ? 'good' : 'bad'), mark[x.ok ? 'good' : 'bad'])); tx(why, x.why); }); tx(e, x.t); row.append(e); }); s.append(h('p', 'kt-hint', w('hole')), box, row, why); }
    }
  };

  const has = n => typeof n === 'string' && Object.prototype.hasOwnProperty.call(TOOLS, n);
  /* what a model wrote, as a tool that can be drawn; `more` are tools that only this page has */
  /* What the model wrote goes along as `raw`. An answer that is kept and opened again is made from it anew, so it does not matter
     that the form for drawing is another one than the form for writing */
  function clean(x, more = {}) {
    if (!x || typeof x !== 'object') return null; if (x.raw && typeof x.raw === 'object' && x.raw.tool === x.tool) x = x.raw; const n = x.tool, own = has(n) ? TOOLS[n] : typeof n === 'string' && Object.prototype.hasOwnProperty.call(more, n) ? more[n] : null; if (!own) return null;
    let got = null; try { got = own.clean(x); } catch (e) { got = null; } return got ? { ...got, tool: n, raw: x } : null;
  }
  function draw(host, x, H = {}) {
    lang = H.lang === 'pl' ? 'pl' : 'en'; const own = has(x.tool) ? TOOLS[x.tool] : (H.more || {})[x.tool], s = h('section', 'kt kt-t-' + x.tool); if (!own) return null; host.append(s); own.draw(s, x, H);
    if (x.from) s.append(h('p', 'kt-from' + (x.from === 'memory' ? ' memory' : ''), w('from_' + x.from))); return s;
  }
  /* the names of the tools that serve a wish. A wish that is known gets only its own; without one everything is open */
  function serve(want, more = {}, off = []) { return Object.entries({ ...TOOLS, ...more }).filter(([n, x]) => !off.includes(n) && (want ? x.for.includes(want) : !x.asked)).map(([n]) => n); }
  const specOf = (n, more = {}) => { const s = (has(n) ? TOOLS[n] : more[n]).spec; return typeof s === 'function' ? s() : s; };
  return { TOOLS, clean, draw, serve, specOf, rule, shelf, NAMES: Object.keys(TOOLS), words: W, title: (n, l) => (TITLE[l] || TITLE.en)[n] || n };
})();
