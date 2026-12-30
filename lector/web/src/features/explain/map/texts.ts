import { texts } from '../../../shared/texts'

/** The map of thoughts, and what can be done with a branch. */
export const MAP = texts(
  {
    map: 'Mapa myśli', mapN: (n: number) => `Mapa myśli · ${n}`, list: 'Po wiadomościach', show: 'Pokaż',
    mapP: 'Każda myśl ma swoje stałe miejsce. Kropki łączą to, co wspólne, a przerywane kartki to pytania, za którymi nikt jeszcze nie poszedł.',
    trunk: 'Pień to wiadomości z rozmowy, gałęzie to wyjaśnienia', all: 'Wszystko', back: (n: number) => `Do powrotu ${n}`, noBack: 'Nic nie czeka na powrót.', none: 'Mapa myśli wyrośnie z pierwszego wyjaśnienia.',
    clear: 'Jasne', again: 'Do powrotu', isClear: 'Czy to już jasne?', askHere: 'Zapytaj stąd', onMap: 'Zobacz na mapie myśli',
    askAll: 'Zapytaj o wszystko, co tu już wyjaśniono', askFrom: (what: string) => `Zapytaj o: ${what}`, tree1: 'Co tu jest najważniejsze?', tree2: 'Czego jeszcze nie sprawdziliśmy?', tree3: 'Streść to dla zespołu',
    joins: (a: string, b: string) => `Co łączy „${a}” i „${b}”?`, talk: 'Rozmowa', whole: 'Cała rozmowa', you: 'Ty', openTalk: 'Pokaż w rozmowie', gone: 'Tej wiadomości nie ma już w rozmowie.', ask: 'Dopytaj',
    more: 'Więcej', notes: 'Notatki', notesD: 'Plik .md do repozytorium', del: 'Usuń gałąź', delD: 'Rozmowa zostaje bez zmian', wipe: 'Usuń wszystkie wyjaśnienia',
    wiped: (n: number) => `Usunięte wyjaśnienia: ${n}.`, busy: 'Coś się jeszcze pisze. Poczekaj na koniec.', deleted: (what: string) => `Usunięto: ${what}`, undone: 'Przywrócono.',
    making: 'powstaje…', shotN: 'Krótka odpowiedź', lesK: 'Lekcja', slides: 'Slajdy', mapK: 'Mapa', qMap: 'Mapa z pytania', eachK: 'Po kolei', fracK: 'Fraktal', qShow: 'Model z pytania', wholeS: 'Model całej rozmowy', fragS: 'Model fragmentu',
    showK: 'Wprost', qWorld: 'Świat z pytania', wholeW: 'Świat całej rozmowy', fragW: 'Świat z fragmentu', world: 'Świat',
    goal: 'Cel', now: 'Gdzie jesteście', todo: 'Twój ruch', limit: 'Gdzie obraz się kończy', rule: 'Zapamiętaj', not: 'Łatwo się pomylić', takes: 'Dostaje', gives: 'Wysyła', owns: 'Odpowiada za', care: 'Uwaga',
    code: 'Kod', lines: 'linie', material: 'materiał', questions: 'Pytania',
  },
  {
    map: 'Map of thoughts', mapN: (n) => `Map of thoughts · ${n}`, list: 'By message', show: 'Show',
    mapP: 'Every thought keeps its own place. Dots join what is shared, and dashed slips are questions nobody has followed yet.',
    trunk: 'The trunk is the messages, the branches are explanations', all: 'Everything', back: (n) => `Come back to ${n}`, noBack: 'Nothing is waiting for you to come back.', none: 'The map of thoughts grows from the first explanation.',
    clear: 'Clear', again: 'Come back to', isClear: 'Is this clear now?', askHere: 'Ask from here', onMap: 'See it on the map of thoughts',
    askAll: 'Ask about everything explained here so far', askFrom: (what) => `Ask about: ${what}`, tree1: 'What matters most here?', tree2: 'What have we not checked yet?', tree3: 'Sum this up for the team',
    joins: (a, b) => `What connects “${a}” and “${b}”?`, talk: 'Conversation', whole: 'The whole conversation', you: 'You', openTalk: 'Show in the conversation', gone: 'This message is no longer in the conversation.', ask: 'Ask further',
    more: 'More', notes: 'Notes', notesD: 'A .md file for the repository', del: 'Delete branch', delD: 'The conversation does not change', wipe: 'Delete all explanations',
    wiped: (n) => `Explanations deleted: ${n}.`, busy: 'Something is still being written. Wait for the end.', deleted: (what) => `Deleted: ${what}`, undone: 'Restored.',
    making: 'being made…', shotN: 'Short answer', lesK: 'Lesson', slides: 'Slides', mapK: 'Map', qMap: 'Map from a question', eachK: 'One by one', fracK: 'Fractal', qShow: 'Model from a question', wholeS: 'Model of the whole conversation', fragS: 'Model of a fragment',
    showK: 'Straight', qWorld: 'World from a question', wholeW: 'World of the whole conversation', fragW: 'World from a fragment', world: 'World',
    goal: 'Goal', now: 'Where you are', todo: 'Your move', limit: 'Where the picture ends', rule: 'Remember', not: 'Easy to get wrong', takes: 'Receives', gives: 'Sends', owns: 'Answers for', care: 'Watch out',
    code: 'Code', lines: 'lines', material: 'material', questions: 'Questions',
  },
)
