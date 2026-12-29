"""The walk: code and a drawing that grow one step at a time. Nothing stands there before it is spoken of, nothing lies on something else, and what was
saved opens again as it was. Beside it, how much is told and what somebody means by a remark: the rules that decide what an explanation holds."""
import json

import pytest
from test_press import in_node

import sync_press

CODE = {"lang": "C#", "at": "Checkout.cs", "text": "public class Checkout\n{\n    private readonly IDelivery _delivery;\n\n    public decimal Total(decimal kg)\n    {\n        return _delivery.Cost(kg);\n    }\n}"}
SCENE = {"items": [{"id": "shop", "k": "box", "n": "Checkout", "at": [0, 0], "size": [1, 1]}, {"id": "way", "k": "box", "n": "IDelivery", "at": [1, 0], "size": [1, 1], "tone": "main"},
                   {"id": "cost", "k": "value", "n": "koszt", "t": "?", "at": [1, 1], "size": [1, 1]}],
         "links": [{"id": "asks", "from": "shop", "to": "way", "t": "Cost(2)"}]}
STEPS = [{"h": "Checkout nie wie, kto liczy", "say": "Ma tylko umowę.", "show": ["shop"], "lines": [1, 3], "note": "tylko umowa"},
         {"h": "Pyta umowę o koszt", "say": "Wywołanie trafia do tego, kogo wybrano.", "show": ["way", "asks", "cost"], "on": ["way"], "set": {"cost": "12 zł"}, "lines": [7, 5], "more": "Wybór stoi gdzie indziej."}]
WALK = {"block": "walk", "code": CODE, "scene": SCENE, "steps": STEPS}


def walk(script: str, **given):
    names = "".join(f"const {k} = {json.dumps(v, ensure_ascii=False)};\n" for k, v in given.items())
    page = sync_press.PAGE.read_text(encoding="utf-8")
    reader = page[page.index("function jsonRun(s,from){"):]  # it stands in the page itself, and reads what a model wrote line by line
    return in_node("const cfg = { lang: 'pl' };\n" + reader[:reader.index("\nfunction sceneOfRaw")] + "\n" + names + script)


def test_a_walk_is_read_and_opens_again_as_it_was_saved():
    once, twice = walk("const a = Deck.form(w), b = Deck.form(JSON.parse(JSON.stringify(a))); console.log(JSON.stringify([a, b]))", w=WALK)
    assert once == twice and once["block"] == "walk"
    assert once["code"]["lines"][2] == "    private readonly IDelivery _delivery;" and len(once["code"]["lines"]) == 9
    first, second = once["steps"]
    assert first["lines"] == [1, 3] and second["lines"] == [5, 7]  # the first and the last line, whichever came first
    assert second["set"] == {"cost": "12 zł"} and second["on"] == ["way"] and second["more"] == "Wybór stoi gdzie indziej."


def test_what_does_not_fit_is_left_out_and_the_rest_stays():
    odd = {**WALK, "steps": [{**STEPS[0], "show": ["shop", "nobody"], "lines": [40, 50]}, {"note": "ani nagłówka, ani słów"}, STEPS[1]],
           "scene": {**SCENE, "links": [*SCENE["links"], {"from": "shop", "to": "nobody"}, {"from": "shop", "to": "shop"}]}}
    got = walk("console.log(JSON.stringify(Deck.form(w)))", w=odd)
    assert [s["show"] for s in got["steps"]] == [["shop"], ["way", "asks", "cost"]] and got["steps"][0]["lines"] is None
    assert [x["id"] for x in got["scene"]["links"]] == ["asks"]
    for nothing in ({**WALK, "steps": []}, {**WALK, "code": None, "scene": None}, {"block": "walk"}):
        assert walk("console.log(JSON.stringify(Deck.form(w)))", w=nothing) is None


