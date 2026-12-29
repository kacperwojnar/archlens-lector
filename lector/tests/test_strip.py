"""An explanation in a few pictures that are read from left to right (archlens/web/strip.js): what a model wrote is read with care, line by line."""
import json

from test_press import in_node

WHO = {"who": [{"k": "R", "n": "RabbitMQ", "is": "kolejka", "f": "mailbox"}, {"k": "P", "n": "program faktur", "f": "robot"}], "n": 3}
LATE = {"h": "Za wolno", "x": "bad", "say": "Program faktur robi PDF 34 s, a RabbitMQ czeka 30 s.", "q": "przed upływem `consumer_timeout`",
        "time": {"u": "s", "b": [{"n": "robi PDF", "a": 0, "b": 34, "x": "bad"}], "at": [{"q": 30, "n": "koniec czekania"}]}}
ROWS = {"h": "Skutek", "x": "bad", "say": "Dlatego powstaje druga faktura.", "rows": {"t": "faktury", "head": ["zamówienie", "faktura"], "r": [["A-16", "FV/80"], {"c": ["A-17", "FV/82"], "x": "bad", "t": "druga"}]}}
ACT = {"h": "Teraz", "x": "good", "say": "Powtórka jest pomijana.", "act": {"in": [["P", "zna numer", "good"], ["R"]], "go": [["R", "P", "drugi raz", "", "envelope"]]}}


def line(x):
    return json.dumps(x, ensure_ascii=False)


def js(script):
    return in_node(script)


def written(*panels):
    return "\n".join([line(WHO), *(line({"p": p}) for p in panels)])


def test_every_line_that_is_whole_is_a_picture_already():
    text = "Nagłówek.\n\n" + written(LATE, ROWS)
    half = text + "\n" + line({"p": ACT})[:60]
    whole, open_, first = js(f"console.log(JSON.stringify([{line(text)}, {line(half)}, 'Nagłówek.\\n\\n{{\"wh'].map(t => Plate.cut(t))))")
    assert [p["kind"] for p in whole["pic"]["panels"]] == ["time", "rows"] and whole["text"].strip() == "Nagłówek." and not whole["open"]
    assert whole["pic"]["n"] == 3  # the place for the one that is still to come is kept, so nothing jumps
    assert len(open_["pic"]["panels"]) == 2 and open_["open"] and "{" not in open_["text"]
    assert first["text"].strip() == "Nagłówek." and first["pic"] is None and first["open"]


def test_a_slip_costs_one_picture_and_never_the_others():
    text = "Tak.\n" + line(WHO) + "\n" + line({"p": LATE})[:-3] + "\n" + line({"p": ROWS}) + "\n\n**Co zrobić:** nic."
    got = js(f"console.log(JSON.stringify(Plate.cut({line(text)})))")
    assert [p["kind"] for p in got["pic"]["panels"]] == ["rows"] and got["text"].split("\n\n")[-1] == "**Co zrobić:** nic." and '"p"' not in got["text"]


def test_a_fence_around_the_lines_is_no_text():
    got = js(f"console.log(JSON.stringify(Plate.cut({line('Tak.' + chr(10) + '```json' + chr(10) + written(LATE) + chr(10) + '```' + chr(10) + 'Koniec.')})))")
    assert got["pic"] and "`" not in got["text"] and got["text"].split() == ["Tak.", "Koniec."]


def test_what_cannot_be_shown_is_left_out():
    bad = [{"say": "Samo zdanie."}, {"act": {"in": [["nikt"]]}}, {"rows": {"r": []}}, {"time": {"b": [{"n": "x", "a": 5, "b": 5}]}}, {"much": {"b": [{"n": "x", "q": "dużo"}]}}, {"code": []}, {"fork": {"q": "a?", "a": ["tak", "b"]}}, {"loop": ["raz"]}, {"list": [{}]}]
    assert js(f"console.log(JSON.stringify([Strip.clean({{ panels: {line(bad)} }}), Strip.clean({{ panels: 'x' }}), Strip.clean(null)]))") == [None] * 3


