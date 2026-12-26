"""Local Lector server: choose whether lessons use the Claude plan or the Cursor plan.

Open the address this prints. In the page, Usage chooses the source.
Cursor runs Grok 4.7, effort low, context 256k, or the nearest model that it offers, through the signed-in
Cursor CLI. Claude uses the signed-in Claude Code CLI, or ANTHROPIC_API_KEY
when that key is set and Claude Code is not signed in. Sign-in starts from the page.
"""
from __future__ import annotations

import contextlib
import http.client
import json
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import date
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import around
import chats
import cloud
import days
import every
import exports
import find
import known
import live
import maps
import packs
import seek
import shared
import trees
import version
from hosts import OwnNames, Server
from signin import (NAMES, agent_argv, cause, claude_status, cursor_label, cursor_model, cursor_status, find_agent, find_claude, lean,
                    login_view, other_model, providers, refused, sign_in_state, start_login, stop, submit_login_code, searches, web_tools)

ROOT = Path(__file__).resolve().parent
INDEX = ROOT / "index.html"
NEXT = ROOT / "web" / "dist" / "index.html"  # the page that is being written anew in lector/web, beside the old one until it can do all of it
HOST = "127.0.0.1"
PORT = int(os.environ.get("LECTOR_PORT") or "7331")

CLAUDE_STANDARD = os.environ.get("LECTOR_CLAUDE_STANDARD") or "claude-sonnet-5-6"
CLAUDE_BEST = os.environ.get("LECTOR_CLAUDE_BEST") or "claude-opus-5-6"
CLAUDE_QUICK = os.environ.get("LECTOR_CLAUDE_QUICK") or "claude-haiku-5-5"
# Dollars per million tokens, used only to estimate Claude API spend on this machine.
CLAUDE_RATES = {
    CLAUDE_QUICK: (0.10, 0.50),
    CLAUDE_STANDARD: (2.0, 10.0),
    CLAUDE_BEST: (4.0, 20.0),
}

EXPORT_MAX = 4_000_000_000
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
    """An answer that did not come. It says why in one sentence; passing: the same question may work a moment later."""

    def __init__(self, said: object, name: str = "Claude"):
        text, self.passing = cause(said, name)
        self.said = said
        super().__init__(text)


# How long a program may say nothing at all. While it thinks it reports about once a second, so a longer silence is a hang.
RETRY_AFTER = float(os.environ.get("LECTOR_RETRY_AFTER") or 1.5)  # seconds before the one more try after a passing failure
SILENCE = float(os.environ.get("LECTOR_SILENCE") or 120)
AT_ONCE = ("\n\nA person is waiting in front of the screen and sees nothing until your first characters arrive. Begin with the first line "
           "of the output right away. A quick good answer beats a perfect late one.")


class Quiet:
    """Ends a program that has stopped answering. heard() after each line it says."""

    def __init__(self, proc: subprocess.Popen) -> None:
        self.proc, self.at, self.hung = proc, time.monotonic(), False
        threading.Thread(target=self._watch, daemon=True).start()

    def heard(self) -> None:
        self.at = time.monotonic()

    def _watch(self) -> None:
        while self.proc.poll() is None:
            if time.monotonic() - self.at > SILENCE:
                self.hung = True
                stop(self.proc)
                return
            time.sleep(min(1.0, SILENCE / 4))


def no_tell(stage: str, **more: object) -> None:
    """Nobody waits for the stages."""


def run_cursor(prompt: str, write, cancelled: threading.Event, tell=no_tell, eyes: seek.Look | None = None) -> dict:
    if eyes:  # our tools cannot be handed to Cursor, so it asks for a look in its answer
        return seek.rounds(eyes, prompt, lambda asked, to: run_cursor(asked, to, cancelled, tell), write, tell)
    model = cursor_model()
    try:
        return _run_cursor(model, prompt, write, cancelled, tell)
    except GenerateError as exc:
        if not other_model(exc.said, model):
            raise
    return _run_cursor(cursor_model(), prompt, write, cancelled, tell)


