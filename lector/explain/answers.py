"""Lector's questions to a model: which model answers, with what in front of the question, and what it used.

Cursor runs Grok 4.7, effort low, context 256k, or the nearest model that it offers, through the signed-in Cursor CLI. Claude uses the
signed-in Claude Code CLI, or ANTHROPIC_API_KEY when that key is set and Claude Code is not signed in. The programs themselves are
started in archlens/shared/models.py.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import date
from pathlib import Path

from archlens.shared import models, seek
from archlens.shared.signin import claude_status, cursor_label, login_view, providers

CLAUDE_STANDARD = os.environ.get("LECTOR_CLAUDE_STANDARD") or "claude-sonnet-5-6"
CLAUDE_BEST = os.environ.get("LECTOR_CLAUDE_BEST") or "claude-opus-5-6"
CLAUDE_QUICK = os.environ.get("LECTOR_CLAUDE_QUICK") or "claude-haiku-5-5"
# Dollars per million tokens, used only to estimate Claude API spend on this machine.
CLAUDE_RATES = {
    CLAUDE_QUICK: (0.10, 0.50),
    CLAUDE_STANDARD: (2.0, 10.0),
    CLAUDE_BEST: (4.0, 20.0),
}

USAGE_PATH = Path(os.environ.get("LECTOR_USAGE") or (Path.home() / ".lector" / "usage.json"))
_usage_lock = threading.Lock()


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
            row = bucket.setdefault(key, {"inputTokens": 0, "outputTokens": 0, "cost": 0.0, "calls": 0})
            row["inputTokens"] = int(row.get("inputTokens") or 0) + int(usage.get("inputTokens") or 0)
            row["outputTokens"] = int(row.get("outputTokens") or 0) + int(usage.get("outputTokens") or 0)
            row["cost"] = float(row.get("cost") or 0) + float(usage.get("cost") or 0)
            row["calls"] = int(row.get("calls") or 0) + 1
        USAGE_PATH.parent.mkdir(parents=True, exist_ok=True)
        USAGE_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")


def usage_view(provider: str) -> dict:
    data = load_usage().get(provider) or {}
    day = date.today().isoformat()
    month = day[:7]
    empty = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0, "calls": 0}
    return {
        "provider": provider,
        "today": data.get(day) or empty,
        "month": data.get(month) or empty,
        "model": cursor_label() if provider == "cursor" else "Claude API",
    }


def config() -> dict:
    try:
        ready = providers()
    except Exception as exc:  # the page must still learn that the server is here, or it shows no conversations
        ready = {name: {"available": False, "signedIn": False, "installed": False, "reason": str(exc)[:200]} for name in ("claude", "cursor")}
    return {
        "ok": True,
        "hasKey": ready["claude"]["available"],
        "models": {"standard": CLAUDE_STANDARD, "best": CLAUDE_BEST, "quick": CLAUDE_QUICK},
        "providers": ready,
        "login": login_view(),
    }


RETRY_AFTER = float(os.environ.get("LECTOR_RETRY_AFTER") or 1.5)  # seconds before the one more try after a passing failure
SILENCE = float(os.environ.get("LECTOR_SILENCE") or 120)  # so long a program may say nothing at all
AT_ONCE = ("\n\nA person is waiting in front of the screen and sees nothing until your first characters arrive. Begin with the first line "
           "of the output right away. A quick good answer beats a perfect late one.")


def no_tell(stage: str, **more: object) -> None:
    """Nobody waits for the stages."""


def run_cursor(prompt: str, write, cancelled: threading.Event, tell=no_tell, eyes: seek.Look | None = None) -> dict:
    if eyes:  # our tools cannot be handed to Cursor, so it asks for a look in its answer
        return seek.rounds(eyes, prompt, lambda asked, to: run_cursor(asked, to, cancelled, tell), write, tell)
    wrapped = ("Answer the Lector request below. Do not use tools. Do not read or change files. Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
               "<<<LECTOR\n" + prompt + "\nLECTOR>>>")
    return {**models.cursor(wrapped, "lector", write, tell, limits=models.Limits(silence=SILENCE), cancelled=cancelled)[1], "cost": 0.0}


def claude_model(tier: str) -> str:
    """"clear" is the best model without long thinking first: somebody waits for the first picture."""
    if tier in ("best", "clear"):
        return CLAUDE_BEST
    if tier == "quick":
        return CLAUDE_QUICK
    return CLAUDE_STANDARD


def run_claude(prompt: str, tier: str, write, cancelled: threading.Event, tell=no_tell, web: bool = False, eyes: seek.Look | None = None, here: str = "", shown: list[str] | None = None, calm: bool = False) -> dict:
    """here: the address of this server, where eyes can be reached. shown: pictures that go with the question. calm: it may think first, a quick answer is not better."""
    model = claude_model(tier)
    if not claude_status().get("signedIn"):
        if eyes:
            return seek.rounds(eyes, prompt, lambda asked, to: run_claude(asked, tier, to, cancelled, tell), write, tell)
        spent = models.api(prompt, model, 16000, 300, write, cancelled, shown)[1]
        inp, out = CLAUDE_RATES.get(model, (0.0, 0.0))
        return {**spent, "cost": (spent["inputTokens"] * inp + spent["outputTokens"] * out) / 1_000_000}
    may = ("Look things up with the tools that you have, as the request says. " if eyes else "You may search the web, and use no other tool. Do not read or change files. " if web
           else "Do not use tools. Do not read or change files. ")
    wrapped = ("Answer the Lector request below. " + may + "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
               "<<<LECTOR\n" + prompt + "\nLECTOR>>>" + (seek.ONLY if eyes else "" if web or calm else AT_ONCE))

    def looked(stage: str, query: str, spoken: bool) -> None:
        if spoken:  # what it says before it looks something up is no part of the answer; from the first word on the page reads only this line
            write("\n@@ANEW " + json.dumps({"on": stage, "q": query}) + "\n")
        else:
            tell(stage, q=query)

    spent = models.claude(wrapped, model, "lector", write, tell, looked, effort="medium" if tier == "best" else "low", web=web,
                          tools=(lambda work: seek.options(f"{here}/look/{eyes.token}", work, web)) if eyes else None, limits=models.Limits(silence=SILENCE), cancelled=cancelled, shown=shown)[1]
    return {**spent, "cost": 0.0}
