"""Scenes: what moves through the code, told in sentences that somebody who does not know the code can read."""
import json
import re

import pytest

from archlens import scenes
from archlens.export import export_board, render_html
from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing

WHOLE, WORK = {"scope": "none"}, {"scope": "worktree"}
INVOICE, STATUS = "csharp:Billing.Domain.Invoice", "csharp:Billing.Domain.InvoiceStatus"
GATE = "csharp:Billing.Api.InvoicesController::"


@pytest.fixture
def ws(repo):
    seed_billing(repo)
    cancel_change(repo)
    return Workspace(str(repo), network=False)


def told(scene):
    return " ".join(s["say"] for s in scene["steps"])


def test_the_list_offers_what_this_project_has(ws):
    got = ws.scenes(WHOLE)["scenes"]
    assert [x["kind"] for x in got][:2] == ["tour", "thing"] and got[1]["id"] == "thing:" + INVOICE
    assert {"way", "mail", "life", "store", "access"} <= {x["kind"] for x in got}
    assert all(x["title"] and x["say"] and x["figure"] for x in got)


@pytest.mark.parametrize("lang", ["en", "pl"])
def test_every_scene_holds_together(ws, lang):
    look = ws.look(WORK)
    for item in scenes.catalog(look, lang):
        d = scenes.scene(look, item["id"], lang)
        places, legs = {p["id"] for p in d["places"]}, {x["id"] for x in d["legs"]}
        assert d["steps"][0]["say"] and (item["kind"] == "tour" or d["steps"][0]["show"] == [] and d["steps"][0]["legs"] == []), item["id"]
        for s in d["steps"]:
            assert s["h"] and s["say"], (item["id"], s)
            assert set(s["show"]) <= places and set(s["legs"]) <= legs, (item["id"], s["h"])
            assert not re.search(r"\{\d\}|None|\bundefined\b|\s{2,}|\s[.,]", s["h"] + " " + s["say"]), (item["id"], s["say"])
        for x in d["legs"]:
            assert (x["from"] is None or x["from"] in places) and (x["to"] is None or x["to"] in places) and (x["from"] or x["to"])
        assert all(p["t"] in look.types and (not p["m"] or p["m"] in look.members) for p in d["places"])


def test_every_sentence_exists_in_both_languages():
    assert set(scenes.TEXT["en"]) == set(scenes.TEXT["pl"])
    for key, text in scenes.TEXT["en"].items():
        if isinstance(text, str):
            assert set(re.findall(r"\{\d\}", text)) == set(re.findall(r"\{\d\}", scenes.TEXT["pl"][key])), key


def test_where_the_invoices_are(ws):
    d = ws.scene(WHOLE, "thing:" + INVOICE)
    acts = {a["id"]: a["n"] for a in d["acts"]}
    assert {"show", "enter", "change", "read", "save", "send", "hear"} <= set(acts)
    change = next(s for s in d["steps"] if s.get("act") == "change")
    assert "Invoice (" in change["say"] and "Approve" in change["say"]


def test_the_life_has_its_states_and_who_moves_them(ws):
    d = ws.scene(WORK, "life:" + STATUS)
    assert [s["id"] for s in d["strip"]["stations"]][:2] == ["Draft", "Submitted"]
    cancel = next(m for m in d["strip"]["moves"] if m["to"] == "Cancelled")
    assert cancel["from"] == "*" and cancel["by"] == "Cancel" and cancel["status"] == "added"
    assert "oprócz: Paid" in told(ws.scene(WORK, "life:" + STATUS, "pl"))


def test_a_way_is_told_by_what_happens(ws):
    d = ws.scene(WHOLE, f"way:{GATE}Submit(Guid)", "pl")
    assert [s["h"] for s in d["steps"]] == ["W skrócie", "Na ekranie", "Zapytanie do serwera", "InvoiceService przejmuje pracę", "Odczyt danych", "Zapis danych", "Ogłoszenie: InvoiceSubmitted", "Odpowiedź wraca"]
    assert [x["how"] for x in d["legs"]].count("message") == 2 and any(x["how"] == "http" for x in d["legs"])


def test_a_message_that_nobody_hears_is_said_plainly(ws):
    d = ws.scene(WORK, "mail")
    lost = [x for x in d["legs"] if x["how"] == "lost"]
    assert "InvoiceCancelled" in {x["label"] for x in lost} and all(x["to"] is None for x in lost)
    assert any(s.get("warn") and s["h"] == "InvoiceCancelled" for s in d["steps"])


def test_who_may_do_one_thing(ws):
    assert "Manager and Owner" in ws.scene(WHOLE, f"access:{GATE}Approve(Guid)")["say"]
    assert "Nobody has to sign in for: Paid invoice." in ws.scene(WHOLE, "access")["say"]


def test_what_a_change_reaches(ws):
    d = ws.scene(WORK, "ripple")
    assert {"Invoice.Cancel", "InvoiceService.Cancel"} <= {p["name"] for p in d["places"] if p.get("wave") == 0}
    assert ws.scene(WHOLE, "ripple:" + INVOICE)["steps"][1]["wave"] == 0


def test_a_repo_of_git_stores_nothing(repo):
    from .conftest import run_git, write

    write(repo, "every.py", "class GitRepo:\n    def lines(self, rev):\n        return grep(rev)\n\n    def grep(self, rev):\n        return []\n\n\ndef mapped():\n    return GitRepo().lines('x')\n")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-qm", "one")
    assert scenes.stores(Workspace(str(repo), network=False).look(WHOLE)) == []


def test_what_is_not_there_gives_no_scene(ws):
    for sid in ("thing:nothing", "way:nothing", "life:" + INVOICE + "x", "between:a>b", "part:none", "nonsense"):
        assert ws.scene(WHOLE, sid) is None, sid


def test_requests_join_the_screen_with_the_server(ws):
    assert any(to == f"{GATE}Submit(Guid)" and route.startswith("POST ") for _, to, route in ws.scenes(WHOLE)["requests"])


def test_the_exported_file_carries_the_scenes(ws):
    board = export_board(ws.model(WORK))
    show = board["show"]
    assert {x["id"] for x in show["list"]["pl"]} <= set(show["views"]["pl"]) and set(show["views"]["pl"]) == set(show["views"]["en"])
    assert set(show["keys"]) <= set(show["views"]["en"]) and "ripple" in show["views"]["en"]
    for _, pattern in show["cues"]:
        assert "(?i" not in pattern and "(?P" not in pattern  # the browser reads them too
    page = render_html(ws.model(WORK), board)
    assert "const Scenes" in page and "const Levels" in page and 'src="scene.js"' not in page
    json.dumps(show)
