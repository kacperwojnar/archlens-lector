"""Which plan can answer on this computer, Claude or Cursor, and signing in to it from the page.

archlens and Lector use the same file: lector/signin.py is a copy of archlens/archlens/signin.py. Edit that one,
then run lector/sync_press.py; lector/tests/test_press.py fails while the two differ.

Both plans are reached through their own programs (claude, agent). Nothing here reads or keeps a password or a token:
the program signs in, and this file asks it whether it is signed in.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

CURSOR_MODEL = "grok-4.7[context=256k,effort=low,fast=false]"
CURSOR_LABEL = "Grok 4.7 · Low · 256k"
NAMES = {"cursor": "Cursor", "claude": "Claude"}
KEEP = 15.0       # seconds an answer about the sign-in is good for
ANSWER = 45.0     # a program that starts slowly still gets this long to answer
WAIT = 600.0      # how long a sign-in may take in the browser
GRACE = 12.0      # the program has ended and says "not signed in": it may still be writing that down
LOOK = 3.0        # between two questions while the browser is open
URL_RE = re.compile(r"https://[^\s\"'<>]+(?=\s)")
ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


# --- the programs ------------------------------------------------------------------------------------------
def _first_file(paths: list[Path]) -> str | None:
    return next((str(path) for path in paths if path.is_file()), None)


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
    return _first_file([folder / (name + end) for folder in (local, home_bin) for name in ("agent", "cursor-agent") for end in (".cmd", ".exe", "")])


def find_claude() -> str | None:
    override = os.environ.get("ARCHLENS_CLAUDE") or os.environ.get("LECTOR_CLAUDE")
    if override:
        return override
    found = shutil.which("claude")
    if found:
        return found
    home_bin = Path.home() / ".local" / "bin"
    return _first_file([home_bin / "claude", home_bin / "claude.exe", home_bin / "claude.cmd", Path(os.environ.get("LOCALAPPDATA") or "") / "claude" / "claude.exe"])


def agent_argv(agent: str, args: list[str]) -> list[str]:
    lower = agent.lower()
    if lower.endswith((".cmd", ".bat")):
        return ["cmd", "/c", agent, *args]
    if lower.endswith(".ps1"):
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", agent, *args]
    if lower.endswith(".py"):
        return [os.environ.get("PYTHON") or sys.executable, agent, *args]
    return [agent, *args]


# Short answers for a waiting person: without the person's own hooks, plugins, skills and MCP servers, which can take seconds
# to start, without a saved session for every question, and with little silent thinking before the first word.
_refused: set[str] = set()


# The Cursor CLI knows its models by names of its own, and the names change with its version and with the plan. When it does not
# know the one asked for, it says which it has: the nearest one of these is taken, and kept until this program ends.
_cursor_now = {"model": CURSOR_MODEL}
EFFORTS = ("none", "minimal", "low", "medium", "high", "xhigh", "max")


def cursor_model() -> str:
    return _cursor_now["model"]


def cursor_label() -> str:
    """The model that really answers, in words for the page."""
    name = cursor_model()
    if name == CURSOR_MODEL:
        return CURSOR_LABEL
    words = re.split(r"[-\[\],=]+", name.strip("]"))
    at = next((i for i, word in enumerate(words) if word in (*EFFORTS, "fast", "context", "effort")), len(words))
    return " · ".join([" ".join(word.capitalize() for word in words[:at]), *(word.capitalize() for word in words[at:] if word in EFFORTS or word == "fast")])


def _nearest(names: list[str]) -> str | None:
    """Grok with little thinking, the pinned version first and then the newest; without any Grok the choice of Cursor itself."""
    def rank(name: str) -> tuple | None:
        version = re.match(r"grok-(\d+)(?:\.(\d+))?(?![\w.])", name)
        if not version:
            return None
        effort = re.search(r"[-=](" + "|".join(EFFORTS) + r")(?![a-z])", name)
        number = (int(version[1]), int(version[2] or 0))
        far = abs(EFFORTS.index(effort[1]) - EFFORTS.index("low")) if effort else 1
        return (not CURSOR_MODEL.startswith(version[0]), -number[0], -number[1], far, bool(re.search(r"-fast\b|fast=true", name)), len(name))
    groks = sorted((place, name) for name in names if (place := rank(name)))
    return groks[0][1] if groks else "auto" if "auto" in names else None


def other_model(said: object, asked: str) -> bool:
    """True when the program refused the model and named one that can take its place, so asking again makes sense."""
    text = ANSI_RE.sub("", str(said or ""))
    if not re.search(r"cannot use this model", text, re.I):
        return False
    offered = re.split(r"available models:", text, maxsplit=1, flags=re.I)
    names = [name.rstrip(".") for name in re.findall(r"[A-Za-z][\w.-]*(?:\[[^\]]*\])?", offered[1])] if len(offered) > 1 else []
    found = _nearest([name for name in names if name != asked])
    if not found:
        return False
    _cursor_now["model"] = found
    _known.pop("cursor", None)
    return True


def web_tools(web: bool) -> list[str]:
    """No tools at all, or the search of the web and nothing else: it can read no file and open no address of its own."""
    return ["--tools", "WebSearch", "--allowedTools", "WebSearch"] if web else ["--tools", ""]


def searches(event: dict) -> list[str]:
    """What the model is looking for on the web, out of one line of the program's output."""
    message = event.get("message")
    content = message.get("content") if isinstance(message, dict) else None
    parts = [part for part in content if isinstance(part, dict)] if isinstance(content, list) else []
    return [str((part.get("input") or {}).get("query") or "")[:160] for part in parts if part.get("type") == "tool_use" and part.get("name") == "WebSearch"]


