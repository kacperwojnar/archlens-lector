"""Local Lector server: choose whether lessons use the Claude plan or the Cursor plan.

Open the address this prints. In the page, Usage chooses the source.
Cursor always runs Grok 4.7, effort low, context 256k, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in. Sign-in starts from the page.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import chats
import live
import maps

ROOT = Path(__file__).resolve().parent
INDEX = ROOT / "index.html"
HOST = "127.0.0.1"
PORT = int(os.environ.get("LECTOR_PORT") or "7331")

CURSOR_MODEL = "grok-4.7[context=256k,effort=low,fast=false]"
CURSOR_LABEL = "Grok 4.7 · Low · 256k"
CLAUDE_STANDARD = os.environ.get("LECTOR_CLAUDE_STANDARD") or "claude-sonnet-5-5"
CLAUDE_BEST = os.environ.get("LECTOR_CLAUDE_BEST") or "claude-opus-5-5"
CLAUDE_QUICK = os.environ.get("LECTOR_CLAUDE_QUICK") or "claude-haiku-5-5"
# Dollars per million tokens, used only to estimate Claude API spend on this machine.
CLAUDE_RATES = {
    CLAUDE_QUICK: (0.10, 0.50),
    CLAUDE_STANDARD: (2.0, 10.0),
    CLAUDE_BEST: (4.0, 20.0),
}

USAGE_PATH = Path(os.environ.get("LECTOR_USAGE") or (Path.home() / ".lector" / "usage.json"))
_usage_lock = threading.Lock()
_status_lock = threading.Lock()
_status_cache: tuple[float, dict] | None = None
_claude_cache: tuple[float, dict] | None = None
_login_lock = threading.Lock()
_logins: dict[str, dict] = {}
URL_RE = re.compile(r"https://[^\s\"'<>]+")


def _first_file(paths: list[Path]) -> str | None:
    for path in paths:
        if path.is_file():
            return str(path)
    return None


def find_agent() -> str | None:
    override = os.environ.get("LECTOR_CURSOR_AGENT")
    if override:
        return override
    for name in ("agent", "cursor-agent"):
        found = shutil.which(name)
        if found:
            return found
    local = Path(os.environ.get("LOCALAPPDATA") or "") / "cursor-agent"
    home_bin = Path.home() / ".local" / "bin"
    return _first_file([
        local / "agent.cmd",
        local / "agent.exe",
        local / "cursor-agent.cmd",
        local / "cursor-agent.exe",
        home_bin / "agent",
        home_bin / "agent.exe",
        home_bin / "agent.cmd",
        home_bin / "cursor-agent",
        home_bin / "cursor-agent.exe",
    ])


def find_claude() -> str | None:
    override = os.environ.get("LECTOR_CLAUDE")
    if override:
        return override
    found = shutil.which("claude")
    if found:
        return found
    home_bin = Path.home() / ".local" / "bin"
    local = Path(os.environ.get("LOCALAPPDATA") or "")
    return _first_file([
        home_bin / "claude",
        home_bin / "claude.exe",
        home_bin / "claude.cmd",
        local / "claude" / "claude.exe",
    ])


def agent_argv(agent: str, args: list[str]) -> list[str]:
    lower = agent.lower()
    if lower.endswith((".cmd", ".bat")):
        return ["cmd", "/c", agent, *args]
    if lower.endswith(".ps1"):
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", agent, *args]
    if lower.endswith(".py"):
        return [os.environ.get("PYTHON") or "python", agent, *args]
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
                info["account"] = text.splitlines()[0][:160] if text else "signed in"
        except (OSError, subprocess.TimeoutExpired) as exc:
            info["reason"] = "Could not ask the Cursor CLI: " + str(exc)
    with _status_lock:
        _status_cache = (time.time(), info)
    return info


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
        "model": CURSOR_LABEL if provider == "cursor" else "Claude API",
    }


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
            text = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
            signed = proc.returncode == 0
            if signed:
                try:
                    payload = json.loads(proc.stdout or "")
                except json.JSONDecodeError:
                    payload = None
                if isinstance(payload, dict) and payload.get("loggedIn") is False:
                    signed = False
                if isinstance(payload, dict) and str(payload.get("authMethod") or "") == "none":
                    signed = False
            if signed:
                info["signedIn"] = True
                info["available"] = True
                info["via"] = "cli"
                info["reason"] = ""
                info["account"] = text.splitlines()[0][:160] if text else "signed in"
            elif has_key:
                info["available"] = True
                info["via"] = "api"
                info["reason"] = ""
            else:
                info["reason"] = "Claude is not signed in. Use Sign in to Claude."
        except (OSError, subprocess.TimeoutExpired) as exc:
            if has_key:
                info["available"] = True
                info["via"] = "api"
                info["reason"] = ""
            else:
                info["reason"] = "Could not ask Claude Code: " + str(exc)
    elif has_key:
        info["available"] = True
        info["via"] = "api"
        info["reason"] = ""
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
    cursor = cursor_status()
    claude = claude_status()
    return {
        "ok": True,
        "hasKey": claude["available"],
        "models": {"standard": CLAUDE_STANDARD, "best": CLAUDE_BEST, "quick": CLAUDE_QUICK},
        "providers": {
            "claude": claude,
            "cursor": cursor,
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
        _set_login(
            provider,
            state="failed",
            detail=(detail[-1] if detail else f"Sign-in exited with {code}.")[:240],
            needsCode=False,
        )


def start_login(provider: str) -> dict:
    if provider not in ("cursor", "claude"):
        raise GenerateError("Choose Claude or Cursor.")
    with _login_lock:
        current = _logins.get(provider) or {}
        if current.get("state") in ("installing", "waiting"):
            return dict(current)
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
                    _set_login(
                        provider,
                        state="failed",
                        detail=(detail[-1] if detail else "Install did not finish.")[:240],
                    )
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
        raise GenerateError("Paste the sign-in code.")
    with _login_lock:
        state = _logins.get(provider) or {}
        proc = state.get("proc")
    if not isinstance(proc, subprocess.Popen) or proc.stdin is None or proc.poll() is not None:
        raise GenerateError("No sign-in is waiting for a code.")
    try:
        proc.stdin.write(code + "\n")
        proc.stdin.flush()
    except OSError as exc:
        raise GenerateError("Could not send the sign-in code.") from exc
    _set_login(provider, detail="Code sent. Waiting for sign-in to finish.", needsCode=False)
    return login_view().get(provider) or {}


def text_of(message: object) -> str:
    if not isinstance(message, dict):
        return ""
    parts = []
    for block in message.get("content") or []:
        if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
            parts.append(block["text"])
    return "".join(parts)


def usage_of(event: dict) -> dict | None:
    raw = event.get("usage") if isinstance(event.get("usage"), dict) else event
    if not isinstance(raw, dict):
        return None
    if not any(k in raw for k in ("inputTokens", "outputTokens", "input_tokens", "output_tokens")):
        return None
    return {
        "inputTokens": int(raw.get("inputTokens") or raw.get("input_tokens") or 0),
        "outputTokens": int(raw.get("outputTokens") or raw.get("output_tokens") or 0),
    }


class GenerateError(Exception):
    pass


def run_cursor(prompt: str, write, cancelled: threading.Event) -> dict:
    status = cursor_status()
    if not status["available"]:
        raise GenerateError(status["reason"])
    agent = find_agent()
    if not agent:
        raise GenerateError(status["reason"])
    wrapped = (
        "Answer the Lector request below. Do not use tools. Do not read or change files. "
        "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
        "<<<LECTOR\n" + prompt + "\nLECTOR>>>"
    )
    work = tempfile.mkdtemp(prefix="lector-cursor-")
    args = [
        "-p",
        "--mode", "ask",
        "--trust",
        "--model", CURSOR_MODEL,
        "--output-format", "stream-json",
        "--stream-partial-output",
        "--workspace", work,
    ]
    try:
        proc = subprocess.Popen(
            agent_argv(agent, args),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=work,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
    except OSError as exc:
        shutil.rmtree(work, ignore_errors=True)
        raise GenerateError("Could not start the Cursor CLI: " + str(exc)) from exc

    assert proc.stdin and proc.stdout
    err_chunks: list[str] = []

    def drain_err() -> None:
        if proc.stderr:
            err_chunks.append(proc.stderr.read())

    threading.Thread(target=drain_err, daemon=True).start()

    def feed() -> None:
        try:
            proc.stdin.write(wrapped)
            proc.stdin.close()
        except OSError:
            pass

    threading.Thread(target=feed, daemon=True).start()

    text = ""
    usage = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0}
    saw_result = False
    try:
        for line in proc.stdout:
            if cancelled.is_set():
                proc.kill()
                raise GenerateError("Cancelled.")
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
            if kind == "assistant":
                # Partial stream: only deltas with a timestamp and no model_call_id are new text.
                if "timestamp_ms" in event and "model_call_id" not in event:
                    piece = text_of(event.get("message"))
                    if piece:
                        text += piece
                        write(piece)
                elif "timestamp_ms" not in event and "model_call_id" not in event and not text:
                    piece = text_of(event.get("message"))
                    if piece:
                        text += piece
                        write(piece)
            elif kind == "result":
                saw_result = True
                if event.get("is_error"):
                    raise GenerateError(str(event.get("result") or event.get("error") or "Cursor returned an error."))
                final = event.get("result")
                if isinstance(final, str) and final:
                    if not text:
                        text = final
                        write(final)
                    elif final.startswith(text) and final != text:
                        write(final[len(text):])
                        text = final
                    elif final != text:
                        text = final
                got = usage_of(event)
                if got:
                    usage.update(got)
        code = proc.wait(timeout=30)
    finally:
        if proc.poll() is None:
            proc.kill()
        shutil.rmtree(work, ignore_errors=True)

    if cancelled.is_set():
        raise GenerateError("Cancelled.")
    if code != 0 and not text:
        detail = "".join(err_chunks).strip() or f"Cursor CLI exited with {code}."
        raise GenerateError(detail[:400])
    if not text:
        raise GenerateError("Cursor returned an empty answer." if saw_result else "Cursor returned no answer.")
    return usage


def claude_model(tier: str) -> str:
    if tier == "best":
        return CLAUDE_BEST
    if tier == "quick":
        return CLAUDE_QUICK
    return CLAUDE_STANDARD


def run_claude_cli(prompt: str, tier: str, write, cancelled: threading.Event) -> dict:
    cli = find_claude()
    if not cli:
        raise GenerateError("Claude Code is not installed. Use Sign in to Claude.")
    wrapped = (
        "Answer the Lector request below. Do not use tools. Do not read or change files. "
        "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
        "<<<LECTOR\n" + prompt + "\nLECTOR>>>"
    )
    work = tempfile.mkdtemp(prefix="lector-claude-")
    args = [
        "-p",
        "--output-format", "stream-json",
        "--verbose",
        "--include-partial-messages",
        "--tools", "",
        "--disallowedTools", "mcp__*",
        "--permission-mode", "dontAsk",
        "--model", claude_model(tier),
    ]
    try:
        proc = subprocess.Popen(
            agent_argv(cli, args),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=work,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
    except OSError as exc:
        shutil.rmtree(work, ignore_errors=True)
        raise GenerateError("Could not start Claude Code: " + str(exc)) from exc

    assert proc.stdin and proc.stdout
    err_chunks: list[str] = []

    def drain_err() -> None:
        if proc.stderr:
            err_chunks.append(proc.stderr.read())

    threading.Thread(target=drain_err, daemon=True).start()

    def feed() -> None:
        try:
            proc.stdin.write(wrapped)
            proc.stdin.close()
        except OSError:
            pass

    threading.Thread(target=feed, daemon=True).start()

    text = ""
    usage = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0}
    try:
        for line in proc.stdout:
            if cancelled.is_set():
                proc.kill()
                raise GenerateError("Cancelled.")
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
            piece = ""
            if kind == "stream_event":
                inner = event.get("event") if isinstance(event.get("event"), dict) else {}
                delta = inner.get("delta") if isinstance(inner.get("delta"), dict) else {}
                if inner.get("type") == "content_block_delta" and isinstance(delta.get("text"), str):
                    piece = delta["text"]
            elif kind == "assistant" and not text:
                piece = text_of(event.get("message"))
            if piece:
                text += piece
                write(piece)
            elif kind == "result":
                if event.get("is_error"):
                    raise GenerateError(str(event.get("result") or event.get("error") or "Claude returned an error."))
                final = event.get("result")
                if isinstance(final, str) and final:
                    if not text:
                        text = final
                        write(final)
                    elif final.startswith(text) and final != text:
                        write(final[len(text):])
                        text = final
                    elif final != text and not text.startswith(final):
                        text = final
                raw = event.get("usage") if isinstance(event.get("usage"), dict) else {}
                usage["inputTokens"] = int(raw.get("inputTokens") or raw.get("input_tokens") or 0)
                usage["outputTokens"] = int(raw.get("outputTokens") or raw.get("output_tokens") or 0)
        code = proc.wait(timeout=30)
    finally:
        if proc.poll() is None:
            proc.kill()
        shutil.rmtree(work, ignore_errors=True)
    if cancelled.is_set():
        raise GenerateError("Cancelled.")
    if code != 0 and not text:
        detail = "".join(err_chunks).strip() or f"Claude Code exited with {code}."
        raise GenerateError(detail[:400])
    if not text:
        raise GenerateError("Claude returned an empty answer.")
    return usage


def run_claude(prompt: str, tier: str, write, cancelled: threading.Event) -> dict:
    status = claude_status()
    if status.get("signedIn"):
        return run_claude_cli(prompt, tier, write, cancelled)
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise GenerateError(status.get("reason") or "Claude is not signed in. Use Sign in to Claude.")
    model = claude_model(tier)
    body = json.dumps({
        "model": model,
        "max_tokens": 16000,
        "stream": True,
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
    usage = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0}
    text = ""
    try:
        with urllib.request.urlopen(req, timeout=300) as res:
            for raw in res:
                if cancelled.is_set():
                    raise GenerateError("Cancelled.")
                line = raw.decode("utf-8", "replace").strip()
                if not line.startswith("data:"):
                    continue
                payload = line[5:].strip()
                if not payload or payload == "[DONE]":
                    continue
                try:
                    event = json.loads(payload)
                except json.JSONDecodeError:
                    continue
                kind = event.get("type")
                if kind == "content_block_delta":
                    delta = event.get("delta") or {}
                    piece = delta.get("text") if isinstance(delta, dict) else ""
                    if piece:
                        text += piece
                        write(piece)
                elif kind == "message_start":
                    got = ((event.get("message") or {}).get("usage") or {})
                    usage["inputTokens"] = int(got.get("input_tokens") or 0)
                elif kind == "message_delta":
                    got = event.get("usage") or {}
                    if got.get("output_tokens") is not None:
                        usage["outputTokens"] = int(got.get("output_tokens") or 0)
                elif kind == "error":
                    err = event.get("error") or {}
                    raise GenerateError(str(err.get("message") or "Claude returned an error."))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:400]
        raise GenerateError(detail or f"Claude HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise GenerateError("Could not reach Claude: " + str(exc.reason)) from exc
    if not text:
        raise GenerateError("Claude returned an empty answer.")
    inp, out = CLAUDE_RATES.get(model, (0.0, 0.0))
    usage["cost"] = (usage["inputTokens"] * inp + usage["outputTokens"] * out) / 1_000_000
    return usage


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        return

    def send_bytes(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def send_json(self, code: int, obj: dict) -> None:
        self.send_bytes(code, json.dumps(obj).encode("utf-8"), "application/json; charset=utf-8")

    def send_live(self, source: str, chat_id: str) -> None:
        """Server-sent events until the page closes the stream."""
        self.close_connection = True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")
        self.end_headers()

        def send(event: str, data: dict) -> None:
            self.wfile.write(f"event: {event}\ndata: {json.dumps(data)}\n\n".encode("utf-8"))
            self.wfile.flush()

        try:
            live.stream(source, chat_id, send)
        except OSError:
            return

    def do_GET(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path in ("/", "/index.html"):
            self.send_bytes(200, INDEX.read_bytes(), "text/html; charset=utf-8")
            return
        if url.path == "/api/config":
            self.send_json(200, config())
            return
        if url.path == "/api/usage":
            provider = (parse_qs(url.query).get("provider") or ["cursor"])[0]
            if provider not in ("claude", "cursor"):
                provider = "cursor"
            self.send_json(200, usage_view(provider))
            return
        if url.path == "/api/login":
            clear_status()
            self.send_json(200, {"ok": True, "login": login_view(), "providers": config()["providers"]})
            return
        if url.path == "/api/live":
            query = parse_qs(url.query)
            self.send_live((query.get("source") or [""])[0], (query.get("id") or [""])[0])
            return
        if url.path == "/api/chats":
            self.send_json(200, {"ok": True, "chats": chats.list_chats()})
            return
        if url.path.startswith("/api/chats/"):
            parts = url.path.strip("/").split("/")
            if len(parts) == 4:
                chat = chats.read_chat(parts[2], parts[3])
                if chat:
                    chat["turns"] = chats.bare(chat["turns"])
                    self.send_json(200, {"ok": True, "chat": chat})
                    return
            self.send_json(404, {"error": "chat not found"})
            return
        if url.path in ("/api/map", "/api/map/touched"):
            query = parse_qs(url.query)
            source, chat_id = (query.get("source") or [""])[0], (query.get("id") or [""])[0]
            if url.path == "/api/map":
                self.send_json(200, maps.for_talk(source, chat_id, add_usage))
                return
            scope = {key: query[key][0] for key in ("scope", "base", "head", "pr") if query.get(key)}
            try:
                self.send_json(200, maps.touched(source, chat_id, query.get("turn") or [], scope, (query.get("words") or [""])[0][:4000]))
            except (ValueError, OSError, RuntimeError) as exc:
                self.send_json(400, {"error": str(exc)})
            return
        if url.path.startswith("/map/"):
            answer = maps.get(url.path, url.query)
            if answer:
                code, body, ctype = answer
                self.send_bytes(code, body, ctype + ("; charset=utf-8" if ctype.startswith(("text", "application/j")) else ""))
                return
        self.send_bytes(404, b"not found", "text/plain")

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path == "/api/login":
            size = int(self.headers.get("Content-Length") or 0)
            if size > 4000:
                self.send_json(413, {"error": "request too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
            except json.JSONDecodeError:
                self.send_json(400, {"error": "invalid JSON"})
                return
            provider = item.get("provider") if isinstance(item, dict) else ""
            try:
                if isinstance(item, dict) and isinstance(item.get("code"), str) and item.get("code").strip():
                    state = submit_login_code(str(provider), item["code"])
                else:
                    state = start_login(str(provider))
            except GenerateError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, "login": state})
            return
        if url.path == "/api/map/setup":
            if self.headers.get("Origin") and urlparse(self.headers["Origin"]).netloc != self.headers.get("Host"):
                self.send_json(403, {"error": "this request came from another page"})
                return
            self.send_json(200, {"ok": True, "setup": maps.install()})
            return
        if url.path.startswith("/map/"):
            answer = maps.post(self, url.path, url.query)
            if answer:
                self.send_bytes(*answer)
            return
        if url.path != "/api/generate":
            self.send_bytes(404, b"not found", "text/plain")
            return
        size = int(self.headers.get("Content-Length") or 0)
        if size > 2_000_000:
            self.send_json(413, {"error": "prompt too large"})
            return
        try:
            item = json.loads(self.rfile.read(size) or b"{}")
        except json.JSONDecodeError:
            self.send_json(400, {"error": "invalid JSON"})
            return
        prompt = item.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip():
            self.send_json(400, {"error": "empty prompt"})
            return
        provider = item.get("provider") if item.get("provider") in ("claude", "cursor") else "claude"
        tier = item.get("tier") if item.get("tier") in ("standard", "best", "quick") else "standard"
        cancelled = threading.Event()
        started = False

        def begin() -> None:
            nonlocal started
            if started:
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Connection", "close")
            self.end_headers()
            started = True

        def write(piece: str) -> None:
            begin()
            try:
                self.wfile.write(piece.encode("utf-8"))
                self.wfile.flush()
            except OSError:
                cancelled.set()
                raise GenerateError("Cancelled.")

        try:
            if provider == "cursor":
                usage = run_cursor(prompt, write, cancelled)
            else:
                usage = run_claude(prompt, tier, write, cancelled)
            usage["provider"] = provider
            if provider == "cursor":
                usage["model"] = CURSOR_LABEL
            add_usage(provider, usage)
            begin()
            tail = "\n@@USAGE " + json.dumps(usage) + "\n"
            self.wfile.write(tail.encode("utf-8"))
            self.wfile.flush()
        except GenerateError as exc:
            if cancelled.is_set():
                return
            if started:
                try:
                    self.wfile.write(("\n" + str(exc)).encode("utf-8"))
                    self.wfile.flush()
                except OSError:
                    pass
            else:
                self.send_json(502, {"error": str(exc)})
        except OSError:
            cancelled.set()


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    cursor = cursor_status()
    print(f"Lector: http://{HOST}:{PORT}", flush=True)
    print("Usage source is chosen in the page: Claude or Cursor.", flush=True)
    print("Cursor model: " + CURSOR_LABEL, flush=True)
    if cursor["available"]:
        print("Cursor: signed in.", flush=True)
    else:
        print("Cursor: " + cursor["reason"], flush=True)
    claude = claude_status()
    if claude.get("signedIn"):
        print("Claude: signed in.", flush=True)
    elif claude.get("via") == "api":
        print("Claude: API key is set.", flush=True)
    else:
        print("Claude: " + claude["reason"], flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)


if __name__ == "__main__":
    main()
