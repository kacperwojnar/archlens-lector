"""Stand-in for Claude Code: signed in, and it answers everything with one short text. Asked to explain a reply it plays one of
a few invented answers: an imagined place, a deck of cards in the forms that the question needs, one more card for a deck that is
there, or a sentence about each one on a list. An answer comes in pieces, as from the real one."""
import json
import re
import sys
import time


def lines(*objects: dict) -> str:
    return "\n".join(json.dumps(o, ensure_ascii=False) for o in objects) + "\n"


WORLD = lines(
    {"kick": "Powtórka szła drugi raz, bo bramka nie poznawała żądania.", "pull": "Dlaczego bramka zwracała pieniądze dwa razy?"},
    {"world": {"title": "Zwrot tylko raz", "place": "garderoba przed premierą", "gist": "Teraz numer zamówienia jest zapamiętany.", "todo": "Sprawdź, czy klucz przetrwa restart.", "open": "W garderobie wydają kostiumy na kwit.",
               "cast": [{"a": "garderobiana", "r": "PaymentGateway", "f": "person"}, {"a": "kwit", "r": "klucz idempotencji", "f": "ticket"}], "limit": "Prawdziwa bramka nie pamięta twarzy.", "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."}},
    {"by": "", "spot": "lada", "f": "ticket", "h": "Kwit przychodzi pierwszy raz", "k": "Pierwszy zwrot", "q": "zanim wyśle zwrot", "say": "Garderobiana bierze kwit. Wydaje kostium.", "r": "Pierwsze wywołanie `refund` wysyła zwrot.", "c": "shop/payments.py", "who": [0, 1], "aha": False, "v": {"gate": {"item": "kwit", "rule": "nowy?", "ok": True}}},
    {"by": "but", "spot": "wieszak", "f": "key", "h": "Ten sam kwit wraca", "k": "Powtórka", "q": "", "say": "Kwit wraca drugi raz. Garderobiana pokazuje pusty wieszak.", "r": "Drugie wywołanie znajduje numer w `self.done`.", "c": "", "who": [0], "aha": True, "v": {"gate": {"item": "kwit", "rule": "nowy?", "ok": False}}},
    {"next": ["Co po restarcie?", "Kto czyści numery?", "A dwa serwery?"]})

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


def typed(asked: str) -> str:
    """An answer to words of their own, after something was shown. Asked to parrot, it says the first answer again until it is told off."""
    said = asked.split("\nTHE QUESTION\n<question>\n")[1].split("\n</question>")[0]
    if "papuga" in said and "They have read that already" not in asked:
        return SHOTS[""]
    if '{"parts":[{"q":"one thing they asked' in asked:
        return lines({"got": "gdzie trzymać numer i co z dwoma serwerami", "h": "Trzymaj numer w bazie, wtedy przetrwa restart i widzą go oba serwery.", "say": ""},
                     {"parts": [{"q": "Gdzie trzymać numer", "a": "W tabeli obok zamówienia. Baza zapisuje go na dysku, więc po restarcie program nadal wie, że zwrot już poszedł."},
                                {"q": "Dwa serwery naraz", "a": "Kolumna z numerem musi być unikalna. Gdy oba serwery zapisują ten sam numer w tej samej chwili, baza przyjmie tylko pierwszy zapis, a drugi serwer dostanie błąd i nie wyśle pieniędzy."},
                                {"q": "Błąd w połowie", "a": "Zapisz numer ze stanem `w toku`, a po odpowiedzi banku zmień go na `wysłany`. Wtedy widać, które zwroty trzeba sprawdzić."}]},
                     {"tool": ""}, {"move": "Dodaj tabelę na numery zwrotów.", "next": ["Jak wygląda ta tabela?", "Co z numerami w toku?"]})
    return lines({"got": " ".join(said.split()[:8]), "h": f"Nowa odpowiedź: {' '.join(said.split()[:6])}.", "say": f"{said[:160]}."}, {"tool": ""}, {"move": "", "next": []})


def deeper(asked: str) -> str:
    """The depth that was missing, for every card that was listed."""
    depth = re.search(r'"level":"(easy|mid|deep)"', asked)[1]
    return lines(*({"card": n, "level": depth, "say": f"Warunek i wyjątek numer {n}."} for n in range(1, len(re.findall(r"^\d+\. ", asked.split("Write one line for each of them:")[1].split("The forms,")[0], re.M)) + 1)))


def each(asked: str) -> str:
    """A line for each of the numbers that were asked for, and what belongs to the first and to the whole list."""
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