def test_two_things_seen_together_never_lie_on_each_other():
    crowd = {"items": [{"id": f"i{n}", "k": "box", "n": f"Rzecz {n}", "at": [0, 0], "size": [2, 1]} for n in range(6)], "links": []}
    ids = [x["id"] for x in crowd["items"]]
    got = walk("console.log(JSON.stringify(Deck.form(w).scene.items.map(x => [x.at, x.size])))", w={"block": "walk", "scene": crowd, "steps": [{"h": "Wszystkie naraz", "show": ids}]})
    cells = [(c, r) for (x, y), (w, h) in got for c in range(x, x + w) for r in range(y, y + h)]
    assert len(got) == 6 and len(cells) == len(set(cells)) and all(0 <= c < 6 and 0 <= r < 6 for c, r in cells)


def test_a_new_picture_gets_the_whole_room():
    """Things that are never seen together may share a place, and what stood alone at the edge is not left there."""
    scene = {"items": [{"id": "a", "k": "box", "n": "Najpierw", "at": [0, 0]}, {"id": "b", "k": "box", "n": "Potem", "at": [4, 3], "size": [2, 2]}], "links": []}
    got = walk("const b = Deck.form(w); console.log(JSON.stringify(Walk.acts(b).map(a => [a.key, a.cols, a.rows, [...a.place]])))", w={
        "block": "walk", "scene": scene, "steps": [{"h": "Jedno", "show": ["a"]}, {"h": "Drugie", "hide": ["a"], "show": ["b"]}]})
    assert got == [[0, 1, 1, [["a", {"at": [0, 0], "size": [1, 1]}]]], [1, 2, 2, [["b", {"at": [0, 0], "size": [2, 2]}]]]]


def test_a_line_of_growth_keeps_its_points_and_its_ruler():
    plot = {"id": "p", "k": "plot", "n": "Kroki", "x": ["1", "10", "100"], "xn": "n", "top": 100, "rows": [{"n": "O(n)", "v": [1, 10, 100], "k": "main"}, {"n": "O(1)", "v": [1, None, 1], "k": "quiet"}, {"n": "pusta", "v": [1]}]}
    got = walk("console.log(JSON.stringify(Deck.form(w).scene.items[0]))", w={"block": "walk", "scene": {"items": [plot]}, "steps": [{"h": "Rośnie z n", "show": ["p"]}]})
    assert [r["n"] for r in got["rows"]] == ["O(n)", "O(1)"] and got["rows"][1]["v"] == [1, None, 1] and got["top"] == 100
    empty = {**plot, "rows": []}
    assert walk("console.log(JSON.stringify(Deck.form(w)))", w={"block": "walk", "scene": {"items": [empty]}, "steps": [{"h": "Nic", "show": ["p"]}]}) is None


def test_cells_say_by_their_numbers_how_each_of_them_stands():
    """The places of a table, or the pairs of two loops: they are counted from 0, and what nobody has said anything about lies there quietly."""
    item = {"id": "t", "k": "cells", "n": "sto pozycji", "cells": 100, "cols": 20, "off": ["0-49"], "at": [0, 0]}
    got, again, seen = walk("""const b = Deck.form(w), i = b.scene.items[0], s = Walk.at(b, 1).text.t; console.log(JSON.stringify([[i.cells.length, i.cols], Deck.form(JSON.parse(JSON.stringify(b))), Walk.stand(100, s)]))""", w={
        "block": "walk", "scene": {"items": [item]}, "steps": [{"h": "Połowa odpada", "show": ["t"]}, {"h": "I znowu", "set": {"t": {"on": [74], "off": ["0-49", "75-99", "nic", "5-"]}}}]})
    assert got == [100, 20] and again["scene"]["items"][0]["cells"] == [""] * 100
    assert [n for n, x in enumerate(seen) if x == "on"] == [74] and [n for n, x in enumerate(seen) if not x] == list(range(50, 74))
    many = walk("console.log(JSON.stringify(Deck.form(w).scene.items[0].cells.length))", w={"block": "walk", "scene": {"items": [{**item, "cells": 5000}]}, "steps": [{"h": "Dużo", "show": ["t"]}]})
    assert many == 400  # more of them cannot be told apart
    assert walk("console.log(JSON.stringify(Deck.form(w)))", w={"block": "walk", "scene": {"items": [{**item, "cells": 1}]}, "steps": [{"h": "Jedna", "show": ["t"]}]}) is None