def lean(effort: str = "low", tools: bool = False) -> list[str]:
    """Nothing of the person's own set-up gets into an answer. Safe mode would take our tools away as well, so with tools only the settings are left out."""
    options = [["--setting-sources", ""] if tools else ["--safe-mode"], ["--strict-mcp-config"], ["--no-session-persistence"], ["--effort", effort]]
    return [word for option in options if option[0] not in _refused for word in option]


def refused(said: str) -> bool:
    """An older Claude Code does not know some of these. True when it has just named one, so asking again makes sense."""
    named = re.search(r"unknown option '(--[a-z-]+)", said)
    if not named or named.group(1) in _refused or named.group(1) not in lean() + lean(tools=True):
        return False
    _refused.add(named.group(1))
    return True


LIMIT = re.compile(r"(?:usage|session|weekly|5-hour|opus|plan|rate|spend(?:ing)?)[ -]limit|limit reached|hit your .{0,20}limit|out of (?:extra )?(?:usage|credits)|quota", re.I)
AGAIN_AT = re.compile(r"resets?\s+(?:at\s+|in\s+)?([^.|\n]{2,60})", re.I)
SIGNED_OUT = re.compile(r"/login|not logged in|not signed in|invalid (?:api key|authentication|bearer)|oauth|authentication_error|\b401\b", re.I)
CROWDED = re.compile(r"overloaded|\b529\b|\b50[0234]\b|internal server error|api_error|service unavailable", re.I)
OFFLINE = re.compile(r"econnre|enotfound|etimedout|eai_again|socket hang up|fetch failed|connection (?:error|reset|refused|closed)|network (?:error|is unreachable)|getaddrinfo|unable to connect", re.I)
HICCUP = re.compile(r"no stdin data|timed? ?out|exited with (?:-|1\b|143|137)|empty answer|without a drawing|aborted|stream (?:closed|ended)", re.I)


