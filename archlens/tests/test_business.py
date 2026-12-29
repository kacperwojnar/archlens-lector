"""What the product does: use cases that a model writes and that the code has to bear out."""
import json
import sys
import threading
import time

import pytest

from archlens import business
from archlens.agent_tools import Tools
from archlens.shared import settings, signin
from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing
from .conftest import run_git
from .test_artist import app, open_url, site  # noqa: F401  (fixtures)

WORK = {"scope": "worktree"}
SUBMIT = {"id": "submit", "area": "invoices", "who": ["accountant", "ghost"], "n": "Submit an invoice", "gain": "The manager can approve it.", "f": "quill", "start": "The invoice is ready.",
          "steps": [{"by": "person", "t": "Opens the invoice and presses Submit."}, {"by": "system", "t": "Checks that it is still a draft.", "at": ["Invoice.Submit"], "quote": "if (Status != InvoiceStatus.Draft)"},
                    {"by": "system", "t": "Tells everybody who waits for it.", "at": ["InvoiceService.Submit"], "quote": "await bus.Publish(new InvoiceSubmitted(invoice.Id, invoice.Total));"}],
          "rules": [{"t": "Only an accountant may do it.", "at": ["InvoicesController.Submit"], "quote": "[Authorize(Roles = \"Accountant\")]"}, {"t": "At most ten a day.", "at": ["DailyLimit.Check"]}],
          "fails": [{"t": "It was submitted before.", "at": ["Invoice.Submit"]}], "end": "The invoice waits for the manager.", "next": ["approve", "nowhere", "submit"]}
APPROVE = {"id": "approve", "area": "invoices", "who": ["manager"], "n": "Approve an invoice", "steps": [{"by": "system", "t": "Marks it as approved.", "at": ["InvoiceService.Approve"]}, {"by": "system", "t": "Waits for the money.", "at": ["InvoiceSaga"]}]}
BOOK = {"lang": "en", "title": "Billing", "kick": "Invoices go out and get paid.", "for": "Small companies", "who": [{"id": "accountant", "n": "Accountant", "f": "quill"}, {"id": "manager", "n": "Manager"}],
        "areas": [{"id": "invoices", "n": "Invoices", "is": "From a draft to the money.", "f": "ledger"}, {"id": "empty", "n": "Nothing here"}], "cases": [SUBMIT, APPROVE],
        "parts": {"Billing.Domain": {"say": "Knows what an invoice may do.", "f": "scales"}, "No.Such.Module": {"say": "x"}}}


def test_a_case_is_held_against_the_code(repo):
    seed_billing(repo)
    got = business.check(Workspace(str(repo)).look(WORK), BOOK)
    submit = got["cases"][0]
    assert [s["proof"] for s in submit["steps"]] == ["", "line", "line"]  # what happens in front of the screen needs no proof
    assert submit["steps"][1]["places"][0]["name"] == "Invoice.Submit" and submit["steps"][1]["places"][0]["line"] > 1
    assert submit["steps"][2]["way"]["how"] in ("one", "name", "path", "call") and submit["steps"][2]["way"]["via"]
    assert [r["proof"] for r in submit["rules"]] == ["line", "none"]
    assert submit["who"] == ["accountant"] and submit["next"] == ["approve"]
    assert [a["id"] for a in got["areas"]] == ["invoices"]
    assert list(got["parts"].values()) == [{"say": "Knows what an invoice may do.", "f": "scales"}] and next(iter(got["parts"])) in {m["id"] for m in Workspace(str(repo)).model(WORK)["modules"]}
    assert got["count"]["none"] == 1 and got["count"]["cases"] == 2
    assert "DailyLimit.Check" in business.report(got)


