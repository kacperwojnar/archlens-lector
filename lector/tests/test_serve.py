import http.client
import json
import os
import socket
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import serve
from explain import answers, packs, routes
from projects import maps
from archlens.shared import signin


def use_claude(monkeypatch, program):
    monkeypatch.setattr(signin, "find_claude", lambda: program)


@pytest.fixture
def server(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("LECTOR_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("FAKE_ARGV", str(tmp_path / "argv.json"))
    monkeypatch.setenv("LECTOR_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(answers, "USAGE_PATH", tmp_path / "usage.json")
    use_claude(monkeypatch, None)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setitem(signin._cursor_now, "model", signin.CURSOR_MODEL)
    signin.clear_status()
    signin._logins.clear()
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield httpd
    httpd.shutdown()
    thread.join(timeout=5)


def get(httpd, path):
    host, port = httpd.server_address
    with urllib.request.urlopen(f"http://{host}:{port}{path}", timeout=10) as res:
        return res.status, res.read().decode("utf-8")


def post(httpd, path, payload):
    host, port = httpd.server_address
    req = urllib.request.Request(
        f"http://{host}:{port}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={"content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            return res.status, res.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8")


def ask_as(httpd, host, method="GET", path="/api/config", body=None, **headers):
    """A request with this Host header, or without one for None."""
    con = http.client.HTTPConnection(*httpd.server_address, timeout=20)
    con.putrequest(method, path, skip_host=True)
    data = b"" if body is None else json.dumps(body).encode("utf-8")
    for name, value in {"Host": host, "Content-Length": str(len(data)) if data else None, **headers}.items():
        if value is not None:
            con.putheader(name, value)
    con.endheaders(data or None)
    res = con.getresponse()
    got = res.status, res.read().decode("utf-8")
    con.close()
    return got


HELLO = {"prompt": "Say hello", "provider": "cursor"}


def test_a_page_that_points_its_name_here_reads_nothing(server):
    for path in ("/", "/api/config", "/api/chats", "/api/chats/claude/x", "/api/live?source=claude&id=x", "/api/packs/live",
                 "/api/map?source=claude&id=x", "/api/changed?source=claude&id=x", "/map/x/api/model", "/nothing"):
        for host in ("somewhere.example", f"somewhere.example:{server.server_address[1]}"):
            assert ask_as(server, host, path=path)[0] == 403, (host, path)


def test_a_page_that_points_its_name_here_starts_nothing(server, monkeypatch):
    begun = []
    for module, name in ((answers, "run_cursor"), (routes, "start_login"), (packs, "take"), (packs, "put_back"), (maps, "install")):
        monkeypatch.setattr(module, name, lambda *_, name=name: begun.append(name))
    for path in ("/api/generate", "/api/login", "/api/packs/take", "/api/packs/back", "/api/map/setup", "/map/x/mcp", "/nothing"):
        assert ask_as(server, "somewhere.example:7331", "POST", path, HELLO, Origin="http://somewhere.example:7331")[0] == 403, path
    assert begun == []


def test_the_name_is_checked_for_every_method(server):
    for method in ("HEAD", "OPTIONS", "PUT", "DELETE"):
        assert ask_as(server, "somewhere.example", method)[0] == 403, method
        assert ask_as(server, "localhost", method)[0] == 501, method


def test_a_name_that_only_looks_like_this_computer_is_refused(server):
    for host in (None, "", ":7331", "localhost.somewhere.example", "127.0.0.1.somewhere.example:7331", "somewhere.example:127.0.0.1", "localhost@somewhere.example",
                 "localhost:7331@somewhere.example", "[::1].somewhere.example", "[::1", "192.168.1.5:7331"):
        assert ask_as(server, host)[0] == 403, host


def test_the_names_of_this_computer_get_through_on_any_port(server):
    for host in ("127.0.0.1", "127.0.0.1:7331", "localhost", "localhost:9000", "LocalHost:7331", "[::1]", "[::1]:7331"):
        assert ask_as(server, host)[0] == 200, host
        assert ask_as(server, host, "POST", "/api/generate", {"prompt": ""}, Origin="http://" + host) == (400, '{"error": "empty prompt"}'), host
    status, body = ask_as(server, "localhost:7331", "POST", "/api/generate", HELLO, Origin="http://localhost:7331")
    assert status == 200 and "Hello from Cursor" in body


def test_more_names_can_be_allowed(server, monkeypatch):
    monkeypatch.setenv("LECTOR_HOSTS", "lector.example.com, My-Laptop:7331")
    for host in ("lector.example.com", "lector.example.com:443", "my-laptop:9000", "localhost:7331"):
        assert ask_as(server, host)[0] == 200
    for host in ("somewhere.example", "x.lector.example.com", "example.com", ""):
        status, body = ask_as(server, host)
        assert status == 403 and "LECTOR_HOSTS" in body


def test_a_refused_body_is_not_read_as_the_next_request(server):
    inner = b"GET /api/config HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"
    with socket.create_connection(server.server_address, timeout=10) as con:
        con.sendall(b"POST /api/generate HTTP/1.1\r\nHost: somewhere.example\r\nContent-Length: %d\r\n\r\n" % len(inner) + inner + inner)
        got = b""
        while piece := con.recv(65536):
            got += piece
    assert got.count(b"HTTP/1.1 ") == 1 and b" 403 " in got.split(b"\r\n")[0] and b"providers" not in got


def test_another_page_starts_nothing(server, monkeypatch):
    """It may send a POST here without reading the answer: no sign-in may begin and nobody's plan may be spent."""
    begun = []
    for module, name in ((answers, "run_cursor"), (answers, "run_claude"), (routes, "start_login"), (packs, "take"), (packs, "put_back"), (maps, "install"), (serve.settings, "save"),
                         (serve.exports, "take")):
        monkeypatch.setattr(module, name, lambda *_, name=name: begun.append(name))
    here = f"127.0.0.1:{server.server_address[1]}"
    for path in ("/api/generate", "/api/login", "/api/packs/take", "/api/packs/back", "/api/map/setup", "/api/settings", "/api/claude/export", "/map/x/mcp", "/nothing"):
        for origin in ("https://somewhere.example", "null", "http://127.0.0.1:1", "http://[broken"):
            assert ask_as(server, here, "POST", path, HELLO, Origin=origin) == (403, '{"error": "this request came from another page"}'), (path, origin)
    assert begun == []


def test_a_refused_post_of_another_page_carries_no_second_request(server):
    here = b"127.0.0.1:%d" % server.server_address[1]
    inner = b"POST /api/generate HTTP/1.1\r\nHost: " + here + b"\r\nContent-Length: 2\r\n\r\n{}"
    for head in (b"Content-Length: %d" % len(inner), b"Content-Length: 1", b"Transfer-Encoding: chunked", b"Content-Length: x"):
        with socket.create_connection(server.server_address, timeout=10) as con:
            con.sendall(b"POST /api/packs/take HTTP/1.1\r\nHost: " + here + b"\r\nOrigin: https://somewhere.example\r\n" + head + b"\r\n\r\n" + inner)
            got = b""
            try:
                while piece := con.recv(65536):
                    got += piece
            except ConnectionResetError:  # closed over bytes that nobody will read
                pass
        assert got.count(b"HTTP/1.1 ") <= 1 and b"empty prompt" not in got, head


def test_config_pins_cursor_model(server):
    status, body = get(server, "/api/config")
    data = json.loads(body)
    assert status == 200
    assert data["ok"] is True
    cursor = data["providers"]["cursor"]
    assert cursor["available"] is True
    assert cursor["model"] == "grok-4.7[context=256k,effort=low,fast=false]"
    assert cursor["label"] == "Grok 4.7 · Low · 256k"


def test_cursor_generate_streams_text_and_records_usage(server, tmp_path):
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "cursor"})
    assert status == 200
    assert "Hello from Cursor" in body
    assert "Hello Hello" not in body
    usage_line = [line for line in body.splitlines() if line.startswith("@@USAGE ")][-1]
    usage = json.loads(usage_line[len("@@USAGE "):])
    assert usage["provider"] == "cursor"
    assert usage["inputTokens"] == 11
    assert usage["outputTokens"] == 4
    assert usage["model"] == "Grok 4.7 · Low · 256k"

    argv = json.loads((tmp_path / "argv.json").read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == "grok-4.7[context=256k,effort=low,fast=false]"
    assert "--mode" in argv and argv[argv.index("--mode") + 1] == "ask"

    _, usage_body = get(server, "/api/usage?provider=cursor")
    view = json.loads(usage_body)
    assert view["provider"] == "cursor"
    assert view["today"]["inputTokens"] == 11
    assert view["today"]["outputTokens"] == 4
    assert view["today"]["calls"] == 1

    _, claude_body = get(server, "/api/usage?provider=claude")
    claude = json.loads(claude_body)
    assert claude["today"]["calls"] == 0


OFFERED = "auto, gpt-5.3-codex-low, gpt-5.3-codex-low-fast, gpt-5.2, composer-2.5, claude-opus-5-thinking-high, gpt-5.6-sol-high"


@pytest.mark.parametrize("groks, taken, label", [
    ("grok-4.7-high, grok-4.7-low-fast, grok-4.7-low, grok-5-low", "grok-4.7-low", "Grok 4.7 · Low"),
    ("grok-4.7", "grok-4.7", "Grok 4.7"),
    ("grok-4.6-low, grok-4.10-medium, grok-code-fast-1", "grok-4.10-medium", "Grok 4.10 · Medium"),
    ("", "auto", "Auto"),
])
def test_a_model_that_cursor_does_not_know_gives_way_to_one_that_it_offers(server, tmp_path, monkeypatch, groks, taken, label):
    asked = tmp_path / "asked"
    monkeypatch.setenv("FAKE_CURSOR_MODELS", OFFERED + (", " + groks if groks else ""))
    monkeypatch.setenv("FAKE_CURSOR_ASKED", str(asked))
    for _ in range(2):
        status, body = post(server, "/api/generate", HELLO)
        assert status == 200 and "Hello from Cursor" in body and "Cannot use" not in body
        assert json.loads(body.split("@@USAGE ")[1])["model"] == label
    assert asked.read_text(encoding="utf-8").split("\n")[:-1] == [signin.CURSOR_MODEL, taken, taken]  # refused once, then remembered
    cursor = json.loads(get(server, "/api/config")[1])["providers"]["cursor"]
    assert (cursor["model"], cursor["label"]) == (taken, label)
    assert json.loads(get(server, "/api/usage?provider=cursor")[1])["model"] == label


def test_a_refused_model_without_another_one_is_said_in_one_sentence(server, tmp_path, monkeypatch):
    monkeypatch.setenv("FAKE_CURSOR_MODELS", "gpt-5.2, composer-2.5")
    monkeypatch.setenv("FAKE_CURSOR_ASKED", str(tmp_path / "asked"))
    _, body = post(server, "/api/generate", HELLO)
    assert "Cursor does not offer the model grok-4.7," in json.loads(body.split("@@ERROR ")[1])["error"] and "composer" not in body


def test_claude_without_sign_in_does_not_call_cursor(server, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("LECTOR_CLAUDE", raising=False)
    use_claude(monkeypatch, None)
    signin.clear_status()
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude"})
    assert status == 502
    assert "Sign in to Claude" in body
    assert "Hello from Cursor" not in body
    _, usage_body = get(server, "/api/usage?provider=cursor")
    assert json.loads(usage_body)["today"]["calls"] == 0


def test_claude_cli_generate_uses_the_signed_in_plan(server, tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_claude.py")
    mark = tmp_path / "signed"
    mark.write_text("1", encoding="utf-8")
    monkeypatch.setenv("LECTOR_FAKE_CLAUDE_MARK", str(mark))
    use_claude(monkeypatch, str(fake))
    signin.clear_status()
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude", "tier": "quick"})
    assert status == 200
    assert "Hello from Claude" in body
    usage_line = [line for line in body.splitlines() if line.startswith("@@USAGE ")][-1]
    usage = json.loads(usage_line[len("@@USAGE "):])
    assert usage["provider"] == "claude"
    assert usage["inputTokens"] == 5
    assert usage["outputTokens"] == 3
    assert usage["cost"] == 0
    argv = json.loads((tmp_path / "argv.json").read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == answers.CLAUDE_QUICK
    assert argv[argv.index("--tools") + 1] == ""
    # the working model asks for the best model, without long thinking first
    status, body = post(server, "/api/generate", {"prompt": "Show it", "provider": "claude", "tier": "clear"})
    argv = json.loads((tmp_path / "argv.json").read_text(encoding="utf-8"))
    assert status == 200 and argv[argv.index("--model") + 1] == answers.CLAUDE_BEST and argv[argv.index("--effort") + 1] == "low"


def test_chats_show_prompts_and_hide_tool_results(server, tmp_path, monkeypatch):
    cursor = tmp_path / "cursor" / "demo" / "agent-transcripts" / "chat-1"
    cursor.mkdir(parents=True)
    (cursor / "chat-1.jsonl").write_text(
        "\n".join([
            json.dumps({"role": "user", "message": {"content": [{"type": "text", "text": "<user_query>\nFix the login button\n</user_query>"}]}}),
            json.dumps({"role": "assistant", "message": {"content": [{"type": "text", "text": "I will open the page."}, {"type": "tool_use", "name": "Read", "input": {"path": "a.py"}}]}}),
            json.dumps({"role": "assistant", "message": {"content": [{"type": "text", "text": "The button now starts sign-in."}]}}),
        ]),
        encoding="utf-8",
    )
    claude = tmp_path / "claude" / "demo"
    claude.mkdir(parents=True)
    (claude / "sess-1.jsonl").write_text(
        "\n".join([
            json.dumps({"type": "user", "message": {"role": "user", "content": "Where is the map?"}}),
            json.dumps({"type": "assistant", "message": {"id": "m1", "role": "assistant", "content": [{"type": "text", "text": "The map is the first view."}]}}),
            json.dumps({"type": "user", "message": {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content": "secret"}]}}),
        ]),
        encoding="utf-8",
    )
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "cursor"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "claude"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    titles = {item["title"] for item in data["chats"]}
    assert "Fix the login button" in titles
    assert "Where is the map?" in titles
    _, one = get(server, "/api/chats/cursor/chat-1")
    chat = json.loads(one)["chat"]
    assert chat["turns"][0]["text"] == "Fix the login button"
    assert "The button now starts sign-in." in chat["turns"][1]["text"]
    assert chat["turns"][1]["tools"] == ["Read"]
    _, other = get(server, "/api/chats/claude/sess-1")
    claude_chat = json.loads(other)["chat"]
    assert [turn["role"] for turn in claude_chat["turns"]] == ["user", "assistant"]
    assert "secret" not in json.dumps(claude_chat)


def test_editor_chats_are_listed_from_the_cursor_database(server, tmp_path, monkeypatch):
    import sqlite3

    db = tmp_path / "state.vscdb"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT)")
    chat_id = "composer-1"
    con.execute(
        "INSERT INTO cursorDiskKV VALUES (?, ?)",
        ("composerData:" + chat_id, json.dumps({
            "composerId": chat_id,
            "name": "Map the cancel flow",
            "createdAt": 1_700_000_000_000,
            "fullConversationHeadersOnly": [
                {"bubbleId": "b1", "type": 1},
                {"bubbleId": "b2", "type": 2},
            ],
        })),
    )
    con.execute(
        "INSERT INTO cursorDiskKV VALUES (?, ?)",
        ("bubbleId:composer-1:b1", json.dumps({"type": 1, "text": "Where does cancel start?"})),
    )
    con.execute(
        "INSERT INTO cursorDiskKV VALUES (?, ?)",
        ("bubbleId:composer-1:b2", json.dumps({"type": 2, "text": "Cancel starts in the form archive.", "toolFormerData": {"name": "Read"}})),
    )
    con.commit()
    con.close()
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(db))
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-projects"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "no-claude"))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    assert any(item["title"] == "Map the cancel flow" for item in data["chats"])
    _, one = get(server, "/api/chats/cursor/composer-1")
    chat = json.loads(one)["chat"]
    assert chat["turns"][0]["text"] == "Where does cancel start?"
    assert "Cancel starts in the form archive." in chat["turns"][1]["text"]
    assert chat["turns"][1]["tools"] == ["Read"]


def _claude_line(kind, text, session="sess"):
    return json.dumps({
        "type": kind,
        "sessionId": session,
        "cwd": "C:/work/shop",
        "message": {"role": kind, "content": text if kind == "user" else [{"type": "text", "text": text}]},
    })


def test_claude_chats_skip_copies_and_keep_each_session(server, tmp_path, monkeypatch):
    root = tmp_path / "claude"
    project = root / "C--work-shop"
    project.mkdir(parents=True)
    first = "Please explain the archive cancel flow in this project"
    (project / "sess-old.jsonl").write_text(
        "\n".join([_claude_line("user", first, "sess-old"), _claude_line("assistant", "Cancel starts in the form.", "sess-old")]),
        encoding="utf-8",
    )
    (project / "sess-new.jsonl").write_text(
        "\n".join([
            _claude_line("user", first, "sess-new"),
            _claude_line("assistant", "Cancel starts in the form.", "sess-new"),
            _claude_line("user", "Where does retry stop?", "sess-new"),
            _claude_line("assistant", "Retry stops at the archive gate.", "sess-new"),
        ]),
        encoding="utf-8",
    )
    (project / "sess-other.jsonl").write_text(
        "\n".join([_claude_line("user", "Show the billing export path", "sess-other"), _claude_line("assistant", "Export starts in Billing.", "sess-other")]),
        encoding="utf-8",
    )
    (project / "audit.jsonl").write_text(_claude_line("user", "audit noise", "audit") + "\n", encoding="utf-8")
    (project / "agent-worker.jsonl").write_text(
        "\n".join([_claude_line("user", first, "agent-worker"), _claude_line("assistant", "subagent copy", "agent-worker")]),
        encoding="utf-8",
    )
    nested = project / "sess-new" / "subagents"
    nested.mkdir(parents=True)
    (nested / "agent-1.jsonl").write_text(_claude_line("user", "hidden subagent", "agent-1") + "\n", encoding="utf-8")

    desktop = tmp_path / "desktop"
    transcript = desktop / "local-agent-mode-sessions" / "acct" / "ws" / "local_desk" / ".claude" / "projects" / "-sessions-demo"
    transcript.mkdir(parents=True)
    (transcript / "cli-desk.jsonl").write_text(
        "\n".join([_claude_line("user", "Open the desktop session list", "cli-desk"), _claude_line("assistant", "The desktop session is here.", "cli-desk")]),
        encoding="utf-8",
    )
    meta_dir = desktop / "claude-code-sessions" / "acct" / "ws"
    meta_dir.mkdir(parents=True)
    (meta_dir / "local_desk.json").write_text(json.dumps({
        "cliSessionId": "cli-desk",
        "title": "Desktop session list",
        "cwd": "C:/work/shop",
        "lastActivityAt": 1_700_000_100_000,
    }), encoding="utf-8")

    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(root))
    monkeypatch.setenv("LECTOR_CLAUDE_DESKTOP", str(desktop))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    claude = [item for item in data["chats"] if item["source"] == "claude"]
    ids = {item["id"] for item in claude}
    titles = {item["title"] for item in claude}
    assert ids == {"sess-new", "sess-other", "cli-desk"}
    assert "Show the billing export path" in titles
    assert "Desktop session list" in titles
    assert "audit noise" not in titles
    assert "hidden subagent" not in titles
    _, opened = get(server, "/api/chats/claude/sess-new")
    chat = json.loads(opened)["chat"]
    assert any(turn["text"] == "Where does retry stop?" for turn in chat["turns"])
    _, desk = get(server, "/api/chats/claude/cli-desk")
    desktop_chat = json.loads(desk)["chat"]
    assert desktop_chat["title"] == "Desktop session list"
    assert desktop_chat["turns"][0]["text"] == "Open the desktop session list"


def test_a_long_title_ends_at_a_word():
    from conversations.turns import display_title

    assert display_title("Napraw koszyk") == "Napraw koszyk"
    title = display_title("Klienci mają móc anulować zamówienie, dopóki nie zostało wysłane. Dodaj to i zadbaj o zwrot pieniędzy.")
    assert title == "Klienci mają móc anulować zamówienie, dopóki nie zostało wysłane. Dodaj to i zadbaj o…"


def test_chat_list_hides_ids_and_wake_tags(server, tmp_path, monkeypatch):
    import sqlite3

    claude = tmp_path / "claude" / "demo"
    claude.mkdir(parents=True)
    wake = (
        '<wake reason="mention" current-time="2026-11-29T17:08:17Z">'
        '<project id="chan_example">Popraw liste czatow</project></wake>'
    )
    (claude / "sess-wake.jsonl").write_text(
        "\n".join([
            _claude_line("user", wake, "sess-wake"),
            _claude_line("assistant", "Lista pokazuje zwykle tytuly.", "sess-wake"),
        ]),
        encoding="utf-8",
    )
    db = tmp_path / "state.vscdb"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT)")
    empty_id = "44444444-4444-4444-8444-444444444444"
    con.execute(
        "INSERT INTO cursorDiskKV VALUES (?, ?)",
        ("composerData:" + empty_id, json.dumps({
            "composerId": empty_id,
            "name": "",
            "createdAt": 1_700_000_000_000,
            "fullConversationHeadersOnly": [],
        })),
    )
    con.commit()
    con.close()
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(db))
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-projects"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "claude"))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    titles = [item["title"] for item in data["chats"]]
    assert "Popraw liste czatow" in titles
    assert empty_id not in titles
    assert not any(title.startswith("<wake") or title.startswith("<project") for title in titles)
    _, opened = get(server, "/api/chats/claude/sess-wake")
    chat = json.loads(opened)["chat"]
    assert chat["title"] == "Popraw liste czatow"
    assert chat["turns"][0]["text"] == "Popraw liste czatow"
    assert "<wake" not in json.dumps(chat)


def _varint(value):
    out = bytearray()
    while value > 0x7F:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    out.append(value)
    return bytes(out)


def _pb_bytes(field, payload):
    return _varint((field << 3) | 2) + _varint(len(payload)) + payload


def test_agent_sessions_and_claude_web_chats_are_listed(server, tmp_path, monkeypatch):
    import hashlib
    import sqlite3

    sessions = tmp_path / "sessions"
    session = sessions / "agent-scope-1"
    session.mkdir(parents=True)
    user = json.dumps({
        "role": "user",
        "content": [{"type": "text", "text": "<timestamp>now</timestamp>\n<user_query>\nAgent UI aesthetic and graphics\n</user_query>"}],
    }).encode("utf-8")
    assistant = json.dumps({
        "role": "assistant",
        "content": [{"type": "text", "text": "The agent window uses a light list."}],
    }).encode("utf-8")
    user_id = hashlib.sha256(user).hexdigest()
    assistant_id = hashlib.sha256(assistant).hexdigest()
    root = _pb_bytes(1, bytes.fromhex(user_id)) + _pb_bytes(1, bytes.fromhex(assistant_id))
    root_id = hashlib.sha256(root).hexdigest()
    db = session / "session.sqlite"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE ItemTable (key TEXT UNIQUE, value BLOB)")
    con.execute("CREATE TABLE cursorDiskKV (key TEXT UNIQUE, value BLOB)")
    con.execute(
        "INSERT INTO ItemTable VALUES (?, ?)",
        ("agentHost:sessionManifest", json.dumps({"sessionId": "agent-scope-1", "latestRootBlobIdHex": root_id})),
    )
    for blob_id, payload in ((user_id, user), (assistant_id, assistant), (root_id, root)):
        con.execute("INSERT INTO cursorDiskKV VALUES (?, ?)", ("agentKv:blob:" + blob_id, payload))
    con.commit()
    con.close()
    (session / "meta.json").write_text(json.dumps({
        "schemaVersion": 1,
        "sessionId": "agent-scope-1",
        "title": "Agent UI aesthetic and graphics",
        "updatedAtMs": 1_700_000_200_000,
        "workspacePaths": ["C:/work/shop"],
        "latestRootBlobIdHex": root_id,
    }), encoding="utf-8")

    web = tmp_path / "claude-web.json"
    web.write_text(json.dumps({
        "clientState": {
            "queries": [
                {
                    "queryKey": ["chat_conversation_list", "org", "infinite", {"starred": None, "archived": False}],
                    "state": {"data": {"pages": [{"data": [
                        {"uuid": "11111111-1111-4111-8111-111111111111", "name": "Scope vs transient", "updated_at": "2026-12-22T10:00:00Z"},
                        {"uuid": "22222222-2222-4222-8222-222222222222", "name": "Plan the release", "updated_at": "2026-12-21T10:00:00Z"},
                    ]}]}},
                },
                {
                    "queryKey": ["chat_conversation_tree", "11111111-1111-4111-8111-111111111111"],
                    "state": {"data": {
                        "uuid": "11111111-1111-4111-8111-111111111111",
                        "chat_messages": [
                            {"sender": "human", "text": "Scope vs transient", "content": [{"type": "text", "text": "Scope vs transient"}]},
                            {"sender": "assistant", "text": "A scope ends with the block.", "content": [{"type": "text", "text": "A scope ends with the block."}]},
                        ],
                    }},
                },
            ]
        }
    }), encoding="utf-8")

    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "no-claude"))
    monkeypatch.setenv("LECTOR_GROK_SESSIONS", str(sessions))
    monkeypatch.setenv("LECTOR_CLAUDE_WEB", str(web))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    titles = {item["title"] for item in data["chats"]}
    assert "Agent UI aesthetic and graphics" in titles
    assert "Scope vs transient" in titles
    assert "Plan the release" in titles
    _, opened = get(server, "/api/chats/cursor/agent-scope-1")
    chat = json.loads(opened)["chat"]
    assert chat["turns"][0]["text"] == "Agent UI aesthetic and graphics"
    assert "light list" in chat["turns"][1]["text"]
    _, scope = get(server, "/api/chats/claude/11111111-1111-4111-8111-111111111111")
    claude = json.loads(scope)["chat"]
    assert claude["title"] == "Scope vs transient"
    assert claude["turns"][0]["text"] == "Scope vs transient"
    assert "scope ends" in claude["turns"][1]["text"]


def test_claude_titles_survive_a_missing_browser_blob(tmp_path):
    from conversations.sources import claude_web

    leveldb = tmp_path / "https_claude.ai_0.indexeddb.leveldb"
    leveldb.mkdir()
    (leveldb / "000003.log").write_text(
        '{"uuid":"11111111-1111-4111-8111-111111111111","name":"Scope vs transient","updated_at":"2026-12-22T10:00:00Z"}',
        encoding="utf-8",
    )
    cache = claude_web._scan_claude_files(leveldb, tmp_path / "https_claude.ai_0.indexeddb.blob")
    rows = claude_web._claude_list_rows(cache)
    assert rows[0]["name"] == "Scope vs transient"
    assert rows[0]["uuid"] == "11111111-1111-4111-8111-111111111111"


def test_grok_cli_sessions_are_listed(server, tmp_path, monkeypatch):
    session = tmp_path / "cli" / "work" / "cli-scope-1"
    session.mkdir(parents=True)
    (session / "summary.json").write_text(json.dumps({
        "generated_title": "Pull request analysis plan",
        "cwd": "C:/work/shop",
    }), encoding="utf-8")
    (session / "chat_history.jsonl").write_text(
        json.dumps({"role": "user", "content": "Pull request analysis plan"}) + "\n"
        + json.dumps({"role": "assistant", "content": "The plan starts from the diff."}) + "\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "no-claude"))
    monkeypatch.setenv("LECTOR_GROK_CLI", str(tmp_path / "cli"))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    titles = {item["title"] for item in data["chats"]}
    assert "Pull request analysis plan" in titles
    _, opened = get(server, "/api/chats/cursor/cli-scope-1")
    chat = json.loads(opened)["chat"]
    assert chat["turns"][0]["text"] == "Pull request analysis plan"
    assert "diff" in chat["turns"][1]["text"]


def test_molten_cursor_sessions_are_listed(server, tmp_path, monkeypatch):
    import sqlite3

    index = tmp_path / "molten-search-index.sqlite"
    con = sqlite3.connect(index)
    con.execute(
        "CREATE TABLE sessions (id INTEGER, session_id TEXT, title TEXT, updated_at INTEGER, workspace TEXT, side_chat INTEGER)"
    )
    con.execute(
        "CREATE TABLE turns (session INTEGER, turn INTEGER, user TEXT, steps TEXT)"
    )
    con.execute(
        "INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?)",
        (208, "bc-55555555-5555-4555-8555-555555555555", "Kolejka czy cron", 1_700_000_300_000, "example/shop-demo", 0),
    )
    con.execute(
        "INSERT INTO turns VALUES (?, ?, ?, ?)",
        (208, 1, "Kolejka czy cron", '[{"text":"Kolejka jest lepszym wyborem na co dzien."}]'),
    )
    con.commit()
    con.close()
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "no-claude"))
    monkeypatch.setenv("LECTOR_MOLTEN_INDEX", str(index))
    status, body = get(server, "/api/chats")
    data = json.loads(body)
    assert status == 200
    titles = {item["title"] for item in data["chats"]}
    assert "Kolejka czy cron" in titles
    _, opened = get(server, "/api/chats/cursor/bc-55555555-5555-4555-8555-555555555555")
    chat = json.loads(opened)["chat"]
    assert chat["title"] == "Kolejka czy cron"
    assert chat["turns"][0]["text"] == "Kolejka czy cron"
    assert "Kolejka jest lepszym" in chat["turns"][1]["text"]


def test_molten_chat_reads_prompt_and_reply_text(server, tmp_path, monkeypatch):
    import sqlite3

    index = tmp_path / "molten" / "molten-search-index.sqlite"
    index.parent.mkdir()
    digest = "ab" * 32
    blob = index.parent / "cloud-blobs" / "account" / digest[:2]
    blob.mkdir(parents=True)
    prompt = "poszukaj faktur"
    payload = prompt.encode("utf-8")
    (blob / digest).write_bytes(bytes([0x0A, len(payload)]) + payload)
    con = sqlite3.connect(index)
    con.execute(
        "CREATE TABLE sessions (id INTEGER, session_id TEXT, title TEXT, updated_at INTEGER, workspace TEXT, side_chat INTEGER)"
    )
    con.execute("CREATE TABLE turns (session INTEGER, turn INTEGER, blob TEXT, user TEXT, steps BLOB)")
    con.execute("CREATE TABLE messages (id INTEGER PRIMARY KEY, session INTEGER, turn INTEGER, idx INTEGER)")
    con.execute("CREATE TABLE bodies_content (id INTEGER PRIMARY KEY, c0 TEXT)")
    con.execute(
        "INSERT INTO sessions VALUES (?, ?, ?, ?, ?, ?)",
        (214, "bc-66666666-6666-4666-8666-666666666666", "Invoice search", 1_700_000_300_000, "shop-demo", 0),
    )
    con.execute(
        "INSERT INTO turns VALUES (?, ?, ?, ?, ?)",
        (214, 0, "ca" * 32, digest, b"\xb8\x3c\xde\xcd"),
    )
    con.execute("INSERT INTO messages VALUES (?, ?, ?, ?)", (6863, 214, 0, 0))
    con.execute("INSERT INTO messages VALUES (?, ?, ?, ?)", (6864, 214, 0, 2))
    con.execute("INSERT INTO bodies_content VALUES (?, ?)", (6863, prompt))
    con.execute("INSERT INTO bodies_content VALUES (?, ?)", (6864, "Znalazlem kilka faktur."))
    con.commit()
    con.close()
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "no-claude"))
    monkeypatch.setenv("LECTOR_MOLTEN_INDEX", str(index))
    _, opened = get(server, "/api/chats/cursor/bc-66666666-6666-4666-8666-666666666666")
    chat = json.loads(opened)["chat"]
    assert chat["turns"][0]["text"] == prompt
    assert chat["turns"][1]["text"] == "Znalazlem kilka faktur."
    assert digest not in json.dumps(chat)


