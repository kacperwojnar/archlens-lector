"""Packs from the archlens map: an open Lector hears about them, and exactly one Lector takes each."""
import json
import threading
import time
import urllib.error
import urllib.request

import pytest

from explain import packs
from test_serve import get, post, server  # noqa: F401  (the running server)


@pytest.fixture
def outbox(tmp_path, monkeypatch):
    box = tmp_path / "outbox"
    monkeypatch.setenv("ARCHLENS_OUTBOX", str(box))

    def put(name, **more):
        box.mkdir(exist_ok=True)
        item = {"id": name, "title": "Ask: AgentPass", "focus": "co robi?", "lang": "pl", "material": "class AgentPass {}", "createdAt": "2026-01-01T10:00:00Z", **more}
        (box / (name + ".json")).write_text(json.dumps(item), encoding="utf-8")
        return box

    return put


def listen(httpd, seconds):
    """The events an open page gets in this time."""
    got, host_port = [], httpd.server_address
    with urllib.request.urlopen("http://%s:%s/api/packs/live" % host_port, timeout=10) as res:
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            line = res.readline().decode()
            if line.startswith("event:"):
                got.append((line[7:].strip(), json.loads(res.readline().decode()[6:])))
    return got


def test_an_open_page_hears_about_a_pack_and_the_server_says_that_a_page_is_open(server, outbox):  # noqa: F811
    assert json.loads(get(server, "/api/packs")[1]) == {"ok": True, "lector": True, "pages": 0}
    got = []
    page = threading.Thread(target=lambda: got.extend(listen(server, 2.6)))
    page.start()
    time.sleep(.5)
    assert json.loads(get(server, "/api/packs")[1])["pages"] == 1
    outbox("20260101-1")
    page.join()
    lists = [data["packs"] for event, data in got if event == "packs"]
    assert lists[0] == [] and lists[1][0]["title"] == "Ask: AgentPass" and "material" not in lists[1][0]
    end = time.monotonic() + 9
    while packs.pages() and time.monotonic() < end:
        time.sleep(.1)
    assert packs.pages() == 0


def test_one_lector_takes_a_pack_and_can_put_it_back(server, outbox):  # noqa: F811
    box = outbox("20260101-1")
    status, body = post(server, "/api/packs/take", {"id": "20260101-1"})
    assert status == 200 and json.loads(body)["pack"]["material"] == "class AgentPass {}"
    assert (box / "sent" / "20260101-1.json").is_file() and packs.waiting() == []
    assert post(server, "/api/packs/take", {"id": "20260101-1"})[0] == 404
    assert post(server, "/api/packs/back", {"id": "20260101-1"})[0] == 200 and len(packs.waiting()) == 1
    assert post(server, "/api/packs/take", {"id": "../../usage"})[0] == 404 and post(server, "/api/packs/take", {"id": "../"})[0] == 400


def test_another_page_cannot_take_a_pack(server, outbox):  # noqa: F811
    outbox("20260101-1")
    req = urllib.request.Request("http://%s:%s/api/packs/take" % server.server_address, data=b'{"id":"20260101-1"}', headers={"Origin": "https://example.com"})
    with pytest.raises(urllib.error.HTTPError) as got:
        urllib.request.urlopen(req, timeout=5)
    assert got.value.code == 403 and len(packs.waiting()) == 1


def test_a_broken_file_does_not_hide_the_others(outbox):
    box = outbox("20260101-1")
    (box / "20260102-2.json").write_text("{", encoding="utf-8")
    outbox("20260103-3", title="newer")
    assert [item["title"] for item in packs.waiting()] == ["newer", "Ask: AgentPass"]
