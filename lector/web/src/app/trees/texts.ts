import { plural, texts } from '../../shared/texts'

export const TREES = texts(
  {
    map: 'Mapa wszystkiego', shelves: 'Półki', all: 'Wszystkie', talks: 'Rozmowy', told: 'Wyjaśnione', lessons: 'Lekcje', back: 'Do powrotu', search: 'Szukaj rozmowy lub wyjaśnienia', backAbout: (n: number) => `Oznaczone miejsca: ${n}`,
    review: 'Powtórka', startReview: 'Zacznij powtórkę', due: (n: number) => `Pytania z lekcji: ${n}`, untold: (n: number) => `bez wyjaśnień: ${n}`, rest: (n: number) => `Pokaż pozostałe: ${plural(n, 'rozmowa', 'rozmowy', 'rozmów')}`,
    lessonsAbout: 'Z tematów i kodu, bez rozmowy', sample: 'Przykładowa lekcja', folders: 'Foldery', foldersAbout: 'Mapy folderów dodanych ręcznie', files: (n: number) => `Pliki: ${n}`, addFolder: 'Dodaj folder', addFolderAbout: 'Mapa powstanie z plików',
    nothing: 'Nic nie pasuje do wyszukiwania.', looking: 'Szukam rozmów…', none: 'Nie ma jeszcze wyjaśnień. Otwórz rozmowę i kliknij „Wytłumacz to” pod odpowiedzią agenta.', toldN: (n: number) => plural(n, 'wyjaśnienie', 'wyjaśnienia', 'wyjaśnień'),
    talksN: (n: number) => plural(n, 'rozmowa', 'rozmowy', 'rozmów'), k_map: 'mapa', k_shot: 'krótka odpowiedź', k_other: 'wyjaśnienie', archived: 'w archiwum', allTalks: 'Wszystkie rozmowy', allKnown: 'Wszystko, co już wiesz',
    allTalksAbout: 'Także te, w których nic nie było jeszcze wyjaśniane. Kropkami łączą się tematy, w których wraca to samo.', allKnownAbout: 'Wszystko, co było wyjaśniane, na jednej mapie. Kropkami łączą się tematy, w których wraca to samo.',
    moreTalks: (n: number) => `Jeszcze ${plural(n, 'rozmowa', 'rozmowy', 'rozmów')}`, wholeShelf: 'Otwórz całą półkę', stopped: (n: number) => `przerwane na slajdzie ${n}`, s_topic: 'temat', s_inbox: 'z rozmowy', s_trace: 'żądanie przez kod', s_code: 'kod',
    s_diff: 'zmiana w kodzie', backN: (n: number) => `${n} do powrotu`, tree: (n: number) => `Drzewo, gałęzie: ${n}`, projectMap: 'Mapa całego projektu', projectMapAbout: 'Stała mapa kodu obok ostatniej rozmowy',
  },
  {
    map: 'Map of everything', shelves: 'Shelves', all: 'All', talks: 'Conversations', told: 'Explained', lessons: 'Lessons', back: 'Come back to', search: 'Search conversations and explanations', backAbout: (n) => `Places you marked: ${n}`,
    review: 'Review', startReview: 'Start the review', due: (n) => `Questions from lessons: ${n}`, untold: (n) => `not explained: ${n}`, rest: (n) => `Show the others: ${n} conversation${n === 1 ? '' : 's'}`,
    lessonsAbout: 'From topics and code, without a conversation', sample: 'Sample lesson', folders: 'Folders', foldersAbout: 'Maps of folders added by hand', files: (n) => `${n} files`, addFolder: 'Add a folder', addFolderAbout: 'The map is made from its files',
    nothing: 'Nothing matches the search.', looking: 'Looking for conversations…', none: 'No explanations yet. Open a conversation and click “Explain this” under a reply.', toldN: (n) => `${n} explanation${n === 1 ? '' : 's'}`,
    talksN: (n) => `${n} conversation${n === 1 ? '' : 's'}`, k_map: 'map', k_shot: 'short answer', k_other: 'explanation', archived: 'archived', allTalks: 'All conversations', allKnown: 'Everything you know by now',
    allTalksAbout: 'Also those in which nothing was explained yet. Dots join topics in which the same thing comes back.', allKnownAbout: 'Everything that was explained, on one map. Dots join topics in which the same thing comes back.',
    moreTalks: (n) => `${n} more conversation${n === 1 ? '' : 's'}`, wholeShelf: 'Open the whole shelf', stopped: (n) => `stopped at slide ${n}`, s_topic: 'topic', s_inbox: 'from a conversation', s_trace: 'request through the code', s_code: 'code',
    s_diff: 'code change', backN: (n) => `${n} to come back to`, tree: (n) => `Tree with ${n} branches`, projectMap: 'Map of the whole project', projectMapAbout: 'The fixed map of the code, beside the last conversation',
  },
)
