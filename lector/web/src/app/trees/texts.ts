import { plural, texts } from '../../shared/texts'

export const TREES = texts(
  {
    list: 'Lista', look: 'Widok', noneH: 'Biblioteka jest jeszcze pusta', newName: 'Nowa nazwa', open: 'Otwórz', openD: 'Wyjaśnienie na całym ekranie', rename: 'Zmień nazwę', renameD: 'Tylko w Lectorze', mark: 'Oznacz do powrotu', unmark: 'Zdejmij oznaczenie', markD: 'Lista miejsc, do których chcesz wrócić',
    toTalk: 'Przejdź do rozmowy', toTalkD: 'Tam, gdzie padło pytanie', export: 'Eksportuj', exportD: 'Plik Markdown', remove: 'Usuń', removeD: 'Razem z tym, co z niego wyrosło. Można cofnąć', removed: (what: string) => `Usunięto: ${what}`, removedN: (n: number) => `Usunięto: ${n}`,
    notDone: (why: string) => `Nie udało się. ${why}`, select: (what: string) => `Zaznacz: ${what}`, selectAll: 'Zaznacz wszystkie', unselect: 'Odznacz wszystkie', selected: (n: number) => `Zaznaczone: ${n}`, actions: (what: string) => `Co zrobić: ${what}`, actionsAll: 'Czynności',
    countN: (n: number) => plural(n, 'pozycja', 'pozycje', 'pozycji'), fromWhere: 'Skąd', everywhere: 'Wszystkie projekty', emptyKind: 'Nic takiego jeszcze tu nie ma.', colTitle: 'Tytuł', colKind: 'Rodzaj', colFrom: 'Projekt', colAt: 'Kiedy',
    moreItems: (n: number) => `Pokaż następne (${n})`, kind_told: 'Wyjaśnienie', kind_short: 'Krótka odpowiedź', kind_lesson: 'Lekcja', kind_map: 'Mapa kodu', kind_folder: 'Mapa folderu', f_told: 'Wyjaśnienia', f_short: 'Krótkie odpowiedzi', f_map: 'Mapy',
    map: 'Mapa', shelves: 'Okładki', all: 'Wszystkie', talks: 'Rozmowy', told: 'Wyjaśnione', lessons: 'Lekcje', back: 'Do powrotu', search: 'Szukaj rozmowy lub wyjaśnienia',
    review: 'Powtórka', startReview: 'Zacznij powtórkę', due: (n: number) => `Pytania z lekcji: ${n}`, untold: (n: number) => `bez wyjaśnień: ${n}`, rest: (n: number) => `Pokaż pozostałe: ${plural(n, 'rozmowa', 'rozmowy', 'rozmów')}`,
    lessonsAbout: 'Z tematów i kodu, bez rozmowy', sample: 'Przykładowa lekcja', folders: 'Foldery', foldersAbout: 'Mapy folderów dodanych ręcznie', files: (n: number) => `Pliki: ${n}`, addFolder: 'Dodaj folder', addFolderAbout: 'Mapa powstanie z plików',
    nothing: 'Nic nie pasuje do wyszukiwania.', looking: 'Szukam rozmów…', none: 'Nie ma jeszcze wyjaśnień. Otwórz rozmowę i kliknij „Wytłumacz to” pod odpowiedzią agenta.', toldN: (n: number) => plural(n, 'wyjaśnienie', 'wyjaśnienia', 'wyjaśnień'),
    talksN: (n: number) => plural(n, 'rozmowa', 'rozmowy', 'rozmów'), archived: 'w archiwum', allTalks: 'Wszystkie rozmowy', allKnown: 'Wszystko, co już wiesz',
    allTalksAbout: 'Także te, w których nic nie było jeszcze wyjaśniane. Kropkami łączą się tematy, w których wraca to samo.', allKnownAbout: 'Wszystko, co było wyjaśniane, na jednej mapie. Kropkami łączą się tematy, w których wraca to samo.',
    moreTalks: (n: number) => `Jeszcze ${plural(n, 'rozmowa', 'rozmowy', 'rozmów')}`, wholeShelf: 'Otwórz całą półkę', stopped: (n: number) => `przerwane na slajdzie ${n}`, s_topic: 'temat', s_inbox: 'z rozmowy', s_trace: 'żądanie przez kod', s_code: 'kod',
    s_diff: 'zmiana w kodzie', backN: (n: number) => `${n} do powrotu`, tree: (n: number) => `Drzewo, gałęzie: ${n}`, projectMap: 'Mapa całego projektu', projectMapAbout: 'Stała mapa kodu obok ostatniej rozmowy',
  },
  {
    list: 'List', look: 'View', noneH: 'The Library is still empty', newName: 'New name', open: 'Open', openD: 'The explanation on the whole screen', rename: 'Rename', renameD: 'Only in Lector', mark: 'Mark to come back to', unmark: 'Take the mark away', markD: 'The list of places you want to come back to',
    toTalk: 'Go to the conversation', toTalkD: 'Where it was asked', export: 'Export', exportD: 'A Markdown file', remove: 'Delete', removeD: 'With what has grown from it. It can be undone', removed: (what) => `Deleted: ${what}`, removedN: (n) => `Deleted: ${n}`,
    notDone: (why) => `That did not work. ${why}`, select: (what) => `Select: ${what}`, selectAll: 'Select all', unselect: 'Clear the selection', selected: (n) => `Selected: ${n}`, actions: (what) => `What to do with: ${what}`, actionsAll: 'Actions',
    countN: (n) => `${n} item${n === 1 ? '' : 's'}`, fromWhere: 'From where', everywhere: 'All projects', emptyKind: 'There is nothing of this kind yet.', colTitle: 'Title', colKind: 'Kind', colFrom: 'Project', colAt: 'When',
    moreItems: (n) => `Show more (${n})`, kind_told: 'Explanation', kind_short: 'Short answer', kind_lesson: 'Lesson', kind_map: 'Map of the code', kind_folder: 'Map of a folder', f_told: 'Explanations', f_short: 'Short answers', f_map: 'Maps',
    map: 'Map', shelves: 'Covers', all: 'All', talks: 'Conversations', told: 'Explained', lessons: 'Lessons', back: 'Come back to', search: 'Search conversations and explanations',
    review: 'Review', startReview: 'Start the review', due: (n) => `Questions from lessons: ${n}`, untold: (n) => `not explained: ${n}`, rest: (n) => `Show the others: ${n} conversation${n === 1 ? '' : 's'}`,
    lessonsAbout: 'From topics and code, without a conversation', sample: 'Sample lesson', folders: 'Folders', foldersAbout: 'Maps of folders added by hand', files: (n) => `${n} files`, addFolder: 'Add a folder', addFolderAbout: 'The map is made from its files',
    nothing: 'Nothing matches the search.', looking: 'Looking for conversations…', none: 'No explanations yet. Open a conversation and click “Explain this” under a reply.', toldN: (n) => `${n} explanation${n === 1 ? '' : 's'}`,
    talksN: (n) => `${n} conversation${n === 1 ? '' : 's'}`, archived: 'archived', allTalks: 'All conversations', allKnown: 'Everything you know by now',
    allTalksAbout: 'Also those in which nothing was explained yet. Dots join topics in which the same thing comes back.', allKnownAbout: 'Everything that was explained, on one map. Dots join topics in which the same thing comes back.',
    moreTalks: (n) => `${n} more conversation${n === 1 ? '' : 's'}`, wholeShelf: 'Open the whole shelf', stopped: (n) => `stopped at slide ${n}`, s_topic: 'topic', s_inbox: 'from a conversation', s_trace: 'request through the code', s_code: 'code',
    s_diff: 'code change', backN: (n) => `${n} to come back to`, tree: (n) => `Tree with ${n} branches`, projectMap: 'Map of the whole project', projectMapAbout: 'The fixed map of the code, beside the last conversation',
  },
)
