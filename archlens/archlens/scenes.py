"""Scenes: what moves through the code, told on the map itself.

A lens (lenses.py) is a diagram on a sheet of its own. A scene stays on the map: it names the places where something
happens, what each of them does with it, and the ways between them, in the order in which the code takes them. The page
plays it at any level: between modules when the whole system is on the screen, between members when one class is.

Everything here is read from the model alone. A scene never says what the code does not show; where the trail ends, it ends.

    thing     where one object of the domain is, and what each place does with it
    life      the states of an object or a saga, and what moves it from one to the next
    way       one request from the screen to the store and back
    mail      the messages: who sends, who hears, which one nobody hears
    store     what is written down and what is read back, and by whom
    access    who may come in, and through which gate
    ripple    what feels a change, wave after wave
    between   how one thing leads to another
    part      what comes into one module and what goes out of it
    find      every place where a word stands, when the word is not the name of anything
    tour      the whole project, or the whole change, from the general to the particular
"""
from __future__ import annotations

import re
from collections import defaultdict, deque

from .lenses import ANYONE, FRONT, NOBODY, SIGNED, _carries, _guards, _is_test, _live, _objects, _reach, _roles, _state_sets  # noqa: F401
from .look import Look, simple, words

KINDS = ("tour", "ripple", "thing", "way", "mail", "life", "store", "access", "between", "part", "find")
CARRIER = {"thing": "page", "life": "seal", "way": "ticket", "mail": "envelope", "store": "parcel", "access": "person", "ripple": "bell", "between": "bridge", "part": "gateway", "tour": "map", "find": "loupe"}
ACTS = ("show", "enter", "create", "check", "change", "read", "save", "send", "hear", "form", "carry")
ACT_FIGURE = {"show": "window", "enter": "gateway", "create": "sprout", "check": "scales", "change": "quill", "read": "loupe", "save": "drum", "send": "envelope", "hear": "bell",
              "form": "mask", "carry": "truck"}
MAX_PLACES, MAX_LEGS, MAX_STEPS = 60, 64, 12

TEXT = {
    "en": {
        "t.thing": "Where {0} is", "t.life": "The life of {0}", "t.way": "What happens on “{0}”", "t.mail": "Who tells whom what", "t.mail1": "Who hears about {0}", "t.mail2": "What is announced about {0}",
        "t.store": "Where data is kept", "t.store1": "Where {0} is kept", "t.access": "Who may come in", "t.access1": "Who may reach {0}", "t.ripple": "What this change moves", "t.ripple1": "What feels a change of {0}",
        "t.between": "How {0} leads to {1}", "t.part": "What {0} does for the rest", "t.find": "Where “{0}” stands", "t.tour": "Show me around", "t.tourchange": "Show me the change",
        "a.thing": "where it is", "a.life": "how it lives", "a.way": "what happens to it", "a.mail": "who hears of it", "a.store": "where it is kept", "a.access": "who may", "a.ripple": "what feels a change",
        "whole": "In short", "show": "Screens", "enter": "Ways in", "create": "Made here", "check": "Checks", "change": "Changes", "read": "Reading", "save": "Storing", "send": "Announcing", "hear": "Reacting", "form": "Other forms", "carry": "Use",
        "v.show": "shows it", "v.enter": "way in", "v.create": "makes it", "v.check": "checks it", "v.change": "changes it", "v.read": "reads it", "v.save": "stores it", "v.send": "announces it", "v.hear": "reacts", "v.form": "another form", "v.carry": "uses it",
        "d.show": "People see it here: {0}.", "d.enter": "It comes into the system through: {0}.", "d.create": "It is made here: {0}.", "d.check": "It is checked here: {0}.", "d.change": "Its content changes here: {0}.", "d.read": "It is read by: {0}.",
        "d.save": "It is stored by: {0}.", "d.send": "The rest of the system hears of it from: {0}.", "d.hear": "These places wait for the news and react: {0}.", "d.form": "It also appears in these forms: {0}.", "d.carry": "These places use it: {0}.",
        "s.thing": "You meet {0} in {1}.", "f.enter": "comes in through {0}", "f.change": "changes in {0}", "f.save": "is stored by {0}", "s.facts": "It {0}.", "s.facts2": "It {0} and {1}.", "s.facts3": "It {0}, {1} and {2}.", "s.more": "{0} more are not shown.",
        "s.way": "It takes {0} through {1}.", "s.way1": "The whole way: {0}.", "s.does": "On the way it {0}.", "x.read": "reads data", "x.save": "stores data", "x.send": "announces {0}", "x.check": "checks whether it may", "s.way.end": "The answer returns to whoever asked.", "back": "The answer comes back",
        "s.mail": "{0} travel through the system.", "s.mail1": "It is announced by {0} and heard by {1}.", "s.deaf": "Nobody in this repository reacts to {0}.", "s.mute": "Nothing in this repository sends it. It may come from another system.",
        "s.store": "Data goes through {0}.", "s.store2": "Data lies in {0}. The rest of the code reaches it through {1}.", "o.save": "Stores: {0}.", "o.read": "Reads: {0}.", "o.by": "Used by {0}.",
        "s.access": "{0} lead into the system.", "s.access1": "In the code this is open to: {0}.", "s.free": "Nobody has to sign in for: {0}.", "s.open": "The code shows no check of who comes in here: {0}.", "open": "No check found", "anyone": "Anyone", "signed": "Anyone signed in",
        "can": "{0} may: {1}.", "can.signed": "Being signed in is enough for: {0}.", "can.anyone": "The code lets everybody in on purpose: {0}.",
        "s.ripple": "The change touches {0} and can be felt in {1} more.", "s.ripple0": "The change touches {0}. Nothing else in this repository uses them.", "s.ripple1": "Change it, and {0} can feel it.", "s.none": "Nothing else in this repository uses it.",
        "w.0": "What changed", "w.0b": "It starts here", "w.1": "Feels it first", "w.2": "Feels it next", "w.3": "Further away", "w.end": "Where people will notice", "r.0": "Changed: {0}.", "r.0b": "Say this changes: {0}.", "r.1": "They use it directly: {0}.", "r.2": "They use the places from the step before: {0}.", "r.3": "The change can reach as far as: {0}.", "r.end": "People can notice the change here: {0}.",
        "s.between": "{0} leads to {1} in {2}.", "s.apart": "The code shows no way from {0} to {1}.", "s.joint": "Neither calls the other. What joins them is {0}.", "s.find": "This word stands in {0}, in {1}.", "l.find": "Here: {0}.",
        "s.part": "Inside: {0}.", "s.part.in": "It serves {0}.", "s.part.out": "It needs {0}.", "s.part.alone": "Nobody here uses it from outside.", "p.in": "Who needs it", "p.out": "What it needs", "p.core": "The heart of it", "l.core": "Most connections go through: {0}.", "l.in": "From outside, these reach for it: {0}.", "l.out": "It reaches out to: {0}.",
        "s.life": "It passes through {0}.", "s.life.first": "It begins as {0}.", "s.life.last": "It ends as {0}.", "any": "any state", "start": "Start", "end": "End", "moves": "{0} turns {1} into {2}.", "moves.any": "{0} sets {1}, whatever the state before.", "moves.but": "{0} sets {1} from any state except {2}.", "noguard": "It does not check the state first.",
        "hears": "When {0} arrives, it goes from {1} to {2}.", "hears.first": "{0} starts it. The first state is {1}.", "hears.last": "When {0} arrives, it is over.",
        "h.call": "{0} takes over", "h.screen": "On the screen", "h.http": "A request to the server", "h.read": "Data is read", "h.save": "Data is stored", "h.store": "Data in {0}", "h.check": "A check: {0}", "h.create": "A new {0}", "h.change": "{0} changes",
        "h.message": "The news: {0}", "h.lost": "Nobody hears: {0}", "how.screen": "Somebody uses the screen {0}. That starts {1}.",
        "how.call": "{0} hands the work to {1}.", "how.read": "{0} reads data through {1}.", "how.save": "{0} stores data through {1}.", "how.check": "{0} first checks: {1}.", "how.create": "{0} makes a new {1}.", "how.change": "{0} changes the object: {1}.", "how.http": "{0} sends a request over the network, and {1} takes it.",
        "how.message": "{0} announces {2}. It is heard by {1}.", "how.lost": "{0} announces {2}, but nobody in this repository reacts.", "how.store": "The data lies in {1}.",
        "tour.parts": "What it is made of", "tour.parts.s": "The system has {0}. The biggest: {1}.", "tour.in": "How people get in", "tour.in.s": "People and other systems come in through {0}.", "tour.in.s2": "People see {1}, and requests come in through {0}.", "tour.thing": "What it is all about", "tour.thing.s": "Most of the code turns around {0}: you meet it in {1}.",
        "tour.way": "One thing from start to end", "tour.mail": "What the parts tell each other", "tour.store": "Where the data stays", "tour.risk": "Worth checking", "tour.where": "Where it changed", "tour.where.s": "The change touches {0} in {1}: {2}.", "tour.new": "What is new", "tour.new.s": "It adds: {0}.", "tour.other": "What works differently", "tour.other.s": "Rewritten: {0}.",
        "tour.gone": "What is gone", "tour.gone.s": "Removed: {0}.", "tour.feel": "What can feel it", "and": "and {0} more", "&": "and",
    },
    "pl": {
        "t.thing": "Gdzie jest {0}", "t.life": "Jak żyje {0}", "t.way": "Co się dzieje przy „{0}”", "t.mail": "Kto komu co mówi", "t.mail1": "Kto słyszy o {0}", "t.mail2": "Co system ogłasza o {0}",
        "t.store": "Gdzie leżą dane", "t.store1": "Gdzie zapisuje się {0}", "t.access": "Kto może wejść", "t.access1": "Kto ma dostęp do {0}", "t.ripple": "Co porusza ta zmiana", "t.ripple1": "Co poczuje zmianę w {0}",
        "t.between": "Jak {0} prowadzi do {1}", "t.part": "Co {0} robi dla reszty", "t.find": "Gdzie jest „{0}”", "t.tour": "Oprowadź mnie", "t.tourchange": "Oprowadź mnie po zmianie",
        "a.thing": "gdzie jest", "a.life": "jak żyje", "a.way": "co się z tym dzieje", "a.mail": "kto o tym słyszy", "a.store": "gdzie się zapisuje", "a.access": "kto może", "a.ripple": "co poczuje zmianę",
        "whole": "W skrócie", "show": "Ekrany", "enter": "Wejścia", "create": "Powstawanie", "check": "Sprawdzanie", "change": "Zmiany", "read": "Odczyt", "save": "Zapis", "send": "Ogłaszanie", "hear": "Reakcje", "form": "Inne postacie", "carry": "Użycie",
        "v.show": "pokazuje", "v.enter": "wejście", "v.create": "tworzy", "v.check": "sprawdza", "v.change": "zmienia", "v.read": "czyta", "v.save": "zapisuje", "v.send": "ogłasza", "v.hear": "reaguje", "v.form": "inna postać", "v.carry": "używa",
        "d.show": "Tu widzą to ludzie: {0}.", "d.enter": "Tędy wchodzi do systemu: {0}.", "d.create": "Tu powstaje: {0}.", "d.check": "Tu jest sprawdzane: {0}.", "d.change": "Tu zmienia się treść: {0}.", "d.read": "Odczytuje to: {0}.",
        "d.save": "Zapisuje to: {0}.", "d.send": "Reszta systemu dowiaduje się o tym od: {0}.", "d.hear": "Te miejsca czekają na wiadomość i reagują: {0}.", "d.form": "Występuje też w takich postaciach: {0}.", "d.carry": "Korzystają z tego: {0}.",
        "s.thing": "{0} spotkasz w {1}.", "f.enter": "wchodzi do systemu {0}", "f.change": "zmienia się w {0}", "f.save": "zapisuje się przez {0}", "s.facts": "{0}.", "s.facts2": "{0} i {1}.", "s.facts3": "{0}, {1} i {2}.", "s.more": "Nie zmieściło się jeszcze: {0}.",
        "s.way": "To {0} przez {1}.", "s.way1": "Cała droga: {0}.", "s.does": "Po drodze system {0}.", "x.read": "wczytuje dane", "x.save": "zapisuje dane", "x.send": "ogłasza {0}", "x.check": "sprawdza, czy wolno", "s.way.end": "Odpowiedź wraca do tego, kto pytał.", "back": "Odpowiedź wraca",
        "s.mail": "Po systemie krąży {0}.", "s.mail1": "Ogłasza to {0}. Reaguje na to {1}.", "s.deaf": "Nikt w tym repozytorium nie reaguje na {0}.", "s.mute": "Nic w tym repozytorium tego nie wysyła. Może przychodzić z innego systemu.",
        "s.store": "Dane przechodzą przez {0}.", "s.store2": "Dane leżą w {0}. Reszta kodu sięga po nie przez {1}.", "o.save": "Zapisuje: {0}.", "o.read": "Czyta: {0}.", "o.by": "Korzysta z tego {0}.",
        "s.access": "Do systemu prowadzi {0}.", "s.access1": "Według kodu może to zrobić: {0}.", "s.free": "Bez logowania można: {0}.", "s.open": "Kod nie pokazuje, kto może tu wejść: {0}.", "open": "Nie widać sprawdzenia", "anyone": "Każdy", "signed": "Każdy zalogowany",
        "can": "{0} może: {1}.", "can.signed": "Wystarczy się zalogować: {0}.", "can.anyone": "Kod celowo wpuszcza każdego: {0}.",
        "s.ripple": "Zmiana dotyka {0} i może być odczuwalna w {1}.", "s.ripple0": "Zmiana dotyka {0}. Nic innego w tym repozytorium z nich nie korzysta.", "s.ripple1": "Gdy to się zmieni, może to poczuć {0}.", "s.none": "Nic innego w tym repozytorium z tego nie korzysta.",
        "w.0": "Co się zmieniło", "w.0b": "Tu się zaczyna", "w.1": "Poczuje od razu", "w.2": "Poczuje chwilę później", "w.3": "Jeszcze dalej", "w.end": "Gdzie zauważą to ludzie", "r.0": "Zmienione: {0}.", "r.0b": "Załóżmy, że zmienia się: {0}.", "r.1": "Korzystają z tego wprost: {0}.", "r.2": "Korzystają z miejsc z poprzedniego kroku: {0}.", "r.3": "Zmiana może dotrzeć aż tutaj: {0}.", "r.end": "Tutaj zmianę mogą zauważyć ludzie: {0}.",
        "s.between": "{0} prowadzi do {1} w {2}.", "s.apart": "Kod nie pokazuje drogi od {0} do {1}.", "s.joint": "Żadne nie wywołuje drugiego. Łączy je {0}.", "s.find": "To słowo jest w {0}, w {1}.", "l.find": "Tutaj: {0}.",
        "s.part": "W środku: {0}.", "s.part.in": "Służy: {0}.", "s.part.out": "Potrzebuje: {0}.", "s.part.alone": "Nikt z zewnątrz tu z niego nie korzysta.", "p.in": "Kto go potrzebuje", "p.out": "Czego potrzebuje", "p.core": "Serce modułu", "l.core": "Najwięcej połączeń przechodzi przez: {0}.", "l.in": "Z zewnątrz sięgają po niego: {0}.", "l.out": "Sam sięga po: {0}.",
        "s.life": "Przechodzi przez {0}.", "s.life.first": "Zaczyna jako {0}.", "s.life.last": "Kończy jako {0}.", "any": "dowolny stan", "start": "Początek", "end": "Koniec", "moves": "{0} zmienia {1} na {2}.", "moves.any": "{0} ustawia {1} niezależnie od tego, co było wcześniej.", "moves.but": "{0} ustawia {1} z każdego stanu oprócz: {2}.", "noguard": "Nie sprawdza przedtem stanu.",
        "hears": "Gdy nadejdzie {0}, przechodzi z {1} do {2}.", "hears.first": "Zaczyna się od {0}. Pierwszy stan to {1}.", "hears.last": "Gdy nadejdzie {0}, wszystko się kończy.",
        "h.call": "{0} przejmuje pracę", "h.screen": "Na ekranie", "h.http": "Zapytanie do serwera", "h.read": "Odczyt danych", "h.save": "Zapis danych", "h.store": "Dane w {0}", "h.check": "Sprawdzenie: {0}", "h.create": "Powstaje {0}", "h.change": "Zmienia się {0}",
        "h.message": "Ogłoszenie: {0}", "h.lost": "Nikt nie słucha: {0}", "how.screen": "Ktoś używa ekranu {0}. To uruchamia {1}.",
        "how.call": "{0} przekazuje pracę dalej: {1}.", "how.read": "{0} wczytuje dane przez {1}.", "how.save": "{0} zapisuje dane przez {1}.", "how.check": "{0} najpierw sprawdza: {1}.", "how.create": "{0} tworzy {1}.", "how.change": "{0} zmienia obiekt: {1}.", "how.http": "{0} wysyła zapytanie przez sieć, a odbiera je {1}.",
        "how.message": "{0} ogłasza {2}. Reaguje na to {1}.", "how.lost": "{0} ogłasza {2}, ale nikt w tym repozytorium na to nie reaguje.", "how.store": "Dane leżą w {1}.",
        "tour.parts": "Z czego to się składa", "tour.parts.s": "System ma {0}. Największe: {1}.", "tour.in": "Którędy się wchodzi", "tour.in.s": "Ludzie i inne systemy wchodzą {0}.", "tour.in.s2": "Ludzie widzą {1}, a żądania wchodzą {0}.", "tour.thing": "O co tu chodzi", "tour.thing.s": "Najwięcej kręci się wokół {0}: spotkasz to w {1}.",
        "tour.way": "Jedna sprawa od początku do końca", "tour.mail": "Co części mówią sobie nawzajem", "tour.store": "Gdzie zostają dane", "tour.risk": "Co warto sprawdzić", "tour.where": "Gdzie jest zmiana", "tour.where.s": "Zmiana dotyka {0} w {1}: {2}.", "tour.new": "Co doszło", "tour.new.s": "Doszło: {0}.", "tour.other": "Co działa inaczej", "tour.other.s": "Przerobione: {0}.",
        "tour.gone": "Czego już nie ma", "tour.gone.s": "Usunięte: {0}.", "tour.feel": "Co może to poczuć", "and": "i jeszcze {0}", "&": "i",
    },
}
# one, a few, many; the forms after "in" and "through" are words of their own in Polish
FORMS = {
    "en": {"place": ("place", "places"), "module": ("module", "modules"), "step": ("step", "steps"), "way": ("way in", "ways in"), "message": ("kind of message", "kinds of messages"), "state": ("state", "states"), "screen": ("screen", "screens"), "type": ("class", "classes")},
    "pl": {"place": ("miejsce", "miejsca", "miejsc"), "place.of": ("miejsca", "miejsc", "miejsc"), "place.in": ("miejscu", "miejscach", "miejscach"), "place.next": ("kolejnym miejscu", "kolejnych miejscach", "kolejnych miejscach"), "module": ("moduł", "moduły", "modułów"), "module.in": ("module", "modułach", "modułach"),
           "step": ("krok", "kroki", "kroków"), "step.in": ("kroku", "krokach", "krokach"), "way": ("wejście", "wejścia", "wejść"), "way.by": ("wejściem", "wejściami", "wejściami"), "message": ("rodzaj wiadomości", "rodzaje wiadomości", "rodzajów wiadomości"), "state": ("stan", "stany", "stanów"),
           "screen": ("ekran", "ekrany", "ekranów"), "type": ("klasa", "klasy", "klas")},
}


