"""The Lector page carries a copy of the picture engine; it must stay the same as the archlens file."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync_press


def test_the_page_has_the_current_picture_engine():
    _, copy, _ = sync_press.split(sync_press.PAGE.read_text(encoding="utf-8"))
    assert copy == sync_press.SOURCE.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


def test_both_apps_sign_in_the_same_way():
    assert sync_press.SIGNIN_COPY.read_text(encoding="utf-8") == sync_press.SIGNIN.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


def test_both_apps_check_names_the_same_way():
    assert sync_press.HOSTS_COPY.read_text(encoding="utf-8") == sync_press.HOSTS.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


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
