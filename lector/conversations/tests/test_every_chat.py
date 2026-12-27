"""Every conversation is in the list: one broken file, an archive, a missing name or a deleted transcript hides none."""
import json
import sqlite3

import pytest

from conversations import chats, live
from conversations.reading import memo, problems, trouble
from conversations.sources import Source, claude_code, claude_web, cursor_ide, cursor_panel


@pytest.fixture
def computer(tmp_path, monkeypatch):
    """A computer of its own: nothing is read from the real one."""
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "claude" / "projects"))
    monkeypatch.setenv("LECTOR_CLAUDE_DESKTOP", str(tmp_path / "desktop"))
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "no-cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "state.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    for store in (chats._groups, memo, claude_code._tails, cursor_ide._composer_memo, trouble):
        store.clear()
    (tmp_path / "claude" / "projects").mkdir(parents=True)
    return tmp_path


def cursor_db(path, **composers):
    con = sqlite3.connect(path)
    con.execute("CREATE TABLE IF NOT EXISTS cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)")
    con.execute("CREATE TABLE IF NOT EXISTS ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)")
    for chat_id, data in composers.items():
        con.execute("INSERT INTO cursorDiskKV VALUES (?, ?)", ("composerData:" + chat_id, json.dumps(data)))
        for bubble in data.get("fullConversationHeadersOnly") or []:
            con.execute("INSERT INTO cursorDiskKV VALUES (?, ?)", (
                f"bubbleId:{chat_id}:{bubble['bubbleId']}", json.dumps({**bubble, "text": f"Said in {chat_id}"})))
    con.commit()
    con.close()


def composer(name, **more):
    return {"name": name, "lastUpdatedAt": 1_700_000_000_000, "fullConversationHeadersOnly": [{"bubbleId": "b1", "type": 1}], **more}


def by_id():
    return {item["id"]: item for item in chats.list_chats()}


def test_archived_and_unnamed_chats_are_listed_and_empty_drafts_are_not(computer):
    cursor_db(computer / "state.vscdb", named=composer("A name"), old=composer("Put away", isArchived=True),
              unnamed=composer(""), draft={"name": "", "fullConversationHeadersOnly": []})
    found = by_id()
    assert set(found) == {"named", "old", "unnamed"}
    assert found["old"]["archived"] is True and "archived" not in found["named"]
    assert found["unnamed"]["title"] == "Said in unnamed"


def test_a_database_that_cannot_be_read_keeps_what_was_there_and_says_so(computer):
    db = computer / "state.vscdb"
    cursor_db(db, named=composer("A name"))
    assert set(by_id()) == {"named"}
    db.write_bytes(b"half written" * 200)
    assert set(by_id()) == {"named"}
    assert any(str(db) == problem["place"] for problem in problems())


def test_a_source_that_breaks_does_not_take_the_others(computer, monkeypatch):
    def broken():
        raise KeyError("a shape nobody expected")

    cursor_db(computer / "state.vscdb", named=composer("A name"))
    monkeypatch.setattr(chats, "GROUPS", (Source("bad", broken, live=True), *chats.GROUPS))
    assert set(by_id()) == {"named"}
    assert [problem["source"] for problem in problems()] == ["bad"]


def test_the_older_chat_panel_and_the_lists_of_a_workspace_are_read(computer):
    db = computer / "state.vscdb"
    cursor_db(db)
    con = sqlite3.connect(db)
    con.execute("INSERT INTO ItemTable VALUES (?, ?)", (cursor_panel.PANEL_KEY, json.dumps({"tabs": [
        {"tabId": "tab-1", "chatTitle": "From the panel", "bubbles": [{"type": "user", "text": "How?"}, {"type": "ai", "rawText": "So."}]}]})))
    con.execute("INSERT INTO ItemTable VALUES (?, ?)", ("composer.composerData", json.dumps({"allComposers": [
        {"composerId": "listed-1", "name": "Only in the list"}]})))
    con.commit()
    con.close()
    found = by_id()
    assert found["tab-1"]["turns"] == 2 and found["listed-1"]["bare"] is True
    assert [turn["text"] for turn in chats.read_chat("cursor", "tab-1")["turns"]] == ["How?", "So."]


def test_a_deleted_transcript_leaves_its_questions(computer):
    (computer / "claude" / "history.jsonl").write_text("\n".join(json.dumps(row) for row in (
        {"display": "/clear", "sessionId": "only-commands", "timestamp": 1_700_000_000_000},
        {"display": "Where is the retry?", "sessionId": "gone-1", "project": "/work/shop", "timestamp": 1_700_000_000_000},
        {"display": "And the timeout?", "sessionId": "gone-1", "project": "/work/shop", "timestamp": 1_700_000_060_000},
    )), encoding="utf-8")
    found = by_id()
    assert set(found) == {"gone-1"}
    assert (found["gone-1"]["title"], found["gone-1"]["project"], found["gone-1"]["prompts"]) == ("Where is the retry?", "shop", True)
    assert [turn["text"] for turn in chats.read_chat("claude", "gone-1")["turns"]] == ["Where is the retry?", "And the timeout?"]


