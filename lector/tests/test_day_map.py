"""What of the model's answer gets onto the map of a day: only what rests on something that was said that day."""
import json

from test_press import in_node

MAP = "const map = () => ({ title: '', gist: '', thoughts: [], links: [], next: [], talks: [] });"
REFS = "const refs = { '1.1': { source: 'claude', chat: 'c', id: 'u1', q: 'a' }, '1.2': { source: 'claude', chat: 'c', id: 'u2', q: 'b' } };"


def read(*rows, then="m"):
    return in_node(MAP + REFS + "const m = map(); for (const x of " + json.dumps(rows) + ") dyLine(m, x, refs); console.log(JSON.stringify(" + then + "));")


def thought(name, **more):
    return {"id": name, "in": "done", "k": "checked", "h": "H " + name, "say": "S", "from": ["1.1"], **more}


def test_a_thought_without_a_message_behind_it_is_left_out():
    got = read(thought("a"), thought("b", **{"from": ["7.7"]}), thought("c", **{"from": []}), thought("d", **{"from": "1.1"}), thought("e", **{"from": ["[1.2]", "7.7", "1.2"]}))
    assert [t["id"] for t in got["thoughts"]] == ["a", "e"]
    assert [r["id"] for r in got["thoughts"][1]["from"]] == ["u2"]


def test_a_conclusion_rests_on_two_thoughts_and_never_on_another_conclusion():
    end = {"in": "sum", "k": "seen", "h": "End"}
    got = read(thought("a"), thought("b"), {"id": "s1", **end, "of": ["a", "b"]}, {"id": "s2", **end, "of": ["a", "s1"]}, {"id": "s3", **end, "of": ["a", "a"]}, {"id": "s4", **end, "of": ["a", "zz"]})
    assert [t["id"] for t in got["thoughts"]] == ["a", "b", "s1"]


def test_a_thread_needs_two_ends_and_a_reason():
    got = read(thought("a"), thought("b"), {"a": "a", "b": "b", "how": "one cause"}, {"a": "b", "b": "a", "how": "again"}, {"a": "a", "b": "a", "how": "itself"}, {"a": "a", "b": "zz", "how": "nowhere"}, {"a": "a", "b": "b"})
    assert got["links"] == [{"a": "a", "b": "b", "how": "one cause"}]


def test_what_nobody_knows_is_never_called_checked():
    got = read(thought("a", k="proven"), thought("b", k=None), {"id": "s", "in": "sum", "k": "sure", "h": "End", "of": ["a", "b"]})
    assert [t["k"] for t in got["thoughts"]] == ["said", "said", "guess"]


def test_rubbish_does_no_harm():
    got = read(None, 5, "x", [], {}, {"id": "a"}, {"in": "constructor", "id": "a", "h": "x", "from": ["1.1"]}, thought("<b>"), thought("a"), thought("a"), {"next": ["Q?", 3, ""]})
    assert [t["id"] for t in got["thoughts"]] == ["a"] and got["next"] == ["Q?"]


def test_a_map_read_from_the_disk_is_the_map_that_was_kept():
    rows = [{"gist": "G", "title": "T"}, thought("a"), thought("b", **{"in": "open", "k": "problem"}), {"a": "a", "b": "b", "how": "why"}, {"id": "s", "in": "sum", "k": "seen", "h": "End", "say": "", "of": ["a", "b"]}, {"next": ["Q?"]}]
    kept, again = read(*rows, then="[m, dyClean(JSON.parse(JSON.stringify(m)))]")
    assert {k: again[k] for k in kept} == kept
    assert read(then="dyClean({ thoughts: 'x', links: null, at: 3, talks: {} })")["thoughts"] == []


def test_every_word_of_the_page_is_there_in_both_languages():
    pl, en = in_node("console.log(JSON.stringify(['pl', 'en'].map(l => Object.keys(DYWORDS[l]).sort())))")
    assert pl == en
    assert in_node("console.log(JSON.stringify(Object.entries(DYKINDS).flatMap(([p, k]) => [p, ...k]).filter(k => !DYWORDS.pl['dy_' + k])))") == []