@pytest.mark.parametrize("chosen, asked, out", [("mid", "", "mid"), ("long", "", "long"), ("long", "short", "short"), ("", "", "mid"), ("odd", "", "mid")])
def test_the_question_counts_more_than_the_setting(chosen, asked, out):
    assert walk("cfg.amount = chosen; console.log(JSON.stringify(dkLen({ brief: asked ? { len: asked } : null })))", chosen=chosen, asked=asked) == out


def test_how_many_parts_there_are_is_left_to_the_question_until_a_length_is_chosen():
    script = "console.log(JSON.stringify([['mid', ''], ['short', ''], ['mid', 'mid'], ['long', 'short']].map(([a, l]) => { cfg.amount = a; return dkSized({ brief: l ? { len: l } : null }); })))"
    assert walk(script) == ["", "short", "mid", "short"]


DEAL = {"got": "Chcesz zobaczyć każdą klasę osobno.", "who": "easy", "lean": "", "len": "long", "goal": "nie wiadomo", "must": ["O(1) na kodzie", "", 7, "O(n) na kodzie"], "drop": ["historia"], "parts": ["O(1)", "O(n)"]}


def test_what_was_understood_changes_what_was_chosen_before():
    text = "Najpierw słowo.\n```json\n" + json.dumps(DEAL, ensure_ascii=False) + "\n```"
    deal, o = walk("""const d = mdDeal(text), o = mdSettle({ refine: 'x', lean: 'deep', depth: 'deep', brief: { who: 'deep', len: 'short', own: 'krótko', plan: [{ t: 'stary plan' }] } }, d);
      console.log(JSON.stringify([d, { depth: o.depth, lean: o.lean, brief: o.brief }]))""", text=text)
    assert deal["must"] == ["O(1) na kodzie", "O(n) na kodzie"] and deal["goal"] == "" and deal["parts"] == ["O(1)", "O(n)"]
    assert o["depth"] == "easy" and o["lean"] == "" and o["brief"]["who"] == "easy" and o["brief"]["len"] == "long"
    assert not o["brief"].get("plan") and not o["brief"].get("own")


def test_a_lesson_stays_a_lesson_and_words_that_say_nothing_change_nothing():
    lean, none, same = walk("""const d = mdDeal(JSON.stringify(deal)), old = { lean: 'deep', depth: 'mid' };
      console.log(JSON.stringify([mdSettle({ lean: 'learn' }, d).lean, ['Nie wiem.', '', '{"got":""}', '[1]'].map(mdDeal), mdSettle(old, null) === old]))""", deal=DEAL)
    assert lean == "learn" and none == [None] * 4 and same is True


def test_only_what_is_missing_comes_back_and_never_more_than_two():
    lacks = {"lacks": [{"what": "", "after": 1}, {"what": "co po restarcie", "after": "2"}, {"what": "koszt", "after": None}, {"what": "trzecie", "after": 1}]}
    got, none = walk("console.log(JSON.stringify([mdLacks(JSON.stringify(x)), [mdLacks('Nic nie brakuje.'), mdLacks('{\"lacks\":[]}')]]))", x=lacks)
    assert got == [{"what": "co po restarcie", "after": 2}, {"what": "koszt", "after": 0}] and none == [[], []]


