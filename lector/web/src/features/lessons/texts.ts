import { texts } from '../../shared/texts'

/* The words of the lesson player. */
export const LESSONS = texts(
  {
    lesson: 'Lekcja', map: (n: number) => `Mapa myśli · ${n}`, more: 'Więcej', back: 'Wróć', backAbout: (s: string) => `Wróć do miejsca, z którego są te slajdy: ${s}`,
    notesAbout: 'Plik .md do repozytorium', again: 'Przygotuj slajdy jeszcze raz', againAbout: 'Te zostają na mapie jako wcześniejsze', lines: 'Linia po linii', linesAbout: 'Lekcja przez cały kod',
    remove: 'Usuń lekcję', removeAbout: 'Razem z jej gałęziami', sample: 'Przykładowa lekcja', question: 'gałąź z pytania', zoom: 'gałąź w głąb', followUp: 'dopowiedzenie', unchecked: (s: string) => `niesprawdzone: ${s}`,
    by_but: 'ale', by_so: 'więc', by_because: 'bo', by_then: 'potem', removeBranch: 'Usuń gałąź', removeBranchAbout: 'Usuwa tę gałąź i gałęzie pod nią', path: 'Droga przez gałęzie',
    prev: 'Poprzedni slajd', next: 'Następny slajd', play: 'Odtwórz', pause: 'Pauza', slide: (n: number) => `Slajd ${n}`, count: (a: number, b: number) => `${a} z ${b}`, rate: 'Tempo czytania', sound: 'Głos',
    full: 'Pełny ekran', small: 'Wyjdź z pełnego ekranu', noFull: 'Esc zamyka ten widok. Przeglądarka nie pozwoliła tu na prawdziwy pełny ekran.', ccOn: 'Napisy włączone', ccOff: 'Napisy tylko wtedy, gdy nikt nie czyta',
    askHere: 'Dopytaj o cokolwiek, krótka odpowiedź pojawi się tutaj', ask: 'Dopytaj', simpler: 'Prościej', example: 'Podaj przykład', wait: 'Chwila…', dictate: 'Powiedz pytanie', anotherPrint: 'Inny wydruk',
    preparing: (s: string) => `Przygotowuję: ${s}`, soon: 'Pierwszy slajd pojawi się za chwilę, czasem dopiero po minucie. Reszta powstaje w trakcie oglądania.', first: 'Powstaje pierwszy slajd', plans: 'Powstaje plan: co pokazać, czym i gdzie',
    thinks: (who: string) => `${who} zastanawia się nad odpowiedzią`, busy: (who: string) => `${who} jest teraz zajęty, próbuję jeszcze raz`, starts: (who: string) => `Uruchamiam: ${who}`,
    searches: (q: string) => `Szukam w sieci: ${q}`, looks: (q: string) => `Sprawdzam: ${q}`, failed: 'Nie udało się przygotować lekcji', badFormat: 'Odpowiedź przyszła w złym formacie. Spróbuj jeszcze raz.',
    writesLesson: 'Powstaje lekcja', writesBranch: 'Powstaje gałąź', writesSlide: 'Powstaje slajd', stopHere: 'Zatrzymaj tutaj', cancel: 'Anuluj', discard: 'Odrzuć', cancelAbout: 'Zatrzymaj i wróć',
    kept: 'Zatrzymane. Gotowe slajdy zostają.', cancelled: 'Anulowane.', deeper: (s: string) => `Wchodzę głębiej: „${s}”`, answers: (s: string) => `Odpowiadam: ${s}`, backTo: (s: string) => `Wracamy do: ${s}`,
    voiceLimit: 'Głos Claude’a doszedł do limitu. Przez 3 minuty czyta głos przeglądarki.', voiceOut: 'Głos doszedł do limitu. Naciśnij odtwarzanie za minutę.', voiceClick: 'Przeglądarka pozwoli mówić po kliknięciu. Naciśnij odtwarzanie.',
    voiceOff: 'Głos jest wyłączony. Tekst zostaje na ekranie.', noDictation: 'Tutaj nie można mówić do strony.', listens: 'Słucham… zapytaj o bieżące zdanie.', waitOther: 'Najpierw skończę to wyjaśnienie.',
    gone: 'Tej lekcji już nie ma.', cannotOpen: 'Nie udało się otworzyć tej lekcji.', notSaved: (s: string) => `Nie udało się zapisać lekcji (${s}).`, notRemoved: (s: string) => `Nie udało się tego usunąć (${s}).`, removed: (s: string) => `Usunięto: ${s}`,
    
    read: 'Agent czyta całość', readParts: (a: number, b: number) => `Agenci czytają całość w częściach: ${a} z ${b}`, code: 'Agent sprawdza w kodzie, co jest prawdą', plan: 'Redaktor wybiera, co istotne, i układa kolejność', stage: 'Reżyser układa każdy slajd: co na nim stoi, czym to pokazać i gdzie', write: 'Powstają slajdy',
    left: 'Czego nie ma na slajdach', leftIn: (s: string) => `wiadomości ${s}`, from: (s: string) => `z wiadomości ${s}`, fromMany: (s: string) => `z wiadomości ${s}`, fromAbout: 'Pokaż to miejsce w rozmowie', ready: (s: string) => `Slajdy gotowe: ${s}`,
    open: 'Otwórz', nothing: 'Nie udało się odczytać tej treści.', codeOf: (s: string) => `Kod: ${s}`, joins: (a: string, b: string) => `Co łączy „${a}” i „${b}”?`, making: 'powstaje…', riddle: 'Zagadka', unveil: 'Odsłoń',
    goDeeper: (s: string) => `Głębiej: ${s}`, onSlides: 'Slajdy o tym pytaniu', onSlidesAbout: 'Nowa gałąź slajdów o tym', about: (s: string) => `Pytanie o: ${s}`, problem: 'Kłopot', trace: 'Droga przez kod', patterns: 'Wzorce', terms: 'Pojęcia', questions: 'Pytania', material: 'materiał', codeAt: 'Kod', linesOf: 'linie', ok: 'jasne', toRepeat: 'do powtórki',
  },
  {
    lesson: 'Lesson', map: (n) => `Thoughts · ${n}`, more: 'More', back: 'Back', backAbout: (s) => `Back to the place these slides come from: ${s}`,
    notesAbout: 'A .md file for the repository', again: 'Prepare the slides again', againAbout: 'These stay on the map as the earlier ones', lines: 'Line by line', linesAbout: 'A lesson through all of the code',
    remove: 'Delete lesson', removeAbout: 'Together with its branches', sample: 'Sample lesson', question: 'question branch', zoom: 'zoom branch', followUp: 'follow-up', unchecked: (s) => `unchecked: ${s}`,
    by_but: 'but', by_so: 'so', by_because: 'because', by_then: 'then', removeBranch: 'Delete branch', removeBranchAbout: 'Delete this branch and the branches under it', path: 'Branch path',
    prev: 'Previous slide', next: 'Next slide', play: 'Play', pause: 'Pause', slide: (n) => `Slide ${n}`, count: (a, b) => `${a} of ${b}`, rate: 'Reading speed', sound: 'Voice',
    full: 'Full screen', small: 'Exit full screen', noFull: 'Esc exits. The browser did not allow a real full screen here.', ccOn: 'Captions on', ccOff: 'Captions only when nobody reads aloud',
    askHere: 'Ask about anything, a short answer appears here', ask: 'Ask further', simpler: 'Simpler', example: 'Give an example', wait: 'Wait…', dictate: 'Dictate a question', anotherPrint: 'Another print',
    preparing: (s) => `Preparing: ${s}`, soon: 'The first slide comes in a moment, sometimes after a minute; the rest arrives while you watch.', first: 'Writing the first slide', plans: 'The plan is being made: what to show, with what and where',
    thinks: (who) => `${who} is thinking it through`, busy: (who) => `${who} is busy, trying again`, starts: (who) => `Starting ${who}`,
    searches: (q) => `Searching the web: ${q}`, looks: (q) => `Looking at: ${q}`, failed: 'Could not prepare the lesson', badFormat: 'The answer came back in the wrong format. Try again.',
    writesLesson: 'Writing a lesson', writesBranch: 'Writing a branch', writesSlide: 'Writing a slide', stopHere: 'Stop here', cancel: 'Cancel', discard: 'Discard', cancelAbout: 'Stop and go back',
    kept: 'Stopped. The slides written so far are kept.', cancelled: 'Cancelled.', deeper: (s) => `Going deeper: “${s}”`, answers: (s) => `Answering: ${s}`, backTo: (s) => `Back to: ${s}`,
    voiceLimit: 'Claude’s narrator voice hit its usage limit. The browser’s voice reads for the next 3 minutes.', voiceOut: 'The narrator hit its usage limit. Press play again in a minute.', voiceClick: 'The browser lets this page speak after a click. Press play.',
    voiceOff: 'Voice is turned off. The text stays on screen.', noDictation: 'Voice input is not available here.', listens: 'Listening… ask about the current line.', waitOther: 'This explanation has to be finished first.',
    gone: 'That lesson is no longer saved.', cannotOpen: 'Could not open that lesson.', notSaved: (s) => `Could not save the lesson (${s}).`, notRemoved: (s) => `Could not delete it (${s}).`, removed: (s) => `Deleted: ${s}`,
    
    read: 'An agent reads all of it', readParts: (a, b) => `Agents read all of it in parts: ${a} of ${b}`, code: 'An agent checks in the code what is true', plan: 'An editor picks what matters and puts it in order', stage: 'A director composes every slide: what stands on it, shown with what and where', write: 'The slides are being written',
    left: 'What is not on the slides', leftIn: (s) => `messages ${s}`, from: (s) => `from message ${s}`, fromMany: (s) => `from messages ${s}`, fromAbout: 'Show this place in the conversation', ready: (s) => `The slides are ready: ${s}`,
    open: 'Open', nothing: 'This could not be read.', codeOf: (s) => `Code: ${s}`, joins: (a, b) => `What connects “${a}” and “${b}”?`, making: 'being made…', riddle: 'Riddle', unveil: 'Unveil',
    goDeeper: (s) => `Go deeper: ${s}`, onSlides: 'Slides on this question', onSlidesAbout: 'A new branch of slides about it', about: (s) => `Question about: ${s}`, problem: 'Problem', trace: 'Followed through the code', patterns: 'Patterns', terms: 'Terms', questions: 'Questions', material: 'material', codeAt: 'Code', linesOf: 'lines', ok: 'clear', toRepeat: 'to repeat',
  },
)
