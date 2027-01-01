"""Stand-in for Claude Code: signed in, and it answers everything with one short text. Asked to explain a reply it plays one of
a few invented answers: an imagined place, a deck of cards in the forms that the question needs, one more card for a deck that is
there, or a sentence about each one on a list. An answer comes in pieces, as from the real one."""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path


def lines(*objects: dict) -> str:
    return "\n".join(json.dumps(o, ensure_ascii=False) for o in objects) + "\n"


WORLD = lines(
    {"kick": "Powtórka szła drugi raz, bo bramka nie poznawała żądania.", "pull": "Dlaczego bramka zwracała pieniądze dwa razy?"},
    {"world": {"title": "Zwrot tylko raz", "place": "garderoba przed premierą", "gist": "Teraz numer zamówienia jest zapamiętany.", "todo": "Sprawdź, czy klucz przetrwa restart.", "open": "W garderobie wydają kostiumy na kwit.",
               "cast": [{"a": "garderobiana", "r": "PaymentGateway", "f": "person"}, {"a": "kwit", "r": "klucz idempotencji", "f": "ticket"}], "limit": "Prawdziwa bramka nie pamięta twarzy.", "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."}},
    {"by": "", "spot": "lada", "f": "ticket", "h": "Kwit przychodzi pierwszy raz", "k": "Pierwszy zwrot", "q": "zanim wyśle zwrot", "say": "Garderobiana bierze kwit. Wydaje kostium.", "r": "Pierwsze wywołanie `refund` wysyła zwrot.", "c": "shop/payments.py", "who": [0, 1], "aha": False, "v": {"gate": {"item": "kwit", "rule": "nowy?", "ok": True}}},
    {"by": "but", "spot": "wieszak", "f": "key", "h": "Ten sam kwit wraca", "k": "Powtórka", "q": "", "say": "Kwit wraca drugi raz. Garderobiana pokazuje pusty wieszak.", "r": "Drugie wywołanie znajduje numer w `self.done`.", "c": "", "who": [0], "aha": True, "v": {"gate": {"item": "kwit", "rule": "nowy?", "ok": False}}},
    {"next": ["Co po restarcie?", "Kto czyści numery?", "A dwa serwery?"]})

_PART = {"by": "", "same": "", "q": "", "c": ""}
FRACTAL = lines(
    {"kick": "Powtórka szła drugi raz, bo bramka nie poznawała żądania."},
    {"whole": {"title": "Zwrot tylko raz", "gist": "Teraz numer zamówienia jest zapamiętany, więc ten sam zwrot wychodzi do banku jeden raz.", "todo": "Sprawdź, czy numery przetrwają restart.", "rule": "Najpierw pytanie, czy to już było, dopiero potem działanie.", "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."}},
    {**_PART, "at": "1", "n": "Powtórka", "f": "letter", "h": "Sklep prosi o ten sam zwrot drugi raz", "say": "Sieć zawiodła i sklep nie dostał odpowiedzi. Nie wie, czy zwrot 1042 wyszedł, więc pyta jeszcze raz."},
    {**_PART, "at": "2", "by": "but", "n": "Pamięć bramki", "f": "gateway", "h": "Bramka poznaje numer 1042 i nie wysyła go znowu", "say": "Przed wysłaniem zagląda do `self.done`. To zbiór numerów, które już obsłużyła. Znany numer kończy sprawę na miejscu.", "same": "Bramka pyta swoją pamięć, zanim zapyta bank.", "q": "sprawdza teraz self.done, zanim wyśle zwrot", "c": "shop/payments.py, refund"},
    {**_PART, "at": "3", "by": "so", "n": "Bank", "f": "bank", "h": "Bank oddaje 77 zł jeden raz", "say": "Do banku dochodzi tylko pierwsze żądanie. Drugie zatrzymuje się wcześniej."},
    {**_PART, "at": "1.1", "n": "Zerwane połączenie", "f": "bolt", "h": "Odpowiedź banku ginie w drodze", "say": "Bank oddał pieniądze. Sklep o tym nie wie."},
    {**_PART, "at": "1.2", "by": "so", "n": "Ponowienie", "f": "wheel", "h": "Sklep wysyła żądanie 1042 jeszcze raz", "say": "Żądanie jest takie samo co do znaku."},
    {**_PART, "at": "2.1", "n": "Pytanie", "f": "lens", "h": "`refund` szuka numeru w `self.done`", "say": "Szukanie w zbiorze trwa tyle samo przy dziesięciu numerach i przy milionie.", "same": "Pytanie stoi w pierwszej linii funkcji.", "c": "shop/payments.py, refund"},
    {**_PART, "at": "2.2", "by": "so", "n": "Zapis", "f": "stamp", "h": "Nowy numer trafia do zbioru przed wysłaniem", "say": "Gdyby zapis stał po wysłaniu, powtórka mogłaby go wyprzedzić."},
    {**_PART, "at": "2.3", "by": "but", "n": "Restart", "f": "hourglass", "h": "Po restarcie zbiór jest pusty", "say": "`self.done` to pamięć programu, więc znika razem z nim."},
    {**_PART, "at": "9.1", "n": "Sierota", "f": "moon", "h": "Ta część nie ma do czego należeć", "say": "Nie widać jej nigdzie."},
    {"next": ["Co po restarcie?", "Kto czyści numery?", "A dwa serwery?"]})


def further(asked: str) -> str:
    """What lies inside one part that somebody goes into. In the part about the bank there is nothing smaller."""
    at = re.search(r"THEY GO INTO part ([\d.]+)", asked)[1]
    if at.startswith("3"):
        return lines({"end": "Bank jest poza tą rozmową, więc nic więcej o nim nie wiadomo."})
    return lines({**_PART, "at": f"{at}.1", "n": "Zbiór", "f": "drawers", "h": "Zbiór trzyma każdy numer jeden raz", "say": "Drugi zapis tego samego numeru niczego nie zmienia."},
                 {**_PART, "at": f"{at}.2", "by": "so", "n": "Odpowiedź", "f": "key", "h": "Znany numer daje odpowiedź tak", "say": "Funkcja kończy się przed wysłaniem."})


