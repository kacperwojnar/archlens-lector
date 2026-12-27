"""The map beside a conversation: which repository it is about, which change belongs to it, and what each message touched."""
import json
import os
import subprocess
import threading
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
from conversations import chats
from conversations.reading import memo
from conversations.sources import claude_code
from conversations.turns import bare
from projects import maps
import serve

parsers = pytest.mark.skipif(bool(maps.missing()), reason="the map needs archlens and its parsers")
NOW = datetime.now(timezone.utc)
SHOP = """class Order:
    def place(self):
        self.state = "placed"

    def cancel(self):
        self.state = "cancelled"
"""


def at(minutes):
    return (NOW - timedelta(minutes=minutes)).isoformat().replace("+00:00", "Z")


def git(folder, *args, when=None):
    dates = {"GIT_AUTHOR_DATE": when, "GIT_COMMITTER_DATE": when} if when else {}
    return subprocess.run(["git", "-C", str(folder), "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", *args],
                          check=True, capture_output=True, text=True, env={**os.environ, **dates}).stdout.strip()


@pytest.fixture
def repo(tmp_path):
    """A repository with one commit from yesterday and a change nobody committed."""
    folder = tmp_path / "shop"
    folder.mkdir()
    git(folder, "init", "-q", "-b", "main")
    (folder / "order.py").write_text(SHOP.split("    def cancel")[0].rstrip() + "\n")
    git(folder, "add", "-A")
    git(folder, "commit", "-q", "-m", "orders", when=at(1500))
    (folder / "order.py").write_text(SHOP)
    return folder


@pytest.fixture
def talk(tmp_path, monkeypatch, repo):
    """Writes one Claude Code conversation and gives its id."""
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "claude"))
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    for store in (chats._groups, memo, claude_code._tails, maps._roots, maps._apps):
        store.clear()

    def write(*edits, cwd=repo, begun=30, ended=20, text="Now `Order.cancel` works."):
        rows = [{"type": "user", "uuid": "u1", "cwd": str(cwd), "timestamp": at(begun), "message": {"role": "user", "content": "Let people cancel"}}]
        tools = [{"type": "tool_use", "id": f"t{n}", "name": "Edit", "input": {"file_path": str(path), "old_string": "x", "new_string": new}} for n, (path, new) in enumerate(edits)]
        rows.append({"type": "assistant", "uuid": "a1", "cwd": str(cwd), "timestamp": at(ended),
                     "message": {"id": "m1", "role": "assistant", "content": [*tools, {"type": "text", "text": text}], "stop_reason": "end_turn"}})
        folder = tmp_path / "claude" / "-shop"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "talk1.jsonl").write_text("".join(json.dumps(row) + "\n" for row in rows))
        return "talk1"

    return write


CANCEL = '    def cancel(self):\n        self.state = "cancelled"\n'


def test_an_edit_is_remembered_here_and_never_sent_to_the_page(talk, repo):
    chat = talk((repo / "order.py", CANCEL))
    place = chats.place_of("claude", chat)
    (edits,) = place["edits"].values()
    assert edits == [{"p": str(repo / "order.py"), "l": ["def cancel(self):", 'self.state = "cancelled"']}]
    assert place["folders"] == [str(repo)]
    shown = json.dumps(bare(chats.read_chat("claude", chat)["turns"]))
    assert "self.state" not in shown and "order.py" in shown


def test_the_repository_is_the_one_the_agent_wrote_in(talk, repo, tmp_path):
    other = tmp_path / "other"
    other.mkdir()
    git(other, "init", "-q")
    chat = talk((repo / "order.py", CANCEL), cwd=other)
    assert maps.repository(chats.place_of("claude", chat)) == os.path.normpath(git(repo, "rev-parse", "--show-toplevel"))


def test_why_there_is_no_map(talk, tmp_path):
    plain = tmp_path / "plain"
    plain.mkdir()
    assert maps.for_talk("claude", talk(cwd=plain))["why"] == "git"
    assert maps.for_talk("claude", talk(cwd=tmp_path / "gone" / "away"))["why"] in ("folder", "git")
    assert maps.for_talk("claude", "nobody")["why"] == "gone"