def _run_cursor(model: str, prompt: str, write, cancelled: threading.Event, tell) -> dict:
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
        "--model", model,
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

    drain = threading.Thread(target=drain_err, daemon=True)
    drain.start()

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
    quiet = Quiet(proc)
    try:
        tell("start")
        for line in proc.stdout:
            quiet.heard()
            if cancelled.is_set():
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
            if not text and kind not in ("assistant", "result"):
                tell("think")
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
                    raise GenerateError(str(event.get("result") or event.get("error") or "Cursor returned an error."), "Cursor")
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
        drain.join(timeout=5)  # the program may end before its last words, which say why, have been read
    finally:
        stop(proc)
        shutil.rmtree(work, ignore_errors=True)

    if cancelled.is_set():
        raise GenerateError("Cancelled.")
    if quiet.hung:
        raise GenerateError(f"Cursor has said nothing for {SILENCE:.0f} seconds, so Lector stopped it. Try again.")
    if code != 0 and not text:
        detail = "".join(err_chunks).strip() or f"Cursor CLI exited with {code}."
        raise GenerateError(detail, "Cursor")
    if not text:
        raise GenerateError("Cursor returned an empty answer." if saw_result else "Cursor returned no answer.")
    return usage


def claude_model(tier: str) -> str:
    """"clear" is the best model without long thinking first: somebody waits for the first picture."""
    if tier in ("best", "clear"):
        return CLAUDE_BEST
    if tier == "quick":
        return CLAUDE_QUICK
    return CLAUDE_STANDARD


