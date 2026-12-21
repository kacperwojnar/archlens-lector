"""Local Lector server: choose whether lessons use the Claude API or the Cursor plan.

Open the address this prints. In the page, Usage chooses the source.
Cursor always runs Grok 4.7, effort low, context 256k, through the signed-in
Cursor CLI (`agent login`). Claude runs only when ANTHROPIC_API_KEY is set.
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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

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


def find_agent() -> str | None:
    override = os.environ.get("LECTOR_CURSOR_AGENT")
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


def config() -> dict:
    cursor = cursor_status()
    has_key = bool(os.environ.get("ANTHROPIC_API_KEY"))
    return {
        "ok": True,
        "hasKey": has_key,
        "models": {"standard": CLAUDE_STANDARD, "best": CLAUDE_BEST, "quick": CLAUDE_QUICK},
        "providers": {
            "claude": {
                "available": has_key,
                "label": "Claude API",
                "reason": "" if has_key else "Set ANTHROPIC_API_KEY to use Claude from this server. Inside Claude, Lector uses your Claude plan.",
            },
            "cursor": cursor,
        },
    }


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


def run_claude(prompt: str, tier: str, write, cancelled: threading.Event) -> dict:
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise GenerateError("The local server has no ANTHROPIC_API_KEY. Choose Cursor, or open Lector in Claude.")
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
        self.send_bytes(404, b"not found", "text/plain")

    def do_POST(self) -> None:  # noqa: N802
        url = urlparse(self.path)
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
    if os.environ.get("ANTHROPIC_API_KEY"):
        print("Claude: API key is set.", flush=True)
    else:
        print("Claude: no ANTHROPIC_API_KEY. Inside the Claude artifact, lessons still use the Claude plan.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)


if __name__ == "__main__":
    main()