def many(lang: str, n: int, what: str) -> str:
    """5 places, 1 place; 5 miejsc, 2 miejsca, 1 miejsce."""
    if not str(lang).lower().startswith("pl"):
        one, more = FORMS["en"][what.partition(".")[0]]
        return f"{n} {one if n == 1 else more}"
    one, few, more = FORMS["pl"].get(what) or FORMS["pl"][what.partition(".")[0]]
    return f"{n} {one if n == 1 else few if 2 <= n % 10 <= 4 and not 12 <= n % 100 <= 14 else more}"


def say(lang: str, key: str, *args) -> str:
    text = TEXT["pl" if str(lang).lower().startswith("pl") else "en"][key]
    return text.format(*args) if args else text


def listed(lang: str, names, most: int = 4) -> str:
    names = list(dict.fromkeys(names))
    return ", ".join(names[:most]) + " " + say(lang, "and", len(names) - most) if len(names) > most else joined(lang, names)


def joined(lang: str, parts: list[str]) -> str:
    """a, b and c"""
    return parts[0] if len(parts) == 1 else ", ".join(parts[:-1]) + f" {say(lang, '&')} " + parts[-1] if parts else ""


def short(look: Look, ref: str) -> str:
    """A place in a sentence or a title: Invoice, Invoice.Cancel, InvoiceList."""
    m = look.members.get(ref)
    t = look.types.get(m["t"] if m else ref) or {}
    if not m:
        return typename(t) if t else ref
    return m["name"] if t.get("synthetic") or m["kind"] == "component" or is_screen(t) else typename(t) if m["kind"] == "ctor" else f"{typename(t)}.{m['name']}"


def spoken(name: str) -> str:
    """submitInvoice -> Submit invoice: a name of the code the way somebody would say it."""
    parts = re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", name)
    text = " ".join(w if len(w) > 1 and w.isupper() else w.lower() for w in parts)
    return text[:1].upper() + text[1:] or name


# --- what the scenes read again and again ----------------------------------------------------------------------
STORE = re.compile(r"(?i)(repositor(?:y|ies)|store|dao|storage|dbcontext|database|gateway_?db)$")
SAVES = re.compile(r"^_?(?i:save|store|add|insert|create|update|upsert|delete|remove|put|set|write|persist|commit|append|replace|mark)")
READS = re.compile(r"^(?i:get|find|load|fetch|list|search|query|read|select|count|exists|has|by|lookup)")
CHECKS = re.compile(r"^(?i:can|check|validate|ensure|verify|guard|assert|is|must|require)(?=[A-Z_]|$)")


def memo(look: Look, key, make):
    """Scenes of one model share what they had to work out once."""
    kept = look.__dict__.setdefault("_scene_memo", {})
    if key not in kept:
        kept[key] = make()
    return kept[key]


def text_of(look: Look, m: dict) -> str:
    return memo(look, ("text", m["id"]), lambda: "\n".join(x for _, x in look.body(m)))


def live(look: Look) -> dict[str, dict]:
    return memo(look, "live", lambda: {t["id"]: t for t in _live(look)})


def objects(look: Look) -> list[tuple[int, dict]]:
    return memo(look, "objects", lambda: _objects(look))


def reach(look: Look, t: dict) -> dict[str, list[str]]:
    return memo(look, ("reach", t["id"]), lambda: _reach(look, t))


def state_sets(look: Look) -> list[dict]:
    return memo(look, "states", lambda: _state_sets(look))


def typename(t: dict) -> str:
    return t["file"].rsplit("/", 1)[-1] if t.get("synthetic") else simple(t["name"])


def is_store(look: Look, t: dict) -> bool:
    if set(t.get("stereo") or []) & {"repository", "db"}:
        return True
    return t["kind"] != "interface" and bool(STORE.search(simple(t["name"]))) and "message" not in (t.get("stereo") or [])


def is_screen(t: dict, m: dict | None = None) -> bool:
    return "ui" in (t.get("stereo") or []) or bool(m and m["kind"] == "component") or (t.get("lang") in ("tsx", "jsx"))


def implementations(look: Look) -> dict[str, list[str]]:
    """interface member -> the members that really run when it is called."""
    def make() -> dict[str, list[str]]:
        out: dict[str, list[str]] = defaultdict(list)
        for (s, target), e in look.edges.items():
            t = look.types.get(target)
            if not t or "implements" not in e["k"] and not ("inherits" in e["k"] and "abstract" in (t.get("mods") or [])) or s not in live(look):
                continue
            own = {m["name"]: m["id"] for m in look.of.get(s) or [] if m.get("status") != "removed"}
            for m in look.of.get(target) or []:
                if m["name"] in own:
                    out[m["id"]].append(own[m["name"]])
        return out
    return memo(look, "impl", make)


