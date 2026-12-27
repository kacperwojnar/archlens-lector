"""Whole conversations from claude.ai: kept once read, and taken from the file of Claude's own Export data."""
import http.client
import json
import threading
import zipfile
from http.server import ThreadingHTTPServer

import pytest

from conversations import chats, exports, kept
from conversations.sources import claude_code, claude_web
import serve

A, B, C = ("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333")


def message(number, sender, text, parent="", **more):
    return {"uuid": f"m{number}", "sender": sender, "text": text, "content": [{"type": "text", "text": text}], "parent_message_uuid": parent, "created_at": "2026-12-20T10:00:00Z", **more}


def talk(chat_id, name, *messages, updated="2026-12-20T10:00:00Z", **more):
    return {"uuid": chat_id, "name": name, "created_at": "2026-12-01T10:00:00Z", "updated_at": updated, "chat_messages": list(messages), **more}


def pack(path, **files):
    path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(path, "w") as out:
        for name, value in files.items():
            out.writestr(name.replace("__", "/") + ".json", value if isinstance(value, str) else json.dumps(value))
    return path


@pytest.fixture
def browser(monkeypatch):
    """What claude.ai has in the browser: rows of the list, and no text."""
    rows = []
    monkeypatch.setattr(claude_web, "_web_all", lambda fresh: ({row["uuid"]: row for row in rows}, {}))
    monkeypatch.setattr(claude_code, "located", lambda chat_id: None)
    return lambda *new: rows.extend({"uuid": i, "name": name, "updated_at": at} for i, name, at in new)


def test_an_export_gives_the_whole_conversation_to_a_chat_that_was_only_a_title(tmp_path, browser):
    browser((A, "Scope vs transient", "2026-12-20T10:00:00Z"), (B, "Newer", "2026-12-22T10:00:00Z"))
    assert {item["id"]: item["bare"] for item in claude_web.listed()} == {A: True, B: True}
    long = "word " * 30_000
    done = exports.take(pack(tmp_path / "data.zip", conversations=[
        talk(A, "Scope vs transient", message(1, "human", "What is scoped?"), message(2, "assistant", long)),
        talk(C, "Only in the export", message(1, "human", "Hello")),
        talk(B, "Empty"),
    ], users=[{"uuid": "u", "full_name": "Someone"}]))
    assert done == {"chats": 2, "new": 2}
    listed = {item["id"]: item for item in claude_web.listed()}
    assert {i: (item["bare"], item["turns"]) for i, item in listed.items()} == {A: (False, 2), B: (True, 0), C: (False, 1)}
    opened = chats.read_chat("claude", A)
    assert [turn["role"] for turn in opened["turns"]] == ["user", "assistant"] and opened["turns"][1]["text"] == long.strip()
    assert not opened["bare"] and "behind" not in opened and opened["turns"][0]["at"] == "2026-12-20T10:00:00Z"


def test_the_shown_branch_attachments_and_made_things_are_in_it():
    turns = claude_web.claude_talk(talk(
        A, "Branches",
        message(1, "human", "Read this", attachments=[{"file_name": "notes.txt", "extracted_content": "pasted text"}], files=[{"file_name": "photo.png"}]),
        message(2, "assistant", "the first try", "m1"),
        message(3, "assistant", "the second try", "m1", content=[
            {"type": "thinking", "thinking": "hidden"}, {"type": "text", "text": "the second try"},
            {"type": "tool_use", "name": "artifacts", "input": {"title": "Page", "type": "text/html", "content": "<b>hi</b>"}}, {"type": "tool_result", "content": "OK"}]),
        message(4, "human", "an edited question", "m2"),
        message(5, "human", "Thanks", "m3"),
        current_leaf_message_uuid="m5",
    ))[3]
    assert [turn["role"] for turn in turns] == ["user", "assistant", "user"]
    assert turns[0]["text"] == "Read this\n\n[notes.txt]\npasted text\n\n[photo.png]"
    assert turns[1]["text"] == "the second try\n\n**Page**\n\n```html\n<b>hi</b>\n```" and turns[1]["tools"] == ["artifacts"]
    assert turns[2]["text"] == "Thanks" and "hidden" not in json.dumps(turns)