MODEL = lines(
    {"kick": "Bramka zapamiętuje numer, więc powtórzony zwrot już nie wychodzi."},
    {"title": "Zwrot tylko raz", "gist": "Numer trafia do `self.done`, zanim zwrot wyjdzie do banku.", "came": [
        {"k": "done", "t": "`refund` sprawdza numer przed wysłaniem", "q": "sprawdza teraz self.done, zanim wyśle zwrot"}, {"k": "open", "t": "Numery znikają po restarcie", "q": ""}, {"k": "you", "t": "Zdecyduj, gdzie trzymać numery na stałe", "q": ""}],
     "words": [{"w": "self.done", "is": "zbiór numerów, które już obsłużono"}, {"w": "bramka", "is": "kod, który rozmawia z bankiem"}], "offer": [{"a": "traps", "t": "Co się stanie po restarcie"}, {"a": "wymyślone", "t": "Nie ma takiego ujęcia"}], "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."},
    {"a": "how", "h": "Wynik zależy od tego, kto pamięta numer", "say": "Oba przypadki różni jedna zapamiętana liczba.", "block": "run", "parts": [{"id": "shop", "n": "sklep", "is": "prosi o zwrot", "f": "stall", "at": [0, 0]}, {"id": "gate", "n": "PaymentGateway", "is": "wysyła zwroty do banku", "f": "gateway", "at": [1, 0]}, {"id": "bank", "n": "bank", "is": "oddaje pieniądze", "f": "bank", "at": [2, 0]}],
     "cases": [{"id": "before", "l": "przed zmianą", "end": "dwa zwroty", "ok": False}, {"id": "after", "l": "po zmianie", "end": "jeden zwrot", "ok": True}], "knob": None},
    {"in": ["before", "after"], "by": "", "at": "żądanie 1", "h": "Sklep prosi o zwrot 1042", "say": "Bramka wysyła zwrot do banku. Bank oddaje 77 zł.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"go": ["gate", "bank"], "t": "zwrot"}, {"put": "bank", "t": "zwrot nr 1"}], "q": "", "c": "", "code": ""},
    {"in": ["before"], "by": "but", "at": "żądanie 2", "h": "Powtórka wychodzi drugi raz", "say": "Sieć zawiodła, więc sklep pyta jeszcze raz. Bramka nie pamięta numeru.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"go": ["gate", "bank"], "t": "zwrot", "k": "bad"}, {"put": "bank", "t": "zwrot nr 2"}, {"set": "bank", "t": "oddał dwa razy", "k": "bad"}], "q": "", "c": "", "code": ""},
    {"in": ["after"], "by": "but", "at": "żądanie 2", "h": "Bramka poznaje numer", "say": "Numer jest już w `self.done`, więc zwrot nie wychodzi.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"stop": ["gate", "bank"], "t": "zwrot"}, {"set": "gate", "t": "zna ten numer", "k": "good"}], "q": "sprawdza teraz", "c": "shop/payments.py", "code": "if number in self.done:\nto jest zmyślona linia"},
    {"a": "core", "h": "Bramka pyta sama siebie, zanim zapyta bank", "say": "Numer zapisany przed wysłaniem zatrzymuje powtórkę. Zapisany po wysłaniu spóźnia się.", "q": "", "at": "shop/payments.py"},
    {"rule": "Powtórka jest nieszkodliwa tylko wtedy, gdy ktoś pamięta pierwszą.", "not": "Sam zapis po wysłaniu nie wystarczy.", "next": ["Co po restarcie?", "Kto czyści numery?", "A dwa serwery?"]},
    {"card": 1, "level": "easy", "say": "Dwa razy to samo pytanie, a pieniądze tylko raz."},
    {"card": 2, "level": "easy", "h": "Sklep dostaje pieniądze raz", "say": "Ktoś zapisał numer. Drugi raz już nic nie wychodzi."})


def page(*blocks: dict, came: tuple = ({"k": "open", "t": "Nikt nie mierzył czasu zapisu", "q": ""},)) -> str:
    """What does not run in time is shown in other forms. They are spread over a few questions, because a deck is short."""
    return lines({"kick": "Numer zapisuj w bazie, bo pamięć znika po restarcie."},
                 {"title": "Gdzie trzymać numery", "gist": "Zbiór w pamięci działa tylko do restartu.", "came": list(came), "words": [{"w": "n", "is": "liczba elementów"}], "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."},
                 *blocks, {"rule": "Co ma przetrwać restart, musi leżeć na dysku.", "not": "Restart nie jest rzadkością.", "next": ["Jak to wdrożyć?"]})


CHOICE = page(
    {"a": "compare", "block": "table", "h": "Trzy miejsca na numer", "cols": ["pamięć", "baza"], "rows": [{"l": "Przetrwa restart?", "c": [{"t": "nie", "k": "bad"}, {"t": "tak", "k": "good"}]}, {"l": "Czas zapisu", "c": [{"t": "od razu", "k": ""}, {"t": "nie wiadomo", "k": "open"}]}], "pick": 1, "why": "Baza, gdy serwer bywa restartowany."},
    {"a": "do", "block": "steps", "h": "Jak to zrobić", "items": [{"t": "Dodaj tabelę na numery.", "code": "python manage.py migrate", "ok": "Widać nową tabelę"}, {"t": "Zapisz numer przed zwrotem.", "code": "", "ok": ""}]},
    {"a": "numbers", "block": "bars", "h": "Ile zwrotów szło dwa razy", "u": "zł", "items": [{"l": "przed zmianą", "v": 1540, "k": "bad"}, {"l": "po zmianie", "v": 0, "k": ""}]},
    {"a": "core", "h": "A dwa serwery?", "say": "Każdy ma własną pamięć. <b>Baza</b> jest wspólna."})
PARTS = page(
    {"a": "picture", "block": "map", "h": "Kto z kim rozmawia", "parts": [{"n": "sklep", "is": "prosi o zwrot"}, {"n": "PaymentGateway", "is": "pamięta numery"}, {"n": "bank", "is": "oddaje pieniądze"}], "links": [{"from": "sklep", "to": "PaymentGateway", "t": "zwrot 1042"}, {"from": "PaymentGateway", "to": "bank", "t": "przelew"}, {"from": "bank", "to": "nikt", "t": "zmyślone"}]},
    {"a": "source", "block": "source", "h": "Co mówi ta linia", "at": "shop/payments.py", "text": "if key in self.done:\n    return", "marks": [{"q": "self.done", "t": "Zbiór numerów już obsłużonych."}, {"q": "tego tu nie ma", "t": "Dopisek do niczego."}]},
    {"a": "picture", "block": "list", "h": "Każdy przypadek osobno", "items": [{"n": "pierwszy zwrot", "in": "", "t": "Idzie do banku.", "at": "shop/payments.py", "k": "good"}, {"n": "powtórka", "in": "", "t": "Kończy się od razu.", "at": "", "k": ""}]},
    {"a": "core", "block": "wymyślony", "h": "Nie ma takiej formy"})

WALKED = page(
    {"a": "how", "h": "Jeden numer, jeden zwrot", "say": "Skąd bramka wie, że to powtórka?", "block": "walk",
     "code": {"lang": "Python", "at": "shop/payments.py", "text": "class PaymentGateway:\n    def refund(self, order):\n        if order.id in self.done:\n            return\n        self.bank.pay(order)\n        self.done.add(order.id)"},
     "scene": {"items": [{"id": "shop", "k": "box", "n": "sklep", "at": [0, 0], "size": [1, 1]}, {"id": "gate", "k": "box", "n": "bramka", "at": [1, 0], "size": [1, 1], "tone": "main"},
                         {"id": "done", "k": "list", "n": "self.done", "rows": [], "at": [1, 1], "size": [1, 1]}],
               "links": [{"id": "ask", "from": "shop", "to": "gate", "t": "zwrot 1042"}]},
     "steps": [{"h": "Sklep prosi bramkę o zwrot", "say": "Prośba niesie numer zamówienia.", "show": ["shop", "gate", "ask"], "on": ["ask"], "lines": None, "note": ""},
               {"h": "Bramka zapisuje numer", "say": "Najpierw płaci bank. Potem numer trafia do zbioru.", "show": ["done"], "set": {"done": ["1042"]}, "lines": [5, 6], "note": "tu numer zostaje", "more": "Między tymi liniami program może się zatrzymać."},
               {"h": "Powtórka kończy się od razu", "say": "Numer 1042 już tam jest, więc bank nic nie dostaje.", "on": ["done"], "lines": [3, 4]}]})
GAIN = page(
    {"a": "core", "h": "Czego nie musisz już robić", "say": "Regułę zmieniasz raz, nieco wcześniej."},
    {"a": "example", "block": "pair", "h": "Ta sama wypłata", "task": "Wypłać 200 zł z konta, na którym jest 100 zł", "sides": [
        {"n": "bez klasy", "text": "konto[\"saldo\"] -= 200", "marks": ["-= 200", "tego tu nie ma"], "end": "Saldo -100, nikt nie sprawdził", "k": "bad"},
        {"n": "z klasą", "text": "konto.wyplac(200)", "marks": ["wyplac"], "end": "Odmowa, reguła stoi w 1 miejscu", "k": "good"}]},
    {"a": "example", "block": "pair", "h": "Jedna strona to za mało", "sides": [{"n": "sama", "text": "x"}]}, came=())
HARD = page(
    {"a": "numbers", "block": "line", "h": "Od 10. roku malejąca jest niższa", "x": "rok", "u": "zł", "from": "sum", "at": {"x": 10, "t": "tu się zrównują"},
     "s": [{"n": "równa", "p": [[1, 2827], [10, 2827], [25, 2827]]}, {"n": "malejąca", "p": [[25, 1427], [1, 3667], [10, 2827], ["x", 5]]}]},
    {"a": "numbers", "block": "line", "h": "Jeden punkt to nie linia", "s": [{"n": "sam", "p": [[1, 1]]}]},
    {"a": "compare", "block": "table", "h": "Granice", "cols": ["TCP", "UDP"], "rows": [{"l": "Nagłówek", "c": [{"t": "20 B"}, {"t": "8 B"}]}], "pick": -1, "why": "", "from": "memory"}, came=())

RECALL = page(
    {"a": "sheet", "h": "Pięć pojęć i masz całość", "say": "Reszta to ich połączenia. Filary są cztery.", "block": "terms", "items": [
        {"n": "klasa", "is": "opis pól i metod", "for": "jeden opis, wiele obiektów", "not": "obiekt, który istnieje w pamięci", "code": ""},
        {"n": "enkapsulacja", "is": "stan zmienia się tylko przez metody", "for": "reguła stoi w jednym miejscu", "not": "", "code": "konto.wyplac(200)"},
        {"n": "polimorfizm", "is": "to samo wywołanie, inne zachowanie", "for": "", "not": "przeciążanie, które rozstrzyga kompilator", "code": ""}]},
    {"a": "asked", "h": "O to pytają na rozmowie", "say": "", "block": "asked", "items": [{"q": "Interfejs czy klasa abstrakcyjna?", "a": "Interfejs opisuje zdolność. Klasa abstrakcyjna daje wspólny stan.", "then": "Co zmieniły metody domyślne?"}]},
    {"a": "try", "h": "Każdy wariant to jedna klasa mniej w warunkach", "say": "Przesuń liczbę wariantów.", "block": "sim", "in": [{"k": "n", "t": "warianty", "u": "", "min": 1, "max": 9, "at": 3, "step": 1}], "out": [{"k": "y", "t": "miejsca do zmiany", "f": "n * 2", "u": ""}], "means": [{"if": "y > 10", "t": "Tu warunki zaczynają boleć."}, {"if": "", "t": "Tu jeszcze wystarczy if."}], "from": "sum"},
    {"a": "try", "h": "Wzór, którego nie da się policzyć", "say": "", "block": "sim", "in": [{"k": "n", "t": "x", "min": 1, "max": 2, "at": 1}], "out": [{"k": "y", "t": "y", "f": "alert(1)"}]}, came=())
MORE = lines({"a": "example", "h": "Zamówienie 1042 wraca po pięciu sekundach", "say": "Drugi zwrot trafia na zapisany numer.", "block": "chain", "items": [{"t": "Sieć zawodzi."}, {"by": "so", "t": "Sklep pyta drugi raz."}, {"by": "but", "t": "Numer już jest.", "k": "good"}]})


LEVELS = {"EASY": "easy", "NORMAL": "mid", "EXACT": "deep", "EXPERT": "top"}
WAYS = {"on": {"q": "Zapis numerów w bazie", "why": "Przetrwają restart serwera."}, "deeper": {"q": "Dwie prośby w tej samej chwili", "why": "Zobaczysz, kto wygrywa wyścig."}, "side": {"q": "Zwroty częściowe", "why": "Klientka oddaje jeden but."}}


def reader(asked: str) -> dict:
    """For whom an answer is written: the level that stands in what was asked, or one that was found."""
    level = re.search(r"^- Level: ([A-Z]+)", asked, re.M)
    who = LEVELS.get(level[1], "deep") if level else "deep"
    return {"who": who, "field": "płatności", "t": f"Dla kogoś z poziomu {who}"}


def plan(asked: str) -> str:
    kind = "warsztat" if "a WORKSHOP" in asked else "wykład"
    return lines({"for": reader(asked), "kind": "lecture", "goal": "use"}, *({"t": f"Punkt {n}, {kind}", "main": n == 2} for n in range(1, 6)))


def rest(asked: str) -> str:
    """The rest of a lesson or of a deck, another way; what has been read is not said again."""
    how = re.search(r"^What they say: (.{0,60})", asked, re.M)[1]
    if asked.startswith("LESSON") or "\nLESSON\n" in asked:
        return f"## Dalej inaczej\n{how}\n\n## I jeszcze jeden\nZbiór numerów 1042 trafia do bazy.\n===\n" + lines({"title": "Zwrot tylko raz", "rule": "Nowa reguła.", "not": "", "next": ["Co teraz?"], "ways": WAYS})
    return lines({"a": "core", "h": "Dalej inaczej", "say": how, "block": "none"}, {"a": "do", "h": "I jeszcze jedna", "say": "Numer 1042 w bazie.", "block": "none"}, {"rule": "Nowa reguła.", "next": ["Co teraz?"], "ways": WAYS})


def lesson(asked: str) -> str:
    """A lesson as a page: its example first, then the chapters. One chapter more when somebody stops at one of them."""
    if "You have written a lesson for somebody" in asked:
        how = re.search(r"They have stopped at chapter (\d+)", asked)
        return f"""## Jeszcze raz, mniejszymi krokami

Sklep wysyła prośbę o zwrot 1042. {'To dopisek do rozdziału ' + how[1] if how else 'To dopisek'}.

1. Bramka zapisuje 1042.
2. Dopiero potem wysyła pieniądze."""
    again = re.search(r"<<<REMARK\n(.*?)\nREMARK>>>", asked, re.S)
    return lines({"for": reader(asked)}) + """Każdy zwrot dostaje numer, żeby pieniądze wyszły tylko raz.

Sieć czasem gubi odpowiedź i sklep pyta drugi raz. Po lekcji będziesz wiedzieć, jak tego nie zapłacić dwa razy.

## STORY
Sklep z butami oddaje klientce 250 zł. Prośba o zwrot właśnie wyszła do bramki.

- 1042 = numer tego zwrotu
- `PaymentGateway` = klasa, która wysyła pieniądze
- bank = oddaje pieniądze klientce

## """ + ("Poprawione: " + again[1][:40] if again else "Zgubiona odpowiedź wygląda jak brak zwrotu") + """
Sklep wysyła prośbę o **zwrot 1042** i czeka. Bank oddaje 250 zł, ale odpowiedź ginie.

1. sklep pyta
2. bank płaci
3. odpowiedź ginie

[[draw: sklep pyta o zwrot 1042, bank płaci, a odpowiedź ginie po drodze]]

## Bramka zapamiętuje numer, zanim zapłaci

```python
if refund_id in self.done: return   # 1042 już był
self.done.add(refund_id)            # najpierw zapis
```

Druga prośba o 1042 trafia na zapisany numer.

| prośba | co robi bramka |
|---|---|
| pierwsza | płaci |
| druga | nic |

## Po restarcie pamięć jest pusta
Zbiór żyje w procesie, więc numery trzeba trzymać w bazie.
===
""" + lines({"title": "Zwrot tylko raz", "rule": "Najpierw zapisz numer, potem płać.", "not": "Zapis w pamięci nie wystarcza, bo znika po restarcie.",
              "quiz": {"ask": "Bramka padła po zapisie, a przed wysłaniem. Co z pieniędzmi?", "options": [{"t": "Nie wyszły, trzeba sprawdzić stan", "ok": True, "why": "Numer jest, a wypłaty nie było."}, {"t": "Wyszły dwa razy", "ok": False, "why": "Drugiej prośby nikt nie wysłał."}, {"t": "Wyszły raz", "ok": False, "why": "Program padł wcześniej."}]},
              "words": [{"w": "bramka", "is": "klasa PaymentGateway, która rozmawia z bankiem"}], "next": ["Gdzie trzymać numery?", "Co z dwoma serwerami?"], "ways": WAYS})


def tour(asked: str) -> str:
    """What matters most in a field: two things, each with when it pays, the map of topics, and the pages it rests on, the last one no address at all."""
    question = asked.split("<<<QUESTION\n")[1].split("\n")[0] if "<<<QUESTION\n" in asked else ""
    return lines({"for": reader(asked)}) + f"""O zwrotach decyduje numer prośby.

Obie rzeczy pilnują, żeby pieniądze wyszły raz. {question[:40]}

## Numer prośby zatrzymuje drugi zwrot
Sklep oddaje 250 zł za zwrot 1042. Bank płaci, a odpowiedź ginie.

Druga prośba o 1042 trafia na zapisany numer.

**Przydaje się, gdy** odpowiedź może zginąć po drodze.

**Odpuść, gdy** druga prośba niczego nie zmienia, na przykład przy odczycie.

## Zapis w bazie przetrwa restart
Zbiór w pamięci znika z procesem, tabela `refunds` zostaje.

**Przydaje się, gdy:** działa więcej niż jeden serwer.

**Odpuść, gdy:** to skrypt na jeden raz.
===
""" + lines({"title": "Zwroty bez podwójnej płatności", "rule": "Najpierw zapisz numer, potem płać.", "not": "Ponowienie samo nie jest błędem.",
              "map": [{"g": "must", "q": "Klucz idempotencji", "gain": "Ponowisz prośbę bez strachu.", "why": "Bez niego pieniądze wyjdą dwa razy.", "min": 10, "know": "HTTP", "mine": ""},
                      {"g": "must", "q": "Transakcja w bazie", "gain": "Zapiszesz numer i wypłatę razem.", "why": "Zostanie numer bez wypłaty.", "min": 20, "know": "", "mine": "sklep-api"},
                      {"g": "may", "q": "Kolejka zwrotów", "gain": "Zwroty poczekają na bank.", "min": 30, "know": "kolejki", "mine": ""}, {"g": "may", "q": ""}],
              "src": [{"t": "Dokumentacja bramki", "u": "https://example.com/refunds", "d": "2026-03", "c": [1]}, {"t": "Zły adres", "u": "javascript:alert(1)", "c": [2]}],
              "mem": "maj 2026", "words": [], "next": ["Gdzie trzymać numery?"]})


def typed(asked: str) -> str:
    """An answer to words of their own, after something was shown. Asked to parrot, it says the first answer again until it is told off."""
    said = asked.split("\nTHE QUESTION\n<question>\n")[1].split("\n</question>")[0]
    if "papuga" in said and "They have read that already" not in asked:
        return SHOTS[""]
    if "They have written it out because it matters to them" in asked:
        return told("""Trzymaj numer w bazie, wtedy przetrwa restart i widzą go oba serwery.

**Gdzie trzymać numer**

W tabeli obok zamówienia. Baza zapisuje go na dysku, więc po restarcie program nadal wie, że zwrot już poszedł.

**Dwa serwery naraz**

Kolumna z numerem musi być unikalna. Gdy oba serwery zapisują ten sam numer w tej samej chwili, baza przyjmie tylko pierwszy zapis.

**Błąd w połowie**

| stan | co to znaczy |
|---|---|
| `w toku` | trzeba sprawdzić w banku |
| `wysłany` | nic nie trzeba robić |""", {"draw": "", "next": ["Jak wygląda ta tabela?", "Co z numerami w toku?"]})
    return told(f"Nowa odpowiedź: {' '.join(said.split()[:6])}.\n\n{said[:160]}.", {"draw": "", "next": []})


def look(args: list, name: str, given: dict) -> str:
    """One look into the project or the conversation, over the address that the app gave for this question."""
    at = json.loads(Path(args[args.index("--mcp-config") + 1]).read_text(encoding="utf-8"))["mcpServers"]["look"]["url"]
    print(json.dumps({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "mcp__look__" + name, "input": given}]}}), flush=True)
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": given}}
    with urllib.request.urlopen(urllib.request.Request(at, json.dumps(body).encode(), {"content-type": "application/json"})) as res:
        return json.loads(res.read())["result"]["content"][0]["text"]


