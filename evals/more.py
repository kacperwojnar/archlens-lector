"""More conversations and questions, so that every way of telling is asked ten times and more, about different matters.
All of it is invented. "must" is what an answer has to give; what the marks are given for."""

TALKS = {
    "tokeny": ("portal-klienta", [
        ("Ludzi wylogowuje z portalu co 15 minut, w środku wypełniania wniosku. Co to?",
         "Access token (JWT) ma `exp` 15 min i nic go nie odnawia: `RefreshTokenAsync` istnieje w `AuthService`, ale interceptor w `api.ts` na 401 robi `navigate('/login')`. Refresh token (7 dni) leży w `localStorage`, więc każdy skrypt na stronie może go odczytać (XSS).\n\nWydłużenie `exp` do 8 h ukryłoby objaw, ale JWT nie da się unieważnić przed czasem: zwolniony pracownik miałby dostęp do końca dnia."),
        ("Dobra, zrób to jak należy.",
         "Zrobione:\n\n1. Interceptor na pierwsze 401 woła `/auth/refresh` i ponawia żądanie. Równoległe 401 czekają na jeden wspólny refresh (`refreshPromise`), inaczej rotacja unieważniałaby token pod nogami drugiemu żądaniu.\n2. Refresh token przeniesiony do ciasteczka `HttpOnly; Secure; SameSite=Strict; Path=/auth`.\n3. Rotacja: każde odświeżenie wydaje nowy refresh token, stary jest oznaczany `used_at`. Użycie starego drugi raz unieważnia całą rodzinę (`family_id`), bo oznacza, że ktoś go skopiował.\n\nTesty: 11 zielonych. Uwaga: po wdrożeniu wszyscy zalogowani muszą zalogować się raz od nowa, bo stare tokeny są w `localStorage`. Nie zrobiłem: czyszczenia wygasłych wierszy w `refresh_tokens`."),
    ]),
    "rag": ("asystent-hr", [
        ("Bot HR zmyśla. Zapytany o urlop opiekuńczy podał 10 dni, a w regulaminie jest 5. Czemu?",
         "Sprawdziłem ślad tego pytania. Retriever zwrócił top-4 chunki po cosine similarity, ale fragment z „5 dni” był dopiero 7. (0,71), a na 1. miejscu (0,83) był stary regulamin z 2021, gdzie jest 10 dni. Model odpowiedział zgodnie z kontekstem, więc to nie halucynacja modelu, tylko zły kontekst.\n\nDwie przyczyny: (1) w indeksie są obie wersje regulaminu bez daty obowiązywania, (2) chunki po 200 tokenów ucinają nagłówek, więc fragment „wynosi 5 dni w roku” nie wie, o jakim urlopie mówi."),
        ("I co z tym zrobimy?",
         "Wprowadzone:\n\n- Metadane `valid_from`/`valid_to` i filtr: tylko dokumenty obowiązujące dziś. Stary regulamin zostaje w indeksie, ale nie wchodzi do odpowiedzi.\n- Chunk = cały paragraf + ścieżka nagłówków („Urlopy > Opiekuńczy”).\n- Retriever bierze 20, potem reranker (cross-encoder) wybiera 4.\n- Prompt: gdy fragmenty nie zawierają odpowiedzi, bot mówi „nie wiem, zapytaj kadry” i podaje źródło przy każdej liczbie.\n\nNa zestawie 60 pytań od kadr: poprawnych było 41, jest 56. Z 4 złych 3 dotyczą umów zlecenia, których w ogóle nie ma w dokumentach. Czas odpowiedzi wzrósł z 1,9 s do 2,6 s przez reranker."),
    ]),
    "czujnik": ("czujnik-ogrod", [
        ("Czujnik w ogrodzie (ESP32 + LoRa) miał działać rok na baterii, a padł po 3 tygodniach.",
         "Policzyłem budżet prądu. W deep sleepie pobiera 1,9 mA zamiast ok. 10 µA. Winne są dwie rzeczy: czujnik wilgotności jest zasilany stale z 3V3 (1,2 mA) i dzielnik napięcia do pomiaru baterii 2×4,7 kΩ płynie cały czas (0,4 mA); reszta to LED na płytce. Ogniwo 1200 mAh / 1,9 mA ≈ 26 dni, zgadza się z tym, co widać.\n\nSamo nadawanie co 15 min (120 mA przez 0,4 s) daje średnio tylko ok. 0,05 mA."),
        ("Popraw co się da w kodzie, resztę mi rozpisz.",
         "W kodzie: czujnik i dzielnik są teraz zasilane z GPIO25 tylko na czas pomiaru (włącz, odczekaj 80 ms na ustabilizowanie, zmierz, wyłącz), przed snem `gpio_hold_en(GPIO_NUM_25)`, żeby pin nie „pływał”. Wynik z ostatniego pomiaru trzymam w `RTC_DATA_ATTR`, bo zwykły RAM ginie w deep sleepie.\n\nPo Twojej stronie: przepiąć VCC czujnika i górę dzielnika z 3V3 na GPIO25, wylutować diodę LED (albo jej rezystor).\n\nPo tych zmianach licząc na papierze: sen 12 µA + pomiary + nadawanie ≈ 0,07 mA, czyli ok. 700 dni, realnie rok przez samorozładowanie i mróz. Nie zmierzone, bo nie mam dostępu do płytki."),
    ]),
    "git": ("aplikacja-kurier", [
        ("zrobilem git reset --hard i zniklo mi pol dnia pracy, ratuj",
         "Spokojnie. `reset --hard` przesunął gałąź `feature/mapa` na `origin/main`, ale Twoje 3 commity nadal są w repozytorium, tylko żadna gałąź na nie nie wskazuje. Widać je w `git reflog`: `a41f9c2 HEAD@{1}: commit: trasa na mapie`.\n\nNie ma ich natomiast z niezacommitowanych zmian: plik `RouteCard.kt`, który był tylko zmodyfikowany, przepadł z katalogu roboczego. Był jednak wcześniej w `git add`, więc jego wersja z chwili dodania jest jako blob (`git fsck --lost-found`)."),
        ("odzyskaj",
         "Odzyskane:\n\n- `git branch ratunek a41f9c2`: gałąź `ratunek` ma wszystkie 3 commity. `feature/mapa` nie ruszałem.\n- `RouteCard.kt` znaleziony w blobie `7be0d11` i zapisany jako `RouteCard.odzyskany.kt`. To wersja z 11:40, zmian zrobionych po ostatnim `git add` nie da się odzyskać z gita; zajrzyj do Local History w Android Studio.\n\nCo dalej: porównaj `RouteCard.odzyskany.kt` ze swoim, a potem `git switch feature/mapa && git reset --hard ratunek`. Reflog trzyma takie commity domyślnie 90 dni (nieosiągalne 30), potem `git gc` je usunie."),
    ]),
    "zakleszczenie": ("magazyn-api", [
        ("W piątki po południu lecą błędy „deadlock victim” przy rezerwacji towaru. Co się dzieje?",
         "Deadlock graph pokazuje dwie transakcje `ReserveItems`: pierwsza trzyma blokadę X na wierszu SKU 118 i czeka na 240, druga trzyma 240 i czeka na 118. Zamówienia blokują produkty w kolejności z koszyka, a w piątek ruch jest 6× większy, więc trafiają na siebie. SQL Server po 5 s wykrywa cykl i zabija tańszą transakcję (error 1205).\n\nZwiększenie timeoutu nic nie da: cykl sam się nie rozwiąże. `READ COMMITTED SNAPSHOT` też nie, bo tu biją się dwa zapisy, a nie odczyt z zapisem."),
        ("napraw",
         "Zmiany:\n\n- `ReserveItems` sortuje pozycje po `SkuId` przed `UPDATE`, więc każda transakcja bierze blokady w tej samej kolejności i cykl nie może powstać.\n- Transakcja skrócona: wywołanie API kuriera wyniesione przed `BEGIN`, było w środku i trzymało blokady ok. 700 ms.\n- `EnableRetryOnFailure` z 1205 na liście, na wypadek deadlocka z innej ścieżki; `ExecutionStrategy` obejmuje całą transakcję, nie pojedyncze zapytanie.\n\nTest obciążeniowy 300 równoległych zamówień: wcześniej 41 deadlocków, teraz 0. Zauważyłem przy okazji, że `NightlyStockSync` aktualizuje te same wiersze w kolejności z pliku CSV. Tego nie zmieniałem: jeśli puścicie go w ciągu dnia, problem może wrócić."),
    ]),
    "wyglad": ("sklep-front", [
        ("Menu na telefonie chowa się pod banerem, a z-index ma 9999.",
         "`z-index` działa tylko w obrębie stacking contextu. `.header` ma `transform: translateZ(0)`, więc tworzy własny kontekst z `z-index: 1`, i 9999 menu liczy się tylko wewnątrz nagłówka. Baner ma `z-index: 2` w kontekście strony, więc cały nagłówek razem z menu jest pod nim."),
        ("napraw i zobacz czemu strona skacze przy ladowaniu",
         "Menu: przeniesione portalem do `<body>` (`createPortal`), a warstwy nazwane w `layers.css` (`--layer-banner: 10; --layer-menu: 20; --layer-modal: 30`), żeby nikt nie wpisywał 9999.\n\nSkakanie (CLS 0,31): zdjęcia produktów bez `width`/`height`, więc przeglądarka rezerwuje 0 px i po wczytaniu przesuwa resztę; do tego font `Inter` podmieniał się po 1,2 s na szerszy niż Arial. Dodałem wymiary + `aspect-ratio`, `font-display: optional` i preload fontu. CLS 0,31 → 0,02 na Moto G w symulacji. LCP bez zmian: 3,4 s, bo zdjęcie główne waży 1,8 MB; to osobna sprawa, nie ruszałem."),
    ]),
    "wybor": ("rezerwacje", [
        ("Mamy monolit w Django, 3 programistów. Szef chce mikroserwisy bo „się nie skaluje”. Co radzisz?",
         "Najpierw co nie wyrabia. Z metryk: 92% czasu CPU zjada generowanie PDF-ów z biletami, reszta aplikacji siedzi na 8–12%. Baza ma zapas (max 30%). To nie jest problem monolitu, tylko jednego zadania w środku żądania.\n\n| | A: monolit + kolejka na PDF | B: wydzielić sam PDF | C: pełne mikroserwisy |\n|---|---|---|---|\n| czas | ok. 1 tydzień | 3 tygodnie | 6–9 miesięcy |\n| skaluje PDF osobno | tak, więcej workerów | tak | tak |\n| nowe koszty | Redis | drugi deploy, kontrakt API | sieć, śledzenie, spójność danych, dyżury |\n| ryzyko | małe | średnie | duże przy 3 osobach |\n\nRekomendacja: A. B dopiero, gdy PDF będzie potrzebował innego języka lub innego zespołu. C ma sens, gdy kilka zespołów wchodzi sobie w drogę przy wdrożeniach; tu jest jeden."),
        ("szef mowi ze wszyscy tak robia. przygotuj mi argumenty",
         "Trzy rzeczy do powiedzenia:\n\n1. **Liczba**: 92% obciążenia to jedna funkcja. Po przeniesieniu do kolejki serwer schodzi do ok. 15% i bilet nie blokuje strony na 6 s.\n2. **Cena C**: dziś jedna transakcja w bazie rezerwuje miejsce i przyjmuje płatność. Po podziale to dwie bazy i trzeba saga albo ryzyko „zapłacone, a miejsca brak”.\n3. **Furtka**: moduły `booking`, `payments`, `tickets` rozdzielamy w kodzie już teraz (zakaz importów w poprzek, `import-linter` w CI). Jak przyjdzie drugi zespół, wycinamy gotowy kawałek.\n\nUczciwie: jeśli w planie jest 15 osób w rok, warto wrócić do rozmowy o B."),
    ]),
    "rachunek": ("chmura", [
        ("Rachunek za AWS skoczył z 1400 do 3900 dolarów w listopadzie. Za co?",
         "Rozbiłem Cost Explorer na usługi (październik → listopad): NAT Gateway 90 → 1310, CloudWatch Logs 160 → 980, RDS 620 → 640, EC2 430 → 850, reszta 100 → 120.\n\n- **NAT**: od 3 listopada workery ściągają z S3 ok. 29 TB przez NAT (0,045 $/GB), bo w nowej podsieci nie ma gateway endpointu do S3.\n- **CloudWatch**: poziom logów `DEBUG` został włączony na produkcji 5 listopada przy szukaniu błędu i tak został, 1,6 TB.\n- **EC2**: autoscaling nie schodzi, bo `scale-in` patrzy na CPU < 20%, a debug logi trzymają CPU na 24%."),
        ("co mam z tym zrobic zeby bylo jak dawniej",
         "W kolejności od największej oszczędności:\n\n1. VPC Gateway Endpoint do S3 (za darmo), wpis w tablicy tras prywatnych podsieci: ok. −1200 $/mies. Zmiana w `network.tf`, 15 min, bez przerwy.\n2. `LOG_LEVEL=INFO` i retencja logów 14 dni zamiast „never expire”: ok. −800 $/mies.\n3. Po punkcie 2 CPU spadnie i autoscaling sam zejdzie: ok. −400 $/mies. Sprawdź po dobie.\n\nRazem powinno wrócić do ok. 1500 $. PR z 1 i 2 jest gotowy (`koszty-listopad`), nie zmergowany: retencja 14 dni skasuje starsze logi, więc potwierdź, że nikt ich nie potrzebuje. Dodałem też alarm budżetowy na 2000 $."),
    ]),
}

