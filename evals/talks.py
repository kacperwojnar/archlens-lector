"""Invented conversations, as dense as an agent really writes, and what somebody would ask about them.

A question: id, which conversation, what is typed ("" presses "Wytłumacz to" under the last message), and `must`: the facts without
which nobody could say that they have got an answer. `then`: what they type next, below that answer, each with its own facts."""

TALKS = {
    # many matters in one conversation: some done, some waiting for somebody, one put off in the middle
    "dlugi": ("sklep-api", [
        ("Zwroty czasem idą dwa razy, klienci dostali podwójne pieniądze. Zobacz co się dzieje.", "Znalazłem przyczynę: `RefundService.refund` nie sprawdza, czy zwrot o tym numerze już poszedł, a panel ponawia żądanie po 10 s bez odpowiedzi. W logach z listopada są 3 takie przypadki, razem 412,50 zł. Proponuję klucz idempotencji `refund_id` z unikalnym indeksem w tabeli `refunds`."),
        ("ok rób", "Dodane: kolumna `refund_id` z indeksem UNIQUE i sprawdzenie przed wysłaniem do operatora płatności. Drugie żądanie z tym samym numerem dostaje wynik pierwszego. Testy: 9 nowych, wszystkie zielone."),
        ("a co z tymi 3 klientami co dostali podwojnie", "Przygotowałem zapytanie `sql/podwojne_zwroty.sql`, które ich wypisuje. Sam nic nie ściągałem z kont: to decyzja dla Was, czy prosić o oddanie 412,50 zł, czy spisać na straty."),
        ("spytam szefa. dalej: lista zamowien w panelu otwiera sie wieki", "Lista ładowała po jednym zapytaniu na każdego klienta (N+1): 201 zapytań na 200 zamówień, 4,8 s. Zmieniłem na jedno zapytanie z JOIN. Teraz 2 zapytania i 180 ms lokalnie. Na produkcji nie mierzyłem."),
        ("super. stary endpoint /v1/orders mozna juz wywalic?", "Nie teraz. Korzysta z niego jeszcze aplikacja mobilna w wersji 2.3 i starszych, w logach ma 14% ruchu. Ustaliliśmy, że `/v1/orders` zostaje do końca stycznia, a w odpowiedzi jest nagłówek `Deprecation`. Dopisałem to do `CHANGELOG.md`."),
        ("eksport do csv dla ksiegowosci jeszcze", "Zrobiłem szkielet w `OrdersCsvExport`, ale zatrzymałem się: nie wiem, czy księgowość chce kwoty netto czy brutto i jaki separator. Bez tego eksport nie jest skończony i nie jest podpięty w panelu."),
        ("zapytam ich, na razie zostaw. maile z potwierdzeniem ida z opoznieniem", "Maile szły w tym samym wątku co zamówienie, a serwer SMTP odpowiada do 6 s. Przeniosłem wysyłkę do kolejki `mail` z 3 próbami. Zamówienie zapisuje się od razu, mail wychodzi po 1–2 s. Worker trzeba uruchomić na serwerze: `php artisan queue:work --queue=mail`, bez niego maile nie wyjdą wcale."),
        ("a jak worker padnie", "Maile zostaną w tabeli `jobs` i wyjdą po restarcie workera. Dodałem alert, gdy w kolejce czeka ponad 50 wiadomości. Restart workera powinien pilnować supervisor, plik jest w `deploy/mail-worker.conf`, nie instalowałem go."),
        ("dobra commituj wszystko", "Zrobione, 4 commity na gałęzi `poprawki-grudzien`: zwroty, lista zamówień, `/v1/orders` z nagłówkiem, maile w kolejce. Eksport CSV zostawiłem poza commitem, w stashu. Wypchnięte, PR nieotwarty. Przed wdrożeniem: migracja `2026_12_10_add_refund_id` i uruchomienie workera."),
    ]),
    "faktury": ("faktury-api", [
        ("Klienci zgłaszają, że czasem dostają dwie faktury za jedno zamówienie. Znajdź przyczynę.",
         "Przejrzałem `InvoiceService` i konsumenta `OrderPaidConsumer`. Broker (RabbitMQ) gwarantuje dostarczenie at-least-once, a konsument nie jest idempotentny: gdy ack nie dotrze przed upływem `consumer_timeout`, wiadomość `OrderPaid` jest redeliverowana i `CreateInvoiceAsync` wykonuje się drugi raz. W logach z 12 marca widać 37 takich redelivery, wszystkie przy generowaniu PDF-a trwającym ponad 30 s.\n\nDodatkowo publikacja `InvoiceCreated` idzie bezpośrednio do brokera po `SaveChangesAsync`, więc przy awarii pomiędzy nimi faktura jest w bazie, a zdarzenie nie wychodzi (dual write)."),
        ("Napraw to porządnie, nie na szybko.",
         "Zrobione, w trzech częściach:\n\n1. **Inbox** – tabela `inbox_messages (message_id PK, consumer, processed_at)`. `OrderPaidConsumer` w tej samej transakcji wstawia `message_id` i tworzy fakturę. Przy redelivery insert łamie klucz główny, więc handler kończy się no-opem i ackuje.\n2. **Transactional outbox** – `InvoiceCreated` nie jest już publikowane wprost. Trafia do `outbox_messages` w tej samej transakcji co faktura, a `OutboxDispatcher` (BackgroundService, co 2 s, `FOR UPDATE SKIP LOCKED`, batch 50) wysyła i oznacza `sent_at`. To nadal at-least-once: padnięcie po publish, a przed `sent_at`, da duplikat, który łapie inbox po stronie odbiorcy.\n3. **PDF poza handlerem** – generowanie przeniesione do osobnej kolejki `invoice-pdf`, handler schodzi z ~34 s do ~80 ms.\n\nTesty: 14 zielonych, w tym `Redelivery_creates_one_invoice` i `Crash_after_commit_still_publishes`. Migracja `20260312_AddInboxOutbox` nie jest jeszcze uruchomiona na stagingu. Do decyzji: retencja `outbox_messages` (proponuję 7 dni) i czy `NotificationService` też ma dostać inbox, bo dziś przy duplikacie wyśle drugiego maila."),
    ]),
    "panel": ("panel-admina", [
        ("Tabela zamówień w panelu miga i leci milion requestów do /api/orders. Co jest?",
         "Pętla renderowania w `OrdersTable.tsx`. `useEffect` ma w zależnościach `filters`, a `filters` to obiekt tworzony inline w rodzicu (`<OrdersTable filters={{ status, page }} />`), więc przy każdym renderze ma nową referencję. Efekt odpala fetch, `setOrders` robi re-render rodzica przez `onLoaded`, powstaje nowy `filters` i tak w kółko. W Network widać ~40 req/s.\n\nSamo wyrzucenie `filters` z tablicy zależności naprawi pętlę, ale da stale closure: efekt zamknie się na pierwszych filtrach i zmiana statusu nic nie pobierze."),
        ("To popraw.",
         "Poprawione:\n\n- `OrdersPage.tsx`: `const filters = useMemo(() => ({ status, page }), [status, page])`, referencja zmienia się tylko razem z wartościami.\n- `OrdersTable.tsx`: `onLoaded` owinięte w `useCallback`, a fetch dostał `AbortController`, żeby wolniejsza odpowiedź na stare filtry nie nadpisała nowszej (race condition).\n- Dodałem regułę `react-hooks/exhaustive-deps` jako `error`; wyszły jeszcze 3 miejsca, nie ruszałem ich: `UserMenu.tsx:41`, `useDebounce.ts:12`, `ReportView.tsx:88`.\n\nPo zmianie: 1 request na zmianę filtra. Testów e2e nie odpalałem, bo lokalnie nie wstaje backend."),
    ]),
    "raport": ("hurtownia", [
        ("Raport miesięczny liczy się 48 sekund. Da się coś z tym zrobić?",
         "`EXPLAIN (ANALYZE, BUFFERS)` pokazuje Seq Scan na `order_items` (18,4 mln wierszy, 41 s z 48 s), bo `idx_order_items_created` jest po samym `created_at`, a zapytanie filtruje po `tenant_id` i zakresie dat. Planner szacuje, że miesiąc to 22% tabeli, więc index scan mu się nie opłaca.\n\nPropozycja: indeks złożony `(tenant_id, created_at) INCLUDE (amount, vat_rate)`. Równość na pierwszej kolumnie, zakres na drugiej; INCLUDE da Index Only Scan bez wchodzenia w heap. Na kopii bazy: 48 s → 0,9 s. Koszt: ~1,1 GB dysku i wolniejszy INSERT o ok. 6%.\n\nAlternatywa to widok zmaterializowany odświeżany co noc: raport w 30 ms, ale dane do 24 h stare."),
        ("Ok, to zrób ten indeks.",
         "Migracja gotowa: `CREATE INDEX CONCURRENTLY idx_items_tenant_created ...` w `V42__report_index.sql`, z `executeInTransaction=false`, bo CONCURRENTLY nie działa w transakcji. Na produkcji potrwa ok. 6–8 min i nie zablokuje zapisów. Jeśli przerwie się w połowie, zostanie indeks `INVALID`, który trzeba usunąć przez `DROP INDEX CONCURRENTLY` i puścić jeszcze raz.\n\nPo wdrożeniu odpal `VACUUM ANALYZE order_items`, inaczej visibility map jest nieaktualna i Index Only Scan i tak będzie zaglądał do heapa. Starego `idx_order_items_created` nie usuwałem: korzysta z niego jeszcze `cleanup_job`."),
    ]),
    "deploy": ("sklep-infra", [
        ("Po każdym wdrożeniu przez minutę leci 502. Czemu?",
         "Nginx dostaje `connect() failed (111: Connection refused)` od upstreamu. Przy rolling update Kubernetes kieruje ruch do nowego poda, gdy tylko kontener wystartuje, bo Deployment nie ma `readinessProbe`. Aplikacja wstaje ~45 s (migracje + rozgrzewka cache), więc przez ten czas port 8080 nie słucha.\n\nJest też drugi koniec: stary pod dostaje SIGTERM i ginie od razu, a kube-proxy jeszcze przez 1–3 s kieruje do niego połączenia."),
        ("Napraw oba.",
         "Zmiany w `deploy/api.yaml`:\n\n```yaml\nreadinessProbe:\n  httpGet: { path: /health/ready, port: 8080 }\n  periodSeconds: 5\n  failureThreshold: 3\nlivenessProbe:\n  httpGet: { path: /health/live, port: 8080 }\n  initialDelaySeconds: 60\nlifecycle:\n  preStop:\n    exec: { command: [\"sleep\", \"5\"] }\n```\n\n`/health/ready` sprawdza bazę i Redis, `/health/live` tylko czy proces odpowiada; celowo rozdzielone, żeby padnięcie bazy nie restartowało wszystkich podów naraz. `maxUnavailable: 0`, `maxSurge: 1`. Migracje wyniosłem do Joba `api-migrate`, który idzie przed rolloutem.\n\nSprawdzone na stagingu: 3 wdrożenia pod obciążeniem 200 rps, 0 błędów 502. Na produkcji jeszcze nie wdrożone."),
    ]),
    "rozmowa": ("notatki", [
        ("Za dwa dni mam rozmowę o pracę na mida .NET, co powtórzyć z architektury?",
         "Najczęściej wracają:\n\n1. **CQRS** – rozdzielenie modelu zapisu i odczytu; nie wymaga dwóch baz ani event sourcingu.\n2. **Event sourcing** – stan to suma zdarzeń; odtwarzanie, snapshoty, wersjonowanie zdarzeń.\n3. **Saga** – transakcja rozproszona jako ciąg lokalnych transakcji z kompensacjami; orkiestracja vs choreografia.\n4. **Outbox/inbox** – spójność między bazą a brokerem.\n5. **DDD** – agregat jako granica spójności, bounded context.\n6. **Clean architecture** – zależności do środka.\n\nPytają zwykle nie o definicję, tylko kiedy byś tego NIE użył."),
    ]),
}

