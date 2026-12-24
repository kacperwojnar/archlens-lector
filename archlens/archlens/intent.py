"""Intent: what somebody wants to see, said in their own words, turned into scenes the map can show.

People do not know the names in the code. They write "gdzie są faktury", "co się stanie jak anuluję zamówienie" or "who can approve",
with typos and with the endings of their language. This file reads such a sentence against the names of this repository and answers with
readings: the scenes (scenes.py) it can mean, the best first, each with the words it was read from. No model is asked, so the
answer is there while the person is still typing, and it is the same every time. What it could not place it says, instead of guessing.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

from . import scenes
from .look import Look, simple, words

# the beginning of a Polish word (without its marks) -> what code calls it
NOUNS = """faktur invoice|rachun bill invoice|paragon receipt|platno payment|zaplat payment pay|przelew transfer|pienia money|kwot amount|cen price|cenn price pricing|rabat discount|zniz discount|podat tax vat
zamowi order|zakup purchase|koszyk cart basket|produk product|towar product item goods|magazyn warehouse stock inventory|dostawc supplier vendor provider|dostaw delivery shipment shipping|przesyl shipment parcel|paczk package parcel
wysylk shipment shipping dispatch|klien customer client|uzytko user|pracown employee worker staff|osob person|konto account|kont account|logowan login auth signin|hasl password|sesj session|rol role|uprawn permission|wiadomo message
powiadom notification|mail mail email|plik file|zalaczn attachment|dokument document|umow contract agreement|raport report|zestawien report summary|wnios application request|zglosz ticket issue report|zadan task job|harmonogram schedule
termin deadline appointment|wizyt visit appointment|spotka meeting|rezerwac reservation booking|bilet ticket|pacjent patient|lekarz doctor|recept prescription|kurs course|lekcj lesson|uczen student|uczni student|nauczyc teacher|ocen grade rating
komentarz comment|wpis post entry|artykul article|zdjec photo image picture|obraz image picture|notat note|ustawien setting|konfigurac config configuration|firm company|sklep shop store|adres address|miast city|kraj country|pojazd vehicle
samoch car|kierowc driver|tras route|gracz player|gier game|projek project|zespol team|grup group|kategor category|etykiet label tag|blad error|bled error|ekran screen page|stron page|przycisk button|formularz form|kolejk queue|sag saga
zdarzen event|silnik engine|figur figure|nagran recording|glos voice|dzwiek sound audio|rysun drawing|subskryp subscription|abonament subscription|zwrot refund return|reklamac complaint claim|polis policy|szkod claim damage|ubezpiecz insurance
kredyt credit loan|pozycz loan|sald balance|transakc transaction|walut currency|kontrahen contractor partner|oddzial branch|filtr filter|wykres chart|slow word|jezyk language lang|motyw theme look|karta card|kart card|modul module|serwis service
przypomn reminder|kalendarz calendar|lista list|list list|krok step|regul rule|zasad rule|zmienn variable|pamie memory cache|podpis signature|pieczat stamp|numer number|dat date|godzin hour|pytan question|odpowied answer|test test"""
VERBS = """zatwier approve accept|akcept accept approve|odrzu reject decline|anulu cancel|anulo cancel|wysl send submit|wysyl send|wystaw issue create submit|utwor create|stwor create make|tworz create make|doda add create|usun delete remove|usuw delete remove
kasow delete remove|skasow delete remove|edyt edit update|edyc edit update|aktualiz update|oplac pay|zaplac pay|placi pay|zloz place submit|sklada place submit|zamkn close|zamyk close|zamkni close|otwor open|otwier open|zwroc return refund
rejestr register|zaloguj login signin|loguj login signin|wylog logout|pobier download fetch get|pobra download fetch get|wgra upload|wczyt load|szuka search find|wyszuk search|oblicz calculate compute|licz count calculate|sprawdz check validate|walid validate
druk print|eksport export|import import|synchroniz sync|rezerw reserve book|przypis assign|udostep share|zapisz save store|zapisa save store|narysu draw|rysow draw|renderow render|naliczan calculate|ksiegow post book|przelicz recalculate convert|realiz fulfil process|przetwarz process handle"""
SAME = {"paid": "pay", "sent": "send", "bought": "buy", "sold": "sell", "made": "make", "built": "build", "drawn": "draw", "chosen": "choose"}

CUES = [  # an angle, and the ways people ask for it (without marks, small letters)
    ("explain", r"dlaczego|po co\b|czemu|wytlumacz\w*|wyjasni\w*|opisz|why|explain|describe|what does .+ mean"),
    ("ripple", r"co (?:sie )?(?:zepsuj\w+|popsuj\w+|posypie|rozwali|poczuj\w+)|co jesli(?: (?:\w+ )?(?:zmieni\w+|usun\w+))?|co jak zmieni\w*|(?:jak|jesli|gdy|kiedy) (?:\w+ ){0,2}(?:zmieni(?:e|my|sz|cie|c)|rusz(?:e|ymy|yc)|usun(?:e|iemy|ac))\b|wplyw\w*|wplyn\w*|skutk\w*|konsekw\w*|zalez\w*|kto (?:tego )?uzywa|co (?:tego )?uzywa|"
               r"what (?:if|breaks|depends)|breaks?|affect\w*|impact\w*|depend\w*|blast radius|ripples?|who uses|what uses|if (?:i|we) chang\w+"),
    ("access", r"kto (?:moze|ma prawo|ma dostep|widzi)|uprawn\w*|dostep\w*|zabezpiecz\w*|autoryz\w*|role?\b|rol[ae]\w*|bez (?:kontroli|sprawdz\w+)|who (?:can|may|is allowed)|allowed|permission\w*|roles?|access|authori[sz]\w*|security|secured|guard\w*|protected"),
    ("life", r"kiedy(?= .{2,40} (?:jest|staje sie|zostaje|bedzie)\b)|when (?:is|does)\b|stan(?:y|ow|ach|ami|em|u)?\b|status\w*|zyci\w*|zyje|cykl\w*|etap\w*|faz[aeyi]\w*|lifecycle|life|lives?|state\w*|stages?|phases?|sag[aieu]\w*|sagas?|maszyn\w* stan\w*"),
    ("mail", r"kto komu(?: co)?(?: (?:wysyla|mowi|przekazuje|oglasza))?|wiadomos\w*|zdarzen\w*|komunikat\w*|kolejk\w*|event\w*|kto (?:slucha|nasluchuje|wysyla|oglasza)|slucha\w*|oglasz\w*|publikuj\w*|messag\w*|queues?|topics?|publish\w*|listen\w*|hears?|broker|announc\w*|subscrib\w*"),
    ("store", r"zapis\w*(?: dan(?:e|ych)\b)?|dane\b|danych\b|where (?:is|are) (?:the |my )?data\b|data (?:is|are)\b|baz(?:a|y|ie|e|ach)?\b(?: danych)?|tabel\w*|przechow\w*|utrwal\w*|trzyman\w*|laduj\w* w bazie|stored?|saved?|saves|database|tables?|persist\w*|\bdb\b|storage|kept|written"),
    ("way", r"drog[aieu]\w*|sciezk\w*|przebieg\w*|przeplyw\w*|krok po kroku|co (?:sie )?(?:dzieje|stanie|stalo|wydarzy)|jak (?:dziala|przebiega|przechodzi|idzie|wyglada)|(?:gdy|kiedy|po) klik\w*|proces\w*|zadani[ae] http|request\w*|"
            r"flows?|path|journey|trace|step by step|what happens|how (?:does|do|is|are)|when (?:i|a|the|somebody|someone)|process\w*|walk (?:me )?through"),
    ("part", r"modul\w*|czes[ct]\w*|serwis\w*|mikroserwis\w*|uslug\w*|pakiet\w*|modules?|services?|microservices?|packages?|part of|component"),
    ("tour", r"oprowadz\w*|ogol\w*|calosc\w*|cal[aey] (?:aplikacj\w*|projekt\w*|architektur\w*|system\w*)|architektur\w*|przeglad\w*|z czego (?:sie )?sklad\w*|od czego zaczac|show me around|around|overview|tour|architecture|whole|big picture|big parts|made of|structure|struktur\w*|budow[aeyi]\w*"),
    ("thing", r"gdzie|ktore miejsca|wszystkie miejsca|wszedzie|znajdz|where|find|every place|all places|appears?|wystepuj\w*|pojawia\w*"),
]
CHANGED = r"zmian[aeyou]?\w*|zmienion\w*|zmienil\w*|zmodyfikowan\w*|modyfikacj\w*|now(?:e|y|a|ego|ych|osci)\b|dodan\w*|diff|chang(?:e|es|ed)\b|modifi\w*|what(?:'s| is) new|pull request|\bpr\b|commit\w*"
STOP = set("""a aby ale and are at az be bez by byl byla bylo byly chce chcialbym chcialabym ci co cos czy czym daj dla do does for from gdy gdzie go here how i ich ile in into is it its ja jak jaka jaki jakie jakies jego jej jest jestem kiedy kod kodzie kto ktora ktore ktory
ktos let look ma maja me mi miejsca miejsce miedzy moga moge mnie moze my na nad nam nas nasz nasza nie niech o od of on ona one oni oraz over pan po pod podczas pokaz pokaza pokazac pokazesz prosze przed przez przy sa se see show sie skad so sa some ta tak
taka takie tam te tego ten teraz the their them then there this those through to tu tylko tym u us use used uses w we what when where which who will with would wszystkie wszystko z za zeby ze zobaczyc zobacze about all an any can could do has have like need our she
should than that they was were you your przedstaw zaprezentuj wyswietl wizualizuj zwizualizuj zwizualizowac prosto please uzywana uzywane uzywany aplikacja aplikacji aplikacje app application system systemie projekt project projekcie wlasciwie dokladnie kazdy kazda razem
dzieje stanie stalo robi happens happen moment every each just only jesli if because znajduje znajduja nalezy ogladac code place places wokol obok""".split())
NOISE = {"controller", "service", "repository", "handler", "manager", "dto", "impl", "model", "entity", "view", "component", "async", "helper", "base", "record", "endpoint", "api", "provider", "module", "util", "command", "query", "request", "response", "http", "store", "consumer"}
DEFAULT = {"thing": 1.0, "life": .8, "way": .78, "mail": .7, "ripple": .66, "store": .6, "access": .58}


def fold(text: str) -> str:
    """Small letters without their marks: Żądanie -> zadanie. The length stays, so places in the text stay too."""
    out = []
    for ch in text.lower().replace("ł", "l"):
        base = unicodedata.normalize("NFKD", ch)[:1]
        out.append(base or ch)
    return "".join(out)


def far(a: str, b: str, most: int) -> int:
    """How many slips lie between two words; two swapped letters count as one."""
    if abs(len(a) - len(b)) > most:
        return most + 1
    prev2: list[int] = []
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        row = [i]
        for j, y in enumerate(b, 1):
            cost = min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x != y))
            if i > 1 and j > 1 and x == b[j - 2] and a[i - 2] == y:
                cost = min(cost, prev2[j - 2] + 1)
            row.append(cost)
        if min(row) > most:
            return most + 1
        prev2, prev = prev, row
    return prev[-1]


@lru_cache(maxsize=1)
def lexicon() -> list[tuple[str, tuple[str, ...]]]:
    rows = []
    for block in (VERBS, NOUNS):
        for entry in re.split(r"[|\n]", block):
            stem, *names = entry.split()
            rows.append((stem, tuple(names)))
    return sorted(rows, key=lambda r: -len(r[0]))


@lru_cache(maxsize=4096)
def meanings(word: str) -> tuple[str, ...]:
    """What code may call the thing this word names. The word itself always counts: code can be written in Polish too."""
    own = words(word)[:1] or [word]
    out = [SAME.get(own[0], own[0])]
    # a longer stem says more, so words that share a beginning with a longer one do not get in
    hit = next((r for r in lexicon() if word.startswith(r[0]) and len(word) - len(r[0]) <= 6), None)
    if not hit and len(word) >= 5:
        hit = next((r for r in lexicon() if len(r[0]) >= 5 and any(far(word[:n], r[0], 1) <= 1 for n in (len(r[0]) - 1, len(r[0]), len(r[0]) + 1))), None)
    if hit:
        out += [x for x in hit[1] if x not in out]
    return tuple(out)


def alike(a: str, b: str) -> float:
    """1 for the same word, less for another form or a slip of the finger, 0 for a different word."""
    a, b = SAME.get(a, a), SAME.get(b, b)
    if a == b:
        return 1
    short, long = sorted((a, b), key=len)
    if len(short) >= 4:
        n = next((i for i, (x, y) in enumerate(zip(short, long)) if x != y), len(short))
        if n >= 4 and len(short) - n <= 1 and len(long) - n <= 6:
            return .92
    if len(short) >= 5 and far(a, b, 1) <= 1 or len(short) >= 9 and far(a, b, 2) <= 2:
        return .8
    return 0


class Names:
    """The names of one repository, ready to be compared with what a person writes."""

    def __init__(self, look: Look):
        self.look, self.rows = look, []
        alive = scenes.live(look)
        things = [t["id"] for _, t in scenes.objects(look)]
        weight = {i: 1 - min(n, 8) * .015 for n, i in enumerate(things)}
        for t in alive.values():
            name = scenes.typename(t)
            if "message" in (t.get("stereo") or []) and t["id"] not in weight:
                continue
            self.add("object" if t["id"] in weight else "type", t["id"], name, weight.get(t["id"], .74))
        for msg in scenes.message_names(look):
            self.add("message", msg, simple(msg), .86)
        for i in scenes.entrances(look):
            m = look.members[i]
            route = re.sub(r"[^A-Za-z]+", " ", m["ep"][0][1]) if m.get("ep") else ""
            host = look.types.get(m["t"]) or {}
            self.add("entry", i, f"{'' if host.get('synthetic') else simple(host.get('name') or '')} {m['name']}", .95, also=words(route))
        entries = set(scenes.entrances(look))
        for m in look.members.values():
            if m["t"] in alive and m["id"] not in entries and m.get("status") != "removed" and m["kind"] in ("method", "function", "component"):
                host = look.types.get(m["t"]) or {}
                self.add("member", m["id"], f"{'' if host.get('synthetic') else simple(host.get('name') or '')} {m['name']}", .72, tail=len(words(m["name"])))
        parts = [m for m in look.modules.values() if any(t["module"] == m["id"] for t in alive.values())]
        common = {w for w in {w for m in parts for w in words(m["name"])} if sum(w in words(m["name"]) for m in parts) > max(1, len(parts) // 2)}
        for m in parts:
            own = [w for w in words(m["name"]) if w not in common] or words(m["name"])
            self.add("module", m["id"], " ".join(own), .8)
        for g in scenes.state_sets(look):
            for s in g["states"]:
                if s not in ("Initial", "Final"):
                    self.add("state", g["home"]["id"] + "|" + s, s, .7)

    def add(self, kind: str, ref: str, name: str, weight: float, also=(), tail: int = 0) -> None:
        own = [w for w in words(name)]
        core = [w for w in own if w not in NOISE] or own
        if core:
            left = [w for w in own if w not in core]
            self.rows.append((kind, ref, core, left + [w for w in also if w not in own], weight, tail, len(core) + .5 * len(left), re.sub(r"[^a-z0-9]", "", name.lower())))

    def match(self, tokens: list[dict]) -> list[dict]:
        """Every name that some of the words can mean, with how well it fits them."""
        out = []
        for kind, ref, core, rest, weight, tail, size, whole in self.rows:
            hit, used = {}, set()
            for i, tok in enumerate(tokens):
                best = max(((alike(mean, w) * (1 if k == 0 else .97), n) for k, mean in enumerate(tok["means"]) for n, w in enumerate(core)), default=(0, 0))
                side = max((alike(mean, w) for mean in tok["means"] for w in rest), default=0)
                if best[0]:
                    hit[i] = best[0]
                    used.add(best[1])
                elif side:
                    hit[i] = side * .6
            if not used:
                continue
            if tail and not any(n >= len(core) - tail for n in used):
                continue  # only the name of its class was said, and the class has a row of its own
            quality = sum(hit.values()) / len(hit)
            cover = min(1.0, (len(used) + .5 * sum(1 for i in hit if any(alike(mean, w) for mean in tokens[i]["means"] for w in rest[:3]))) / size)
            if any(re.sub(r"[^a-z0-9]", "", tokens[i]["w"].lower()) == whole and len(whole) > 3 and re.search(r"[a-z][A-Z]|[._]", tokens[i]["w"]) for i in hit):
                cover, quality, weight = 1.0, 1.0, max(weight, 1.25)  # the name itself, written as in the code
            out.append({"kind": kind, "ref": ref, "name": " ".join(core), "tokens": set(hit), "cover": cover, "fit": weight * quality * (.55 * cover + .45 * min(1, len(hit) / max(1, len(tokens))))})
        return sorted(out, key=lambda x: (-x["fit"], len(x["ref"])))


def names_of(look: Look) -> Names:
    return scenes.memo(look, "names", lambda: Names(look))


def cues(text: str) -> tuple[dict[str, tuple[int, int]], bool, set[int]]:
    """The angles a sentence asks for, whether it asks about the change, and the letters that said so."""
    found, taken = {}, set()
    for kind, pattern in CUES:
        for m in re.finditer(rf"(?<!\w)(?:{pattern})", text):
            found.setdefault(kind, (m.start(), m.end()))
            taken |= set(range(m.start(), m.end()))
    if "ripple" in found and "way" in found and re.search(r"co sie stanie|what happens (?:if|when)", text):
        del found["way"]  # "what happens if I change this" asks who feels it, not what the code does step by step
    change = re.search(rf"(?<!\w)(?:{CHANGED})", text)
    if change:
        taken |= set(range(change.start(), change.end()))
    return found, bool(change), taken


def tokens_of(question: str, taken: set[int]) -> list[dict]:
    out, text = [], fold(question)
    for m in re.finditer(r"[^\W_]+(?:[._][^\W_]+)*", text):
        word, raw = m.group(0), question[m.start():m.end()]
        if word in STOP or len(word) < 2 or word.isdigit():
            continue
        parts = words(raw) if re.search(r"[a-z][A-Z]|[._]", raw) else [word]
        cue = all(i in taken for i in range(m.start(), m.end()))
        for p in parts:
            out.append({"w": raw, "means": meanings(fold(p)), "cue": cue, "at": m.start()})
    return out


def _split(text: str) -> tuple[str, str] | None:
    """From one thing to another: "od ekranu do bazy", "from the cart to the invoice", "co łączy X z Y"."""
    for pattern in (r"(?<!\w)(?:od|z|ze|from)\s+(.{3,60}?)\s+(?:do|to|into)\s+(.{3,60})$", r"(?<!\w)(?:miedzy|pomiedzy)\s+(.{3,60}?)\s+(?:a|i|oraz)\s+(.{3,60})$", r"(?<!\w)between\s+(.{3,60}?)\s+and\s+(.{3,60})$",
                    r"(?<!\w)(?:laczy|connects?|links?)\s+(.{3,60}?)\s+(?:z|ze|i|and|with|to)\s+(.{3,60})$", r"^(?:jak|how (?:does|is))\s+(.{3,60}?)\s+(?:laczy sie z|jest polaczon\w+ z|connected to|connect to|reach|trafia do|dochodzi do)\s+(.{3,60})$"):
        m = re.search(pattern, text)
        if m:
            return m.span(1), m.span(2)  # type: ignore[return-value]
    return None


def understand(look: Look, question: str, lang: str = "en", most: int = 4, at: list[str] | None = None) -> dict:
    """{q, readings, unknown, enter, explain}: what the sentence can mean on this map, and whether the first meaning is good enough to show at once.
    at: the places the person has picked on the map; the sentence is about them then, unless it names something else."""
    lang = "pl" if str(lang).lower().startswith("pl") else "en"
    q = " ".join(str(question or "").split())[:300]
    text = fold(q)
    found, about_change, taken = cues(text)
    tokens = tokens_of(q, taken)
    said = [t for t in tokens if not t["cue"]]
    names = names_of(look)
    hits = names.match(said) if said else []
    if not hits or hits[0]["fit"] < .4:  # a word that asked for an angle can be a name as well: "role", "zdarzenia", "process"
        wider = names.match(tokens) if len(tokens) > len(said) else []
        if wider and (not hits or wider[0]["fit"] > hits[0]["fit"]) and (wider[0]["cover"] > .9 or not found):
            hits, said = wider, tokens
    changed = any(x.get("status") for x in [*look.types.values(), *look.members.values()])
    made: dict[str, dict] = {}

    def offer(sid: str, score: float, used: set[int] = frozenset(), **more) -> None:
        old = made.get(sid)
        if not old or old["score"] < score:
            made[sid] = {"id": sid, "score": score, "used": set(used) | (old["used"] if old else set()), **(old["more"] if old else {}), "more": {**(old["more"] if old else {}), **{k: v for k, v in more.items() if v}}}

    def lean(kind: str) -> float:
        """How much the sentence asks for this angle."""
        asked = [k for k in found if k in DEFAULT and k != "thing"]
        if kind in found:
            return .8 if kind == "thing" and asked else 1.12
        return DEFAULT.get(kind, .7) * (.55 if asked else 1)

    known: set[int] = set()
    ends = _split(text)
    if ends:
        sides = []
        for a, b in ends:
            side = [t for t in tokens if a <= t["at"] < b]
            if re.search(r"^(?:baz\w*|database|db|zapis\w*|store|storage)\b", text[a:b].strip()):
                sides.append({"ref": "", "fit": 1})
                continue
            got = [h for h in names.match(side) if h["kind"] in ("object", "type", "entry", "member")][:1] if side else []
            sides.append(got[0] if got and got[0]["fit"] > .45 else None)
        if all(sides) and any(x["ref"] for x in sides):  # "the database" is the one that the other end really reaches
            for n, x in enumerate(sides):
                if not x["ref"]:
                    other = look.resolve(sides[1 - n]["ref"])[0]
                    keepers = sorted(scenes.stores(look), key=lambda t: "db" not in (t.get("stereo") or []))
                    x["ref"] = next((t["id"] for t in keepers if look.path(other, look.place(t), 9)), "") or (keepers[0]["id"] if keepers else "")
        if all(sides) and all(x["ref"] for x in sides) and sides[0]["ref"] != sides[1]["ref"]:
            offer(f"between:{sides[0]['ref']}>{sides[1]['ref']}", 1.3 * min(1, sides[0]["fit"] + .2) * min(1, sides[1]["fit"] + .2), set(range(len(said))))
            known |= set(range(len(said)))

    picked = [i for i in dict.fromkeys(at or []) if i in look.members or i in look.types or i in look.modules]
    near = 1.0 if not said else .5
    if len(picked) == 2 and not any(i in look.modules for i in picked):
        offer(f"between:{picked[0]}>{picked[1]}", near * 1.2)
    for n, i in enumerate(picked[:3]):
        worth = near * (1 - n * .1)
        if i in look.modules:
            offer("part:" + i, worth)
        elif i in look.types:
            for a in scenes.angles(look, "thing:" + i, lang) if scenes.about_of(look, "thing:" + i) and scenes.about_of(look, "thing:" + i)["id"] == i else [{"id": "thing:" + i, "kind": "thing"}, {"id": "ripple:" + i, "kind": "ripple"}]:
                offer(a["id"], worth * lean(a["kind"]))
        else:
            offer("way:" + i, worth * max(.95, lean("way")))
            offer("ripple:" + i, worth * max(.8, lean("ripple")))
            if look.members[i].get("ep"):
                offer("access:" + i, worth * max(.7, lean("access")))

    module = next((h for h in hits if h["kind"] == "module" and h["fit"] > .3), None)
    full = [h for h in hits if h["kind"] == "object" and h["cover"] >= 1]
    for h in hits[:14]:
        if h["kind"] == "type" and any(h["tokens"] <= o["tokens"] and (h["cover"] < 1 or h["name"] == o["name"]) and h["fit"] <= o["fit"] for o in full):
            continue  # InvoiceDto, when somebody only said invoice
        fit, ref, kind, used = h["fit"], h["ref"], h["kind"], h["tokens"]
        within = module["ref"] if module and kind == "object" and not (module["tokens"] <= used) else None
        if within:
            used, fit = used | module["tokens"], fit + .2
        only = "changed" if about_change and changed else None
        if kind == "object":
            for a in scenes.angles(look, "thing:" + ref, lang):
                offer(a["id"], fit * lean(a["kind"]), used, within=within, only=only if a["kind"] == "thing" else None)
        elif kind == "type":
            offer("thing:" + ref, fit * lean("thing"), used, only=only)
            offer("ripple:" + ref, fit * lean("ripple") * 1.1, used)
            if any(g["home"]["id"] == ref for g in scenes.state_sets(look)):
                offer("life:" + ref, fit * max(1, lean("life")), used)
        elif kind == "entry":
            offer("way:" + ref, fit * max(1 if not set(found) - {"way", "thing"} else .7, lean("way")), used)
            offer("ripple:" + ref, fit * lean("ripple"), used)
            if "access" in found:
                offer("access:" + ref, fit * 1.15, used)
        elif kind == "member":
            start = next((i for i in scenes.lead_in(look, ref) if scenes.is_entry(look, i)), ref) if fit < 1 else ref  # the same story, told from its beginning
            offer("way:" + start, fit * lean("way") * 1.15, used)
            offer("ripple:" + ref, fit * lean("ripple") * 1.1, used)
        elif kind == "message":
            offer("mail:" + ref, fit * max(1, lean("mail")) if not set(found) - {"mail", "thing"} else fit * .6, used)
        elif kind == "module":
            offer("part:" + ref, fit * (1.25 if "part" in found else .8 if set(found) & set(DEFAULT) else .95), used)
        elif kind == "state":
            home, _, state = ref.rpartition("|")
            mates = [x for x in hits if x["kind"] == "object" and not x["tokens"] <= used]
            offer("life:" + home, fit * (1.15 if "life" in found else .8) + (.25 if mates and "life" in found else 0), used | (mates[0]["tokens"] if mates else set()), state=state)
    if not picked and (not said or not hits or hits[0]["fit"] < .3):
        bare = 1 if not said else .42
        for kind in found:
            if kind == "tour" or kind == "part" and not said:
                offer("tour", bare * 1.1)
            elif kind == "ripple" and changed:
                offer("ripple", bare)
            elif kind in ("mail", "store", "access"):
                offer(kind, bare)
            elif kind == "life":
                sets = sorted(scenes.state_sets(look), key=lambda g: re.search(r"\bsag", text) is not None and not any(m["from"] == "Initial" for m in g["moves"]))
                for n, g in enumerate(sets[:3]):
                    offer("life:" + g["home"]["id"], bare - n * .05)
            elif kind == "way" and not said:
                offer("way", bare * .9)
        if about_change and changed:
            offer("tour", bare * 1.05)
            offer("ripple", bare)
    # a word that names nothing can still stand in the code: a library, a constant, a path
    placed = set().union(*(m["used"] for m in made.values())) if made else set()
    for i, tok in enumerate(said):
        if i not in placed and i not in known and len(tok["means"][0]) > 2:
            word = next((w for w in dict.fromkeys([tok["w"], *tok["means"]]) if scenes.found(look, w)), None)
            if word:
                offer("find:" + word.lower(), .74 if len(said) == 1 else .5 if not hits else .34, {i})

    readings = []
    best = sorted(made.values(), key=lambda m: -m["score"])
    for m in best:
        if len(readings) >= most or readings and m["score"] < readings[0]["score"] * .42:
            break
        got = scenes.scene(look, m["id"], lang)
        if not got or any(r["id"] == got["id"] for r in readings):
            continue
        if got["kind"] == "ripple" and len(got["steps"]) < 3 and "ripple" not in found and readings:
            continue
        r = {"id": got["id"], "kind": got["kind"], "title": got["title"], "say": got["say"], "figure": got["figure"], "n": len(got["places"]), "score": round(m["score"], 3), "from": list(dict.fromkeys(said[i]["w"] for i in sorted(m["used"]) if i < len(said)))}
        if m["more"].get("only") and any(p.get("status") for p in got["places"]):
            r["only"] = "changed"
        if m["more"].get("within"):
            r["within"] = m["more"]["within"]
            r["withinName"] = (look.modules.get(r["within"]) or {}).get("name") or ""
        state = m["more"].get("state")
        if state and got.get("strip"):
            mv = next((x["id"] for x in got["strip"]["moves"] if x["to"] == state), None) or next((x["id"] for x in got["strip"]["moves"] if x["from"] == state), None)
            r["step"] = next((n for n, s in enumerate(got["steps"]) if mv and s.get("move") == mv), 0)
        readings.append(r)
    placed = known.union(*(m["used"] for m in made.values() if any(r["id"] == m["id"] for r in readings))) if readings else known
    unknown = list(dict.fromkeys(t["w"] for i, t in enumerate(said) if i not in placed))
    good = bool(readings) and readings[0]["score"] >= .4 and len(unknown) <= len(said) / 2 and "explain" not in found
    return {"q": q, "lang": lang, "readings": readings, "unknown": unknown, "enter": good, "explain": "explain" in found}


def keys_of(look: Look, sid: str) -> list[str]:
    """The beginnings of words that lead to a scene, for a page that cannot ask: the name in the code and what people call it."""
    kind, _, subject = sid.partition(":")
    item = look.members.get(subject) or look.types.get(subject) or look.modules.get(subject) or {}
    names = [w for w in words(f"{(look.types.get(item.get('t') or '') or {}).get('name', '')} {item.get('name') or subject}".rsplit("/", 1)[-1]) if w not in NOISE and len(w) > 2]
    if kind == "life":
        names = [w for w in names if w not in ("status", "state")]
    return list(dict.fromkeys([*names, *[stem for stem, means in lexicon() for n in names if n in means]]))[:24]