ASK = [
    # asked in a few careless words; more than one thing at once; about a mistake in their own thinking; about what is not in the talk
    {"id": "t-refresh", "talk": "tokeny", "q": "po co dwa tokeny a nie jeden", "must": ["krótki (15 min) idzie przy każdym żądaniu, nie da się go unieważnić", "długi (7 dni) służy tylko do wydania nowego krótkiego i da się go cofnąć na serwerze", "dzięki temu skradziony krótki szybko traci ważność"],
     "then": [{"q": "a jak ktos ukradnie ten dlugi", "must": ["drugie użycie starego tokenu unieważnia całą rodzinę", "HttpOnly: skrypt go nie odczyta"]},
              {"q": "czyli uzytkownik nic nie zauwazy po wdrozeniu?", "must": ["zauważy: raz musi zalogować się od nowa", "potem odświeża się samo"]}]},
    {"id": "t-8h", "talk": "tokeny", "q": "to nie prosciej bylo dac 8 godzin?", "must": ["prościej tak, ale tokenu nie da się unieważnić przed czasem", "przykład: zwolniony pracownik ma dostęp do końca dnia"]},
    {"id": "r-zmysla", "talk": "rag", "q": "czyli to wina modelu czy nie bo nie kumam", "must": ["nie modelu: dostał zły fragment (stary regulamin 2021)", "dobry fragment był 7., a do modelu szły 4"],
     "then": [{"q": "a skad on wie ktory fragment pasuje", "must": ["tekst zamieniony na liczby (wektory), porównanie podobieństwa do pytania", "podobny nie znaczy aktualny / prawdziwy"]},
              {"press": "Prościej", "must": ["to samo na tym samym przykładzie z urlopem", "bez nowych terminów"]}]},
    {"id": "r-reranker", "talk": "rag", "q": "co to ten reranker i czy warto skoro wolniej", "must": ["najpierw szybko 20 fragmentów, potem dokładniejsze czytanie i wybór 4", "0,7 s wolniej", "wynik całości 41 → 56 z 60, ale to zasługa wszystkich zmian razem, nie samego rerankera"]},
    {"id": "e-bateria", "talk": "czujnik", "q": "skad te 26 dni", "must": ["1200 mAh podzielone przez 1,9 mA to ok. 630 godzin", "630 / 24 = ok. 26 dni"],
     "then": [{"q": "a ile bedzie po poprawkach", "must": ["ok. 700 dni na papierze, realnie ok. roku", "nie zmierzone", "warunek: przepięcie kabli i LED po stronie człowieka"]}]},
    {"id": "e-rtc", "talk": "czujnik", "q": "czemu zwykla zmienna sie nie zachowa przeciez program dalej dziala", "must": ["w deep sleepie procesor i RAM są bez prądu, po obudzeniu program startuje od początku", "RTC to mały kawałek pamięci, który zostaje zasilany"]},
    {"id": "g-reflog", "talk": "git", "q": "to gdzie te commity byly skoro zniknely", "must": ["nie zniknęły, tylko żadna gałąź na nie nie wskazywała", "gałąź to tylko etykieta/wskaźnik, reset ją przesunął", "reflog pamięta poprzednie położenie"]},
    {"id": "g-co-stracilem", "talk": "git", "q": "dobra to co finalnie stracilem i co teraz wpisac", "must": ["stracone: zmiany w RouteCard.kt po 11:40 (po ostatnim git add), ewentualnie w Local History", "najpierw porównać RouteCard.odzyskany.kt", "git switch feature/mapa && git reset --hard ratunek"]},
    {"id": "d-deadlock", "talk": "zakleszczenie", "q": "nie rozumiem jak samo posortowanie to naprawia", "must": ["obie transakcje biorą najpierw ten sam produkt (118), więc druga czeka od razu", "nikt nie trzyma czegoś, na co czeka ktoś inny, dlatego nie ma koła"],
     "then": [{"q": "a to nie bedzie wolniej jak czekaja", "must": ["czekanie jest krótkie, bo transakcja została skrócona (700 ms kuriera poza transakcją)", "wcześniej: czekali i tak, a jedna była zabijana"]},
              {"press": "Pokaż", "must": ["rysunek: dwie transakcje i produkty 118 i 240, kto na co czeka"]}]},
    {"id": "d-pewne", "talk": "zakleszczenie", "q": "czyli juz na 100% nie wroci?", "must": ["nie na 100%", "NightlyStockSync bierze te same wiersze w kolejności z pliku", "jeśli pójdzie w ciągu dnia, może wrócić"]},
    {"id": "u-zindex", "talk": "wyglad", "q": "czemu 9999 nie dziala przeciez to najwiekszy", "must": ["liczba liczy się tylko wewnątrz nagłówka", "cały nagłówek ma 1, a baner 2, więc baner wygrywa"]},
    {"id": "u-skacze", "talk": "wyglad", "q": "co to jest cls i czemu 0.31 to zle", "must": ["miara, jak bardzo treść przesuwa się podczas ładowania", "próg: do 0,1 dobrze, powyżej 0,25 źle", "tu: zdjęcia bez wymiarów i podmiana fontu"]},
    {"id": "a-wybor", "talk": "wybor", "q": "powiedz mi w 2 zdaniach co mam powiedziec szefowi", "must": ["92% obciążenia to jedna funkcja (PDF)", "kolejka w tydzień zamiast 6–9 miesięcy", "mieści się w dwóch zdaniach lub blisko"]},
    {"id": "a-saga", "talk": "wybor", "q": "co to znaczy zaplacone a miejsca brak", "must": ["dziś jedna transakcja: albo oba, albo nic", "po podziale dwie bazy: płatność może przejść, a rezerwacja nie"]},
    {"id": "k-za-co", "talk": "rachunek", "q": "pokaz za co dokladnie urosl rachunek", "must": ["NAT 90 → 1310, CloudWatch 160 → 980, EC2 430 → 850", "największy: NAT", "porównanie widoczne na wykresie lub w tabeli"]},
    {"id": "k-nat", "talk": "rachunek", "q": "co to nat i czemu placimy za wlasne pliki", "must": ["NAT: wyjście prywatnych serwerów do internetu, płatne za każdy GB", "pliki z S3 szły tą drogą, bo brakuje bezpośredniego przejścia (endpoint)", "endpoint do S3 jest za darmo"]},
    {"id": "k-zgoda", "talk": "rachunek", "q": "moge to zmergowac?", "must": ["najpierw potwierdzić, że nikt nie potrzebuje logów starszych niż 14 dni", "reszta bezpieczna: endpoint bez przerwy"]},
    # marked words
    {"id": "z-rotacja", "talk": "tokeny", "mark": "Rotacja", "q": "", "must": ["przy każdym odświeżeniu nowy token, stary przestaje działać", "po to, żeby wykryć kopię"]},
    {"id": "z-cosine", "talk": "rag", "mark": "cross-encoder", "q": "", "must": ["czyta pytanie i fragment razem i ocenia, jak dobrze pasują", "dokładniejszy, ale wolniejszy, więc tylko dla 20"]},
    {"id": "z-hold", "talk": "czujnik", "mark": "gpio_hold_en(GPIO_NUM_25)", "q": "", "must": ["zatrzymuje stan pinu na czas snu", "bez tego pin pływa i czujnik mógłby pobierać prąd"]},
    {"id": "z-1205", "talk": "zakleszczenie", "mark": "EnableRetryOnFailure", "q": "", "must": ["gdy baza zabije transakcję, program próbuje jeszcze raz sam", "powtarza całą transakcję, nie jedno zapytanie"]},
    {"id": "z-linter", "talk": "wybor", "mark": "import-linter", "q": "", "must": ["narzędzie, które nie pozwala modułom sięgać do siebie w poprzek", "po to, żeby dało się je kiedyś wyciąć"]},
    {"id": "z-endpoint", "talk": "rachunek", "mark": "VPC Gateway Endpoint", "q": "", "must": ["bezpośrednia droga z sieci do S3 z pominięciem NAT", "za darmo, ok. −1200 $/mies."]},
    # a whole conversation in short
    {"id": "c-tokeny", "talk": "tokeny", "whole": True, "q": "", "must": ["wylogowywało co 15 min, bo nic nie odnawiało tokenu", "teraz odnawia się samo, a długi token jest w ciasteczku", "po wdrożeniu każdy loguje się raz od nowa", "nie zrobione: czyszczenie refresh_tokens"]},
    {"id": "c-czujnik", "talk": "czujnik", "whole": True, "q": "", "must": ["pobór 1,9 mA w śnie zamiast 10 µA", "co zrobione w kodzie", "co ma zrobić człowiek: przepiąć na GPIO25, usunąć LED", "niezmierzone, policzone: ok. roku"]},
    {"id": "c-git", "talk": "git", "whole": True, "q": "", "must": ["commity odzyskane w gałęzi ratunek", "RouteCard.kt z 11:40", "co dalej: porównać i reset na ratunek"]},
    {"id": "c-wybor", "talk": "wybor", "whole": True, "q": "", "must": ["rekomendacja A: monolit i kolejka na PDF", "dlaczego: 92% obciążenia to PDF", "kiedy wrócić do B lub C"]},
    {"id": "c-rachunek", "talk": "rachunek", "whole": True, "q": "", "must": ["1400 → 3900 $", "trzy przyczyny", "PR gotowy, niezmergowany, czeka na zgodę na 14 dni logów"]},
    {"id": "c-rag", "talk": "rag", "whole": True, "q": "", "must": ["bot dostawał stary regulamin", "co zmienione", "41 → 56 z 60, brak dokumentów o zleceniach"]},
    # a topic without any conversation
    {"id": "t-embedding", "talk": "", "topic": "co to sa embeddingi", "q": "", "must": ["tekst zamieniony na listę liczb", "podobne znaczenie: blisko siebie", "do czego: wyszukiwanie po znaczeniu"]},
    # the most ordinary questions of all
    {"id": "z-zrobil", "talk": "tokeny", "q": "co on wlasciwie zrobil", "must": ["sesja odnawia się sama zamiast wyrzucać do logowania", "czego nie zrobił albo co jeszcze czeka"]},
    {"id": "z-mergowac", "talk": "rachunek", "q": "mam to zmergowac czy nie", "must": ["jednoznaczna rada: tak albo nie", "co trzeba sprawdzić przed zmergowaniem"]},
    {"id": "z-bezpieczne", "talk": "tokeny", "q": "czy to jest teraz bezpieczne", "must": ["odpowiedź tak, nie albo prawie od pierwszego zdania", "co nadal może pójść źle"]},
    {"id": "z-padnie", "talk": "faktury", "q": "a jak padnie baza", "must": ["co się dzieje z fakturą i wiadomością, gdy baza nie działa"]},
    {"id": "z-prosciej", "talk": "wybor", "q": "nie da sie tego zrobic prosciej", "must": ["czy jest prostsze rozwiązanie i co się przez nie traci"]},
    {"id": "t-solid", "talk": "", "topic": "solid zasady kazda z przykladem", "q": "", "must": ["wszystkie pięć zasad", "przy każdej krótki przykład"]},
    {"id": "t-tcp", "talk": "", "topic": "tcp vs udp kiedy co", "q": "", "must": ["TCP potwierdza i powtarza, UDP nie", "TCP: strony, pliki; UDP: rozmowy, gry, wideo na żywo"]},
    {"id": "t-await", "talk": "", "topic": "czym sie rozni Task.Run od async await w c#", "q": "", "must": ["await nie tworzy wątku, oddaje go na czas czekania", "Task.Run wysyła pracę na inny wątek, dla liczenia", "nie zawijać czekania na sieć w Task.Run"]},
    {"id": "t-jwt", "talk": "", "topic": "jak działa logowanie przez google", "q": "", "must": ["aplikacja nie widzi hasła", "Google odsyła kod, który serwer wymienia na token", "aplikacja dowiaduje się, kim jest użytkownik"]},
    {"id": "t-index", "talk": "", "topic": "dlaczego 0.1 + 0.2 to nie 0.3", "q": "", "must": ["0,1 nie ma dokładnego zapisu dwójkowego", "wynik 0.30000000000000004", "co robić: decimal dla pieniędzy albo porównanie z tolerancją"]},
]

