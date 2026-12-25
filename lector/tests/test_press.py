"""The Lector page carries a copy of the picture engine and of the map of thoughts; both must stay the same as the archlens files."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync_press


@pytest.mark.parametrize("source, start, end", sync_press.PARTS + sync_press.STYLES, ids=lambda x: x.name if isinstance(x, Path) else "")
def test_the_page_has_the_current_engines(source, start, end):
    _, copy, _ = sync_press.split(sync_press.PAGE.read_text(encoding="utf-8"), start, end)
    assert copy == source.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


def test_both_apps_sign_in_the_same_way_and_share_their_settings():
    for theirs, ours in sync_press.COPIES:
        assert ours.read_text(encoding="utf-8") == theirs.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


def test_collage_is_the_main_look():
    page = sync_press.PAGE.read_text(encoding="utf-8")
    assert '<html lang="en" data-look="kolaz">' in page
    looks = page[page.index("const looks=["):]
    looks = looks[:looks.index("]]")]
    assert looks.index("'kolaz'") < looks.index("'grafit'") < looks.index("'current'")
    assert "const look=id==='current'||LOOKS[id]?id:'kolaz'" in page  # nothing chosen, or a look that is gone


def test_the_model_is_asked_for_drawings_the_press_can_print():
    page = sync_press.PAGE.read_text(encoding="utf-8")
    rules = page[page.index("const DIAGRAM="):]
    rules = rules[:rules.index("`;")]
    assert "cream paper" in rules and "Room for the engravings" in rules and "Never name a colour" in rules
    assert "pure black" not in page and "watches slides on AR glasses" not in page


def test_a_red_word_on_a_box_is_printed_in_ink():
    engine = sync_press.SOURCE.read_text(encoding="utf-8")
    assert engine.count("classList.add('bad')") == 1
    assert "if (k === 'r' && !dk) e.classList.add('bad')" in engine


def in_node(script: str):
    """What the script prints, with both engines loaded; they need no page until something is drawn."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    code = "\n".join(source.read_text(encoding="utf-8") for source, _, _ in sync_press.PARTS)
    out = subprocess.run([node, "-"], input=code + "\n" + script, capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert out.returncode == 0, out.stderr[-800:]
    return json.loads(out.stdout)


TREE = "const N = [{ id: 'r', title: 'Root' }, { id: 'a', parent: 'r', title: 'A' }, { id: 'b', parent: 'r', title: 'B' }, { id: 'c', parent: 'a', title: 'C' }];"


def test_a_thought_keeps_its_place_when_another_one_grows():
    """The place is a part of what is remembered: a new thought must not push the old ones around."""
    before, after, again = in_node(TREE + """
      const one = Mind.layout(N), more = [...N, { id: 'd', parent: 'a', title: 'D' }];
      console.log(JSON.stringify([one, Mind.layout(more, one), Mind.layout(N)]));""")
    assert again == before  # and the same thoughts always lie in the same places
    assert set(before) == {"r", "a", "b", "c"} and "d" in after
    assert {k: after[k] for k in before} == before
    assert len({(v["x"], v["y"]) for v in after.values()}) == 5  # nobody stands on somebody else


def test_every_thought_has_a_picture_of_its_own():
    figs = in_node("""const N = [1, 2, 3].map(i => ({ id: 'n' + i, title: 'Order ' + i }));
      console.log(JSON.stringify(Mind.own(N, () => ['parcel', 'key', 'bank']).map(n => n.fig)));""")
    assert figs == ["parcel", "key", "bank"]


def test_the_lesson_prompts_teach_with_the_same_craft():
    page = sync_press.PAGE.read_text(encoding="utf-8")
    assert "const CRAFT=" in page and page.count("${CRAFT}") >= 2
    for field in ("kick", "pull", "aha", "by"):
        assert f'"{field}"' in page


@pytest.mark.parametrize("name", ["lector", "archlens"])
def test_the_scripts_of_the_page_can_be_read(name, tmp_path):
    """One word declared twice stops the whole page, and nothing else would notice before a browser does."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    if name == "lector":
        page = sync_press.PAGE.read_text(encoding="utf-8")
        code = "\n;\n".join(part.split("</script>", 1)[0] for part in page.split("<script>")[1:])
    else:
        code = "\n;\n".join(sync_press.SOURCE.with_name(part + ".js").read_text(encoding="utf-8") for part in ("press", "mind", "fresh", "words", "board", "levels", "scene", "aim", "kit", "shot", "here", "app"))
    (tmp_path / "page.js").write_text(code, encoding="utf-8")
    out = subprocess.run([node, "--check", str(tmp_path / "page.js")], capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert out.returncode == 0, out.stderr[-800:]


def test_the_dots_between_two_thoughts_are_connected():
    """The shortest way: a thread between two branches before the way back through the centre."""
    direct, told, back, none = in_node("""
      const N = [{ id: 'r', title: 'Root' }, { id: 'a', parent: 'r', title: 'A', via: 'money' }, { id: 'b', parent: 'r', title: 'B' }, { id: 'c', parent: 'a', title: 'C' }, { id: 'd', parent: 'b', title: 'D' }, { id: '?', parent: 'a', title: 'Why?', ghost: true }];
      const way = (L, a, b) => Mind.dots(N, L, a, b).map(s => [s.id, s.by || '', s.how || ''].join(' ').trim());
      console.log(JSON.stringify([way([{ a: 'c', b: 'd', how: 'a key', same: true }], 'a', 'b'), way([{ a: 'c', b: 'b', how: 'waits for' }], 'c', 'b'), way([], 'c', 'd'), way([], 'c', '?')]));""")
    assert direct == ["a", "r from money", "b grew"] or direct == ["a", "c grew", "d same a key", "b from"]
    assert told == ["c", "b link waits for"]
    assert back == ["c", "a from", "r from money", "b grew", "d grew"] and none == []


def test_every_figure_can_be_called_and_says_what_it_is():
    """355 engravings: each is described for the lesson model, and each new one answers to its name in both languages."""
    got = in_node("""const F = Object.keys(Press.FIG), told = Object.keys(Press.PLACE).concat(Press.NAMES, Object.values(Press.ICON));
      console.log(JSON.stringify({ n: F.length, mute: F.filter(f => !told.includes(f)), ghosts: told.filter(f => !Press.FIG[f]),
        named: ['Szlaban', 'Kot na parapecie', 'Zwrotnica', 'Traffic lights', 'Skarbiec', 'Conveyor belt', 'A paper plane', 'Order', 'Baza danych', 'Web API', 'Message queue', '.NET host', 'MapController'].map(Press.named),
        picked: ['Backpressure in RabbitMQ', 'Sandbox for code', 'Losowe próbkowanie', 'Zapora sieciowa', 'What is a feature flag'].map(t => Press.pick(t)) }));""")
    assert got["n"] >= 355 and got["mute"] == [] and got["ghosts"] == []
    assert got["named"] == ["barrier", "cat", "points", "lights", "chest", "conveyor", "glider", "parcel", "drum", "gateway", "line>desk", "rack", "map"]
    assert got["picked"] == ["overflow", "cage", "dice", "wall", "toggle"]