def run_claude_cli(prompt: str, tier: str, write, cancelled: threading.Event, tell=no_tell, web: bool = False, eyes: seek.Look | None = None) -> dict:
    cli = find_claude()
    if not cli:
        raise GenerateError("Claude Code is not installed. Use Sign in to Claude.")
    wrapped = (
        "Answer the Lector request below. " + ("Look things up with the tools that you have, as the request says. " if eyes else "You may search the web, and use no other tool. Do not read or change files. " if web else "Do not use tools. Do not read or change files. ") +
        "Do not run commands. Reply with only the answer the request asks for, with no preamble.\n\n"
        "<<<LECTOR\n" + prompt + "\nLECTOR>>>" + (seek.ONLY if eyes else "" if web else AT_ONCE)
    )
    work = tempfile.mkdtemp(prefix="lector-claude-")
    args = [
        "-p",
        "--output-format", "stream-json",
        "--verbose",
        "--include-partial-messages",
        *(seek.options(f"http://127.0.0.1:{PORT}/look/{eyes.token}", work, web) if eyes else [*web_tools(web), "--disallowedTools", "mcp__*"]),
        "--permission-mode", "dontAsk",
        "--model", claude_model(tier),
        *lean("medium" if tier == "best" else "low", bool(eyes)),
    ]
    env = {name: value for name, value in os.environ.items() if name != "CLAUDE_CODE_EFFORT_LEVEL"}  # it would win over --effort
    env = seek.around_proxy(env) if eyes else env
    try:
        proc = subprocess.Popen(
            agent_argv(cli, args),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=work,
            env=env,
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

    drain = threading.Thread(target=drain_err, daemon=True)
    drain.start()

    def feed() -> None:
        try:
            proc.stdin.write(wrapped)
            proc.stdin.close()
        except OSError:
            pass

    threading.Thread(target=feed, daemon=True).start()

    text, spoken = "", False
    usage = {"inputTokens": 0, "outputTokens": 0, "cost": 0.0}
    quiet = Quiet(proc)
    try:
        tell("start")
        for line in proc.stdout:
            quiet.heard()
            if cancelled.is_set():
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
            if (web or eyes) and kind == "assistant":
                for stage, query in [("search", query) for query in searches(event)] + [("look", what) for what in seek.looks_in(event)]:
                    if spoken:  # what it says before it looks something up is no part of the answer; from the first word on the page reads only this line
                        write("\n@@ANEW " + json.dumps({"on": stage, "q": query}) + "\n")
                    else:
                        tell(stage, q=query)
                    text = ""
            if not spoken and kind == "system" and event.get("subtype") == "api_retry":
                tell("retry", turn=int(event.get("attempt") or 0), why=str(event.get("error") or "")[:80])
            if kind == "stream_event":
                inner = event.get("event") if isinstance(event.get("event"), dict) else {}
                delta = inner.get("delta") if isinstance(inner.get("delta"), dict) else {}
                if inner.get("type") == "content_block_delta" and isinstance(delta.get("text"), str):
                    piece = delta["text"]
            elif kind == "assistant" and not text:
                piece = text_of(event.get("message"))
            if piece:
                text += piece
                spoken = True
                write(piece)
            elif kind in ("system", "stream_event"):
                if not spoken and event.get("subtype") != "api_retry":
                    tell("think")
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
        stop(proc)
        shutil.rmtree(work, ignore_errors=True)
    if cancelled.is_set():
        raise GenerateError("Cancelled.")
    if quiet.hung:
        raise GenerateError(f"Claude has said nothing for {SILENCE:.0f} seconds, so Lector stopped it. Try again.")
    if code != 0 and not text:
        drain.join(2)
        if refused("".join(err_chunks)):
            return run_claude_cli(prompt, tier, write, cancelled, tell, web, eyes)
        detail = "".join(err_chunks).strip() or f"Claude Code exited with {code}."
        raise GenerateError(detail)
    if not text:
        raise GenerateError("Claude returned an empty answer.")
    return usage


def run_claude(prompt: str, tier: str, write, cancelled: threading.Event, tell=no_tell, web: bool = False, eyes: seek.Look | None = None) -> dict:
    status = claude_status()
    if status.get("signedIn"):
        return run_claude_cli(prompt, tier, write, cancelled, tell, web, eyes)
    if eyes:
        return seek.rounds(eyes, prompt, lambda asked, to: run_claude(asked, tier, to, cancelled, tell), write, tell)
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


class Handler(OwnNames, BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    names_from = "LECTOR_HOSTS"

    def friend(self) -> bool:  # the add-on for the browser brings conversations, and may do nothing else
        return self.command == "POST" and self.path == "/api/claude/sync" and self.headers.get("Origin") == cloud.origin()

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

    def send_events(self, stream) -> None:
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
            stream(send)
        except OSError:
            return

    def take_export(self, name: str) -> None:
        """A file with all conversations from Claude, as the page sends it. It is not kept, only what is in it."""
        self.close_connection = True
        left = int(self.headers.get("Content-Length") or 0)
        if not 0 < left <= EXPORT_MAX:
            self.send_json(413 if left else 400, {"error": "other"})
            return
        name = name.replace("\\", "/").rsplit("/", 1)[-1][:200]
        with tempfile.TemporaryDirectory(prefix="lector-export-") as folder:
            path = Path(folder) / ("export" + (Path(name).suffix.lower() if name.lower().endswith((".zip", ".json", ".jsonl")) else ".zip"))
            with path.open("wb") as file:
                while left > 0:
                    piece = self.rfile.read(min(left, 1 << 20))
                    if not piece:
                        return
                    file.write(piece)
                    left -= len(piece)
            try:
                self.send_json(200, {"ok": True, **exports.take(path, name)})
            except exports.NotAnExport as exc:
                self.send_json(400, {"error": str(exc)})

    def do_GET(self) -> None:  # noqa: N802
        url = urlparse(self.path)
        if url.path in ("/", "/index.html"):
            self.send_bytes(200, INDEX.read_bytes(), "text/html; charset=utf-8")
            return
        if url.path == "/next":
            self.send_bytes(200, NEXT.read_bytes(), "text/html; charset=utf-8")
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
            self.send_json(200, sign_in_state())
            return
        if url.path == "/api/settings":  # the ones archlens keeps to as well
            self.send_json(200, {"ok": True, "settings": shared.load()})
            return
        if url.path == "/api/version":
            self.send_json(200, version.view("lector"))
            return
        if url.path == "/api/live":
            query = parse_qs(url.query)
            source, chat_id = (query.get("source") or [""])[0], (query.get("id") or [""])[0]
            self.send_events(lambda send: live.stream(source, chat_id, send, near="far" not in query))
            return
        if url.path == "/api/packs":  # archlens asks this to learn whether Lector is open
            self.send_json(200, {"ok": True, "lector": True, "pages": packs.pages()})
            return
        if url.path == "/api/packs/live":
            self.send_events(packs.stream)
            return
        if url.path == "/api/chats":
            self.send_json(200, {"ok": True, "chats": chats.list_chats()})
            return
        if url.path == "/api/find":  # what was said, in all conversations
            self.send_json(200, {"ok": True, **find.search((parse_qs(url.query).get("q") or [""])[0][:200])})
            return
        if url.path in ("/api/days", "/api/day", "/api/day/text"):  # what was worked on each day, in all conversations
            query = parse_qs(url.query)
            skip = tuple(name for name in (query.get("skip") or [""])[0].split(",") if name)
            try:
                if url.path == "/api/days":
                    said = days.history(skip)
                else:
                    said = (days.one if url.path == "/api/day" else days.material)((query.get("on") or [""])[0], skip)
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, **said})
            return
        if url.path in ("/api/trees", "/api/tree"):  # everything that was explained
            try:
                said = trees.listed() if url.path == "/api/trees" else {"tree": trees.load((parse_qs(url.query).get("id") or [""])[0])}
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, **said})
            return
        if url.path == "/api/chat-sources":  # how many conversations come from where, and what could not be read
            self.send_json(200, {"ok": True, "sources": chats.report()})
            return
        if url.path == "/api/claude/cloud":  # what the add-on for the browser has brought and what it is doing
            self.send_json(200, {"ok": True, "cloud": cloud.view()})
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
        if url.path == "/api/projects":  # what can be asked about without a conversation
            self.send_json(200, {"projects": [{key: one[key] for key in ("key", "name", "updated")} for one in known.projects()]})
            return
        if url.path == "/api/guess":  # which of them a question speaks of, when it does not say so
            self.send_json(200, {"key": known.guess((parse_qs(url.query).get("q") or [""])[0])})
            return
        if url.path in ("/api/map", "/api/map/touched", "/api/changed", "/api/around", "/api/every", "/api/brief"):
            query = parse_qs(url.query)
            source, chat_id = (query.get("source") or [""])[0], (query.get("id") or [""])[0]
            if url.path == "/api/map":
                self.send_json(200, maps.for_talk(source, chat_id, add_usage))
                return
            if url.path == "/api/brief":
                self.send_json(200, known.about(source, chat_id, (query.get("words") or [""])[0][:4000], 7_000 if query.get("short") else 26_000))
                return
            if url.path == "/api/changed":
                self.send_json(200, maps.changed(source, chat_id, query.get("turn") or []))
                return
            if url.path == "/api/around":
                self.send_json(200, around.around(source, chat_id, query.get("turn") or [], (query.get("words") or [""])[0][:4000]))
                return
            if url.path == "/api/every":
                self.send_json(200, every.every(source, chat_id, query.get("turn") or [], (query.get("words") or [""])[0][:4000]))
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
        if url.path.startswith("/look/"):  # a model that answers a question looks something up
            try:
                code, said = seek.mcp(url.path[6:], json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 200_000)) or b"{}"))
            except ValueError:
                code, said = 400, {"error": "invalid JSON"}
            self.send_json(code, said) if said is not None else self.send_bytes(code, b"", "application/json")
            return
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
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, "login": state})
            return
        if url.path in ("/api/packs/take", "/api/packs/back"):
            try:
                name = str(json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 4000)) or b"{}").get("id") or "")
                done = packs.take(name) if url.path.endswith("take") else packs.put_back(name)
            except (ValueError, AttributeError):
                self.send_json(400, {"error": "which pack?"})
                return
            self.send_json(200 if done else 404, {"ok": bool(done), "pack": done if isinstance(done, dict) else None})
            return
        if url.path == "/api/settings":
            try:
                now = shared.save(json.loads(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 4000)) or b"{}"))
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True, "settings": now})
            return
        if url.path == "/api/day":  # the map that was made of a day; without one the day is forgotten
            size = int(self.headers.get("Content-Length") or 0)
            if size > days.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict) or "map" not in item:
                    raise ValueError("which map?")
                days.save(str(item.get("day") or ""), item["map"])
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/tree":  # what was explained; without a tree it is forgotten
            size = int(self.headers.get("Content-Length") or 0)
            if size > trees.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict) or "tree" not in item:
                    raise ValueError("which tree?")
                trees.save(item.get("id"), item["tree"])
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/map/setup":
            self.send_json(200, {"ok": True, "setup": maps.install()})
            return
        if url.path == "/api/update":
            try:
                version.update()
            except (ValueError, OSError) as exc:
                self.send_json(400, {"error": str(exc)})
                return
            self.send_json(200, {"ok": True})
            return
        if url.path == "/api/claude/sync":
            size = int(self.headers.get("Content-Length") or 0)
            if size > cloud.LARGEST:
                self.close_connection = True
                self.send_json(413, {"error": "too large"})
                return
            try:
                item = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(item, dict):
                    raise ValueError("not a message")
                self.send_json(200, cloud.take(item))
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
            return
        if url.path == "/api/claude/addon":  # shows the folder with the add-on, to be chosen in the browser
            self.send_json(200, {"ok": True, "shown": cloud.show()})
            return
        if url.path == "/api/claude/export":
            self.take_export((parse_qs(url.query).get("name") or [""])[0])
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
        tier = item.get("tier") if item.get("tier") in ("standard", "best", "quick", "clear") else "standard"
        at = item.get("look") if isinstance(item.get("look"), dict) else None  # the conversation whose project may be read for this answer
        eyes = known.look(str(at.get("source") or ""), str(at.get("id") or "")) if at else None
        if at and not eyes:
            prompt = seek.without(prompt)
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

        spoke = False

        def write(piece: str) -> None:
            nonlocal spoke
            begin()
            spoke = spoke or not piece.startswith("@@WAIT ")
            try:
                self.wfile.write(piece.encode("utf-8"))
                self.wfile.flush()
            except OSError:
                cancelled.set()
                raise GenerateError("Cancelled.")

        told = ("", 0.0)

        def tell(stage: str, **more: object) -> None:
            """What happens before the first word, about once a second. It also shows whether the page still waits."""
            nonlocal told
            if stage != told[0] or stage in ("search", "look") or time.monotonic() - told[1] > 1:
                told = (stage, time.monotonic())
                write("@@WAIT " + json.dumps({"on": stage, **more}) + "\n")

        try:
            def ask() -> dict:
                return run_cursor(prompt, write, cancelled, tell, eyes) if provider == "cursor" else run_claude(prompt, tier, write, cancelled, tell, item.get("web") is True, eyes)

            with eyes or contextlib.nullcontext():
                try:
                    usage = ask()
                except GenerateError as exc:
                    if not exc.passing or spoke or cancelled.wait(RETRY_AFTER):
                        raise
                    tell("retry", turn=1, why=str(exc)[:80])  # the program or the way to it stumbled before the first word
                    usage = ask()
            if eyes and eyes.seen:
                usage["read"] = eyes.seen[:20]
            usage["provider"] = provider
            if provider == "cursor":
                usage["model"] = cursor_label()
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
                    self.wfile.write(("\n@@ERROR " + json.dumps({"error": str(exc)}) + "\n").encode("utf-8"))
                    self.wfile.flush()
                except OSError:
                    pass
            else:
                self.send_json(502, {"error": str(exc)})
        except OSError:
            cancelled.set()