ASK = [
    # what is typed below a conversation, as people type
    {"id": "outbox-co", "talk": "faktury", "q": "co to jest ten outbox i po co nam on", "must": ["zdarzenie zapisuje się w tej samej transakcji co faktura", "osobny proces je potem wysyła", "chroni przed sytuacją: faktura jest, a zdarzenie nie wyszło"],
     "then": [{"q": "ale przeciez mam transakcje, to czemu poprostu nie wyslac w srodku transakcji?", "must": ["broker nie bierze udziału w transakcji bazy", "gdy transakcja się wycofa, wiadomość już wyszła"]},
              {"q": "ok a kto sprzata ta tabele", "must": ["dziś nikt / nieustalone", "propozycja 7 dni czeka na decyzję"]}]},
    {"id": "dubel", "talk": "faktury", "q": "czemu faktura sie dublowala", "must": ["PDF trwał ponad 30 s", "broker nie dostał potwierdzenia, więc wysłał wiadomość jeszcze raz", "kod nie sprawdzał, czy już ją obsłużył"],
     "then": [{"q": "nie rozumiem", "must": ["to samo prościej, innym wejściem, nie powtórka"]}]},
    {"id": "worker", "talk": "faktury", "q": "co sie stanie jak ten dispatcher padnie juz po wyslaniu ale zanim zapisze ze wyslal", "must": ["wyśle to samo drugi raz", "odbiorca z inboxem pominie duplikat", "NotificationService nie ma inboxa, więc wyśle drugiego maila"]},
    {"id": "roznica", "talk": "faktury", "q": "czym sie rozni inbox od outbox bo mi sie myli", "must": ["inbox: po stronie odbierającego, pamięta co już obsłużono", "outbox: po stronie wysyłającego, trzyma to, co jeszcze trzeba wysłać"]},
    {"id": "dlugie", "talk": "faktury", "q": "Słuchaj, bo chcę to jutro powiedzieć na daily i nie chcę się wygłupić. Rozumiem, że teraz mamy gwarancję, że każda wiadomość przyjdzie dokładnie raz, tak? I czy to już działa na produkcji, czy ja mam coś jeszcze zrobić? No i co mam odpowiedzieć, jak ktoś zapyta czemu po prostu nie wydłużyliśmy timeoutu w rabbicie?",
     "must": ["nie: dalej at-least-once, tylko duplikat jest nieszkodliwy", "nie działa jeszcze: migracja nieuruchomiona nawet na stagingu", "do decyzji: retencja i inbox w NotificationService", "dłuższy timeout nie pomaga przy zerwanym połączeniu lub awarii, duplikat i tak może przyjść"]},
    {"id": "klik-faktury", "talk": "faktury", "q": "", "must": ["podwójne faktury nie powstaną", "co jeszcze czeka na człowieka: migracja, decyzje"]},
    {"id": "closure", "talk": "panel", "q": "co to znaczy stale closure", "must": ["funkcja pamięta wartości z chwili, w której powstała", "tu: efekt widziałby ciągle pierwsze filtry"],
     "then": [{"q": "pokaz mi to na kodzie", "must": ["kawałek kodu ze starą wartością"]}]},
    {"id": "petla", "talk": "panel", "q": "dlaczego to sie zapetlalo przeciez filtry sie nie zmienialy", "must": ["wartości te same, ale za każdym razem nowy obiekt", "React porównuje referencję, a nie zawartość"]},
    {"id": "kolejnosc", "talk": "raport", "q": "czemu kolejnosc kolumn w indeksie ma znaczenie?", "must": ["indeks jest posortowany najpierw po pierwszej kolumnie", "najpierw jeden tenant, w nim daty po kolei; odwrotnie trzeba by czytać daty wszystkich tenantów"]},
    {"id": "zapis", "talk": "raport", "q": "a nie spowolni to dodawania zamowien?", "must": ["tak, o ok. 6%", "czy to warto: 48 s na 0,9 s"]},
    {"id": "502", "talk": "deploy", "q": "czym sie rozni readiness od liveness i czemu nie moge miec jednego", "must": ["readiness: czy wysyłać ruch", "liveness: czy zrestartować", "jeden wspólny: awaria bazy zrestartowałaby wszystkie pody"]},
    {"id": "co-dalej", "talk": "deploy", "q": "czyli co ja mam teraz zrobic", "must": ["wdrożyć na produkcję", "sprawdzić, czy nie ma 502"]},
    {"id": "sourcing", "talk": "rozmowa", "q": "wytlumacz mi event sourcing na prostym przykladzie", "must": ["zapisuje się zdarzenia, nie stan", "stan liczy się z nich", "konkretny przykład z liczbami, np. konto"],
     "then": [{"q": "a kiedy bym tego nie uzyl", "must": ["gdy historia zmian nie jest potrzebna, zwykły CRUD", "koszt: wersjonowanie zdarzeń lub odczyty"]}]},
    {"id": "obok", "talk": "panel", "q": "a tak z innej beczki co to jest mutex", "must": ["blokada: jeden wątek naraz", "bez wciskania panelu admina na siłę"]},
    # the buttons under an answer
    {"id": "guziki", "talk": "faktury", "q": "co to jest ten outbox", "must": ["zdarzenie zapisuje się razem z fakturą, a osobny proces je wysyła"],
     "then": [{"press": "Przykład", "must": ["jedna faktura od początku do końca, z wartościami"]}, {"press": "Prościej", "must": ["to samo bez terminów"]}, {"press": "Pokaż", "must": ["rysunek: faktura i zdarzenie w bazie, osobny proces, kolejka"]},
              {"press": "Dlaczego", "must": ["bo zapis w bazie i wysłanie to dwie osobne rzeczy i program może paść pomiędzy"]}, {"press": "Zapamiętaj", "must": ["obraz, z którego da się odtworzyć całość"]}]},
    {"id": "narysuj", "talk": "raport", "q": "narysuj mi jak wyglada ten indeks w srodku", "must": ["wpisy ułożone najpierw po kliencie, potem po dacie"]},
    {"id": "liczby", "talk": "raport", "q": "ile to bedzie brutto jak netto mam 2400 a vat 23", "must": ["2952 zł"]},
]

