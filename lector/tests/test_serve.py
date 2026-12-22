import json
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import serve


@pytest.fixture
def server(tmp_path, monkeypatch):
    fake = Path(__file__).with_name("fake_agent.py")
    monkeypatch.setenv("LECTOR_CURSOR_AGENT", str(fake))
    monkeypatch.setenv("LECTOR_USAGE", str(tmp_path / "usage.json"))
    monkeypatch.setattr(serve, "USAGE_PATH", tmp_path / "usage.json")
    monkeypatch.setattr(serve, "find_claude", lambda: None)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    serve._status_cache = None
    serve._claude_cache = None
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


def test_config_pins_cursor_model(server):
    status, body = get(server, "/api/config")
    data = json.loads(body)
    assert status == 200
    assert data["ok"] is True
    cursor = data["providers"]["cursor"]
    assert cursor["available"] is True
    assert cursor["model"] == "grok-4.7[context=256k,effort=low,fast=false]"
    assert cursor["label"] == "Grok 4.7 · Low · 256k"


def test_cursor_generate_streams_text_and_records_usage(server):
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

    argv = json.loads(Path(__file__).with_name("fake_agent_argv.json").read_text(encoding="utf-8"))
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


def test_claude_without_sign_in_does_not_call_cursor(server, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("LECTOR_CLAUDE", raising=False)
    monkeypatch.setattr(serve, "find_claude", lambda: None)
    serve._claude_cache = None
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
    monkeypatch.setattr(serve, "find_claude", lambda: str(fake))
    serve._claude_cache = None
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude", "tier": "quick"})
    assert status == 200
    assert "Hello from Claude" in body
    usage_line = [line for line in body.splitlines() if line.startswith("@@USAGE ")][-1]
    usage = json.loads(usage_line[len("@@USAGE "):])
    assert usage["provider"] == "claude"
    assert usage["inputTokens"] == 5
    assert usage["outputTokens"] == 3
    assert usage["cost"] == 0
    argv = json.loads(Path(__file__).with_name("fake_claude_argv.json").read_text(encoding="utf-8"))
    assert argv[argv.index("--model") + 1] == serve.CLAUDE_QUICK
    assert argv[argv.index("--tools") + 1] == ""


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


def test_login_starts_cursor_sign_in(server):
    status, body = post(server, "/api/login", {"provider": "cursor"})
    assert status == 200
    data = json.loads(body)
    assert data["ok"] is True
    assert data["login"]["state"] in ("installing", "waiting", "done")