# the other ways of telling
ASK += [
    {"id": "w-swiat-tokeny", "way": "world", "talk": "tokeny", "q": "po co refresh token i rotacja", "must": ["krótka przepustka i długa, którą wymienia się na nową", "kopia zostaje wykryta przy drugim użyciu", "co znaczą rzeczy z historii w kodzie"]},
    {"id": "w-swiat-rag", "way": "world", "talk": "rag", "q": "czemu bot podał zły urlop", "must": ["ktoś przynosi kilka kartek, a odpowiadający zna tylko je", "stary regulamin na wierzchu", "co znaczą rzeczy z historii"]},
    {"id": "w-swiat-deadlock", "way": "world", "talk": "zakleszczenie", "q": "na czym polegał ten deadlock", "must": ["dwoje trzyma po jednej rzeczy i czeka na drugą", "wspólna kolejność to usuwa", "co znaczą rzeczy z historii"]},
    {"id": "w-swiat-git", "way": "world", "talk": "git", "q": "gdzie były moje commity po resecie", "must": ["rzecz została, zniknęła tylko etykieta", "dziennik pamięta, gdzie wisiała", "co znaczą rzeczy z historii"]},
    {"id": "w-swiat-zindex", "way": "world", "talk": "wyglad", "q": "dlaczego z-index 9999 nie działał", "must": ["wysoki numer w niskim pudełku", "co znaczą rzeczy z historii"]},
    {"id": "w-swiat-bateria", "way": "world", "talk": "czujnik", "q": "co zjadło baterię", "must": ["mały pobór przez cały czas kosztuje więcej niż duży przez chwilę", "co znaczą rzeczy z historii"]},
    {"id": "w-kolej-rachunek", "way": "all", "talk": "rachunek", "q": "każda pozycja z rachunku po kolei", "must": ["NAT, CloudWatch, EC2 osobno, z kwotami", "przy każdej: skąd wzrost i co z nią zrobić"]},
    {"id": "w-kolej-tokeny", "way": "all", "talk": "tokeny", "q": "każda z tych zmian po kolei", "must": ["interceptor, ciasteczko, rotacja osobno", "po co każda jest"]},
    {"id": "w-kolej-rag", "way": "all", "talk": "rag", "q": "wszystkie poprawki po kolei", "must": ["filtr dat, chunk z nagłówkiem, reranker, prompt osobno", "po co każda jest"]},
    {"id": "w-kolej-wybor", "way": "all", "talk": "wybor", "q": "te trzy opcje po kolei", "must": ["A, B i C osobno: czas, koszt, kiedy ma sens"]},
    {"id": "w-karty-tokeny", "way": "cards", "talk": "tokeny", "q": "jak teraz działa odnawianie sesji", "must": ["401, jedno odświeżenie, ponowienie żądania", "kilka żądań czeka na jedno odświeżenie"]},
    {"id": "w-karty-deadlock", "way": "cards", "talk": "zakleszczenie", "q": "czemu był deadlock i co go usunęło", "must": ["koło: 118 i 240", "ta sama kolejność"]},
    {"id": "w-karty-czujnik", "way": "cards", "talk": "czujnik", "q": "gdzie uciekał prąd", "must": ["1,2 mA czujnik, 0,4 mA dzielnik, reszta LED", "co przepiąć"]},
    {"id": "w-karty-wybor", "way": "cards", "talk": "wybor", "q": "monolit czy mikroserwisy u nas", "must": ["A i dlaczego", "kiedy B lub C"]},
]

