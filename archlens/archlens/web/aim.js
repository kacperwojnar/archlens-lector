/* aim: what somebody wants, read from the words they typed, before any model is asked.

   Two things go wrong when a program explains: it answers something that nobody asked, and it answers at a length that nobody
   wanted. Both are said in the question itself ("daj prosty przykład", "krótko", "wytłumacz od zera"), so they are read here,
   by rules that can be tested, and not left to a prompt. What the words do not say stays open, and the model decides.

     Aim.read('daj mi prosty przyklad')  ->  { want: 'example', plain: true, size: 'shot', form: '', as: '' }

     want   what kind of answer: one of Aim.WANTS, '' when the words do not say
     plain  in words that need no knowledge of the trade
     size   'shot' one look and back to work, 'wide' they want to sit down with it, '' not said
     form   a form that was named: 'table', 'steps', 'line' ...
     as     'world' when they ask for a story or an imagined place
     always it is said once and meant for every time from now on ("od teraz zawsze dawaj przykład")

   People type fast: accents, doubled letters and one wrong letter do not matter ("przyklda", "wytlumcaz").
   Works in archlens and, as a copy between two marks, in Lector (python lector/sync_press.py after an edit). */
const Aim = (() => {
  'use strict';
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  /* how many letters are wrong, added, missing or swapped; stops counting above `most` */
  function off(a, b, most) {
    if (Math.abs(a.length - b.length) > most) return most + 1;
    let two = [], one = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(one[j] + 1, row[j - 1] + 1, one[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, two[j - 2] + 1);
        row.push(v); if (v < low) low = v;
      }
      if (low > most) return most + 1;
      two = one; one = row;
    }
    return one[b.length];
  }
  /* a word fits a cue when it begins with it; a long one may have a letter wrong. "=" asks for the whole word */
  function fits(word, cue) {
    if (cue[0] === '=') return word === cue.slice(1);
    if (word.startsWith(cue)) return true;
    if (cue.length < 6 || word.length < 5) return false;
    const most = cue.length >= 8 ? 2 : 1;
    if (word[0] !== cue[0] && word[1] !== cue[0]) return false;
    return off(word.slice(0, cue.length), cue, most) <= most || off(word.slice(0, cue.length + 1), cue, 1) <= 1 || off(word.slice(0, cue.length - 1), cue, 1) <= 1;
  }

  /* A cue is one word or a few that follow each other; "~" between two of them lets up to two words stand in between.
     The order is the order of strength: who asks "why does it fail, give me an example" wants the example. */
  const CUES = [
    ['check', ['sprawdz mnie', 'sprawdz czy rozumiem', 'przepytaj', 'zadaj ~ pytani', 'quiz', 'test me', 'check me', 'check ~ understand', 'ask me']],
    ['example', ['przyklad', 'na przykladzie', 'przyklad uzyci', 'example', 'sample', 'pokaz ~ uzyc', 'jak ~ uzyc ~ kodzie', 'show ~ usage', 'usage']],
    ['keep', ['zapamiet', 'zapamietyw', 'utrwal', 'mnemo', 'skojarz', 'do ~ glowy', 'na pamiec', 'remember', 'memor', 'mnemonic', 'stick ~ in ~ head']],
    ['diff', ['roznic', 'rozni', 'porown', 'versus', '=vs', 'czym ~ sie ~ od', 'co ~ zmienil', 'co ~ sie zmien', 'differen', 'compar', 'what ~ changed', 'przed i po', 'before and after']],
    ['choose', ['ktor ~ wybrac', 'co ~ wybrac', 'ktor ~ lepsz', 'co ~ lepsz', 'czy warto', 'czy ~ oplac', 'polecasz', 'polec mi', 'doradz', 'which ~ better', 'which ~ should', 'should ~ use', 'worth', 'recommend', 'kiedy ~ uzywac', 'when ~ use']],
    ['error', ['blad', 'bledu', 'wyjat', 'stacktrace', 'stack trace', 'exception', 'traceback', 'error', 'nie dziala', 'nie kompiluje', 'does ~ not work', 'doesn t work']],
    ['do', ['co ~ mam ~ zrobic', 'co ~ zrobic', 'co ~ robic', 'jak ~ zrobic', 'jak ~ naprawic', 'jak ~ uruchomic', 'jak ~ dodac', 'jak ~ ustawic', 'jak ~ zmienic', 'jak ~ wdrozyc', 'moj ruch', 'nastepn ~ krok', 'what ~ should ~ i ~ do', 'what ~ do ~ now', 'how ~ do ~ i', 'how ~ can ~ i', 'how to', 'next step', 'my move']],
    ['risk', ['co ~ sie ~ stanie', 'co ~ sie ~ zepsuje', 'co ~ moze ~ pojsc', 'co ~ jesli', 'co ~ jak', 'co ~ gdy', 'ryzyk', 'zagroz', 'pulapk', 'what ~ happens ~ if', 'what if', 'what ~ break', 'go wrong', 'risk', 'pitfall', 'gotcha']],
    ['why', ['dlaczego', 'czemu', 'z jakiego powodu', 'skad ~ sie', 'przyczyn', 'why', 'how come', '=reason']],
    ['where', ['gdzie', 'w ktorym ~ plik', 'w ktorym ~ miejsc', 'where', 'which file']],
    ['numbers', ['=ile', 'jak ~ szybko', 'jak ~ duzo', 'jak ~ czesto', 'liczb', 'twarde dane', 'koszt', 'wydajnos', 'how many', 'how much', 'how fast', 'how often', 'numbers', 'hard data', 'cost', 'performance', 'benchmark']],
    ['rules', ['kto moze', 'kto ~ ma ~ dostep', 'kiedy wolno', 'uprawnien', 'pod jakim ~ warunk', 'who can', 'who may', 'who is allowed', 'permission', 'under what ~ condition']],
    ['remind', ['przypomn', 'odswiez', 'sciag', 'rozmow ~ kwalifik', 'remind', 'refresh', 'recap', 'cheat sheet', 'cheatsheet', 'interview']],
    ['show', ['narysuj', 'rysun', 'schemat', 'diagram', 'obrazem', 'obrazk', 'zobraz', 'jednym ~ slajd', 'jako slajd', 'zrob ~ slajd', 'one ~ slide', 'na obrazie', 'jako obraz', 'zwizualiz', 'wizualiz', 'graficzn', 'zobaczyc', 'draw', 'picture', 'visual', 'sketch', 'chart', 'wykres']],
    ['how', ['jak ~ dziala', 'jak ~ to ~ idzie', 'krok po kroku', 'przebieg', 'mechanizm', 'co ~ sie ~ dzieje', 'w jaki sposob', 'how ~ work', 'how does', 'how is', 'how are', 'step by step', 'mechanism', 'under the hood', 'what happens']],
    ['what', ['co ~ to ~ jest', 'co ~ znaczy', 'co ~ oznacza', 'czym ~ jest', 'co ~ robi', 'po co', 'do czego', 'definicj', 'what ~ is', 'what ~ are', 'what ~ mean', 'what ~ does', 'what for', 'meaning', 'define']],
    ['sum', ['podsumuj', 'streszcz', 'streszczen', 'najwazniejsz', 'w skrocie', 'tldr', 'tl dr', 'o co ~ chodzi', 'summar', 'sum ~ up', 'in short', 'the point', 'what matters']],
    ['show', ['pokaz', 'show']],
  ];
  const PLAIN = ['prost', 'prosc', 'po ludzku', 'lopatologiczn', 'jak dziecku', 'jak ~ idioc', 'jak ~ laik', 'dla ~ laik', 'bez zargon', 'zwyczajn', 'normalnym ~ jezyk', 'latw', 'nie rozumiem', 'nie ogarniam', 'nie lapie', 'nie czaje', 'simple', 'simpler', 'simply', 'plain', 'eli5', 'like ~ i m ~ five', 'jargon', 'dumb ~ down', 'don t ~ understand', 'don t ~ get'];
  const SHOT = ['krotk', 'szybk', 'jednym ~ slajd', 'jeden ~ slajd', 'one ~ slide', 'w skrocie', 'jednym zdani', 'jedno zdani', 'w jednym', 'w dwoch', 'na szybko', 'strzal', 'tldr', 'tl dr', '=tylko', 'sam ~ sedno', 'sedno', 'zwiezl', 'short', 'quick', 'brief', 'one sentence', 'in a nutshell', '=just'];
  const WIDE = ['dokladn', 'szczegol', 'od podstaw', 'od zera', 'od poczatku', 'do dna', 'doglebn', 'wyczerpujac', 'gleboko', 'glebiej', 'naucz mnie', 'chce ~ sie ~ nauczyc', 'chce ~ zrozumiec ~ wszystko', 'wszystko o', 'wszystko na temat', 'rozwin', 'rozbuduj', 'szerok', 'kompleksow', 'pelne wyjasnienie', 'caly temat', 'lekcj', '=kurs', 'in depth', 'in detail', 'detailed', 'deep dive', 'deeper', 'from scratch', 'teach me', 'everything about', 'thorough', 'elaborate', 'expand', 'lesson'];
  const FORMS = [['table', ['w tabel', 'tabelk', 'tabel', 'table']], ['lanes', ['os ~ czasu', 'osi czasu', 'timeline']], ['like', ['porownaj ~ do ~ zycia', 'analogi', 'metafor', 'analogy', 'metaphor']], ['trace', ['linijk po linijce', 'linia po linii', 'line by line', 'wartosci ~ zmiennych']], ['tree', ['jako drzewo', 'as a tree']]];
  const WORLD = ['jako swiat', 'wyobrazon', 'w swiecie', 'jak ~ bajk', 'jako ~ bajk', 'opowiedz ~ histori', 'jako ~ histori', 'imagined', 'as a story', 'tell ~ story', 'fairy tale'];
  const NO = new Set(['nie', 'bez', 'zadnych', 'zadnego', 'zamiast', 'no', 'not', 'without', 'instead', 'never', 'dont']);

  /* where a cue begins among the words, -1 when it is not there */
  function find(words, cue) {
    const parts = cue.split(' ');
    const from = (i, p) => {
      if (p === parts.length) return true;
      if (parts[p] === '~') { for (let gap = 0; gap <= 2; gap++) if (i + gap < words.length && from(i + gap, p + 1)) return true; return false; }
      return i < words.length && fits(words[i], parts[p]) && from(i + 1, p + 1);
    };
    for (let i = 0; i < words.length; i++) if (from(i, 0)) return i;
    return -1;
  }
  /* is one of the cues there, and nobody says that they do not want it */
  function said(words, cues) {
    return cues.some(cue => {
      const i = find(words, cue); if (i < 0) return false;
      return NO.has(cue.split(' ')[0]) || !(NO.has(words[i - 1]) || NO.has(words[i - 2]) && words[i - 1].length > 2);
    });
  }

  /* said once, meant for always: an order about the way of telling, and not a question with "always" in it */
  const EVER = /(?:^| )(?:od teraz|zawsze|domyslnie|na przyszlosc|za kazdym razem|nigdy|from now on|always|by default|every time|never)(?: |$)/, ONWARD = /(?:^| )(?:od teraz|domyslnie|na przyszlosc|from now on|by default)(?: |$)/, ASKS = /^(?:a |no |i )?(?:czy|co|jak|czemu|dlaczego|kiedy|gdzie|kto|ile|skad|why|how|what|when|where|who|does|do|is|are|can|will)(?: |$)/, TELL = /(?:^| )(?:tlumacz|wytlumaczaj|wyjasniaj|mow|pisz|pokazuj|dawaj|podawaj|uzywaj|rysuj|odpowiadaj|zaczynaj|koncz|pomijaj|porownuj|zakladaj|traktuj|explain|say|speak|write|show|give|use|draw|answer|begin|start|end|skip|compare|assume|treat)(?: |$)/;
  const WANTS = ['example', 'keep', 'diff', 'choose', 'error', 'do', 'risk', 'why', 'where', 'numbers', 'rules', 'remind', 'show', 'how', 'what', 'sum', 'check'];
  function read(text) {
    /* a long paste is a matter to explain and not an order; only its beginning and its end are somebody's own words */
    text = String(text == null ? '' : text).replace(/«[^»]*»/g, ' '); // what stands in these brackets was marked on the screen and not said
    const all = norm(text).split(' ').filter(Boolean), words = all.length > 70 ? all.slice(0, 30).concat(all.slice(-30)) : all;
    const none = { want: '', plain: false, size: '', form: '', as: '', always: false }; if (!words.length) return none;
    const plain = said(words, PLAIN), wide = said(words, WIDE), shot = said(words, SHOT), form = (FORMS.find(([, c]) => said(words, c)) || [''])[0], as = said(words, WORLD) ? 'world' : '';
    let want = (CUES.find(([, c]) => said(words, c)) || [''])[0];
    if (!want && form === 'table') want = 'diff';
    /* "picture this for me" with the text itself behind it: a passage that should stay in the head, and not a question about how something works */
    if (all.length > 16 && !/^(example|check|keep)$/.test(want) && said(words.slice(0, 9).concat('.', words.slice(-6)), ['zobraz', 'zwizualiz', 'wizualiz', 'jednym ~ slajd', 'jeden ~ slajd', 'one ~ slide', 'visuali', 'picture ~ this'])) want = 'keep';
    /* "a simple example" is a small wish, even in the words of somebody who also wants to know it well */
    const size = want === 'example' && plain ? 'shot' : wide && !shot ? 'wide' : shot || want ? 'shot' : '';
    const line = ' ' + words.join(' ') + ' ', always = words.length < 40 && !/\?/.test(text) && !ASKS.test(line.trim()) && EVER.test(line) && (TELL.test(line) || words.length < 8 && ONWARD.test(line));
    return { want, plain, size, form, as, always };
  }
  /* does the text hold nothing but a wish about the form ("prościej", "daj przykład")? Then it is about what is on the screen */
  const FILL = new Set('daj mi mnie to tego ten ta te jakis jakies jakas jeszcze raz a i no prosze poprosze moge mozesz chce chcialbym wytlumacz wyjasnij powiedz pokaz zrob bardziej troche na w z o dla teraz od zawsze domyslnie dawaj podawaj tlumacz pokazuj mow pisz always from now on by default tylko inny inna inaczej jeden jedno konkretny give me an a the this that it please can could you i want explain show tell make more one another again now with some'.split(' '));
  function bare(text) {
    if (/«/.test(text)) return false; // something was marked, so it is about that
    const words = norm(text).split(' ').filter(Boolean); if (!words.length || words.length > 9) return false;
    const cues = CUES.flatMap(c => c[1]).concat(PLAIN, SHOT, WIDE).flatMap(c => c.split(' ')).filter(c => c !== '~' && c.length > 3);
    return words.every(w => FILL.has(w) || cues.some(c => fits(w, c)));
  }
  return { read, bare, norm, off, fits, WANTS };
})();