def test_a_step_knows_how_the_code_gets_to_it(repo):
    seed_billing(repo)
    look = Workspace(str(repo)).look(WORK)
    way = lambda *names: [s.get("way") for s in business.check_case(look, business.normalize({"cases": [{"id": "x", "n": "X", "steps": [{"by": "system", "t": n, "at": [n]} for n in names]}]})["cases"][0])["steps"]]
    assert way("InvoicesController.Submit", "InvoiceService.Submit")[1]["how"] == "call"
    assert way("InvoicesController.Submit", "Invoice.Submit")[1] == {"how": "name", "via": ["InvoiceService.Submit"]}  # var invoice = …: the type is not written there
    assert way("Invoice.Approve", "InvoiceSaga")[1] == {"how": "one", "via": ["InvoicesController.Approve"]}
    assert way("Invoice.Submit", "Invoice.Submit")[1]["how"] == "same"
    assert way("InvoicesController.Read", "Invoice.Pay")[1] == {"how": "", "via": []}


def test_what_no_case_speaks_of_is_said(repo):
    seed_billing(repo)
    look = Workspace(str(repo)).look(WORK)
    named = lambda cases: {x["route"] for x in business.check(look, {**BOOK, "cases": cases})["untold"]}
    everything, less = named([{"id": "x", "n": "Nothing of the code", "steps": [{"by": "person", "t": "Thinks."}]}]), named([SUBMIT, APPROVE])
    assert any("submit" in r for r in everything) and any("paid" in r for r in everything)
    assert not any("submit" in r or "approve" in r for r in less) and any("paid" in r for r in less)


def test_the_current_change_shows_in_the_case_it_touches(repo):
    seed_billing(repo)
    cancel_change(repo)
    cancel = {"id": "cancel", "area": "invoices", "n": "Cancel an invoice", "steps": [{"by": "system", "t": "Cancels it.", "at": ["Invoice.Cancel"]}]}
    got = {c["id"]: c["change"] for c in business.check(Workspace(str(repo)).look(WORK), {**BOOK, "cases": [SUBMIT, cancel]})["cases"]}
    assert got["cancel"] == "added"


def test_lines_are_read_as_soon_as_they_are_whole():
    lines = business.Lines()
    assert lines.feed('Here it is:\n```json\n{"app": {"title": "Bil') == []
    assert lines.feed('ling"}}\n{"who": {"n": "a}{b"}}\n{"case"') == [{"app": {"title": "Billing"}}, {"who": {"n": "a}{b"}}]
    assert lines.feed(': {"n": broken}}\n') == []
    assert lines.feed('{"area": {"id": "x", "n": "X"}}\n```') == [{"area": {"id": "x", "n": "X"}}]


def test_a_line_said_again_takes_the_place_of_the_first():
    book = business.normalize(BOOK)
    assert business.add(book, {"case": {**APPROVE, "n": "Say yes"}})[0] == "case"
    assert [c["n"] for c in book["cases"]] == ["Submit an invoice", "Say yes"]
    business.add(book, {"gone": ["submit", "manager"]})
    assert [c["id"] for c in book["cases"]] == ["approve"] and [w["id"] for w in book["who"]] == ["accountant"]
    for nothing in ({"case": {"n": "Without steps"}}, {"weather": {"n": "rain"}}, {"case": "x"}, {"part": {}}, ["x"], {"who": {"id": "x"}}):
        assert business.add(book, nothing) is None
    for i in range(80):
        business.add(book, {"case": {"n": f"Case {i}", "steps": ["one"]}})
    assert len(book["cases"]) == business.MOST["cases"]


def test_each_language_is_kept_with_the_one_before(repo):
    seed_billing(repo)
    root = str(repo)
    assert business.load(root) is None and business.stamp(root) == ""
    with pytest.raises(ValueError):
        business.save(root, {**BOOK, "cases": []})
    business.save(root, BOOK)
    first = business.stamp(root)
    assert business.load(root, "pl")["title"] == "Billing" and business.load(root, "pl", other=False) is None  # better in another language than nothing
    business.save(root, {**BOOK, "title": "Better"})
    assert business.load(root)["title"] == "Better" and business.load(root)["undo"] and business.stamp(root) != first
    assert business.back(root, "en") and business.load(root)["title"] == "Billing"
    assert business.back(root, "en") and business.load(root)["title"] == "Better" and not business.back(root, "pl")
    assert run_git(repo, "status", "--porcelain") in ("", None)  # it never looks like a change


