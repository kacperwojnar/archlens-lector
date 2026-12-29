"""The stage of a slide without the page: what a model may put on it, where it stands, how a graph is laid out, and the plan that comes before the slides
(lector/web/deck/slidekit.js and board.js)."""
import json
import sys
from itertools import combinations
from pathlib import Path

from scripts import in_node

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "e2e"))
import decks  # noqa: E402 (the invented set of slides that the tests in the browser show)

PAGE = """const cfg = { lang: 'pl', tell: '', guides: { slides: 'Dużo wykresów.' } }, short = (t, n) => String(t || '').slice(0, n), tkSafe = s => String(s), langName = l => l, L = null, cur = 0, slLast = null,
  PRESETS = {}, PRESET_NAMES = [], liveOf = v => v || null;\n"""


def run(script, **given):
    return in_node(PAGE + "".join(f"const {k} = {json.dumps(v, ensure_ascii=False)};\n" for k, v in given.items()) + f"console.log(JSON.stringify((() => {{ {script} }})()));")


def apart(boxes):
    """No two of these places share a cell."""
    return all(a[0] + a[2] <= b[0] or b[0] + b[2] <= a[0] or a[1] + a[3] <= b[1] or b[1] + b[3] <= a[1] for a, b in combinations(boxes, 2))


def test_every_tool_is_described_named_and_can_be_drawn():
    shelf, specs, named = run("return [SlideKit.shelf(), SlideKit.specs(), SlideKit.NAMES.map(n => [n, SlideKit.title(n, 'pl'), SlideKit.title(n, 'en'), SlideKit.best(n)])]")
    assert len(named) >= 45 and all(title and other and len(best) > 12 for _, title, other, best in named)
    assert all(f"- {n}" in shelf and f"- {n}: {{" in specs for n, *_ in named)
    used = {e["tool"] for plan, _ in decks.DECK for e in plan["els"]}
    kept = run("return deck.map(([p, s]) => { const x = norm(s, boardSlide(p)); return [x.els.map(e => e.tool), p.els.map(e => e.tool)]; })", deck=decks.DECK)
    assert all(got == wanted for got, wanted in kept) and len(used) >= 30


def test_at_is_always_the_place_of_an_element():
    """Three tools of the short answers have a key of that name for something else. In one object both cannot stand."""
    got = run("""const x = SlideKit.clean({ id: 'st', tool: 'states', at: [0, 1, 6, 4], start: 'b', items: [{ id: 'a', n: 'Nowy' }, { id: 'b', n: 'Wysłany' }], moves: [{ from: 'b', to: 'a', t: 'cofnij' }] });
      return [x.at, x.start, SlideKit.given(x).at, ...['states', 'path', 'diff'].map(n => SlideKit.specs([n]).includes('"at":'))]""")
    assert got == [[0, 1, 6, 4], "b", "b", False, False, False]


def test_a_place_that_is_good_stays_and_one_that_is_not_is_put_right():
    good = [{"id": "head", "tool": "title", "at": [0, 0, 12, 1]}, {"id": "a", "tool": "graph", "at": [0, 1, 8, 6]}, {"id": "b", "tool": "chart", "at": [8, 1, 4, 6]}]
    odd = [{"id": "head", "tool": "title", "at": [0, 0, 12, 1]}, {"id": "a", "tool": "table", "at": [3, 0, 40, 5]}, {"id": "b", "tool": "chart", "at": [-4, 2, 1, 1]}, {"id": "c", "tool": "text", "at": None}, {"id": "n", "tool": "arrow"}]
    many = [{"id": f"e{i}", "tool": t, "at": [0, 0, 12, 9]} for i, t in enumerate(("title", "graph", "table", "chart", "lanes", "code", "points", "tree"))]
    kept, right, full = run("return [good, odd, many].map(x => SlideKit.seat(x).map(e => e.at || null))", good=good, odd=odd, many=many)
    assert kept == [x["at"] for x in good]
    for boxes in (right[:-1], full):
        assert all(c >= 0 and r >= 0 and w > 0 and h > 0 and c + w <= 12 and r + h <= 9 for c, r, w, h in boxes) and apart(boxes)
    assert right[-1] is None  # an arrow has no place of its own


def test_what_cannot_be_drawn_is_left_out_and_nothing_points_to_it():
    got = run("""const s = norm({ title: 'Zwrot', els: [{ id: 'a', tool: 'points', at: [0, 0, 6, 6], items: ['jeden'] }, { id: 'b', tool: 'graph', at: [6, 0, 6, 6], nodes: [] }, { id: 'c', tool: 'nie-ma' }, { id: 'x', tool: 'arrow', from: 'a', to: 'b' }, { id: 'm', tool: 'live', at: [0, 6, 6, 3] }],
      say: [{ t: 'Pierwsze.', e: 'a', p: 1 }, { t: 'Drugie.', e: 'b', p: 'sklep' }] });
      return [s.els.map(e => e.id), s.lines.map(l => [l.e || '', l.p || 0]), s.points, norm({ title: 'Pusty', els: [{ id: 'b', tool: 'graph', nodes: [] }], say: [{ t: 'Nic.' }] })]""")
    assert got == [["a"], [["a", 1], ["", 0]], ["jeden"], None]


