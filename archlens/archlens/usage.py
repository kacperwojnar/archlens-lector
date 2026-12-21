"""Answer an archlens question with Claude or Cursor.

Cursor always runs Grok 4.7, effort low, context 256k, through the signed-in
Cursor CLI. Claude runs only when ANTHROPIC_API_KEY is set.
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

CURSOR_MODEL = "grok-4.7[context=256k,effort=low,fast=false]"
CURSOR_LABEL = "Grok 4.7 · Low · 256k"
CLAUDE_MODEL = os.environ.get("ARCHLENS_CLAUDE_MODEL") or "claude-sonnet-5-5"
USAGE_PATH = Path(os.environ.get("ARCHLENS_USAGE") or (Path.home() / ".archlens" / "usage.json"))

_usage_lock = threading.Lock()
_status_lock = threading.Lock()
_status_cache: tuple[float, dict] | None = None


class UsageError(Exception):
    pass


def find_agent() -> str | None:
    override = os.environ.get("ARCHLENS_CURSOR_AGENT") or os.environ.get("LECTOR_CURSOR_AGENT")
    if override:
        return override
    for name in ("agent", "cursor-agent"):
        found = shutil.which(name)
        if found:
            return found
    local = Path(os.environ.get("LOCALAPPDATA") or "") / "cursor-agent" / "agent.cmd"
    if local.is_file():
        return str(local)
    home = Path.home() / ".local" / "bin" / "agent"
    if home.is_file():
        return str(home)
    return None


def agent_argv(agent: str, args: list[str]) -> list[str]:
    lower = agent.lower()
    if lower.endswith((".cmd", ".bat")):
        return ["cmd", "/c", agent, *args]
    if lower.endswith(".ps1"):
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", agent, *args]
    if lower.endswith(".py"):
        return [os.environ.get("PYTHON") or "py", agent, *args]
    return [agent, *args]


def cursor_status() -> dict:
    global _status_cache
    now = time.time()
    with _status_lock:
        if _status_cache and now - _status_cache[0] < 15:
            return _status_cache[1]
    agent = find_agent()
    info = {
        "available": False,
        "model": CURSOR_MODEL,
        "label": CURSOR_LABEL,
        "reason": "Cursor CLI is not installed. Install it, then run agent login.",
    }
    if agent:
        try:
            proc = subprocess.run(
                agent_argv(agent, ["status"]),
                capture_output=True,
                text=True,
                timeout=20,
                encoding="utf-8",
                errors="replace",
            )
            text = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
            logged_out = proc.returncode != 0 or "not logged in" in text.lower() or "authentication required" in text.lower()
            if logged_out:
                info["reason"] = "Cursor is not signed in. Run agent login, then reload this page."
            else:
                info["available"] = True
                info["reason"] = ""
        except (OSError, subprocess.TimeoutExpired) as exc:
            info["reason"] = "Could not ask the Cursor CLI: " + str(exc)
    with _status_lock:
        _status_cache = (time.time(), info)
    return info


def config() -> dict:
    has_key = bool(os.environ.get("ANTHROPIC_API_KEY"))
    return {
        "ok": True,
        "providers": {
            "claude": {
                "available": has_key,
                "label": "Claude API",
                "reason": "" if has_key else "Set ANTHROPIC_API_KEY to use Claude.",
            },
            "cursor": cursor_status(),
        },
    }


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
        "model": CURSOR_LABEL if provider == "cursor" else CLAUDE_MODEL,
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
        "--model", CURSOR_MODEL,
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
                raise UsageError(str(event.get("result") or event.get("error") or "Cursor returned an error."))
            final = event.get("result")
            if isinstance(final, str) and final:
                text = final
            raw = event.get("usage") if isinstance(event.get("usage"), dict) else {}
            usage["inputTokens"] = int(raw.get("inputTokens") or raw.get("input_tokens") or 0)
            usage["outputTokens"] = int(raw.get("outputTokens") or raw.get("output_tokens") or 0)
    if proc.returncode != 0 and not text:
        detail = (proc.stderr or "").strip() or f"Cursor CLI exited with {proc.returncode}."
        raise UsageError(detail[:400])
    if not text.strip():
        raise UsageError("Cursor returned an empty answer.")
    return text.strip(), usage


def run_claude(prompt: str) -> tuple[str, dict]:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise UsageError("Set ANTHROPIC_API_KEY to use Claude.")
    body = json.dumps({
        "model": CLAUDE_MODEL,
        "max_tokens": 1200,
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
