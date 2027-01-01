"""What was learned about drawing: a table that both apps share, in which only marks and short sentences have a place."""
import json

import pytest

from archlens.server import App
from archlens.shared import marks

ROW = {"id": "p1", "at": 5, "by": 0, "shows": 4, "quick": 2, "true": 5, "looks": 3, "idea": "one  bar\nsticks out", "good": "scale", "bad": "too many words", "faults": ["cut: a word", 7]}


@pytest.fixture(autouse=True)
def file(monkeypatch, tmp_path):
    monkeypatch.setenv("ARCHLENS_SETTINGS", str(tmp_path / "home" / "settings.json"))
    return tmp_path / "home" / "marks.json"


def test_a_picture_is_a_row_and_only_what_is_known_is_kept(file):
    assert marks.load() == {"rows": [], "rules": [], "at": 0, "dropped": []}
    now = marks.save({"row": {**ROW, "prompt": "a whole conversation"}})
    assert now["rows"] == [{**ROW, "idea": "one bar sticks out", "faults": ["cut: a word"]}] == json.loads(file.read_text(encoding="utf-8"))["rows"]
    assert [r["quick"] for r in marks.save({"row": {**ROW, "quick": 5}})["rows"]] == [5]  # the same picture once more takes its place
    for n in range(80):
        now = marks.save({"row": {**ROW, "id": f"n{n}"}})
    assert len(now["rows"]) == marks.ROWS and now["rows"][-1]["id"] == "n79"


@pytest.mark.parametrize("item", [None, {}, {"row": {**ROW, "quick": 9}}, {"row": {**ROW, "id": ""}}, {"row": {k: v for k, v in ROW.items() if k != "true"}}, {"rules": "x"}])
def test_what_is_no_mark_is_refused(item):
    with pytest.raises(ValueError):
        marks.save(item)


def test_rules_are_few_and_all_of_it_can_be_forgotten():
    marks.save({"row": ROW})
    now = marks.save({"rules": [{"rule": f"Rule {n}.", "say": "Zasada.", "rows": ["p1", "p2"]} for n in range(9)] + [7], "at": 9, "dropped": ["An old one."]})
    assert len(now["rules"]) == marks.RULES and now["at"] == 9 and now["dropped"] == ["An old one."] and len(now["rows"]) == 1
    assert marks.save({"rules": [], "at": 10})["dropped"] == ["An old one."]
    assert marks.save({"forget": True}) == {"rows": [], "rules": [], "at": 0, "dropped": []} == marks.load()


def test_a_broken_file_is_an_empty_table(file):
    file.parent.mkdir(parents=True)
    file.write_text('{"rows": 7, "rules": [{"rule": 1}], "at": "x"}', encoding="utf-8")
    assert marks.load() == {"rows": [], "rules": [], "at": 0, "dropped": []}


def test_the_page_of_archlens_reads_and_writes_it():
    app = App.__new__(App)
    code, said, _ = app.post("/api/marks", {}, {"row": ROW})
    assert code == 200 and json.loads(said)["marks"]["rows"][0]["id"] == "p1" and json.loads(app.get("/api/marks", {})[1])["marks"]["rows"][0]["quick"] == 2
