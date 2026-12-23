"""Drawings of an agent: every node and arrow is held against the code, what is not there is said to be missing."""
import copy

import pytest

from archlens import drawings
from archlens.export import export_board, render_html
from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing

WORK = {"scope": "worktree"}
GAP = {
    "title": "Cancelling an invoice", "level": "events", "summary": "The saga never hears of it.", "lang": "en",
    "nodes": [
        {"id": "a", "label": "Cancel", "kind": "step", "at": ["InvoiceService.Cancel"], "quote": "invoice.Cancel();"},
        {"id": "b", "label": "InvoiceCancelled", "kind": "event", "at": ["InvoiceCancelled"]},
        {"id": "c", "label": "InvoiceSaga", "kind": "service", "at": ["InvoiceSaga"]},
        {"id": "d", "label": "Refund", "kind": "idea", "note": "not written yet"},
    ],
    "edges": [
        {"from": "a", "to": "b", "label": "publishes", "quote": "await bus.Publish(new InvoiceCancelled(invoice.Id));"},
        {"from": "b", "to": "c", "label": "nobody listens", "missing": True},
    ],
    "steps": [{"h": "It is announced", "say": "The service tells everyone.", "r": "InvoiceService.Cancel publishes InvoiceCancelled.", "show": ["a", "b"], "v": {"flow": 1}}],
    "next": ["Who should listen?"],
}


@pytest.fixture
def ws(repo):
    seed_billing(repo)
    cancel_change(repo)
    return Workspace(str(repo), network=False)


def changed(**more):
    return {**copy.deepcopy(GAP), **more}


def test_what_the_code_says_is_confirmed(ws):
    d = drawings.check(ws.look(WORK), GAP)
    assert [n["proof"] for n in d["nodes"]] == ["line", "line", "line", "idea"]
    assert [e["proof"] for e in d["edges"]] == ["line", "line"] and d["edges"][1]["how"] == "absent"
    assert d["count"]["none"] == 0 and d["steps"][0]["v"] == {"flow": 1}


def test_what_the_code_does_not_say_is_told_to_the_agent(ws):
    raw = changed()
    raw["nodes"][0]["at"] = ["InvoiceService.Refund"]
    raw["nodes"][0]["quote"] = "invoice.Refund();"
    raw["edges"][1].pop("missing")
    d = drawings.check(ws.look(WORK), raw)
    assert d["nodes"][0]["proof"] == "none" and d["edges"][1]["proof"] == "none"
    said = drawings.report(d)
    assert "Cancel" in said and "InvoiceSaga" in said


def test_a_connection_that_exists_is_not_missing(ws):
    raw = changed(nodes=[{"id": "a", "label": "InvoiceApproved", "kind": "event", "at": ["InvoiceApproved"]}, {"id": "b", "label": "InvoiceSaga", "kind": "service", "at": ["InvoiceSaga"]}],
                  edges=[{"from": "a", "to": "b", "missing": True}], steps=[])
    assert drawings.check(ws.look(WORK), raw)["edges"][0]["proof"] == "none"


def test_bad_input_is_trimmed_not_trusted(ws):
    raw = {"title": "x" * 500, "nodes": [{"id": "a", "label": "A" * 200, "kind": "nonsense"}, "text", {"label": "no id"}], "edges": [{"from": "a", "to": "zz"}, None],
           "steps": [{"h": "s", "show": ["a", "zz"]}]}
    d = drawings.check(ws.look(WORK), raw)
    assert len(d["title"]) < 200 and d["edges"] == [] and d["steps"][0]["show"] == ["a"]
    assert d["nodes"][0]["kind"] in drawings.KINDS


def test_kept_in_the_git_directory_and_checked_again_when_read(ws, repo):
    before = drawings.stamp(str(repo))
    kept = ws.draw(WORK, GAP)
    assert drawings.stamp(str(repo)) != before
    assert (repo / ".git" / "archlens" / "drawings" / (kept["id"] + ".json")).is_file()
    assert ws.drawing(WORK, kept["id"])["count"]["none"] == 0
    # the code moves on, and the drawing shows it by itself
    service = repo / "Billing.Api" / "InvoiceService.cs"
    service.write_text(service.read_text().replace("await bus.Publish(new InvoiceCancelled(invoice.Id));", ""))
    assert ws.drawing(WORK, kept["id"])["edges"][0]["proof"] == "none"
    assert drawings.remove(str(repo), kept["id"]) and ws.drawings(WORK) == []


def test_a_name_cannot_leave_the_folder(ws, repo):
    kept = ws.draw(WORK, changed(id="../../../config"))
    assert kept["id"] == "config" and (repo / ".git" / "archlens" / "drawings" / "config.json").is_file()
    assert not drawings.remove(str(repo), "../../HEAD") and (repo / ".git" / "HEAD").is_file()


def test_export_takes_the_lenses_and_leaves_drawings_out_unless_asked(ws, repo):
    ws.draw(WORK, changed(title="Quotes a private talk </script>"))
    model = ws.model(WORK)
    alone = export_board(model)
    assert alone["lenses"] and not alone["drawings"]
    both = render_html(model, export_board(model, str(repo)))
    assert "Quotes a private talk" in both and "private talk </script>" not in both


def told(**more):
    """A drawing that is told as a story: the answer first, a question left open, and the card that settles it face down."""
    raw = changed(kick="The saga never hears of it.", pull="Who should have listened?", steps=[
        {"h": "It is announced", "say": "The service tells everyone.", "show": ["a", "b"], "by": "but"},
        {"h": "Nobody comes", "say": "The bell rings. The room is empty.", "show": ["b", "c"], "by": "but", "aha": True},
        {"h": "What would help", "say": "Somebody pays back.", "show": ["d"], "by": "and"}])
    raw["nodes"][2]["cover"] = True
    raw.update(more)
    return raw


def test_a_story_has_a_first_sentence_a_question_and_one_turn():
    d = drawings.normalize(told())
    assert (d["kick"], d["pull"]) == ("The saga never hears of it.", "Who should have listened?")
    assert [s.get("aha") for s in d["steps"]] == [None, True, None]
    assert [s.get("by") for s in d["steps"]] == [None, "but", None]  # the first step follows nothing, and "and" explains nothing
    assert [n["id"] for n in d["nodes"] if n.get("cover")] == ["c"]
    assert drawings.normalize(d) == d  # a kept drawing reads back as it was


def test_a_card_that_was_already_seen_is_not_turned_face_down():
    raw = told()
    raw["nodes"][1]["cover"] = True  # b is in the first step already
    assert [n["id"] for n in drawings.normalize(raw)["nodes"] if n.get("cover")] == ["c"]


def test_the_turn_is_found_from_the_covered_card_and_never_comes_first():
    raw = told()
    raw["steps"][1].pop("aha")
    assert drawings.normalize(raw)["steps"][1]["aha"] is True
    raw["steps"] = raw["steps"][1:]
    d = drawings.normalize(raw)
    assert not any(s.get("aha") for s in d["steps"]) and not any(n.get("cover") for n in d["nodes"])


def test_a_drawing_without_a_story_stays_a_drawing():
    d = drawings.normalize(changed())
    assert "kick" not in d and "pull" not in d
    assert not any("aha" in s or "by" in s for s in d["steps"]) and not any("cover" in n for n in d["nodes"])
