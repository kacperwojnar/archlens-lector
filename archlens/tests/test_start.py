"""start.py: the newest version of both apps with one command, without losing anybody's work or stopping another program.

The folder under test is a small clone with its own remote. ARCHLENS_SMOKE=1 adds a full run with a real installation.
"""
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
# The installation is taken as done: these tests run where archlens is installed already.
ALREADY = "import sys, runpy, pathlib; sys.path.insert(0, '.'); import start; start.installed = lambda: True; start.python_in = lambda v: pathlib.Path(sys.executable); sys.argv = ['start.py', *sys.argv[1:]]; raise SystemExit(start.main())"
pytestmark = pytest.mark.skipif(not shutil.which("git"), reason="git is needed")


def git(folder, *args):
    got = subprocess.run(["git", "-C", str(folder), "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", *args], capture_output=True, text=True, encoding="utf-8")
    assert got.returncode == 0, got.stderr
    return got.stdout.strip()


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def ask(port, path, body=None):
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    data = None if body is None else json.dumps(body).encode()
    with opener.open(urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data), timeout=20) as res:
        return json.loads(res.read())


class Lab:
    """A remote with main, somebody's folder cloned from it, and a place where newer versions are made."""

    def __init__(self, tmp):
        self.home, self.maker, self.folder = tmp / "home", tmp / "maker", tmp / "folder"
        self.home.mkdir()
        skip = shutil.ignore_patterns("__pycache__", ".venv", "*.egg-info", "tests")
        for part in ("archlens", "lector"):
            shutil.copytree(ROOT / part, self.maker / part, ignore=skip)
        shutil.copy(ROOT / "start.py", self.maker / "start.py")
        git(self.maker, "init", "-q", "-b", "main")
        git(self.maker, "add", "-A")
        git(self.maker, "commit", "-q", "-m", "one")
        subprocess.run(["git", "clone", "-q", "--bare", str(self.maker), str(tmp / "remote.git")], check=True)
        git(self.maker, "remote", "add", "origin", str(tmp / "remote.git"))
        subprocess.run(["git", "clone", "-q", "-b", "main", str(tmp / "remote.git"), str(self.folder)], check=True)
        self.ports = {"archlens": free_port(), "lector": free_port()}
        self.env = {**os.environ, "HOME": str(self.home), "USERPROFILE": str(self.home), "ARCHLENS_PORT": str(self.ports["archlens"]), "LECTOR_PORT": str(self.ports["lector"]),
                    "GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "safe.directory", "GIT_CONFIG_VALUE_0": "*"}
        for name in ("ARCHLENS_SETTINGS", "ARCHLENS_PROJECTS"):
            self.env.pop(name, None)
        (self.home / ".archlens").mkdir()
        (self.home / ".archlens" / "settings.json").write_text('{"lang": "en"}')

    def publish(self, note="two"):
        """A newer version in the remote main."""
        for part in ("archlens/archlens/shared/version.py", "lector/serve.py"):
            with open(self.maker / part, "a", encoding="utf-8", newline="") as file:
                file.write(f"\n# {note}\n")
        git(self.maker, "commit", "-q", "-am", note)
        git(self.maker, "push", "-q", "origin", "main")
        return git(self.maker, "rev-parse", "HEAD")

    def head(self):
        return git(self.folder, "rev-parse", "HEAD")

    def start(self, *args):
        got = subprocess.run([sys.executable, "-c", ALREADY, *args], cwd=self.folder, env=self.env, capture_output=True, text=True, encoding="utf-8", timeout=120)
        return got.returncode, got.stdout + got.stderr

    def fetch(self):
        """Only the first step: what happens to the folder."""
        code = "import sys; sys.path.insert(0, '.'); import start; print('CHANGED', start.fetch_newest())"
        return subprocess.run([sys.executable, "-c", code], cwd=self.folder, env=self.env, capture_output=True, text=True, encoding="utf-8", timeout=60).stdout


@pytest.fixture()
def lab(tmp_path):
    made = Lab(tmp_path)
    yield made
    made.start("--stop")


def test_the_folder_moves_to_the_newest_main(lab):
    assert "This is the newest version" in lab.fetch()
    newest = lab.publish()
    assert "CHANGED True" in lab.fetch() and lab.head() == newest


def test_a_branch_left_after_its_pull_request_goes_back_to_main(lab):
    git(lab.folder, "switch", "-q", "-c", "claude/merged-long-ago")
    newest = lab.publish()
    assert "CHANGED True" in lab.fetch() and lab.head() == newest
    assert git(lab.folder, "symbolic-ref", "--short", "HEAD") == "main"


def test_work_that_is_not_in_main_is_left_alone(lab):
    git(lab.folder, "switch", "-q", "-c", "mine")
    git(lab.folder, "commit", "-q", "--allow-empty", "-m", "my work")
    before = lab.head()
    lab.publish()
    assert "the branch mine" in lab.fetch() and lab.head() == before


def test_uncommitted_changes_are_never_overwritten(lab):
    lab.publish()
    file = lab.folder / "lector" / "serve.py"
    file.write_text(file.read_text(encoding="utf-8") + "# mine\n", encoding="utf-8")
    before = lab.head()
    assert "uncommitted changes" in lab.fetch() and lab.head() == before and file.read_text(encoding="utf-8").endswith("# mine\n")


def test_uncommitted_changes_elsewhere_do_not_stop_the_update(lab):
    newest = lab.publish()
    file = lab.folder / "lector" / "explain" / "trees.py"
    file.write_text(file.read_text(encoding="utf-8") + "# mine\n", encoding="utf-8")
    assert "CHANGED True" in lab.fetch() and lab.head() == newest and file.read_text(encoding="utf-8").endswith("# mine\n")


def test_without_the_network_the_folder_is_started_as_it_is(lab):
    git(lab.folder, "remote", "set-url", "origin", str(lab.folder / "nowhere"))
    assert "Could not look for a newer version" in lab.fetch()


def test_both_start_and_the_old_ones_give_way(lab):
    code, said = lab.start(str(lab.maker))
    assert code == 0, said
    first = {app: ask(port, "/api/version") for app, port in lab.ports.items()}
    assert [first[app]["app"] for app in lab.ports] == ["archlens", "lector"] and not any(v["old"] for v in first.values())
    assert Path(ask(lab.ports["archlens"], "/api/info")["root"]).name == "maker"
    newest = lab.publish()
    git(lab.folder, "pull", "-q", "origin", "main")  # what used to leave the old servers behind the new page
    assert all(ask(port, "/api/version")["old"] for port in lab.ports.values())
    code, said = lab.start()
    assert code == 0 and "Stopped the previous version: archlens" in said and "Stopped the previous version: Lector" in said, said
    second = {app: ask(port, "/api/version") for app, port in lab.ports.items()}
    assert all(second[app]["pid"] != first[app]["pid"] and not second[app]["old"] and newest.startswith(second[app]["commit"]) for app in lab.ports)
    assert Path(ask(lab.ports["archlens"], "/api/info")["root"]).name == "maker"  # the project named before is still the default one
    code, said = lab.start("--stop")
    assert code == 0 and "Stopped the previous version: Lector" in said
    assert lab.start("--stop")[1].strip() == "Nothing was running."


class Other(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"app": "something else"}')

    def log_message(self, *_):
        pass


def test_another_program_on_the_port_is_not_stopped(lab):
    other = ThreadingHTTPServer(("127.0.0.1", lab.ports["lector"]), Other)
    threading.Thread(target=other.serve_forever, daemon=True).start()
    try:
        code, said = lab.start("--no-fetch", "--no-open")
        assert code == 1 and f"uses port {lab.ports['lector']}" in said, said
        assert ask(lab.ports["lector"], "/")["app"] == "something else"
        told = json.loads((lab.home / ".archlens" / "start.json").read_text(encoding="utf-8"))
        assert told["ok"] is False and told["said"][-1]["key"] == "taken"
    finally:
        other.shutdown()
        other.server_close()


def test_one_start_at_a_time(lab):
    lock = lab.home / ".archlens" / "start.lock"
    lock.write_text("1")
    code, said = lab.start("--no-open")
    assert code == 1 and "starting them already" in said and lock.exists()
    os.utime(lock, (time.time() - 1000,) * 2)  # that window is long gone
    code, said = lab.start("--stop")
    assert code == 0 and not lock.exists(), said


def test_a_folder_that_is_not_there_is_named(lab):
    code, said = lab.start("--no-fetch", str(lab.folder / "nowhere"))
    assert code == 1 and "There is no such folder" in said


@pytest.mark.skipif(not os.environ.get("ARCHLENS_SMOKE"), reason="installs from the network; set ARCHLENS_SMOKE=1")
def test_the_whole_way_with_a_real_installation_and_an_update_from_the_page(lab):
    def run(*args):
        got = subprocess.run([sys.executable, "start.py", *args], cwd=lab.folder, env=lab.env, capture_output=True, text=True, encoding="utf-8", timeout=600)
        assert got.returncode == 0, got.stdout + got.stderr
        return got.stdout

    assert "Installing" in run("--no-open")
    first = {app: ask(port, "/api/version")["pid"] for app, port in lab.ports.items()}
    newest = lab.publish()
    ask(lab.ports["lector"], "/api/update", {})
    until = time.monotonic() + 120
    while time.monotonic() < until:
        time.sleep(1)
        try:
            now = {app: ask(port, "/api/version") for app, port in lab.ports.items()}
        except OSError:
            continue
        if all(now[app]["pid"] != first[app] for app in now):
            break
    assert all(now[app]["pid"] != first[app] and newest.startswith(now[app]["commit"]) and not now[app]["old"] for app in now), now
    said = run("--check")
    assert newest[:7] in said and str(lab.home) not in said
