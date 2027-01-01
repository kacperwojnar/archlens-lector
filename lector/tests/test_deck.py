"""The deck of cards that an explanation is told with. What comes from a model is read line by line, half lines too; whatever does
not fit its form, cannot be computed or was never written is left out, and the card says so by not being there."""
import json

import pytest
from scripts import DECK, in_node



def deck(script: str, **given):
    names = "".join(f"const {k} = {json.dumps(v, ensure_ascii=False)};\n" for k, v in given.items())
    return in_node(names + "const block = b => Deck.form(b);\n" + script)


def test_a_formula_is_computed_and_never_run():
    """The rule of a simulation is a text from a model. It is read by a small grammar; nothing of it reaches the browser as code."""
    good = {"n * 2 + 1": 7, "2 ^ 3 ^ 2": 512, "-n ^ 2": -9, "min(n, 2) + max(1, n)": 5, "n > 2 ? 10 : 20": 10, "ceil(log2(1000))": 10, "(1 - 0.5) * n": 1.5, "n % 2": 1}
    for f, out in good.items():
        assert deck("console.log(JSON.stringify(Deck.formula(f, ['n'])({n: 3})))", f=f) == pytest.approx(out), f
    for f in ("alert(1)", "n.constructor", "constructor", "x + 1", "n = 2", "n +", "(n", "fetch('a')", "`n`", "[n]", "n; n", ""):
        assert deck("console.log(JSON.stringify(!Deck.formula(f, ['n'])))", f=f) is True, f


def test_a_form_that_would_say_something_wrong_is_not_drawn():
    bad = [
        {"block": "quiz", "ask": "Która?", "options": [{"t": "a", "ok": False, "why": "nie"}, {"t": "b", "ok": False, "why": "nie"}]},  # no right answer
        {"block": "sim", "in": [{"k": "n", "t": "ile", "min": 1, "max": 9, "at": 3}], "out": [{"k": "y", "t": "wynik", "f": "m * 2"}]},  # a name that nobody sets
        {"block": "scale", "items": [{"l": "zero", "v": 0}, {"l": "jeden", "v": 1}]},  # zero has no place on a scale of powers
        {"block": "terms", "items": [{"n": "samo", "is": "jedno pojęcie to nie zestawienie"}]},
        {"block": "decide", "nodes": [{"id": "a", "ask": "Czy?", "yes": "nie-ma", "no": "nie-ma"}]},  # an answer that leads nowhere
        {"block": "constructor"}, {"block": "__proto__"}, {"block": "nieznany"}, None, 7]
    assert deck("console.log(JSON.stringify(bad.map(b => Deck.form(b))))", bad=bad) == [None] * len(bad)


def test_a_card_keeps_its_words_when_its_form_is_broken():
    cards = deck("console.log(JSON.stringify(raw.map((x, i) => Deck.card(x, block, 'mid', 'c' + i))))", raw=[
        {"a": "why", "h": "Nagłówek", "say": "Zdanie.", "block": "scale", "items": []}, {"a": "why", "h": "Sam nagłówek nad niczym", "block": "scale", "items": []},
        {"a": "zmyślone", "h": "Bez formy", "say": "Potęga 2^-54, a w `a^2` kod."}, {"a": "sheet"}])
    assert [bool(c) for c in cards] == [True, False, True, False]
    assert cards[0]["a"] == "why" and cards[0]["lv"]["mid"] == {"h": "Nagłówek", "say": "Zdanie.", "b": None}
    assert cards[2]["a"] == "core" and cards[2]["lv"]["mid"]["say"] == "Potęga 2⁻⁵⁴, a w `a^2` kod."


def test_the_words_of_a_simulation_stay_beside_what_its_values_mean():
    """Both used to be called "say", and the second one took the place of the first."""
    card = deck("console.log(JSON.stringify(Deck.card(raw, block, 'mid', 'c')))", raw={"a": "try", "h": "H", "say": "Przesuń.", "block": "sim", "in": [{"k": "n", "t": "ile", "min": 1, "max": 9, "at": 3}],
                "out": [{"k": "y", "t": "wynik", "f": "n * 2"}], "means": [{"if": "y > 10", "t": "Dużo."}, {"if": "", "t": "Mało."}]})
    assert card["lv"]["mid"]["say"] == "Przesuń." and [x["t"] for x in card["lv"]["mid"]["b"]["say"]] == ["Dużo.", "Mało."]
    assert "\"means\":[" in (DECK / "prompt.js").read_text(encoding="utf-8")