def hops(look: Look, mid: str) -> list[dict]:
    """What a member does next, in the order of its lines: calls (through an interface into what implements it), requests to a
    route of this repository, and messages with everybody who hears them."""
    def make() -> list[dict]:
        m, out, seen = look.members.get(mid) or {}, [], set()
        impl = implementations(look)
        for c in m.get("calls") or []:
            target = c[4]
            if not target or target == mid or target not in look.members or look.members[target].get("status") == "removed":
                continue
            real = impl.get(target) or [target]
            for r in real[:2]:
                if r in seen or look.members[r]["t"] not in live(look):
                    continue
                seen.add(r)
                out.append({"to": r, "how": "call", "line": c[2] or 0, "label": "", "via": target if r != target else ""})
        for target, n, route in look.http.get(mid) or []:
            if target not in seen and (look.members.get(target) or {}).get("t") in live(look):
                seen.add(target)
                out.append({"to": target, "how": "http", "line": n, "label": route, "via": ""})
        for msg, _ in m.get("pub") or []:
            line = next((n for n, x in look.body(m) if re.search(rf"\b{re.escape(simple(msg))}\b", x)), m.get("line") or 0)
            heard = [t for t in dict.fromkeys(look.cons.get(msg) or []) if t in live(look)]
            if ("msg", msg) in seen:
                continue
            seen.add(("msg", msg))
            for t in heard or [None]:
                out.append({"to": (look.entry(t) or t) if t else None, "how": "message", "line": line, "label": simple(msg), "via": ""})
        out.sort(key=lambda h: h["line"])
        return out
    return memo(look, ("hops", mid), make)


def arrivals(look: Look) -> dict[str, list[tuple[str, str]]]:
    """member (or a type that hears without a method of its own) -> [(who leads to it, how)]."""
    def make() -> dict[str, list[tuple[str, str]]]:
        out: dict[str, list[tuple[str, str]]] = defaultdict(list)
        for mid, m in look.members.items():
            if m.get("status") == "removed" or m["t"] not in live(look):
                continue
            for h in hops(look, mid):
                if h["to"]:
                    out[h["to"]].append((mid, h["how"]))
        return out
    return memo(look, "arrivals", make)


def is_entry(look: Look, mid: str) -> bool:
    m = look.members.get(mid) or {}
    return bool(m.get("ep")) or m.get("kind") == "main"


def lead_in(look: Look, mid: str, limit: int = 7) -> list[str]:
    """The shortest way from an entrance (a route, a screen that calls it, a handler) to this member, the entrance first."""
    before = arrivals(look)
    prev: dict[str, str | None] = {mid: None}
    queue, best = deque([(mid, 0)]), None
    while queue:
        cur, d = queue.popleft()
        if cur != mid and is_entry(look, cur):
            best = cur
            break
        if d >= limit:
            continue
        for source, how in before.get(cur) or []:
            if source not in prev and how != "message":
                prev[source] = cur
                queue.append((source, d + 1))
    if best is None:
        best = next((x for x in reversed(list(prev)) if x != mid), mid) if len(prev) > 1 else mid
    screen = next((s for s, how in before.get(best) or [] if how == "http"), None)
    chain, x = [], best
    while x:
        chain.append(x)
        x = prev.get(x)
    return ([screen] if screen and screen not in chain else []) + chain


def quiet(look: Look, mid: str) -> bool:
    """A step nobody would tell: a small helper of the same class, a property, a bare record."""
    m = look.members.get(mid) or {}
    t = look.types.get(m.get("t") or "") or {}
    return m.get("kind") in ("property", "field", "enum", "event") or m.get("kind") == "ctor" and bool({"message"} & set(t.get("stereo") or []))


# --- writing a scene down --------------------------------------------------------------------------------------
class Scene:
    def __init__(self, look: Look, lang: str, sid: str, title: str, figure: str = ""):
        self.look, self.lang = look, lang
        self.id, self.kind, self.title = sid, sid.partition(":")[0], title
        self.figure = figure or CARRIER.get(self.kind, "")
        self.places: dict[str, dict] = {}
        self.legs: list[dict] = []
        self.steps: list[dict] = []
        self.left = 0
        self.more: dict = {}
        self._by: dict[tuple, str] = {}

    def place(self, ref: str, act: str = "", **more) -> str | None:
        """The place of a member or a type; asked for twice, it stays one and learns the second act."""
        look = self.look
        item = look.members.get(ref) or look.types.get(ref)
        if not item:
            return None
        if ref in self._by:
            p = self.places[self._by[ref]]
        else:
            if len(self.places) >= MAX_PLACES:
                self.left += 1
                return None
            at = look.place(item)
            pid = f"p{len(self.places)}"
            t = look.types.get(at["t"]) or {}
            p = {"id": pid, "t": at["t"], "m": at["m"], "name": self.called(item, at, t), "file": at["file"], "line": at["line"],
                 "act": "", "acts": [], "status": at["status"] or None}
            if item.get("ep"):
                p["route"] = " ".join(item["ep"][0][:2])
            self.places[pid] = p
            self._by[ref] = pid
        if act and act not in p["acts"]:
            p["acts"].append(act)
            p["act"] = p["act"] or act
        p.update({k: v for k, v in more.items() if v not in (None, "")})
        return p["id"]

    @staticmethod
    def called(item: dict, at: dict, t: dict) -> str:
        if not at["m"] or item.get("kind") == "ctor" or item["name"].startswith("<"):
            return typename(t)
        return item["name"] if t.get("synthetic") else at["name"]

    def leg(self, a: str | None, b: str | None, how: str = "call", label: str = "", **more) -> str | None:
        """The way from one place to another. Without b it leads nowhere; without a it comes from outside."""
        if a == b or len(self.legs) >= MAX_LEGS:
            return None
        same = next((x for x in self.legs if (x["from"], x["to"], x["how"], x["label"]) == (a, b, how, label)), None)
        if same:
            return same["id"]
        leg = {"id": f"l{len(self.legs)}", "from": a, "to": b, "how": how, "label": label, **{k: v for k, v in more.items() if v not in (None, "")}}
        self.legs.append(leg)
        return leg["id"]

    def step(self, h: str, text: str, show=(), legs=(), **more) -> None:
        self.steps.append({"h": h, "say": text, "show": [x for x in dict.fromkeys(show) if x], "legs": [x for x in dict.fromkeys(legs) if x], **{k: v for k, v in more.items() if v not in (None, "")}})

    def name(self, pid: str | None) -> str:
        return self.places[pid]["name"] if pid in self.places else "?"

    def who(self, pid: str | None) -> str:
        """The class of a place: enough to say who does something."""
        p = self.places.get(pid)
        if not p:
            return "?"
        t = self.look.types.get(p["t"]) or {}
        return p["name"] if t.get("synthetic") or is_screen(t) else typename(t)

    def tell(self, ids, most: int = 5) -> str:
        """Places as people list them: InvoiceService (Approve, Cancel), Invoice (Pay)."""
        by: dict[str, list[str]] = {}
        for p in [self.places[i] for i in dict.fromkeys(ids) if i in self.places]:
            t = self.look.types.get(p["t"]) or {}
            if p.get("route"):
                by.setdefault(way_name(self.look, p["m"]), [])
            elif t.get("synthetic") or is_screen(t) or p["name"] == typename(t):
                by.setdefault(p["name"], [])
            else:
                by.setdefault(typename(t), []).append(p["name"].rsplit(".", 1)[-1])
        rows = [k + (f" ({', '.join(list(dict.fromkeys(v))[:4])}{'…' if len(set(v)) > 4 else ''})" if v else "") for k, v in by.items()]
        return ", ".join(rows[:most]) + (" " + say(self.lang, "and", len(rows) - most) if len(rows) > most else "")

    def done(self) -> dict:
        acts = defaultdict(int)
        for p in self.places.values():
            for a in p["acts"]:
                acts[a] += 1
        out = {"id": self.id, "kind": self.kind, "title": self.title, "figure": self.figure, "lang": self.lang, "places": list(self.places.values()), "legs": self.legs, "steps": self.steps[:MAX_STEPS + 1],
               "say": self.steps[0]["say"] if self.steps else "", "left": self.left,
               "acts": [{"id": a, "title": say(self.lang, a), "verb": say(self.lang, "v." + a), "figure": ACT_FIGURE[a], "n": acts[a]} for a in ACTS if acts.get(a)], **self.more}
        return out


# --- one request, or anything that starts somewhere ------------------------------------------------------------
def walk(look: Look, start: str, most: int = 22, depth: int = 7) -> list[dict]:
    """The hops from a member in the order the code takes them: into a call, back, into the next one. A message goes to all its
    listeners at once, so those hops share a turn."""
    out: list[dict] = []
    seen = {start}

    def go(mid: str, d: int) -> None:
        if d >= depth or len(out) >= most:
            return
        rows = hops(look, mid)
        told = set()
        for h in rows:
            if len(out) >= most:
                return
            to = h["to"]
            if h["how"] == "message":
                if h["label"] in told:
                    continue
                told.add(h["label"])
                crowd = [x for x in rows if x["how"] == "message" and x["label"] == h["label"]]
                turn = len({x["turn"] for x in out})
                for x in crowd:
                    out.append({**x, "from": mid, "turn": turn, "depth": d})
                for x in crowd:
                    if x["to"] and x["to"] in look.members and x["to"] not in seen:
                        seen.add(x["to"])
                        go(x["to"], d + 1)
                continue
            if quiet(look, to):
                continue
            again = to in seen
            inside = look.members[to]["t"] == look.members[mid]["t"]
            if again and inside:
                continue
            if any(x["from"] == mid and x["to"] == to for x in out):
                continue
            nothing = inside and not hops(look, to)
            if not nothing:
                out.append({**h, "from": mid, "turn": len({x["turn"] for x in out}), "depth": d})
            if not again:
                seen.add(to)
                go(to, d + 1)

    go(start, 0)
    return out


def store_act(look: Look, m: dict) -> str:
    return "read" if READS.match(m["name"]) else "save"


def role_of(look: Look, mid: str) -> str:
    """What a stop on the way is for, seen from the way itself."""
    m = look.members.get(mid) or {}
    t = look.types.get(m.get("t") or mid) or {}
    if m.get("ep"):
        return "enter"
    if is_screen(t, m):
        return "show"
    if is_store(look, t) and m:
        return store_act(look, m)
    if m.get("pub"):
        return "send"
    if t.get("consumes"):
        return "hear"
    if m and CHECKS.match(m["name"]):
        return "check"
    return "carry"


def database_of(look: Look, tid: str) -> str | None:
    """The database class a repository leans on."""
    t = look.types.get(tid) or {}
    if "db" in (t.get("stereo") or []) or not is_store(look, t):
        return None
    return next((b for (a, b) in look.edges if a == tid and b in live(look) and "db" in (look.types[b].get("stereo") or [])), None)


def put_walk(sc: Scene, chain: list[str], most: int = 22) -> list[list[str]]:
    """Writes the way through `chain` and on from its end. Returns the legs, turn by turn."""
    look, turns = sc.look, []
    for a, b in zip(chain, chain[1:]):
        h = next((x for x in hops(look, a) if x["to"] == b), None) or {"how": "call", "label": ""}
        leg = sc.leg(sc.place(a, role_of(look, a)), sc.place(b, role_of(look, b)), h["how"], h["label"])
        if leg:
            turns.append([leg])
    start = chain[-1]
    sc.place(start, role_of(look, start))
    by_turn: dict[int, list[str]] = defaultdict(list)
    for h in walk(look, start, most):
        a = sc.place(h["from"], role_of(look, h["from"]))
        b = sc.place(h["to"], role_of(look, h["to"])) if h["to"] else None
        if not a or h["to"] and not b:
            continue
        leg = sc.leg(a, b, "lost" if not h["to"] else h["how"], h["label"], via=look.label(h["via"]) if h["via"] else "")
        if leg:
            by_turn[h["turn"]].append(leg)
            db = database_of(look, look.members[h["to"]]["t"]) if h["to"] in look.members else None
            if db and not any(x["to"] == sc._by.get(db) for x in sc.legs):
                last = sc.leg(b, sc.place(db, store_act(look, look.members[h["to"]])), "store")
                if last:
                    by_turn[h["turn"] + .5].append(last)
    return turns + [by_turn[k] for k in sorted(by_turn)]


