"""The agent's side of the map: its tools over stdio and HTTP, and an agent that explains by drawing."""
import io
import json
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

from archlens import agent_tools, artist, usage
from archlens.agent_tools import Tools
from archlens.shared import signin
from archlens.shared.hosts import Server
from archlens.server import App, make_handler
from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing
from .test_drawings import GAP

WORK = {"scope": "worktree"}


@pytest.fixture
def app(repo, tmp_path_factory, monkeypatch):
    seed_billing(repo)
    cancel_change(repo)
    spent = tmp_path_factory.mktemp("usage") / "usage.json"
    monkeypatch.setenv("ARCHLENS_USAGE", str(spent))
    monkeypatch.setattr(usage, "USAGE_PATH", spent)
    signin.clear_status()
    yield App(str(repo))
    signin.clear_status()


@pytest.fixture
def site(app):
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(app))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}"
    server.shutdown()
    server.server_close()


def open_url(url, body=None, **headers):
    request = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), headers)
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=30) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode()


# ---------- the tools ----------

def test_a_conversation_over_stdio_needs_no_extra_package(app, monkeypatch):
    asks = [{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "draw_on_map", "arguments": GAP}},
            {"jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": {"name": "get_type", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 5, "method": "nothing/like/it"}]
    out = io.StringIO()
    monkeypatch.setattr(sys, "stdin", io.StringIO("\n".join(map(json.dumps, asks)) + "\nnot json\n"))
    monkeypatch.setattr(sys, "stdout", out)
    agent_tools.serve_stdio(Tools(app.ws, WORK))
    got = [json.loads(line) for line in out.getvalue().splitlines()]
    assert [g["id"] for g in got] == [1, 2, 3, 4, 5, None]
    assert "draw_on_map" in got[0]["result"]["instructions"]
    assert {"get_lens", "read_code", "search_code", "draw_on_map"} <= {t["name"] for t in got[1]["result"]["tools"]}
    assert not got[2]["result"]["isError"] and app.ws.drawings(WORK)[0]["title"] == GAP["title"]
    assert got[3]["result"]["isError"] and got[4]["error"]["code"] == -32601 and got[5]["error"]["code"] == -32700


def test_reading_stays_inside_the_repository(app):
    tools = Tools(app.ws, WORK)
    text, failed = tools.call("read_code", {"path": "Billing.Payments/InvoiceSaga.cs", "start": 1, "end": 5})
    assert not failed and "InvoiceSaga.cs" in text
    for path in ("../../../../etc/passwd", "/etc/passwd", ".git/config"):
        assert "root:" not in tools.call("read_code", {"path": path})[0] and "[core]" not in tools.call("read_code", {"path": path})[0]


# ---------- the server ----------

def test_the_page_gets_lenses_and_keeps_drawings(site):
    code, body = open_url(site + "/api/lenses?scope=worktree&lang=pl")
    assert code == 200 and "Kto co może" in body
    code, body = open_url(site + "/api/lens?scope=worktree&id=events")
    assert code == 200 and json.loads(body)["count"]["none"] == 0
    assert open_url(site + "/api/lens?scope=worktree&id=states:Nothing")[0] == 404
    code, body = open_url(site + "/api/drawings", {"scope": WORK, "drawing": GAP})
    kept = json.loads(body)
    assert code == 200 and json.loads(open_url(site + "/api/drawing?scope=worktree&id=" + kept["id"])[1])["title"] == GAP["title"]
    assert json.loads(open_url(site + "/api/drawings/check", {"scope": WORK, "drawing": GAP})[1])["count"]["none"] == 0
    assert json.loads(open_url(site + "/api/drawings/remove", {"id": kept["id"]})[1])["removed"] is True
    assert open_url(site + "/api/drawings", {"scope": WORK, "drawing": "text"})[0] in (400, 500)


def test_a_question_finds_the_type_however_it_is_typed(site, monkeypatch):
    asked = []
    monkeypatch.setattr(usage, "complete", lambda provider, prompt: asked.append(prompt) or "Pilnuje zapłaty.")
    for question in ("co robi invoicesaga dokladnie?", "co się dzieje w invoicesadze?", "opowiedz o invoiceservice'ie", "InvoiceSaga?"):
        plain = json.loads(open_url(site + "/api/chat", {"question": question, "scope": "worktree"})[1])
        assert ("does not name a place" in plain["answer"]) is ("sadze" in question), (question, plain)
    got = json.loads(open_url(site + "/api/chat", {"question": "co robi invoicesaga dokladnie?", "scope": "worktree", "provider": "claude"})[1])
    assert got["answer"] == "Pilnuje zapłaty." and "During(AwaitingPayment" in asked[-1] and "language of the question" in asked[-1]


