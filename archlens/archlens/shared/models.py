"""The one place that asks a model: Claude Code, the Cursor CLI, or the Anthropic API with a key.

A program is started for one answer in an empty folder, gets the question on its standard input and says its answer line by line.
What differs between those who ask is said when they ask: whether the answer is wanted while it is written, how long it may take
or be silent, what the model may look up, and how much it thinks. What must not differ stands here once: Claude Code runs without the
person's own settings, hooks and plugins, an older program is asked again without the option it does not know, a model that Cursor
does not have is replaced by the nearest one, and a program that is given up is ended with everything it started.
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
from collections.abc import Callable
from dataclasses import dataclass, field

from . import seek, signin

API = "https://api.anthropic.com/v1/messages"
NAMES = {"lector": "Lector", "archlens": "archlens"}
PICTURES, PICTURE = 3, 2_000_000  # how many pictures may go with a question, and the letters of one in base64


class ModelError(Exception):
    """An answer that did not come. It says why in one sentence; passing: the same question may work a moment later."""

    def __init__(self, said: object, name: str = "Claude"):
        text, self.passing = signin.cause(said, name)
        self.said = said
        super().__init__(text)


@dataclass
class Limits:
    """Seconds; 0 is no limit. A program that goes over one of them is ended."""
    whole: float = 0    # for the whole answer
    silence: float = 0  # without a single line. While it thinks a program reports about once a second, so a longer silence is a hang
    first: float = 0    # until the model begins: before that the program may wait for tools that never come
    late: str = "timed out"  # what is said when the whole answer took too long


@dataclass
class Ended:
    """How a program ended. why: the limit that ended it, "cancelled", or nothing. last: its line with the result."""
    code: int = 0
    why: str = ""
    errors: str = ""
    lines: int = 0
    last: dict = field(default_factory=dict)

    @property
    def failed(self) -> str:
        return str(self.last.get("result") or self.last.get("error") or "The model returned an error.") if self.last.get("is_error") else ""

    @property
    def answer(self) -> str:
        said = self.last.get("result")
        return said if isinstance(said, str) and not self.last.get("is_error") else ""


def used(usage: object) -> dict:
    """Tokens, under whichever of the two names a program gives them."""
    raw = usage if isinstance(usage, dict) else {}
    return {"inputTokens": int(raw.get("inputTokens") or raw.get("input_tokens") or 0), "outputTokens": int(raw.get("outputTokens") or raw.get("output_tokens") or 0)}


def pictures(item: object) -> list[str]:
    """The pictures that a page sends with its question: JPEG or PNG in base64. Whatever is none is left out."""
    return [x for x in item if isinstance(x, str) and len(x) <= PICTURE and x.startswith(("/9j/", "iVBOR")) and re.fullmatch(r"[A-Za-z0-9+/]+={0,2}", x)][:PICTURES] if isinstance(item, list) else []


def content(prompt: str, shown: list[str]) -> list[dict]:
    """A question with its pictures before it, in the form of the API. Claude Code takes the same one."""
    kinds = {"/": "image/jpeg", "i": "image/png"}
    return [*({"type": "image", "source": {"type": "base64", "media_type": kinds[x[0]], "data": x}} for x in shown), {"type": "text", "text": prompt}]


def text_of(message: object) -> str:
    content = message.get("content") if isinstance(message, dict) else None
    return "".join(block["text"] for block in content or [] if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str)) if isinstance(content, list) else ""


def _nothing(*_: object, **__: object) -> None:
    """Nobody listens to this."""


# ---------- a program that answers ----------
class _Guard:
    """Ends the program when it breaks a limit or when nobody waits for it any more, also while it is silent."""

    def __init__(self, proc: subprocess.Popen, limits: Limits, cancelled: threading.Event | None) -> None:
        self.proc, self.limits, self.cancelled = proc, limits, cancelled
        self.begun = self.heard = time.monotonic()
        self.waits, self.why, self.done = True, "", threading.Event()
        threading.Thread(target=self._watch, daemon=True).start()

    def broken(self) -> str:
        now, limits = time.monotonic(), self.limits
        if self.cancelled is not None and self.cancelled.is_set():
            return "cancelled"
        if limits.whole and now - self.begun > limits.whole:
            return "whole"
        if limits.silence and now - self.heard > limits.silence:
            return "silence"
        return "first" if limits.first and self.waits and now - self.begun > limits.first else ""

    def _watch(self) -> None:
        shortest = min([limit for limit in (self.limits.whole, self.limits.silence, self.limits.first) if limit], default=4)
        while not self.done.wait(min(1.0, shortest / 4)):
            why = self.broken()
            if why:
                self.why = why
                signin.stop(self.proc)
                return


def run(program: str, name: str, app: str, arguments: Callable[[str], list[str]], prompt: str, hear: Callable[[dict], None], limits: Limits | None = None,
        cancelled: threading.Event | None = None, env: dict | None = None, started: Callable[[], None] = _nothing) -> Ended:
    """Starts a program in an empty folder, gives it the question and hears every line of what it says. arguments(folder): its options.
    hear may raise: the program is then ended, and the folder goes either way."""
    work = tempfile.mkdtemp(prefix=f"{app}-{name.split()[0].lower()}-")
    ended, errors = Ended(), []
    try:
        try:
            proc = subprocess.Popen(signin.agent_argv(program, arguments(work)), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=work, env=env,
                                    text=True, encoding="utf-8", errors="replace")
        except OSError as exc:
            raise ModelError(f"Could not start {name}: {exc}") from exc

        def feed() -> None:
            try:
                proc.stdin.write(prompt)
                proc.stdin.close()
            except OSError:
                pass

        ear = threading.Thread(target=lambda: errors.append(proc.stderr.read()), daemon=True)
        ear.start()
        threading.Thread(target=feed, daemon=True).start()
        guard = _Guard(proc, limits or Limits(), cancelled)
        try:
            started()
            for line in proc.stdout:
                guard.heard = time.monotonic()
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if not isinstance(event, dict):
                    continue
                guard.waits = guard.waits and event.get("type") not in ("stream_event", "result")
                if cancelled is not None and cancelled.is_set():
                    break
                ended.lines += 1
                if event.get("type") == "result":
                    ended.last = event
                hear(event)
            else:
                try:
                    proc.wait(timeout=30)
                except subprocess.TimeoutExpired:
                    pass  # it has said everything and does not go
        finally:
            guard.done.set()
            signin.stop(proc)
        ended.code = proc.wait(timeout=30)
        ear.join(timeout=5)  # the program may end before its last words, which say why, have been read
    finally:
        shutil.rmtree(work, ignore_errors=True)
    ended.errors = "".join(errors).strip()
    ended.why = "cancelled" if cancelled is not None and cancelled.is_set() else guard.why
    return ended


def _over(ended: Ended, name: str, app: str, limits: Limits) -> None:
    """Raises when somebody or a limit ended the program."""
    if ended.why == "cancelled":
        raise ModelError("Cancelled.")
    if ended.why == "silence":
        raise ModelError(f"{name} has said nothing for {limits.silence:.0f} seconds, so {NAMES.get(app, app)} stopped it. Try again.")
    if ended.why and not ended.answer:  # what stands there breaks off in the middle and must not look finished
        raise ModelError(limits.late)


# ---------- Claude Code ----------
def claude_events(prompt: str, model: str, app: str, hear: Callable[[dict], None], *, effort: str = "low", web: bool = False, tools: Callable[[str], list[str]] | None = None, partial: bool = True,
                  limits: Limits | None = None, cancelled: threading.Event | None = None, started: Callable[[], None] = _nothing, shown: list[str] | None = None) -> Ended:
    """Every line that Claude Code says while it answers. tools(folder): the options that hand it tools of ours; without them it has none, or with web the search of the web.
    shown: pictures that it sees with the question."""
    program = signin.find_claude()
    if not program:
        raise ModelError("Claude Code is not installed. Use Sign in to Claude.")

    def arguments(work: str) -> list[str]:
        return ["-p", *(["--input-format", "stream-json"] if shown else []), "--output-format", "stream-json", "--verbose", *(["--include-partial-messages"] if partial else []),
                *(tools(work) if tools else [*signin.web_tools(web), "--disallowedTools", "mcp__*"]),
                "--permission-mode", "dontAsk", "--model", model, *signin.lean(effort, bool(tools))]

    env = {name: value for name, value in os.environ.items() if name != "CLAUDE_CODE_EFFORT_LEVEL"}  # it would win over --effort
    env = seek.around_proxy(env) if tools else env
    if shown:
        prompt = json.dumps({"type": "user", "message": {"role": "user", "content": content(prompt, shown)}}) + "\n"
    while True:
        ended = run(program, "Claude Code", app, arguments, prompt, hear, limits, cancelled, env, started)
        if not (ended.code and not ended.lines and not ended.why and signin.refused(ended.errors)):  # refused() names each option once, so this comes to an end
            return ended


def claude(prompt: str, model: str, app: str, write: Callable[[str], None] = _nothing, tell: Callable[..., None] = _nothing, looked: Callable[[str, str, bool], None] = _nothing, *, effort: str = "low",
           web: bool = False, tools: Callable[[str], list[str]] | None = None, partial: bool = True, limits: Limits | None = None, cancelled: threading.Event | None = None,
           shown: list[str] | None = None) -> tuple[str, dict]:
    """The answer of Claude Code and what it used. write(piece): each new piece of the answer. tell(stage): what happens before the first word.
    looked("search" or "look", what, whether it had spoken): what it said before that is no part of the answer."""
    text, spoken = "", False
    limits = limits or Limits()

    def say(piece: str) -> None:
        nonlocal text, spoken
        text += piece
        spoken = True
        write(piece)

    def hear(event: dict) -> None:
        nonlocal text
        kind = event.get("type")
        if kind == "assistant":
            looks = [("search", query) for query in signin.searches(event)] + [("look", what) for what in seek.looks_in(event)] if web or tools else []
            for what, about in looks:
                looked(what, about, spoken)
                text = ""
            whole = "" if looks or text else text_of(event.get("message"))
            if whole:
                say(whole)
        elif kind == "stream_event":
            inner = event.get("event") if isinstance(event.get("event"), dict) else {}
            delta = inner.get("delta") if isinstance(inner.get("delta"), dict) else {}
            if inner.get("type") == "content_block_delta" and isinstance(delta.get("text"), str) and delta["text"]:
                say(delta["text"])
            elif not spoken:
                tell("think")
        elif kind == "system" and not spoken:
            if event.get("subtype") == "api_retry":
                tell("retry", turn=int(event.get("attempt") or 0), why=str(event.get("error") or "")[:80])
            else:
                tell("think")
        elif kind == "result":
            if event.get("is_error"):
                raise ModelError(str(event.get("result") or event.get("error") or "Claude returned an error."))
            final = event.get("result")
            if isinstance(final, str) and final.startswith(text) and final != text:
                say(final[len(text):])

    ended = claude_events(prompt, model, app, hear, effort=effort, web=web, tools=tools, partial=partial, limits=limits, cancelled=cancelled, started=lambda: tell("start"), shown=shown)
    _over(ended, "Claude", app, limits)
    answer = ended.answer or text
    if ended.code and not answer:
        raise ModelError(ended.errors or f"Claude Code exited with {ended.code}.")
    if not answer.strip():
        raise ModelError("Claude returned an empty answer.")
    return answer, used(ended.last.get("usage"))


# ---------- Cursor ----------
def cursor(prompt: str, app: str, write: Callable[[str], None] = _nothing, tell: Callable[..., None] = _nothing, *, limits: Limits | None = None, cancelled: threading.Event | None = None) -> tuple[str, dict]:
    """The answer of the Cursor CLI and what it used. A model that it does not have is replaced once by the nearest that it names."""
    model = signin.cursor_model()
    try:
        return _cursor(model, prompt, app, write, tell, limits or Limits(), cancelled)
    except ModelError as exc:
        if not signin.other_model(exc.said, model):
            raise
    return _cursor(signin.cursor_model(), prompt, app, write, tell, limits or Limits(), cancelled)


def _cursor(model: str, prompt: str, app: str, write: Callable[[str], None], tell: Callable[..., None], limits: Limits, cancelled: threading.Event | None) -> tuple[str, dict]:
    status, program = signin.cursor_status(), signin.find_agent()
    if not status["available"] or not program:
        raise ModelError(status["reason"])
    text = ""

    def say(piece: str) -> None:
        nonlocal text
        text += piece
        write(piece)

    def hear(event: dict) -> None:
        kind = event.get("type")
        if not text and kind not in ("assistant", "result"):
            tell("think")
        if kind == "assistant" and "model_call_id" not in event and ("timestamp_ms" in event or not text):  # only a piece with a time is new text; the others repeat it
            piece = text_of(event.get("message"))
            if piece:
                say(piece)
        elif kind == "result":
            if event.get("is_error"):
                raise ModelError(str(event.get("result") or event.get("error") or "Cursor returned an error."), "Cursor")
            final = event.get("result")
            if isinstance(final, str) and final.startswith(text) and final != text:
                say(final[len(text):])

    ended = run(program, "Cursor CLI", app, lambda work: ["-p", "--mode", "ask", "--trust", "--model", model, "--output-format", "stream-json", "--stream-partial-output", "--workspace", work],
                prompt, hear, limits, cancelled, started=lambda: tell("start"))
    _over(ended, "Cursor", app, limits)
    answer = ended.answer or text
    if ended.code and not answer:
        raise ModelError(ended.errors or f"Cursor CLI exited with {ended.code}.", "Cursor")
    if not answer.strip():
        raise ModelError("Cursor returned an empty answer." if ended.last else "Cursor returned no answer.")
    return answer, used(ended.last.get("usage") or ended.last)


# ---------- the Anthropic API ----------
def api(prompt: str, model: str, most: int, seconds: float, write: Callable[[str], None] | None = None, cancelled: threading.Event | None = None, shown: list[str] | None = None) -> tuple[str, dict]:
    """The answer of the Anthropic API and what it used. With write it comes piece by piece, and seconds is the longest silence; without, all at once."""
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise ModelError(signin.claude_status().get("reason") or "Claude is not signed in. Use Sign in to Claude.")
    body = {"model": model, "max_tokens": most, **({"stream": True} if write else {}), "messages": [{"role": "user", "content": content(prompt, shown) if shown else prompt}]}
    request = urllib.request.Request(API, data=json.dumps(body).encode("utf-8"), headers={"content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=seconds) as res:
            if write:
                text, spent = _pieces(res, write, cancelled)
            else:
                said = json.loads(res.read().decode("utf-8"))
                text, spent = text_of(said), used(said.get("usage"))
    except urllib.error.HTTPError as exc:
        raise ModelError(exc.read().decode("utf-8", "replace")[:400] or f"Claude HTTP {exc.code}") from exc
    except urllib.error.URLError as exc:
        raise ModelError("Could not reach Claude: " + str(exc.reason)) from exc
    if not text.strip():
        raise ModelError("Claude returned an empty answer.")
    return text, spent


def _pieces(res, write: Callable[[str], None], cancelled: threading.Event | None) -> tuple[str, dict]:
    text, spent = "", {"inputTokens": 0, "outputTokens": 0}
    for raw in res:
        if cancelled is not None and cancelled.is_set():
            raise ModelError("Cancelled.")
        line = raw.decode("utf-8", "replace").strip()
        try:
            event = json.loads(line[5:]) if line.startswith("data:") else None
        except json.JSONDecodeError:
            continue
        if not isinstance(event, dict):
            continue
        kind = event.get("type")
        if kind == "content_block_delta":
            piece = (event.get("delta") or {}).get("text")
            if piece:
                text += piece
                write(piece)
        elif kind == "message_start":
            spent["inputTokens"] = used((event.get("message") or {}).get("usage"))["inputTokens"]
        elif kind == "message_delta" and (event.get("usage") or {}).get("output_tokens") is not None:
            spent["outputTokens"] = used(event["usage"])["outputTokens"]
        elif kind == "error":
            raise ModelError(str((event.get("error") or {}).get("message") or "Claude returned an error."))
    return text, spent