def manner(sc: Scene, leg: dict) -> str:
    """What really happens on a leg. A call is seldom only a call: it reads, stores, checks, makes or changes something."""
    how, a, b = leg["how"], leg["from"], leg["to"]
    if how in ("feel", "walk"):
        return "call"
    if how != "call" or not b:
        return how
    acts, t = sc.places[b]["acts"], sc.look.types.get(sc.places[b]["t"]) or {}
    if a in sc.places and is_screen(t) and is_screen(sc.look.types.get(sc.places[a]["t"]) or {}):
        return "screen"
    if a in sc.places and sc.places[a]["t"] == sc.places[b]["t"]:
        return "call"
    target = sc.look.members.get(sc.places[b]["m"] or "") or {}
    return next((x for x in ("read", "save", "check") if x in acts), "create" if target.get("kind") == "ctor" else "change" if t and target.get("id") in mutators(sc.look, t) else "call")


def tell_leg(sc: Scene, leg: dict) -> str:
    """One leg as a sentence: who does it, and what the other end is for."""
    how, a, b = manner(sc, leg), leg["from"], leg["to"]
    return say(sc.lang, "how." + how, sc.who(a) if a else "", sc.name(b) if how in ("call", "check", "change", "create") else sc.who(b) if b else "", leg["label"])


def head_leg(sc: Scene, leg: dict) -> str:
    """The same as a heading: the thing that happens, and only then the name from the code."""
    how, b = manner(sc, leg), leg["to"]
    return say(sc.lang, "h." + how, leg["label"] if how in ("message", "lost") else sc.who(b) if b else "")


def way_rank(look: Look, mid: str) -> tuple:
    got = walk(look, mid)
    kinds = {h["how"] for h in got}
    stops = {look.members[h["to"]]["t"] for h in got if h["to"] in look.members}
    m = look.members[mid]
    return (bool(m.get("status")), ("message" in kinds) * 2 + any(is_store(look, look.types[t]) for t in stops) * 2 + bool(m.get("ep")) + ("http" in kinds or any(h == "http" for _, h in arrivals(look).get(mid) or [])), min(len(stops), 9))


def entrances(look: Look) -> list[str]:
    """The places where something begins, the ones with the most to tell first."""
    def make() -> list[str]:
        eps = [m["id"] for m in look.members.values() if m.get("ep") and m.get("status") != "removed" and m["t"] in live(look)]
        # the way of a page that only exists as a file begins in what it calls
        eps = [i for i in eps if (look.members[i]["ep"][0][0] or "") != "PAGE" or hops(look, i)]
        if not eps:
            before = arrivals(look)
            eps = [m["id"] for m in look.members.values() if m["t"] in live(look) and m.get("status") != "removed" and m["kind"] in ("main", "method", "function", "component") and hops(look, m["id"]) and not before.get(m["id"])]
        return sorted(eps, key=lambda i: way_rank(look, i), reverse=True)
    return memo(look, "entrances", make)


def way_name(look: Look, mid: str) -> str:
    """What somebody does when they come in here: Cancel invoice. A handler without a name of its own keeps its address."""
    m = look.members[mid]
    t = look.types.get(m["t"]) or {}
    route = " ".join(m["ep"][0][:2]) if m.get("ep") else ""
    if route and (t.get("synthetic") or not re.match(r"^[A-Za-z_]\w*$", m["name"])):
        return route
    if m["kind"] == "component" or t.get("synthetic"):
        return spoken(m["name"])
    thing = " ".join(words(re.sub(r"(Controller|Endpoints?|Handler|Service|Module|Routes?|Resource)$", "", simple(t.get("name") or ""))))
    said = spoken(re.sub(r"Async$", "", m["name"]))
    if m["name"] in ("Handle", "Consume", "Execute", "Invoke", "handle", "execute", "invoke", "__init__", "main", "Main"):
        return simple(t.get("name") or "") or said
    return said if not route or not thing or set(thing.split()) & set(words(m["name"])) else f"{said} {thing}"


def way(look: Look, lang: str, mid: str = "") -> dict | None:
    picked = mid
    if not mid:
        mid = next(iter(entrances(look)), "")
    if mid not in look.members:
        return None
    chain = lead_in(look, mid) if not is_entry(look, mid) and picked else [mid]
    if is_entry(look, mid):
        screen = next((s for s, how in arrivals(look).get(mid) or [] if how == "http"), None)
        above = next((s for s, how in arrivals(look).get(screen) or [] if how == "call"), None) if screen else None
        chain = [x for x in (above, screen, mid) if x]
    sc = Scene(look, lang, "way:" + mid, say(lang, "t.way", way_name(look, mid)))
    turns = put_walk(sc, chain)
    if not sc.legs:
        return None
    modules = {look.types[p["t"]]["module"] for p in sc.places.values()}
    acts = {a for p in sc.places.values() for a in p["acts"]}
    news = list(dict.fromkeys(x["label"] for x in sc.legs if x["how"] in ("message", "lost")))
    does = [say(lang, "x." + a) for a in ("check", "read", "save") if a in acts] + ([say(lang, "x.send", joined(lang, news[:2]))] if news else [])
    sc.step(say(lang, "whole"), say(lang, "s.way" if len(modules) > 1 else "s.way1", many(lang, len(sc.legs), "step"), many(lang, len(modules), "module")) + (" " + say(lang, "s.does", joined(lang, does)) if does else ""), [], [])
    legs = {x["id"]: x for x in sc.legs}
    # neighbouring hops inside one class are one step of the story
    grouped: list[list[str]] = []
    for turn in turns:
        first = legs[turn[0]]
        inside = first["to"] and first["how"] == "call" and sc.places[first["from"]]["t"] == sc.places[first["to"]]["t"]
        if grouped and (inside or first["how"] == "store" or len(grouped) >= MAX_STEPS - 1):
            grouped[-1] += turn
        else:
            grouped.append(list(turn))
    for g in grouped:
        last = legs[g[0]]
        crowd = [legs[x] for x in g if legs[x]["how"] == "message"]
        text = tell_leg(sc, last) if len(crowd) < 2 else say(lang, "how.message", sc.who(last["from"]), listed(lang, [sc.who(x["to"]) for x in crowd]), last["label"])
        rest = [legs[x] for x in g[1:] if legs[x] not in crowd]
        text += "".join(" " + tell_leg(sc, x) for x in rest[:2])
        sc.step(head_leg(sc, last), text, [x for i in g for x in (legs[i]["from"], legs[i]["to"])], g)
    straight = [x["id"] for x in sc.legs if x["how"] in ("call", "http", "store")]
    if any(legs[i]["how"] == "http" for i in straight) or look.members[mid].get("ep"):
        spine = [i for i in straight if not any(i in t for t in turns[turns.index(next((t for t in turns if legs[t[0]]["how"] in ("message", "lost")), turns[-1])) + 1:])]
        sc.step(say(lang, "back"), say(lang, "s.way.end"), [legs[i]["from"] for i in spine[:4]], spine[::-1][:8], back=True)
    kin = [i for i in entrances(look) if i != mid and look.members[i]["t"] == look.members[mid]["t"]] or [i for i in entrances(look) if i != mid]
    sc.more["others"] = [{"id": "way:" + i, "title": way_name(look, i)} for i in ([] if len(kin) > 200 else kin[:8])]
    return sc.done()


# --- where a thing is ------------------------------------------------------------------------------------------
def family(look: Look, t: dict) -> list[dict]:
    """The types that carry the name of the thing: its messages, its shapes for the screen, its states."""
    stem = words(simple(t["name"]))
    return [o for o in live(look).values() if o["id"] != t["id"] and _carries(simple(o["name"]), stem)]


def mutators(look: Look, t: dict) -> set[str]:
    """The methods of a type that write one of its own fields. A local variable is not a field."""
    def make() -> set[str]:
        fields = [m["name"] for m in look.of.get(t["id"]) or [] if m["kind"] in ("property", "field")]
        bare = t.get("lang") in ("csharp", "java")  # there a field may be written without saying whose it is
        own = "|".join(map(re.escape, fields))
        whose = r"(?:this|self)\??\." if t.get("lang") != "go" else r"[a-z]\w{0,3}\."
        target = rf"(?:{whose}#?[A-Za-z_]\w*" + (rf"|(?<![\w.])(?:{own})" if bare and own else "") + ")"
        writes = re.compile(rf"{target}(?:\[[^\]]*\])?\s*(?:(?:[-+*/|&%]|\?\?|\|\||&&|//)?=(?![=>])|\+\+|--|\.(?:[aA]dd|append|extend|[rR]emove|push|[cC]lear|pop|AddRange|set|delete|insert|update)\s*\()")
        return {m["id"] for m in look.of.get(t["id"]) or [] if m["kind"] in ("method", "function") and m.get("status") != "removed" and not CHECKS.match(m["name"]) and any(writes.search(x) for _, x in look.body(m))}
    return memo(look, ("mutators", t["id"]), make)


def acts_on(look: Look, t: dict, m: dict, host: dict, stem: list[str], changing: set[str]) -> list[str]:
    """What this member does with the thing, read from its own lines and what it calls."""
    name, text, out = re.escape(simple(t["name"])), text_of(look, m), []
    if m["kind"] in ("property", "field"):
        return ["save"] if is_store(look, host) else ["carry"]
    if m.get("ep"):
        out.append("enter")
    elif is_screen(host, m) or host.get("lang") in FRONT and t.get("lang") not in FRONT:
        out.append("show")
    made = rf"\bnew\s+{name}\s*[({{]|(?<![\w.]){name}\s*\(" if host.get("lang") != "go" else rf"&?\b{name}\s*{{"
    if re.search(made, "\n".join(text.split("\n")[1:]) if host.get("lang") != "csharp" else re.sub(rf"\b(?:class|record|struct)\s+{name}", "", text)):
        out.append("create")
    if any(c in changing for c in look.callees.get(m["id"]) or []) or m["id"] in changing:
        out.append("change")
    if is_store(look, host):
        out.append(store_act(look, m))
    if CHECKS.match(m["name"]) or re.search(r"(Validator|Policy|Rules?|Guard|Specification)$", simple(host["name"])):
        out.append("check")
    if any(_carries(simple(x), stem) for x, _ in m.get("pub") or []):
        out.append("send")
    if any(_carries(simple(x), stem) for x, _ in host.get("consumes") or []) and m["id"] == (look.entry(host["id"]) or m["id"]) and (look.entry(host["id"]) or m["kind"] == "ctor"):
        out.append("hear")
    if not out and READS.match(m["name"]):
        out.append("read")
    return out or ["carry"]


