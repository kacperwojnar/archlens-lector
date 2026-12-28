import { texts } from '../../../shared/texts'

const places = (n: number) => (n === 1 ? 'miejsce' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'miejsca' : 'miejsc')
const many = (n: number) => (n === 1 ? 'place' : 'places')
const at = (folder?: string) => (folder ? `: ${folder}` : '')
/** The map of the code beside the conversation. */
export const CODEMAP = texts(
  {
    map: 'Mapa', on: 'Pokaż na mapie', onT: 'Pokazuje na stałej mapie kodu miejsca, o których mówi ta wiadomość', live: 'Patrz na mapie',
    drew: (what: string) => `Agent narysował na mapie: ${what}`, opens: 'Otwórz', since: (name: string) => `${name} · zmiany od początku rozmowy`,
    now: (name: string) => `${name} · niezapisane zmiany`, opening: 'Otwieram mapę…', reads: 'Czyta:', tries: 'Próbuję jeszcze raz', draws: 'Rysuje…',
    fixes: 'Poprawia to, czego kod nie potwierdza…', ready: 'Rysunek gotowy: ', none: 'Ta wiadomość nie nazywa żadnego miejsca na mapie',
    quiet: 'Ta rozmowa nie zmieniła jeszcze kodu', wrote: (n: number) => `Ta wiadomość zmieniła ${n} ${places(n)} w kodzie`,
    wroteAll: (n: number) => `Ta rozmowa zmieniła ${n} ${places(n)} w kodzie`, talks: (n: number) => `Tu jest mowa o ${n} ${n === 1 ? 'miejscu' : 'miejscach'} w kodzie`,
    outside: 'Poza mapą:', doWords: 'Narysuj to na mapie', doIt: 'Wytłumacz na mapie', doAll: 'Wytłumacz całą zmianę', hint: 'albo wybierz soczewkę nad mapą',
    making: 'Agent rysuje na mapie', starts: 'Czyta rozmowę i zmiany w kodzie…', noMap: 'Tu nie ma jeszcze mapy', off: 'Serwer Lectora nie odpowiada.',
    parsers: 'Mapa potrzebuje jeszcze bibliotek, które czytają kod (tree-sitter, około 20 MB). Trafią do folderu .archlens w Twoim katalogu.',
    folder: (f?: string) => `Folderu tej rozmowy nie ma na tym komputerze${at(f)}.`, broken: 'Mapa nie wczytała się. Spróbuj otworzyć ją jeszcze raz.',
    archlens: 'Obok Lectora nie ma folderu archlens. Pobierz całe repozytorium.', gone: 'Tej rozmowy nie ma już na dysku.',
    git: (f?: string) => `Ten folder nie jest repozytorium git, więc nie ma z czym porównać zmian${at(f)}.`, install: 'Zainstaluj', installs: 'Instaluję…',
    again: 'Narysuj inaczej', againD: 'To samo na innym poziomie', ask: 'Zapytaj o te miejsca w kodzie', puzzle: 'Zagadka', unveil: 'Odsłoń', really: 'Naprawdę',
    added: 'dodane', modified: 'zmienione', removed: 'usunięte', failed: 'Nie udało się tego wyjaśnić', retry: 'Spróbuj jeszcze raz', connect: 'Połącz konto', name: 'Mapa',
  },
  {
    map: 'Map', on: 'Show on the map', onT: 'Shows the places this message is about on the fixed map of the code', live: 'Watch on the map',
    drew: (what) => `An agent drew on the map: ${what}`, opens: 'Open', since: (name) => `${name} · changes since the conversation began`,
    now: (name) => `${name} · uncommitted changes`, opening: 'Opening the map…', reads: 'Reading:', tries: 'Trying once more', draws: 'Drawing…',
    fixes: 'Putting right what the code does not confirm…', ready: 'The drawing is ready: ', none: 'This message names no place on the map',
    quiet: 'This conversation has not changed the code yet', wrote: (n) => `This message changed ${n} ${many(n)} in the code`,
    wroteAll: (n) => `This conversation changed ${n} ${many(n)} in the code`, talks: (n) => `This is about ${n} ${many(n)} in the code`,
    outside: 'Not on the map:', doWords: 'Draw this on the map', doIt: 'Explain on the map', doAll: 'Explain the whole change', hint: 'or pick a lens above the map',
    making: 'The agent is drawing on the map', starts: 'Reading the conversation and the change…', noMap: 'There is no map here yet', off: 'The Lector server does not answer.',
    parsers: 'The map still needs the libraries that read code (tree-sitter, about 20 MB). They go to the .archlens folder in your home directory.',
    folder: (f) => `The folder of this conversation is not on this computer${at(f)}.`, broken: 'The map did not load. Try opening it again.',
    archlens: 'There is no archlens folder next to Lector. Download the whole repository.', gone: 'This conversation is no longer on this disk.',
    git: (f) => `This folder is not a git repository, so there is nothing to compare the changes with${at(f)}.`, install: 'Install', installs: 'Installing…',
    again: 'Draw it differently', againD: 'The same thing on another level', ask: 'Ask about these places in the code', puzzle: 'The puzzle', unveil: 'Uncover it',
      really: 'In reality',
    added: 'added', modified: 'modified', removed: 'removed', failed: 'This could not be explained', retry: 'Try again', connect: 'Connect an account', name: 'Map',
  },
)
/** Why there is no map, in a sentence. */
export function whyNot(t: (typeof CODEMAP)['pl'], it: { why?: string; folder?: string } | null): string {
  if (it?.why === 'folder' || it?.why === 'git') return t[it.why](it.folder)
  return it?.why === 'parsers' || it?.why === 'archlens' || it?.why === 'gone' || it?.why === 'broken' ? t[it.why] : t.off
}