def cause(said: object, name: str = "Claude") -> tuple[str, bool]:
    """Why an answer did not come, in one sentence a person can act on, and whether the same question may work a moment later.
    A sentence that is not known stays as the program said it, without its warnings."""
    text = ANSI_RE.sub("", str(said or "")).strip()
    if model := re.search(r"cannot use this model: ([\w.-]+)", text, re.I):
        return f"{name} does not offer the model {model[1].rstrip('.')}, nor one that could take its place. Update {name}'s program, or choose the other plan in the settings.", False
    if LIMIT.search(text):
        at = re.search(r"\|(\d{10})\b", text)
        when = time.strftime("%H:%M", time.localtime(int(at.group(1)))) if at else (AGAIN_AT.search(text) or ["", ""])[1].strip(" ·∙")
        return (f"Usage limit reached. It starts again {when}." if when else "Usage limit reached. Try again in a while."), False
    if re.search(r"prompt is too long|context (?:window|length)", text, re.I):
        return "This is too long for the model. Ask about a smaller part.", False
    if "Use Sign in to" not in text and SIGNED_OUT.search(text):
        return f"{name} is not signed in. Use Sign in to {name}.", False
    if CROWDED.search(text):
        return "The model has too much to do right now. Try again in a minute.", True
    if OFFLINE.search(text):
        return "The model could not be reached. Check the internet connection.", True
    lines = [line for line in (line.strip() for line in text.splitlines()) if line]
    clear = [line for line in lines if not re.match(r"(?:\(node:\d+\) )?\w*warning\b|at .+:\d+:\d+\)?$", line, re.I)] or lines
    return "\n".join(clear)[:400], bool(HICCUP.search(text))


def stop(proc: subprocess.Popen) -> None:
    """End a program together with what it started. On Windows the real one runs under cmd and PowerShell."""
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"], capture_output=True)
    else:
        proc.kill()


def _ask(command: list[str]) -> tuple[int, str]:
    proc = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    try:
        text, _ = proc.communicate(timeout=ANSWER)
    except subprocess.TimeoutExpired:
        stop(proc)
        raise
    return proc.returncode, ANSI_RE.sub("", text or "").strip()


# --- is it signed in ----------------------------------------------------------------------------------------
_asking = {"cursor": threading.Lock(), "claude": threading.Lock()}
_known: dict[str, tuple[float, dict]] = {}


def _cursor() -> dict:
    agent = find_agent()
    info = {"available": False, "signedIn": False, "installed": bool(agent), "model": cursor_model(), "label": cursor_label(),
            "reason": "Cursor is not installed. Use Sign in to Cursor."}
    if not agent:
        return info
    if os.environ.get("CURSOR_API_KEY"):  # the program takes the key by itself, and does not call that signed in
        return {**info, "available": True, "via": "api", "reason": ""}
    code, text = _ask(agent_argv(agent, ["status"]))
    low = text.lower()
    out = "not logged in" in low or "authentication required" in low or code != 0 and "logged in" not in low
    if out:
        return {**info, "reason": "Cursor is not signed in. Use Sign in to Cursor.", "program": agent, "said": (text.splitlines() or [""])[-1][:160]}
    return {**info, "available": True, "signedIn": True, "via": "cli", "reason": "", "account": (text.splitlines() or ["signed in"])[0][:160]}


def _claude() -> dict:
    cli, key = find_claude(), bool(os.environ.get("ANTHROPIC_API_KEY"))
    info = {"available": key, "signedIn": False, "installed": bool(cli), "via": "api" if key else "", "label": "Claude",
            "reason": "" if key else "Claude is not signed in. Use Sign in to Claude." if cli else "Claude Code is not installed. Use Sign in to Claude."}
    if not cli:
        return info
    code, text = _ask(agent_argv(cli, ["auth", "status"]))
    try:
        said = json.loads(text)
    except json.JSONDecodeError:
        said = None
    if code != 0 or isinstance(said, dict) and (said.get("loggedIn") is False or str(said.get("authMethod") or "") == "none"):
        return info
    return {**info, "available": True, "signedIn": True, "via": "cli", "reason": "", "account": (text.splitlines() or ["signed in"])[0][:160]}


