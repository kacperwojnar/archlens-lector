"""The large picture that every explanation carries: data in one line, drawn from the engravings (archlens/web/plate.js)."""
import json

from test_press import in_node

WAY = {"kind": "way", "items": [{"f": "envelope", "n": "zlecenie", "v": "nr 77"}, {"f": "clock", "n": "zegar"}, {"f": "house", "n": "adres"}]}


def test_the_picture_is_taken_out_of_the_text_while_it_is_still_being_written():
    line = json.dumps({"pic": WAY}, ensure_ascii=False)
    script = f"""const L = {json.dumps(line)}, whole = Plate.cut('Nagłówek\\n' + L + '\\n\\nTekst.'), half = Plate.cut('Nagłówek\\n' + L.slice(0, 40)), none = Plate.cut('Nagłówek\\n\\nTekst {{a}}.'),
        tail = Plate.cut('Nagłówek\\n\\nTekst.\\n===\\n{{"next"');
    console.log(JSON.stringify([whole, half, none, tail]));"""
    whole, half, none, tail = in_node(script)
    assert whole["pic"]["kind"] == "way" and "{" not in whole["text"] and "Tekst." in whole["text"] and not whole["open"]
    assert half["open"] and half["pic"] is None and "{" not in half["text"]
    assert none["pic"] is None and not none["open"] and "{a}" in none["text"]
    assert tail["pic"] is None and not tail["open"]  # what follows the line of signs is no picture


def test_a_second_picture_is_never_read_as_text():
    empty, good = json.dumps({"pic": {"kind": "way", "items": []}}), json.dumps({"pic": WAY}, ensure_ascii=False)
    first, second = in_node(f"""console.log(JSON.stringify([Plate.cut({json.dumps(empty)} + '\\n' + {json.dumps(good)} + '\\nTekst.'), Plate.cut({json.dumps(good)} + '\\n' + {json.dumps(good)} + '\\nTekst.')]));""")
    assert first["pic"]["kind"] == second["pic"]["kind"] == "way"
    assert first["text"].strip() == second["text"].strip() == "Tekst."


def test_the_code_that_follows_a_picture_keeps_its_fence():
    good, code = json.dumps({"pic": WAY}, ensure_ascii=False), "```python\nprint(1)\n```\nTekst."
    bare, fenced = in_node(f"""console.log(JSON.stringify([Plate.cut('Tak.\\n' + {json.dumps(good)} + '\\n\\n' + {json.dumps(code)}), Plate.cut('Tak.\\n```json\\n' + {json.dumps(good)} + '\\n```\\nTekst.')]));""")
    assert code in bare["text"] and bare["pic"] and fenced["pic"] and "`" not in fenced["text"]


def test_a_figure_tells_the_truth_or_gives_way_to_letters():
    script = """console.log(JSON.stringify([Plate.figure('clock', 'termin'), Plate.figure('note', 'FakeMailer', 'zapisuje adres'), Plate.figure('note', 'piosenka', 'gra muzyka'),
        Plate.figure('geese', 'RabbitMQ', ''), Plate.figure('nie-ma-takiej', 'Xyzzy'), Plate.figure('envelope', 'e-mail', '', ['envelope'])]));"""
    clock, mail, song, rabbit, letters, taken = in_node(script)
    assert clock == "dial"  # a clock that shows the time, and not a dandelion
    assert mail != "note" and song == "note" and rabbit != "geese"
    assert letters.startswith("'")  # the first letters of the name are better than a wrong picture
    assert taken != "envelope"  # the same one never stands twice in one picture


def test_what_cannot_be_drawn_is_no_picture():
    bad = [None, {}, {"kind": "way", "items": []}, {"kind": "way", "items": [{"n": "sam"}]}, {"kind": "pair", "items": [{"n": "a"}]}]
    assert in_node(f"console.log(JSON.stringify({json.dumps(bad)}.map(x => Plate.clean(x))))") == [None] * 5


def test_a_chapter_and_a_card_bring_their_picture():
    pic = json.dumps({"pic": WAY}, ensure_ascii=False)
    text = f"Zdanie.\n\nWstęp.\n\n## STORY\n{pic}\nRano wpada zlecenie.\n\n- 77 = numer\n\n## Pierwszy\n{pic}\nTekst pierwszy.\n\n## Drugi\n{pic[:30]}"
    r = in_node(f"const x = Deck.lesson({json.dumps(text)}); console.log(JSON.stringify({{ story: x.story, cards: x.cards }}));")
    assert r["story"]["pic"]["kind"] == "way" and "{" not in r["story"]["say"]
    assert r["cards"][0]["pic"]["items"][0]["n"] == "zlecenie" and "{" not in r["cards"][0]["say"]
    assert r["cards"][1]["inking"] is True and "{" not in r["cards"][1]["say"]  # the place for it is kept, and no half of it is read
    assert in_node(f"console.log(JSON.stringify([Deck.form({{ block: 'pic', pic: {json.dumps(WAY)} }}), Deck.form({{ block: 'pic', pic: {{}} }})]))")[1] is None