def test_login_starts_cursor_sign_in(server):
    status, body = post(server, "/api/login", {"provider": "cursor"})
    assert status == 200
    data = json.loads(body)
    assert data["ok"] is True
    assert data["login"]["state"] in ("installing", "waiting", "done")


def test_the_settings_shared_with_the_map(server, tmp_path, monkeypatch):
    monkeypatch.setenv("ARCHLENS_SETTINGS", str(tmp_path / "settings.json"))
    assert json.loads(get(server, "/api/settings")[1]) == {"ok": True, "settings": {}}
    assert json.loads(post(server, "/api/settings", {"look": "grafit"})[1])["settings"] == {"look": "grafit"}
    assert post(server, "/api/settings", {"look": "neon"})[0] == 400
    req = urllib.request.Request("http://%s:%s/api/settings" % server.server_address, data=b'{"look":"kolaz"}', headers={"Origin": "https://example.com"})
    with pytest.raises(urllib.error.HTTPError) as refused:
        urllib.request.urlopen(req, timeout=10)
    assert refused.value.code == 403
    assert json.loads(get(server, "/api/settings")[1])["settings"] == {"look": "grafit"}


def test_another_program_on_the_port_is_not_taken_for_lector(tmp_path):
    class Other(BaseHTTPRequestHandler):
        said = 404

        def do_GET(self):
            body = json.dumps({"app": "lector"}).encode()
            self.send_response(self.said)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Other)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]
    env = {**os.environ, "LECTOR_PORT": str(port), "HOME": str(tmp_path), "USERPROFILE": str(tmp_path), "PYTHONIOENCODING": "utf-8"}
    start = lambda: subprocess.run([sys.executable, str(Path(serve.__file__))], env=env, capture_output=True, text=True, encoding="utf-8", timeout=60)  # noqa: E731
    try:
        got = start()
        assert got.returncode == 1 and f"port {port} is taken" in got.stderr and f"LECTOR_PORT to {port + 1}" in got.stderr
        assert "Traceback" not in got.stderr and "already running" not in got.stdout
        Other.said = 200
        got = start()
        assert got.returncode == 0 and "already running" in got.stdout
    finally:
        server.shutdown()
        server.server_close()