def test_a_depth_that_was_not_written_shows_the_card_as_it_is():
    out = deck("""const c = Deck.card(raw, block, 'mid', 'c'); const one = Deck.level(c, 'easy', {h: 'Prosto', say: 'Prościej.'}, block), two = Deck.level(c, 'easy', {say: 'Drugi raz'}, block), no = Deck.level(c, 'nowy', {say: 'x'}, block);
      console.log(JSON.stringify([one, two, no, Deck.at(c, 'easy'), Deck.at(c, 'deep')]))""", raw={"a": "core", "h": "Zwykły", "say": "Zwykłe zdanie."})
    assert out[:3] == [True, False, False]
    assert out[3] == {"h": "Prosto", "say": "Prościej.", "b": None, "has": True}
    assert out[4] == {"h": "Zwykły", "say": "Zwykłe zdanie.", "b": None, "has": False}


LINE = {"a": "sheet", "h": "Pięć \"pojęć\" {i masz}", "say": "Pierwsze zdanie. Drugie zdanie, dłuższe. Trzecie", "q": "", "at": "", "block": "terms", "items": [
    {"n": "klasa", "is": "opis, który ma \\ i [nawias]", "for": "", "not": "", "code": "a = {\"b\": 1}\n"}, {"n": "obiekt", "is": "egzemplarz", "for": "x", "not": "y", "code": ""}, {"n": "metoda", "is": "czynność", "for": "", "not": "", "code": ""}]}


def test_half_a_line_gives_whole_values_only():
    """A card grows while it is written. Whatever is on the screen in between has to be true as well: no half of a headline, no entry
    that is still missing its definition, no value that will be another one a moment later."""
    line = json.dumps(LINE, ensure_ascii=False)
    seen = deck("console.log(JSON.stringify(Array.from({length: line.length - 1}, (_, i) => Deck.half(line.slice(0, i + 1)))))", line=line)
    grown = [x for x in seen if x]
    assert len(grown) > len(line) * .8
    for x in grown:
        for k, v in x.items():
            if k == "say":
                assert LINE["say"].startswith(v) and (v == LINE["say"] or v[-1] == ".")
            elif k == "items":
                assert v == LINE["items"][:len(v)]
            else:
                assert v == LINE[k]
    assert {len(x.get("items", [])) for x in grown} == {0, 1, 2, 3}
    assert deck("console.log(JSON.stringify([Deck.half(line), Deck.half(''), Deck.half('nic'), Deck.half('{\"a')]))", line=line) == [None] * 4


def test_an_answer_to_a_card_stands_behind_it_and_a_place_survives_new_cards():
    out = deck("""const mk = (id, re) => Deck.card({id, re, a: 'core', h: id, say: id}, block, 'mid', id), cards = [mk('a'), mk('b')]; Deck.place(cards, mk('a1', 'a')); Deck.place(cards, mk('a2', 'a')); Deck.place(cards, mk('z', 'gone'));
      const stops = Deck.stops({cards, depth: 'mid', jobs: [], frames: () => [], end: true}); console.log(JSON.stringify([cards.map(c => c.id), stops.map(s => s.id), Deck.find(stops, {id: 'b'}), Deck.find(stops, {id: 'nobody'})]))""")
    assert out == [["a", "a1", "a2", "b", "z"], ["cover", "a", "a1", "a2", "b", "z", "end"], 4, -1]


def test_what_is_offered_is_not_there_yet():
    offers = deck("""const cards = [Deck.card({a: 'why', h: 'h', say: 's'}, block, 'mid', 'c')];
      console.log(JSON.stringify(Deck.offers(cards, Deck.offerOf([{a: 'why', t: 'już jest'}, {a: 'traps', t: 'obiecane'}, {a: 'zmyślone', t: 'nie ma'}, {a: 'traps', t: 'drugi raz'}]))))""")
    names = [o["a"] for o in offers]
    assert offers[0] == {"a": "traps", "t": "obiecane"} and "why" not in names and "zmyślone" not in names and "own" not in names and len(names) == len(set(names))


def test_every_form_can_be_asked_for_drawn_and_said_in_words():
    """A form that is explained to the model and cannot be drawn would be a card without its picture."""
    forms = deck("console.log(JSON.stringify(Object.keys(Deck.FORMS)))")
    asked = (DECK / "prompt.js").read_text(encoding="utf-8")
    drawn = (DECK / "forms.js").read_text(encoding="utf-8")
    notes = (DECK.parent / "src" / "features" / "explain" / "cards" / "notes.ts").read_text(encoding="utf-8").split("const FORMS")[1]
    for f in forms:
        assert f'"block":"{f}"' in asked, f
        assert f"    {f}(s, b)" in drawn, f
        assert f"  {f}: (b)" in notes or f"  {f}(b)" in notes or f"  {f}: ()" in notes, f
    assert asked.count("What is this person missing? That decides the cards") == 1