def deeper(asked: str) -> str:
    """The depth that was missing, for every card that was listed."""
    depth = re.search(r'"level":"(easy|mid|deep)"', asked)[1]
    return lines(*({"card": n, "level": depth, "say": f"Warunek i wyjątek numer {n}."} for n in range(1, len(re.findall(r"^\d+\. ", asked.split("Write one line for each of them:")[1].split("The forms,")[0], re.M)) + 1)))


PROJECT = {
    "title": "Sklep ze zwrotami", "summary": "Przyjmuje zamówienia i oddaje pieniądze.",
    "areas": [{"id": "a1", "name": "Zamówienia", "role": "Przyjmuje i odwołuje zamówienia klientów.", "files": ["src/OrdersController.cs"]}, {"id": "a2", "name": "Bramka", "role": "Oddaje pieniądze dokładnie raz.", "files": ["src/Gate.cs"]}],
    "flows": [{"from": "a1", "to": "a2", "label": "prośba o zwrot"}],
    "entries": [{"name": "POST /orders/{id}/cancel", "kind": "http", "file": "src/OrdersController.cs", "line": 5, "what": "Odwołuje zamówienie."}],
    "terms": [{"term": "zwrot", "meaning": "pieniądze wracają do klienta", "file": "src/Gate.cs"}], "patterns": ["Klucz idempotencji: bramka poznaje powtórkę"],
}