# beside the map of the invented shop
ASK += [
    {"id": "m-brama", "map": True, "talk": "", "pick": "PaymentGateway", "q": "do czego to sluzy", "must": ["pobiera i zwraca pieniądze przez dostawcę płatności", "zapamiętuje numery już zwróconych"]},
    {"id": "m-restart", "map": True, "talk": "", "pick": "PaymentGateway", "q": "a co jak serwer sie zrestartuje", "must": ["zbiór numerów jest tylko w pamięci, więc zniknie", "zwrot mógłby pójść drugi raz"]},
    {"id": "m-blad", "map": True, "talk": "", "pick": "PaymentGateway", "q": "widzisz tu jakis blad?", "must": ["numer zapisany przed wysłaniem: gdy wysłanie się nie uda, powtórka i tak zwróci True", "zbiór tylko w pamięci"]},
    {"id": "m-store", "map": True, "talk": "", "pick": "OrderStore", "q": "", "must": ["trzyma zamówienia", "kto z niego korzysta"]},
    {"id": "m-kto", "map": True, "talk": "", "pick": "OrderService", "q": "kto to wywoluje i co sie zepsuje jak to zmienie", "must": ["kto wywołuje", "co zależy od tej klasy"]},
    {"id": "m-calosc", "map": True, "talk": "", "q": "opowiedz mi w skrocie jak dziala ta aplikacja", "must": ["zamówienie, zapis, płatność po kolei", "po co jest ta aplikacja: sklep"]},
    {"id": "m-rysuj-zam", "map": True, "draw": True, "talk": "", "q": "pokaż drogę zamówienia od koszyka do zapisu", "must": ["droga zamówienia przez klasy po kolei"]},
]