HEAD = {"got": "dlaczego powtórka nie zwraca już pieniędzy", "h": "Bramka pamięta numer, więc drugi zwrot nie wychodzi.", "say": "Numer trafia do `self.done` przed wysłaniem. Po restarcie ta pamięć znika. Powtórka wygląda wtedy jak nowa prośba. Dlatego numer powinien trafić też do bazy. Baza pamięta go po każdym restarcie. Tego zdania nikt nie powinien zobaczyć."}
SMALL = {"tool": "io", "f": "refund", "rows": [{"in": "1042", "out": "zwrot wysłany", "k": "good", "t": "pierwszy raz"}, {"in": "1042", "out": "nic", "k": "", "t": "numer już znany"}]}
SHOTS = {  # one answer in place: by the wish that stands in what is asked
    "": lines(HEAD, {"tool": "path", "stops": [{"n": "sklep", "t": "prosi o zwrot"}, {"n": "PaymentGateway", "t": "zna już numer"}, {"n": "bank", "t": "nic nie dostaje"}], "at": 1, "k": "good", "t": "Tu powtórka się zatrzymuje."}, {"move": "Zdecyduj, gdzie trzymać numery po restarcie.", "next": ["Co po restarcie?", "Kto czyści numery?"]}, {"ex": {"h": "Ten sam numer drugi raz nic nie wysyła.", "tool": SMALL}}),
    "AN EXAMPLE": lines({"got": "prosty przykład", "h": "Zwrot 1042 przychodzi dwa razy, a wychodzi raz.", "say": ""}, SMALL, {"move": "", "next": ["A dwa serwery?"]}),
    "it SIMPLER": lines({"got": "", "h": "Kto raz oddał pieniądze, ten zapisuje to i nie oddaje drugi raz.", "say": ""}, {"tool": "pair", "task": "klient prosi dwa razy", "sides": [{"n": "bez zapisu", "text": "oddaj 77 zł\noddaj 77 zł", "end": "oddane dwa razy", "k": "bad"}, {"n": "z zapisem", "text": "oddaj 77 zł\njuż oddane", "end": "oddane raz", "k": "good"}]}, {"move": "", "next": []}),
    "TO SEE IT": lines({"got": "", "h": "Tu widać, gdzie powtórka się zatrzymuje.", "say": ""}, {"tool": "nothing-like-that"}, {"move": "", "next": []}),
    "to KEEP IT IN THE HEAD": lines({"got": "zapamiętać trzy miejsca na numer", "h": "Numer zwrotu może leżeć w trzech miejscach.", "say": ""}, {"tool": "memo", "by": "word", "word": "KOT", "place": "szatnia w teatrze", "hook": "Kto odda numerek, ten nie dostanie drugiego płaszcza.", "items": [
        {"n": "pamięć procesu", "f": "jar", "x": "tiny", "t": "karteczka w kieszeni szatniarza"}, {"n": "baza", "f": "drum", "x": "", "t": "gruby zeszyt na ladzie"}, {"n": "bramka płatności", "f": "door", "x": "two", "t": "drugie drzwi z własną listą"}]}, {"move": "", "next": []}),
    "THE REASON": lines({"got": "", "h": "Sieć zawiodła po wysłaniu, więc sklep spytał drugi raz.", "say": ""}, {"tool": "chain", "items": [{"t": "Bank oddał pieniądze", "by": ""}, {"t": "odpowiedź nie doszła", "by": "but"}, {"t": "sklep pyta jeszcze raz", "by": "so"}], "cut": 2}, {"move": "", "next": []}),
}
AGAIN = lines({"tool": "path", "stops": [{"n": "sklep", "t": "prosi"}, {"n": "bramka", "t": "zna numer"}, {"n": "bank", "t": "cisza"}], "at": 1, "k": "good", "t": "Dalej nic nie idzie."})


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
    if "SHOT\nSomebody works with a coding agent" in asked:
        wish = next((t for sign, t in SHOTS.items() if sign and f"want {sign}" in asked), "")
        text = AGAIN if "Write ONLY the line of the tool again" in asked else wish or (typed(asked) if "\nTHE QUESTION\n" in asked and "<already_shown>\n" in asked else SHOTS[""])
    elif "<<<DAY" in asked:
        text = day(asked)
    elif "what it does not say" in asked:
        text = each(asked)
    elif "You add to it." in asked:
        text = deeper(asked) if "wants these cards at another depth" in asked else MORE
    elif "That decides the cards" in asked:
        text = next((t for sign, t in (("ASKS: Gdzie trzymać", CHOICE), ("ASKS: Z czego", PARTS), ("has chosen REMIND ME", RECALL), ("has chosen HARD DATA", HARD), ("has chosen SIMPLE", GAIN), ("There is no reply", GAIN)) if sign in asked), MODEL)
    else:
        text = WORLD if "taken to an imagined place" in asked else "Invented answer."
    for i in range(0, len(text), 300):
        if i and "powoli" in asked and "<already_shown>\n" not in asked:  # an answer that takes its time, for whoever asks on before it is done
            sys.stdout.flush()
            time.sleep(1.2)
        print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": text[i:i + 300]}}}))
    print(json.dumps({"type": "result", "is_error": False, "result": text, "usage": {"input_tokens": 5, "output_tokens": 3}}))


if __name__ == "__main__":
    main()
