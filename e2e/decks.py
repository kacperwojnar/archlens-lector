"""One set of slides as a model composes it, on an invented shop: every tool of the stage stands on one of them. The director settles the plan,
the writer fills it; the places stand only in the plan, as the writer is told."""
import json


def _slide(s, title, els, say, why="", **more):
    """els: (id, tool, place, what it holds, and what the plan alone knows)"""
    plan = {"s": s, "title": title, "why": why, "els": [{"id": i, "tool": tool, **({"at": at} if at else {}), "has": f"{tool}: numer 1042", **(extra[0] if extra else {})} for i, tool, at, _, *extra in els]}
    slide = {"title": title, "els": [{"id": i, "tool": tool, **holds} for i, tool, _, holds, *_ in els],
             "say": [{"t": t, "e": e, "p": p, **(rest[0] if rest else {})} for t, e, p, *rest in say], **more}
    return plan, slide


SVG = ("<svg viewBox='0 0 800 450' xmlns='http://www.w3.org/2000/svg'><g data-s='1'><rect x='40' y='150' width='260' height='120' fill='none' stroke='#1a1917' stroke-width='4'/><text x='170' y='220' font-size='30' text-anchor='middle'>refund 1042</text></g>"
       "<g data-s='2'><circle cx='600' cy='210' r='110' fill='none' stroke='#1a1917' stroke-width='4'/><text x='600' y='220' font-size='30' text-anchor='middle'>bank</text></g></svg>")

