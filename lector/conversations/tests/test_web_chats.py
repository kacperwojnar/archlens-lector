"""Conversations from claude.ai: the browser has every title, but the text only of those opened lately."""
import json
import os
import time

import pytest

from conversations import chats, live
from conversations.sources import claude_code, claude_web

A, B = "11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"


def cache(rows, trees):
    said = lambda i: [{"sender": "human", "text": f"Question {n}"} if n % 2 == 0 else {"sender": "assistant", "text": f"Answer {n}"} for n in range(i)]
    return {"clientState": {"queries": [
        {"queryKey": ["chat_conversation_list", {"starred": None}], "state": {"data": {"pages": [{"data": [{"uuid": i, "name": name, "updated_at": at} for i, name, at in rows]}]}}},
        *({"queryKey": ["chat_conversation_tree"], "state": {"data": {"uuid": i, "chat_messages": said(count)}}} for i, count in trees.items()),
    ]}}


@pytest.fixture
def stores(tmp_path, monkeypatch):
    """Two browsers. put(name, rows, trees) is what one of them has now; reads counts how often a store was really read."""
    kept, reads, stamp = {}, [], [0]

    def put(name, rows, trees):
        folder = tmp_path / name
        folder.mkdir(exist_ok=True)
        kept[folder] = cache(rows, trees)
        stamp[0] += 1
        (folder / "000003.log").write_text("x" * stamp[0])

    monkeypatch.setattr(claude_web, "_web", {})
    monkeypatch.setattr(claude_web, "web_stores", lambda: list(kept))
    monkeypatch.setattr(claude_web, "_read_idb_cache", lambda folder: reads.append(folder.name) or kept[folder])
    monkeypatch.setattr(claude_code, "located", lambda chat_id: None)
    monkeypatch.delenv("LECTOR_CLAUDE_WEB", raising=False)
    put.reads = reads
    return put


ROWS = [(A, "Scope vs transient", "2026-12-21T10:00:00Z"), (B, "Plan the release", "2026-12-22T10:00:00Z")]


def test_a_title_without_text_says_so_and_where_the_text_is(stores):
    stores("chrome", ROWS, {B: 2})
    listed = {item["id"]: chats._public(item) for item in claude_web.listed()}
    assert listed[A]["bare"] and listed[A]["turns"] == 0 and listed[A]["link"] == "https://claude.ai/chat/" + A
    assert not listed[B]["bare"] and listed[B]["turns"] == 2
    opened = chats.read_chat("claude", A)
    assert opened["bare"] and opened["turns"] == [] and opened["title"] == "Scope vs transient"


def test_the_text_is_taken_from_the_browser_that_has_it(stores):
    stores("chrome", ROWS, {})
    stores("claude-app", ROWS, {A: 4})
    assert len(chats.read_chat("claude", A)["turns"]) == 4
    assert [item["turns"] for item in claude_web.listed() if item["id"] == A] == [4]


def test_text_that_the_browser_dropped_is_still_known_and_nothing_is_read_twice(stores):
    stores("chrome", ROWS, {A: 2})
    assert len(chats.read_chat("claude", A)["turns"]) == 2
    chats.read_chat("claude", A)
    claude_web.listed()
    assert stores.reads == ["chrome"]
    stores("chrome", ROWS, {B: 2})
    assert len(chats.read_chat("claude", A)["turns"]) == 2 and len(chats.read_chat("claude", B)["turns"]) == 2
    assert stores.reads == ["chrome", "chrome"]


def test_an_open_page_gets_the_text_once_the_conversation_is_opened_in_claude(stores):
    stores("chrome", ROWS, {B: 2})
    sent, ticks, until = [], [], time.monotonic() + 30  # after one slow reading, on a busy computer, the watch rests for seconds

    def sleep(_):
        ticks.append(1)
        time.sleep(0.02)  # the watch rests after each reading
        if len(ticks) == 3:
            stores("chrome", ROWS, {A: 2, B: 2})
        if len(sent) > 1 or time.monotonic() > until:
            raise OSError("the page went away")

    chats._groups.clear()
    with pytest.raises(OSError):
        live.stream("claude", A, lambda event, data: event == "chat" and sent.append(json.loads(json.dumps(data))), sleep)
    chats._groups.clear()
    assert [(data["bare"], len(data["turns"])) for data in sent] == [(True, 0), (False, 2)]
    assert sent[0]["link"].endswith(A) and sent[1]["turns"][1]["text"] == "Answer 1"


def test_the_claude_app_from_an_installer_package_is_found(tmp_path, monkeypatch):
    for name in ("LECTOR_CLAUDE_WEB", "LECTOR_CURSOR_DB", "LECTOR_CURSOR_PROJECTS", "LECTOR_CURSOR_CHATS", "LECTOR_CLAUDE_PROJECTS", "LECTOR_CLAUDE_DESKTOP", "APPDATA"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    app = tmp_path / "Packages" / "Claude_abc123" / "LocalCache" / "Roaming" / "Claude"
    store = app / "IndexedDB" / "https_claude.ai_0.indexeddb.leveldb"
    os.makedirs(store)
    assert claude_web._claude_idb_dirs() == [store]
    assert app / "claude-code-sessions" in claude_code.claude_desktop_roots()


def test_the_newest_version_of_the_browser_store_is_read():
    from types import SimpleNamespace as Some

    def version(seq, value):
        return Some(key=b"value" if value != "large" else b"list", seq=seq, value=value)

    raw = Some(make_prefix=lambda db, store, index: b"value", _fetched_records=[version(1, {"n": 1}), version(2, "large"), version(5, {}), version(3, {"n": 3}), version(4, "large")])
    store = Some(_raw_db=raw, _dbid_no=1, _obj_store_id=1, iterate_records=lambda **_: (
        Some(key=Some(value="react-query-cache"), value=record.value) for record in raw._fetched_records if record.key == b"value"))
    assert claude_web._cache_from_store(store) == {"n": 3}  # 5 is empty: the browser was just clearing it
    assert [record.seq for record in raw._fetched_records if record.key == b"list"] == [2, 4]