def test_another_page_cannot_use_the_tools(site):
    ask = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    assert open_url(site + "/mcp", ask)[0] == 200
    assert open_url(site + "/mcp", ask, Origin="https://somewhere.example")[0] == 403
    assert open_url(site + "/api/draw", {"question": "x"}, Origin="https://somewhere.example")[0] == 403
    assert open_url(site + "/mcp?run=made-up", ask)[0] == 404


def test_a_page_that_points_its_name_here_gets_nothing(site, monkeypatch):
    ask = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    model, port = site + "/api/model?scope=worktree", site.rsplit(":", 1)[1]
    for host in ("somewhere.example", "somewhere.example:" + port, "localhost.somewhere.example", "127.0.0.1.somewhere.example", "192.168.1.5:" + port):
        for path in ("/", "/app.js", "/api/info", "/api/model?scope=worktree", "/nothing"):
            assert open_url(site + path, Host=host)[0] == 403, (host, path)
        for path in ("/mcp", "/api/draw", "/api/chat", "/api/login"):
            assert open_url(site + path, ask, Host=host, Origin="http://" + host)[0] == 403, (host, path)
    for host in ("127.0.0.1", "localhost", "localhost:" + port, "LOCALHOST:9000", "[::1]", "[::1]:" + port):
        assert open_url(model, Host=host)[0] == 200, host
        assert open_url(site + "/mcp", ask, Host=host, Origin="http://" + host)[0] == 200, host
    monkeypatch.setenv("ARCHLENS_HOSTS", "maps.example.com, my-laptop")
    assert [open_url(model, Host=host)[0] for host in ("maps.example.com", "my-laptop:9000", "example.com")] == [200, 200, 403]


def test_the_address_given_to_host_is_one_of_its_names(app):
    server = Server(("0.0.0.0", 0), make_handler(app, "my-laptop"))  # as the app starts it: on Windows the plain one can share its port with a stranger
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        site = f"http://127.0.0.1:{server.server_address[1]}"
        assert [open_url(site + "/api/info", Host=host)[0] for host in ("my-laptop:7317", "0.0.0.0:7317", "localhost", "somewhere.example")] == [200, 200, 200, 403]
    finally:
        server.shutdown()
        server.server_close()


# ---------- an agent that draws ----------

def test_a_drawing_that_is_still_being_written_can_be_shown():
    text = json.dumps(GAP)
    cut = artist.closed(text[: text.index('"id": "d"')])
    assert [n["id"] for n in cut["nodes"]][:3] == ["a", "b", "c"]
    assert artist.closed("no object here") is None


def test_an_agent_reads_draws_and_corrects_itself(site, app, tmp_path_factory, monkeypatch):
    log = tmp_path_factory.mktemp("log") / "artist.json"
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(Path(__file__).with_name("fake_artist.py")))
    monkeypatch.setenv("FAKE_ARTIST_LOG", str(log))
    ask = {"id": "kept1", "question": "What happened to cancelling?", "lang": "pl", "scope": WORK, "provider": "claude", "context": "the talk so far", "chat": {"source": "claude", "id": "c1", "turn": "t1"}}
    code, body = open_url(site + "/api/draw", ask)
    events = [json.loads(line) for line in body.splitlines()]
    assert code == 200 and not [e for e in events if e.get("error")], events
    assert events[0]["step"]["places"][0]["name"] == "InvoiceService.Cancel"
    assert next(e for e in events if e.get("draft"))["draft"]["nodes"][0]["label"] == "Cancel"
    counts = [e["drawing"]["count"]["none"] for e in events if e.get("drawing")]
    assert counts[0] > 0 and counts[-1] == 0 and events[-1]["done"]
    kept = app.ws.drawing(WORK, "kept1")
    assert kept["lang"] == "pl" and kept["chat"]["turn"] == "t1" and usage.usage_view("claude")["today"]["outputTokens"] == 5
    told = json.loads(log.read_text())
    assert "What happened to cancelling?" in told["prompt"] and "the talk so far" in told["prompt"]
    assert told["args"][told["args"].index("--tools") + 1] == "" and "--strict-mcp-config" in told["args"]
    assert open_url(told["url"], {"jsonrpc": "2.0", "id": 1, "method": "tools/list"})[0] == 404  # the run is over


