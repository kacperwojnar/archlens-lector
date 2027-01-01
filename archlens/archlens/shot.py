"""One short answer about a place on the map, sent to the page while it is being written.

The page knows the code it shows, so it writes the question itself (web/shot.js) and reads the answer with care. Here is only
the way to the model. Whatever the code says, the model can change nothing: for a question that needs it, it may search and
read the files of this one project (seek.py), and for a question about what there really is (web/real.js) it may search the
web. The page shows each of these looks.
"""
from __future__ import annotations

import contextlib
import os
import threading

from . import usage
from .shared import models, seek

MOST = 90_000  # characters of a question; the page keeps far below it
PATIENCE = float(os.environ.get("ARCHLENS_SHOT_SECONDS") or 120)


def answer(provider: str, tier: str, prompt: str, send, web: bool = False, eyes: seek.Look | None = None, url: str = "", effort: str = "low", patience: float = 0, cancelled: threading.Event | None = None, shown: list[str] | None = None) -> str:
    """The text of the answer. send(dict) gets {"text": what is new} and {"look": what is searched for}, and raises OSError when nobody listens any more.
    eyes: what it may look up in the project, at the address url; {"see"} says what it looks at. patience: seconds for the whole answer, when it is no short one; cancelled: ends it. shown: pictures that go with the question."""
    if not prompt.strip():
        raise ValueError("an empty question")
    if len(prompt) > MOST:
        raise ValueError("the question is too long")
    if provider == "claude" and usage.claude_status().get("signedIn"):
        text, spent = written(tier, prompt, send, web, eyes, url, effort, patience, cancelled, shown)
    elif eyes:
        said: list[str] = []

        def once(asked: str, write) -> dict:
            got, used = (usage.run_cursor if provider == "cursor" else usage.run_claude)(asked)
            write(got)
            return used

        spent = seek.rounds(eyes, prompt, once, lambda piece: (said.append(piece), send({"text": piece})), lambda _, q: send({"see": q}))
        text = "".join(said)
    else:  # Cursor, or a key: the whole answer at once
        text, spent = (usage.run_cursor if provider == "cursor" else usage.run_claude)(prompt)
        send({"text": text})
    usage.add_usage(provider, spent)
    return text


def written(tier: str, prompt: str, send, web: bool = False, eyes: seek.Look | None = None, url: str = "", effort: str = "low", patience: float = 0,
            cancelled: threading.Event | None = None, shown: list[str] | None = None) -> tuple[str, dict]:
    """The answer of Claude Code, sent while it is written."""
    return models.claude(prompt, usage.MODELS.get(tier) or usage.MODELS["standard"], "archlens", lambda piece: send({"text": piece}), web=web, effort=effort, cancelled=cancelled, shown=shown,
                         looked=lambda kind, what, _: send({"look" if kind == "search" else "see": what}), tools=(lambda work: seek.options(url, work, web)) if eyes else None,
                         limits=models.Limits(whole=patience or PATIENCE * (2 if web or eyes else 1), late="The answer took too long and was cut off. Ask again."))


def run(item: dict, send, root: str = "", base: str = "") -> None:
    """One answer for the page: {"text"} while it is written, then {"done"} or {"error"}. root: the project that may be read for it, base: the address of this server."""
    eyes, draws = seek.Look(root) if root and item.get("look") is True else None, item.get("free") is True  # a drawing is thought over first, and is long
    try:
        with eyes or contextlib.nullcontext():
            answer("cursor" if item.get("provider") == "cursor" else "claude", "best" if item.get("tier") == "best" else "standard", str(item.get("prompt") or ""), send, item.get("web") is True,
                   eyes, f"{base}/look/{eyes.token}" if eyes else "", **({"effort": "medium", "patience": 3 * PATIENCE} if draws else {}), shown=models.pictures(item.get("pictures")))
        send({"done": True, **({"read": eyes.seen[:20]} if eyes and eyes.seen else {})})
    except OSError:  # the page has gone, or asked something else
        return
    except (usage.UsageError, ValueError) as exc:
        try:
            send({"error": str(exc)})
        except OSError:
            return
