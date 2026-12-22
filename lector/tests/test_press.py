"""The Lector page carries a copy of the picture engine; it must stay the same as the archlens file."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync_press


def test_the_page_has_the_current_picture_engine():
    _, copy, _ = sync_press.split(sync_press.PAGE.read_text(encoding="utf-8"))
    assert copy == sync_press.SOURCE.read_text(encoding="utf-8"), "run: python lector/sync_press.py"


def test_collage_is_the_default_look():
    page = sync_press.PAGE.read_text(encoding="utf-8")
    assert '<option value="kolaz"' in page
    assert page.index('value="kolaz"') < page.index('value="porcelana"')