def test_understanding_stands_above_every_other_rule():
    """Cards, lessons, what is added later, slides and guides through a field: each is told the same thing first."""
    deck = {f: (sync_press.HERE / "deck" / f).read_text(encoding="utf-8") for f in ("prompt.js", "brief.js", "dig.js")}
    assert deck["prompt.js"].count("${DK_FIRST}") >= 3 and "${DK_FIRST}" in deck["brief.js"] and "${DK_FIRST}" in deck["dig.js"]
    rules = walk("console.log(JSON.stringify([DK_FIRST, DK_HOOK]))")
    assert "ONE new thing" in rules[0] and "ONE strong hook" in rules[0] and "the mechanism itself can be seen" in rules[1]
    page = sync_press.PAGE.read_text(encoding="utf-8")
    craft = page[page.index("const CRAFT="):page.index("const TEACH=")]
    assert "One gap at a time" in craft and "it is never made up" in craft and "surprising question" not in page


# two columns and three rows, as they stand in the narrow place beside a piece of code
GRID = {f"{c}{r}": {"x": c * 230, "y": r * 130, "w": 160, "h": 90} for c in (0, 1) for r in (0, 1, 2)}


def crosses(a, b, box):
    return (min(a[0], b[0]) < box["x"] + box["w"] and max(a[0], b[0]) > box["x"] and min(a[1], b[1]) < box["y"] + box["h"] and max(a[1], b[1]) > box["y"])


def test_an_arrow_goes_over_no_box_wherever_the_two_stand():
    names = list(GRID)
    pairs = [(f, t) for f in names for t in names if f != t]
    got = walk("""console.log(JSON.stringify(pairs.map(([f, t]) => Walk.way(grid[f], grid[t], { others: Object.keys(grid).filter(k => k !== f && k !== t).map(k => grid[k]), W: 390, H: 350 }))))""",
               grid=GRID, pairs=pairs)
    for (f, t), way in zip(pairs, got):
        assert all(a[0] == b[0] or a[1] == b[1] for a, b in zip(way, way[1:])), (f, t, way)
        for name, box in GRID.items():
            assert not any(crosses(a, b, box) for a, b in zip(way, way[1:])), (f, t, name, way)
        for end, name in ((way[0], f), (way[-1], t)):  # it begins and ends at the edge of its own two
            box = GRID[name]
            assert box["x"] - 6 <= end[0] <= box["x"] + box["w"] + 6 and box["y"] - 6 <= end[1] <= box["y"] + box["h"] + 6


def test_two_arrows_do_not_lie_on_each_other_and_their_words_cover_nothing():
    got = walk("""const all = Object.keys(grid), links = [['01', '02'], ['12', '01'], ['01', '11'], ['01', '10'], ['10', '00']], done = [], put = [];
      links.forEach(([f, t]) => done.push(Walk.way(grid[f], grid[t], { others: all.filter(k => k !== f && k !== t).map(k => grid[k]), past: done.map(pts => ({ pts })), W: 390, H: 350 })));
      done.forEach((pts, i) => put.push(Walk.spot(pts, { w: 58, h: 15, word: 1 }, { boxes: all.map(k => grid[k]), put: [...put], lines: done.filter((_, k) => k !== i), W: 390, H: 350 }).box));
      console.log(JSON.stringify([done, put]))""", grid=GRID)
    ways, words = got
    parts = [(i, min(a[k], b[k]), max(a[k], b[k]), a[1 - k], k) for i, w in enumerate(ways) for a, b in zip(w, w[1:]) for k in ([0] if a[1] == b[1] else [1])]
    for i, lo, hi, at, k in parts:
        assert not any(i != j and k == m and abs(at - to) < 6 and min(hi, top) - max(lo, low) > 8 for j, low, top, to, m in parts)
    apart = [*GRID.values(), *words]
    for i, w in enumerate(words):
        for o in apart:
            assert o is w or w["x"] >= o["x"] + o["w"] or o["x"] >= w["x"] + w["w"] or w["y"] >= o["y"] + o["h"] or o["y"] >= w["y"] + w["h"], (i, w, o)
