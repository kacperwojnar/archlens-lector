"""One short answer about a place on the map, sent to the page while it is being written.

The page knows the code it shows, so it writes the question itself (web/shot.js) and reads the answer with care. Here is only
the way to the model. It gets no tools: whatever the code says, the model can do nothing but answer. The one exception is a
question about what there really is (web/real.js): then it may search the web, and the page shows each search.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import threading

from . import usage
from .artist import MODELS

MOST = 60_000  # characters of a question; the page keeps far below it
PATIENCE = float(os.environ.get("ARCHLENS_SHOT_SECONDS") or 120)


def answer(provider: str, tier: str, prompt: str, send, web: bool = False) -> str:
    """The text of the answer. send(dict) gets {"text": what is new} and {"look": what is searched for}, and raises OSError when nobody listens any more."""
    if not prompt.strip():
        raise ValueError("an empty question")
    if len(prompt) > MOST:
        raise ValueError("the question is too long")
    if provider == "claude" and usage.claude_status().get("signedIn"):
        text, spent = _written(tier, prompt, send, web)
    else:  # Cursor, or a key: the whole answer at once
        text, spent = (usage.run_cursor if provider == "cursor" else usage.run_claude)(prompt)
        send({"text": text})
    usage.add_usage(provider, spent)
    return text


def _written(tier: str, prompt: str, send, web: bool = False) -> tuple[str, dict]:
    cli = usage.find_claude()
    if not cli:
        raise usage.UsageError("Claude Code is not installed. Use Sign in to Claude.")
    work = tempfile.mkdtemp(prefix="archlens-shot-")
    args = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", *usage.web_tools(web), "--disallowedTools", "mcp__*",
            "--permission-mode", "dontAsk", "--model", MODELS.get(tier) or MODELS["standard"], *usage.lean()]
    try:
        proc = subprocess.Popen(usage.agent_argv(cli, args), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=work,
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
    clock = threading.Timer(PATIENCE * (2 if web else 1), proc.kill)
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
            elif web and event.get("type") == "assistant":
                for query in usage.searches(event):  # what it says before it searches is no part of the answer
                    text = ""
                    send({"look": query})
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
        return _written(tier, prompt, send, web)
    if whole and not text:
        send({"text": whole})
    if failed or not (text or whole):
        raise usage.UsageError(failed or said or "Claude returned an empty answer.")
    return text or whole, spent


def run(item: dict, send) -> None:
    """One answer for the page: {"text"} while it is written, then {"done"} or {"error"}."""
    try:
        answer("cursor" if item.get("provider") == "cursor" else "claude", "best" if item.get("tier") == "best" else "standard", str(item.get("prompt") or ""), send, item.get("web") is True)
        send({"done": True})
    except OSError:  # the page has gone, or asked something else
        return
    except (usage.UsageError, ValueError) as exc:
        try:
            send({"error": str(exc)})
        except OSError:
            return
