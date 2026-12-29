"""The picture engine and the map of thoughts, which both apps draw with, and what the built page of Lector has to be."""
import shutil
import subprocess

import pytest
from scripts import BUILT, DECK, LECTOR, SHARED, in_node

SRC = LECTOR / "web" / "src"


def test_collage_is_the_main_look():
    assert '<html lang="en" data-look="kolaz">' in BUILT.read_text(encoding="utf-8")
    looks = (SRC / "app" / "settings" / "SettingsPage.tsx").read_text(encoding="utf-8").split("looks: [")[1]
    assert looks.index("'kolaz'") < looks.index("'grafit'") < looks.index("'current'")  # what it is when nothing was chosen: look.test.ts beside look.ts


def test_the_model_is_asked_for_drawings_the_press_can_print():
    rules = in_node("console.log(JSON.stringify(DIAGRAM))")
    assert "cream paper" in rules and "Room for the engravings" in rules and "Never name a colour" in rules
    page = BUILT.read_text(encoding="utf-8")
    assert "pure black" not in page and "watches slides on AR glasses" not in page


def test_a_red_word_on_a_box_is_printed_in_ink():
    engine = (SHARED / "press.js").read_text(encoding="utf-8")
    assert engine.count("classList.add('bad')") == 1
    assert "if (k === 'r' && !dk) e.classList.add('bad')" in engine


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
    page = "\n".join(file.read_text(encoding="utf-8") for file in DECK.glob("*.js"))
    assert "const CRAFT = " in page and page.count("${CRAFT}") >= 2
    for field in ("kick", "pull", "aha", "by"):
        assert f'"{field}"' in page


def test_the_scripts_of_archlens_can_be_read(tmp_path):
    """One word declared twice stops the whole page, and nothing else would notice before a browser does. The page of Lector is built, and the build notices."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    code = "\n;\n".join((SHARED / f"{part}.js").read_text(encoding="utf-8") for part in ("press", "mind", "fresh", "words", "board", "levels", "scene", "aim", "kit", "shot", "here", "app"))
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
