"""Explain in Lector: when nobody reads the outbox, the map starts the Lector beside it."""
import http.server
import os
import socket
import threading

import pytest

from archlens import open_lector as lector


@pytest.fixture
def port(monkeypatch, tmp_path):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        number = s.getsockname()[1]
    monkeypatch.setenv("LECTOR_PORT", str(number))
    monkeypatch.setenv("ARCHLENS_OUTBOX", str(tmp_path / "outbox"))
    monkeypatch.setattr(lector, "_proc", None)
    yield number
    lector._stop()
    if lector._proc:
        lector._proc.wait(10)


def test_lector_is_started_once(port):
    first = lector.ready()
    assert first == {"url": f"http://127.0.0.1:{port}/", "pages": 0, "started": True}
    proc = lector._proc
    assert lector.ready() == {"url": f"http://127.0.0.1:{port}/", "pages": 0} and lector._proc is proc


def test_an_old_lector_is_named(port):
    class Old(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            self.send_error(404)

        def log_message(self, *args):
            pass

    old = http.server.ThreadingHTTPServer(("127.0.0.1", port), Old)
    threading.Thread(target=old.serve_forever, daemon=True).start()
    got = lector.ready()
    old.shutdown()
    old.server_close()
    assert "older Lector" in got["why"] and "url" not in got and lector._proc is None


def test_without_lector_beside_it(port, monkeypatch, tmp_path):
    monkeypatch.setenv("ARCHLENS_LECTOR", str(tmp_path))
    assert lector.ready() == {"why": ""}


def test_a_lector_that_cannot_start_does_not_hold_the_map(port, monkeypatch, tmp_path):
    (tmp_path / "serve.py").write_text("raise SystemExit(1)")
    monkeypatch.setenv("ARCHLENS_LECTOR", str(tmp_path))
    assert "did not start" in lector.ready()["why"] and os.path.isdir(tmp_path)