def test_the_page_is_one_file_that_needs_no_node(server):
    here = f"http://127.0.0.1:{server.server_address[1]}"
    page = urllib.request.urlopen(here + "/").read().decode("utf-8")
    assert page == serve.INDEX.read_bytes().decode("utf-8") == urllib.request.urlopen(here + "/next").read().decode("utf-8")  # the address that it had while it was written still leads to it
    assert '<div id="root"></div>' in page and 'data-look="kolaz"' in page and 'id="claude-artifacts-manifest"' in page
    assert not [tag for tag in ('<script type="module" src=', '<script src=', '<link rel="modulepreload"', '<link rel="stylesheet" crossorigin', "/src/main.tsx") if tag in page]


@pytest.mark.parametrize("path, size, code, why", [("/look/x", 200_001, 400, "invalid JSON"), ("/api/login", 4001, 413, "request too large"), ("/api/packs/take", 4001, 400, "which pack?"), ("/api/settings", 400_001, 400, "too large"),
                                                   ("/api/day", 1_000_001, 413, "too large"), ("/api/generate", 2_000_001, 413, "prompt too large"), ("/api/login", "x", 400, "invalid JSON")])
def test_a_request_with_too_much_in_it_is_refused_and_its_rest_is_no_request(server, path, size, code, why):
    here = b"127.0.0.1:%d" % server.server_address[1]
    inner = b"GET /api/config HTTP/1.1\r\nHost: " + here + b"\r\n\r\n"
    body = b" " * (size - len(inner)) + inner if isinstance(size, int) else inner
    with socket.create_connection(server.server_address, timeout=20) as con:
        con.sendall(b"POST " + path.encode() + b" HTTP/1.1\r\nHost: " + here + b"\r\nContent-Length: " + str(size).encode() + b"\r\n\r\n" + body)
        got = b""
        try:
            while piece := con.recv(65536):
                got += piece
        except ConnectionResetError:
            pass
    assert got.count(b"HTTP/1.1 ") == 1 and got.split(b" ")[1] == str(code).encode() and json.loads(got.split(b"\r\n\r\n")[1]) == {"error": why}


def test_every_address_belongs_to_one_feature():
    with pytest.raises(ValueError, match="/api/chats"):
        serve.gathered({"/api/chats": print}, {"/api/chats": print})
    assert {"/api/chats", "/api/days", "/api/projects", "/api/trees", "/map/"} <= set(serve.ROUTES["GET"]) and {"/api/generate", "/look/", "/api/claude/sync"} <= set(serve.ROUTES["POST"])
