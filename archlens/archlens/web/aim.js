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
     long   they have written the matter out, in several sentences or with several questions. Then the text itself says what
            they want, and one word of it ("błąd", "przykład") does not settle the form of the whole answer

   People type fast: accents, doubled letters and one wrong letter do not matter ("przyklda", "wytlumcaz").
   Works in archlens and in Lector, which takes it from here when its page is built (npm run build in lector/web after an edit). */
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
  /* Words of the trade that begin like a wish, or are one letter away from it, and never are one: a solution ("rozwiązanie") is
     not "rozwiń", the width of a column is not "szeroko", a gateway that remembers a number wants no picture to remember it by */
  const TRADE = /^(?:rozwiaz|rozwijan|szczegoln|szerokos|glebokos|kompleksowos|zapamietuj|zapamietyw|zapamietal|zapamietan(?:y|a|e|ych|ego|ej)$|porownuj|porownyw|memory$|remembers$|remembered$|costam|prostu$|prostok|lekcewa|quicks|shortcut|shorthand|drawer|sampl(?:er|ing)|illustrator|expected|comparator)/;
  /* "what breaks when I change it" (jak to zmienię) is one letter away from "how to change it" (jak to zmienić),
     and "what has it done" (co zrobił) from "what is to be done" (co zrobić) */
  const IF = /^(?:zmieni|naprawi|uruchomi|ustawi|zrobi|wylacz|usun)(?:e|my)$|^(?:zmieni|naprawi|uruchomi|ustawi|zrobi|doda|wdrozy|wybra)(?:l|la|lo|li|ly|les|las|lem|lam|on[aey]|no|ono)$/;
  /* a word fits a cue when it begins with it; a long one may have a letter wrong. "=" asks for the whole word,
     "^" for the right letters: a table in a database is one letter away from a small table to look at */
  function fits(word, cue) {
    if (cue[0] === '=') return word === cue.slice(1);
    if (TRADE.test(word)) return false;
    if (cue[0] === '^') return word.startsWith(cue.slice(1));
    if (word.startsWith(cue)) return true;
    if (IF.test(word)) return false;
    if (cue.length < 6 || word.length < 5 || /^sampl/.test(word)) return false;
    const most = cue.length >= 8 ? 2 : 1;
    if (word[0] !== cue[0] && word[1] !== cue[0]) return false;
    return off(word.slice(0, cue.length), cue, most) <= most || off(word.slice(0, cue.length + 1), cue, 1) <= 1 || off(word.slice(0, cue.length - 1), cue, 1) <= 1;
  }

  /* A cue is one word or a few that follow each other; "~" between two of them lets up to two words stand in between.
     The order is the order of strength: who asks "why does it fail, give me an example" wants the example. */
  const CUES = [
    ['check', ['sprawdz mnie', 'sprawdz czy rozumiem', 'przepytaj', 'zadaj ~ pytani', 'quiz', 'test me', 'check me', 'check ~ understand', 'ask me', 'cwiczeni', 'exercise']],
    /* real things by name, and not what they are in general: "jakie są narzędzia do tego", "same konkrety", "bez przenośni" */
    ['real', ['=konkrety', '=konkretow', '=konkretami', 'bardziej ~ =konkretnie', 'konkretniej', 'konkretne ~ narzedzi', 'konkretnych ~ narzedzi', 'prawdziwe ~ narzedzi', 'jakie ~ narzedzi', 'jakich ~ narzedzi', 'jakimi ~ narzedzi', 'jakie ~ =sa ~ narzedzi', 'lista ~ narzedzi', 'liste ~ narzedzi', 'przeglad ~ narzedzi', 'dostepne ~ narzedzi', 'narzedzia ~ do', 'narzedzi ~ do', 'jakie ~ aplikacj', 'jakie ~ =programy', 'jakie ~ =uslugi', 'jakie ~ bibliotek', 'jakie ~ =sa ~ dostepne', 'co ~ jest ~ dostepne', 'bez ~ przenosni', 'bez ~ metafor', 'bez ~ abstrakcj', 'bez ~ =podstaw', 'bez ~ bajdurz', '=concretes', '=specifics', 'be ~ specific', 'more ~ specific', 'which ~ tools', 'what ~ tools', 'tools ~ =for', 'tools ~ that', 'real ~ tools', 'list ~ =of ~ tools', 'no ~ metaphor', 'without ~ metaphor', 'no ~ basics', 'without ~ basics']],
    ['example', ['przyklad', 'na przykladzie', 'przyklad uzyci', 'example', '=samples', 'a sample', 'sample code', 'pokaz ~ uzyc', 'pokaz ~ kodzie', 'pokaz ~ kod', 'na kodzie', 'show ~ code', 'in code', 'jak ~ uzyc ~ kodzie', 'show ~ usage', 'usage example', 'konkretny przypad', 'konkretnym przypad', 'concrete case']],
    ['story', ['jako =historie', 'jak =historie', 'opowiedz ~ =historie', 'w formie historii', 'as a story', 'like a story', 'tell ~ story']],
    ['like', ['analogi', 'porownaj ~ do czegos', 'porownaj ~ z czyms znanym', 'porownanie ~ z zycia', 'porownanie do czegos', 'an analogy', 'analogy', 'compare ~ to something', 'everyday comparison']],
    ['keep', ['zapamiet', 'utrwalic', 'utrwal ~ mi', 'mnemo', 'skojarzen', 'wbic ~ do ~ glowy', 'na pamiec', '=me ~ remember', '=i ~ remember', 'to remember', 'remember this', 'remember it', 'memoriz', 'memoris', 'mnemonic', 'stick ~ in ~ head']],
    ['diff', ['roznic', 'rozni', 'porown', 'versus', '=vs', 'czym ~ sie ~ od', 'co ~ zmienil', 'co ~ sie zmien', 'differen', 'compar', 'what ~ changed', 'przed i po', 'before and after']],
    ['choose', ['ktor ~ wybrac', 'co ~ wybrac', 'ktor ~ lepsz', 'co ~ lepsz', 'czy warto', 'czy ~ oplac', 'polecasz', 'polec mi', 'doradz', 'which ~ better', 'wady i zalety', 'zalety i wady', 'za i przeciw', 'pros and cons', 'which ~ should', 'should ~ use', 'worth', 'recommend', 'kiedy ~ uzywac', 'when ~ use', 'lepszy sposob', 'lepsze rozwiaz', 'lepszego sposob', 'better way', 'plusy i minusy', 'na moim miejscu', 'in my place', 'mam ~ czy nie', '=should =i']],
    ['error', ['blad', 'bledu', 'wyjat', 'stacktrace', 'stack trace', 'exception', 'traceback', 'error', 'nie dziala', 'nie kompiluje', 'does ~ not work', 'doesn t work']],
    ['do', ['co ~ mam ~ zrobic', 'co ~ zrobic', 'co dalej', 'co teraz', 'co ~ robic', 'jak ~ zrobic', 'jak ~ naprawic', 'jak ~ uruchomic', 'jak ~ dodac', 'jak ~ ustawic', 'jak ~ zmienic', 'jak ~ wdrozyc', 'jak ~ przetestowac', 'jak ~ sprawdzic', 'jak ~ usunac', 'jak ~ wylaczyc', 'jak ~ wlaczyc', 'jak ~ cofnac', 'moj ruch', 'nastepn ~ krok', 'what ~ should ~ i ~ do', 'what ~ do ~ now', 'how ~ =do ~ =i', 'how ~ can ~ =i', 'how to', 'next step', 'what next', 'what now', 'my move']],
    ['risk', ['co ~ sie ~ stanie', 'co ~ sie ~ zepsuje', 'co ~ moze ~ pojsc', 'co ~ jesli', 'co ~ jak', 'co ~ gdy', 'ryzyk', 'zagroz', 'pulapk', 'what ~ happens ~ if', 'what if', 'what ~ break', 'jak ~ padnie', 'gdy ~ padnie', 'na co ~ uwaza', 'na co ~ uwag', 'czy ~ bezpieczn', 'is ~ safe', 'go wrong', 'risk', 'pitfall', 'gotcha']],
    ['why', ['dlaczego', 'czemu', 'z jakiego powodu', 'skad ~ sie', 'przyczyn', 'why', 'how come', '=reason']],
    ['where', ['gdzie', 'kto ~ wywol', 'kto ~ uzywa', 'who ~ calls', 'who ~ uses', 'what ~ calls', 'w ktorym ~ plik', 'w ktorym ~ miejsc', 'where', 'which file']],
    ['numbers', ['=ile', 'jak ~ szybko', 'jak ~ duzo', 'jak ~ czesto', 'liczb', 'twarde dane', 'koszt', 'wydajnos', 'how many', 'how much', 'how fast', 'how often', 'numbers', 'hard data', 'cost', 'performance', 'benchmark']],
    ['rules', ['kto moze', 'kto ~ ma ~ dostep', 'kiedy wolno', 'uprawnien', 'pod jakim ~ warunk', 'who can', 'who may', 'who is allowed', 'permission', 'under what ~ condition']],
    ['remind', ['przypomn', 'przygotuj ~ mnie ~ rozmow', 'przygotuj ~ do ~ rozmow', 'prepare ~ me ~ for', 'prep ~ me ~ for', 'brush ~ up', 'odswiez ~ mi', 'odswiezyc ~ wiedz', 'odswiezyc ~ pamiec', 'zrob ~ sciag', 'daj ~ sciag', 'jako sciag', '=sciage', '=sciagawka', '=sciagawke', 'rozmow ~ kwalifik', 'remind', 'refresh ~ my', '^refresher', 'recap', 'cheat sheet', 'cheatsheet', 'interview']],
    ['show', ['narysuj', 'rysun', 'schemat', 'diagram', 'obrazem', 'obrazk', 'zobraz', 'jednym ~ slajd', 'jeden ~ slajd', 'jako slajd', 'zrob ~ =slajd', 'one ~ slide', 'na obrazie', 'jako obraz', 'zwizualiz', 'wizualiz', 'graficzn', 'zilustr', 'ilustracj', '=illustrate', '=illustrated', 'illustration', 'zobaczyc', 'draw', 'picture', '^visuali', '^visually', 'sketch', 'chart', 'wykres']],
    ['how', ['jak ~ dziala', 'jak ~ to ~ idzie', 'krok po kroku', 'przebieg', 'mechanizm', 'co ~ sie ~ dzieje', 'w jaki sposob', 'how ~ work', 'how does', 'how is', 'how are', 'step by step', 'na kroki', 'w krokach', 'into steps', 'in steps', 'mechanism', 'under the hood', 'what happens']],
    ['what', ['co ~ to ~ jest', 'co ~ znaczy', 'co ~ oznacza', 'czym ~ jest', 'co ~ robi', 'po co', 'do czego', 'co ~ daje', 'co ~ mi ~ da', 'co ~ zyskuj', 'jaki ~ zysk', 'korzysc', 'zalet', 'what ~ gain', 'benefit', 'advantage', 'definicj', 'what ~ is', 'what ~ are', 'what ~ mean', 'what ~ does', 'what for', 'meaning', 'define']],
    ['sum', ['podsumuj', 'streszcz', 'streszczen', 'najwazniejsz', 'w skrocie', 'tldr', 'tl dr', 'o co ~ chodzi', 'summar', 'sum ~ up', 'in short', 'the point', 'what matters']],
    ['show', ['pokaz', 'show']],
  ];
  const PLAIN = ['prost', 'prosc', 'prosciej', 'po ludzku', 'lopatologiczn', 'jak dziecku', 'jak ~ latkow', 'dla ~ latka', 'pieciolat', 'nie kumam', 'jak ~ idioc', 'jak ~ laik', 'dla ~ laik', 'bez zargon', 'zwyczajn', 'normalnym ~ jezyk', 'latwiej', 'latwym', '=jasniej', 'zrozumialej', 'za trudn', 'zbyt trudn', 'za skomplikowan', 'zbyt skomplikowan', 'too hard', 'too difficult', 'too complicated', '=clearer', 'nie rozumiem', 'nie ogarniam', 'nie lapie', 'nie czaje', 'simple', 'simpler', 'simply', 'plain words', 'plain english', 'plain language', 'plainly', 'eli5', 'like ~ i m ~ five', 'jargon', 'dumb ~ down', 'don t ~ understand', 'don t ~ get'];
  const SHOT = ['krotk', 'krocej', '=skrotowo', '=skroc', 'za dlug', 'szybk', 'jednym ~ slajd', 'jeden ~ slajd', 'one ~ slide', 'w skrocie', 'jednym zdani', 'jedno zdani', 'w jednym', 'w dwoch', 'na szybko', 'strzal', 'tldr', 'tl dr', '=tylko', 'sam ~ sedno', 'sedno', 'zwiezl', 'short', 'quick', 'brief', 'one sentence', 'in a nutshell', '=just'];
  /* They want the whole matter. These say it wherever they stand ... */
  const WIDE = ['od podstaw', 'do dna', 'doglebn', 'wyczerpujac', 'naucz mnie', 'chce ~ sie ~ nauczyc', 'chce ~ zrozumiec ~ wszystko', 'wszystko o', 'wszystko na temat', 'kompleksowo', 'pelne wyjasnienie', 'caly temat', 'rozwin ~ temat', 'in depth', 'in detail', 'deep dive', 'teach me', 'everything about'];
  /* ... and these belong as often to the matter itself: "czy dokładnie jeden raz", "tablica od zera", "the expand button". They count
     when somebody tells how to explain ("opisz szczegółowo"), or when the whole text is nothing else ("dokładniej"). A small question
     that opens a lesson costs more than a big one that is answered in short: the whole matter is one press away from there */
  const WIDER = ['opowiedz ~ wiecej', 'powiedz ~ wiecej', 'tell ~ more', 'say more', 'dokladn', 'szczegol', 'od zera', 'od poczatku', 'gleboko', 'glebiej', 'rozwin', 'rozbuduj', 'szeroko', 'szerzej', 'detailed', 'details', 'deeper', 'from scratch', 'thorough', 'elaborate', 'expand'];
  const LESSON = /^(?:(?:zrob|daj|poprosze|przygotuj|chce|make|give|prepare) (?:z |mi |me |it |this |tego |to |o tym |into |a |cala |pelna )*)?(?:lekcj[aei]|kurs|prezentacj[aei]|slajdy|slides|lesson|course|presentation)(?: (?:z tego|o|na temat|about|on|of)(?: |$)|$)|(?:^| )(?:(?:na|w) (?:slajdach|kartach|prezentacji)|w formie (?:slajdow|kart|prezentacji|lekcji)|jako (?:slajdy|karty|prezentacj[aei]|lekcj[aei])|as (?:slides|cards|a lesson|a presentation))$/;
  const TELLS = ['wytlumacz', 'tlumacz', 'wyjasni', 'opisz', 'omow', 'opowiedz', 'przedstaw', 'przeanalizuj', 'rozpisz', 'zrozumiec', 'explain', 'describe', 'walk me', 'tell me', 'understand'];
  const SMALL = /^(?:a |no )?(?:gdzie|kiedy|ile|kto|co|czy|ktor[a-z]+|where|when|who|which|what|is|does) /; // "gdzie dokładnie?" is a small question
  const HOWS = ['jak ~ dziala', 'how ~ work'];
  const FORMS = [['table', ['^tabelk', '^tabelc', 'jako tabel', 'w formie tabel', 'zrob ~ tabel', 'as a table', 'a table of', 'make ~ a table']], ['lanes', ['os ~ czasu', 'osi czasu', 'timeline']], ['like', ['porownaj ~ do ~ zycia', 'analogi', 'metafor', 'analogy', 'metaphor']], ['trace', ['linijk po linijce', 'linia po linii', 'line by line', 'wartosci ~ zmiennych']], ['tree', ['jako drzewo', 'as a tree']]];
  /* "in a table" is a form when nothing is named after it, or when it stands right after the verb; "w tabeli orders" is a place in a database */
  const TABLE = /(?:^|(?:^| )(?:pokaz|porownaj|zestaw|przedstaw|wypisz|daj|zrob|show|compare|give|put)(?: \S+){0,1} )(?:w tabeli|in a table)(?= )|(?:^| )(?:w tabeli|in a table)$/;
  const WORLD = ['jako swiat', 'wyobrazon', 'w swiecie', 'jak ~ bajk', 'jako ~ bajk', 'opowiedz historie', 'opowiedz mi historie', 'opowiedz to jak', 'jako ~ historie', 'jako ~ historyjk', 'imagined', 'as a story', 'tell ~ story', 'fairy tale'];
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
  /* "for example" in the middle of a question gives one and asks for none */
  const byTheWay = words => words.length < 4 ? words : words.filter((w, i) => !(w === 'przyklad' && words[i - 1] === 'na' || w === 'example' && words[i - 1] === 'for'));
  /* is one of the cues there, and nobody says that they do not want it */
  function said(words, cues) {
    return cues.some(cue => {
      const i = find(words, cue); if (i < 0) return false;
      return NO.has(cue.split(' ')[0]) || !(NO.has(words[i - 1]) || NO.has(words[i - 2]) && words[i - 1].length > 2);
    });
  }

  /* said once, meant for always: an order about the way of telling, and not a question with "always" in it */
  const EVER = /(?:^| )(?:od teraz|zawsze|domyslnie|na przyszlosc|za kazdym razem|nigdy|from now on|always|by default|every time|never)(?: |$)/, ONWARD = /(?:^| )(?:od teraz|domyslnie|na przyszlosc|from now on|by default)(?: |$)/, ASKS = /^(?:a |no |i )?(?:czy|co|jak|czemu|dlaczego|kiedy|gdzie|kto|ile|skad|why|how|what|when|where|who|does|do|is|are|can|will)(?: |$)/, TELL = /(?:^| )(?:tlumacz|wytlumaczaj|wyjasniaj|mow|pisz|pokazuj|dawaj|podawaj|uzywaj|rysuj|odpowiadaj|zaczynaj|koncz|pomijaj|porownuj|zakladaj|traktuj|explain|say|speak|write|show|give|use|draw|answer|begin|start|end|skip|compare|assume|treat)(?: |$)/;
  const TONGUE = / (?:po polsku|po angielsku|in polish|in english|bez glosu|no voice) /;
  const WANTS = ['real', 'story', 'like', 'example', 'keep', 'diff', 'choose', 'error', 'do', 'risk', 'why', 'where', 'numbers', 'rules', 'remind', 'show', 'how', 'what', 'sum', 'check'];
  /* A longer text says itself what it wants, and it is read as it stands. "Sometimes it throws an error, I do not understand the
     example, so where do I keep the number, only in memory?" orders no repair, no example, no baby talk and no short answer. What
     counts there is an order in a sentence of its own ("Daj przykład.") and the few words that are never part of the matter */
  const PLAINLY = PLAIN.filter(c => !/^(?:prost|nie |don t )/.test(c)).concat('=prosto', 'prostymi', 'prostym ~ jezyk'), SHORTLY = ['=krotko', '=krociutko', 'w skrocie', 'zwiezle', 'jednym zdani', 'w dwoch zdani', 'in short', '=briefly', 'one sentence'];
  const orders = text => String(text).split(/(?<=[.!?…])\s+|\n+/).map(x => norm(x).split(' ').filter(Boolean)).filter(only);
  function read(text) {
    /* a long paste is a matter to explain and not an order; only its beginning and its end are somebody's own words */
    text = String(text == null ? '' : text).replace(/«[^»]*»/g, ' '); // what stands in these brackets was marked on the screen and not said
    /* nor are the lines of a list: "picture this: ... - negative numbers" asks for a picture and for no numbers */
    const rows = text.split('\n').map(x => x.trim()).filter(Boolean), item = x => /^(?:[-*•·]|\d+[.)])\s+\S|;$/.test(x), items = rows.filter(item).length, pasted = rows.length > 2 && (items > 1 || /:$/.test(rows[0]));
    const whole = norm(text).split(' ').filter(Boolean), all = pasted ? norm((items > 1 ? rows.filter(x => !item(x)) : rows.slice(0, 1)).join(' ')).split(' ').filter(Boolean) : whole, words = all.length > 70 ? all.slice(0, 30).concat(all.slice(-30)) : all;
    const none = { want: '', plain: false, size: '', form: '', as: '', always: false, long: false }; if (!words.length) return none;
    const long = !pasted && (whole.length > 24 || whole.length > 9 && (text.match(/\?(?=\s|$)/g) || []).length > 1), told = long ? orders(text) : [words], some = c => told.some(l => said(l, c));
    let plain = some(PLAIN) || long && said(words, PLAINLY); const own = words.join(' '), shot = some(SHOT) || long && said(words, SHORTLY), as = said(words, WORLD) && !/histori[ae] (?:zmian|commit|repo|wersji|git|projektu|czatu|rozmow)/.test(own) ? 'world' : '', form = (FORMS.find(([, c]) => some(c)) || [TABLE.test(own) ? 'table' : ''])[0];
    const wide = said(words, WIDE) || LESSON.test(own) || !long && said(words, WIDER) && (said(words, TELLS) || only(words) && !SMALL.test(own) || said(words, HOWS) && said(words, ['dokladn', 'szczegol']));
    const cued = byTheWay(words); let want = (CUES.find(([, c]) => long ? some(c) : said(cued, c)) || [''])[0];
    if (!want && form === 'table') want = 'diff'; if (!want && shot && !wide && only(words)) want = 'sum';
    /* "if I get it right, the refund goes twice?" says what they believe, and "can this be done in a simpler way" is about the work */
    if (/^(?:how|check|do)$/.test(want) && /(?:^| )(?:jak|jesli|czy) (?:dobrze |ja )?rozumiem(?: |$)|(?:^| )if i (?:get|understand)(?: |$)/.test(own)) want = '';
    if (!long && /^(?:a )?(?:czy )?(?:nie )?(?:da sie|mozna|dalo sie|can|could)(?: \S+){0,3} (?:zrobic|zapisac|napisac|rozwiazac|uproscic|done|written|do)(?: |$)/.test(own) && plain) { plain = false; want = want || 'choose'; }
    /* "what is an exception" is not somebody in front of one */
    if (want === 'error' && /^(?:a |no )?(?:co to jest|czym jest|co to sa|what is an?|what are) (?!ten|ta|to |this|that)/.test(own)) want = 'what';
    /* "picture this for me" with the text itself behind it: a passage that should stay in the head, and not a question about how something works */
    if ((pasted || whole.length > 16) && !/^(example|check|keep)$/.test(want) && said(words.slice(0, 9).concat('.', words.slice(-6)), ['zobraz', 'zwizualiz', 'wizualiz', 'jednym ~ slajd', 'jeden ~ slajd', 'one ~ slide', 'visuali', 'picture ~ this'])) want = 'keep';
    /* "a simple example" is a small wish, even in the words of somebody who also wants to know it well */
    const size = want === 'example' && plain ? 'shot' : wide && !shot ? 'wide' : shot || want && !long ? 'shot' : '';
    const line = ' ' + words.join(' ') + ' ', always = words.length < 40 && !/\?/.test(text) && !ASKS.test(line.trim()) && EVER.test(line) && (TELL.test(line) || words.length < 8 && ONWARD.test(line) && (!!form || plain || shot || wide || TONGUE.test(line) || !!want && want !== 'error'));
    return { want, plain, size, form, as, always, long };
  }
  /* does the text hold nothing but a wish about the form ("prościej", "daj przykład")? Then it is about what is on the screen */
  const FILL = new Set('po daj mi mnie to tego ten ta te jakis jakies jakas jeszcze raz a i no prosze poprosze moge mozesz chce chcialbym wytlumacz wyjasnij powiedz pokaz zrob bardziej troche na w z o dla teraz od zawsze domyslnie dawaj podawaj tlumacz pokazuj mow pisz always from now on by default tylko inny inna inaczej jeden jedno konkretny give me an a the this that it please can could you i want explain show tell make more one one again now with some for za zbyt too much long wiecej more temat konkretnie konkretniej konkrety rozbij podziel przedstaw napisz ujmij break split into in'.split(' '));
  let loose = null;
  function only(words) {
    if (!words.length || words.length > 9) return false;
    loose = loose || CUES.flatMap(c => c[1]).concat(PLAIN, SHOT, WIDE, WIDER, FORMS.flatMap(f => f[1]), ['lekcj', '=kurs', 'prezentacj', 'slajdy', 'slides', 'lesson', 'course', 'presentation', 'dlugo', 'dlugi']).flatMap(c => c.split(' ')).filter(c => c !== '~' && c.length > 3);
    const lost = said(words, ['nie rozumiem', 'nie ogarniam', 'nie lapie', 'nie czaje']);
    return words.every((w, i) => FILL.has(w) || i < words.length - 1 && /^(?:bez|zadnych|without|no)$/.test(w) || lost && w === 'nie' || loose.some(c => fits(w, c)));
  }
  const bare = text => !/«/.test(text) && only(norm(text).split(' ').filter(Boolean)); // something that was marked is what it is about
  /* a remark about the answer on the screen, and not a question that goes on from it: "nie o to mi chodzi", "popraw drugi krok", "za ogólne" */
  const REMARK = /(?:^| )(?:chodzi(?:lo)? (?:mi|nam)|(?:mi|mnie) chodzi(?:lo)?|nie o (?:to|tym|tego)|to nie (?:to|tak|o to)|nie to (?:mialem|mialam|chcialem|chcialam)|mial(?:em|am) na mysli|popraw|poprawic|zmien|zamien|dodaj|dopisz|uzupelnij|wywal|wyrzuc|usun|(?:za|zbyt|zbyt malo|za malo) (?:ogoln\S*|abstrakcyjn\S*|konkret\S*|dlug\S*|krotk\S*)|konkretniej|doprecyzuj\S*|(?:to|jest|sa|byl[aoy]?) (?:\S+ )?(?:niejasn\S*|nieczyteln\S*|niezrozumial\S*|bledn\S*|zl[aey]|zly|kiepsk\S*|slab[aey]|slaby|bez sensu|nieprawda)|(?:nic|niewiele) (?:mi )?(?:nie |z tego nie )?(?:mowi|wynika|daje)|nic z tego nie wynika|(?:jest |to )o niczym|bajdurz\S*|ogolnik\S*|lanie wody|(?:za|zbyt) (?:duzo|malo) \S+|(?:za|zbyt) (?:skomplikowan\S*|banaln\S*|podstawow\S*|techniczn\S*|chaotyczn\S*)|brakuje|nie ma tu|nie tak|inaczej mial\S*|pomin|skroc|przerob\S*|skup\S* sie|nie skupiaj\S*|(?:za|zbyt) (?:slabo|pobieznie|plytko|ogolnikowo|skrotowo)|(?:nadal|wciaz|dalej|ciagle|znowu|znow|caly czas) (?:\S+ )?(?:to samo|nie to|opisujesz|opisuje|piszesz|mowisz|tlumaczysz|jest|sa|skupia\S*)|(?:opisz|wytlumacz|wyjasnij|rozpisz|napisz|przedstaw) (?:mi )?(?:to |te |ten |ta )?(?:lepiej|od nowa|jeszcze raz)|lepiej (?:to )?(?:opis\S*|rozpis\S*|wytlumacz\S*|wyjasni\S*|napis\S*)|wolalbym|wolalabym|makes no sense|pointless|missing|says nothing|leave (?:it |this )?out|i mean|i meant|not what i|that s not|not that|too (?:general|vague|abstract|long|short)|more (?:specific|precise)|be specific|correct (?:this|that|the)|fix (?:this|that|the)|change (?:this|that|the)|remove the|add (?:the|a|an|more|prices|names)|(?:is|are) (?:\S+ )?(?:unclear|wrong|unreadable|confusing)|leave out|narrow (?:it|this))(?= |$)/;
  const fixes = q => REMARK.test(norm(q) + ' ') && !/^(?:a |no |i )?(?:czy|jak|co|kto|dlaczego|czemu|kiedy|gdzie|how|why|when|where|what|who|does|is|are) /.test(norm(q));
  /* under an answer that is made of facts nearly every line narrows it; only a question about how or why goes on from it */
  const asksOn = q => { const s = norm(q); return !!s && !fixes(q) && (/^(?:a |no |i )?(?:czemu|dlaczego|po co|kiedy|gdzie|skad|co to|co sie|co jesli|co jak|czym sie|jak (?!najtan|najlep|najszyb)|why|how|when|where|what is|what does|what happens|what if)(?: |$)/.test(s) || /\?\s*$/.test(String(q)) && ['why', 'how', 'error', 'risk', 'diff', 'where', 'do', 'what'].includes(read(q).want)); };
  /* "you told the six as one whole, tell each of them by itself": what was told together falls apart into its things, one after another.
       n     how many there are, when the words say it, otherwise 0
       sure  they speak of apart, of a slide for each or of "not as a whole", or they want several things told better or more fully than together;
             without it they only name "each", which can also ask for a list
     Null when they want nothing of the kind, ask a question, or want just that no more */
  const EVERY = '(?:ka(?:zd|d|dz)(?:y|a|e|ego|ej|ym|emu)|each|every)(?! (?:raz|razem|razu|dnia|dzien|time|day)(?: |$))', APART = '(?:z osobna|osobno|oddzielnie|pojedynczo|separately|individually|on (?:its|their) own|by (?:itself|themselves)|one at a time)', TURNS = '(?:po kolei|one by one)', // "in turn" is an order and can ask for a list
    PAGE = '(?:slajd\\w*|kart(?:a|e|y|ach|ami)?|karcie|rozdzial\\w*|scen(?:a|e|y|ie|ach)?|slides?|cards?|chapters?|scenes?)(?= |$)', TELLIT = '(?:opis(?:z|ac|al|uj)\\w*|wytlumacz\\w*|wyjasni\\w*|omow\\w*|przedstaw\\w*|pokaz\\w*|rozpisz\\w*|rozwin\\w*|describe|explain|show|cover|present)', gap = (a, b) => `(?:\\S+ ){${a},${b}}?`, rx = (...l) => new RegExp('(?:^| )(?:' + l.join('|') + ')(?= |$)');
  const SPLITS = rx('z osobna', `${EVERY} ${gap(0, 8)}${APART}`, `${APART} ${gap(0, 5)}${EVERY}`, `${TELLIT} ${gap(0, 8)}${APART}`, `(?:osobn|oddzieln|wlasn|swoj|swoim|separate|own)\\w* ${gap(0, 1)}${PAGE}`, `po (?:jedn(?:ym|ej) )?${PAGE} (?:na|dla|o)`, 'po jedn(?:ym|ej) (?:na|dla)', `(?:one|1|a) ${PAGE} (?:per|for) \\S+`,
    `${EVERY} ${gap(1, 6)}${PAGE}`, `${PAGE} ${gap(0, 4)}${EVERY}`, `(?:rozbi\\w+|rozdziel\\w*|podziel\\w*|rozloz\\w*|split|break|divide) ${gap(0, 6)}(?:na|into) ${gap(0, 2)}(?:osobn\\w*|oddzieln\\w*|pojedyncz\\w*|separate|element\\w*|czesci|parts|pieces|${PAGE})`,
    '(?:nie|zamiast) (?:jako |w |na |o )?(?:jedn\\w+ )?(?:calosc|razem|hurtem|zbiorczo)', 'not (?:as (?:a|one) whole|(?:all )?together)', `${TELLIT} ${gap(0, 6)}(?:jako (?:jedn\\w+ )?calosc|as (?:a|one) whole)`);
  const NAMES = rx(`${TELLIT} ${gap(0, 8)}${TURNS}`, `${EVERY} ${gap(0, 3)}${TURNS}`, `${TELLIT} ${gap(0, 4)}${EVERY}`, `${EVERY} ${gap(1, 8)}${TELLIT}`), ALL = rx(`${TELLIT} ${gap(0, 4)}(?:wszystk(?:ie|ich|im|imi)|all)`), OWNS = new RegExp(`(^| )${EVERY}(?: (?:z|ze|of)(?: \\S+){0,3})? ${PAGE}`, 'g'), // "each slide is too long" is about the slides and not about the things on them
    KEEPS = /(?:^| )(?:nie (?:opisuj|rozbijaj|dziel|rozdzielaj|rob|rozpisuj|pokazuj|tlumacz|wyjasniaj|omawiaj|trzeba|musisz|potrzebuje|chce)|(?:don t|do not|no need to) \S+)(?= |$)/, POLITE = /^(?:a |no |i )?(?:czy )?(?:mozesz|moglbys|moglabys|mozna|da sie|can you|could you|would you)(?= )/, ASKING = /^(?:a |no |i )?(?:czy|jak|co|kto|dlaczego|czemu|kiedy|gdzie|how|why|when|where|what|who|does|do|is|are) /;
  const COUNT = { dwa: 2, dwie: 2, dwoch: 2, two: 2, trzy: 3, trzech: 3, three: 3, cztery: 4, czterech: 4, four: 4, piec: 5, pieciu: 5, five: 5, szesc: 6, szesciu: 6, six: 6, siedem: 7, siedmiu: 7, seven: 7, osiem: 8, osmiu: 8, eight: 8, dziewiec: 9, dziewieciu: 9, nine: 9, dziesiec: 10, dziesieciu: 10, jedenascie: 11, jedenastu: 11, eleven: 11, dwanascie: 12, dwunastu: 12, twelve: 12 };
  /* The English "ten" is left out: in Polish it is "this". "slide 3" names a place, and "two sentences on each" is a length: neither says how many things there are */
  const howMany = w => { const i = w.findIndex((x, k) => { const n = COUNT[x] || (/^\d{1,2}$/.test(x) ? +x : 0); return n > 1 && n <= 20 && !/^(?:slajd|kart|slide|card|krok|step|punkt|point|numer|number|nr|wersj|version|po$|max|maks|najwyzej|okolo|about|line|lini)/.test(w[k - 1] || '') && !/^(?:zdani|slow|minut|sekund|linij|akapit|przyklad|sentence|word|second|line|paragraph|example|(?:krok|punkt|element|etap|slajd|rozdzial|step|point|part|item)$)/.test(w[k + 1] || ''); }); return i < 0 ? 0 : COUNT[w[i]] || +w[i]; };
  /* "write the 6 elements out better", "too little about these parts", "you still describe the whole": the words say nothing of apart, and still one more telling of all of them together is no answer.
     Told together they had too little room, so each gets its own. "In 3 sentences" and "the last 2 slides" are no such things, and a comparison needs them side by side */
  const PARTS = '(?:element(?:y|ow|om|ami|ach)|skladnik(?:i|ow|om|ami|ach)|skladow(?:e|ych|ymi)|rzecz(?:y|ach|ami|om)|czesci(?:ach|ami|om)|etap(?:y|ow|om|ami|ach)|elements|things|parts|pieces)', NUM = `(?:${Object.keys(COUNT).join('|')}|\\d{1,2})(?! (?:\\S+ )?${PAGE})(?! (?:zdani|slow|minut|sekund|lini|akapit|przyklad|sentence|word|line|paragraph|example))`,
    BETTER = '(?:lepiej|dokladniej|szerzej|szczegolowiej|obszerniej|porzadniej|better|more (?:fully|detail\\w*)|in detail)', OPEN = '(?:rozpis\\w*|rozwin\\w*|rozbuduj\\w*|skup|skupic|skupiaj|expand|elaborate|focus)', WEAK = '(?:(?:za|zbyt) (?:slabo|malo|ogoln\\w*|krotko|skrotowo|pobieznie|plytko)|slabo|pobieznie|too (?:general\\w*|brief\\w*|short|vague\\w*)|barely)', near = n => `(?:(?!(?:w|do|in|into) )\\S+ ){0,${n}}?`,
    fuller = x => rx(`(?:${OPEN}|${BETTER}) ${near(4)}${x}`, `${x} ${near(5)}(?:${BETTER}|${WEAK}|${OPEN})`, `(?:slabo|pobieznie|(?:za|zbyt) malo|wiecej|more|too little) (?:o|na temat|about|on) ${near(2)}${x}`), FULLER = fuller(PARTS), COUNTED = fuller(NUM), THESE = rx(`${TELLIT} ${gap(0, 3)}(?:te|tych|these|those) ${NUM}`),
    STILL = rx(`(?:skupia(?:sz|l\\w*|cie)?|nie skupiaj\\w*|opisujesz|opisuje|opisal\\w*|opisywal\\w*|piszesz|mowisz|tlumaczysz|focus(?:es|ing|ed)|describing) ${gap(0, 4)}(?:calos\\w*|claos\\w*|ogol(?:e|u)?|the whole)`), COMPARES = /(?:^| )(?:porown|roznic|zestaw|compar|differ)/;
  function each(q) {
    const all = norm(q), polite = POLITE.test(all); if (!all || all.length > 600 || KEEPS.test(all) || !polite && ASKING.test(all) && !STILL.test(all)) return null;
    const s = all.replace(OWNS, '$1'), n = howMany(s.split(' ')), sure = SPLITS.test(s) || STILL.test(s) || !COMPARES.test(s) && (FULLER.test(s) || !!n && COUNTED.test(s)); if (!sure && !NAMES.test(s) && !(n && (ALL.test(s) || THESE.test(s))) || !polite && /\?\s*$/.test(String(q)) && !new RegExp(TELLIT).test(s)) return null;
    return { n, sure };
  }
  return { fixes, asksOn, each, read, bare, norm, off, fits, WANTS };
})();
