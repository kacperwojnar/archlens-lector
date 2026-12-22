"""Answer an archlens question with Claude or Cursor.

Cursor always runs Grok 4.7, effort low, context 256k, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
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
_claude_cache: tuple[float, dict] | None = None
_login_lock = threading.Lock()
_logins: dict[str, dict] = {}
URL_RE = re.compile(r"https://[^\s\"'<>]+")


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
    local = Path(os.environ.get("LOCALAPPDATA") or "") / "cursor-agent"
    home_bin = Path.home() / ".local" / "bin"
    for path in (
        local / "agent.cmd",
        local / "agent.exe",
        local / "cursor-agent.cmd",
        home_bin / "agent",
        home_bin / "agent.exe",
        home_bin / "agent.cmd",
        home_bin / "cursor-agent",
    ):
        if path.is_file():
            return str(path)
    return None


def find_claude() -> str | None:
    override = os.environ.get("ARCHLENS_CLAUDE") or os.environ.get("LECTOR_CLAUDE")
    if override:
        return override
    found = shutil.which("claude")
    if found:
        return found
    home_bin = Path.home() / ".local" / "bin"
    for path in (home_bin / "claude", home_bin / "claude.exe", home_bin / "claude.cmd"):
        if path.is_file():
            return str(path)
    return None


def agent_argv(agent: str, args: list[str]) -> list[str]:
    lower = agent.lower()
    if lower.endswith((".cmd", ".bat")):
        return ["cmd", "/c", agent, *args]
    if lower.endswith(".ps1"):
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", agent, *args]
    if lower.endswith(".py"):
        return [os.environ.get("PYTHON") or sys.executable, agent, *args]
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
        "installed": False,
        "reason": "Cursor is not installed. Use Sign in to Cursor.",
    }
    if agent:
        info["installed"] = True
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
                info["reason"] = "Cursor is not signed in. Use Sign in to Cursor."
            else:
                info["available"] = True
                info["reason"] = ""
        except (OSError, subprocess.TimeoutExpired) as exc:
            info["reason"] = "Could not ask the Cursor CLI: " + str(exc)
    with _status_lock:
        _status_cache = (time.time(), info)
    return info


def claude_status() -> dict:
    global _claude_cache
    now = time.time()
    with _status_lock:
        if _claude_cache and now - _claude_cache[0] < 15:
            return _claude_cache[1]
    cli = find_claude()
    has_key = bool(os.environ.get("ANTHROPIC_API_KEY"))
    info = {
        "available": False,
        "installed": bool(cli),
        "signedIn": False,
        "via": "",
        "label": "Claude",
        "reason": "Claude is not signed in. Use Sign in to Claude.",
    }
    if cli:
        try:
            proc = subprocess.run(
                agent_argv(cli, ["auth", "status"]),
                capture_output=True,
                text=True,
                timeout=20,
                encoding="utf-8",
                errors="replace",
            )
            signed = proc.returncode == 0
            if signed:
                try:
                    payload = json.loads(proc.stdout or "")
                except json.JSONDecodeError:
                    payload = None
                if isinstance(payload, dict) and (payload.get("loggedIn") is False or payload.get("authMethod") == "none"):
                    signed = False
            if signed:
                info.update(available=True, signedIn=True, via="cli", reason="")
            elif has_key:
                info.update(available=True, via="api", reason="")
        except (OSError, subprocess.TimeoutExpired) as exc:
            if has_key:
                info.update(available=True, via="api", reason="")
            else:
                info["reason"] = "Could not ask Claude Code: " + str(exc)
    elif has_key:
        info.update(available=True, via="api", reason="")
    elif not cli:
        info["reason"] = "Claude Code is not installed. Use Sign in to Claude."
    with _status_lock:
        _claude_cache = (time.time(), info)
    return info


def clear_status() -> None:
    global _status_cache, _claude_cache
    with _status_lock:
        _status_cache = None
        _claude_cache = None


def config() -> dict:
    return {
        "ok": True,
        "providers": {
            "claude": claude_status(),
            "cursor": cursor_status(),
        },
        "login": login_view(),
    }


def login_view() -> dict:
    with _login_lock:
        view = {}
        for name, state in _logins.items():
            view[name] = {key: state[key] for key in ("state", "url", "detail", "needsCode") if key in state}
        return view


def _install_command(provider: str) -> list[str]:
    if os.name == "nt":
        script = (
            "irm 'https://cursor.com/install?win32=true' | iex"
            if provider == "cursor"
            else "irm https://claude.ai/install.ps1 | iex"
        )
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script]
    script = (
        "curl https://cursor.com/install -fsS | bash"
        if provider == "cursor"
        else "curl -fsSL https://claude.ai/install.sh | bash"
    )
    return ["bash", "-lc", script]


def _login_command(provider: str) -> list[str] | None:
    if provider == "cursor":
        agent = find_agent()
        return agent_argv(agent, ["login"]) if agent else None
    cli = find_claude()
    return agent_argv(cli, ["auth", "login"]) if cli else None


def _set_login(provider: str, **fields) -> None:
    with _login_lock:
        state = _logins.setdefault(provider, {"state": "idle", "url": "", "detail": "", "needsCode": False})
        state.update(fields)


def _watch_login(provider: str, proc: subprocess.Popen) -> None:
    chunks: list[str] = []

    def drain(stream) -> None:
        if not stream:
            return
        while True:
            piece = stream.read(256)
            if not piece:
                break
            chunks.append(piece)
            text = "".join(chunks)
            urls = URL_RE.findall(text)
            if urls:
                _set_login(provider, url=urls[-1].rstrip(").,]}>"))
            if "paste code" in text.lower() or "paste the code" in text.lower():
                _set_login(provider, needsCode=True)

    threads = [
        threading.Thread(target=drain, args=(proc.stdout,), daemon=True),
        threading.Thread(target=drain, args=(proc.stderr,), daemon=True),
    ]
    for thread in threads:
        thread.start()
    code = proc.wait()
    for thread in threads:
        thread.join(timeout=2)
    clear_status()
    ready = cursor_status()["available"] if provider == "cursor" else claude_status().get("signedIn")
    if ready:
        _set_login(provider, state="done", detail="Signed in.", needsCode=False)
    else:
        detail = "".join(chunks).strip().splitlines()
        _set_login(provider, state="failed", detail=(detail[-1] if detail else f"Sign-in exited with {code}.")[:240], needsCode=False)


def start_login(provider: str) -> dict:
    if provider not in ("cursor", "claude"):
        raise UsageError("Choose Claude or Cursor.")
    with _login_lock:
        current = _logins.get(provider) or {}
        if current.get("state") in ("installing", "waiting"):
            return login_view().get(provider) or dict(current)
    _set_login(provider, state="installing", url="", detail="Preparing sign-in.", needsCode=False, proc=None)

    def run() -> None:
        try:
            if _login_command(provider) is None:
                _set_login(provider, state="installing", detail="Installing the command-line tool.")
                installed = subprocess.run(
                    _install_command(provider),
                    capture_output=True,
                    text=True,
                    timeout=240,
                    encoding="utf-8",
                    errors="replace",
                )
                clear_status()
                if _login_command(provider) is None:
                    detail = ((installed.stderr or "") + "\n" + (installed.stdout or "")).strip().splitlines()
                    _set_login(provider, state="failed", detail=(detail[-1] if detail else "Install did not finish.")[:240])
                    return
            command = _login_command(provider)
            if not command:
                _set_login(provider, state="failed", detail="The command-line tool is still missing.")
                return
            proc = subprocess.Popen(
                command,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            _set_login(provider, state="waiting", detail="Finish signing in in the browser.", proc=proc)
            _watch_login(provider, proc)
        except (OSError, subprocess.TimeoutExpired) as exc:
            _set_login(provider, state="failed", detail=str(exc)[:240])

    threading.Thread(target=run, daemon=True).start()
    return login_view().get(provider) or {"state": "installing"}


def submit_login_code(provider: str, code: str) -> dict:
    code = code.strip()
    if provider not in ("cursor", "claude") or not code or len(code) > 400 or "\n" in code:
        raise UsageError("Paste the sign-in code.")
    with _login_lock:
        state = _logins.get(provider) or {}
        proc = state.get("proc")
    if not isinstance(proc, subprocess.Popen) or proc.stdin is None or proc.poll() is not None:
        raise UsageError("No sign-in is waiting for a code.")
    try:
        proc.stdin.write(code + "\n")
        proc.stdin.flush()
    except OSError as exc:
        raise UsageError("Could not send the sign-in code.") from exc
    _set_login(provider, detail="Code sent. Waiting for sign-in to finish.", needsCode=False)
    return login_view().get(provider) or {}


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
        raise UsageError(detail[:400])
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
