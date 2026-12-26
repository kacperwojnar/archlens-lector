"""Answer an archlens question with Claude or Cursor.

Cursor runs Grok 4.7, effort low, context 256k, or the nearest model that it offers, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

from .shared.signin import agent_argv, cause, claude_status, cursor_label, cursor_model, cursor_status, find_agent, find_claude, lean, login_view, other_model, providers, refused, searches, web_tools

CLAUDE_MODEL = os.environ.get("ARCHLENS_CLAUDE_MODEL") or "claude-sonnet-5-6"
USAGE_PATH = Path(os.environ.get("ARCHLENS_USAGE") or (Path.home() / ".archlens" / "usage.json"))

_usage_lock = threading.Lock()


class UsageError(Exception):
    """An answer that did not come. It says why in one sentence; passing: the same question may work a moment later."""

    def __init__(self, said: object, name: str = "Claude"):
        text, self.passing = cause(said, name)
        self.said = said
        super().__init__(text)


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


def _text_of(message: object) -> str:
    if not isinstance(message, dict):
        return ""
    parts = []
    for block in message.get("content") or []:
        if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
    return "".join(parts)


def run_cursor(prompt: str) -> tuple[str, dict]:
    model = cursor_model()
    try:
        return _run_cursor(model, prompt)
    except UsageError as exc:
        if not other_model(exc.said, model):
            raise
    return _run_cursor(cursor_model(), prompt)


def _run_cursor(model: str, prompt: str) -> tuple[str, dict]:
    status = cursor_status()
    if not status["available"]:
        raise UsageError(status["reason"])
    agent = find_agent()
    if not agent:
        raise UsageError(status["reason"])
    wrapped = (
        "Answer the archlens question below. Do not use tools. Do not read or change files. "
        "Do not run commands. Reply with only the short answer, with no preamble.\n\n"
        "<<<ARCHLENS\n" + prompt + "\nARCHLENS>>>"
    )
    work = tempfile.mkdtemp(prefix="archlens-cursor-")
    args = [
        "-p", "--mode", "ask", "--trust",
        "--model", model,
        "--output-format", "stream-json",
        "--stream-partial-output",
        "--workspace", work,
    ]
    try:
        proc = subprocess.run(
            agent_argv(agent, args),
            input=wrapped,
            capture_output=True,
            text=True,
            timeout=180,
            encoding="utf-8",
            errors="replace",
            cwd=work,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise UsageError("Could not ask Cursor: " + str(exc)) from exc
    finally:
        shutil.rmtree(work, ignore_errors=True)

    text = ""
    usage = {"inputTokens": 0, "outputTokens": 0}
    for line in (proc.stdout or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict):
            continue
        kind = event.get("type")
        if kind == "assistant" and "timestamp_ms" in event and "model_call_id" not in event:
            text += _text_of(event.get("message"))
        elif kind == "result":
            if event.get("is_error"):
                raise UsageError(str(event.get("result") or event.get("error") or "Cursor returned an error."), "Cursor")
            final = event.get("result")
            if isinstance(final, str) and final:
                text = final
            raw = event.get("usage") if isinstance(event.get("usage"), dict) else {}
            usage["inputTokens"] = int(raw.get("inputTokens") or raw.get("input_tokens") or 0)
            usage["outputTokens"] = int(raw.get("outputTokens") or raw.get("output_tokens") or 0)
    if proc.returncode != 0 and not text:
        detail = (proc.stderr or "").strip() or f"Cursor CLI exited with {proc.returncode}."
        raise UsageError(detail, "Cursor")
    if not text.strip():
        raise UsageError("Cursor returned an empty answer.")
    return text.strip(), usage


def run_claude_cli(prompt: str) -> tuple[str, dict]:
    cli = find_claude()
    if not cli:
        raise UsageError("Claude Code is not installed. Use Sign in to Claude.")
    wrapped = (
        "Answer the archlens request below. Do not use tools. Do not read or change files. "
        "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
        + prompt
    )
    work = tempfile.mkdtemp(prefix="archlens-claude-")
    args = [
        "-p",
        "--output-format", "stream-json",
        "--verbose",
        "--tools", "",
        "--disallowedTools", "mcp__*",
        "--permission-mode", "dontAsk",
        "--model", CLAUDE_MODEL,
        *lean(),
    ]
    try:
        proc = subprocess.run(
            agent_argv(cli, args),
            input=wrapped,
            capture_output=True,
            text=True,
            timeout=180,
            encoding="utf-8",
            errors="replace",
            cwd=work,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise UsageError("Could not ask Claude: " + str(exc)) from exc
    finally:
        shutil.rmtree(work, ignore_errors=True)
    if proc.returncode != 0 and refused(proc.stderr or ""):
        return run_claude_cli(prompt)
    text = ""
    usage = {"inputTokens": 0, "outputTokens": 0}
    for line in (proc.stdout or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict):
            continue
        if event.get("type") == "result":
            if event.get("is_error"):
                raise UsageError(str(event.get("result") or event.get("error") or "Claude returned an error."))
            final = event.get("result")
            if isinstance(final, str) and final:
                text = final
            raw = event.get("usage") if isinstance(event.get("usage"), dict) else {}
            usage["inputTokens"] = int(raw.get("inputTokens") or raw.get("input_tokens") or 0)
            usage["outputTokens"] = int(raw.get("outputTokens") or raw.get("output_tokens") or 0)
    if proc.returncode != 0 and not text:
        detail = (proc.stderr or "").strip() or f"Claude Code exited with {proc.returncode}."
        raise UsageError(detail)
    if not text.strip():
        raise UsageError("Claude returned an empty answer.")
    return text.strip(), usage


def run_claude(prompt: str) -> tuple[str, dict]:
    status = claude_status()
    if status.get("signedIn"):
        return run_claude_cli(prompt)
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise UsageError(status.get("reason") or "Claude is not signed in. Use Sign in to Claude.")
    body = json.dumps({
        "model": CLAUDE_MODEL,
        "max_tokens": 8000,
        "messages": [{"role": "user", "content": prompt}],
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages",
        data=body,
        headers={
            "content-type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            payload = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:400]
        raise UsageError(detail or f"Claude HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise UsageError("Could not reach Claude: " + str(exc.reason)) from exc
    text = _text_of(payload).strip()
    if not text:
        raise UsageError("Claude returned an empty answer.")
    raw = payload.get("usage") if isinstance(payload.get("usage"), dict) else {}
    usage = {
        "inputTokens": int(raw.get("input_tokens") or 0),
        "outputTokens": int(raw.get("output_tokens") or 0),
    }
    return text, usage


def complete(provider: str, prompt: str) -> str:
    if provider == "cursor":
        text, usage = run_cursor(prompt)
    elif provider == "claude":
        text, usage = run_claude(prompt)
    else:
        raise UsageError("Choose Claude or Cursor.")
    add_usage(provider, usage)
    return text