def status(provider: str, fresh: bool = False) -> dict:
    """What the program says. One question at a time: whoever comes meanwhile waits for the same answer."""
    came = time.monotonic()
    with _asking[provider]:
        asked, info = _known.get(provider, (0.0, None))
        if info and (asked >= came or not fresh and came - asked < KEEP):
            return info
        now = time.monotonic()
        try:
            got = _cursor() if provider == "cursor" else _claude()
        except (OSError, subprocess.TimeoutExpired) as exc:
            slow = isinstance(exc, subprocess.TimeoutExpired)
            if slow and info and info["available"]:
                got = info  # it was signed in a moment ago; a busy computer does not change that
            else:
                key = provider == "claude" and bool(os.environ.get("ANTHROPIC_API_KEY"))
                got = {"available": key, "signedIn": False, "installed": True, "via": "api" if key else "", "label": cursor_label() if provider == "cursor" else "Claude",
                       "reason": "" if key else f"{NAMES[provider]}'s program did not answer in time." if slow else f"Could not start {NAMES[provider]}'s program: {exc}"}
                if provider == "cursor":
                    got["model"] = cursor_model()
        _known[provider] = (now, got)
        return got


def cursor_status() -> dict:
    return status("cursor")


def claude_status() -> dict:
    return status("claude")


def clear_status() -> None:
    _known.clear()


def providers(fresh: bool = False) -> dict:
    """Both at once, so a slow program does not hold up the other."""
    got: dict[str, dict] = {}
    others = threading.Thread(target=lambda: got.update(cursor=status("cursor", fresh)), daemon=True)
    others.start()
    claude = status("claude", fresh)
    others.join()
    return {"claude": claude, "cursor": got["cursor"]}


# --- signing in ----------------------------------------------------------------------------------------------
_logins: dict[str, "Login"] = {}
_login_lock = threading.Lock()


def _install_command(provider: str) -> list[str]:
    if os.name == "nt":
        script = "irm 'https://cursor.com/install?win32=true' | iex" if provider == "cursor" else "irm https://claude.ai/install.ps1 | iex"
        return ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script]
    script = "curl https://cursor.com/install -fsS | bash" if provider == "cursor" else "curl -fsSL https://claude.ai/install.sh | bash"
    return ["bash", "-lc", script]


def _program(provider: str) -> str | None:
    return find_agent() if provider == "cursor" else find_claude()


def _words(provider: str) -> list[str]:
    return ["login"] if provider == "cursor" else ["auth", "login"]


def window_command(program: str, words: list[str]) -> str:
    """One line for a console window of its own. It stays open after an error, so the person can read it."""
    if program.lower().endswith((".cmd", ".bat", ".exe")):
        line = f'call "{program}" ' + " ".join(words)  # without call, cmd does not see that a .cmd file failed
    else:
        line = subprocess.list2cmdline(agent_argv(program, words))
    return f'cmd /s /c "{line} || pause"'