def test_all_eight_kinds_are_read():
    panels = [ACT, ROWS, LATE, {"much": {"u": "s", "b": [{"n": "dziś", "q": "48"}, {"n": "potem", "q": 0.9, "x": "good"}]}}, {"code": ["a === b", {"c": "[]", "x": "bad", "t": "nowy"}]},
              {"fork": {"q": "Jest już?", "a": ["tak", "pomija", "good", "bin"], "b": ["nie", "zapisuje"]}}, {"loop": {"l": [["rysuje", "window"], "zmienia"], "mid": "bez końca"}}, {"list": [{"n": "kod", "x": "done"}, "baza"]}]
    kinds = js(f"console.log(JSON.stringify({line(panels)}.map(p => {{ const c = Strip.clean({{ ...{line(WHO)}, panels: [p] }}); return c && c.panels[0]; }})))")
    assert [k["kind"] for k in kinds] == ["act", "rows", "time", "much", "code", "fork", "loop", "list"] == js("console.log(JSON.stringify(Strip.KINDS))")
    assert kinds[3]["much"]["b"][0]["q"] == 48 and kinds[7]["list"][0]["x"] == "good" and kinds[4]["code"][1]["x"] == "bad"


def test_what_is_kept_is_read_back_the_same():
    """A saved answer goes through the same gate as a new one."""
    hours = {"say": "O której.", "time": {"b": [{"n": "wdrożenie", "a": "12:30", "b": "13:05"}], "at": [{"q": "12:45", "n": "koniec"}]}}
    once, twice, told = js(f"const a = Plate.clean({{ ...{line(WHO)}, panels: {line([ACT, ROWS, LATE, hours])} }}), b = Plate.clean(JSON.parse(JSON.stringify(a))); console.log(JSON.stringify([a, b, Plate.told(b, 'pl')]))")
    assert once == twice
    assert "12:30-13:05" in told and "drugi raz" in told and "Dlatego powstaje druga faktura." in told  # nothing of it is lost for who does not see it


def test_who_takes_part_keeps_a_side_and_an_ink():
    got = js(f"console.log(JSON.stringify(Strip.clean({{ ...{line(WHO)}, panels: [{line(ACT)}] }})))")
    assert [s["k"] for s in got["panels"][0]["act"]["in"]] == ["R", "P"]  # as they are named in "who", whatever the picture says
    assert len({w["c"] for w in got["who"]}) == 2 and not {"red", "green"} & {w["c"] for w in got["who"]}  # red and green only judge


def test_the_pictures_fill_their_rows():
    three = [LATE, ROWS, {"act": {"in": [["R"], ["P"], ["B"]]}}]
    who = {"who": [*WHO["who"], {"k": "B", "n": "baza"}]}
    for width, n, cols, span in [(1070, 4, 4, [1, 1, 1, 1]), (694, 4, 2, [1, 1, 1, 1]), (694, 3, 2, [1, 1, 2]), (340, 3, 1, [1, 1, 1])]:
        assert js(f"console.log(JSON.stringify(Strip.places([], {n}, {width})))") == {"cols": cols, "span": span}
    wide = js(f"const c = Strip.clean({{ ...{line(who)}, panels: {line(three)} }}); console.log(JSON.stringify([1070, 694, 340].map(w => Strip.places(c.panels, 3, w))))")
    assert wide == [{"cols": 4, "span": [1, 1, 2]}, {"cols": 2, "span": [1, 1, 2]}, {"cols": 1, "span": [1, 1, 1]}]  # three who take part need the room of two


def test_an_answer_whose_words_stand_under_its_pictures_is_not_empty():
    answer = "Druga faktura jest blokowana.\n\n" + written(LATE, ROWS) + '\n===\n{"draw":"","next":["A mail?"]}'
    got, said = js(f"const r = Shot.read({line(answer)}); console.log(JSON.stringify([r, Shot.sayOf(r)]))")
    assert got["h"] == "Druga faktura jest blokowana." and got["say"] == "" and got["next"] == ["A mail?"] and got["whole"]
    assert said == LATE["say"] + " " + ROWS["say"]
    assert "Dlatego powstaje druga faktura." in js(f"console.log(JSON.stringify(Shot.said(Shot.read({line(answer)}))))")


def test_who_wants_it_short_gets_no_pictures():
    ask = js("console.log(JSON.stringify(['', 'brief'].map(want => Shot.prompt({ lang: 'pl', want, talk: 'a', here: 'b', bare: true }))))")
    assert "THE PICTURES" in ask[0] and "THE PICTURES" not in ask[1]


