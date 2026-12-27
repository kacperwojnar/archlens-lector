#!/usr/bin/env python3
"""Start archlens and Lector in their newest version. One command, or a double click on start.cmd (Windows) or
start.command (macOS).

    python start.py                 fetch the newest main, start both, open them in the browser
    python start.py <project>       the same, and make this project the default one on the map
    python start.py --check         say what works on this computer and what does not (no text of any conversation)
    python start.py --stop          stop both

It replaces whatever older copy of the two apps runs on their ports, and never stops another program. It never touches
work that is not in main yet: with such work in the folder it starts what the folder holds, and says so.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import locale
import os
import re
import signal
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

if sys.version_info < (3, 10):
    sys.exit("Potrzebny jest Python 3.10 lub nowszy / Python 3.10 or newer is needed: https://www.python.org/downloads/")

HERE = Path(__file__).resolve().parent
WINDOWS = os.name == "nt"
PORTS = {"archlens": int(os.environ.get("ARCHLENS_PORT") or 7317), "lector": int(os.environ.get("LECTOR_PORT") or 7331)}
NAMES = {"archlens": "archlens", "lector": "Lector"}
HOME = Path.home() / ".archlens"
VENV = HERE / "archlens" / ".venv"
WAIT = 45.0  # seconds a server gets to answer

spec = importlib.util.spec_from_file_location("archlens_version", HERE / "archlens" / "archlens" / "shared" / "version.py")
version = importlib.util.module_from_spec(spec)
spec.loader.exec_module(version)

SAID = {
    "newest": ("Masz najnowszą wersję: {0}", "This is the newest version: {0}"),
    "fetched": ("Pobrano najnowszą wersję: {0}", "Fetched the newest version: {0}"),
    "offline": ("Nie udało się sprawdzić, czy jest nowsza wersja. Uruchamiam to, co jest w folderze: {0}", "Could not look for a newer version. Starting what the folder holds: {0}"),
    "nogit": ("Ten folder nie jest repozytorium gita, więc nie da się go zaktualizować.", "This folder is not a git repository, so it cannot be updated."),
    "branch": ("Folder stoi na gałęzi {0}, która ma zmiany spoza main. Nie ruszam jej i uruchamiam to, co na niej jest.", "The folder is on the branch {0}, which holds work that is not in main. It is left as it is and started."),
    "changes": ("W folderze są niezapisane zmiany, które kolidują z najnowszą wersją. Nie ruszam ich i uruchamiam to, co jest.", "The folder has uncommitted changes that collide with the newest version. They are left alone, and what is there is started."),
    "install": ("Instaluję, co trzeba (tylko za pierwszym razem albo po zmianie zależności)…", "Installing what is needed (only the first time, or when it changes)…"),
    "noinstall": ("Instalacja się nie udała:\n{0}", "The installation failed:\n{0}"),
    "stopped": ("Zatrzymano poprzednią wersję: {0}", "Stopped the previous version: {0}"),
    "taken": ("Port {1} zajmuje inny program{2}, więc {0} nie wystartuje. Zamknij go i spróbuj jeszcze raz.", "Another program{2} uses port {1}, so {0} cannot start. Close it and try again."),
    "stuck": ("Nie udało się zatrzymać poprzedniej wersji: {0} (proces {1}).", "The previous version did not stop: {0} (process {1})."),
    "dead": ("{0} nie wystartował. Koniec dziennika {1}:\n{2}", "{0} did not start. The end of the log {1}:\n{2}"),
    "ready": ("Gotowe:  {0}  {1}", "Ready:  {0}  {1}"),
    "project": ("Domyślny projekt na mapie: {0}", "The default project on the map: {0}"),
    "noproject": ("Nie ma takiego folderu: {0}", "There is no such folder: {0}"),
    "busy": ("Start już trwa w innym oknie.", "Another window is starting them already."),
    "none": ("Nic nie działało.", "Nothing was running."),
}


def language() -> str:
    try:
        chosen = json.loads(Path(os.environ.get("ARCHLENS_SETTINGS") or HOME / "settings.json").read_text(encoding="utf-8")).get("lang")
    except (OSError, ValueError, AttributeError):
        chosen = ""
    if chosen in ("pl", "en"):
        return chosen
    return "pl" if (locale.getlocale()[0] or os.environ.get("LANG") or "pl").lower().startswith(("pl", "polish")) else "en"


LANG = language()
report: dict = {"ok": True, "said": []}


def text(key: str, *args: object) -> str:
    return SAID[key][0 if LANG == "pl" else 1].format(*args)


def say(key: str, *args: object) -> None:
    line = text(key, *args)
    report["said"].append({"key": key, "text": line})
    print(line, flush=True)


class Failed(Exception):
    pass


def fail(key: str, *args: object) -> None:
    report["ok"] = False
    say(key, *args)
    raise Failed


def hidden() -> dict:
    """No black window for each small program on Windows."""
    return {"creationflags": subprocess.CREATE_NO_WINDOW} if WINDOWS else {}


def run(*args: object, timeout: float = 20) -> str:
    try:
        got = subprocess.run([str(a) for a in args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, stdin=subprocess.DEVNULL, **hidden())
    except (OSError, subprocess.SubprocessError):
        return ""
    return got.stdout.strip() if got.returncode == 0 else ""


# ---------- the newest version ----------

def git_ok(*args: str, timeout: float = 60) -> bool:
    try:
        return subprocess.run(["git", "-C", str(HERE), *args], capture_output=True, timeout=timeout, stdin=subprocess.DEVNULL, env={**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"},
                              **hidden()).returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def fetch_newest() -> bool:
    """Moves the folder to the newest main when nothing can be lost by it. True when the files changed."""
    now = lambda: version.git("log", "-1", "--format=%h (%cs)")  # noqa: E731
    before = version.git("rev-parse", "HEAD")
    if not before:
        say("nogit")
        return False
    if not git_ok("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main", timeout=120):
        say("offline", now())
        return False
    newest = version.git("rev-parse", "refs/remotes/origin/main")
    if git_ok("merge-base", "--is-ancestor", newest, "HEAD"):
        say("newest", now())
        return False
    branch = version.git("symbolic-ref", "--short", "-q", "HEAD")
    if branch != "main":
        # A branch that is in main already holds nothing of its own: this is what stays behind after a pull request.
        clean = not version.git("status", "--porcelain", "--untracked-files=no")
        merged = git_ok("merge-base", "--is-ancestor", "HEAD", newest)
        if not (clean and merged and git_ok("switch", "main")):
            say("branch", branch or now())
            return False
    if not git_ok("merge", "--ff-only", "--quiet", newest):
        say("changes" if git_ok("merge-base", "--is-ancestor", "HEAD", newest) else "branch", "main")
        return version.git("rev-parse", "HEAD") != before
    say("fetched", now())
    return True


# ---------- what they need ----------

def python_in(venv: Path) -> Path:
    return venv / ("Scripts/python.exe" if WINDOWS else "bin/python")


def needs() -> str:
    """Changes when the installation has to be made again."""
    return hashlib.sha256((HERE / "archlens" / "pyproject.toml").read_bytes().replace(b"\r\n", b"\n") + sys.version[:6].encode() + str(HERE).encode("utf-8")).hexdigest()[:16]


def installed() -> bool:
    mark, python = VENV / "archlens-start.txt", python_in(VENV)
    if not python.is_file():
        return False
    try:
        if mark.read_text(encoding="utf-8").strip() == needs():
            return True
    except OSError:
        pass
    return False


def install() -> None:
    say("install")
    python = python_in(VENV)
    steps = [] if python.is_file() else [[sys.executable, "-m", "venv", str(VENV)]]
    steps.append([str(python), "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-e", str(HERE / "archlens")])
    for step in steps:
        got = subprocess.run(step, capture_output=True, text=True, encoding="utf-8", errors="replace", stdin=subprocess.DEVNULL, **hidden())
        if got.returncode:
            fail("noinstall", (got.stderr or got.stdout).strip()[-1500:])
    (VENV / "archlens-start.txt").write_text(needs(), encoding="utf-8")


# ---------- what runs now ----------

def ask(port: int, path: str, timeout: float = 3) -> dict | None:
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(f"http://127.0.0.1:{port}{path}", timeout=timeout) as res:
            got = json.loads(res.read().decode("utf-8"))
    except (OSError, ValueError):
        return None
    return got if isinstance(got, dict) else None


def listener(port: int) -> int:
    """The process that listens on a port of this computer; 0 when nobody does or it cannot be told."""
    if WINDOWS:
        for line in run("netstat", "-ano", "-p", "TCP").splitlines():
            part = line.split()
            # The state is a word in the language of Windows; a listener is the one whose other side is 0.0.0.0:0.
            if len(part) >= 5 and part[1].endswith(f":{port}") and part[2] in ("0.0.0.0:0", "[::]:0") and part[-1].isdigit():
                return int(part[-1])
        return 0
    found = run("lsof", "-nP", f"-iTCP:{port}", "-sTCP:LISTEN", "-t").split()
    if found:
        return int(found[0])
    return _listener_from_proc(port)


def _listener_from_proc(port: int) -> int:
    """Linux without lsof: the socket from /proc/net, then the process that holds it."""
    sockets = set()
    for table in ("/proc/net/tcp", "/proc/net/tcp6"):
        try:
            rows = Path(table).read_text(encoding="ascii").splitlines()[1:]
        except OSError:
            continue
        for row in rows:
            part = row.split()
            if part[3] == "0A" and int(part[1].rsplit(":", 1)[1], 16) == port:
                sockets.add(f"socket:[{part[9]}]")
    for folder in Path("/proc").glob("[0-9]*") if sockets else ():
        try:
            if any(os.readlink(fd) in sockets for fd in (folder / "fd").iterdir()):
                return int(folder.name)
        except OSError:
            continue
    return 0


def command_of(pid: int) -> str:
    if WINDOWS:
        return run("powershell", "-NoProfile", "-NonInteractive", "-Command", f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine")
    try:
        return Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ").decode("utf-8", "replace").strip()
    except OSError:
        return run("ps", "-o", "command=", "-p", pid)


def is_ours(app: str, port: int, command: str) -> bool:
    """Whether the program on the port is this app, also in a version from before /api/version."""
    said = ask(port, "/api/version")
    if said and said.get("app"):
        return said["app"] == app
    if app == "lector":
        return bool((ask(port, "/api/packs") or {}).get("lector")) or bool(re.search(r"lector[\\/]+serve\.py", command))
    known = ask(port, "/api/info") or {}
    return {"root", "branch", "isGit"} <= known.keys() or bool(re.search(r"archlens(\.exe|\.__main__|[\\/]__main__\.py)?[\"']?\s+serve\b", command))


def end(pid: int, hard: bool) -> None:
    """Only this one process: an update asked for in the page runs as a child of the server that it stops."""
    if WINDOWS:
        run("taskkill", "/PID", pid, "/F")
        return
    try:
        os.kill(pid, signal.SIGKILL if hard else signal.SIGTERM)
    except OSError:
        pass


def stop(app: str) -> str:
    """Stops this app when it runs. Returns the project that the old archlens showed, or an empty text."""
    port = PORTS[app]
    pid = listener(port)
    if not pid:
        return ""
    command = command_of(pid)
    if not is_ours(app, port, command):
        name = Path(re.split(r"\"|(?<=\.exe)\s|\s-", command.strip("\" "))[0]).name if command else ""
        fail("taken", NAMES[app], port, f" ({name})" if name else "")
    root = str((ask(port, "/api/info") or {}).get("root") or "") if app == "archlens" else ""
    for hard in (False, True):
        end(pid, hard)
        until = time.monotonic() + 6
        while time.monotonic() < until:
            if listener(port) != pid:
                say("stopped", NAMES[app])
                return root
            time.sleep(.15)
    fail("stuck", NAMES[app], pid)
    return ""


# ---------- starting ----------

def begin(app: str, args: list[str]) -> tuple[subprocess.Popen, Path]:
    """A server of its own, which stays when this window is closed."""
    logs = HOME / "logs"
    logs.mkdir(parents=True, exist_ok=True)
    log = logs / f"{app}.log"
    alone = {"creationflags": subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP} if WINDOWS else {"start_new_session": True}
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1", "LECTOR_PORT": str(PORTS["lector"]), "PYTHONPATH": str(HERE / "archlens")}  # the code of this folder and no other
    with log.open("wb") as out:
        return subprocess.Popen([str(python_in(VENV)), *args], cwd=str(HERE), stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT, env=env, **alone), log


def wait_for(app: str, proc: subprocess.Popen, log: Path) -> None:
    """Until the server says that it runs exactly the code in this folder."""
    stamp, until = version.code_stamp(HERE), time.monotonic() + WAIT
    while time.monotonic() < until and proc.poll() is None:
        said = ask(PORTS[app], "/api/version")
        if said and said.get("app") == app and said.get("stamp") == stamp:
            return
        time.sleep(.2)
    end(proc.pid, True)
    fail("dead", NAMES[app], log, "\n".join(log.read_text(encoding="utf-8", errors="replace").splitlines()[-15:]))


def projects() -> dict:
    try:
        got = json.loads(Path(os.environ.get("ARCHLENS_PROJECTS") or HOME / "projects.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return got if isinstance(got, dict) else {}


def project_for(shown: str) -> list[str]:
    """What archlens opens when nobody named a project: the default one, then what the old one showed, then the last one."""
    known = projects()
    if os.path.isdir(str(known.get("default") or "")):
        return []
    for root in (shown, *(known.get("projects") or [])):
        if root and os.path.isdir(root):
            return [root]
    return [str(HERE)]


def start(project: str, opens: bool, fetches: bool) -> None:
    if project and not os.path.isdir(project):
        fail("noproject", project)
    if fetches and fetch_newest():  # this very file may have changed: go on with the new one
        again = [sys.executable, str(HERE / "start.py"), "--no-fetch", *([] if opens else ["--no-open"]), *([project] if project else [])]
        unlock()
        report["handed on"] = True
        report["ok"] = subprocess.call(again) == 0
        return
    shown = stop("archlens")
    stop("lector")
    if not installed():
        install()
    chosen = [os.path.abspath(project), "--default"] if project else project_for(shown)
    started = {"archlens": begin("archlens", ["-m", "archlens", "serve", *chosen, "--no-open", "--port", str(PORTS["archlens"])]), "lector": begin("lector", [str(HERE / "lector" / "serve.py")])}
    for app, (proc, log) in started.items():
        wait_for(app, proc, log)
    if project:
        say("project", os.path.abspath(project))
    for app in started:
        say("ready", NAMES[app].ljust(8), f"http://127.0.0.1:{PORTS[app]}/")
        if opens:
            webbrowser.open(f"http://127.0.0.1:{PORTS[app]}/")


# ---------- what works here ----------

def check() -> None:
    """Facts for a report of a problem: numbers and states, no text and no title of any conversation."""
    pl = LANG == "pl"
    row = lambda name, value: print(f"{name:<22}{value}", flush=True)  # noqa: E731
    yes = lambda ok: ("tak" if pl else "yes") if ok else ("nie" if pl else "no")  # noqa: E731
    row("system", f"{sys.platform}, Python {sys.version.split()[0]}")
    row("git", run("git", "--version") or yes(False))
    version.look_for_newer(wait=20)
    row("wersja" if pl else "version", version.git("log", "-1", "--format=%h (%cs)") + ", " + ("gałąź " if pl else "branch ") + (version.git("symbolic-ref", "--short", "-q", "HEAD") or "?"))
    row("nowsza w main" if pl else "newer in main", yes(version.newer()))
    row("instalacja" if pl else "installation", "OK" if installed() else yes(False))
    for app, port in PORTS.items():
        pid = listener(port)
        said = ask(port, "/api/version") if pid else None
        if not pid:
            state = "nie działa" if pl else "not running"
        elif said and said.get("app") == app:
            state = f"{said.get('commit')}" + ((", starszy niż kod w folderze" if pl else ", older than the code in the folder") if said.get("old") else "")
        else:
            state = ("starsza wersja" if pl else "an older version") if is_ours(app, port, command_of(pid)) else ("inny program" if pl else "another program")
        row(f"{NAMES[app]} :{port}", state)
    if not installed():
        return
    probe = ("import sys, json; sys.path.insert(0, 'lector'); import beside; from archlens.shared import signin; from conversations import chats; "
             "print(json.dumps([{k: v.get('reason') or 'OK' for k, v in signin.providers().items()}, [[r['source'], r['found'], len(r['problems'])] for r in chats.report()]]))")
    try:
        got = subprocess.run([str(python_in(VENV)), "-c", probe], cwd=str(HERE), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=90, stdin=subprocess.DEVNULL, **hidden())
        plans, talks = json.loads(got.stdout.strip().splitlines()[-1])
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        row("rozmowy" if pl else "conversations", "?")
        return
    for plan, state in plans.items():
        row(plan, state)
    for source, count, unread in talks:
        row(("rozmowy: " if pl else "talks: ") + source, str(count) + ((f", nieczytelne miejsca: {unread}" if pl else f", places not read: {unread}") if unread else ""))


# ---------- one start at a time ----------

LOCK = HOME / "start.lock"


def lock() -> None:
    HOME.mkdir(parents=True, exist_ok=True)
    for _ in range(2):
        try:
            with open(LOCK, "x", encoding="utf-8") as mine:
                mine.write(str(os.getpid()))
            return
        except FileExistsError:
            try:
                if time.time() - LOCK.stat().st_mtime < 300:
                    break
                LOCK.unlink()  # left behind by a start that was cut off
            except OSError:
                pass
    fail("busy")


def unlock() -> None:
    try:
        if LOCK.read_text(encoding="utf-8") == str(os.getpid()):
            LOCK.unlink()
    except OSError:
        pass


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    asks = argparse.ArgumentParser(description="Start archlens and Lector in their newest version.")
    asks.add_argument("project", nargs="?", default="", help="a project to open on the map; it becomes the default one")
    asks.add_argument("--check", action="store_true", help="say what works on this computer and what does not")
    asks.add_argument("--stop", action="store_true", help="stop both")
    asks.add_argument("--no-open", action="store_true", help="do not open the browser")
    asks.add_argument("--no-fetch", action="store_true", help="start what the folder holds")
    args = asks.parse_args()
    if args.check:
        check()
        return 0
    try:
        lock()
        if args.stop:
            ran = [app for app in PORTS if listener(PORTS[app])]
            for app in ran:
                stop(app)
            if not ran:
                say("none")
        else:
            start(args.project.strip().strip('"'), not args.no_open, not args.no_fetch)
    except Failed:
        pass
    finally:
        unlock()
        if "handed on" not in report:
            try:
                version.report_path().write_text(json.dumps({**report, "at": time.time()}, ensure_ascii=False), encoding="utf-8")
            except OSError:
                pass
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
