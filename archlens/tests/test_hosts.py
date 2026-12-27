"""The server both apps run on: it starts at once, and its port is its own."""
import socket
from http.server import BaseHTTPRequestHandler

import pytest

from archlens import server
from archlens.shared.hosts import Server


def test_the_start_does_not_ask_the_network_for_a_name(monkeypatch):
    def slow(*args):
        raise AssertionError("on a Mac this question can take half a minute")

    monkeypatch.setattr(socket, "getfqdn", slow)
    with Server(("127.0.0.1", 0), BaseHTTPRequestHandler) as one:
        assert one.server_name == "127.0.0.1" and one.server_port == one.server_address[1]


def test_two_servers_never_share_a_port():
    """On Windows they could, and the old one went on answering with old pages."""
    with Server(("127.0.0.1", 0), BaseHTTPRequestHandler) as one:
        with pytest.raises(OSError):
            Server(one.server_address, BaseHTTPRequestHandler)


def test_a_taken_port_is_named(tmp_path, monkeypatch):
    monkeypatch.setattr(server.projects, "opened", lambda root: None)
    (tmp_path / "a.cs").write_text("class A {}", encoding="utf-8")
    with Server(("127.0.0.1", 0), BaseHTTPRequestHandler) as one:
        with pytest.raises(SystemExit) as told:
            server.serve(str(tmp_path), port=one.server_port, open_browser=False)
    assert f"port {one.server_port} is taken" in str(told.value) and f"--port {one.server_port + 1}" in str(told.value)
