/* the words of the page. The code says them in English and this file has the Polish ones, so a missing word is still read.
   tr('Step {0} of {1}.', 2, 5) fills the places; count(4, 'change') puts the right form after a number. */
const Words = (() => {
'use strict';
const PL = {
  'What the model is told': 'Co dokładnie dostaje model',
  // what the product does (business.js)
  'What it does': 'Co robi',
  'What people do with this program, and the code behind each step': 'Co ludzie robią w tym programie i jaki kod stoi za każdym krokiem',
  'What the product does has been written: {0}.': 'Opis tego, co robi program, jest gotowy: {0}.',
  'Show it': 'Pokaż',
  'The connection broke off.': 'Połączenie się urwało.',
  'Nothing had to be changed.': 'Nic nie trzeba było zmieniać.',
  'No way in the code is seen from the steps before to this one.': 'Mapa nie widzi w kodzie drogi z poprzednich kroków do tego.',
  'Both begin at {0}': 'Oba zaczynają się w {0}',
  'Called in {0}': 'Wywołane w {0}',
  'The way in the code: {0}': 'Droga w kodzie: {0}',
  'The code does not show this.': 'Kod tego nie pokazuje.',
  'Open the code: {0}': 'Otwórz kod: {0}',
  'What holds': 'Co obowiązuje',
  'When it does not work': 'Gdy się nie uda',
  'Then': 'Potem',
  'the person': 'człowiek',
  'the program': 'program',
  'something outside': 'coś z zewnątrz',
  'Ways into the program that no use case speaks of': 'Wejścia do programu, o których nie mówi żaden przypadek',
  'Describe them too': 'Opisz też te',
  'The map does not show this place.': 'Mapa nie pokazuje tego miejsca.',
  'Back to: {0}': 'Wróć do: {0}',
  'Reading: {0}': 'Czyta: {0}',
  'Writing: {0}': 'Pisze: {0}',
  'Reading the code and thinking about who uses this…': 'Czyta kod i zastanawia się, kto z tego korzysta…',
  'Who does it': 'Kto to robi',
  'What does this program do for people?': 'Co ten program robi dla ludzi?',
  'A model reads the code and describes it from the side of the people who use it: who comes, what for, what happens step by step and what is not allowed. Each step leads into the code that carries it out.': 'Model czyta kod i opisuje go od strony ludzi, którzy z niego korzystają: kto przychodzi, po co, co dzieje się krok po kroku i czego nie wolno. Z każdego kroku wchodzisz prosto w kod, który go wykonuje.',
  'What should it know? e.g. customers are called guests': 'Co ma wiedzieć? Np. klient to u nas gość',
  'Describe it': 'Opisz',
  'It takes a minute or two and uses your plan.': 'Trwa to minutę lub dwie i korzysta z Twojego planu.',
  'Not in the code: {0}': 'Nie ma w kodzie: {0}',
  'The code does not show these sentences. It may have changed since they were written.': 'Kod nie potwierdza tych zdań. Mógł się zmienić, odkąd powstały.',
  'Change it with words': 'Zmień słowami',
  'What should be different?': 'Co ma być inaczej?',
  'e.g. Join the two cases about payments. Refunds are missing.': 'np. Połącz dwa przypadki o płatnościach. Brakuje zwrotów.',
  'Compare with the code again': 'Porównaj z kodem od nowa',
  'Write it anew': 'Napisz od nowa',
  'Back to the one before': 'Wróć do poprzedniej wersji',
  'What always holds': 'Co obowiązuje zawsze',
  'The model gets these words every time. Empty means: it decides by itself.': 'Model dostaje te słowa za każdym razem. Puste pole znaczy: decyduje sam.',
  'e.g. Customers are called guests. Leave out the screens of the administrators.': 'np. Klientów nazywaj gośćmi. Pomiń ekrany administratorów.',
  '{0} in {1}. Sentences about the code: {2}. Proved by a line: {3}, by a place: {4}, not found: {5}.': '{0}, {1}. Zdań o kodzie: {2}. Potwierdza je linia: {3}, miejsce: {4}, nie znaleziono: {5}.',
  'What people do with it': 'Co ludzie z tym robią',
  // the left side
  'Project': 'Projekt', 'Beside this one': 'Obok tego projektu', 'Another folder…': 'Inny folder…', 'Path to the folder, then Enter': 'Ścieżka do folderu i Enter', 'Default project': 'Domyślny projekt',
  'archlens opens this project first.': 'archlens otworzy najpierw ten projekt.', 'No project is the default one now.': 'Żaden projekt nie jest teraz domyślny.', 'The project could not be opened: {0}': 'Nie udało się otworzyć projektu: {0}',
  'Changes and code': 'Zmiany i kod', 'Comparing': 'Porównuję', 'unsaved changes': 'niezapisane zmiany', 'staged changes': 'zmiany w staged', 'this branch with the main one': 'gałąź z główną', 'a pull request': 'pull request',
  'two commits': 'dwa commity', 'the project only, no changes': 'sam projekt, bez zmian', 'Number of the pull request': 'Numer pull requesta', 'The main one, or another': 'Główna albo wpisz inną',
  'From: a commit or a branch': 'Od: commit albo gałąź', 'To (empty: files on disk)': 'Do (puste: pliki na dysku)', 'Live, refreshed {0}': 'Na żywo, odświeżono {0}', 'Read at {0}': 'Odczytano {0}', 'Read it again': 'Odczytaj jeszcze raz',
  'The map still shows the previous comparison.': 'Mapa pokazuje nadal poprzednie porównanie.', 'The map could not be read.': 'Nie udało się odczytać mapy.', 'Saved {0}': 'Zapisano {0}', 'List': 'Lista', 'Changes': 'Zmiany', 'Code': 'Kod',
  'Conversations in Lector': 'Rozmowy w Lectorze', 'Settings': 'Ustawienia', 'Version': 'Wersja', 'It is in Settings.': 'Przycisk jest w Ustawieniach.', 'Open on GitHub': 'Otwórz na GitHubie', 'Nothing changed here.': 'Tu nic się nie zmieniło.',
  'The map shows the project as it is. To see a change, choose above what to compare.': 'Mapa pokazuje projekt taki, jaki jest. Żeby zobaczyć zmianę, wybierz wyżej, co porównać.', 'This file shows the project as it is, without a change.': 'Ten plik pokazuje projekt taki, jaki jest, bez zmiany.',
  'Affected by the change': 'Dotknięte zmianą', 'Worth checking': 'Warto sprawdzić', 'Parts of the change': 'Części tej zmiany', 'better on its own': 'lepiej osobno', 'does not fit the goal': 'nie pasuje do celu', 'Files': 'Pliki', 'and {0} more': 'i jeszcze {0}',
  'Filter the list': 'Filtruj listę', 'About the module': 'O tym module',
  // the header
  'Face': 'Widok mapy', 'Map': 'Mapa', 'Flow': 'Przepływ', 'Ideas': 'Myśli', 'The thoughts about this code, and what joins them (M)': 'Myśli o tym kodzie i to, co je łączy (M)', 'What changed': 'Co się zmieniło', 'Drawings': 'Rysunki', 'Ready views': 'Gotowe widoki',
  'What does this change do, and why is it needed?': 'Co robi ta zmiana i po co jest?', 'Which place here is the riskiest, and why?': 'Które miejsce jest tu najbardziej ryzykowne i dlaczego?',
  'What is the life of the most important object here?': 'Jak wygląda życie najważniejszego obiektu w tym kodzie?', 'What joins "{0}" and "{1}"? Where does one meet the other, and what do we learn when we look at both at once?': 'Co łączy „{0}” i „{1}”? Gdzie jedno spotyka drugie i czego dowiadujemy się, patrząc na oba naraz?', 'the riskiest place here': 'najbardziej ryzykowne miejsce', 'Highlight': 'Podświetl', 'Search': 'Szukaj', 'Search (/)': 'Szukaj (/)', 'A type, a function or a file': 'Typ, funkcja albo plik', 'Nothing has that name.': 'Nic się tak nie nazywa.', 'file': 'plik', 'Say the name': 'Powiedz nazwę',
  'View': 'Widok', 'Change': 'Zmiana', 'What changed and what stands next to it': 'Zmienione miejsca i ich sąsiedzi', 'Nothing changed in this comparison': 'W tym porównaniu nic się nie zmieniło', 'Reading': 'Czytanie', 'Whole cards, nothing steps back': 'Pełne karty, nic nie przygasa',
  'Whole project': 'Cały projekt', 'All modules, names only': 'Wszystkie moduły, same nazwy', 'Notes and rules on the map': 'Uwagi i reguły na mapie', 'Test modules': 'Moduły testów', 'Arrows and layout': 'Rodzaje strzałek i układ',
  'Mark what the change affects': 'Zaznacz, czego dotyka zmiana', 'Unchanged code that uses something that changed': 'Kod bez zmian, który używa czegoś zmienionego', 'Small data types': 'Małe typy danych', 'Direction': 'Kierunek', 'To the right': 'W prawo', 'Down': 'W dół',
  'Open all modules': 'Otwórz wszystkie moduły', 'Close all': 'Zamknij wszystkie', 'Keys': 'Klawisze', 'search': 'szukaj', 'fit': 'dopasuj', 'change or reading': 'zmiana albo czytanie', 'notes': 'uwagi', 'ask': 'zapytaj', 'close': 'zamknij',
  'Steps from the start': 'Kroków od początku', 'Who calls it': 'Kto to wywołuje', 'Follow the messages': 'Podążaj za wiadomościami', 'Calls outside this project': 'Wywołania poza projektem',
  // the map
  'Arranging the map…': 'Układam mapę…', 'The project is still being read. The answer comes right after that.': 'Jeszcze czytam projekt. Odpowiedź pojawi się zaraz potem.', 'Reading the code…': 'Czytam kod…', 'Fetching the pull request and reading the code…': 'Pobieram pull request i czytam kod…', 'This could not be read: {0}': 'Nie udało się tego odczytać: {0}', 'The map could not be arranged: {0}': 'Nie udało się ułożyć mapy: {0}',
  'The files changed, the map is up to date.': 'Pliki się zmieniły, mapa jest aktualna.', 'There is no map here: open this page through archlens serve, or open an exported file.': 'Nie ma tu mapy: otwórz tę stronę przez archlens serve albo otwórz zapisany plik.',
  'Zoom in': 'Powiększ', 'Zoom out': 'Pomniejsz', 'Fit to the window (F)': 'Dopasuj do okna (F)', 'Close': 'Zamknij', 'Back': 'Wstecz', 'Details': 'Szczegóły', '(root of the repository)': '(główny folder repozytorium)',
  'double-click opens the module': 'podwójne kliknięcie otwiera moduł', 'double-click closes the module': 'podwójne kliknięcie zamyka moduł', 'Engraving: {0}': 'Rycina: {0}', 'Click to ask about this connection': 'Kliknij, żeby zapytać o to połączenie',
  'added': 'nowe', 'modified': 'zmienione', 'removed': 'usunięte', 'impacted': 'dotknięte', 'moved': 'przeniesione', 'inherits': 'dziedziczy', 'implements': 'realizuje', 'calls': 'wywołuje', 'message': 'wiadomość', 'uses': 'używa', 'outside': 'poza projektem',
  'From {0}': 'Od {0}', 'Pick a function on the map or in the list, or double-click it. You will see here what it calls, which messages it sends and who receives them.': 'Wybierz funkcję na mapie albo na liście, możesz też kliknąć ją dwa razy. Zobaczysz tutaj, co wywołuje, jakie wiadomości wysyła i kto je odbiera.',
  // levels: from the system to the code
  'System': 'System', 'Parts': 'Części', 'The parts of the project and what they send each other': 'Z jakich części składa się projekt i co sobie przekazują', 'The classes of a part': 'Klasy, z których zbudowana jest część', 'What a class can do': 'Co potrafi każda klasa', 'The lines that say the most': 'Najważniejsze linie kodu', 'How close': 'Jak blisko', 'Where you are': 'Gdzie jesteś', 'Open this part': 'Otwórz tę część', 'the rest': 'pozostałe', 'Only the strongest links are drawn. Point at a part to see all of its links.': 'Widać tylko najmocniejsze powiązania. Wskaż część, a zobaczysz wszystkie jej powiązania.', '{0} of {1} types': '{0} z {1} typów',
  'Checks that the rest works.': 'Sprawdza, czy reszta działa.', 'The messages that the parts send each other.': 'Wiadomości, które części wysyłają do siebie.', 'shows people {0}': 'pokazuje ludziom {0}', 'takes requests through {0}': 'przyjmuje zapytania przez {0}', 'reacts to {0}': 'reaguje na {0}', 'announces {0}': 'ogłasza {0}', 'reads and stores data': 'czyta i zapisuje dane', 'and': 'i', 'Its main notions: {0}.': 'Najważniejsze pojęcia: {0}.', 'Inside: {0}.': 'W środku: {0}.', 'Changed: {0}': 'Zmienione: {0}', 'messages': 'wiadomości', 'requests': 'zapytania', 'uses its code ({0})': 'korzysta z jego kodu ({0})',
  // scenes: what moves through the code
  'Show': 'Pokaż',  'What do you want to see?': 'Co chcesz zobaczyć?', 'What do you want to see? For example: {0}': 'Co chcesz zobaczyć? Na przykład: {0}', 'I can show it like this': 'Mogę to pokazać tak', 'Perhaps one of these': 'Może chodzi o jedno z tych', 'I did not find in this code: {0}.': 'Nie ma w tym kodzie: {0}.', 'Enter answers it here, in short.': 'Enter: krótka odpowiedź od razu tutaj.', 'Enter copies the question with its code for Lector.': 'Enter skopiuje pytanie z kodem dla Lectora.',
  'Read as': 'Szukałem słów', 'I meant something else': 'Chodziło mi o coś innego', 'Look at it another way': 'Spójrz inaczej', 'Only in {0}': 'Tylko w {0}', 'show everywhere': 'pokaż wszędzie', 'Only what changed': 'Tylko to, co się zmieniło', 'Previous': 'Wstecz', 'As a diagram': 'Jako schemat', 'Other things people can do here': 'Co jeszcze można tu zrobić', 'See it whole': 'Zobacz w całości', 'any state': 'każdy stan', 'This file does not carry that picture. Open the project with archlens to see it.': 'W tym pliku nie ma tego obrazu. Otwórz projekt w archlens, żeby go zobaczyć.',
  // the details
  'The source is not here.': 'Nie ma tu kodu źródłowego.', 'unchanged lines: {0}': 'linie bez zmian: {0}', 'Copy the path': 'Kopiuj ścieżkę', 'Copied: {0}': 'Skopiowano: {0}', 'namespace': 'przestrzeń nazw', 'moved from {0}': 'przeniesione z {0}', 'the declaration changed': 'zmieniona deklaracja', 'the signature changed': 'zmieniona sygnatura',
  'calls changed code': 'wywołuje zmieniony kod', 'Based on': 'Oparte na', 'Implemented by': 'Realizują to', 'Extended by': 'Rozszerzają to', 'Addresses ({0})': 'Adresy ({0})', 'Listens to messages': 'Słucha wiadomości', 'Sends messages': 'Wysyła wiadomości',
  'Uses': 'Używa', 'Uses ({0})': 'Używa ({0})', 'Used by': 'Używają tego', 'Used by ({0})': 'Używają tego ({0})', 'Contents ({0})': 'Zawartość ({0})', 'open all': 'otwórz wszystko', 'close all': 'zamknij', 'Hide the code': 'Ukryj kod', 'Whole change': 'Cała zmiana', 'Whole code': 'Cały kod',
  'Flow from here': 'Przepływ stąd', 'Show on the map': 'Pokaż na mapie', 'Read the notes in the order of their numbers. They follow the calls in the code.': 'Czytaj uwagi w kolejności numerów. Idą za wywołaniami w kodzie.', 'sent by: {0}, received by: {1}': 'wysyła: {0}, odbiera: {1}', 'nothing inside': 'nic w środku', 'listens to {0}': 'słucha {0}', 'uses {0}': 'używa {0}',
  'code': 'kod', 'change': 'zmiana', 'after': 'po', 'before': 'przed', 'address': 'adres', 'sends': 'wysyła', 'called by': 'wywoływane przez', 'calls outside this project: {0}': 'wywołania poza projektem: {0}', 'tests': 'testy', 'Changed ({0})': 'Zmienione ({0})', 'Open the module': 'Otwórz moduł', 'Close the module': 'Zamknij moduł',
  // notes and the story
  'new behaviour': 'nowe działanie', 'flow': 'przebieg', 'clean-up': 'porządki', 'watch out': 'uwaga', 'info': 'informacja', 'then': 'potem', 'Before': 'Przed', 'After': 'Po', 'Why': 'Dlaczego', 'Opens the code': 'Otwiera kod', 'order of steps': 'kolejność kroków',
  'This is a list of what changed, not an explanation yet. Ask below, or run /explain-changes in Claude Code.': 'To lista zmian, jeszcze nie wyjaśnienie. Zapytaj niżej albo użyj /explain-changes w Claude Code.', 'The code changed after these notes were written, so they may be out of date.': 'Kod zmienił się po napisaniu tych uwag, więc mogą być nieaktualne.',
  'Tell it': 'Opowiedz', 'Stop': 'Zatrzymaj', 'Next': 'Dalej', 'All at once': 'Wszystko naraz', 'Step {0} of {1}.': 'Krok {0} z {1}.', 'Next: {0}': 'Dalej: {0}', 'You stopped at: {0}': 'Ostatnio: {0}',
  // the question
  'Ask about the place you picked': 'Zapytaj o zaznaczone miejsce', 'Ask about the whole change': 'Zapytaj o całą zmianę', 'Ask about this project': 'Zapytaj o ten projekt', 'Say the question': 'Powiedz pytanie', 'Draw on the map': 'Narysuj na mapie', 'Stop drawing': 'Przerwij rysowanie', 
  'Noted, from now on I explain like this.': 'Zapamiętane, od teraz tak tłumaczę.', 'Undo': 'Cofnij', 'Always keep in mind': 'O czym zawsze pamiętać', 'e.g. Examples in Python': 'np. Przykłady w Pythonie',
  'Explain': 'Wytłumacz', 'explain': 'wytłumacz', 'Explanation': 'Wyjaśnienie', 'Take this to Lector': 'Przekaż do Lectora', 'Show it on the map': 'Pokaż na mapie', 'Reading the code for the point…': 'Czytam kod i szukam sedna…', 'The whole matter, step by step, on the map': 'Cały temat krok po kroku na mapie', 'Copied.': 'Skopiowane.',
  'Copy for Lector': 'Kopiuj dla Lectora', 'Remove': 'Usuń', 'Remove {0} from the question': 'Usuń {0} z pytania', 'The whole change': 'Cała zmiana', 'Pick a place first: click a card, a function or an arrow.': 'Najpierw zaznacz miejsce: kliknij kartę, funkcję albo strzałkę.',
  'What does this change do, and how do its parts work together?': 'Co robi ta zmiana i jak jej części działają razem?', 'What does this project do, and what are its main parts?': 'Co robi ten projekt i jakie ma główne części?', 'What does {0} do here, and what depends on it?': 'Co robi tutaj {0} i co od tego zależy?',
  'How does this project work, from the beginning to the end?': 'Jak działa ten projekt, od początku do końca?',
  'Explain this change: what it does and how its parts work together.': 'Wytłumacz tę zmianę: co robi i jak jej części działają razem.', 'Explain what this does and how it connects with the rest.': 'Wytłumacz, co to robi i jak łączy się z resztą.', 'Copied. Paste it into Lector, in New.': 'Skopiowano. Wklej to w Lectorze, w Nowe.',
  'It could not be saved: {0}. It is copied instead.': 'Nie udało się zapisać: {0}. Pytanie jest w schowku.', 'Sending to Lector…': 'Wysyłam do Lectora…', 'Lector has it. The explanation is starting in its tab.': 'Lector już to ma. Wyjaśnienie zaczyna się w jego karcie.', 'Lector has it. The explanation is starting there.': 'Lector już to ma. Wyjaśnienie zaczyna się tam.',
  'It waits in Lector.': 'Czeka w Lectorze.', 'Open Lector': 'Otwórz Lectora', 'It waits for Lector: open the Lector app, or run /to-lector in Claude Code. It is also copied: you can paste it into Lector, in New.': 'Pytanie czeka na Lectora: otwórz jego aplikację albo użyj /to-lector w Claude Code. Jest też w schowku, możesz je wkleić w Lectorze, w Nowe.',
  'Lector is not beside archlens on this computer.': 'Na tym komputerze nie ma Lectora obok archlensa.', 'The browser did not let a new tab open.': 'Przeglądarka nie pozwoliła otworzyć nowej karty.', 'Speaking works in Chrome and Edge.': 'Mówienie działa w Chrome i Edge.', 'The microphone: {0}': 'Mikrofon: {0}',
  'Lector did not start. Run it in a terminal to see why: python lector/serve.py': 'Lector się nie uruchomił. Uruchom go w terminalu, żeby zobaczyć dlaczego: python lector/serve.py',
  // the settings
  'The program': 'Program', 'The lists, the bars, the settings and the details, here and in Lector.': 'Listy, paski, ustawienia i szczegóły, tutaj i w Lectorze.', 'As the system': 'Jak w systemie', 'Light': 'Jasny', 'Dark': 'Ciemny', 'The map, its drawings and the explanations.': 'Mapa, rysunki na niej i wyjaśnienia.',
  'Language': 'Język', 'Look': 'Wygląd', 'Night': 'Nocny', 'AR glasses': 'Okulary AR', 'porcelana': 'Porcelana', 'tusze': 'Tusze', 'Whose plan': 'Z czyjego planu', 'Same as the conversation': 'Tak jak rozmowa', 'Claude explains the map. If only Cursor is connected, Cursor does.': 'Mapę wyjaśnia Claude. Jeśli połączony jest tylko Cursor, robi to Cursor.',
  'Claude explains everything.': 'Wszystko wyjaśnia Claude.', 'Cursor explains everything.': 'Wszystko wyjaśnia Cursor.', 'Quality': 'Jakość', 'Faster': 'Szybciej', 'Choose for me': 'Dobierz sam', 'More precise': 'Dokładniej', 'Cursor answers with its own model: {0}.': 'Cursor odpowiada swoim modelem: {0}.',
  'Drawings come sooner and are simpler.': 'Rysunki powstają szybciej i są prostsze.', 'The model fits the question: a stronger one draws the map, a quick one answers short questions in Lector.': 'Model pasuje do pytania: mocniejszy rysuje na mapie, a szybki odpowiada w Lectorze na krótkie pytania.', 'The strongest model every time. It takes longer.': 'Zawsze najmocniejszy model. Trwa to dłużej.',
  'Accounts': 'Konta', 'connected': 'połączony', 'not connected': 'niepołączony', 'checking': 'sprawdzam', 'Connect {0}': 'Połącz: {0}', '{0} is connected.': '{0} jest połączony.', 'Connect {0} first, then ask again.': 'Najpierw połącz konto {0}, a potem zapytaj jeszcze raz.',
  'A short answer': 'Krótka odpowiedź', 'Words only': 'Sam tekst', 'Diagrams': 'Schematy', 'Pictures of the matter': 'Rysunki na temat', '"Show me" drawn from nothing': '„Pokaż” rysowane od zera', 'The model invents the picture for this very matter, looks at it and puts it right. It takes a minute or two. Off: from the ready forms, as before.': 'Model wymyśla obraz pod tę jedną sprawę, ogląda go i poprawia. Trwa to minutę albo dwie. Wyłączone: z gotowych form, jak dotąd.', 'They are drawn by themselves beside an answer. Each one costs as much as a short question.': 'Powstają same obok odpowiedzi. Każdy kosztuje tyle, co krótkie pytanie.',
  'Words, and beside them what shows it best: a picture drawn for it, or something to move.': 'Tekst, a obok to, co pokaże go najlepiej: rysunek na temat albo coś do poruszenia.', 'Words, code and tables. The quickest.': 'Same słowa, kod i tabele. Najszybciej.', 'One sentence and a ready-made diagram, with an example at once.': 'Jedno zdanie i gotowy schemat, a przykład od razu obok.',
  'These settings are shared with Lector.': 'Te ustawienia są wspólne z Lectorem.', 'All settings in Lector': 'Wszystkie ustawienia w Lectorze', 'The setting could not be saved: {0}': 'Nie udało się zapisać ustawienia: {0}', 'Open the sign-in page': 'Otwórz stronę logowania', 'Paste the code from the browser': 'Wklej kod z przeglądarki', 'Send code': 'Wyślij kod',
  'The sign-in did not start.': 'Logowanie się nie zaczęło.', 'Checking the sign-in.': 'Sprawdzam logowanie.', 'Finish signing in in the browser.': 'Dokończ logowanie w przeglądarce.', "Installing Claude's command-line program.": 'Instaluję program Claude do terminala.', "Installing Cursor's command-line program.": 'Instaluję program Cursor do terminala.',
  "A window with Cursor's sign-in opened. Finish in the browser; the window closes by itself.": 'Otworzyło się okno logowania do Cursora. Dokończ w przeglądarce, okno zamknie się samo.',
  'Claude is not signed in. Use Sign in to Claude.': 'Claude nie jest połączony. Połącz go w Ustawieniach.', 'Cursor is not signed in. Use Sign in to Cursor.': 'Cursor nie jest połączony. Połącz go w Ustawieniach.', 'Claude Code is not installed. Use Sign in to Claude.': 'Claude Code nie jest zainstalowany. Połącz go w Ustawieniach.', 'Cursor is not installed. Use Sign in to Cursor.': 'Cursor nie jest zainstalowany. Połącz go w Ustawieniach.',
};
/* what the server says in English about the change, the rules and git. Each sentence is told by its shape, and what stands in it stays */
const SAID = [
  [/^The change starts at (.+)\.$/, 'The change starts at {0}.', 'Zmiana zaczyna się w {0}.'], [/^(\S+) calls (\S+)\.$/, '{0} calls {1}.', '{0} wywołuje {1}.'], [/^(\S+) publishes (\S+), and (\S+) handles it\.$/, '{0} publishes {1}, and {2} handles it.', '{0} wysyła {1}, a odbiera to {2}.'],
  [/^Also changed$/, 'Also changed', 'Zmieniło się też'], [/^Also changed: (.+) and (\d+) more\.$/, 'Also changed: {0} and {1} more.', 'Zmieniło się też: {0} i jeszcze {1}.'], [/^Also changed: (.+)\.$/, 'Also changed: {0}.', 'Zmieniło się też: {0}.'],
  [/^This place was not in the previous version\.$/, 'It was not here.', 'Tego miejsca nie było.'], [/^This place is new\.$/, 'The place is new.', 'To miejsce jest nowe.'], [/^This place was in the previous version\.$/, 'The place was here.', 'To miejsce istniało.'], [/^This place is gone\.$/, 'The place is gone.', 'Tego miejsca już nie ma.'],
  [/^This place already existed\.$/, 'The place was here.', 'To miejsce istniało.'], [/^The code of this place changed\.$/, 'Its code changed.', 'Jego kod się zmienił.'], [/^These places were not part of the entry path\.$/, 'They do not belong to the steps above.', 'Nie należą do kroków powyżej.'], [/^They changed in the same change\.$/, 'They changed together with the rest.', 'Zmieniły się razem z resztą.'],
  [/^(\S+) is published but no consumer handles it\.?$/, '{0} is sent, but nobody receives it.', 'Wiadomość {0} jest wysyłana, ale nikt jej nie odbiera.'], [/^(\S+) consumes a message but is never registered \((.+)\)\.?$/, '{0} should receive a message, but it is not registered ({1}).', '{0} ma odbierać wiadomość, ale nie jest zarejestrowany ({1}).'],
  [/^(\S+) consumes (\S+), but nothing in the head publishes \S+?\.?$/, '{0} waits for {1}, but nothing sends it.', '{0} czeka na {1}, ale nic tego nie wysyła.'], [/^(\S+) is registered as a consumer but does not declare a consumed message\.?$/, '{0} is registered as a receiver, but does not say of which message.', '{0} jest zarejestrowany jako odbiorca, ale nie mówi, jakiej wiadomości.'],
  [/^(\S+) publishes or sends before SaveChanges, and no transactional outbox is configured\.?$/, '{0} sends a message before SaveChanges, and there is no transactional outbox.', '{0} wysyła wiadomość przed SaveChanges, a nie ma transakcyjnego outboxa.'], [/^(\S+) is stored in a DbSet and changed, but the change has no migration\.?$/, '{0} is stored in the database and changed, but there is no migration.', '{0} jest zapisywane w bazie i zmieniło się, ale nie ma migracji.'],
  [/^New endpoint (.+) does not use the authorization its sibling endpoints use\.?$/, 'The new address {0} skips the authorization that its neighbours have.', 'Nowy adres {0} pomija autoryzację, którą mają sąsiednie.'], [/^(\S+) was removed or renamed, but the head still calls it\.?$/, '{0} was removed or renamed, but something still calls it.', '{0} usunięto albo zmieniono jego nazwę, ale coś go nadal wywołuje.'],
  [/^(\S+) still calls (\S+) with (\d+) argument\(s\); the signature now has (\d+)\.?$/, '{0} still calls {1} with {2} arguments, and it takes {3} now.', '{0} nadal wywołuje {1} z liczbą argumentów {2}, a teraz potrzeba {3}.'], [/^(\S+) switches on (\S+) but does not handle (.+?)\.?$/, '{0} chooses by {1}, but leaves out {2}.', '{0} rozróżnia przypadki {1}, ale pomija {2}.'],
  [/^The frontend calls (\S+) (\S+), but the backend does not define that route\.?$/, 'The page calls {0} {1}, but the server has no such address.', 'Strona wywołuje {0} {1}, ale serwer nie ma takiego adresu.'], [/^(\S+) (\S+) was removed, but the frontend still calls it\.?$/, '{0} {1} was removed, but the page still calls it.', 'Adres {0} {1} usunięto, ale strona nadal go wywołuje.'],
  [/^(\S+) sets a status without checking the current status(?: \(new status: (.+)\))?\.?$/, '{0} sets a status without checking the current one. {1}', '{0} ustawia status bez sprawdzenia obecnego. {1}'], [/^Confirm this \w+ finding by reading the evidence line\.$/, 'Read the line and see whether this is so.', 'Przeczytaj tę linię i sprawdź, czy tak jest.'],
  [/^git rev-parse --verify (\S+?)(?:\^\{commit\})?: /, 'There is no such commit or branch: {0}', 'Nie ma takiego commita ani gałęzi: {0}'], [/^git diff .*(?:unknown revision|bad revision)[^']*'([^']+)'/s, 'There is no such commit or branch: {0}', 'Nie ma takiego commita ani gałęzi: {0}'], [/^no default branch found/, 'This repository has no main branch. Type the other one.', 'To repozytorium nie ma głównej gałęzi. Wpisz drugą gałąź.'],
  [/^There is no such folder on this computer: (.*)$/s, 'There is no such folder on this computer: {0}', 'Na tym komputerze nie ma takiego folderu: {0}'], [/^There is no git repository in this folder: (.*)$/s, 'There is no git repository in this folder: {0}', 'W tym folderze nie ma repozytorium gita: {0}'],
  [/^An older Lector is running on port (\d+)\. .*$/, 'An older Lector is running on port {0}. Close it and start it again: python lector/serve.py', 'Na porcie {0} działa starszy Lector. Zamknij go i uruchom jeszcze raz: python lector/serve.py'],
  [/^(?:Failed to fetch|Load failed|network ?error.*|The network connection was lost\.?)$/i, 'archlens does not answer. Is it still running?', 'archlens nie odpowiada. Czy program jeszcze działa?'],
  [/^Claude Code did not get to the tools of the map\.$/, 'Claude Code did not get to the tools of the map, so it draws from what the map knows.', 'Claude Code nie dostał się do narzędzi mapy, więc rysuje z tego, co mapa już wie.'],
  [/^The agent finished without a drawing\.$/, 'The agent finished without a drawing.', 'Agent skończył bez rysunku.'], [/^Claude Code is not installed\..*$/, 'Claude Code is not installed.', 'Claude Code nie jest zainstalowany.'], [/^(Claude|Cursor) returned an empty answer\.$/, '{0} returned an empty answer.', '{0} nie zwrócił odpowiedzi.'],
  [/^(Claude|Cursor) returned an error\.$/, '{0} returned an error.', '{0} zwrócił błąd.'], [/^Claude is not signed in\..*$/, 'Claude is not signed in.', 'Claude nie jest połączony.'], [/^Could not (?:ask|reach|start) (Claude Code|Claude|Cursor): (.*)$/s, '{0} does not answer: {1}', '{0} nie odpowiada: {1}'],
  [/^Usage limit reached\. It starts again (.+)\.$/, 'Usage limit reached. It starts again {0}.', 'Plan doszedł do limitu. Ruszy znowu: {0}.'], [/^Usage limit reached\. Try again in a while\.$/, 'Usage limit reached. Try again in a while.', 'Plan doszedł do limitu. Spróbuj za jakiś czas.'], [/^This is too long for the model\. .*$/, 'This is too long for the model. Ask about a smaller part.', 'To za długie dla modelu. Zapytaj o mniejszy fragment.'], [/^The model has too much to do right now\. .*$/, 'The model has too much to do right now. Try again in a minute.', 'Model ma teraz za dużo pracy. Spróbuj za minutę.'], [/^The model could not be reached\. .*$/, 'The model could not be reached. Check the internet connection.', 'Nie ma połączenia z modelem. Sprawdź internet.'], [/^(Claude Code|Cursor CLI) exited with (-?\d+)\.$/, '{0} stopped with the code {1} and did not say why.', '{0} zakończył się kodem {1} i nie powiedział dlaczego.'], [/^Cursor is not signed in\..*$/, 'Cursor is not signed in.', 'Cursor nie jest połączony.'],
  [/^uncommitted changes$/, 'Unsaved changes', 'Niezapisane zmiany'], [/^staged changes$/, 'Staged changes', 'Zmiany w staged'],
];
const COUNT = { en: { change: ['change', 'changes'], type: ['type', 'types'], step: ['step', 'steps'], ctor: ['constructor', 'constructors'], method: ['method', 'methods'], function: ['function', 'functions'], field: ['field', 'fields'], property: ['property', 'properties'], event: ['event', 'events'], enum: ['value', 'values'], endpoint: ['address', 'addresses'], case: ['use case', 'use cases'], area: ['area', 'areas'], component: ['component', 'components'], operator: ['operator', 'operators'], indexer: ['indexer', 'indexers'], main: ['start of the program', 'starts of the program'], screen: ['screen', 'screens'], 'way in': ['way in', 'ways in'], message: ['message', 'messages'], request: ['request', 'requests'], time: ['time', 'times'] },
  pl: { change: ['zmiana', 'zmiany', 'zmian'], case: ['przypadek użycia', 'przypadki użycia', 'przypadków użycia'], area: ['obszar', 'obszary', 'obszarów'], type: ['typ', 'typy', 'typów'], step: ['krok', 'kroki', 'kroków'], ctor: ['konstruktor', 'konstruktory', 'konstruktorów'], method: ['metoda', 'metody', 'metod'], function: ['funkcja', 'funkcje', 'funkcji'], field: ['pole', 'pola', 'pól'], property: ['właściwość', 'właściwości', 'właściwości'], event: ['zdarzenie', 'zdarzenia', 'zdarzeń'], enum: ['wartość', 'wartości', 'wartości'], endpoint: ['adres', 'adresy', 'adresów'], component: ['komponent', 'komponenty', 'komponentów'], operator: ['operator', 'operatory', 'operatorów'], indexer: ['indekser', 'indeksery', 'indekserów'], main: ['start programu', 'starty programu', 'startów programu'], screen: ['ekran', 'ekrany', 'ekranów'], 'way in': ['wejście', 'wejścia', 'wejść'], message: ['wiadomość', 'wiadomości', 'wiadomości'], request: ['zapytanie', 'zapytania', 'zapytań'], time: ['raz', 'razy', 'razy'] } };
const EMBED = /[?&]embed=1/.test(location.search), known = l => l === 'pl' || l === 'en', told = [];
let lang = (navigator.language || 'en').slice(0, 2);
try { lang = localStorage.getItem('archlens.lang') || lang; } catch (_) { /* no storage */ }
if (EMBED) lang = (/[?&]lang=(\w\w)/.exec(location.search) || [])[1] || lang; // the page around it chooses
if (!known(lang)) lang = 'en';
document.documentElement.lang = lang;

function tr(text, ...a) {
  const own = lang === 'pl' && Object.hasOwn(PL, text) ? PL[text] : text;
  return own.replace(/\{(\d)\}/g, (_, i) => a[i] ?? '');
}
/* a sentence of the server in the language of the page; one that is not known stays as it came */
function said(text) {
  text = String(text || '');
  if (Object.hasOwn(PL, text)) return tr(text);
  for (const [shape, en, pl] of SAID) { const m = shape.exec(text); if (m) return (lang === 'pl' ? pl : en).replace(/\{(\d)\}/g, (_, i) => m[+i + 1] ?? '').trim(); }
  return text;
}
function count(n, word) {
  const f = COUNT[lang][word] || [word, word, word], d = n % 10, h = n % 100;
  return `${n} ${lang === 'en' ? f[n === 1 ? 0 : 1] : n === 1 ? f[0] : d > 1 && d < 5 && (h < 12 || h > 14) ? f[1] : f[2]}`;
}
function fill(root) {
  const each = (name, f) => { for (const e of [root, ...root.querySelectorAll(`[data-${name}]`)]) if (e.dataset && e.dataset[name]) f(e, tr(e.dataset[name])); };
  each('t', (e, text) => { e.textContent = text; });
  each('ph', (e, text) => { e.placeholder = text; if (!e.dataset.tip) e.setAttribute('aria-label', text); });
  each('tip', (e, text) => { e.setAttribute('aria-label', text); if (e.matches('button')) e.title = text; });
}
/* resolves when everything that listens has said its words again */
function set(l) {
  if (!known(l) || l === lang) return Promise.resolve();
  lang = l;
  if (!EMBED) try { localStorage.setItem('archlens.lang', l); } catch (_) { /* no storage */ }
  return Promise.all(told.map(f => f()));
}
return { tr, said, count, fill, set, changed: f => told.push(f), get lang() { return lang; }, has: text => Object.hasOwn(PL, text) };
})();