def test_who_wants_to_be_reminded_is_not_taught_from_the_start():
    rules = in_node("console.log(JSON.stringify(WAY_RULES))")
    assert set(rules) >= {"recall", "quick", "easy", "facts", "see", "deep", "own"}
    recall = rules["recall"].lower()
    assert "remind me" in recall and "definition" in recall and "terms" in recall


def test_only_a_question_about_a_whole_field_is_a_broad_one():
    broad = ["Najlepsze praktyki PostgreSQL na produkcji", "Od czego zacząć inwestowanie?", "Co warto wiedzieć o śnie?", "Opowiedz mi o mechanice kwantowej", "Najważniejsze zmiany w prawie pracy teraz",
             "Jak zacząć biegać po czterdziestce?", "Przegląd frameworków frontendowych", "Tell me about vector databases", "What should I know about pensions?", "best practices for API design"]
    small = ["Czym jest idempotencja?", "Jak zacząć transakcję w psycopg?", "najlepszy sposób na sortowanie listy", "Opowiedz mi o różnicy między async a wątkami", "opowiedz mi o CAP w jednym zdaniu", "best way to sort a list in python", "indeksy w Postgresie", "Raft"]
    assert deck("console.log(JSON.stringify([broad.filter(q => !dgWide(q)), small.filter(q => dgWide(q))]))", broad=broad, small=small) == [[], []]


PARTS = [{"at": "1", "n": "Powtórka", "h": "Sklep pyta drugi raz", "by": "Zmyślone"}, {"at": "2", "n": "Pamięć", "h": "Bramka poznaje numer", "by": "but"}, {"at": "2.1", "n": "Pytanie", "h": "Szuka numeru w zbiorze"}]


def test_a_fractal_keeps_only_parts_that_have_a_place():
    """A part stands under the address of the one it belongs to. What belongs to nothing, comes twice or has no sentence is left out."""
    given = [*reversed(PARTS), {"at": "3.1", "h": "Bez części 3"}, {"at": "2", "h": "Drugi raz"}, {"at": "1.1"}, {"at": "0", "h": "Zero"}, {"at": "2.x", "h": "Zły adres"}, {"at": "10", "h": "Dziesiąta"}, None, 7]
    frac = in_node(f"console.log(JSON.stringify(frOf({json.dumps({'rule': ' Najpierw pytanie. ', 'parts': given}, ensure_ascii=False)})))")
    assert [(p["at"], p["h"], p["by"]) for p in frac["parts"]] == [("1", "Sklep pyta drugi raz", ""), ("2", "Bramka poznaje numer", "but"), ("2.1", "Szuka numeru w zbiorze", "")]
    assert frac["rule"] == "Najpierw pytanie." and all(p["f"] for p in frac["parts"])  # each has an engraving, whatever the model called it
    for broken in (None, 7, {}, {"parts": "nie"}, {"parts": [[]]}):
        assert in_node(f"console.log(JSON.stringify(frOf({json.dumps(broken)})))") == {"rule": "", "parts": []}


def test_what_lies_inside_a_part_goes_there_whatever_number_it_came_with():
    run = f"const frac = frOf({{parts: {json.dumps(PARTS, ensure_ascii=False)}}}), all = f => frWalk(f.parts).map(p => p.at + ' ' + p.h);\n"
    grown = in_node(run + "console.log(JSON.stringify([all(frInside(frac, '1', [{at: '7', h: 'Sieć zawodzi'}, {h: 'Sklep ponawia'}])), all(frac), frInside(frac, '1', [{end: 'Nic więcej nie wiadomo.'}]).parts[0].end]))")
    assert grown == [["1 Sklep pyta drugi raz", "1.1 Sieć zawodzi", "1.2 Sklep ponawia", "2 Bramka poznaje numer", "2.1 Szuka numeru w zbiorze"],
                     ["1 Sklep pyta drugi raz", "2 Bramka poznaje numer", "2.1 Szuka numeru w zbiorze"], "Nic więcej nie wiadomo."]


def test_a_part_that_is_put_right_keeps_what_lies_inside_unless_that_came_too():
    run = f"const frac = frOf({{parts: {json.dumps(PARTS, ensure_ascii=False)}}}), all = f => f && f.parts.map(p => p.at + ' ' + p.h);\n"
    alone, both, none = in_node(run + "console.log(JSON.stringify([all(frAgain(frac, '2', [{at: '2', h: 'Prościej'}])), all(frAgain(frac, '2', [{at: '2', h: 'Prościej'}, {at: '2.1', h: 'Też prościej'}, {at: '2.2', h: 'I to'}])), frAgain(frac, '2', [])]))")
    assert alone == ["1 Sklep pyta drugi raz", "2 Prościej", "2.1 Szuka numeru w zbiorze"] and none is None
    assert both == ["1 Sklep pyta drugi raz", "2 Prościej", "2.1 Też prościej", "2.2 I to"]
