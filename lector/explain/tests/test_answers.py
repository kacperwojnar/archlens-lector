"""What the page is told while a program works, and how a program that hangs or is too old is handled."""
import json
import os
import sys
import threading

import pytest

from archlens.shared import signin
from archlens.shared.models import ModelError
from explain import answers
from test_serve import post, server  # noqa: F401

FAKE = '''
import json, sys, time
if "auth" in sys.argv: print(json.dumps({"loggedIn": True})); sys.exit()
sys.stdin.read()
out = lambda **e: print(json.dumps(e), flush=True)
mode = %r
if mode == "old" and "--safe-mode" in sys.argv: sys.exit("error: unknown option '--safe-mode'")
out(type="system", subtype="init")
if mode == "hang": time.sleep(60)
if mode.startswith("stumbles"):
    seen = open(__file__ + ".seen", "a+"); seen.write("x"); seen.seek(0)
    if mode == "stumbles always" or seen.read() == "x": sys.exit("API Error: Connection error.")
out(type="system", subtype="api_retry", attempt=2, error="overloaded")
out(type="system", subtype="thinking_tokens")
out(type="stream_event", event={"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Hello"}})
if mode == "late": out(type="result", is_error=True, result="Usage limit reached"); sys.exit(1)
out(type="result", result="Hello", usage={"input_tokens": 3, "output_tokens": 1})
'''


@pytest.fixture
def claude(tmp_path, monkeypatch):
    def make(mode):
        path = tmp_path / "fake.py"
        path.write_text(FAKE % mode, encoding="utf-8")
        monkeypatch.setenv("LECTOR_CLAUDE", str(path))
        monkeypatch.delenv("ARCHLENS_CLAUDE", raising=False)
        monkeypatch.setenv("PYTHON", sys.executable)
        signin.clear_status()
        said, stages = [], []
        run = lambda: answers.run_claude("Say hello", "standard", said.append, threading.Event(), lambda stage, **more: stages.append((stage, more.get("turn"))))
        return run, said, stages
    monkeypatch.setattr(signin, "_refused", set())
    yield make
    signin.clear_status()


def test_the_page_hears_what_happens_before_the_first_word(claude):
    run, said, stages = claude("fine")
    assert run()["outputTokens"] == 1 and said == ["Hello"]
    assert stages == [("start", None), ("think", None), ("retry", 2), ("think", None)]


def test_a_program_that_says_nothing_is_stopped(claude, monkeypatch):
    monkeypatch.setattr(answers, "SILENCE", 0.8)
    run, _, _ = claude("hang")
    with pytest.raises(ModelError, match="has said nothing"):
        run()


def test_an_older_claude_code_is_asked_again_without_what_it_does_not_know(claude):
    run, said, _ = claude("old")
    run()
    assert said == ["Hello"] and "--safe-mode" not in signin.lean() and "--effort" in signin.lean()


def test_an_error_after_the_first_word_does_not_lose_the_words(claude):
    run, said, _ = claude("late")
    with pytest.raises(ModelError, match="Usage limit"):
        run()
    assert said == ["Hello"]


def test_the_stages_and_the_error_travel_beside_the_text(server, claude, monkeypatch):  # noqa: F811
    claude("late")
    monkeypatch.setattr(answers, "claude_status", lambda: {"signedIn": True})
    monkeypatch.setattr(signin, "find_claude", lambda: os.environ["LECTOR_CLAUDE"])
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude"})
    lines = body.splitlines()
    assert status == 200 and json.loads(lines[0][len("@@WAIT "):]) == {"on": "start"}
    assert "Hello" in lines and json.loads(lines[-1][len("@@ERROR "):]) == {"error": "Usage limit reached. Try again in a while."}


@pytest.mark.parametrize("mode, last", [("stumbles", "Hello"), ("stumbles always", '@@ERROR {"error": "The model could not be reached. Check the internet connection."}')])
def test_an_answer_that_never_began_is_asked_for_once_more(server, claude, monkeypatch, tmp_path, mode, last):  # noqa: F811
    claude(mode)
    monkeypatch.setattr(answers, "RETRY_AFTER", 0.01)
    monkeypatch.setattr(answers, "claude_status", lambda: {"signedIn": True})
    monkeypatch.setattr(signin, "find_claude", lambda: os.environ["LECTOR_CLAUDE"])
    lines = [line for line in post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude"})[1].splitlines() if line and not line.startswith("@@USAGE")]
    assert lines[-1] == last and any('"turn": 1' in line for line in lines)
    assert (tmp_path / "fake.py.seen").read_text() == "xx"
