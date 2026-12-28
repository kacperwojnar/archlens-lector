import { texts } from '../../shared/texts'

export const PROJECTS = texts(
  {
    folders: 'Foldery', others: 'Inne foldery', rebuild: 'Zbuduj mapę od nowa', notes: 'Notatki', back: 'Wróć', open: 'Otwórz', remove: 'Usuń', yours: 'Twoje foldery', looking: 'Szukam folderów…', gone: 'Tego folderu już tu nie ma.',
    drop: 'Upuść tutaj folder projektu', choose: 'Wybierz folder',
    dropAbout: 'Tylko pliki z kodem, bez bin, obj, node_modules i .git. Kod zostaje w tej przeglądarce. Do modelu trafia szkic (nazwy klas, metod i wejść) i te pliki, z których zrobisz lekcję.',
    files: (n: number) => `Pliki: ${n}`, size: (files: number, lines: string) => `Pliki: ${files} · linie: ${lines}`, exact: 'dokładna mapa z archlensa', lines: (n: number) => `Linie: ${n}`,
    making: 'Powstaje mapa projektu…', written: (n: number) => `Powstaje mapa projektu… Tokeny: ${n}`, none: 'Nie ma jeszcze mapy.', make: 'Zrób mapę projektu', all: (n: number) => `Pokaż wszystkie (${n})`,
    map: 'Mapa', mapAbout: 'Kliknij obszar', entries: 'Wejścia', entriesAbout: 'Tędy żądania i wiadomości trafiają do kodu', where: 'Gdzie jest…?', whereAbout: 'na przykład: gdzie zapisujemy pliki?', ask: 'Zapytaj', searching: 'Szukam…',
    glossary: 'Słownik', patterns: 'Wzorce', fileList: 'Pliki', filter: 'Szukaj pliku…', skim: 'W skrócie', lines1: 'Linia po linii', lineByLine: 'Wytłumacz linia po linii', trace: 'Prześledź', changeLesson: 'Lekcja o tej zmianie',
    follows: 'Idę dokładną drogą z archlensa…', findsWay: 'Szukam plików, przez które przechodzi to żądanie…', noWay: 'Nie znalazłem plików dla tego żądania.', noTrace: (why: string) => `Nie udało się zaplanować śledzenia: ${why}`,
    changes: 'Zmiany', bare: 'Tu są zmienione miejsca. Krótkie wyjaśnienie jeszcze nie powstało.', check: (s: string) => `Sprawdź: ${s}`, before: (s: string) => `Przedtem: ${s}`, after: (s: string) => `Teraz: ${s}`, because: (s: string) => `Dlaczego: ${s}`,
    added: (n: number, out: number) => `Pliki z kodem: ${n}, pominięte: ${out}.`, exactStays: 'Dokładna mapa z archlensa zostaje.', mapComes: 'Powstaje mapa…', mapReady: 'Mapa gotowa: ',
    emptyFolder: 'W tym folderze nie ma plików.', noFiles: 'Nie ma tam plików z kodem.', notSaved: 'Nie udało się zapisać mapy projektu.', noAnswer: 'Odpowiedź przyszła w złym formacie. Spróbuj jeszcze raz.',
    noCode: 'W tej przeglądarce nie ma kodu projektu. Dodaj folder jeszcze raz, żeby otwierać pliki.', addToOpen: 'Dodaj folder projektu jeszcze raz, żeby otwierać pliki.', addAgain: 'Dodaj folder projektu jeszcze raz, żeby zbudować mapę od nowa.',
    noMap: (why: string) => `Nie udało się zrobić mapy projektu: ${why}`, notFound: (why: string) => `Nie udało się odpowiedzieć: ${why}`, deleted: (name: string) => `Usunięto: ${name}`, notDeleted: 'Nie udało się usunąć projektu.',
  },
  {
    folders: 'Folders', others: 'Other folders', rebuild: 'Rebuild map', notes: 'Notes', back: 'Back', open: 'Open', remove: 'Delete', yours: 'Your folders', looking: 'Looking for folders…', gone: 'This folder is not here any more.',
    drop: 'Drop a project folder here', choose: 'Choose a folder',
    dropAbout: 'Code files only, without bin, obj, node_modules and .git. The code stays in this browser. The model gets an outline (names of classes, methods and entry points) and the files you make a lesson of.',
    files: (n) => `${n} files`, size: (files, lines) => `${files} files · ${lines} lines`, exact: 'exact map from archlens', lines: (n) => `${n} lines`,
    making: 'Mapping the project…', written: (n) => `Mapping the project… ${n} tokens written`, none: 'No map yet.', make: 'Map this project', all: (n) => `Show all ${n}`,
    map: 'Map', mapAbout: 'Click an area', entries: 'Entry points', entriesAbout: 'Where requests and messages come into the code', where: 'Where is…?', whereAbout: 'for example: where do we save files?', ask: 'Ask', searching: 'Looking…',
    glossary: 'Glossary', patterns: 'Patterns', fileList: 'Files', filter: 'Filter files…', skim: 'Skim', lines1: 'Line by line', lineByLine: 'Explain line by line', trace: 'Trace', changeLesson: 'Lesson about this change',
    follows: 'Following the exact path archlens found…', findsWay: 'Finding the files this request passes through…', noWay: 'Could not find the files for this request.', noTrace: (why) => `Could not plan the trace: ${why}`,
    changes: 'Changes', bare: 'This card lists the changed pieces. The short explanation is not written yet.', check: (s) => `Check: ${s}`, before: (s) => `Before: ${s}`, after: (s) => `After: ${s}`, because: (s) => `Why: ${s}`,
    added: (n, out) => `Code files: ${n}, others left out: ${out}.`, exactStays: 'The exact map from archlens is kept.', mapComes: 'The map is being made…', mapReady: 'The map is ready: ',
    emptyFolder: 'No files in that folder.', noFiles: 'No code files found there.', notSaved: 'Could not save the project map.', noAnswer: 'The answer came back in the wrong format. Try again.',
    noCode: 'The code of this project is not in this browser. Add its folder again to open files.', addToOpen: 'Add the project folder again to open its files.', addAgain: 'Add the project folder again to rebuild its map.',
    noMap: (why) => `Could not map the project: ${why}`, notFound: (why) => `Could not answer: ${why}`, deleted: (name) => `Deleted: ${name}`, notDeleted: 'Could not delete the project.',
  },
)