def test_a_newer_text_wins_and_an_older_file_takes_nothing_away():
    def text(count, updated):
        return (A, "T", updated, [{"role": "user", "text": f"said {n}", "tools": []} for n in range(count)])
    assert kept.keep([text(4, "2026-12-20T10:00:00Z")]) == 1
    assert kept.keep([text(4, "2026-12-20T10:00:00Z")]) == 0
    assert kept.keep([text(2, "2026-12-10T10:00:00Z")]) == 0 and len(kept.turns(A)) == 4
    assert kept.keep([text(2, "2026-12-20T10:00:00.300+00:00")]) == 0 and len(kept.turns(A)) == 4
    assert kept.keep([text(6, "2026-12-21T10:00:00Z")]) == 1 and len(kept.turns(A)) == 6


def test_a_conversation_that_went_on_in_claude_says_since_when(browser):
    browser((A, "T", "2026-12-22T10:00:00Z"))
    kept.keep([(A, "T", "2026-12-20T10:00:00Z", [{"role": "user", "text": "x", "tools": []}])])
    assert chats.read_chat("claude", A)["behind"] == "2026-12-20T10:00:00Z"
    assert chats._public(claude_web.listed()[0])["updated"] == "2026-12-22T10:00:00Z"


def test_downloads_are_looked_through_once(tmp_path, monkeypatch):
    folder = tmp_path / "Downloads"
    monkeypatch.setenv("LECTOR_DOWNLOADS", str(folder))
    assert exports.look() == 0
    pack(folder / "photos.zip", holiday={"a": 1})
    pack(folder / "data-1.zip", conversations=[talk(A, "One", message(1, "human", "Hi"))])
    pack(folder / "data-2.zip", more__conversations_002=json.dumps(talk(B, "Two", message(1, "human", "Hi"))) + "\n" + json.dumps(talk(C, "Three", message(1, "human", "Hi"))))
    (folder / "unpacked").mkdir()
    (folder / "unpacked" / "conversations.json").write_text(json.dumps({"conversations": [talk(A, "One", message(1, "human", "Hi"), message(2, "assistant", "Hello", "m1"))]}))
    (folder / "broken.zip").write_text("not a zip")
    assert exports.look() == 3 and set(kept.heads()) == {A, B, C} and kept.heads()[A]["count"] == 2
    assert exports.look() == 0
    monkeypatch.setattr(exports, "_strangers", {})
    assert exports.look() == 0  # what was taken in is remembered after a restart too


def test_the_list_of_links_and_a_strange_file_are_named(tmp_path):
    with pytest.raises(exports.NotAnExport, match="manifest"):
        exports.take(pack(tmp_path / "a.zip", manifest={"files": ["https://claude.ai/x"]}))
    with pytest.raises(exports.NotAnExport, match="other"):
        exports.take(pack(tmp_path / "b.zip", conversations=[{"mapping": {}, "title": "from another program"}]))
    assert exports.view()["error"] == "other" and exports.view()["busy"] == ""


def test_nothing_is_kept_while_lector_reads_files_of_a_test(monkeypatch):
    monkeypatch.delenv("LECTOR_KEPT")
    monkeypatch.delenv("LECTOR_DOWNLOADS")
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", "/nowhere")
    assert kept.place() is None and exports.downloads() == []
    assert kept.keep([(A, "T", "", [{"role": "user", "text": "x"}])]) == 0 and kept.heads() == {} and kept.turns(A) == []


def test_the_page_can_send_the_file(tmp_path):
    server = ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def send(body, name, **headers):
        con = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=10)
        con.request("POST", "/api/claude/export?name=" + name, body, headers)
        answer = con.getresponse()
        return answer.status, json.loads(answer.read())

    try:
        body = pack(tmp_path / "data.zip", conversations=[talk(A, "One", message(1, "human", "Hi"))]).read_bytes()
        assert send(body, "data.zip", Origin="https://elsewhere.example")[0] == 403 and not kept.heads()
        assert send(body, "data.zip") == (200, {"ok": True, "chats": 1, "new": 1})
        assert send(json.dumps([talk(B, "Two", message(1, "human", "Hi"))]).encode(), "conversations.json") == (200, {"ok": True, "chats": 1, "new": 1})
        assert send(b"hello", "x.zip") == (400, {"error": "other"})
        assert set(kept.heads()) == {A, B}
    finally:
        server.shutdown()
        server.server_close()