def thing(look: Look, lang: str, tid: str) -> dict | None:
    t = look.types.get(tid)
    if not t:
        return None
    name, stem, changing = simple(t["name"]), words(simple(t["name"])), mutators(look, t)
    sc = Scene(look, lang, "thing:" + tid, say(lang, "t.thing", name), figure_of(name) or "page")
    found: list[tuple[int, str, list[str]]] = []
    kin = {o["id"] for o in family(look, t)}
    for host_id, hits in reach(look, t).items():
        host, rows = look.types[host_id], []
        for mid in hits:
            m = look.members[mid]
            if m["kind"] == "ctor" and not (host.get("consumes") or []):
                continue
            rows.append((mid, acts_on(look, t, m, host, stem, changing)))
        strong = [r for r in rows if r[1] != ["carry"]]
        if not strong and host_id in kin and set(host.get("stereo") or []) & {"controller", "service", "repository", "db", "ui"}:
            continue
        if not strong and host_id in kin:
            found.append((1, host_id, ["form" if not host.get("consumes") else "hear"]))
        elif host["kind"] == "interface" and any((s, host_id) in look.edges and "implements" in look.edges[(s, host_id)]["k"] for s in reach(look, t)):
            continue  # the class behind it does the work and stands on the map itself
        else:
            for mid, acts in (strong or rows[:1])[:6]:
                found.append((3 - (acts == ["carry"]) * 2, mid, acts))
    # the ways in that lead to it, also when their own lines never say its name
    told = {ref for _, ref, _ in found}
    near = {tid, *(h for h in reach(look, t))}
    for i in entrances(look):
        m = look.members[i]
        if i not in told and m.get("ep") and (_carries(re.sub(r"[^A-Za-z]+", " ", m["ep"][0][1]), stem) or any(h["to"] in look.members and look.members[h["to"]]["t"] in near for h in walk(look, i, 8, 3))):
            found.append((2, i, ["enter"]))
    sc.place(tid, "")
    sc.places["p0"].update(core=True, name=name)
    for m in sorted(changing):
        sc.place(m, "change")
    total = len(found) + 1
    for _, ref, acts in sorted(found, key=lambda x: (-x[0], ACTS.index(x[2][0]))):
        for a in acts:
            sc.place(ref, a)
    # the ways that carry it: from the entrances whose walk meets the thing, only what lies between its places
    known = {p["m"] or p["t"]: p["id"] for p in sc.places.values()}
    mine = [i for i in entrances(look) if i in known or any(h["to"] in known for h in walk(look, i))][:8]
    for i in mine:
        chain = ([s for s, how in arrivals(look).get(i) or [] if how == "http"][:1]) + [i]
        for h in [{"from": a, "to": b, "how": "http", "label": ""} for a, b in zip(chain, chain[1:])] + walk(look, i):
            a, b = known.get(h["from"]), known.get(h["to"]) if h["to"] else None
            if a and b:
                sc.leg(a, b, h["how"], h["label"] if h["how"] == "message" else "")
            elif a and not h["to"] and _carries(h["label"], stem):
                sc.leg(a, None, "lost", h["label"])
    modules = {look.types[p["t"]]["module"] for p in sc.places.values()}
    sc.left = max(0, total - len({p["m"] or p["t"] for p in sc.places.values()}))
    sc.step(say(lang, "whole"), summary(sc, name, len(modules)) + (" " + say(lang, "s.more", many(lang, sc.left, "place")) if sc.left else ""), [], [])
    for act in ACTS:
        here = [p for p in sc.places.values() if act in p["acts"]]
        if here:
            ids = {p["id"] for p in here}
            legs = [x["id"] for x in sc.legs if x["to"] in ids or x["how"] in ("message", "lost") and x["from"] in ids and act == "send"]
            sc.step(say(lang, act), say(lang, "d." + act, sc.tell([p["id"] for p in here])), [p["id"] for p in here], legs, act=act)
    return sc.done()


def summary(sc: Scene, name: str, modules: int) -> str:
    """Where a thing is, in two sentences: how it gets in, how often it changes and who stores it."""
    lang, by = sc.lang, defaultdict(list)
    for p in sc.places.values():
        for a in p["acts"]:
            by[a].append(p)
    facts = []
    if by["enter"]:
        facts.append(say(lang, "f.enter", many(lang, len(by["enter"]), "way.by")))
    if by["change"]:
        facts.append(say(lang, "f.change", many(lang, len(by["change"]), "place.in")))
    keepers = list(dict.fromkeys(sc.who(p["id"]) for p in by["save"]))
    if keepers:
        facts.append(say(lang, "f.save", listed(lang, keepers, 2)))
    return say(lang, "s.thing", name, many(lang, modules, "module.in")) + (" " + say(lang, "s.facts" + ("" if len(facts) == 1 else str(len(facts))), *([facts[0][:1].upper() + facts[0][1:], *facts[1:]] if lang == "pl" else facts)) if facts else "")


FIGURES = [  # the paper a thing is printed on: what travels over the map should look like what it is
    (r"invoice|bill|receipt|faktur|rachun|document|report|statement|contract|umow", "page"), (r"payment|money|price|transaction|wallet|refund|charge|platn|kwot|coin|balance|salary", "coin"),
    (r"order|zamow|purchase", "basket"), (r"cart|basket|koszyk", "basket"), (r"shipment|parcel|delivery|package|przesyl|dostaw|shipping", "parcel"), (r"user|customer|client|account|person|patient|employee|member|klient|uzytkown|pracown", "person"),
    (r"product|item|sku|article|produkt|towar|goods|stock|inventory", "stall"), (r"ticket|booking|reservation|rezerwac|bilet", "ticket"), (r"message|mail|notification|letter|wiadomos|powiadom", "envelope"), (r"key|token|secret|session|credential", "key"),
    (r"file|folder|attachment|plik|zalacz", "folder"), (r"photo|image|picture|zdjec", "lens"), (r"event|meeting|appointment|calendar|wizyt|spotkan", "clock"), (r"book|lesson|course|ksiazk|kurs|lekcj", "book"), (r"task|job|todo|zadan", "tick"),
    (r"machine|engine|device|sensor|maszyn|urzadz", "cog"), (r"house|home|building|property|dom\b|nieruchom", "house"), (r"map|route|place|location|adres|address|trasa", "map"), (r"truck|car|vehicle|pojazd|samoch", "truck"), (r"card|karta", "card"),
]


def figure_of(name: str) -> str:
    low = " ".join(words(name))
    return next((fig for pattern, fig in FIGURES if re.search(pattern, low)), "")


# --- messages --------------------------------------------------------------------------------------------------
def message_names(look: Look, about: dict | None = None) -> list[str]:
    alive = live(look)
    names = [x for x in dict.fromkeys([*look.pubs, *look.cons]) if any(look.members[m]["t"] in alive for m in look.pubs.get(x) or []) or any(t in alive for t in look.cons.get(x) or [])]
    if about:
        stem = words(simple(about["name"]))
        names = [x for x in names if _carries(simple(x), stem)]
    changed = lambda x: any(look.members[m].get("status") for m in look.pubs.get(x) or [])
    return sorted(names, key=lambda x: (not changed(x), -(len(look.pubs.get(x) or []) + len(look.cons.get(x) or [])), names.index(x)))


def put_message(sc: Scene, msg: str) -> tuple[list[str], list[str], bool]:
    look, legs, show = sc.look, [], []
    senders = [m for m in dict.fromkeys(look.pubs.get(msg) or []) if look.members[m]["t"] in live(look)]
    hearers = [t for t in dict.fromkeys(look.cons.get(msg) or []) if t in live(look)]
    ends = [sc.place(look.entry(t) or t, "hear") for t in hearers]
    for m in senders:
        a = sc.place(m, "send")
        if not a:
            continue
        show.append(a)
        legs += [sc.leg(a, b, "message", simple(msg)) for b in ends if b] or [sc.leg(a, None, "lost", simple(msg))]
    if not senders:
        legs += [sc.leg(None, b, "message", simple(msg), mute=True) for b in ends if b]
    return [*show, *ends], [x for x in legs if x], bool(hearers)


def mail(look: Look, lang: str, subject: str = "") -> dict | None:
    one = next((x for x in message_names(look) if x == subject or simple(x) == simple(subject)), "") if subject and subject not in look.types or subject in look.types and "message" in (look.types[subject].get("stereo") or []) else ""
    if subject in look.types and not one and "message" in (look.types[subject].get("stereo") or []):
        one = next((x for x in message_names(look) if simple(x) == simple(look.types[subject]["name"])), "")
    if one:
        sc = Scene(look, lang, "mail:" + one, say(lang, "t.mail1", simple(one)))
        show, legs, heard = put_message(sc, one)
        if not show:
            return None
        senders = [m for m in dict.fromkeys(look.pubs.get(one) or []) if look.members[m]["t"] in live(look)]
        sc.step(say(lang, "whole"), say(lang, "s.deaf", simple(one)) if not heard else say(lang, "s.mail1", listed(lang, [sc.who(x["from"]) for x in sc.legs if x["from"]]), listed(lang, [sc.who(x["to"]) for x in sc.legs if x["to"]])) if any(x["from"] for x in sc.legs) else say(lang, "s.mute"), [], [])
        for m in senders[:3]:
            chain = lead_in(look, m)
            before = [sc.leg(sc.place(a, role_of(look, a)), sc.place(b, role_of(look, b)), next((h["how"] for h in hops(look, a) if h["to"] == b), "call")) for a, b in zip(chain, chain[1:])]
            if any(before):
                sc.step(sc.who(sc._by.get(m)), " ".join(tell_leg(sc, x) for x in sc.legs if x["id"] in before[:3]), [sc._by.get(x) for x in chain], before)
        first = next((x for x in sc.legs if x["id"] in legs), None)
        text = tell_leg(sc, first) if first and first["from"] else say(lang, "s.mute")
        if len(legs) > 1 and first and first["from"]:
            text = say(lang, "how.message", listed(lang, [sc.who(x["from"]) for x in sc.legs if x["id"] in legs]), listed(lang, [sc.who(x["to"]) for x in sc.legs if x["id"] in legs]), simple(one))
        sc.step(simple(one), text, show, legs)
        for t in [t for t in dict.fromkeys(look.cons.get(one) or []) if t in live(look)][:4]:
            entry = look.entry(t)
            after = [sc.leg(sc.place(h["from"], role_of(look, h["from"])), sc.place(h["to"], role_of(look, h["to"])) if h["to"] else None, h["how"] if h["to"] else "lost", h["label"]) for h in walk(look, entry, 6, 3)] if entry else []
            if any(after):
                sc.step(typename(look.types[t]), " ".join(tell_leg(sc, x) for x in sc.legs if x["id"] in after[:3]), [p for x in sc.legs if x["id"] in after for p in (x["from"], x["to"])], after)
        return sc.done()
    about = look.types.get(subject)
    names = message_names(look, about)
    if not names or subject and not about:
        return None
    sc = Scene(look, lang, "mail" + (":" + subject if about else ""), say(lang, "t.mail2", simple(about["name"])) if about else say(lang, "t.mail"))
    told, deaf = [], []
    for msg in names[:18]:
        show, legs, heard = put_message(sc, msg)
        if show:
            told.append((msg, show, legs, heard))
        if not heard:
            deaf.append(simple(msg))
    sc.left = max(0, len(names) - 18)
    sc.step(say(lang, "whole"), say(lang, "s.mail", many(lang, len(names), "message")) + (" " + say(lang, "s.deaf", listed(lang, deaf)) if deaf else ""), [], [])
    legs = {x["id"]: x for x in sc.legs}
    for msg, show, ids, heard in told[:MAX_STEPS]:
        mine = [legs[x] for x in ids]
        senders, hearers = [sc.who(x["from"]) for x in mine if x["from"]], [sc.who(x["to"]) for x in mine if x["to"]]
        text = say(lang, "s.mute") if not senders else say(lang, "how.message", listed(lang, senders), listed(lang, hearers), simple(msg)) if hearers else say(lang, "how.lost", listed(lang, senders), "", simple(msg))
        sc.step(simple(msg), text, show, ids, warn=not heard, go="mail:" + msg)
    return sc.done()


# --- the life of something --------------------------------------------------------------------------------------
def states_about(look: Look, t: dict) -> list[dict]:
    """The state sets that belong to a thing: its status and the sagas that carry its name."""
    stem = words(simple(t["name"]))
    return [g for g in state_sets(look) if g["home"]["id"] == t["id"] or _carries(simple(g["home"]["name"]), stem)
            or any(simple(m.get("vtype") or "").strip("?") == simple(g["home"]["name"]) for m in look.of.get(t["id"]) or [])]


