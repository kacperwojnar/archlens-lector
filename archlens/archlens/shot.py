"""One short answer about a place on the map, sent to the page while it is being written.

The page knows the code it shows, so it writes the question itself (web/shot.js) and reads the answer with care. Here is only
the way to the model. Whatever the code says, the model can change nothing: for a question that needs it, it may search and
read the files of this one project (seek.py), and for a question about what there really is (web/real.js) it may search the
web. The page shows each of these looks.
"""
from __future__ import annotations

import contextlib
import json
import os
import shutil
import subprocess
import tempfile
import threading

from . import usage
from .artist import MODELS
from .shared import seek

MOST = 90_000  # characters of a question; the page keeps far below it
PATIENCE = float(os.environ.get("ARCHLENS_SHOT_SECONDS") or 120)


def answer(provider: str, tier: str, prompt: str, send, web: bool = False, eyes: seek.Look | None = None, url: str = "") -> str:
    """The text of the answer. send(dict) gets {"text": what is new} and {"look": what is searched for}, and raises OSError when nobody listens any more.
    eyes: what it may look up in the project, at the address url; {"see"} says what it looks at."""
    if not prompt.strip():
        raise ValueError("an empty question")
    if len(prompt) > MOST:
        raise ValueError("the question is too long")
    if provider == "claude" and usage.claude_status().get("signedIn"):
        text, spent = _written(tier, prompt, send, web, eyes, url)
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


def _written(tier: str, prompt: str, send, web: bool = False, eyes: seek.Look | None = None, url: str = "") -> tuple[str, dict]:
    cli = usage.find_claude()
    if not cli:
        raise usage.UsageError("Claude Code is not installed. Use Sign in to Claude.")
    work = tempfile.mkdtemp(prefix="archlens-shot-")
    args = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", *(seek.options(url, work, web) if eyes else [*usage.web_tools(web), "--disallowedTools", "mcp__*"]),
            "--permission-mode", "dontAsk", "--model", MODELS.get(tier) or MODELS["standard"], *usage.lean(tools=bool(eyes))]
    try:
        proc = subprocess.Popen(usage.agent_argv(cli, args), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=work, env=seek.around_proxy(dict(os.environ)) if eyes else None,
                                text=True, encoding="utf-8", errors="replace")
    except OSError as exc:
        shutil.rmtree(work, ignore_errors=True)
        raise usage.UsageError("Could not start Claude Code: " + str(exc)) from exc
    errors: list[str] = []
    ear = threading.Thread(target=lambda: errors.append(proc.stderr.read()), daemon=True)
    ear.start()

    def feed() -> None:
        try:
            proc.stdin.write(prompt)
            proc.stdin.close()
        except OSError:
            pass

    threading.Thread(target=feed, daemon=True).start()
    late = threading.Event()
    clock = threading.Timer(PATIENCE * (2 if web or eyes else 1), lambda: (late.set(), proc.kill()))
    clock.start()
    text, whole, failed, spent = "", "", "", {"inputTokens": 0, "outputTokens": 0}
    try:
        for line in proc.stdout:
            try:
                event = json.loads(line)
            except json.JSONDecodeError:
                continue
            if not isinstance(event, dict):
                continue
            if event.get("type") == "stream_event":
                delta = (event.get("event") or {}).get("delta") or {}
                if isinstance(delta.get("text"), str) and delta["text"]:
                    text += delta["text"]
                    send({"text": delta["text"]})
            elif (web or eyes) and event.get("type") == "assistant":
                for kind, query in [("look", query) for query in usage.searches(event)] + [("see", what) for what in seek.looks_in(event)]:  # what it says before it looks is no part of the answer
                    text = ""
                    send({kind: query})
            elif event.get("type") == "result":
                if event.get("is_error"):
                    failed = str(event.get("result") or event.get("error") or "Claude returned an error.")
                elif isinstance(event.get("result"), str):
                    whole = event["result"]
                raw = event.get("usage") if isinstance(event.get("usage"), dict) else {}
                spent = {"inputTokens": int(raw.get("input_tokens") or 0), "outputTokens": int(raw.get("output_tokens") or 0)}
        code = proc.wait(timeout=30)
        ear.join(timeout=2)
    finally:
        clock.cancel()
        if proc.poll() is None:
            proc.kill()
        shutil.rmtree(work, ignore_errors=True)
    said = "".join(errors).strip()
    if code and not text and usage.refused(said):  # an older Claude Code that does not know one of the options
        return _written(tier, prompt, send, web, eyes, url)
    if late.is_set() and not whole:  # what stands there breaks off in the middle and must not look finished
        raise usage.UsageError("The answer took too long and was cut off. Ask again.")
    if whole and not text:
        send({"text": whole})
    if failed or not (text or whole):
        raise usage.UsageError(failed or said or "Claude returned an empty answer.")
    return text or whole, spent


def run(item: dict, send, root: str = "", base: str = "") -> None:
    """One answer for the page: {"text"} while it is written, then {"done"} or {"error"}. root: the project that may be read for it, base: the address of this server."""
    eyes = seek.Look(root) if root and item.get("look") is True else None
    try:
        with eyes or contextlib.nullcontext():
            answer("cursor" if item.get("provider") == "cursor" else "claude", "best" if item.get("tier") == "best" else "standard", str(item.get("prompt") or ""), send, item.get("web") is True,
                   eyes, f"{base}/look/{eyes.token}" if eyes else "")
        send({"done": True, **({"read": eyes.seen[:20]} if eyes and eyes.seen else {})})
    except OSError:  # the page has gone, or asked something else
        return
    except (usage.UsageError, ValueError) as exc:
        try:
            send({"error": str(exc)})
        except OSError:
            return
