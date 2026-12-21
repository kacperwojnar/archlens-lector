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
    serve._status_cache = None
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


def test_claude_without_key_does_not_call_cursor(server, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    status, body = post(server, "/api/generate", {"prompt": "Say hello", "provider": "claude"})
    assert status == 502
    assert "ANTHROPIC_API_KEY" in body
    assert "Hello from Cursor" not in body
    _, usage_body = get(server, "/api/usage?provider=cursor")
    assert json.loads(usage_body)["today"]["calls"] == 0
