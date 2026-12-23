"""Stand-in for Claude Code: signed in, and it answers everything with one short text. Asked to explain a reply it plays one of
four invented answers: an imagined place, a run of the real thing step by step, a page of blocks for a question that is not about
a course of events, or a sentence about each one on a list."""
import json
import re
import sys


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
     "words": [{"w": "self.done", "is": "zbiór numerów, które już obsłużono"}, {"w": "bramka", "is": "kod, który rozmawia z bankiem"}], "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."},
    {"parts": [{"id": "shop", "n": "sklep", "is": "prosi o zwrot", "f": "stall", "at": [0, 0]}, {"id": "gate", "n": "PaymentGateway", "is": "wysyła zwroty do banku", "f": "gateway", "at": [1, 0]}, {"id": "bank", "n": "bank", "is": "oddaje pieniądze", "f": "bank", "at": [2, 0]}],
     "cases": [{"id": "before", "l": "przed zmianą", "end": "dwa zwroty", "ok": False}, {"id": "after", "l": "po zmianie", "end": "jeden zwrot", "ok": True}], "knob": None},
    {"in": ["before", "after"], "by": "", "at": "żądanie 1", "h": "Sklep prosi o zwrot 1042", "say": "Bramka wysyła zwrot do banku. Bank oddaje 77 zł.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"go": ["gate", "bank"], "t": "zwrot"}, {"put": "bank", "t": "zwrot nr 1"}], "q": "", "c": "", "code": ""},
    {"in": ["before"], "by": "but", "at": "żądanie 2", "h": "Powtórka wychodzi drugi raz", "say": "Sieć zawiodła, więc sklep pyta jeszcze raz. Bramka nie pamięta numeru.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"go": ["gate", "bank"], "t": "zwrot", "k": "bad"}, {"put": "bank", "t": "zwrot nr 2"}, {"set": "bank", "t": "oddał dwa razy", "k": "bad"}], "q": "", "c": "", "code": ""},
    {"in": ["after"], "by": "but", "at": "żądanie 2", "h": "Bramka poznaje numer", "say": "Numer jest już w `self.done`, więc zwrot nie wychodzi.", "do": [{"go": ["shop", "gate"], "t": "zwrot 1042"}, {"stop": ["gate", "bank"], "t": "zwrot"}, {"set": "gate", "t": "zna ten numer", "k": "good"}], "q": "sprawdza teraz", "c": "shop/payments.py", "code": "if number in self.done:\nto jest zmyślona linia"},
    {"rule": "Powtórka jest nieszkodliwa tylko wtedy, gdy ktoś pamięta pierwszą.", "not": "Sam zapis po wysłaniu nie wystarczy.", "next": ["Co po restarcie?", "Kto czyści numery?", "A dwa serwery?"]})


def page(*blocks: dict, came: tuple = ({"k": "open", "t": "Nikt nie mierzył czasu zapisu", "q": ""},)) -> str:
    """What does not run in time is one page. The kinds of blocks are spread over two questions, because a page holds a few."""
    return lines({"kick": "Numer zapisuj w bazie, bo pamięć znika po restarcie."},
                 {"title": "Gdzie trzymać numery", "gist": "Zbiór w pamięci działa tylko do restartu.", "came": list(came), "words": [{"w": "n", "is": "liczba elementów"}], "links": [], "goal": "Zwrot ma iść raz.", "now": "Kod jest poprawiony."},
                 *blocks, {"rule": "Co ma przetrwać restart, musi leżeć na dysku.", "not": "Restart nie jest rzadkością.", "next": ["Jak to wdrożyć?"]})


CHOICE = page(
    {"block": "table", "h": "Trzy miejsca na numer", "cols": ["pamięć", "baza"], "rows": [{"l": "Przetrwa restart?", "c": [{"t": "nie", "k": "bad"}, {"t": "tak", "k": "good"}]}, {"l": "Czas zapisu", "c": [{"t": "od razu", "k": ""}, {"t": "nie wiadomo", "k": "open"}]}], "pick": 1, "why": "Baza, gdy serwer bywa restartowany."},
    {"block": "steps", "h": "Jak to zrobić", "items": [{"t": "Dodaj tabelę na numery.", "code": "python manage.py migrate", "ok": "Widać nową tabelę"}, {"t": "Zapisz numer przed zwrotem.", "code": "", "ok": ""}]},
    {"block": "bars", "h": "Ile zwrotów szło dwa razy", "u": "zł", "items": [{"l": "przed zmianą", "v": 1540, "k": "bad"}, {"l": "po zmianie", "v": 0, "k": ""}]},
    {"block": "text", "h": "A dwa serwery?", "t": "Każdy ma własną pamięć. <b>Baza</b> jest wspólna."})
PARTS = page(
    {"block": "map", "h": "Kto z kim rozmawia", "parts": [{"n": "sklep", "is": "prosi o zwrot"}, {"n": "PaymentGateway", "is": "pamięta numery"}, {"n": "bank", "is": "oddaje pieniądze"}], "links": [{"from": "sklep", "to": "PaymentGateway", "t": "zwrot 1042"}, {"from": "PaymentGateway", "to": "bank", "t": "przelew"}, {"from": "bank", "to": "nikt", "t": "zmyślone"}]},
    {"block": "source", "h": "Co mówi ta linia", "at": "shop/payments.py", "text": "if key in self.done:\n    return", "marks": [{"q": "self.done", "t": "Zbiór numerów już obsłużonych."}, {"q": "tego tu nie ma", "t": "Dopisek do niczego."}]},
    {"block": "list", "h": "Każdy przypadek osobno", "items": [{"n": "pierwszy zwrot", "in": "", "t": "Idzie do banku.", "at": "shop/payments.py", "k": "good"}, {"n": "powtórka", "in": "", "t": "Kończy się od razu.", "at": "", "k": ""}]},
    {"block": "wymyślony", "h": "Nie ma takiej formy"})

GAIN = page(
    {"block": "text", "h": "Czego nie musisz już robić", "t": "Regułę zmieniasz raz, nieco wcześniej."},
    {"block": "pair", "h": "Ta sama wypłata", "task": "Wypłać 200 zł z konta, na którym jest 100 zł", "sides": [
        {"n": "bez klasy", "text": "konto[\"saldo\"] -= 200", "marks": ["-= 200", "tego tu nie ma"], "end": "Saldo -100, nikt nie sprawdził", "k": "bad"},
        {"n": "z klasą", "text": "konto.wyplac(200)", "marks": ["wyplac"], "end": "Odmowa, reguła stoi w 1 miejscu", "k": "good"}]},
    {"block": "pair", "h": "Jedna strona to za mało", "sides": [{"n": "sama", "text": "x"}]}, came=())
HARD = page(
    {"block": "line", "h": "Od 10. roku malejąca jest niższa", "x": "rok", "u": "zł", "from": "sum", "at": {"x": 10, "t": "tu się zrównują"},
     "s": [{"n": "równa", "p": [[1, 2827], [10, 2827], [25, 2827]]}, {"n": "malejąca", "p": [[25, 1427], [1, 3667], [10, 2827], ["x", 5]]}]},
    {"block": "line", "h": "Jeden punkt to nie linia", "s": [{"n": "sam", "p": [[1, 1]]}]},
    {"block": "table", "h": "Granice", "cols": ["TCP", "UDP"], "rows": [{"l": "Nagłówek", "c": [{"t": "20 B"}, {"t": "8 B"}]}], "pick": -1, "why": "", "from": "memory"}, came=())


def each(asked: str) -> str:
    """A line for each of the numbers that were asked for, and what belongs to the first and to the whole list."""
    first, last = map(int, re.search(r"for each of the numbers (\d+) to (\d+)", asked).groups())
    out = [{"kick": "Parcels zaczyna, a Payments rusza pieniądze.", "title": "Consumery paczek"}, {"s": "Payments", "is": "pilnuje pieniędzy"}] if first == 1 else []
    out += [{"i": n, "does": f"Zapisuje zmianę numer {n}.", "owns": f"zapis numer {n}", "care": "Powtórka zapisze to drugi raz." if n == 1 else ""} for n in range(first, last + 1)]
    return lines(*out, *([{"odd": ["Dwa z nich czekają na tę samą wiadomość."], "next": ["Co przy powtórce?"]}] if first == 1 else []))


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
    text = each(asked) if "what it does not say" in asked else (CHOICE if "ASKS: Gdzie trzymać" in asked else PARTS if "ASKS: Z czego" in asked else HARD if "has chosen HARD DATA" in asked else GAIN if "There is no reply" in asked or "has chosen SIMPLE" in asked else MODEL) if "What is this person missing? That decides the form" in asked else WORLD if "taken to an imagined place" in asked else "Invented answer."
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": text}}}))
    print(json.dumps({"type": "result", "is_error": False, "result": text, "usage": {"input_tokens": 5, "output_tokens": 3}}))


if __name__ == "__main__":
    main()