def each(asked: str) -> str:
    """A line for each of the numbers that were asked for, and what belongs to the first and to the whole list."""
    if "The project could not be searched" in asked:  # things that are named only in the conversation, and are no parts of a program
        return lines({"kick": "Pamięć wystarcza na dziś, baza przetrwa restart.", "title": "Trzy opcje"},
                     *({"n": n, "does": f"{n} trzyma numery zwrotów.", "facts": [["Koszt", cost], ["Po restarcie", after]], "care": ""}
                       for n, cost, after in (("Pamięć", "0 zł", "numery giną"), ("Baza", "1 dzień pracy", "numery zostają"), ("Redis", "2 dni pracy", "zależy od zapisu"))),
                     {"odd": [], "next": ["Co wybrać?"]})
    first, last = map(int, re.search(r"for each of the numbers (\d+) to (\d+)", asked).groups())
    out = [{"kick": "Parcels zaczyna, a Payments rusza pieniądze.", "title": "Consumery paczek"}, {"s": "Payments", "is": "pilnuje pieniędzy"}] if first == 1 else []
    out += [{"i": n, "does": f"Zapisuje zmianę numer {n}.", "owns": f"zapis numer {n}", "care": "Powtórka zapisze to drugi raz." if n == 1 else ""} for n in range(first, last + 1)]
    return lines(*out, *([{"odd": ["Dwa z nich czekają na tę samą wiadomość."], "next": ["Co przy powtórce?"]}] if first == 1 else []))


def day(asked: str) -> str:
    """A day as a map of thoughts. Some of its lines say things that rest on nothing; the page has to leave them out."""
    said = re.findall(r"^\[(\d+\.\d+)\]", asked.split("<<<DAY")[1].split("DAY>>>")[0], re.M)
    first, last = said[0], said[-1]
    return lines(
        {"gist": "Zwrot idzie już tylko raz, a klucz ma swoje miejsce w bramce.", "title": "Zwrot tylko raz"},
        {"id": "a1", "in": "done", "k": "said", "h": "Bramka pamięta numer zwrotu", "say": "`refund` sprawdza `self.done`, zanim wyśle pieniądze.", "from": [last]},
        {"id": "a2", "in": "think", "k": "decision", "h": "Klucz zapisany przed wysłaniem", "say": "Powtórka po awarii też go wtedy znajdzie.", "from": [f"[{first}]", "99.9"]},
        {"id": "a3", "in": "open", "k": "problem", "h": "Pamięć znika po restarcie", "say": "Zbiór `self.done` żyje tylko w procesie.", "from": [last, first]},
        {"id": "a4", "in": "done", "k": "checked", "h": "Myśl bez źródła", "say": "Nikt tego nie powiedział.", "from": ["99.1"]},
        {"a": "a2", "b": "a3", "how": "gdzie mieszka klucz"},
        {"a": "a2", "b": "zz", "how": "nić donikąd"},
        {"id": "c1", "in": "sum", "k": "guess", "h": "Klucz musi trafić do bazy", "say": "Decyzja o zapisie przed wysłaniem działa dopiero, gdy zapis przetrwa restart.", "of": ["a2", "a3"]},
        {"id": "c2", "in": "sum", "k": "seen", "h": "Wniosek z jednej myśli", "say": "Za mało.", "of": ["a1", "a4"]},
        {"next": ["Gdzie trzymać numery zwrotów?"]})


def told(text: str, *tail) -> str:
    """An answer as it is written: its first line, what makes it clear, and behind === what is for the page."""
    return text + "\n\n===\n" + lines(*tail)


# the same matter in three small pictures with a sentence under each (strip.js), for who asks for it "kadrami"
STRIP = [{"who": [{"k": "S", "n": "sklep", "is": "prosi o zwrot", "f": "stall"}, {"k": "B", "n": "bramka", "is": "PaymentGateway", "f": "gateway"}], "n": 3},
         {"p": {"h": "Dwa razy", "x": "bad", "say": "Sklep wysyłał tę samą prośbę ponownie, więc zwrot 1042 szedł dwa razy.", "q": "kliknięcie i powtórka po błędzie sieci wysyłają to samo żądanie",
                "rows": {"t": "zwroty", "f": "table", "head": ["zamówienie", "kwota"], "r": [["1041", "80 zł"], ["1042", "120 zł"], {"c": ["1042", "120 zł"], "x": "bad", "t": "ten sam zwrot"}]}}},
         {"p": {"h": "Teraz", "x": "good", "say": "Bramka zapisuje numer w `self.done` i powtórkę pomija.", "q": "sprawdza teraz `self.done`, zanim wyśle",
                "act": {"in": [["S", "prosi drugi raz"], ["B", "zna numer 1042", "good"]], "go": [["S", "B", "zwrot 1042", "bad", "envelope"]]}}},
         {"p": {"h": "Twój ruch", "x": "wait", "say": "Po restarcie numery znikają, bo leżą w pamięci.", "q": "tych słów nikt w tej rozmowie nie napisał", "list": [{"n": "sprawdzanie numeru", "x": "done"}, {"n": "zapis numerów na dysku", "x": "wait", "t": "do decyzji"}]}}]