def test_the_change_begins_where_the_conversation_began(talk, repo):
    chat = talk((repo / "order.py", CANCEL))
    assert maps.scope_of_talk(str(repo), chats.place_of("claude", chat)) == {"scope": "worktree"}
    base = git(repo, "rev-parse", "HEAD")
    git(repo, "commit", "-q", "-am", "cancel", when=at(10))
    assert maps.scope_of_talk(str(repo), chats.place_of("claude", chat)) == {"scope": "range", "base": base[:12]}


def test_an_old_conversation_ends_with_its_own_commit(talk, repo):
    chat = talk((repo / "order.py", CANCEL), begun=1450, ended=1440)
    base = git(repo, "rev-parse", "HEAD")
    git(repo, "commit", "-q", "-am", "cancel", when=at(1430))
    own = git(repo, "rev-parse", "HEAD")
    (repo / "later.py").write_text("x = 1\n")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "something else", when=at(60))
    assert maps.scope_of_talk(str(repo), chats.place_of("claude", chat)) == {"scope": "range", "base": base[:12], "head": own[:12]}


def test_the_code_a_message_changed_goes_with_its_explanation(talk, repo, tmp_path):
    (repo / "fresh.py").write_text("def fresh():\n    return 1\n")
    chat = talk((repo / "order.py", CANCEL), (repo / "fresh.py", "def fresh():\n    return 1\n"), (tmp_path / "elsewhere.py", "x = 1"))
    (repo / "untouched.py").write_text("nobody = 'asked'\n")  # changed in the repository, but not by this conversation
    got = maps.changed("claude", chat, [])
    assert [file["path"] for file in got["files"]] == ["fresh.py", "order.py"] and got["more"] == 0
    fresh, order = (file["diff"] for file in got["files"])
    assert fresh.startswith("@@ new file @@") and "+    return 1" in fresh
    assert "+    def cancel(self):" in order and not order.startswith("diff ")
    asked, said = (turn["id"] for turn in chats.read_chat("claude", chat)["turns"])
    assert maps.changed("claude", chat, [asked])["files"] == []  # a message that wrote nothing
    assert len(maps.changed("claude", chat, [said])["files"]) == 2
    assert maps.changed("claude", "nobody", []) == {"files": [], "more": 0}


def test_only_the_places_the_agent_wrote_are_shown(talk, repo):
    lines = [f"line {n}" for n in range(60)]
    (repo / "long.txt").write_text("\n".join(lines) + "\n")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "long", when=at(1400))
    lines[5], lines[50] = "by the person", "by the agent"
    (repo / "long.txt").write_text("\n".join(lines) + "\n")
    (file,) = maps.changed("claude", talk((repo / "long.txt", "by the agent")), [])["files"]
    assert "by the agent" in file["diff"] and "by the person" not in file["diff"]


@pytest.mark.parametrize("name", [".env", ".env.local", "deploy/server.pem", "id_ed25519", "config/secrets.json", "aws_credentials", ".npmrc", "auth_tokens.json", "vault.kdbx"])
def test_files_with_secrets_stay_here(talk, repo, name):
    path = repo / name
    path.parent.mkdir(exist_ok=True)
    path.write_text("TOKEN=abc\n")
    chat = talk((path, "TOKEN=abc"), (repo / "order.py", CANCEL))
    got = maps.changed("claude", chat, [])
    assert [file["path"] for file in got["files"]] == ["order.py"] and "TOKEN" not in json.dumps(got)


def test_a_link_does_not_lead_to_a_secret_or_out_of_the_repository(talk, repo, tmp_path):
    (repo / ".env").write_text("TOKEN=abc\n")
    (tmp_path / "outside.txt").write_text("TOKEN=abc\n")
    (repo / "plain.txt").symlink_to(repo / ".env")
    (repo / "away.txt").symlink_to(tmp_path / "outside.txt")
    assert maps.changed("claude", talk((repo / "plain.txt", "TOKEN=abc"), (repo / "away.txt", "TOKEN=abc")), [])["files"] == []


def test_a_large_change_is_cut_and_says_so(talk, repo):
    names = [f"part{n}.py" for n in range(maps.FILES + 2)]
    for name in names:
        (repo / name).write_text("".join(f"value_{n} = {n}\n" for n in range(900)))
    got = maps.changed("claude", talk(*[(repo / name, "value_1 = 1") for name in names]), [])
    assert sum(len(file["diff"]) for file in got["files"]) <= maps.SHOWN + 200 and got["files"][0]["path"] == names[-1]
    assert got["files"][0]["diff"].endswith("[the rest of this file is left out]")
    assert got["more"] + len(got["files"]) == len(names)