def test_an_order_without_a_unit_prints_no_numbers():
    order = {"h": "Teraz", "x": "good", "say": "Drugie zamówienie czeka na pierwsze.", "time": {"b": [{"n": "zamówienie A", "a": 0, "b": 2}, {"n": "zamówienie B", "a": 2, "b": 4}], "at": [{"q": 2, "n": "A kończy"}]}}
    timed = {**order, "time": {**order["time"], "u": "s"}}
    plain, seconds = js("console.log(JSON.stringify(%s.map(p => Strip.told(Strip.clean({ kind: 'strip', panels: [p] })))))" % json.dumps([order, timed], ensure_ascii=False))
    assert plain.endswith("[zamówienie A; zamówienie B; A kończy]") and "2" not in plain and "0" not in plain  # they say only what comes before what
    assert "zamówienie B: 2\u00a0s-4\u00a0s" in seconds


def test_a_head_in_two_pieces_leaves_nothing_in_the_words():
    text = "Zdanie.\n" + "\n".join([line({"who": WHO["who"]}), '{"n":3}', line({"p": LATE}), line({"p": ROWS})]) + "\n\n**Co zrobić:** Wdróż."
    got = js("const c = Strip.cut(%s); console.log(JSON.stringify([c.text, c.pic.n, c.pic.panels.length]));" % json.dumps(text))
    assert "{" not in got[0] and "Zdanie." in got[0] and got[0].strip().endswith("**Co zrobić:** Wdróż.") and got[1:] == [3, 2]
    alone = 'Odpowiedź serwera:\n{"n":3}\n'
    assert js("console.log(JSON.stringify(Strip.cut(%s)))" % json.dumps(alone)) is None  # without pictures it is what somebody wrote


def test_a_time_that_only_the_model_has_worked_out_is_not_printed():
    start = {"h": "Za wcześnie", "x": "bad", "say": "Nowa kopia wstaje 45 s.", "time": {"u": "s", "b": [{"n": "nowa kopia wstaje", "a": 0, "b": 45}, {"n": "nowa kopia odpowiada", "a": 45, "b": 60}], "at": [{"q": 0, "n": "klienci już wchodzą"}]}}
    show = "const o = Strip.clean({ kind: 'strip', panels: [%s] }); Strip.sure(o, %s); const again = Strip.clean(o); console.log(JSON.stringify([Strip.told(o), Strip.told(again), !!o.panels[0].time.b[1].no]));"
    said, kept, hidden = js(show % (json.dumps(start), json.dumps("aplikacja wstaje ok. 45 s, a przez minutę leci 502")))
    assert "nowa kopia wstaje: 0\u00a0s-45\u00a0s" in said and "nowa kopia odpowiada;" in said and "60" not in said and hidden
    assert kept == said  # and it stays so when it is read again
    for known in ("wstaje 45 s, odpowiada po 15 s", ""):  # it is told, or nobody knows what was told
        assert js(show % (json.dumps(start), json.dumps(known)))[2] is False
    example = {**start, "h": "Przykład"}
    assert js(show % (json.dumps(example), json.dumps("wstaje 45 s")))[2] is False  # an example that says it is one


def test_an_hour_is_known_when_somebody_has_named_it():
    day = {"h": "Piątek", "say": "Zadanie rusza za wcześnie.", "time": {"b": [{"n": "kopia bazy", "a": "2:00", "b": "3:30"}, {"n": "raport", "a": "3:00", "b": "4:00"}]}}
    said = js("const o = Strip.clean({ kind: 'strip', panels: [%s] }); console.log(JSON.stringify(Strip.told(Strip.sure(o, 'kopia 2:00-3:30, raport o 3:00'))));" % json.dumps(day))
    assert "kopia bazy: 2:00-3:30" in said and "4:00" not in said
    made_up = {**day, "time": {"b": [{"n": "przepustka", "a": "10:00", "b": "10:15"}, {"n": "wniosek", "a": "10:05", "b": "10:25"}]}}
    said = js("const o = Strip.sure(Strip.clean({ kind: 'strip', panels: [%s] }), 'wylogowuje co 15 minut'); console.log(JSON.stringify([Strip.told(o), Strip.told(Strip.clean(o))]));" % json.dumps(made_up))
    assert "przepustka: 15\u00a0min; wniosek]" in said[0] and "10:" not in said[0] and said[0] == said[1]