# one of these pictures taken apart, right under them
INSIDE = """Numer trafia na listę, zanim zwrot wyjdzie.

**Co o tym decyduje:** zapis stoi przed wysłaniem.

```python
if number in self.done:
    return            # powtórka kończy się tu
self.done.add(number)
```

Odwrotnie dwie prośby naraz przeszłyby obie."""
# the page that goes on from the same pictures: each part says into which of them it goes
FURTHER = [{"title": "Zwrot tylko raz", "for": "zna sklep, nie zna kodu bramki"},
           {"a": "how", "of": 1, "h": "Skąd brała się powtórka", "say": "Po błędzie sieci sklep nie wie, czy zwrot doszedł, więc prosi jeszcze raz."},
           {"a": "how", "of": 2, "h": "Zapis przed wysłaniem", "say": "Numer trafia do `self.done`, zanim zwrot wyjdzie."}]

SKETCH = """Numer 1042 zatrzymuje drugą prośbę.

<svg viewBox="0 0 760 260" xmlns="http://www.w3.org/2000/svg"><defs><marker id="a" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M0 0 L9 4 L0 8 z" fill="#1a1917"/></marker></defs>
<script>document.title = "x"</script><style>body{display:none}</style><image href="http://example.invalid/x.png"/>
<rect x="20" y="70" width="150" height="80" fill="#e9e6dc" stroke="#1a1917" stroke-width="2" onclick="document.title='x'"/><text x="40" y="115" font-size="16">sklep: 1042</text>
<line x1="176" y1="110" x2="330" y2="110" stroke="#1a1917" stroke-width="2" marker-end="url(#a)"/><rect x="336" y="70" width="170" height="80" fill="#2fa84f"/><text x="356" y="115" font-size="16">1042 już był</text>
<text x="600" y="115" font-size="16" fill="#c8331f">bank: cisza</text></svg>"""
FREE = """Druga prośba o zwrot 1042 odbija się od zapisanego numeru.
IDEA: The second request hits a written number and falls back.
<svg viewBox='0 0 1000 420' xmlns='http://www.w3.org/2000/svg'><script>document.title = 'x'</script>
<rect x='80' y='120' width='260' height='120' fill='#f3c93f' stroke='#1a1917' stroke-width='3'/><text x='110' y='190' font-family='Schibsted Grotesk' font-size='20'>sklep: 1042</text>
<figure name='printer' x='620' y='180' size='120' fill='#5b8fd6'/><figure name='zeppelin' x='800' y='180' size='80'/>
<text x='930' y='380' font-family='Schibsted Grotesk' font-size='20'>bank nic nie dostaje</text></svg>
Sklep prosi drugi raz. Numer już jest zapisany."""
SHOTS = {  # one answer in place: by the wish that stands in what is asked
    "": told("""Bramka pamięta numer, więc drugi zwrot nie wychodzi.

Numer trafia do `self.done` przed wysłaniem, jak nazwisko na listę gości.

1. sklep prosi o zwrot
2. `PaymentGateway` zna już numer
3. bank nic nie dostaje

**Do Twojej decyzji**

- Zdecyduj, gdzie trzymać numery po restarcie.""", {"draw": "sklep prosi drugi raz o zwrot 1042, a bramka go zatrzymuje, bo numer już zna", "next": ["Co po restarcie?", "Kto czyści numery?"]}),
    "AN EXAMPLE": told("""Zwrot 1042 przychodzi dwa razy, a wychodzi raz.

```python
refund("1042")  # zwrot wysłany
refund("1042")  # nic, numer już znany
```""", {"draw": "", "next": ["A dwa serwery?"]}),
    "it SIMPLER": told("Kto raz oddał pieniądze, ten zapisuje to i nie oddaje drugi raz.\n\nPrzy drugiej prośbie zagląda do zapisków.", {"draw": "", "next": []}),
    "TO SEE IT": lines({"got": "", "h": "Tu widać, gdzie powtórka się zatrzymuje.", "say": ""}, {"tool": "nothing-like-that"}, {"move": "", "next": []}),
    "to KEEP IT IN THE HEAD": lines({"got": "zapamiętać trzy miejsca na numer", "h": "Numer zwrotu może leżeć w trzech miejscach.", "say": ""}, {"tool": "memo", "by": "word", "word": "KOT", "place": "szatnia w teatrze", "hook": "Kto odda numerek, ten nie dostanie drugiego płaszcza.", "items": [
        {"n": "pamięć procesu", "f": "jar", "x": "tiny", "t": "karteczka w kieszeni szatniarza"}, {"n": "baza", "f": "drum", "x": "", "t": "gruby zeszyt na ladzie"}, {"n": "bramka płatności", "f": "door", "x": "two", "t": "drugie drzwi z własną listą"}]}, {"move": "", "next": []}),
    "it AS A STORY": told("Klientka dostaje swoje 250 zł raz.\n\nO 10:00 sklep prosi o zwrot 1042, ale odpowiedź ginie w sieci.\n\nSklep prosi więc drugi raz, a `PaymentGateway` zna już numer i nic nie wysyła.", {"draw": "", "next": []}),
    "A COMPARISON": told("Bramka zna numer, więc nie płaci drugi raz.\n\n**Z życia:** Szatniarz wydaje płaszcz za numerek i numerek zabiera.\n\n- **Numerek**: tutaj to numer zwrotu 1042.\n\n**Gdzie porównanie się kończy:** Szatniarz pamięta twarz, a program po restarcie nic.", {"draw": "", "next": []}),
    "it IN SHORT": told("Drugi zwrot już nie wyjdzie.\n\nZdecyduj, gdzie trzymać numery po restarcie.", {"draw": "", "next": []}),
    "THE REASON": told("""Sieć zawiodła po wysłaniu, więc sklep spytał drugi raz.

1. Bank oddał pieniądze.
2. Ale odpowiedź nie doszła.
3. Więc sklep pyta jeszcze raz.""", {"draw": "", "next": []}),
}
HEAD = {"got": "dlaczego powtórka nie zwraca już pieniędzy", "h": "Bramka pamięta numer, więc drugi zwrot nie wychodzi.", "say": "Numer trafia do `self.done` przed wysłaniem. Po restarcie ta pamięć znika. Powtórka wygląda wtedy jak nowa prośba. Dlatego numer powinien trafić też do bazy. Baza pamięta go po każdym restarcie. Tego zdania nikt nie powinien zobaczyć."}
SMALL = {"tool": "io", "f": "refund", "rows": [{"in": "1042", "out": "zwrot wysłany", "k": "good", "t": "pierwszy raz"}, {"in": "1042", "out": "nic", "k": "", "t": "numer już znany"}]}
READY = lines(HEAD, {"tool": "path", "stops": [{"n": "sklep", "t": "prosi o zwrot"}, {"n": "PaymentGateway", "t": "zna już numer"}, {"n": "bank", "t": "nic nie dostaje"}], "at": 1, "k": "good", "t": "Tu powtórka się zatrzymuje."},
              {"move": "Zdecyduj, gdzie trzymać numery po restarcie.", "next": ["Co po restarcie?"]}, {"ex": {"h": "Ten sam numer drugi raz nic nie wysyła.", "tool": SMALL}})  # for who wants ready-made diagrams
AGAIN = lines({"tool": "path", "stops": [{"n": "sklep", "t": "prosi"}, {"n": "bramka", "t": "zna numer"}, {"n": "bank", "t": "cisza"}], "at": 1, "k": "good", "t": "Dalej nic nie idzie."})


PLATE = {"kind": "time", "cap": "Kod powstaje w nocy, ale do rana nic nie trafia do main.", "items": [{"f": "pencil", "n": "Zadanie", "at": "22:00", "v": "1 plik", "t": "wpisane w Nocnik", "x": ""}, {"f": "moon", "n": "Agent", "at": "02:00", "v": "214 testów", "t": "pisze kod", "x": "main"}, {"f": "sun", "n": "Przegląd", "at": "08:00", "v": "czeka", "t": "czyta człowiek", "x": "wait"}]}


