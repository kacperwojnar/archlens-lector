"""Archlens can send a question to Cursor and pin the low Grok model."""
import json
from pathlib import Path

from archlens import usage


def test_cursor_answer_uses_the_pinned_model(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("ARCHLENS_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(usage, "USAGE_PATH", tmp_path / "usage.json")
    usage._status_cache = None
    usage._claude_cache = None

    status = usage.cursor_status()
    assert status["available"] is True
    assert status["model"] == "grok-4.7[context=256k,effort=low,fast=false]"

    text = usage.complete("cursor", "What changed?")
    assert text == "The cancel flow is the change."
    argv = json.loads(Path(__file__).with_name("fake_agent_argv.json").read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == "grok-4.7[context=256k,effort=low,fast=false]"
    assert argv[argv.index("--mode") + 1] == "ask"
    view = usage.usage_view("cursor")
    assert view["today"]["inputTokens"] == 11
    assert view["today"]["calls"] == 1
    assert usage.usage_view("claude")["today"]["calls"] == 0


def test_claude_without_a_key_does_not_call_cursor(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("ARCHLENS_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(usage, "USAGE_PATH", tmp_path / "usage.json")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(usage, "find_claude", lambda: None)
    usage._status_cache = None
    usage._claude_cache = None
    try:
        usage.complete("claude", "What changed?")
    except usage.UsageError as exc:
        assert "Sign in to Claude" in str(exc)
    else:
        raise AssertionError("Claude should refuse without a key")
    assert usage.usage_view("cursor")["today"]["calls"] == 0