@parsers
def test_edits_and_words_find_their_place(talk, repo, tmp_path):
    chat = talk((repo / "order.py", CANCEL), (repo / "notes.txt", "remember"), (tmp_path / "elsewhere.md", "x"))
    info = maps.for_talk("claude", chat)
    assert info["ok"] and info["name"] == "shop" and info["scope"] == {"scope": "worktree"}
    got = maps.touched("claude", chat, [], info["scope"])
    assert got["kind"] == "edits" and [(p["name"], p["status"]) for p in got["places"]] == [("Order.cancel", "added")]
    assert got["outside"] == ["notes.txt", "elsewhere.md"]
    asked = chats.read_chat("claude", chat)["turns"][0]["id"]  # a message that wrote nothing
    assert maps.touched("claude", chat, [asked], info["scope"])["kind"] == "words"
    assert [p["name"] for p in maps.touched("claude", chat, [], info["scope"], "and `Order.place`?")["places"]] == ["Order.place"]


@parsers
def test_the_map_is_served_beside_the_conversation(talk, repo, monkeypatch):
    chat = talk((repo / "order.py", CANCEL))
    server = ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    site = f"http://127.0.0.1:{server.server_address[1]}"

    def ask(path, body=None, **headers):
        request = urllib.request.Request(site + path, None if body is None else json.dumps(body).encode(), headers)
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=30) as r:
                return r.status, r.read().decode()
        except urllib.error.HTTPError as exc:
            return exc.code, exc.read().decode()

    try:
        info = json.loads(ask(f"/api/map?source=claude&id={chat}")[1])
        assert info["ok"]
        base = f"/map/{info['key']}"
        assert "ARCHLENS_SERVER" in ask(base + "/?embed=1")[1]
        assert '"Order"' in ask(base + "/api/model?scope=worktree")[1]
        got = json.loads(ask(f"/api/map/touched?source=claude&id={chat}&scope=worktree")[1])
        assert [p["name"] for p in got["places"]] == ["Order.cancel"]
        tools = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
        assert "draw_on_map" in ask(base + "/mcp", tools)[1]
        assert ask(base + "/mcp", tools, Origin="https://somewhere.example")[0] == 403
        assert ask("/api/map/setup", {}, Origin="https://somewhere.example")[0] == 403
        rebound = {"Host": "somewhere.example:7331", "Origin": "http://somewhere.example:7331"}
        for path, body in ((base + "/", None), (base + "/api/model?scope=worktree", None), (f"/api/changed?source=claude&id={chat}", None), (base + "/mcp", tools)):
            assert ask(path, body, **rebound)[0] == 403
            assert ask(path, body, Host="localhost:7331", Origin="http://localhost:7331")[0] == 200
        monkeypatch.setenv("LECTOR_HOSTS", "somewhere.example")  # one list for Lector and the map in it
        assert ask(base + "/api/model?scope=worktree", **rebound)[0] == 200 and "draw_on_map" in ask(base + "/mcp", tools, **rebound)[1]
        assert ask("/map/nothing/api/model")[0] == 404
        assert ask(f"/api/chats/claude/{chat}")[1].count("self.state") == 0
        assert [file["path"] for file in json.loads(ask(f"/api/changed?source=claude&id={chat}")[1])["files"]] == ["order.py"]
    finally:
        server.shutdown()
        server.server_close()


def test_the_packages_to_install_are_the_ones_archlens_lists():
    names = " ".join(maps.parsers())
    assert "tree-sitter" in names and "mcp" not in names.split()


def test_looking_at_a_repository_never_stands_in_the_way_of_a_commit(repo):
    """Git writes its index again, and locks it, when a file has a new date and the same text."""
    index, file = repo / ".git" / "index", repo / "same.py"
    file.write_text("a = 1\n", encoding="utf-8")
    git(repo, "add", "same.py")
    git(repo, "commit", "-q", "-m", "same")
    os.utime(file, (1_700_000_000, 1_700_000_000))
    before = (index.read_bytes(), index.stat().st_mtime_ns)
    maps._git(str(repo), "status", "--porcelain")
    maps._git(str(repo), "diff", "-U3", "HEAD")
    assert (index.read_bytes(), index.stat().st_mtime_ns) == before