def life(look: Look, lang: str, subject: str = "") -> dict | None:
    sets = state_sets(look)
    got = next((g for g in sets if g["home"]["id"] == subject), None) or (next(iter(states_about(look, look.types[subject])), None) if subject in look.types else None) or (sets[0] if sets and not subject else None)
    if not got:
        return None
    home, name = got["home"], re.sub(r"(Status|State|Stage|Phase)$", "", got["name"]) or got["name"]
    saga = any(m["from"] == "Initial" for m in got["moves"])
    sc = Scene(look, lang, "life:" + home["id"], say(lang, "t.life", got["name"] if saga else name), "train" if saga else "seal")
    # the stations stand in the order in which something can pass them
    order = [s for s in got["order"] if s not in ("Initial", "Final")]
    first = [s for s in got["first"] if s != "Initial"] or [m["to"] for m in got["moves"] if m["from"] == "Initial"][:1] or order[:1]
    rank, queue = {s: 0 for s in first}, deque(first)
    while queue:
        s = queue.popleft()
        for m in got["moves"]:
            if m["from"] == s and m["to"] not in rank and m["to"] != "Final":
                rank[m["to"]] = rank[s] + 1
                queue.append(m["to"])
    order.sort(key=lambda s: (rank.get(s, 99), got["order"].index(s)))
    ends = {m["to"] for m in got["moves"]} | {m["from"] for m in got["moves"]}
    stations = ([{"id": "Initial", "label": say(lang, "start"), "edge": True}] if "Initial" in ends else []) + [{"id": s, "label": s, "status": (got["states"].get(s) or {}).get("status") or None} for s in order] + (
        [{"id": "Final", "label": say(lang, "end"), "edge": True}] if "Final" in ends else [])
    label = {s["id"]: s["label"] for s in stations} | {SIGNED: say(lang, "any")}
    sc.place(home["id"], "")
    sc.places["p0"]["core"] = True
    moves, seen = [], set()
    ordered = sorted(got["moves"], key=lambda m: (rank.get(m["from"], -1 if m["from"] == "Initial" else 50), rank.get(m["to"], 99)))
    told = []
    for m in ordered:
        key = (m["from"], m["to"], m["by"])
        if key in seen or m["to"] not in label or m["from"] not in label:
            continue
        seen.add(key)
        legs, show = [], []
        if saga:
            msg = next((x for x in message_names(look) if simple(x) == simple(m["by"])), None)
            at = sc.place(home["id"], "hear")
            if msg:
                for sender in [x for x in dict.fromkeys(look.pubs.get(msg) or []) if look.members[x]["t"] in live(look)][:2]:
                    a = sc.place(sender, "send")
                    if a and a != at:
                        show.append(a)
                        legs.append(sc.leg(a, at, "message", simple(msg)))
            show.append(at)
            text = say(lang, "hears.last", simple(m["by"])) if m["to"] == "Final" else say(lang, "hears.first", simple(m["by"]), label[m["to"]]) if m["from"] == "Initial" else say(lang, "hears", simple(m["by"]), label[m["from"]], label[m["to"]])
        else:
            chain = lead_in(look, m["m"])[-4:]
            ids = [sc.place(x, "change" if x == m["m"] else role_of(look, x)) for x in chain]
            show += [x for x in ids if x]
            legs += [sc.leg(a, b, next((h["how"] for h in hops(look, x) if h["to"] == y), "call")) for a, b, x, y in zip(ids, ids[1:], chain, chain[1:]) if a and b]
            text = say(lang, "moves.but", short(look, m["m"]), label[m["to"]], listed(lang, m["not"])) if m["from"] == SIGNED and m.get("not") else say(lang, "moves.any", short(look, m["m"]), label[m["to"]]) if m["from"] == SIGNED else say(lang, "moves", short(look, m["m"]), label[m["from"]], label[m["to"]])
            if m["from"] == SIGNED and not m.get("not"):
                text += " " + say(lang, "noguard")
        move = {"id": f"m{len(moves)}", "from": m["from"], "to": m["to"], "by": simple(m["by"]), "p": sc._by.get(m["m"]) or (sc._by.get(home["id"]) if saga else None), "warn": m["from"] == SIGNED and not m.get("not"),
                "status": (look.members.get(m["m"]) or {}).get("status") or None}
        moves.append(move)
        told.append((f"{label[m['from']]} → {label[m['to']]}", text, show, [x for x in legs if x], move["id"], move["warn"]))
    if not moves:
        return None
    leaves = {m["from"] for m in moves}
    finals = [s for s in order if s not in leaves and s not in first and any(m["to"] == s for m in moves)] if not saga and SIGNED not in leaves else []
    sc.step(say(lang, "whole"), " ".join([say(lang, "s.life", many(lang, len(order), "state")), *([say(lang, "s.life.first", listed(lang, first, 2))] if first else []), *([say(lang, "s.life.last", listed(lang, finals, 3))] if finals else [])]), [], [])
    for h, text, show, legs, mid, warn in told[:MAX_STEPS]:
        sc.step(h, text, show, legs, move=mid, warn=warn)
    sc.more["strip"] = {"stations": stations, "moves": moves}
    return sc.done()


# --- what is written down --------------------------------------------------------------------------------------
def stores(look: Look) -> list[dict]:
    """The places that keep data. The name alone is not enough: a Repo of git with lines() and grep() stores nothing."""
    keeps = lambda t: "db" in (t.get("stereo") or []) or any(READS.match(m["name"]) or SAVES.match(m["name"]) for m in look.of[t["id"]] if m["kind"] in ("method", "function", "property"))
    return [t for t in live(look).values() if is_store(look, t) and look.of.get(t["id"]) and keeps(t)]


def store(look: Look, lang: str, subject: str = "") -> dict | None:
    about = look.types.get(subject)
    stem = words(simple(about["name"])) if about else []
    picked = [about] if about and is_store(look, about) else None
    all_stores = picked or stores(look)
    if about and not picked:
        near = [t for t in all_stores if _carries(simple(t["name"]), stem) or t["id"] in reach(look, about)]
        all_stores = near
    if not all_stores:
        return None
    sc = Scene(look, lang, "store" + (":" + subject if about else ""), say(lang, "t.store1", simple(about["name"])) if about else say(lang, "t.store"), figure_of(simple(about["name"])) if about and not picked else "")
    before, tally, told = arrivals(look), {"save": 0, "read": 0}, []
    ranked = sorted(all_stores, key=lambda t: (not t.get("status"), "db" in (t.get("stereo") or []), -sum(len(before.get(m["id"]) or []) for m in look.of[t["id"]])))
    for t in ranked[:10]:
        show, legs = [], []
        for m in look.of[t["id"]]:
            if m["kind"] not in ("method", "function") or m.get("status") == "removed":
                continue
            act = store_act(look, m)
            callers = [s for s, how in before.get(m["id"]) or [] if look.members[s]["t"] != t["id"]][:4]
            if not callers:
                continue
            b = sc.place(m["id"], act)
            for s in callers:
                a = sc.place(s, "")
                tally[act] += 1
                show += [a, b]
                legs.append(sc.leg(a, b, act) if act == "save" else sc.leg(b, a, act))
        db = database_of(look, t["id"])
        if db and legs:
            d = sc.place(db, "save")
            for p in [p for p in dict.fromkeys(show) if p and sc.places[p]["t"] == t["id"]]:
                legs.append(sc.leg(p, d, "save") if "save" in sc.places[p]["acts"] else sc.leg(d, p, "read"))
            show.append(d)
        if "db" in (t.get("stereo") or []) and not legs:
            users = [a for (a, b) in look.edges if b == t["id"] and a in live(look)][:6]
            d = sc.place(t["id"], "save")
            for u in users:
                a = sc.place(u, "")
                show += [a, d]
                legs.append(sc.leg(a, d, "save"))
                tally["save"] += 1
        if legs:
            told.append((t, show, legs))
    if not told:
        return None
    base, doors = [typename(t) for t, _, _ in told if "db" in (t.get("stereo") or [])], [typename(t) for t, _, _ in told if "db" not in (t.get("stereo") or [])]
    sc.step(say(lang, "whole"), say(lang, "s.store2", listed(lang, base, 2), listed(lang, doors, 3)) if base and doors else say(lang, "s.store", listed(lang, base or doors, 3)), [], [])
    for t, show, legs in told[:MAX_STEPS]:
        own = [p for p in sc.places.values() if p["t"] == t["id"] and p["id"] in show]
        text = [say(lang, "o." + k, listed(lang, [p["name"].split(".")[-1] for p in own if k in p["acts"] and p["m"]], 5)) for k in ("save", "read") if any(k in p["acts"] and p["m"] for p in own)]
        users = [sc.who(p) for p in show if p and sc.places[p]["t"] != t["id"] and "db" not in (look.types[sc.places[p]["t"]].get("stereo") or [])]
        sc.step(typename(t), " ".join(text + ([say(lang, "o.by", listed(lang, users, 3))] if users else [])), show, legs)
    return sc.done()


# --- who may come in -------------------------------------------------------------------------------------------
def access(look: Look, lang: str, subject: str = "") -> dict | None:
    about, gate = look.types.get(subject), look.members.get(subject)
    ways = [look.members[i] for i in memo(look, "gates", lambda: [m["id"] for t in _live(look) for m in look.of.get(t["id"]) or [] if m.get("ep") and m.get("status") != "removed" and t.get("lang") != "tsx" and m["ep"][0][0] != "PAGE"])]
    if about:
        stem, near = words(simple(about["name"])), reach(look, about)
        ways = [m for m in ways if m["t"] == about["id"] or m["t"] in near or _carries(re.sub(r"[^A-Za-z]+", " ", m["ep"][0][1]), stem) or any(h["to"] in look.members and look.members[h["to"]]["t"] in near for h in walk(look, m["id"], 8, 3))]
    if gate:  # one way in: exactly who may do this one thing
        ways = [m for m in ways if m["id"] == subject]
    if not ways or subject and not about and not gate:
        return None
    by_role: dict[str, list[dict]] = defaultdict(list)
    for m in ways:
        got, _ = memo(look, ("guard", m["id"]), lambda m=m: _guards(look, m))
        for role in got or {NOBODY: 0}:
            by_role[role].append(m)
    if set(by_role) == {NOBODY} and not subject:
        return None  # a project without any check has nothing to say about roles
    title = {NOBODY: say(lang, "open"), SIGNED: say(lang, "signed"), "anyone": say(lang, "anyone")}
    order = sorted([r for r in by_role if r not in title], key=lambda r: -len(by_role[r])) + [r for r in (SIGNED, "anyone", NOBODY) if r in by_role]
    sc = Scene(look, lang, "access" + (":" + subject if subject else ""), say(lang, "t.access1", simple(about["name"]) if about else f"„{way_name(look, subject)}”" if lang == "pl" else f"“{way_name(look, subject)}”") if subject else say(lang, "t.access"))
    told = []
    for role in order[:MAX_STEPS]:
        who, show, legs = title.get(role, role), [], []
        for m in by_role[role][:12]:
            b = sc.place(m["id"], "enter", who=who)
            show.append(b)
            if b:
                legs.append(sc.leg(None, b, "walk", who, open=role == NOBODY))
        told.append((role, who, show, legs))
    bare, free = [way_name(look, m["id"]) for m in by_role.get(NOBODY) or []], [way_name(look, m["id"]) for m in by_role.get("anyone") or []]
    sc.step(say(lang, "whole"), " ".join([say(lang, "s.access", many(lang, len(ways), "way")) if not gate else say(lang, "s.access1", listed(lang, [title.get(r, r) for r in order if r != NOBODY])) if order != [NOBODY] else "", *([say(lang, "s.free", listed(lang, free, 3))] if free and not gate else []), *([say(lang, "s.open", listed(lang, bare, 3))] if bare else [])]).strip(), [], [])
    for role, who, show, legs in told:
        here = sc.tell(show)
        sc.step(who, say(lang, "s.open", here) if role == NOBODY else say(lang, "can.signed", here) if role == SIGNED else say(lang, "can.anyone", here) if role == "anyone" else say(lang, "can", who, here), show, legs, warn=role == NOBODY)
    if gate:
        after = put_walk(sc, [subject], 10)
        if after:
            sc.step(say(lang, "a.way").capitalize(), " ".join(tell_leg(sc, x) for x in sc.legs if any(x["id"] in t for t in after[:3])), [p for x in sc.legs if any(x["id"] in t for t in after) for p in (x["from"], x["to"])], [i for t in after for i in t])
    return sc.done()


