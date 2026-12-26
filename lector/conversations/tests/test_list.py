"""The list of conversations: what can be opened comes with its text, a title alone is marked."""
import sqlite3

from conversations import chats


def listed(monkeypatch, *groups):
    monkeypatch.setattr(chats, "_groups", {})
    monkeypatch.setattr(chats, "GROUPS", tuple((f"g{n}", lambda rows=rows: rows, True) for n, rows in enumerate(groups)))
    return {item["id"]: item for item in chats.list_chats()}


def row(chat_id, title, turns, updated="2026-12-22T10:00:00+00:00", **more):
    return {"id": chat_id, "source": "cursor", "project": "Cursor", "title": title, "updated": updated, "turns": turns, **more}


def test_the_place_with_the_text_wins_over_the_one_that_knows_the_title(monkeypatch):
    header = row("a1", "A good name", 0, "2026-12-22T12:00:00+00:00")
    text = row("a1", "first words of the question", 6, project="shop", state="working", asked="2026-12-22T11:59:00+00:00")
    found = listed(monkeypatch, [header], [text])["a1"]
    assert (found["title"], found["turns"], found["project"], found["state"]) == ("A good name", 6, "shop", "working")
    assert found["updated"] == "2026-12-22T12:00:00+00:00" and not found.get("bare")
    assert header["turns"] == 0 and text["title"] == "first words of the question"  # what is remembered stays as it was read


def test_a_title_alone_is_marked(monkeypatch):
    found = listed(monkeypatch, [row("a1", "In the cloud", 0)], [row("b2", "Here", 2)])
    assert found["a1"]["bare"] is True and "bare" not in found["b2"]


def test_the_search_index_and_the_session_index_say_which_chats_have_text(tmp_path, monkeypatch):
    search, sessions = tmp_path / "search.db", tmp_path / "index.sqlite"
    con = sqlite3.connect(search)
    con.execute("CREATE TABLE conversations (id TEXT, title TEXT, source TEXT, updated_at INTEGER, is_archived INTEGER, fts_rowid INTEGER)")
    con.execute("CREATE VIRTUAL TABLE conversation_fts USING fts5(body)")
    con.execute("INSERT INTO conversation_fts (rowid, body) VALUES (7, 'What was said')")
    con.executemany("INSERT INTO conversations VALUES (?, ?, 'local', 1700000000000, 0, ?)", [("told-1", "With text", 7), ("bare-1", "Only a title", 8)])
    con.commit()
    con.close()
    monkeypatch.setenv("LECTOR_CURSOR_SEARCH", str(search))
    assert {item["id"]: item["turns"] for item in chats._search_rows()} == {"told-1": 1, "bare-1": 0}

    con = sqlite3.connect(sessions)
    con.execute("CREATE TABLE sessions (id INTEGER, session_id TEXT, title TEXT, updated_at INTEGER, workspace TEXT, side_chat INTEGER)")
    con.execute("CREATE TABLE turns (session INTEGER, turn INTEGER, user TEXT)")
    con.executemany("INSERT INTO sessions VALUES (?, ?, ?, 1700000000000, '/work/shop', 0)", [(1, "told-2", "With text"), (2, "bare-2", "Only a title")])
    con.executemany("INSERT INTO turns VALUES (1, ?, 'hello')", [(1,), (2,)])
    con.commit()
    con.close()
    monkeypatch.setattr(chats, "molten_indexes", lambda: [sessions])
    assert {item["id"]: item["turns"] for item in chats._molten_rows()} == {"told-2": 2, "bare-2": 0}
