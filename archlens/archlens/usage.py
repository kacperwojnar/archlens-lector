"""Answer an archlens question with Claude or Cursor.

Cursor runs Grok 4.7, effort low, context 256k, or the nearest model that it offers, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import date
from pathlib import Path

from .shared import models
from .shared.models import ModelError as UsageError
from .shared.signin import claude_status, cursor_label, login_view, providers

CLAUDE_MODEL = os.environ.get("ARCHLENS_CLAUDE_MODEL") or "claude-sonnet-5-6"
MODELS = {"standard": CLAUDE_MODEL, "best": os.environ.get("ARCHLENS_CLAUDE_BEST") or "claude-opus-5-6"}
LONGEST = 180.0  # seconds for an answer that comes all at once
USAGE_PATH = Path(os.environ.get("ARCHLENS_USAGE") or (Path.home() / ".archlens" / "usage.json"))

_usage_lock = threading.Lock()


def config() -> dict:
    return {"ok": True, "providers": providers(), "login": login_view()}


def load_usage() -> dict:
    try:
        data = json.loads(USAGE_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    data.setdefault("claude", {})
    data.setdefault("cursor", {})
    return data


def add_usage(provider: str, usage: dict) -> None:
    day = date.today().isoformat()
    month = day[:7]
    with _usage_lock:
        data = load_usage()
        bucket = data.setdefault(provider, {})
        for key in (day, month):
            row = bucket.setdefault(key, {"inputTokens": 0, "outputTokens": 0, "calls": 0})
            row["inputTokens"] = int(row.get("inputTokens") or 0) + int(usage.get("inputTokens") or 0)
            row["outputTokens"] = int(row.get("outputTokens") or 0) + int(usage.get("outputTokens") or 0)
            row["calls"] = int(row.get("calls") or 0) + 1
        USAGE_PATH.parent.mkdir(parents=True, exist_ok=True)
        USAGE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def usage_view(provider: str) -> dict:
    data = load_usage().get(provider) or {}
    day = date.today().isoformat()
    month = day[:7]
    empty = {"inputTokens": 0, "outputTokens": 0, "calls": 0}
    return {
        "provider": provider,
        "today": data.get(day) or empty,
        "month": data.get(month) or empty,
        "model": cursor_label() if provider == "cursor" else CLAUDE_MODEL,
    }


def run_cursor(prompt: str) -> tuple[str, dict]:
    """The whole answer at once."""
    text, spent = models.cursor("Answer the archlens question below. Do not use tools. Do not read or change files. Do not run commands. Reply with only the short answer, with no preamble.\n\n"
                                "<<<ARCHLENS\n" + prompt + "\nARCHLENS>>>", "archlens", limits=models.Limits(whole=LONGEST, late=f"Could not ask Cursor: it timed out after {LONGEST:.0f} seconds."))
    return text.strip(), spent


def run_claude(prompt: str) -> tuple[str, dict]:
    """The whole answer at once, from the signed-in Claude Code or from the key."""
    if claude_status().get("signedIn"):
        text, spent = models.claude("Answer the archlens request below. Do not use tools. Do not read or change files. Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
                                    + prompt, CLAUDE_MODEL, "archlens", partial=False, limits=models.Limits(whole=LONGEST, late=f"Could not ask Claude: it timed out after {LONGEST:.0f} seconds."))
    else:
        text, spent = models.api(prompt, CLAUDE_MODEL, 8000, 120)
    return text.strip(), spent


def complete(provider: str, prompt: str) -> str:
    if provider == "cursor":
        text, usage = run_cursor(prompt)
    elif provider == "claude":
        text, usage = run_claude(prompt)
    else:
        raise UsageError("Choose Claude or Cursor.")
    add_usage(provider, usage)
    return text
