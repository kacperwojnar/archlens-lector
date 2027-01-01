"""A short answer about a place on the map: the way to the model, and what the page gets of it while it is being written."""
import json
import re
import threading
import urllib.error
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

from archlens import shot, usage
from archlens.shared import signin
from archlens.server import App, make_handler

from .test_artist import open_url

WEB = Path(shot.__file__).with_name("web")
FAKE = '''import json, os, sys
args = sys.argv[1:]
if args[:2] == ["auth", "status"]:
    print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"})); sys.exit()
asked = sys.stdin.read()
with open(os.environ["FAKE_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": args, "asked": asked}) + "\\n")
if "--safe-mode" in args and "OLD" in asked:
    print("error: unknown option '--safe-mode'", file=sys.stderr); sys.exit(1)
if "LIMIT" in asked:
    print(json.dumps({"type": "result", "is_error": True, "result": "You've hit your limit"})); sys.exit(1)
if "SILENT" in asked:
    print(json.dumps({"type": "result", "is_error": False, "result": "all at once", "usage": {}})); sys.exit()
for piece in ('{"h":"Raz', ' i koniec."}'):
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": piece}}}), flush=True)
print(json.dumps({"type": "result", "is_error": False, "result": '{"h":"Raz i koniec."}', "usage": {"input_tokens": 7, "output_tokens": 4}}))
'''


@pytest.fixture
def ask(repo, tmp_path, monkeypatch):
    """Sends a question to a server whose Claude is a small script; gives the events and what the script was given."""
    spent, log, fake = tmp_path / "usage.json", tmp_path / "log.jsonl", tmp_path / "fake_claude.py"
    fake.write_text(FAKE, encoding="utf-8")
    monkeypatch.setenv("ARCHLENS_USAGE", str(spent))
    monkeypatch.setattr(usage, "USAGE_PATH", spent)
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(fake))
    monkeypatch.setenv("FAKE_LOG", str(log))
    monkeypatch.setattr(signin, "_refused", set())
    signin.clear_status()
    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(App(str(repo))))
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def send(**item):
        code, body = open_url(f"http://127.0.0.1:{server.server_address[1]}/api/shot", item)
        told = [json.loads(x) for x in log.read_text(encoding="utf-8").splitlines()] if log.exists() else []
        return code, [json.loads(x) for x in body.splitlines()], told

    yield send
    server.shutdown()
    signin.clear_status()


def test_the_answer_comes_piece_by_piece_from_a_model_that_can_do_nothing_else(ask):
    code, events, told = ask(prompt="SHOT about refund", provider="claude")
    assert code == 200 and events == [{"text": '{"h":"Raz'}, {"text": ' i koniec."}'}, {"done": True}]
    args = told[-1]["args"]
    assert told[-1]["asked"] == "SHOT about refund" and args[args.index("--tools") + 1] == "" and args[args.index("--effort") + 1] == "low"
    assert usage.usage_view("claude")["today"]["outputTokens"] == 4


def test_quality_picks_the_model(ask):
    used = [ask(prompt="x", tier=tier)[2][-1]["args"] for tier in ("standard", "best")]
    models = [a[a.index("--model") + 1] for a in used]
    assert models[0] != models[1] and models[0] == usage.CLAUDE_MODEL


def test_what_went_wrong_is_said_in_words(ask):
    events = ask(prompt="LIMIT")[1]
    assert [list(e) for e in events] == [["error"]] and "limit" in events[0]["error"].lower()
    assert "empty" in ask(prompt=" ")[1][0]["error"] and "too long" in ask(prompt="x" * (shot.MOST + 1))[1][0]["error"]


def test_a_model_that_does_not_stream_and_an_older_program_are_heard_too(ask):
    assert ask(prompt="SILENT")[1] == [{"text": "all at once"}, {"done": True}]
    _, events, told = ask(prompt="OLD")
    assert events[-1] == {"done": True} and "--safe-mode" not in told[-1]["args"]


def test_a_page_of_another_site_cannot_ask(ask, repo):
    from .test_artist import urllib as web

    server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(App(str(repo))))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    asked = web.request.Request(f"http://127.0.0.1:{server.server_address[1]}/api/shot", b'{"prompt":"x"}', {"Content-Type": "application/json", "Origin": "https://example.com"})
    with pytest.raises(urllib.error.HTTPError) as no:
        web.request.urlopen(asked, timeout=10)
    assert no.value.code == 403
    server.shutdown()


def test_the_page_and_an_exported_file_have_all_the_parts():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    order = re.findall(r'<script src="([a-z]+)\.js"></script>', html)
    assert order[-9:] == ["aim", "kit", "strip", "plate", "real", "free", "shot", "here", "app"] and 'href="shot.css"' in html