ASK += [
    {"id": "prosciej-faktury", "talk": "faktury", "q": "co to jest ten outbox i po co nam on", "must": ["zdarzenie zapisuje się w tej samej transakcji co faktura"],
     "then": [{"press": "Prościej", "must": ["to samo na tym samym przykładzie z fakturą, bez nowej historyjki", "mniejsze kroki po kolei", "słowo transakcja albo outbox wyjaśnione"]},
              {"q": "ok, a co jak ten proces wysylajacy padnie w polowie", "must": ["wiersz zostaje w tabeli, więc wyśle po restarcie", "może wyjść dwa razy", "nadal ten sam przykład"]}]},
    {"id": "prosciej-indeks", "talk": "raport", "q": "czemu kolejnosc kolumn w indeksie ma znaczenie?", "must": ["indeks jest posortowany najpierw po pierwszej kolumnie"],
     "then": [{"press": "Prościej", "must": ["nadal o tenant_id i created_at", "bez infantylnej historyjki", "krok po kroku, co baza robi"]}]},
]

# marked words, a whole conversation in short, and a topic without any conversation
ASK += [
    {"id": "z-timeout", "talk": "faktury", "mark": "redelivery", "q": "", "must": ["broker wysyła tę samą wiadomość jeszcze raz", "bo nie dostał potwierdzenia", "tu: druga próba nic już nie robi"]},
    {"id": "z-invalid", "talk": "raport", "mark": "INVALID", "q": "", "must": ["indeks zbudowany do połowy, baza go nie używa", "co zrobić: usunąć i zacząć od nowa"]},
    {"id": "z-abort", "talk": "panel", "mark": "AbortController", "q": "", "must": ["przerywa stare zapytanie", "bo wolniejsza odpowiedź na stare filtry nadpisałaby nowszą"]},
    {"id": "c-dlugi", "talk": "dlugi", "whole": True, "q": "", "must": ["cztery rzeczy zrobione: zwroty, lista zamówień, maile w kolejce, /v1/orders zostaje do końca stycznia", "eksport CSV nieskończony: netto czy brutto, separator", "do decyzji: 412,50 zł trzech klientów", "przed wdrożeniem: migracja i worker, bez niego maile nie wyjdą", "PR nieotwarty"]},
    {"id": "c-dlugi-pyt", "talk": "dlugi", "q": "co ja mam teraz do zrobienia z tego wszystkiego", "must": ["szef: 412,50 zł", "księgowość: netto czy brutto i separator", "migracja i worker przed wdrożeniem", "PR"]},
    {"id": "c-faktury", "talk": "faktury", "whole": True, "q": "", "must": ["o co chodziło: dwie faktury za jedno zamówienie", "co zrobione: inbox i outbox", "czego jeszcze nie ma: migracja nieuruchomiona", "co czeka na decyzję: 7 dni i NotificationService"]},
    {"id": "c-deploy", "talk": "deploy", "whole": True, "q": "", "must": ["o co chodziło: 502 po wdrożeniu", "co zmienione: sondy i chwila czekania przed wyłączeniem", "co jeszcze zostało do zrobienia"]},
    {"id": "c-rozmowa", "talk": "rozmowa", "whole": True, "q": "", "must": ["co powtórzyć przed rozmową", "nic nie zostało zrobione w kodzie, to lista do nauki"]},
    {"id": "t-cors", "talk": "", "topic": "co to jest cors i czemu mi blokuje zapytania", "q": "", "must": ["przeglądarka pilnuje, z jakiej strony idzie zapytanie", "serwer musi na to pozwolić nagłówkiem", "co zrobić: ustawić na serwerze"]},
    {"id": "t-docker", "talk": "", "topic": "docker", "q": "", "must": ["program razem z tym, czego potrzebuje, w jednym pudełku", "działa tak samo na każdym komputerze", "różnica: obraz a kontener"]},
    {"id": "t-async", "talk": "", "topic": "czy async przyspiesza program?", "q": "", "must": ["nie przyspiesza liczenia", "nie blokuje w czasie czekania na sieć lub dysk", "kiedy pomaga, a kiedy nie"]},
]