def on_port(port: int) -> str | None:
    """Which app answers on the port: its name, "" when it does not say, None when nobody listens."""
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(f"http://{HOST}:{port}/api/version", timeout=3) as r:
            return str(json.loads(r.read(100_000)).get("app") or "")
    except urllib.error.HTTPError:
        return ""
    except (OSError, ValueError, AttributeError, http.client.HTTPException):
        pass
    try:
        with socket.create_connection((HOST, port), timeout=1):
            return ""
    except OSError:
        return None


def main() -> None:
    who = on_port(PORT)  # archlens may have started Lector already
    if who == "lector":
        print(f"Lector is already running: http://{HOST}:{PORT}", flush=True)
        return
    try:
        if who is not None:
            raise OSError("something else answers there")
        server = Server((HOST, PORT), Handler)
    except OSError as exc:
        raise SystemExit(f"Lector: port {PORT} is taken, so nothing was started ({exc}).\n"
                         f"An older Lector may still run there: close it, or run start.py, which replaces it. To use another port, set LECTOR_PORT to {PORT + 1}.") from None
    print(f"Lector: http://{HOST}:{PORT}", flush=True)
    print("Usage source is chosen in the page: Claude or Cursor.", flush=True)
    print("Cursor model: " + cursor_label(), flush=True)

    def tell() -> None:  # the page is served meanwhile: these programs can take seconds to start
        for name, ready in providers().items():
            print(f"{NAMES[name]}: " + (ready["reason"] or ("API key is set." if ready.get("via") == "api" else "signed in.")), flush=True)

    threading.Thread(target=tell, daemon=True).start()
    exports.watch()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)


if __name__ == "__main__":
    main()