# --- what feels a change --------------------------------------------------------------------------------------
def dependents(look: Look, ref: str) -> list[tuple[str, str]]:
    """Who would notice when this member or type changes."""
    m = look.members.get(ref)
    out = [(s, how) for s, how in arrivals(look).get(ref) or []]
    if m:
        for face, real in implementations(look).items():
            if ref in real:
                out += [(s, how) for s, how in arrivals(look).get(face) or []]
        host = look.types.get(m["t"]) or {}
        if m["kind"] in ("property", "field", "enum"):
            word = re.compile(rf"\b{re.escape(m['name'])}\b")
            for (a, b), e in look.edges.items():
                if b == host.get("id") and a in live(look):
                    out += [(x["id"], "uses") for x in look.of.get(a) or [] if x["kind"] not in ("property", "field", "enum") and word.search(text_of(look, x))][:4]
        return out
    t = look.types.get(ref)
    if t:
        name = re.compile(rf"\b{re.escape(simple(t['name']))}\b")
        for (a, b), e in look.edges.items():
            if b != ref or a not in live(look) or a == ref:
                continue
            hits = [x["id"] for x in look.of.get(a) or [] if x.get("status") != "removed" and x["kind"] not in ("property", "field") and name.search(text_of(look, x))][:5]
            out += [(h, "uses") for h in hits] or [(a, next(iter(e["k"])))]
    return out


def ripple(look: Look, lang: str, subject: str = "") -> dict | None:
    alive = live(look)
    if subject:
        if subject not in look.members and subject not in look.types:
            return None
        name = short(look, subject)
        seeds = [subject] + ([m["id"] for m in look.of.get(subject) or [] if arrivals(look).get(m["id"])] if subject in look.types else [])
    else:
        name = ""
        seeds = [m["id"] for m in look.members.values() if m.get("status") and m["status"] != "removed" and m["kind"] != "ctor" and m["t"] in alive]
        whole = {t["id"] for t in alive.values() if t.get("status")}
        seeds += [t for t in whole if not any(look.members[s]["t"] == t for s in seeds)]
        if not seeds:
            return None
    sc = Scene(look, lang, "ripple" + (":" + subject if subject else ""), say(lang, "t.ripple1", name) if subject else say(lang, "t.ripple"))
    rank = {"endpoint": 0, "component": 0, "method": 1, "function": 1}
    seeds.sort(key=lambda s: (rank.get((look.members.get(s) or {}).get("kind"), 2), s))
    waves: list[list[str]] = [seeds[:24]]
    sc.left = max(0, len(seeds) - 24)
    seen, legs_of = set(seeds), defaultdict(list)
    for s in waves[0]:
        sc.place(s, "", wave=0)
    felt = 0
    for ref in waves[0]:
        for source, how in dependents(look, ref):
            if source in sc._by and source in seeds and source != ref:
                legs_of[0].append(sc.leg(sc._by.get(ref), sc._by.get(source), "feel", "", by=how))
    for wave in range(1, 4):
        fresh = []
        for ref in waves[-1]:
            for source, how in dependents(look, ref):
                host = (look.members.get(source) or {}).get("t") or source
                if host not in alive or source not in seen and len(fresh) >= 16:
                    continue
                new = source not in seen
                b = sc.place(source, "", wave=wave) if new else sc._by.get(source)
                if new:
                    seen.add(source)
                    fresh.append(source)
                    felt += 1
                if b and (new or sc.places[b].get("wave") == wave):
                    legs_of[wave].append(sc.leg(sc._by.get(ref), b, "feel", "", by=how))
        if not fresh:
            break
        waves.append(fresh)
    for p in sc.places.values():
        p.setdefault("wave", 0)
    first = say(lang, "s.none") if subject and not felt else say(lang, "s.ripple1", many(lang, felt, "place")) if subject else \
        say(lang, "s.ripple", many(lang, len(seeds), "place.of"), many(lang, felt, "place.next") if lang == "pl" else felt) if felt else say(lang, "s.ripple0", many(lang, len(seeds), "place.of"))
    sc.step(say(lang, "whole"), first, [], [])
    for wave, refs in enumerate(waves):
        ids = [sc._by.get(r) for r in refs]
        sc.step(say(lang, f"w.{wave}" if wave or not subject else "w.0b"), say(lang, f"r.{wave}" if wave or not subject else "r.0b", sc.tell(ids)), ids, legs_of.get(wave) or [], wave=wave)
    ends = [p["id"] for p in sc.places.values() if p.get("route") or is_screen(look.types[p["t"]], look.members.get(p["m"] or ""))]
    if ends and len(waves) > 1:
        sc.step(say(lang, "w.end"), say(lang, "r.end", sc.tell(ends)), ends, [x["id"] for x in sc.legs if x["to"] in ends])
    return sc.done()


# --- from one thing to another ---------------------------------------------------------------------------------
def between(look: Look, lang: str, subject: str) -> dict | None:
    a, _, b = subject.partition(">")
    items = [look.members.get(x) or look.types.get(x) for x in (a, b)]
    if not all(items):
        return None
    pa, pb = look.place(items[0]), look.place(items[1])
    names = [short(look, a), short(look, b)]
    got, turned = look.path(pa, pb, 9), False
    if not got:
        got, turned = look.path(pb, pa, 9), True
    if not got:  # neither calls its way to the other: somebody who uses both joins them
        users = [t for t in live(look) if (t, pa["t"]) in look.edges and (t, pb["t"]) in look.edges]
        sc = Scene(look, lang, "between:" + subject, say(lang, "t.between", *names))
        x, y = sc.place(a, ""), sc.place(b, "")
        if not users:
            sc.step(say(lang, "whole"), say(lang, "s.apart", *names), [x, y], [], warn=True)
            return sc.done()
        legs = []
        for u in users[:4]:
            p = sc.place(u, "carry")
            legs += [sc.leg(p, x, "call"), sc.leg(p, y, "call")]
        sc.step(say(lang, "whole"), say(lang, "s.joint", listed(lang, [typename(look.types[u]) for u in users], 3)), [], legs)
        for u in users[:4]:
            mine = [g for g in sc.legs if g["from"] == sc._by.get(u)]
            sc.step(typename(look.types[u]), " ".join(tell_leg(sc, g) for g in mine), [x, y, sc._by.get(u)], [g["id"] for g in mine])
        return sc.done()
    sc = Scene(look, lang, "between:" + subject, say(lang, "t.between", *(names[::-1] if turned else names)))
    legs = []
    for u, v in zip(got["via"], got["via"][1:]):
        h = next((x for x in hops(look, u) if x["to"] == v), None) or {"how": "call", "label": ""}
        legs.append(sc.leg(sc.place(u, role_of(look, u)), sc.place(v, role_of(look, v)), h["how"], h["label"]))
    legs = [x for x in legs if x]
    sc.step(say(lang, "whole"), say(lang, "s.between", *(names[::-1] if turned else names), many(lang, len(legs), "step.in")), [], [])
    by = {x["id"]: x for x in sc.legs}
    for x in legs[:MAX_STEPS]:
        sc.step(sc.who(by[x]["to"]), tell_leg(sc, by[x]), [by[x]["from"], by[x]["to"]], [x])
    return sc.done()


# --- one module ------------------------------------------------------------------------------------------------
def part(look: Look, lang: str, subject: str) -> dict | None:
    mod = look.modules.get(subject)
    inside = [t for t in live(look).values() if t["module"] == subject]
    if not mod or not inside:
        return None
    sc = Scene(look, lang, "part:" + subject, say(lang, "t.part", mod["name"]))
    weigh = lambda e: len(e["k"] - {"uses"}) * 3 + 1
    inn, out = [], []
    for (a, b), e in look.edges.items():
        if a not in live(look) or b not in live(look):
            continue
        ma, mb = look.types[a]["module"], look.types[b]["module"]
        if ma != mb and subject in (ma, mb):
            (out if ma == subject else inn).append((weigh(e), a, b, e))
    crowd = lambda rows, end: {look.types[r[end]]["module"] for r in rows}
    degree = defaultdict(int)
    for w, a, b, _ in inn + out:
        degree[a] += w
        degree[b] += w
    core = sorted(inside, key=lambda t: (-degree[t["id"]], t["name"]))[:10]
    for t in core:
        sc.place(t["id"], "", core=True)
    told = {}
    for key, rows in (("p.in", inn), ("p.out", out)):
        legs, show = [], []
        for _, a, b, e in sorted(rows, key=lambda r: -r[0])[:16]:
            x, y = sc.place(a, ""), sc.place(b, "")
            show += [x, y]
            if x and y:
                legs.append(sc.leg(x, y, "message" if "message" in e["k"] else "call", ", ".join(sorted(e["labels"]))[:38]))
        told[key] = (show, legs, rows)
    called = lambda ids: listed(lang, [(look.modules.get(i) or {}).get("name") or i for i in sorted(ids)], 3)
    text = [say(lang, "s.part", many(lang, len(inside), "type")), say(lang, "s.part.in", called(crowd(inn, 1))) if inn else say(lang, "s.part.alone")] + ([say(lang, "s.part.out", called(crowd(out, 2)))] if out else [])
    sc.step(say(lang, "whole"), " ".join(text), [], [])
    sc.step(say(lang, "p.core"), say(lang, "l.core", listed(lang, [typename(t) for t in core], 5)), [sc._by[t["id"]] for t in core if t["id"] in sc._by], [])
    for key, end in (("p.in", 1), ("p.out", 2)):
        show, legs, rows = told[key]
        if legs:
            names = [typename(look.types[r[end]]) for r in sorted(rows, key=lambda r: -r[0])]
            sc.step(say(lang, key), say(lang, "l" + key[1:], listed(lang, names, 5)), show, legs)
    return sc.done()


# --- a word in the code ----------------------------------------------------------------------------------------
def found(look: Look, word: str) -> list[str]:
    """The members whose lines say this word, whole or as a part of a longer name."""
    word = re.sub(r"\s+", " ", str(word or "").strip())[:60].lower()
    if len(word) < 3:
        return []

    def make() -> list[str]:
        spell = re.compile(rf"(?<![a-z]){re.escape(word)}" if len(word) < 5 else re.escape(word), re.I)
        if not any(spell.search(rows if isinstance(rows, str) else "\n".join(map(str, rows))) for rows in (look.model.get("text") or {}).values()):
            return []
        return [m["id"] for t in live(look).values() for m in look.of.get(t["id"]) or [] if m.get("status") != "removed" and spell.search(text_of(look, m))]
    return memo(look, ("find", word), make)


def find(look: Look, lang: str, word: str) -> dict | None:
    hits = found(look, word)
    if not hits:
        return None
    sc = Scene(look, lang, "find:" + word.lower(), say(lang, "t.find", word))
    by_type: dict[str, list[str]] = defaultdict(list)
    for mid in hits:
        by_type[look.members[mid]["t"]].append(mid)
    # a class that says it in many members is one place, so the ones that say it once are still seen
    for tid, mids in sorted(by_type.items(), key=lambda x: (not look.types[x[0]].get("status"), len(x[1]))):
        for mid in mids[:4]:
            sc.place(mid, role_of(look, mid))
    known = {p["m"]: p["id"] for p in sc.places.values() if p["m"]}
    for mid, pid in list(known.items()):
        for h in hops(look, mid):
            if h["to"] in known:
                sc.leg(pid, known[h["to"]], h["how"], h["label"] if h["how"] == "message" else "")
    sc.left = max(0, len(hits) - len(sc.places))
    homes: dict[str, list[str]] = defaultdict(list)
    for p in sc.places.values():
        homes[look.types[p["t"]]["module"]].append(p["id"])
    sc.step(say(lang, "whole"), say(lang, "s.find", many(lang, len(hits), "place.in"), many(lang, len({look.types[t]["module"] for t in by_type}), "module.in")) + (" " + say(lang, "s.more", many(lang, sc.left, "place")) if sc.left else ""), [], [])
    for mod, ids in sorted(homes.items(), key=lambda x: -len(x[1]))[:MAX_STEPS]:
        sc.step((look.modules.get(mod) or {}).get("name") or mod, say(lang, "l.find", sc.tell(ids)), ids, [x["id"] for x in sc.legs if x["from"] in ids and x["to"] in ids])
    return sc.done()


