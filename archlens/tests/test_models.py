"""The one way to a model: what every question has in common, whoever asks it, and the limits each of them sets."""
import json
import os
import sys
import threading
import time
from pathlib import Path

import pytest

from archlens import artist, shot, usage
from archlens.shared import models, signin

FAKE = '''
import json, os, sys, time
if "auth" in sys.argv: print(json.dumps({"loggedIn": True})); sys.exit()
asked = sys.stdin.read()
with open(os.environ["FAKE_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": sys.argv[1:], "effort": os.environ.get("CLAUDE_CODE_EFFORT_LEVEL"), "folder": os.getcwd(), "inside": os.listdir()}) + "\\n")
out = lambda **e: print(json.dumps(e), flush=True)
word = lambda text: out(type="stream_event", event={"type": "content_block_delta", "delta": {"text": text}})
if "OLD" in asked and "--setting-sources" in sys.argv: sys.exit("error: unknown option '--setting-sources'")
if "DRAW" in asked: out(type="result", is_error=True, result="Usage limit reached"); sys.exit(1)
if "HANG" in asked: time.sleep(60)
word("Hel")
if "BREAKS" in asked: time.sleep(60)
if "TALKS" in asked:
    for _ in range(200): out(type="system"); time.sleep(.1)
if "DROPS" in asked: sys.exit("API Error: Connection error.")
word("lo")
out(type="result", result="Hello", usage={"input_tokens": 3, "output_tokens": 1})
'''


@pytest.fixture
def log(tmp_path, monkeypatch):
    """The questions that the invented Claude Code got."""
    fake, asked = tmp_path / "fake.py", tmp_path / "log.jsonl"
    fake.write_text(FAKE, encoding="utf-8")
    monkeypatch.setenv("ARCHLENS_CLAUDE", str(fake))
    monkeypatch.setenv("PYTHON", sys.executable)
    monkeypatch.setenv("FAKE_LOG", str(asked))
    monkeypatch.setenv("CLAUDE_CODE_EFFORT_LEVEL", "max")
    monkeypatch.setattr(signin, "_refused", set())
    signin.clear_status()
    yield lambda: [json.loads(line) for line in asked.read_text(encoding="utf-8").splitlines()]
    signin.clear_status()


def draw(monkeypatch, asked="DRAW"):
    run = artist.Run.__new__(artist.Run)
    run.ws = run.scope = run.ask = run.last = None
    run.token, run.cancelled = "t", threading.Event()
    monkeypatch.setattr(artist, "prompt", lambda *_: asked)
    return run._with_tools("standard", "http://127.0.0.1:1/mcp")


def test_everybody_starts_claude_code_bare_and_with_its_own_effort(log, monkeypatch):
    """The settings and hooks of the person stay out, and CLAUDE_CODE_EFFORT_LEVEL does not win over --effort."""
    usage.run_claude("whole")
    shot.written("standard", "piece by piece", lambda _: None)
    with pytest.raises(usage.UsageError, match="Usage limit"):
        draw(monkeypatch)
    whole, pieces, drawing = log()
    for one in (whole, pieces, drawing):
        assert one["effort"] is None and {"--strict-mcp-config", "--no-session-persistence"} <= set(one["args"]) and one["args"][one["args"].index("--permission-mode") + 1] == "dontAsk"
        assert not Path(one["folder"]).exists()  # it worked in a folder of its own, which is gone
    assert "--safe-mode" in whole["args"] and "--safe-mode" in pieces["args"] and whole["inside"] == pieces["inside"] == []
    assert drawing["args"][drawing["args"].index("--setting-sources") + 1] == "" and drawing["args"][drawing["args"].index("--effort") + 1] == artist.EFFORT  # safe mode would take the tools of the map away
    assert "--include-partial-messages" not in whole["args"] and "--include-partial-messages" in pieces["args"]


def test_an_older_program_is_asked_again_also_for_a_drawing(log, monkeypatch):
    with pytest.raises(usage.UsageError, match="Usage limit"):
        draw(monkeypatch, "OLD DRAW")
    first, second = log()
    assert "--setting-sources" in first["args"] and "--setting-sources" not in second["args"]


@pytest.mark.parametrize("asked, limits, says", [
    ("HANG", models.Limits(silence=.8), "has said nothing for 1 seconds, so archlens stopped it"),
    ("HANG", models.Limits(first=.8, late="no tools"), "no tools"),
    ("BREAKS", models.Limits(whole=1.5, late="cut off"), "cut off"),
    ("TALKS", models.Limits(whole=1.5, silence=1.2, late="cut off"), "cut off"),  # it is not silent, and still too slow
])
def test_a_program_that_breaks_its_limit_is_ended(log, asked, limits, says):
    begun = time.monotonic()
    with pytest.raises(models.ModelError, match=says):
        models.claude(asked, "m", "archlens", limits=limits)
    assert time.monotonic() - begun < 15


def test_a_question_nobody_waits_for_is_ended_while_the_program_is_silent(log):
    gone, begun = threading.Event(), time.monotonic()
    threading.Timer(.5, gone.set).start()
    with pytest.raises(models.ModelError, match="Cancelled"):
        models.claude("HANG", "m", "archlens", cancelled=gone)
    assert time.monotonic() - begun < 15


def test_the_pieces_together_are_the_answer(log):
    said = []
    assert models.claude("x", "m", "archlens", said.append) == ("Hello", {"inputTokens": 3, "outputTokens": 1}) and said == ["Hel", "lo"]


def test_a_page_that_has_gone_ends_the_program_and_its_folder(log):
    def gone(_):
        raise OSError("closed")
    with pytest.raises(OSError, match="closed"):
        models.claude("BREAKS", "m", "archlens", gone)
    assert not os.path.exists(log()[0]["folder"])


def test_nobody_else_starts_a_model():
    root = Path(models.__file__).resolve().parents[3]
    files = [*(root / "archlens" / "archlens").rglob("*.py"), *(file for file in (root / "lector").rglob("*.py") if not {"tests", "vendor", "web"} & set(file.relative_to(root).parts))]
    assert [file.name for file in files if any(sign in file.read_text(encoding="utf-8") for sign in ("stream-json", "api.anthropic.com"))] == ["models.py"]


def test_a_picture_goes_to_claude_code_in_front_of_the_words(log, tmp_path, monkeypatch):
    """Only what is a picture is handed on, and a question without one is sent as it always was."""
    fake = Path(os.environ["ARCHLENS_CLAUDE"])
    fake.write_text(FAKE.replace('"inside": os.listdir()', '"inside": os.listdir(), "asked": asked'), encoding="utf-8")
    photo = "/9j/" + "A" * 40
    shown = models.pictures([photo, "https://example.invalid/x.jpg", 7, "/9j/ <svg>", "iVBOR" + "A" * models.PICTURE])
    assert shown == [photo] and models.pictures("x") == []
    assert models.claude("look at it", "m", "lector", shown=shown)[0] == "Hello"
    models.claude("only words", "m", "lector")
    seen, plain = log()[-2:]
    said = json.loads(seen["asked"])["message"]["content"]
    assert seen["args"][seen["args"].index("--input-format") + 1] == "stream-json" and [x["type"] for x in said] == ["image", "text"]
    assert said[0]["source"] == {"type": "base64", "media_type": "image/jpeg", "data": photo} and said[1]["text"] == "look at it"
    assert "--input-format" not in plain["args"] and plain["asked"] == "only words"