# the other ways of telling: an imagined place, thing by thing, and cards from several sides
ASK += [
    {"id": "w-swiat-faktury", "way": "world", "talk": "faktury", "q": "skąd się brały podwójne faktury", "must": ["jedno miejsce, w którym widać powtórkę wiadomości", "co znaczą rzeczy z historii w kodzie"]},
    {"id": "w-swiat-panel", "way": "world", "talk": "panel", "q": "dlaczego tabela migała", "must": ["nowy obiekt przy każdym rysowaniu", "co znaczą rzeczy z historii w kodzie"]},
    {"id": "w-kolej-rozmowa", "way": "all", "talk": "rozmowa", "q": "wszystkie te wzorce po kolei", "must": ["każdy z wymienionych tematów osobno", "jedno zdanie, po co jest"]},
    {"id": "w-kolej-deploy", "way": "all", "talk": "deploy", "q": "każda zmiana w tym pliku po kolei", "must": ["readinessProbe, livenessProbe, preStop, migracje osobno"]},
    {"id": "w-karty-outbox", "way": "cards", "talk": "faktury", "q": "jak działa outbox", "must": ["zapis razem z fakturą", "osobny proces wysyła"]},
    {"id": "w-karty-indeks", "way": "cards", "talk": "raport", "q": "jak ten indeks przyspiesza raport", "must": ["czyta tylko jednego klienta i jeden miesiąc", "48 s i 0,9 s"]},
]