class Login:
    """One wish to sign in. Pressing the button again opens the browser once more; whichever page is finished first counts."""

    def __init__(self, provider: str):
        self.provider = provider
        self.state, self.detail, self.url, self.needs_code = "installing", "Checking the sign-in.", "", False
        self.procs: list[subprocess.Popen] = []
        self.said = ""

    def view(self) -> dict:
        return {"state": self.state, "url": self.url, "detail": self.detail, "needsCode": self.needs_code}

    def busy(self) -> bool:
        return self.state in ("installing", "waiting")

    def ready(self) -> bool:
        return bool(status(self.provider, fresh=True).get("signedIn"))

    def run(self) -> None:
        name = NAMES[self.provider]
        try:
            if _program(self.provider):
                if self.ready():
                    self.end("done", f"{name} is signed in.")
                    return
            else:
                self.detail = f"Installing {name}'s command-line program."
                code, text = _ask_long(_install_command(self.provider))
                if not _program(self.provider):
                    self.end("failed", (text.splitlines() or [f"The installer ended with {code}."])[-1])
                    return
            self.open()
            self.wait()
        except (OSError, subprocess.SubprocessError) as exc:
            self.end("failed", str(exc))

    def open(self) -> None:
        program = _program(self.provider)
        self.state, self.detail = "waiting", "Finish signing in in the browser."
        if os.name == "nt" and self.provider == "cursor":
            # a console window of its own: there the program works as it does in any terminal, and the person sees what it says
            self.detail = "A window with Cursor's sign-in opened. Finish in the browser; the window closes by itself."
            self.procs.append(subprocess.Popen(window_command(program, _words(self.provider)), creationflags=subprocess.CREATE_NEW_CONSOLE))
            return
        proc = subprocess.Popen(agent_argv(program, _words(self.provider)), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
        self.procs.append(proc)
        threading.Thread(target=self.listen, args=(proc,), daemon=True).start()

    def listen(self, proc: subprocess.Popen) -> None:
        """Read what the program says as soon as it says it: the address to open, or that it wants a code."""
        text = ""
        while True:
            try:
                piece = os.read(proc.stdout.fileno(), 4096)
            except (OSError, ValueError):
                break
            text = ANSI_RE.sub("", text + piece.decode("utf-8", "replace"))
            self.said = (text.strip().splitlines() or [""])[-1][:240]
            urls = URL_RE.findall(text if piece else text + "\n")
            if urls:
                self.url = urls[-1].rstrip(").,]}>")
            if re.search(r"paste (the )?code", text, re.I) and self.busy() and "Code sent" not in self.detail:
                self.needs_code = True
            if not piece:
                break

    def wait(self) -> None:
        """Until the program itself says it is signed in. That it has ended proves nothing in either direction."""
        until, ended = time.monotonic() + WAIT, 0.0
        while time.monotonic() < until:
            if not self.busy():  # ended from outside
                return
            running = any(proc.poll() is None for proc in self.procs)
            if self.ready():
                self.end("done", f"{NAMES[self.provider]} is signed in.")
                return
            if running:
                ended = 0.0
            else:
                ended = ended or time.monotonic()
                if time.monotonic() - ended > GRACE:
                    break
            for _ in range(int(LOOK / .2)):
                if running and all(proc.poll() is not None for proc in self.procs):
                    break
                time.sleep(.2)
        words = " ".join([Path(_program(self.provider) or "").stem, *_words(self.provider)])
        said = self.said or str(status(self.provider).get("said") or "")
        self.end("failed", f"{NAMES[self.provider]} is still not signed in." + (f" Its program says: {said}" if said else "") + f" You can also run \"{words}\" in a terminal; this page notices it.")

    def end(self, state: str, detail: str) -> None:
        for proc in self.procs:
            stop(proc)
        self.state, self.detail, self.needs_code = state, detail[:400], False


def _ask_long(command: list[str]) -> tuple[int, str]:
    got = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=300, encoding="utf-8", errors="replace")
    return got.returncode, ANSI_RE.sub("", (got.stdout or "") + "\n" + (got.stderr or "")).strip()


def login_view() -> dict:
    return {name: login.view() for name, login in list(_logins.items())}


def sign_in_state() -> dict:
    """For the page that waits. While a sign-in runs, its own thread asks the programs; otherwise they are asked now."""
    busy = any(login.busy() for login in list(_logins.values()))
    return {"ok": True, "providers": providers(fresh=not busy), "login": login_view()}


def start_login(provider: str) -> dict:
    if provider not in NAMES:
        raise ValueError("Choose Claude or Cursor.")
    with _login_lock:
        login = _logins.get(provider)
        if not login or not login.busy():
            login = _logins[provider] = Login(provider)
            threading.Thread(target=login.run, daemon=True).start()
        elif login.state == "waiting" and len(login.procs) < 4:
            login.open()
    return login.view()


def submit_login_code(provider: str, code: str) -> dict:
    code = code.strip()
    if provider not in NAMES or not code or len(code) > 400 or "\n" in code:
        raise ValueError("Paste the sign-in code.")
    login = _logins.get(provider)
    proc = next((p for p in reversed(login.procs if login else []) if p.poll() is None and p.stdin), None)
    if not proc:
        raise ValueError("No sign-in is waiting for a code.")
    try:
        proc.stdin.write((code + "\n").encode("utf-8"))
        proc.stdin.flush()
    except OSError as exc:
        raise ValueError("Could not send the sign-in code.") from exc
    login.detail, login.needs_code = "Code sent. Waiting for the sign-in to finish.", False
    return login.view()
