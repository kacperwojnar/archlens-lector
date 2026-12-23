"""The names a local server answers to.

A server on 127.0.0.1 can be reached only from this computer, but the browser on this computer opens pages of strangers.
Such a page can point its own name at 127.0.0.1 (DNS rebinding); the browser then takes this server for that page's own
site and lets the page read the answers. The request still carries the page's name in Host, so any other name is refused.

lector/hosts.py is a plain copy of this file; edit archlens/archlens/hosts.py, then run lector/sync_press.py.
"""
from __future__ import annotations

import os
import re

LOOPBACK = frozenset(("127.0.0.1", "localhost", "[::1]"))
_HOST = re.compile(r"(\[[0-9a-f:.]+\]|[^\s:/@\[\]]+)(?::\d*)?")
_BODY = 2_000_000


def name_in(host: str) -> str:
    """The name in a Host header, without its port; empty when it is not one."""
    found = _HOST.fullmatch(host.strip().lower())
    return found.group(1) if found else ""


class OwnNames:
    """Put before BaseHTTPRequestHandler: refuses a request for another name, whatever its method, before any do_… runs."""

    names_from = ""  # the environment variable with more names, separated by commas
    names: tuple[str, ...] = ()

    def answers_to(self, host: str) -> bool:
        more = re.split(r"[\s,]+", os.environ.get(self.names_from) or "")
        own = {name_in(name) for name in (*self.names, self.server.server_address[0], *more)} - {""}
        return name_in(host) in LOOPBACK | own

    def parse_request(self) -> bool:
        if not super().parse_request():
            return False
        if self.answers_to(self.headers.get("Host") or ""):
            return True
        # Left unread, the body would be taken for the next request on this connection, with a Host of its own choice.
        # send_error closes the connection as well; it is read first because closing over unread bytes can lose the answer.
        size = self.headers.get("Content-Length") or ""
        if size.isdecimal():
            self.rfile.read(min(int(size), _BODY))
        self.send_error(403, explain=f"This server answers only to 127.0.0.1 and localhost. To open it under another name, start it with that name in {self.names_from}")
        return False