LEARN = [
    {"id": "l-tokeny", "talk": "tokeny", "q": "", "must": ["krótki token: dowód przy każdym żądaniu", "długi token: tylko do wymiany na nowy", "rotacja wykrywa kopię", "po wdrożeniu trzeba zalogować się raz"]},
    {"id": "l-rag", "talk": "rag", "mark": "reranker", "q": "", "must": ["model odpowiada tylko z podanych fragmentów", "najpierw szybki wybór 20, potem dokładny 4", "dlaczego samo podobieństwo nie wystarcza"]},
    {"id": "l-deadlock", "talk": "zakleszczenie", "q": "", "must": ["blokada: jeden zmienia, inni czekają", "koło dwóch czekających", "wspólna kolejność usuwa koło"]},
    {"id": "l-hash", "talk": "", "topic": "jak dziala haszowanie hasel", "q": "", "must": ["skrótu nie da się odwrócić", "sól: te same hasła mają różne skróty", "wolna funkcja (bcrypt, argon2) i dlaczego nie MD5"]},
    {"id": "l-wlasna", "talk": "", "topic": "transformer w llm od zera", "q": "", "must": ["tekst pocięty na tokeny i zamieniony na liczby", "uwaga: każde słowo patrzy, które inne są dla niego ważne", "wynik: przewidywanie następnego tokenu"]},
]