def test_a_big_repository_does_not_keep_the_agent_waiting(app, site, monkeypatch):
    """Claude Code gives up when its input does not come in 3 seconds, and reading a big repository takes longer than that."""
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(Path(__file__).with_name("fake_artist.py")))
    monkeypatch.setenv("FAKE_ARTIST_WAITS", "1")
    write = artist.prompt
    monkeypatch.setattr(artist, "prompt", lambda *a: time.sleep(2.5) or write(*a))
    events = [json.loads(line) for line in open_url(site + "/api/draw", {"question": "Explain it", "scope": WORK, "provider": "claude"})[1].splitlines()]
    assert not [e for e in events if e.get("error")] and events[-1]["done"], events


def draw_with(site, monkeypatch, tmp_path_factory, *stumbles):
    fails = tmp_path_factory.mktemp("fails") / "fails.txt"
    fails.write_text("\n".join(stumbles), encoding="utf-8")
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(Path(__file__).with_name("fake_artist.py")))
    monkeypatch.setenv("FAKE_ARTIST_FAILS", str(fails))
    monkeypatch.setattr(artist, "RETRY_AFTER", 0.01)
    return [json.loads(line) for line in open_url(site + "/api/draw", {"question": "Explain it", "scope": WORK, "provider": "claude"})[1].splitlines()]


def test_a_passing_failure_is_tried_once_more(site, monkeypatch, tmp_path_factory):
    events = draw_with(site, monkeypatch, tmp_path_factory, "API Error: 529 overloaded_error")
    assert events[0] == {"retry": "The model has too much to do right now. Try again in a minute."} and events[-1]["done"]


def test_a_failure_that_stays_is_told_and_a_limit_is_not_tried_again(site, monkeypatch, tmp_path_factory):
    events = draw_with(site, monkeypatch, tmp_path_factory, "Connection error.", "Connection error.", "never reached")
    assert [list(e) for e in events] == [["retry"], ["error"]]
    events = draw_with(site, monkeypatch, tmp_path_factory, "You've hit your limit · resets 3pm (Europe/Warsaw)", "never reached")
    assert events == [{"error": "Usage limit reached. It starts again 3pm (Europe/Warsaw)."}]


def test_a_question_that_cannot_be_written_says_why(app, site, monkeypatch):
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(Path(__file__).with_name("fake_artist.py")))
    monkeypatch.setenv("FAKE_ARTIST_WAITS", "1")

    def broken(*_):
        raise KeyError("line")

    monkeypatch.setattr(artist, "prompt", broken)
    events = [json.loads(line) for line in open_url(site + "/api/draw", {"question": "Explain it", "scope": WORK, "provider": "claude"})[1].splitlines()]
    assert events == [{"error": "KeyError: 'line'"}] and app.runs == {}


def test_an_agent_that_waits_for_its_tools_draws_without_them(app, site, monkeypatch):
    """Claude Code can stand still before its first word, for a minute or for good. Nobody should look at an empty map that long."""
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(Path(__file__).with_name("fake_artist.py")))
    monkeypatch.setenv("FAKE_ARTIST_SILENT", "1")
    monkeypatch.setattr(artist, "TOOLS_AFTER", .8)
    begun = time.monotonic()
    events = [json.loads(line) for line in open_url(site + "/api/draw", {"question": "Explain it", "scope": WORK, "provider": "claude", "tier": "best"})[1].splitlines()]
    assert events[0] == {"retry": "Claude Code did not get to the tools of the map."} and time.monotonic() - begun < 15
    assert next(e for e in events if e.get("draft"))["draft"]["nodes"][0]["label"] == "Cancel"
    assert events[-1]["done"] and events[-1]["drawing"]["count"]["none"] == 0 and events[-1]["usage"]["outputTokens"] == 2


def test_a_model_without_tools_gets_one_chance_to_correct(app, monkeypatch):
    asked = []

    def answer(prompt):
        asked.append(prompt)
        node = {"id": "a", "label": "Cancel", "kind": "step", "at": ["InvoiceService.Cancel" if len(asked) > 1 else "InvoiceService.Refund"]}
        return "Here it is:\n" + json.dumps({"title": "T", "nodes": [node], "steps": []}), {"inputTokens": 3, "outputTokens": 2}

    monkeypatch.setattr(usage, "run_cursor", answer)
    events = []
    got = artist.Run(app.ws, WORK, {"question": "Explain it"}, events.append).go("cursor")
    assert len(asked) == 2 and "archlens checked it" in asked[1] and got["count"]["none"] == 0
    assert events[-1]["usage"] == {"inputTokens": 6, "outputTokens": 4}


def test_an_agent_without_a_drawing_is_an_error(app, monkeypatch):
    monkeypatch.setattr(usage, "run_cursor", lambda prompt: ("I would rather talk.", {}))
    events = []
    app.draw({"question": "Explain it", "provider": "cursor", "scope": WORK}, "", events.append)
    assert "without a drawing" in events[-1]["error"] and app.runs == {}
