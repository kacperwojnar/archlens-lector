"""Archlens can send a question to Cursor and pin the low Grok model."""
import json
from pathlib import Path

from archlens import usage
from archlens.shared import signin


def test_cursor_answer_uses_the_pinned_model(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("FAKE_ARGV", str(tmp_path / "argv.json"))
    monkeypatch.setenv("ARCHLENS_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(usage, "USAGE_PATH", tmp_path / "usage.json")
    signin.clear_status()

    status = usage.cursor_status()
    assert status["available"] is True
    assert status["model"] == "grok-4.7[context=256k,effort=low,fast=false]"

    text = usage.complete("cursor", "What changed?")
    assert text == "The cancel flow is the change."
    argv = json.loads((tmp_path / "argv.json").read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == "grok-4.7[context=256k,effort=low,fast=false]"
    assert argv[argv.index("--mode") + 1] == "ask"
    view = usage.usage_view("cursor")
    assert view["today"]["inputTokens"] == 11
    assert view["today"]["calls"] == 1
    assert usage.usage_view("claude")["today"]["calls"] == 0


def test_a_refused_model_gives_way_to_one_that_cursor_offers(tmp_path, monkeypatch):
    monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(Path(__file__).with_name("fake_agent.py")))
    monkeypatch.setattr(usage, "USAGE_PATH", tmp_path / "usage.json")
    monkeypatch.setitem(signin._cursor_now, "model", signin.CURSOR_MODEL)
    monkeypatch.setenv("FAKE_CURSOR_MODELS", "auto, gpt-5.2, grok-4.7-low, grok-4.7-high")
    monkeypatch.setenv("FAKE_CURSOR_ASKED", str(tmp_path / "asked"))
    signin.clear_status()
    for _ in range(2):
        assert usage.complete("cursor", "What changed?") == "The cancel flow is the change."
    assert (tmp_path / "asked").read_text(encoding="utf-8").split() == [signin.CURSOR_MODEL, "grok-4.7-low", "grok-4.7-low"]
    assert usage.usage_view("cursor")["model"] == "Grok 4.7 · Low"


def test_claude_without_a_key_does_not_call_cursor(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("ARCHLENS_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(usage, "USAGE_PATH", tmp_path / "usage.json")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(usage, "find_claude", lambda: None)
    monkeypatch.setattr(signin, "find_claude", lambda: None)
    signin.clear_status()
    try:
        usage.complete("claude", "What changed?")
    except usage.UsageError as exc:
        assert "Sign in to Claude" in str(exc)
    else:
        raise AssertionError("Claude should refuse without a key")
    assert usage.usage_view("cursor")["today"]["calls"] == 0