DECK = [
    _slide("Klient naciska zwrot dwa razy, a bank płaci raz, bo bramka pamięta numer 1042.", "Drugi zwrot nie wychodzi",
           [("point", "statement", [0, 1, 8, 4], {"t": "Klient klika dwa razy, a bank płaci [[jeden raz]].", "sub": "Bramka pamięta numer 1042 i drugi raz nic nie wysyła."}),
            ("face", "figure", [8, 0, 4, 6], {"f": "key", "t": "numer zwrotu"}),
            ("sum", "points", [0, 6, 12, 3], {"as": "count", "items": ["Sklep nadaje zwrotowi numer", "Bramka zapisuje numer przed wypłatą", "Powtórka trafia na zapisany numer"]})],
           [("Klient klika dwa razy, a bank płaci raz.", "point", 0, {"k": "jeden raz"}), ("Wszystko trzyma się na numerze zwrotu.", "face", 0), ("Sklep nadaje numer.", "sum", 1), ("Bramka zapisuje go przed wypłatą.", "sum", 2),
            ("Powtórka trafia na zapisany numer.", "sum", 3)], pre="Co się stanie, gdy klient kliknie dwa razy?"),
    _slide("Prośba idzie ze sklepu przez bramkę do banku, a numer zostaje w magazynie.", "Droga jednego zwrotu",
           [("head", "title", [0, 0, 12, 1], {"over": "mechanizm"}),
            ("way", "graph", [0, 1, 9, 6], {"nodes": [{"id": "shop", "n": "Sklep", "t": "prosi o zwrot", "f": "basket"}, {"id": "gate", "n": "PaymentGateway", "t": "pilnuje numeru", "k": "main"}, {"id": "bank", "n": "Bank", "t": "oddaje 250 zł", "f": "chest"}, {"id": "done", "n": "done", "t": "zapisane numery", "k": "quiet"}],
                                            "ways": [{"a": "shop", "b": "gate", "t": "1042"}, {"a": "gate", "b": "bank", "t": "pierwszy raz"}, {"a": "gate", "b": "done", "t": "zapis", "k": "dashed"}]}),
            ("note", "callout", [9, 1, 3, 2], {"to": "way.gate", "t": "tu zapada decyzja"}, {"when": "said"}),
            ("word", "term", [9, 4, 3, 5], {"w": "Idempotencja", "d": "To samo polecenie wydane drugi raz niczego już nie zmienia.", "not": "blokada przycisku"}, {"tone": "card"}),
            ("sum", "points", [0, 7, 9, 2], {"as": "check", "items": ["Bank dostaje jedną prośbę", "Klient dostaje 250 zł raz"]})],
           [("Sklep prosi o zwrot.", "way", "shop"), ("Podaje numer tysiąc czterdzieści dwa.", "way", "shop>gate", {"k": "1042"}), ("Bramka pilnuje numeru.", "way", "gate"), ("Tu zapada decyzja.", "note", 0),
            ("Za pierwszym razem prośba idzie do banku.", "way", "gate>bank"), ("Numer zostaje zapisany.", "way", "gate>done"), ("To się nazywa idempotencja.", "word", 0), ("Bank dostaje jedną prośbę.", "sum", 1)],
           by="because", bet={"q": "Co zrobi bramka za drugim razem?", "options": ["Wyśle zwrot", "Nic nie wyśle"], "answer": 1, "why": "Numer jest już zapisany."}),
    _slide("Cztery wiersze metody refund decydują, czy pieniądze wyjdą.", "Cztery wiersze, które pilnują",
           [("head", "title", [0, 0, 5, 2], {"over": ""}),
            ("code", "code", [5, 0, 7, 6], {"code": "def refund(self, number, amount):\n    if number in self.done:\n        return False\n    self.done.add(number)\n    return self.send('refund', number, amount)"}),
            ("why", "text", [0, 2, 5, 4], {"h": "Kolejność ma znaczenie", "t": "Numer jest zapisany, zanim pieniądze wyjdą. Odwrotnie dwie prośby naraz przeszłyby obie."}),
            ("run", "trace", [0, 6, 7, 3], {"code": "done = set()\ndone.add(1042)\nprint(1042 in done)", "steps": [{"l": 1, "v": {"done": "{}"}, "t": "pusty zbiór", "out": ""}, {"l": 2, "v": {"done": "{1042}"}, "t": "numer zapisany", "out": ""}, {"l": 3, "v": {"done": "{1042}"}, "t": "numer znany", "out": "True"}]}),
            ("tests", "io", [7, 6, 5, 3], {"f": "refund", "rows": [{"in": "1042", "out": "True", "k": "good", "t": "pierwszy raz"}, {"in": "1042", "out": "False", "k": "bad", "t": "już był"}]}),
            ("a", "arrow", None, {"from": "why", "to": "code", "t": "wiersz 4"})],
           [("Najpierw sprawdzenie.", "code", 0, {"c": [2, 3], "n": "już był"}), ("Potem zapis.", "code", 0, {"c": [4, 4]}), ("Kolejność ma znaczenie.", "why", 0), ("Zbiór jest pusty.", "run", 1), ("Numer trafia do zbioru.", "run", 2),
            ("Pierwszy raz zwraca prawdę.", "tests", 1), ("Drugi raz fałsz.", "tests", 2)], by="because"),
    _slide("Powtórka kosztuje 3 ms zamiast 420 ms, bo nie wychodzi do banku.", "Powtórka jest prawie darmowa",
           [("head", "title", [0, 0, 8, 1], {}),
            ("time", "chart", [0, 1, 7, 5], {"as": "bars", "u": "ms", "items": [{"l": "pierwszy zwrot", "v": 420}, {"l": "powtórka", "v": 3}, {"l": "sprawdzenie w bazie", "v": 38}], "mark": 1, "t": "Powtórka nie wychodzi do banku", "from": "made"}),
            ("days", "chart", [7, 1, 5, 4], {"as": "line", "u": "", "items": [{"l": x, "v": v} for x, v in (("pon", 12), ("wt", 14), ("śr", 31), ("czw", 6), ("pt", 4))], "mark": 2, "t": "Podwójne kliknięcia w tygodniu", "from": "made"}),
            ("num", "number", [7, 5, 5, 4], {"v": "31", "u": "kliknięć", "t": "w środę, gdy bank odpowiadał wolno", "vs": [], "from": "made"}, {"tone": "tint"}),
            ("when", "timeline", [0, 6, 7, 3], {"items": [{"at": "10:00:00", "t": "Klient prosi o zwrot", "k": ""}, {"at": "10:00:01", "t": "Bank nie odpowiada", "k": "bad"}, {"at": "10:00:02", "t": "Klient klika drugi raz", "k": ""}, {"at": "10:00:02", "t": "Bramka odmawia", "k": "good"}]})],
           [("Pierwszy zwrot trwa długo.", "time", 1), ("Powtórka trzy milisekundy.", "time", 2), ("W środę kliknięć było najwięcej.", "days", 3), ("Trzydzieści jeden.", "num", 1), ("O dziesiątej klient prosi.", "when", 1), ("Bank milczy.", "when", 2)], by="so"),
    _slide("Dwie prośby naraz obie nie znajdują numeru, jeśli zapis jest za późno.", "Dwie prośby w tej samej chwili",
           [("head", "title", [0, 0, 12, 1], {"over": "gdzie to się psuje"}),
            ("race", "lanes", [0, 1, 7, 8], {"who": ["Prośba A", "Prośba B"], "items": [{"w": 0, "t": "pyta o 1042, nie ma", "at": "1 ms", "k": ""}, {"w": 1, "t": "pyta o 1042, nie ma", "at": "2 ms", "k": "bad"}, {"w": 0, "t": "wysyła 250 zł", "at": "3 ms", "k": ""}, {"w": 1, "t": "wysyła 250 zł", "at": "4 ms", "k": "bad"}]}),
            ("two", "frame", [7, 1, 5, 4], {"t": "bank", "k": "bad"}),
            ("talk", "talk", [7, 1, 5, 4], {"who": ["Sklep", "Bank"], "items": [{"from": 0, "to": 1, "t": "zwrot 1042", "k": ""}, {"from": 0, "to": 1, "t": "zwrot 1042", "k": "bad"}, {"from": 1, "to": 0, "t": "dwa razy 250 zł", "k": "bad"}]}),
            ("end", "statement", [7, 5, 5, 4], {"t": "Zapis musi być [[przed]] wypłatą.", "sub": ""}, {"tone": "ink", "when": "said"})],
           [("Prośba A pyta o numer.", "race", 1), ("Prośba B pyta milisekundę później.", "race", 2), ("Obie wysyłają pieniądze.", "race", 4), ("Bank dostaje dwie prośby.", "talk", 2), ("Zapis musi być przed wypłatą.", "end", 0)], by="but", aha=True),
    _slide("Numery trzymamy w bazie, bo pamięć programu znika po restarcie.", "Gdzie trzymać numery",
           [("head", "title", [0, 0, 12, 1], {}),
            ("pick", "table", [0, 1, 7, 5], {"cols": ["w pamięci", "w bazie"], "rows": [{"l": "Po restarcie", "c": ["znikają", "zostają"]}, {"l": "Czas sprawdzenia", "c": ["3 ms", "38 ms"]}, {"l": "Dwa serwery", "c": ["każdy ma swoje", "wspólne"]}], "pick": 1}),
            ("files", "tree", [7, 1, 5, 5], {"items": [{"p": "shop/payments.py", "t": "sprawdza numer", "k": "changed"}, {"p": "shop/store.py", "t": "trzyma numery", "k": "main"}, {"p": "tests/test_refund.py", "t": "dwa razy to samo", "k": "new"}]}, {"tone": "card"}),
            ("ver", "verdict", [0, 6, 7, 3], {"take": "Baza", "why": "numer musi przeżyć restart", "not": [{"t": "pamięć", "when": "gdy zwrot można powtórzyć"}]}),
            ("floors", "layers", [7, 6, 5, 3], {"items": [{"n": "OrderService", "t": "prosi o zwrot", "k": ""}, {"n": "PaymentGateway", "t": "pilnuje numeru", "k": "main"}, {"n": "OrderStore", "t": "trzyma numery", "k": ""}]})],
           [("Po restarcie pamięć jest pusta.", "pick", 1), ("Baza jest wolniejsza.", "pick", 2), ("Zmienia się jeden plik.", "files", 1), ("Numery trzyma store.", "files", 2), ("Bierzemy bazę.", "ver", 1), ("Bramka stoi pośrodku.", "floors", 2)], by="so"),
    _slide("Agent powiedział, że numer zostaje na zawsze, a kod pokazuje co innego.", "Co było powiedziane, a co jest",
           [("head", "title", [0, 0, 12, 1], {}),
            ("words", "said", [0, 1, 6, 4], {"items": [{"who": "Agent", "t": "Numer zostaje zapisany na zawsze.", "k": "bad"}, {"who": "Kod", "t": "self.done: set[str] = set()", "k": "good"}]}),
            ("things", "figures", [6, 1, 6, 4], {"by": "versus", "items": [{"f": "candle", "n": "pamięć", "t": "gaśnie z programem"}, {"f": "anchor", "n": "baza", "t": "trzyma po restarcie"}]}),
            ("pic", "drawing", [0, 5, 6, 4], {"svg": SVG}),
            ("move", "live", [6, 5, 6, 4], {})],
           [("Agent napisał, że na zawsze.", "words", 1), ("Kod pokazuje zwykły zbiór.", "words", 2), ("Pamięć gaśnie jak świeca.", "things", 1), ("Prośba ma numer.", "pic", 1, {"k": "1042"}), ("Bank jest osobno.", "pic", 2),
            ("Numer przechodzi przez bramkę.", "move", 0, {"v": {"pipe": {"stages": ["sklep", "bramka", "bank"], "item": "1042"}}})], by="but"),
    _slide("Zwrot przechodzi trzy stany, a z oddanego nie ma już drogi.", "Trzy stany zwrotu",
           [("head", "title", [0, 0, 12, 1], {}),
            ("st", "states", [0, 1, 6, 4], {"items": [{"id": "new", "n": "Nowy", "t": "nikt nie płacił"}, {"id": "sent", "n": "Wysłany", "t": "czekamy na bank"}, {"id": "paid", "n": "Oddany", "t": "pieniądze wyszły"}], "moves": [{"from": "new", "to": "sent", "t": "zapis numeru"}, {"from": "sent", "to": "paid", "t": "bank potwierdza"}], "start": "new"}),
            ("sw", "switches", [6, 1, 6, 4], {"on": [{"k": "a", "t": "numer jest zapisany", "at": True}, {"k": "b", "t": "bank potwierdził", "at": False}], "rules": [{"if": "a && b", "t": "nic nie wysyłaj", "k": "good"}, {"if": "a && !b", "t": "zapytaj bank", "k": "bad"}, {"if": "", "t": "wyślij zwrot", "k": "good"}]}),
            ("path", "path", [0, 5, 12, 4], {"stops": [{"n": "Sklep", "t": "prosi o zwrot"}, {"n": "Bramka", "t": "zapisuje numer"}, {"n": "Bank", "t": "oddaje 250 zł"}, {"n": "Klient", "t": "dostaje raz"}], "mark": 1, "k": "good", "t": "Numer 1042 już jest, więc dalej nic nie idzie."})],
           [("Nowy zwrot.", "st", 1), ("Wysłany czeka na bank.", "st", 2), ("Numer zapisany, bank milczy.", "sw", 1), ("Sklep prosi.", "path", 1), ("Bramka zapisuje.", "path", 2)], by="then"),
    _slide("Zmiana to trzy wiersze, a jej wzór pasuje do każdej płatności.", "Zmiana i co z niej zostaje",
           [("head", "title", [0, 0, 12, 1], {}),
            ("d", "diff", [0, 1, 7, 4], {"file": "shop/payments.py", "lines": [{"k": " ", "t": "def refund(self, number, amount):", "n": ""}, {"k": "+", "t": "    if number in self.done:", "n": "już był"}, {"k": "+", "t": "        return False", "n": ""}, {"k": "+", "t": "    self.done.add(number)", "n": "zapis przed wypłatą"}, {"k": " ", "t": "    return self.send('refund', number, amount)", "n": ""}]}),
            ("tr", "trade", [7, 1, 5, 4], {"gain": [{"t": "pieniądze wychodzą raz", "w": 3}], "pay": [{"t": "38 ms na sprawdzenie", "w": 1}], "sum": "zawsze, gdy wychodzą pieniądze"}),
            ("do", "steps", [0, 5, 6, 4], {"items": [{"t": "Zapisz numer w bazie", "code": "store.save(1042)", "ok": "wiersz w tabeli done"}, {"t": "Wyślij zwrot drugi raz", "code": "", "ok": "odpowiedź False"}]}),
            ("came", "came", [6, 5, 6, 4], {"items": [{"k": "done", "t": "Powtórka nic nie wysyła"}, {"k": "open", "t": "Restart nie był sprawdzony"}, {"k": "you", "t": "Wybierz bazę dla numerów"}]})],
           [("Trzy nowe wiersze.", "d", 2), ("Zapis przed wypłatą.", "d", 4), ("Zysk jest duży.", "tr", 1), ("Zapisz numer w bazie.", "do", 1), ("Restart czeka na sprawdzenie.", "came", 2)], by="so", next=["Co przy dwóch bankach?", "Kto czyści stare numery?", "Co po restarcie?"]),
]
PLAN = {"plan": {"title": "Zwrot idzie raz", "kick": "Bramka pamięta numer 1042 i drugi raz nie płaci.", "puzzle": "Dlaczego drugi zwrot nie wychodzi?", "goal": "Wie, gdzie trzymać numery", "ideas": ["numer", "kolejność", "baza"], "terms": []}}


def lines(*of) -> str:
    return "\n".join(json.dumps(o, ensure_ascii=False) for o in of)


def directed(which=range(len(DECK))) -> str:
    return lines(PLAN, {"deck": {"thread": "zwrot 1042 na 250 zł", "look": "mapa zostaje, dalej rośnie"}}, *(DECK[i][0] for i in which))


def written(which=range(len(DECK))) -> str:
    return lines(*(DECK[i][1] for i in which))


def answer(asked: str, which=range(len(DECK))) -> str:
    """What a model says to a question of the page: the plan first, and then the slides of it."""
    return directed(which) if "You are now the director of these slides" in asked else written(which)