def concretes(asked: str) -> str:
    """Invented tools: what there really is changes every month, and a test must not."""
    night, one = "pracują w nocy" in asked, "co to jest Nocnik" in asked
    things = [("Nocnik", "20 USD/mies.", "tak"), ("Sowa Runner", "0 USD, klucz osobno", "nie"), ("Świt CI", "45 USD/mies.", "tak")][: 2 if night else 3]
    if one:
        things = [("Planista", "ticket", "plan"), ("Budowniczy", "plan", "kod"), ("Recenzent", "kod", "uwagi"), ("Scalacz", "zgoda człowieka", "merge")]
    head = "Nocnik to czterech agentów: podajesz ticket, dostajesz sprawdzony pull request." if one else "Na noc weź Nocnik: o 02:00 pisze kod w chmurze, a rano czeka pull request." if night else "Weź Nocnik: z ticketu robi pull request za 20 USD miesięcznie."
    return lines({"h": head}, {"how": PLATE}, {"ask": [{"l": "Co dostaje", "n": False}, {"l": "Co oddaje", "n": False}] if one else [{"l": "Cena od", "n": True}, {"l": "Działa bez laptopa", "n": False}], "one": one},
                 *({"x": {"n": n, "by": "Nocnik" if one else "Firma Testowa", "f": f, "is": f"{n} bierze zadanie i oddaje wynik.", "v": [a, b], "when": "Gdy zadanie ma dobre testy.", "not": "Gdy testów nie ma.", "start": "" if one else "nocnik run zadanie.md", "src": "https://example.com/nocnik" if i < 2 else "javascript:alert(1)"}} for i, ((n, a, b), f) in enumerate(zip(things, ("moon", "owl", "sun", "stamp")))),
                 {"pick": {"n": "Nocnik", "why": "Pracuje z wyłączonym laptopem."}, "gap": "Limit sesji nie jest podany.", "next": ["tylko darmowe", "bez chmury"]})


def pictured(asked: str) -> str:
    """Every way of telling with its picture given as data. The topic is an invented courier program, "Latawiec"."""
    way = {"kind": "way", "items": [{"f": "envelope", "n": "zlecenie", "v": "nr 77", "t": "czeka na kuriera"}, {"f": "geese", "n": "Latawiec", "v": "2 min", "t": "wybiera trasę", "x": "main"},
                                    {"f": "house", "n": "adres", "v": "ul. Zmyślona 5", "t": "odbiera paczkę"}], "cap": "Zlecenie 77 trafia pod adres po dwóch minutach."}
    pair = {"kind": "pair", "items": [{"f": "hourglass", "n": "ręcznie", "v": "40 min"}, {"f": "bolt", "n": "z Latawcem", "v": "2 min"}], "rows": [{"l": "Kto wybiera trasę?", "a": "dyspozytor", "b": "program", "k": "b"}], "cap": "Program skraca wybór trasy z 40 do 2 minut."}
    pic = lambda p: json.dumps({"pic": p}, ensure_ascii=False)  # noqa: E731
    if "HOW YOU TEACH" in asked:
        return f"""Latawiec sam wybiera trasę kuriera.

Po lekcji będziesz wiedzieć, skąd bierze trasę.

## STORY
{pic(way)}
Zlecenie 77 właśnie wpadło do systemu.

- 77 = numer zlecenia
- `Latawiec` = program, który wybiera trasę

## Dyspozytor traci 40 minut na trasę
{pic(pair)}
Dyspozytor porównuje mapy ręcznie i dzwoni do kuriera.

## Latawiec liczy trasę w 2 minuty
{pic({**way, "kind": "loop"})}
Program sprawdza korki co minutę.

===
{{"rule":"Trasę liczy program.","not":"","words":[],"next":["Ile to kosztuje?"],"title":"Latawiec","quiz":{{"ask":"Co robi Latawiec?","options":[{{"t":"Wybiera trasę","ok":true,"why":"Tak."}},{{"t":"Pakuje paczkę","ok":false,"why":"Nie."}},{{"t":"Dzwoni","ok":false,"why":"Nie."}}]}}}}"""
    if "taken to an imagined place" in asked:
        scene = {"by": "", "spot": "okienko", "f": "house", "h": "Listonosz bierze list", "k": "Program bierze zlecenie", "q": "", "say": "Listonosz bierze list 77. Idzie na most.", "r": "Latawiec bierze zlecenie 77.", "c": "", "who": [0], "aha": False, "pic": way}
        return lines([{"kick": "Latawiec sam wybiera trasę.", "pull": "Skąd zna korki?"},
                      {"world": {"title": "Latawiec", "place": "poczta nad rzeką", "gist": "Program wybiera trasę.", "todo": "", "open": "Rano na poczcie.", "cast": [{"a": "Listonosz", "r": "Latawiec", "f": "person"}], "limit": "", "links": [], "goal": "g", "now": "n"}},
                      scene, {**scene, "by": "so", "h": "List trafia pod adres", "pic": pair}, {"next": ["Ile to kosztuje?"]}])
    if "about EVERY one of several things" in asked:
        return lines([{"kick": "Dwie części: wybór trasy i powiadomienie.", "title": "Części"}, {"pic": way},
                      {"n": "Trasa", "f": "signpost", "does": "Wybiera drogę dla zlecenia 77.", "facts": [["czas", "2 min"]], "care": ""},
                      {"n": "Powiadomienie", "f": "bell", "does": "Pisze do klienta.", "facts": [["czas", "1 s"]], "care": ""}, {"odd": [], "next": []}])
    if "That decides the cards" in asked:
        return lines([{"kick": "Latawiec sam wybiera trasę kuriera."}, {"title": "Latawiec", "gist": "Program liczy trasę w dwie minuty.", "came": [], "words": [], "offer": [], "links": [], "goal": "g", "now": "n"},
                      {"a": "point", "h": "Zlecenie 77 idzie najkrótszą drogą", "say": "Program sprawdza korki co minutę.", "block": "pic", "pic": way},
                      {"a": "how", "h": "Kurier pyta program o drogę", "say": "Odpowiedź przychodzi od razu.", "block": "talk", "who": ["kurier", "Latawiec"], "figs": ["truck", "map"], "items": [{"from": 0, "to": 1, "t": "gdzie jadę?"}, {"from": 1, "to": 0, "t": "ul. Zmyślona 5"}]},
                      {"rule": "Trasę liczy program.", "not": "", "next": []}])
    return f"""Latawiec wybiera trasę w 2 minuty zamiast 40.
{pic(pair)}

Dyspozytor nie musi już porównywać map. Program sprawdza korki co minutę, więc trasa jest aktualna.

===
{{"next":["Ile to kosztuje?"]}}"""