def test_the_narrator_can_point_at_every_part():
    graph = decks.DECK[1][1]["els"][1]
    got = run("const g = SlideKit.clean({ ...graph, at: [0, 1, 9, 6] }); return ['shop', 'gate', 'shop>gate', 'gate>done', 'done>shop', '2', 0, 'nikt'].map(p => SlideKit.part(g, p))", graph=graph)
    assert got == [1, 2, 5, 7, 0, 2, 0, 0]


def test_a_graph_is_laid_out_without_boxes_on_each_other():
    cases = [
        (["a", "b", "c", "d"], ["a>b", "b>c", "b>d"]), (["a", "b", "c"], ["a>b", "b>c", "c>a"]), (["a", "b", "c", "d", "e", "f"], ["a>c", "b>c", "c>d", "c>e", "a>f", "e>f"]),
        (["a", "b"], []), (["a", "b", "c", "d"], ["a>b", "b>c", "c>d", "a>d"]), (list("abcdefgh"), ["a>b", "a>c", "a>d", "b>e", "c>e", "d>f", "e>g", "f>g", "g>h", "h>a"]),
    ]
    given = [{"nodes": [{"id": n, "n": n, "t": "", "f": "", "k": ""} for n in nodes], "ways": [{"a": w[0], "b": w[2], "t": "", "k": ""} for w in ways]} for nodes, ways in cases]
    for g, *laid in run("return given.map(g => [g, SlideKit.layout(g, true), SlideKit.layout(g, false)])", given=given):
        for x in laid:
            boxes, (x0, y0, w, h) = [[n["x"], n["y"], x["w"], x["h"]] for n in x["nodes"]], x["box"]
            assert apart(boxes) and all(x0 <= b[0] and y0 <= b[1] and b[0] + b[2] <= x0 + w and b[1] + b[3] <= y0 + h for b in boxes)
            assert len(x["ways"]) == len(g["ways"]) and all(way["d"].startswith("M") and "NaN" not in way["d"] for way in x["ways"])


def test_the_plan_is_asked_for_first_and_the_writer_keeps_to_it():
    plan, write, free, board = run("""const b = boardOf({ thread: 'zwrot 1042', look: 'mapa zostaje', slides: deck.map(x => x[0]) });
      return [lessonPrompt('Zwroty', 8, 'pl', '', 'plan'), lessonPrompt('Zwroty', 8, 'pl', '', b), lessonPrompt('Zwroty', 8, 'pl', '', null), b]""", deck=decks.DECK[:3])
    assert "You are now the director of these slides" in plan and "Slides: 6 to 11, as many as the matter needs; 8 is the usual number." in plan and '"say"' not in plan
    assert "You are now the director" not in write and "<<<BOARD" in write and "Slides: exactly 3." in write and "zwrot 1042" in write
    assert "- graph: {" in write and "- memo: {" not in write  # only what stands in the plan is explained
    assert "How a slide is composed" in free and "- memo: {" in free and "Slides: exactly 8." in free  # without a plan the whole of it is asked for at once
    assert all("Dużo wykresów." in x for x in (plan, write, free))  # what they always want is known to both
    assert [s["title"] for s in board["slides"]] == [p["title"] for p, _ in decks.DECK[:3]]
    again = run("return [boardOf(b), boardAgain(b, 'Mniej tekstu')]", b=board)
    assert again[0] == board and "Mniej tekstu" in again[1] and "Droga jednego zwrotu" in again[1]


def test_a_slide_takes_from_the_plan_what_the_writer_left_out():
    plan, slide = decks.DECK[4]
    got = run("const s = norm(slide, boardSlide(plan)); return [s.els.map(e => [e.id, e.at || null, e.tone || '', e.when || '']), norm(JSON.parse(JSON.stringify(s)))]", plan=plan, slide=slide)
    assert ["end", [7, 5, 5, 4], "ink", "said"] in got[0]
    assert [e["id"] for e in got[1]["els"]] == [e[0] for e in got[0]]  # it is read again as it was kept


def test_lines_of_the_project_come_from_the_project():
    source = "\n".join(["// File: shop/payments.py", *(f"linia {i}" for i in range(2, 22))])
    got = run("""const s = norm({ title: 'Kod', els: [{ id: 'c', tool: 'code', at: [0, 0, 8, 6], ref: [3, 5] }, { id: 't', tool: 'text', at: [8, 0, 4, 4], t: 'Trzy wiersze.' }], say: [{ t: 'Tutaj.', e: 'c', c: [4, 4] }] });
      const gone = JSON.parse(JSON.stringify(s)); fromRef(s, source); fromRef(gone, ''); return [s.els[0], gone.els.map(e => e.id)]""", source=source)
    assert (got[0]["code"], got[0]["code0"], got[0]["file"]) == ("linia 3\nlinia 4\nlinia 5", 3, "shop/payments.py") and got[1] == ["t"]


def test_files_that_share_a_folder_stand_in_it_once():
    got = run("return SlideKit.tree([{ p: 'shop/payments.py' }, { p: 'shop/store.py' }, { p: 'src/deep/down/one.cs' }]).map(r => [r.n, r.deep, r.i])")
    assert got == [["shop/", 0, -1], ["payments.py", 1, 0], ["store.py", 1, 1], ["src/deep/down/", 0, -1], ["one.cs", 1, 2]]