# --- from the general to the particular ------------------------------------------------------------------------
def tour(look: Look, lang: str) -> dict | None:
    alive = live(look)
    if len(alive) < 2:
        return None
    changed = [m for m in look.members.values() if m.get("status") and look.types.get(m["t"]) and not _is_test(look, look.types[m["t"]])]
    whole = [t for t in look.types.values() if t.get("status") and not _is_test(look, t)]
    sc = Scene(look, lang, "tour", say(lang, "t.tourchange" if changed or whole else "t.tour"))
    size: dict[str, int] = defaultdict(int)
    for t in alive.values():
        size[t["module"]] += 1
    modname = lambda i: (look.modules.get(i) or {}).get("name") or i

    def take(got: dict | None, h: str, most: int, level: str, text: str = "", **more) -> None:
        """The heart of another scene as one step of this one."""
        if not got or not got["legs"] and not got["places"]:
            return
        mine, legs = {}, []
        for x in got["legs"][:most]:
            for end in (x["from"], x["to"]):
                if end and end not in mine:
                    p = next(p for p in got["places"] if p["id"] == end)
                    mine[end] = sc.place(p["m"] or p["t"], p["act"])
            if x["from"] is None or mine.get(x["from"]):
                legs.append(sc.leg(mine.get(x["from"]), mine.get(x["to"]) if x["to"] else None, x["how"], x["label"]))
        sc.step(h, text or got["say"], [x for x in mine.values() if x], legs, level=level, go=got["id"], figure=got["figure"], **more)

    gates = [m["id"] for m in look.members.values() if m.get("ep") and m.get("status") != "removed" and m["t"] in alive and m["ep"][0][0] != "PAGE"]
    screens = [m["id"] for t in alive.values() if is_screen(t) for m in look.of.get(t["id"]) or [] if m["kind"] == "component" or (m.get("ep") or [[""]])[0][0] == "PAGE"]
    if changed or whole:
        homes = {look.types[m["t"]]["module"] for m in changed} | {t["module"] for t in whole}
        seeds = [m["id"] for m in changed if m["status"] != "removed"] + [t["id"] for t in whole if t["status"] != "removed" and not any(m["t"] == t["id"] for m in changed)]
        spots = [sc.place(i, "") for i in seeds[:24]]
        sc.step(say(lang, "tour.where"), say(lang, "tour.where.s", many(lang, len(changed) or len(whole), "place.of"), many(lang, len(homes), "module.in"), listed(lang, [modname(h) for h in sorted(homes)])), spots, [], level="system")
        for st, key in (("added", "tour.new"), ("modified", "tour.other"), ("removed", "tour.gone")):
            here = [t["id"] for t in whole if t["status"] == st and st != "modified"]
            here += [m["id"] for m in changed if m["status"] == st and m["t"] not in here and m["kind"] not in ("ctor",)]
            if here:
                spots = [sc.place(i, "") for i in here[:14]]
                sc.step(say(lang, key), say(lang, key + ".s", sc.tell(spots)), spots, [], level="parts" if len(here) > 6 else "details")
        fresh = next((i for i in entrances(look) if look.members[i].get("status") or any(h["to"] in look.members and look.members[h["to"]].get("status") for h in walk(look, i))), None)
        if fresh:
            got = way(look, lang, fresh)
            take(got, way_name(look, fresh), 14, "details")
        felt = ripple(look, lang)
        if felt and len([p for p in felt["places"] if p.get("wave")]):
            take(felt, say(lang, "tour.feel"), 24, "parts")
    else:
        big = sorted(size, key=lambda i: -size[i])
        hosts = [max((t for t in alive.values() if t["module"] == i), key=lambda t: len(look.of.get(t["id"]) or []))["id"] for i in big[:10]]
        sc.step(say(lang, "tour.parts"), say(lang, "tour.parts.s", many(lang, len(size), "module"), listed(lang, [modname(i) for i in big], 3)), [sc.place(i, "") for i in hosts], [], level="system")
        if gates or screens:
            legs = [sc.leg(None, sc.place(i, role_of(look, i)), "walk", "") for i in [*screens[:6], *gates[:10]]]
            sc.step(say(lang, "tour.in"), say(lang, "tour.in.s2" if screens and gates else "tour.in.s", many(lang, len(gates) or len(screens), "way.by"), many(lang, len(screens), "screen")), [sc._by.get(i) for i in [*screens[:6], *gates[:10]]], legs, level="system", figure="person", go="access" if gates and access(look, lang) else None)
        top = next(iter(objects(look)), None)
        if top:
            got = thing(look, lang, top[1]["id"])
            take(got, say(lang, "tour.thing"), 22, "parts", say(lang, "tour.thing.s", simple(top[1]["name"]), many(lang, len({p["t"] for p in got["places"]}), "place.in")))
        take(way(look, lang), say(lang, "tour.way"), 14, "details")
        take(mail(look, lang), say(lang, "tour.mail"), 14, "system")
        take(store(look, lang), say(lang, "tour.store"), 12, "parts")
    risks, spots, legs = [], [], []
    deaf = [x for x in message_names(look) if not any(t in alive for t in look.cons.get(x) or [])]
    if deaf:
        risks.append(say(lang, "s.deaf", listed(lang, [simple(x) for x in deaf], 3)))
        for x in deaf[:4]:
            show, ids, _ = put_message(sc, x)
            spots += show
            legs += ids
    guarded = access(look, lang)
    bare = [p for p in (guarded or {}).get("places") or [] if p.get("who") == say(lang, "open")]
    if bare:
        risks.append(say(lang, "s.open", listed(lang, [way_name(look, p["m"]) if p["m"] else p["name"] for p in bare], 3)))
        spots += [sc.place(p["m"] or p["t"], "enter") for p in bare[:4]]
    if risks:
        sc.step(say(lang, "tour.risk"), " ".join(risks), spots, legs, level="parts", warn=True)
    return sc.done() if len(sc.steps) > 1 else None


# --- asking for one, and the list of what there is ---------------------------------------------------------------
def scene(look: Look, sid: str, lang: str = "en") -> dict | None:
    """The scene with this id in this language, with the other ways to look at the same thing."""
    lang = "pl" if str(lang).lower().startswith("pl") else "en"

    def make() -> dict | None:
        kind, _, subject = sid.partition(":")
        if kind == "tour":
            got = tour(look, lang)
        elif kind in ("way", "mail", "life", "store", "access", "ripple"):
            got = {"way": way, "mail": mail, "life": life, "store": store, "access": access, "ripple": ripple}[kind](look, lang, subject)
        elif kind in ("thing", "between", "part", "find") and subject:
            got = {"thing": thing, "between": between, "part": part, "find": find}[kind](look, lang, subject)
        else:
            got = None
        if got:
            got["angles"] = angles(look, got["id"], lang)
            got["lens"] = lens_of(look, got["id"])
        return got
    return memo(look, ("scene", sid, lang), make)


def lens_of(look: Look, sid: str) -> str:
    """The same matter as a diagram on a sheet, when there is one."""
    kind, _, subject = sid.partition(":")
    changed = any(x.get("status") for x in [*look.types.values(), *look.members.values()])
    return {"thing": "object:" + subject, "life": "states:" + subject, "mail": "events" if not subject else "", "access": "roles" if not subject and _roles(look, "en") else "", "ripple": "change" if not subject and changed else ""}.get(kind, "")


def about_of(look: Look, sid: str) -> dict | None:
    """The object of the domain that a scene speaks about."""
    kind, _, subject = sid.partition(":")
    t = look.types.get(subject) or look.types.get((look.members.get(subject) or {}).get("t") or "")
    if kind == "mail" and not t and subject:
        t = next((look.types.get(i) for m in look.pubs.get(subject) or [] for x, i in look.members[m]["pub"] if x == subject and i), None)
    things = [o for _, o in objects(look)]
    if not t:
        return None
    if any(o["id"] == t["id"] for o in things):
        return t
    if subject in look.members:
        meets = {look.members[h["to"]]["t"] for h in walk(look, subject) if h["to"] in look.members} | {t["id"]}
        near = [o for o in things if o["id"] in meets or _carries(simple(t["name"]), words(simple(o["name"])))]
        return near[0] if near else None
    named = [o for o in things if _carries(simple(t["name"]), words(simple(o["name"])))]
    return max(named, key=lambda o: len(words(simple(o["name"])))) if named else None


def angles(look: Look, sid: str, lang: str) -> list[dict]:
    """The other ways to look at the same object; only those that have something to show."""
    t = about_of(look, sid)
    if not t:
        return []
    out = [{"id": "thing:" + t["id"], "kind": "thing"}]
    if states_about(look, t):
        out.append({"id": "life:" + states_about(look, t)[0]["home"]["id"], "kind": "life"})
    known = {t["id"], *reach(look, t)}
    entry = next((i for i in entrances(look) if any(h["to"] in look.members and look.members[h["to"]]["t"] in known for h in walk(look, i))), None)
    if entry:
        out.append({"id": "way:" + entry, "kind": "way"})
    if message_names(look, t):
        out.append({"id": "mail:" + t["id"], "kind": "mail"})
    if store(look, lang, t["id"]):
        out.append({"id": "store:" + t["id"], "kind": "store"})
    if access(look, lang, t["id"]):
        out.append({"id": "access:" + t["id"], "kind": "access"})
    out.append({"id": "ripple:" + t["id"], "kind": "ripple"})
    kind = sid.partition(":")[0]
    for a in out:
        a.update(title=say(lang, "a." + a["kind"]), figure=CARRIER[a["kind"]] if a["kind"] != "thing" else figure_of(simple(t["name"])) or "page", on=a["id"] == sid or a["kind"] == kind and kind == "way")
    return out if any(a["on"] for a in out) else out


def requests(look: Look) -> list[list[str]]:
    """[from member, to member, route] for every request over the network inside this repository; the map draws its ways from it."""
    alive = live(look)
    return [[mid, to, route] for mid, rows in look.http.items() for to, _, route in rows if to in look.members and look.members[mid]["t"] in alive and look.members[to]["t"] in alive]


def catalog(look: Look, lang: str = "en") -> list[dict]:
    """What this repository can show, the most telling first."""
    lang = "pl" if str(lang).lower().startswith("pl") else "en"

    def make() -> list[dict]:
        out: list[dict] = []

        def add(got: dict | None, n: int | None = None, changed: bool = False) -> None:
            if got and not any(x["id"] == got["id"] for x in out):
                out.append({"id": got["id"], "kind": got["kind"], "title": got["title"], "say": got["say"], "figure": got["figure"], "n": n if n is not None else len(got["places"]),
                            "changed": changed or any(p["status"] for p in got["places"])})

        add(scene(look, "tour", lang))
        if any(x.get("status") for x in [*look.types.values(), *look.members.values()]):
            add(scene(look, "ripple", lang), changed=True)
        for _, t in objects(look)[:3]:
            add(scene(look, "thing:" + t["id"], lang))
        first = next(iter(entrances(look)), None)
        if first:
            add(scene(look, "way:" + first, lang))
        add(scene(look, "mail", lang), len(message_names(look)))
        for g in state_sets(look)[:3]:
            got = scene(look, "life:" + g["home"]["id"], lang)
            add(got, len((got or {}).get("strip", {}).get("stations") or []))
        add(scene(look, "store", lang))
        add(scene(look, "access", lang))
        for _, t in objects(look)[3:6]:
            add(scene(look, "thing:" + t["id"], lang))
        return out
    return memo(look, ("catalog", lang), make)