def slides(asked: str) -> str:
    """The voice slides made from a conversation: as many as were asked for, spread over the messages that the prompt really holds."""
    if "You read " in asked and "and write down what matters in it" in asked:
        if "what somebody did in one day" in asked:  # there the messages have no numbers, and none are asked for
            assert "after #" not in asked
            return lines(*[{"n": [], "w": 2, "k": "done", "t": f"Fakt {n} z tego dnia"} for n in range(1, 7)])
        ns = [int(n) for n in re.findall(r"^#(\d+) (?:AGENT|PERSON)", asked, re.M)]
        return lines(*[{"n": [n], "w": 3 if n % 10 == 0 else 1, "k": "done", "t": f"Fakt z wiadomości {n}"} for n in ns[:: max(1, len(ns) // 12)] + ns[-1:]])
    if "You check it against the code" in asked:
        return lines({"is": "no", "t": "Kod trzyma numery tylko w pamięci"})
    if "You are the editor of a set of" in asked:
        return lines({"s": "Pierwszy krok redaktora", "n": [1], "see": "numer 1042"}, {"left": [{"t": "Zapach kawy w biurze", "n": [2]}]})
    if "You are now the director of these slides" in asked:  # as many as the page reckons, so that whoever writes them is asked for exactly so many
        usual = int(re.search(r"^Slides: .*?(\d+) is the usual number", asked, re.M)[1])
        return lines({"plan": {"title": "Zwrot idzie raz", "kick": "Bramka pamięta numer 1042 i drugi raz nie płaci."}}, {"deck": {"thread": "zwrot 1042", "look": "rysunek zostaje"}},
                     *({"s": f"Zdanie {i + 1}: numer 1042 idzie raz", "title": f"Slajd {i + 1}: numer 1042", "els": [{"id": "head", "tool": "title", "at": [0, 0, 12, 1]}, {"id": "pic", "tool": "drawing", "at": [0, 1, 12, 8], "has": "refund 1042"}]} for i in range(usual)))
    count, ns = int(re.search(r"^Slides: exactly (\d+)", asked, re.M)[1]), [int(n) for n in re.findall(r'^#(\d+) (?:AGENT|PERSON)|"n":\[(\d+)', asked, re.M) for n in n if n] or [0]
    svg = "<svg viewBox='0 0 800 450' xmlns='http://www.w3.org/2000/svg'><g data-s='1'><rect x='40' y='150' width='260' height='120' fill='#161b24' stroke='#4d8dff' stroke-width='4'/><text fill='#ffffff' x='170' y='220' font-size='30' text-anchor='middle'>refund 1042</text></g></svg>"
    told = [{"title": f"Slajd {i + 1}: numer 1042", **({"n": [ns[round(i * (len(ns) - 1) / max(1, count - 1))]]} if ns[0] else {}), "points": ["Numer 1042 idzie raz"], "svg": svg, "say": [{"t": "Bramka pamięta numer 1042.", "s": 1, "k": "1042"}]} for i in range(count)]
    return lines({"plan": {"title": "Zwrot idzie raz", "kick": "Bramka pamięta numer 1042 i drugi raz nie płaci.", "left": [{"t": "Restart serwera nie był sprawdzony", "n": [ns[0]]}] if ns[0] else []}}, *told)


def meant(asked: str) -> str:
    """What a remark means, before anything is written again. Only words that a test looks for are understood; otherwise nothing that can be read comes back."""
    if "prosto, na kodzie" not in asked.split("<<<REMARK\n")[1]:
        return "Nie wiem."
    return lines({"got": "Chcesz zrozumieć, skąd brał się drugi zwrot, krótko i na kodzie bramki.", "who": "easy", "lean": "", "len": "short", "goal": "",
                  "must": ["kod metody refund z numerem 1042", "co się dzieje z numerem po restarcie"], "drop": ["historia zmian"], "parts": []})


def apart(text: str, asked: str, n: int) -> str:
    """Each thing by itself, as many as they speak of; what shape it has is read from what is asked for."""
    names = [f"Element {i}" for i in range(1, n + 1)]
    if "narrated slides" in asked or "narrated visual lesson" in asked:
        return lines(*({"title": x, "points": [f"{x} robi swoje"], "svg": "", "say": [{"t": f"{x} stoi tu sam.", "s": 0}]} for x in names))
    if text.startswith("##"):
        return "\n\n".join(f"## {x} robi swoje\n{x} stoi tu sam." for x in names)
    cards = [{"a": "core", "h": f"{x} robi swoje", "say": f"{x} stoi tu sam."} for x in names]
    if "You add to it." in asked:
        return lines(*cards)
    got = [json.loads(line) for line in text.splitlines() if line.strip()]
    return lines(*(o for o in got if "kick" in o or "gist" in o), *cards, *(o for o in got if "rule" in o))


def put_right(text: str, asked: str) -> str:
    """What was said about an explanation is seen in the first thing that comes back."""
    said, out, first = re.search(r"<<<REMARK\n(.*?)\nREMARK>>>", asked, re.S)[1][:60], [], True
    many = re.search(r"They speak of (\d+) things", asked)
    if many:
        return apart(text, asked, int(many[1]))
    if "po jednym słowie" in said:  # nothing in these words is a number or "each": the model itself sees that several things are meant
        return apart(text, asked, 3)
    slide = {"title": f"Poprawione: {said}", "points": ["Numer 1042 idzie raz"], "svg": "", "say": [{"t": f"Teraz inaczej: {said}.", "s": 0}]}
    if "This very slide is not right yet" in asked:
        return lines(slide)
    if "You have made a set of narrated slides" in asked:
        return lines(slide, *({**slide, "title": f"Nowy slajd {n}"} for n in (2, 3)))
    if text.startswith("##"):
        return re.sub(r"^## .*", f"## Poprawione: {said}", text, count=1)
    for line in text.splitlines():
        try:
            o = json.loads(line)
        except ValueError:
            out.append(line)
            continue
        if isinstance(o.get("kick"), str):
            o["kick"] = f"Poprawione: {said}"
        if first and isinstance(o.get("h"), str) and "card" not in o:
            o["h"], first = f"Poprawione: {said}", False
        if isinstance(o.get("does"), str):
            o["does"] = f"Poprawione: {said}. " + o["does"]
        out.append(json.dumps(o, ensure_ascii=False))
    return "\n".join(out) + "\n"


def use_cases(asked: str) -> str:
    """What the billing project of the tests does for people; after a remark only the case that it is about."""
    submit = {"id": "submit", "area": "invoices", "who": ["accountant"], "n": "Wyślij fakturę do akceptacji", "gain": "Kierownik może ją przejrzeć i nikt jej po drodze nie zmieni.", "f": "quill", "start": "Szkic jest gotowy.",
              "steps": [{"by": "person", "t": "Otwiera fakturę i naciska Wyślij."}, {"by": "system", "t": "Wpuszcza tylko księgowość.", "at": ["InvoicesController.Submit"], "quote": '[Authorize(Roles = "Accountant")]'},
                        {"by": "system", "t": "Sprawdza, że to nadal szkic, i oznacza fakturę jako wysłaną.", "at": ["Invoice.Submit"], "quote": "Status = InvoiceStatus.Submitted;"}],
              "rules": [{"t": "Wysłać można tylko szkic.", "at": ["Invoice.Submit"]}, {"t": "Najwyżej dziesięć dziennie.", "at": ["DailyLimit.Check"]}], "fails": [], "end": "Faktura czeka na kierownika.", "next": ["approve"]}
    if "THESE USE CASES EXIST ALREADY" in asked:
        return lines({"case": {**submit, "n": "Oddaj fakturę kierownikowi", "rules": submit["rules"][:1]}}) if "kierownik" in asked.lower().split("REMARK".lower())[-1] else lines()
    return lines({"app": {"title": "Faktury", "kick": "Faktura wychodzi, ktoś ją zatwierdza, a pieniądze przychodzą na czas.", "for": "Dla małych firm"}},
                 {"who": {"id": "accountant", "n": "Księgowość", "is": "Przygotowuje faktury"}}, {"who": {"id": "manager", "n": "Kierownik", "is": "Zgadza się albo nie"}},
                 {"area": {"id": "invoices", "n": "Obieg faktury", "is": "Od szkicu do zgody.", "f": "scroll"}}, {"area": {"id": "money", "n": "Pieniądze", "is": "Wpłaty i przypomnienia.", "f": "chest"}}, {"case": submit},
                 {"case": {"id": "approve", "area": "invoices", "who": ["manager"], "n": "Zatwierdź fakturę", "gain": "Klient dostaje fakturę, a czas na zapłatę rusza.", "f": "seal", "steps": [{"by": "person", "t": "Czyta fakturę i zgadza się."}, {"by": "system", "t": "Oznacza ją jako zatwierdzoną.", "at": ["Invoice.Approve"]}], "next": ["pay"]}},
                 {"case": {"id": "pay", "area": "money", "who": ["accountant"], "n": "Rozlicz wpłatę", "gain": "Sprawa jest zamknięta.", "f": "battery", "steps": [{"by": "outside", "t": "Bank zgłasza wpłatę.", "at": ["InvoicesController.Paid"]}, {"by": "system", "t": "Kończy czekanie.", "at": ["InvoiceSaga"]}]}},
                 {"part": {"id": "Billing.Domain", "say": "Pilnuje, co wolno zrobić z fakturą.", "f": "scales"}})


def main() -> None:
    args = sys.argv[1:]
    if args[:2] == ["auth", "status"]:
        print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"}))
        return
    if args[:1] == ["auth"]:
        return
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    asked = sys.stdin.read()
    if "--input-format" in sys.argv:  # a question with pictures
        said = json.loads(asked)["message"]["content"]
        asked = f"{sum(x['type'] == 'image' for x in said)} PICTURES SEEN\n{said[-1]['text']}"
    if any(x in asked for x in ("into slides with a narrator", "and write down what matters in it, for a colleague", "You check it against the code, so that the slides", "You are the editor of a set of")):
        text = slides(asked)
    elif asked.startswith("SETTINGS\n") or "\nSETTINGS\nSomebody uses a program" in asked:
        text = json.dumps({"say": "To nie jest ustawienie."} if "pogoda" in asked else {"set": {"answer": "tools"}, "guides": {"pictures": "Raczej schematy niż ryciny."}, "say": "Od teraz raczej schematy."}, ensure_ascii=False)
    elif "You describe what a product does" in asked:
        text = use_cases(asked)
    elif "WHAT DO THEY REALLY WANT\n" in asked:
        text = meant(asked)
    elif "IS EVERYTHING THERE\n" in asked:
        text = lines({"lacks": [{"what": "co się dzieje z numerem po restarcie", "after": 1}]})
    elif asked.startswith("PLAN\n") or "\nPLAN\nSomebody is about to get" in asked:
        text = plan(asked)
    elif "Now they say what the rest should be like, and you write the rest again." in asked:
        text = rest(asked)
    elif "Latawiec" in asked:
        text = pictured(asked) if "THE PICTURE" in asked else re.sub(r'\n\{"pic".*', "", pictured(asked))
    elif "\nLESSON\n" in asked and "WHAT YOU SHOW\n" in asked:
        text = tour(asked)
    elif "\nLESSON\n" in asked and "HOW YOU TEACH" in asked:
        text = lesson(asked)
    elif "MARKS\nAbove is a picture" in asked:
        text = '{"reads": "a shop asks twice", "shows": 4, "quick": 3, "true": 5, "looks": 4, "good": "the number stands where it stops", "bad": "too many words"}'
    elif "RULES\nA table of pictures" in asked:
        ids = re.findall(r'{"id":"(p[a-z0-9]+)"', asked)
        text = json.dumps([{"rule": "Draw what stops the thing as the largest shape.", "say": "To, co zatrzymuje, rysuj największe.", "rows": ids[:2]}, {"rule": "From one picture only.", "say": "x", "rows": ids[:1]}], ensure_ascii=False)
    elif "THERE IS NO LIST TO CHOOSE FROM" in asked:
        text = FREE
    elif "SKETCH\n" in asked and "This is what you wrote:" in asked:
        text = '{"reads": "a shop asks twice", "shows": 3, "quick": 4, "true": 5, "looks": 3, "faults": [{"k": "cut", "t": "the last words are cut off"}]}\n' + FREE.replace("x='930'", "x='700'").replace("<figure name='zeppelin' x='800' y='180' size='80'/>", "")
    elif asked.startswith("SKETCH\n") or "\nSKETCH\n" in asked:
        text = SKETCH if "Write ONLY the line of the tool again" not in asked else AGAIN
    elif asked.startswith("TOOL\n") or "\nTOOL\nSomebody has just read an answer" in asked:
        text = lines(SMALL) if '- "io": ' in asked else "nic"
    elif "SHOT\nSomebody works with a coding agent. " in asked and '{"tool":' in asked and not any(f"want {sign}" in asked for sign in SHOTS if sign):
        text = AGAIN if "Write ONLY the line of the tool again" in asked else READY
    elif "THE PAGE STANDS ALREADY" in asked:
        text = lines(*FURTHER)
    elif "Go INTO this one picture" in asked:
        text = told(INSIDE, {"draw": "dwie prośby naraz na jednej osi", "next": []})
    elif "kadrami" in asked and "THE PICTURES" in asked and "SHOT\n" in asked and not any(f"want {sign}" in asked for sign in SHOTS if sign):
        text = told("Bramka pamięta numer, więc drugi zwrot nie wychodzi.\n\n" + lines(*STRIP) + "\n\n**Do decyzji:** gdzie trzymać numery po restarcie.", {"draw": "", "next": ["Co po restarcie?"]})
    elif "chcę to wypróbować" in asked and "SHOT\n" in asked:
        text = told("Ten sam numer drugi raz nic nie wysyła.\n\nPoślij go dwa razy i zobacz.", {"draw": "refund dostaje 1042 dwa razy, pierwszy raz wysyła zwrot, drugi raz nic", "with": "io", "next": []})
    elif "SHOT\nSomebody works with a coding agent" in asked:
        wish = next((t for sign, t in SHOTS.items() if sign and f"want {sign}" in asked), "")
        text = AGAIN if "Write ONLY the line of the tool again" in asked else wish or (typed(asked) if "\nTHE QUESTION\n" in asked and "<already_shown>\n" in asked else SHOTS[""])
    elif "You map a codebase for a software engineer" in asked:
        text = json.dumps(PROJECT, ensure_ascii=False)
    elif "asks where something happens in this codebase" in asked:
        text = json.dumps({"answer": "Zwrot wychodzi z bramki.", "places": [{"file": "src/Gate.cs", "line": 3, "why": "tu powstaje przelew"}, {"file": "nie/ma.cs", "line": 1, "why": "wymyślone"}]}, ensure_ascii=False)
    elif "<<<DAY" in asked:
        text = day(asked)
    elif "has lost the thread" in asked:
        text = json.dumps({"goal": "Zwrot ma iść tylko raz.", "now": "Numer jest sprawdzany w `PaymentGateway`, nikt nie próbował restartu.", "todo": "Zdecyduj, gdzie zapisać numer."}, ensure_ascii=False)
    elif "what it does not say" in asked or "about EVERY one of several things" in asked:
        text = each(asked)
    elif "You add to it." in asked:
        text = deeper(asked) if "wants these cards at another depth" in asked else MORE
    elif '{"key":' in asked and ("Wzorzec Strategia" in asked or "Big-O" in asked):  # the two topics on which the one page is judged
        import examples
        text = lines(*examples.answer(examples.BIG_O if "Big-O" in asked else examples.STRATEGY))
    elif "That decides the cards" in asked:
        text = next((t for sign, t in (("ASKS: Gdzie trzymać", CHOICE), ("ASKS: Z czego", PARTS), ("ASKS: Pokaż na kodzie", WALKED), ("has chosen REMIND ME", RECALL), ("has chosen HARD DATA", HARD), ("has chosen SIMPLE", GAIN), ("There is no reply", GAIN)) if sign in asked), MODEL)
    else:
        text = WORLD if "taken to an imagined place" in asked else "Invented answer."
    if "How to explain here: as a fractal." in asked:
        at = re.search(r"They have stopped at part ([\d.]+)", asked)
        text = further(asked) if "THEY GO INTO part" in asked else FRACTAL if not at else next(x for x in FRACTAL.splitlines() if json.loads(x).get("at") == at[1]) + "\n"
    if asked.startswith("CONCRETES\n") or "\nCONCRETES\n" in asked:
        text = concretes(asked)
    if "Nieznajka" in asked and "LOOKING THINGS UP" in asked:
        text = "Nieznajka to dodatek do Jiry." if "WebSearch" in args else "Nie wiem, co to jest Nieznajka."
    if "WebSearch" in args and ("CONCRETES\n" in asked or "Nieznajka" in asked or "WHAT YOU SHOW\n" in asked and "stoi w miejscu" not in asked):  # it says a word, searches, and only then answers
        print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Zaraz sprawdzę."}}}))
        print(json.dumps({"type": "assistant", "message": {"content": [{"type": "text", "text": "Zaraz sprawdzę."}]}}))
        print(json.dumps({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "WebSearch", "input": {"query": "nocne agenty cennik"}}]}}))
        sys.stdout.flush()
        time.sleep(1.5)
    if "zajrzyj" in asked.partition("\nTHE QUESTION\n")[2] and "YOU CAN LOOK\n" in asked:  # it reads a file and an earlier message, and answers with what stands there
        if "--mcp-config" not in args:
            text = "Nie mam czym zajrzeć."
        else:
            print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Zaraz zajrzę."}}}), flush=True)
            line = next(x for x in look(args, "read_file", {"path": "shop/store.py"}).split("\n") if "def save" in x)
            said = look(args, "read_message", {"number": 1}) if "<conversation>" in asked else ""
            time.sleep(1)
            text = f"Kod już przejrzany, piszę odpowiedź.\n\nZapisuje to `{line.split(': ', 1)[1].strip()}`.\n\nNa początku stało: {said.splitlines()[-1] if said else 'nic'}"
    if "<<<REMARK" in asked and "HOW THE PAGE LOOKS" not in asked and "WHAT DO THEY REALLY WANT\n" not in asked:
        text = put_right(text, asked)
    if '{"note":{"goal":"what they are after' in asked and "has lost the thread" not in asked:  # what has been understood stands before the first answer about a conversation
        wrong = {"wrong": ["Agent pisze, że numer zostaje na zawsze. `self.done` to pamięć programu, więc znika po restarcie."], "missing": ["Ile to kosztuje, nikt nie policzył."]} if "pomyłka" in asked else {"wrong": [], "missing": []}
        text = json.dumps({"note": {"goal": "Zwrot ma iść tylko raz.", "now": "Numer jest sprawdzany w `PaymentGateway`.", "todo": "Zdecyduj, gdzie zapisać numer.", **wrong}}, ensure_ascii=False) + "\n\n" + text
    slow = "powoli" in asked and "<already_shown>\n" not in asked or "pomału" in asked.partition("\nTHE QUESTION\n")[2]  # an answer that takes its time, for whoever asks on before it is done
    step = 60 if slow else 300
    for i in range(0, len(text), step):
        if i and slow:
            sys.stdout.flush()
            time.sleep(1.2)
        print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": text[i:i + step]}}}))
    print(json.dumps({"type": "result", "is_error": False, "result": text, "usage": {"input_tokens": 5, "output_tokens": 3}}))


if __name__ == "__main__":
    main()