def test_what_is_kept_without_git_is_no_drawing(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    monkeypatch.setenv("USERPROFILE", str(tmp_path / "home"))
    folder = tmp_path / "plain"
    folder.mkdir()
    business.save(str(folder), BOOK)
    from archlens import drawings
    assert business.load(str(folder))["title"] == "Billing" and drawings.load(str(folder)) == []


def test_an_agent_writes_and_renews_them(repo):
    seed_billing(repo)
    tools = Tools(Workspace(str(repo)), WORK)
    assert json.loads(tools.call("get_use_cases", {})[0])["cases"] == []
    said, failed = tools.call("describe_use_cases", BOOK)
    assert not failed and "2 use cases" in said and "DailyLimit.Check" in said
    said, _ = tools.call("describe_use_cases", {"cases": [{**SUBMIT, "rules": SUBMIT["rules"][:1]}], "gone": ["approve"]})
    assert "1 use cases" in said and "DailyLimit" not in said
    got = json.loads(tools.call("get_use_cases", {})[0])
    assert got["title"] == "Billing" and [c["id"] for c in got["cases"]] == ["submit"] and got["untold"]
    assert json.loads(tools.call("get_use_cases", {"id": "invoices"})[0])[0]["id"] == "submit" and "error" in json.loads(tools.call("get_use_cases", {"id": "x"})[0])
    assert "describe_use_cases" not in Tools(Workspace(str(repo)), WORK, on_draw=print).by_name


# ---------- a model writes ----------

MODEL = '''import json, os, sys, time
args = sys.argv[1:]
if args[:2] == ["auth", "status"]:
    print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"}))
    sys.exit()
prompt = sys.stdin.read()
with open(os.environ["FAKE_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"prompt": prompt, "args": args}) + "\\n")
for line in open(os.environ["FAKE_SAYS"], encoding="utf-8"):
    if line.strip() == "WAIT":
        time.sleep(30)
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": line}}}), flush=True)
print(json.dumps({"type": "result", "is_error": False, "result": "", "usage": {"input_tokens": 3, "output_tokens": 2}}))
'''


@pytest.fixture
def model(tmp_path, monkeypatch, app):  # noqa: F811
    says, log, program = tmp_path / "says.jsonl", tmp_path / "log.jsonl", tmp_path / "model.py"
    program.write_text(MODEL, encoding="utf-8")
    monkeypatch.setenv("FAKE_SAYS", str(says))
    monkeypatch.setenv("FAKE_LOG", str(log))
    monkeypatch.setenv("ARCHLENS_SETTINGS", str(tmp_path / "settings.json"))
    monkeypatch.setattr(signin, "find_claude", lambda: str(program))
    monkeypatch.setattr(signin, "agent_argv", lambda program, args: [sys.executable, program, *args])
    signin.clear_status()

    def answer(*lines):
        says.write_text("\n".join(x if isinstance(x, str) else json.dumps(x) for x in lines) + "\n", encoding="utf-8")
        return lambda: [json.loads(x) for x in log.read_text(encoding="utf-8").splitlines()]
    return answer


def told(site, **item):  # noqa: F811
    code, text = open_url(site + "/api/business", {"scope": WORK, "lang": "en", **item})
    assert code == 200
    return [json.loads(x) for x in text.splitlines()]


def view(site):  # noqa: F811
    return json.loads(open_url(site + "/api/business?scope=worktree&lang=en")[1])


def test_a_model_writes_them_and_every_thing_comes_at_once(model, site):  # noqa: F811
    settings_before = view(site)
    assert settings_before["business"] is None and not settings_before["making"]
    asked = model({"app": BOOK}, *({"who": w} for w in BOOK["who"]), {"area": BOOK["areas"][0]}, {"case": SUBMIT}, {"case": APPROVE}, {"part": {"id": "Billing.Domain", "say": "Knows the rules.", "f": "scales"}})
    settings.save({"guides": {"cases": "Call customers guests."}})
    events = told(site, figures="quill: a pen")
    assert events[0] == {"start": True, "again": False}
    assert [e["add"] for e in events if "add" in e] == ["app", "who", "who", "area", "case", "case", "part"]
    assert next(e for e in events if e.get("add") == "case")["item"]["steps"][1]["proof"] == "line"
    assert events[-1]["done"] and events[-1]["business"]["count"]["cases"] == 2 and not events[-1]["business"]["undo"]
    prompt = asked()[0]["prompt"]
    for part in ("InvoicesController.Submit", "Accountant", "InvoiceSubmitted", "Call customers guests.", "quill: a pen", "throw new InvalidOperationException"):
        assert part in prompt, part
    assert len(prompt) < 90_000 and "mcp__look" in " ".join(asked()[0]["args"])
    assert view(site)["business"]["title"] == "Billing"


def test_a_remark_changes_only_what_it_is_about(model, site, app):  # noqa: F811
    business.save(app.info.root, BOOK)
    asked = model({"case": {**APPROVE, "n": "Say yes to an invoice"}}, {"gone": ["submit"]})
    events = told(site, remark="Approving is called saying yes.")
    assert events[0]["again"] and [c["n"] for c in events[-1]["business"]["cases"]] == ["Say yes to an invoice"] and events[-1]["business"]["undo"]
    assert "Approving is called saying yes." in asked()[0]["prompt"] and "THESE USE CASES EXIST ALREADY" in asked()[0]["prompt"]
    code, text = open_url(site + "/api/business/back", {"lang": "en", "scope": WORK})
    assert code == 200 and len(json.loads(text)["business"]["cases"]) == 2
    model("Everything is still true.")
    assert told(site)[-1]["note"] == "same" and len(view(site)["business"]["cases"]) == 2


def test_an_answer_without_a_case_changes_nothing(model, site):  # noqa: F811
    model("I cannot do that.")
    assert "no use case" in told(site)[-1]["error"] and view(site)["business"] is None


def test_the_work_goes_on_without_the_page_and_can_be_stopped(model, site, app):  # noqa: F811
    model({"case": SUBMIT}, {"case": APPROVE})
    heard = []

    def gone(event):
        heard.append(event)
        raise OSError("the page has gone")
    business.run(app.ws, {"lang": "en", "scope": WORK}, gone)
    assert len(heard) == 1 and len(business.load(app.info.root)["cases"]) == 2
    model({"case": {**APPROVE, "n": "Late"}}, "WAIT", {"case": SUBMIT})
    events = []
    work = threading.Thread(target=lambda: events.extend(told(site)))
    work.start()
    for _ in range(100):
        if view(site)["making"]:
            break
        time.sleep(.05)
    assert told(site)[-1]["error"].startswith("The use cases are being written")
    assert json.loads(open_url(site + "/api/business/stop", {"lang": "en"})[1]) == {"stopped": True}
    work.join(10)
    assert events[-1] == {"stopped": True} and not view(site)["making"] and len(view(site)["business"]["cases"]) == 2


def test_the_page_hears_of_new_ones(app):  # noqa: F811
    before = json.loads(app.get("/api/stamp", {"scope": ["worktree"]})[1])
    business.save(app.info.root, BOOK)
    after = json.loads(app.get("/api/stamp", {"scope": ["worktree"]})[1])
    assert before["business"] != after["business"] and before["stamp"] == after["stamp"]