# beside the map of the invented shop
ASK += [
    {"id": "m-zmiana", "map": True, "talk": "", "q": "", "must": ["co zmiana daje aplikacji: zwrot idzie raz", "numery są tylko w pamięci"]},
    {"id": "m-klasa", "map": True, "talk": "", "pick": "OrderService", "q": "", "must": ["do czego ta klasa służy w sklepie", "z czym współpracuje"]},
    {"id": "m-pytanie", "map": True, "talk": "", "pick": "PaymentGateway", "q": "co sie stanie jak dwa zwroty przyjda naraz", "must": ["co zrobi self.done przy tym samym numerze", "czy to bezpieczne w dwóch procesach"]},
    {"id": "m-rysuj", "map": True, "draw": True, "talk": "", "q": "narysuj na mapie jak idzie zwrot pieniędzy", "must": ["droga zwrotu przez klasy po kolei"]},
]

# lessons from the beginning: from a message, from marked words, from a topic that is typed without any conversation
LEARN = [
    {"id": "l-outbox", "talk": "faktury", "q": "", "must": ["zdarzenie i faktura zapisane w jednej transakcji", "osobny proces wysyła później", "bez tego: faktura jest, zdarzenia nie ma", "może wysłać dwa razy, więc odbiorca pamięta, co już obsłużył"]},
    {"id": "l-sondy", "talk": "deploy", "mark": "liveness", "q": "", "must": ["liveness: czy zrestartować", "readiness: czy wysyłać ruch", "dlaczego baza nie należy do liveness"]},
    {"id": "l-indeks", "talk": "raport", "mark": "indeks", "q": "", "must": ["indeks to posortowana lista ze wskazaniem na wiersze", "kolejność kolumn decyduje, co da się szybko znaleźć", "kosztuje przy zapisie"]},
    {"id": "l-temat", "talk": "", "topic": "wstrzykiwanie zależności", "q": "", "must": ["klasa dostaje to, czego potrzebuje, zamiast tworzyć to sama", "łatwiej podmienić, np. w teście", "kto to składa: kontener", "krótki kod"]},
    {"id": "l-git", "talk": "", "topic": "czym sie rozni rebase od merge w gicie", "q": "", "must": ["merge łączy i zostawia historię, jak była", "rebase przepisuje commity na nowy początek", "nie rebasuj tego, co inni już mają"]},
]
import more  # noqa: E402  the same, about other matters
import hard  # noqa: E402  the reply has to be understood first

TALKS.update(more.TALKS)
TALKS.update(hard.TALKS)
ASK += more.ASK
ASK += hard.ASK
LEARN += more.LEARN
for x in LEARN:
    x["learn"] = True