def test_two_sessions_that_begin_alike_are_both_listed(computer):
    project = computer / "claude" / "projects" / "-work-shop"
    project.mkdir()
    for name, answer in (("one", "Here."), ("two", "There.")):
        (project / f"{name}.jsonl").write_text("\n".join(json.dumps(row) for row in (
            {"type": "user", "message": {"role": "user", "content": "Please explain how the cancel flow works here"}},
            {"type": "assistant", "message": {"role": "assistant", "content": [{"type": "text", "text": answer}]}},
        )), encoding="utf-8")
    assert set(by_id()) == {"one", "two"}


def session(project, name, rows):
    """rows: (role, text, uuid, time, id of the answer)"""
    (project / f"{name}.jsonl").write_text("\n".join(json.dumps(
        {"type": role, "sessionId": name, "uuid": uuid, "timestamp": at, "message": {"role": role, "content": text if role == "user" else [{"type": "text", "text": text}], **({"id": mid} if mid else {})}}
    ) for role, text, uuid, at, mid in rows), encoding="utf-8")


def test_the_same_words_said_twice_are_two_conversations(computer):
    project = computer / "claude" / "projects" / "-work-shop"
    project.mkdir()
    session(project, "monday", [("user", "Start the project", "u1", "2026-03-02T08:00:00.000Z", "")])
    session(project, "tuesday", [("user", "Start the project", "u2", "2026-03-03T08:00:00.000Z", "")])
    session(project, "friday", [("user", "Start the project", "u3", "2026-03-06T08:00:00.000Z", ""), ("assistant", "It runs.", "a3", "2026-03-06T08:00:09.000Z", "msg_3")])
    assert set(by_id()) == {"monday", "tuesday", "friday"}


@pytest.mark.parametrize("copied", [("u1", "2026-03-02T08:00:00.000Z", "a1", "2026-03-02T08:00:05.000Z"), ("n1", "2026-03-09T08:00:00.000Z", "n2", "2026-03-09T08:00:00.000Z")])
def test_a_resumed_session_is_listed_once(computer, copied):
    """The copy keeps the ids and times of the rows, or at least the id that the answer got from Claude."""
    project = computer / "claude" / "projects" / "-work-shop"
    project.mkdir()
    first, first_at, answer, answer_at = copied
    session(project, "old", [("user", "Where is the retry?", "u1", "2026-03-02T08:00:00.000Z", ""), ("assistant", "In the worker.", "a1", "2026-03-02T08:00:05.000Z", "msg_1")])
    session(project, "new", [("user", "Where is the retry?", first, first_at, ""), ("assistant", "In the worker.", answer, answer_at, "msg_1"), ("user", "And the timeout?", "u9", "2026-03-09T08:01:00.000Z", "")])
    assert set(by_id()) == {"new"}


def test_a_cowork_session_is_read_from_its_own_record(computer):
    folder = computer / "desktop" / "local-agent-mode-sessions" / "acct" / "org"
    (folder / "local_abc").mkdir(parents=True)
    (folder / "local_abc.json").write_text(json.dumps({"title": "Sort the photos", "lastActivityAt": 1_700_000_000_000}), encoding="utf-8")
    (folder / "local_abc" / "audit.jsonl").write_text(json.dumps(
        {"type": "user", "_audit_timestamp": "2026-01-01T10:00:00Z", "message": {"role": "user", "content": "Sort them by year"}}), encoding="utf-8")
    assert by_id()["local_abc"]["title"] == "Sort the photos"
    assert chats.read_chat("claude", "local_abc")["turns"][0]["text"] == "Sort them by year"
    watch = chats.Watch("claude", "local_abc")
    assert len(watch.read()["turns"]) == 1
    with (folder / "local_abc" / "audit.jsonl").open("a", encoding="utf-8") as fh:
        fh.write("\n" + json.dumps({"type": "assistant", "message": {"role": "assistant", "content": [{"type": "text", "text": "Done."}]}}))
    watch.cost = 0
    assert [turn["text"] for turn in watch.read()["turns"]] == ["Sort them by year", "Done."]


def test_an_archived_claude_ai_chat_is_listed(computer):
    rows = claude_web._claude_list_rows({"clientState": {"queries": [
        {"queryKey": ["chat_conversation_list", {"archived": True}], "state": {"data": [{"uuid": "a", "name": "Old one"}]}}]}})
    assert [(row["uuid"], row["_archived"]) for row in rows] == [("a", True)]


def test_one_conversation_that_cannot_be_read_does_not_stop_the_list(computer, monkeypatch):
    cursor_db(computer / "state.vscdb", named=composer("A name"))
    monkeypatch.setattr(chats.Watch, "read", lambda self: (_ for _ in ()).throw(KeyError("odd")))
    sent = []

    def sleep(_):
        raise OSError

    with pytest.raises(OSError):
        live.stream("cursor", "named", lambda event, data: sent.append((event, data)), sleep)
    assert any(event == "chats" and data["chats"] for event, data in sent)
