"""The settings both apps keep to, and the texts of the page in both languages."""
import json
import re
from pathlib import Path

import pytest

from archlens.shared import settings
from archlens.server import App

WEB = Path(__file__).resolve().parents[1] / "archlens" / "web"


@pytest.fixture
def file(monkeypatch, tmp_path):
    path = tmp_path / "home" / "settings.json"
    monkeypatch.setenv("ARCHLENS_SETTINGS", str(path))
    return path


def test_only_what_was_chosen_is_kept(file):
    assert settings.load() == {}
    assert settings.save({"lang": "pl", "volume": 11}) == {"lang": "pl"}
    assert settings.save({"look": "grafit"}) == {"lang": "pl", "look": "grafit"} == json.loads(file.read_text(encoding="utf-8"))


def test_light_or_dark_is_one_choice_for_both_apps(file):
    assert settings.save({"theme": "dark"}) == {"theme": "dark"} == settings.load()
    assert settings.save({"theme": "auto", "look": "kolaz"}) == {"theme": "auto", "look": "kolaz"}
    with pytest.raises(ValueError):
        settings.save({"theme": "black"})  # what AR glasses need goes with their look


def test_a_wrong_setting_changes_nothing(file):
    settings.save({"quality": "best"})
    for wrong in ({"quality": "cheapest"}, {}, {"key": "value"}, None, ["lang"], {"lang": ["pl"]}):
        with pytest.raises(ValueError):
            settings.save(wrong)
    assert settings.load() == {"quality": "best"}


def test_how_somebody_likes_things_explained_holds_in_both_apps(file):
    assert settings.save({"wish": "  Przykłady\nw Pythonie. ", "memo": "places", "toolsOff": ["quad", "../x", 7]}) == {"wish": "Przykłady w Pythonie.", "memo": "places", "toolsOff": ["quad"]}
    assert settings.save({"wish": "", "toolsOff": []}) == {"wish": "", "memo": "places", "toolsOff": []}
    assert len(settings.save({"wish": "a" * 5000})["wish"]) == settings.WISH


def test_what_a_model_can_work_out_is_told_to_it_in_words(file):
    assert settings.guide("slides") == ""
    settings.save({"guides": {"slides": "  One thought\n\n\n\non a slide. ", "weather": "rain", "pictures": 7}})
    assert settings.load() == {"guides": {"slides": "One thought\n\non a slide."}}
    settings.save({"guides": {"pictures": "Ships."}, "wish": "Short."})
    assert settings.load()["guides"] == {"slides": "One thought\n\non a slide.", "pictures": "Ships."}
    assert "One thought" in settings.guide("slides") and "Short." in settings.guide("slides") and "Ships" not in settings.guide("slides")
    assert settings.guide("map").endswith("Short.")
    assert settings.save({"guides": {"slides": ""}})["guides"] == {"pictures": "Ships."}
    assert len(settings.save({"guides": {"map": "a" * 9000}})["guides"]["map"]) == settings.GUIDE


def test_a_set_of_texts_is_kept_under_its_name(file):
    settings.save({"saved": [{"n": "For the board", "guides": {"slides": "Few numbers."}}, {"n": ""}, "x", {"n": "For the board", "wish": "Short.", "guides": {"slides": "", "x": "y"}}]})
    assert settings.load()["saved"] == [{"n": "For the board", "wish": "Short.", "guides": {}}]
    assert len(settings.save({"saved": [{"n": f"set {i}"} for i in range(40)]})["saved"]) == settings.SAVED
    assert settings.save({"saved": []})["saved"] == []


def test_a_broken_file_is_no_choice(file):
    file.parent.mkdir()
    file.write_text('{"lang": "pl"', encoding="utf-8")
    assert settings.load() == {}
    file.write_text('{"lang": "klingon", "plan": "cursor"}', encoding="utf-8")
    assert settings.load() == {"plan": "cursor"}


def test_the_map_reads_and_writes_them(file, repo):
    app = App(str(repo))
    assert json.loads(app.get("/api/settings", {})[1]) == {"settings": {}}
    assert json.loads(app.post("/api/settings", {}, {"plan": "claude"})[1]) == {"settings": {"plan": "claude"}}
    assert json.loads(app.get("/api/settings", {})[1]) == {"settings": {"plan": "claude"}}


def page(name):
    return (WEB / name).read_text(encoding="utf-8")


def test_every_text_of_the_page_has_its_polish():
    words = page("words.js")
    known = words[words.index("const PL = {"):]
    known = known[:known.index("\n};")]
    text = r"'((?:[^'\\\n]|\\.)*)'"
    asked = {t for name in ("app.js", "board.js", "here.js") for t in re.findall(r"\btr\(" + text + r"\s*[,)]", page(name))}
    asked |= {t.replace("'", "\\'") for t in re.findall(r'data-(?:t|tip|ph)="([^"{$]+)"', page("index.html"))}
    assert len(asked) > 120
    missing = [t for t in asked if f"'{t}': " not in known and f"{t}: " not in known]
    assert not missing


def test_the_script_finds_every_place_it_asks_for():
    html, script = page("index.html"), page("app.js")
    there = set(re.findall(r'id="([\w-]+)"', html))
    made = set(re.findall(r'id="([\w-]+)"', script)) | set(re.findall(r"\.id = '([\w-]+)'", script))
    assert set(re.findall(r"\$\('#([\w-]+)'\)", script)) <= there | made
    assert set(re.findall(r"\bicon\('([\w-]+)'", script)) <= {i[2:] for i in there if i.startswith("i-")}
