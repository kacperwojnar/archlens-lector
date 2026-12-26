"""Which requests a local server answers.

A server on 127.0.0.1 can be reached only from this computer, but the browser on this computer opens pages of strangers.
Two things such a page can try:

* It points its own name at 127.0.0.1 (DNS rebinding). The browser then takes this server for that page's own site and lets
  the page read the answers. The request still carries the page's name in Host, so any other name is refused.
* It sends a request here from its own address. It cannot read the answer, but a POST would still do something: start a
  sign-in or spend somebody's plan. The browser puts the page's address in Origin, so a POST from another address is refused.

Both are checked before any do_… method runs, so a new address of the server is covered without a line of its own.
"""
from __future__ import annotations

import json
import os
import re
import socket
import socketserver
from http.server import ThreadingHTTPServer
from urllib.parse import urlparse

LOOPBACK = frozenset(("127.0.0.1", "localhost", "[::1]"))
ONLY_READ = frozenset(("GET", "HEAD", "OPTIONS"))
_HOST = re.compile(r"(\[[0-9a-f:.]+\]|[^\s:/@\[\]]+)(?::\d*)?")
_BODY = 2_000_000


class TooLarge(ValueError):
    """A request with more in it than its address takes."""


def read_json(handler, most: int) -> object:
    """What a request carries, {} when that is nothing. Raises TooLarge above most bytes and ValueError when it is no JSON."""
    said = handler.headers.get("Content-Length") or "0"
    size = int(said) if said.isdecimal() else -1
    if not 0 <= size <= most:
        # What is left unread would be taken for the next request, so the connection ends here. A part is read all the same: closing over
        # unread bytes can lose the answer.
        handler.close_connection = True
        handler.rfile.read(min(max(size, 0), _BODY))
        raise TooLarge("too large") if size > most else ValueError("how long is it?")
    return json.loads(handler.rfile.read(size) or b"{}")


class Server(ThreadingHTTPServer):
    """The server of both apps. It differs from the one in Python in two places:

    * Python asks the network for the full name of this computer before it answers anything. Nobody needs that name here, and
      on a Mac the question can take longer than the browser is ready to wait.
    * Python lets a second server take the same port on Windows. Both then run, and the old one goes on answering with old
      pages. Here the port belongs to one server, and the second one says that it is taken.
    """

    allow_reuse_address = os.name != "nt"

    def server_bind(self) -> None:
        if os.name == "nt":
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


def name_in(host: str) -> str:
    """The name in a Host header, without its port; empty when it is not one."""
    found = _HOST.fullmatch(host.strip().lower())
    return found.group(1) if found else ""


def same_site(headers) -> bool:
    """False for a request that another web page sent to this computer. Programs send no Origin."""
    origin = headers.get("Origin")
    try:
        return not origin or urlparse(origin).netloc.lower() == (headers.get("Host") or "").strip().lower()
    except ValueError:
        return False


class OwnNames:
    """Put before BaseHTTPRequestHandler: refuses a request for another name, and a change asked for by another page."""

    names_from = ""  # the environment variable with more names, separated by commas
    names: tuple[str, ...] = ()

    def answers_to(self, host: str) -> bool:
        more = re.split(r"[\s,]+", os.environ.get(self.names_from) or "")
        own = {name_in(name) for name in (*self.names, self.server.server_address[0], *more)} - {""}
        return name_in(host) in LOOPBACK | own

    def parse_request(self) -> bool:
        if not super().parse_request():
            return False
        if not self.answers_to(self.headers.get("Host") or ""):
            return self._refuse(f"This server answers only to 127.0.0.1 and localhost. To open it under another name, start it with that name in {self.names_from}")
        if self.command not in ONLY_READ and not same_site(self.headers) and not self.friend():
            return self._refuse("this request came from another page")
        return True

    def friend(self) -> bool:
        """True for a request from an address that is not a page of this server and may change something all the same."""
        return False

    def _refuse(self, why: str) -> bool:
        # Left unread, the body would be taken for the next request on this connection, with headers of its own choice. The
        # connection is closed as well; the body is read first because closing over unread bytes can lose the answer.
        size = self.headers.get("Content-Length") or ""
        if size.isdecimal():
            self.rfile.read(min(int(size), _BODY))
        body = json.dumps({"error": why}).encode("utf-8")
        self.send_response(403)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)
        return False
