"""The list of conversations: what can be opened comes with its text, a title alone is marked."""
import sqlite3
from pathlib import Path

from conversations import chats, sources
from conversations.sources import Source, cursor_search, molten


def listed(monkeypatch, *groups):
    monkeypatch.setattr(chats, "_groups", {})
    monkeypatch.setattr(chats, "GROUPS", tuple(Source(f"g{n}", lambda rows=rows: rows, live=True) for n, rows in enumerate(groups)))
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
    assert {item["id"]: item["turns"] for item in cursor_search.listed()} == {"told-1": 1, "bare-1": 0}

    con = sqlite3.connect(sessions)
    con.execute("CREATE TABLE sessions (id INTEGER, session_id TEXT, title TEXT, updated_at INTEGER, workspace TEXT, side_chat INTEGER)")
    con.execute("CREATE TABLE turns (session INTEGER, turn INTEGER, user TEXT)")
    con.executemany("INSERT INTO sessions VALUES (?, ?, ?, 1700000000000, '/work/shop', 0)", [(1, "told-2", "With text"), (2, "bare-2", "Only a title")])
    con.executemany("INSERT INTO turns VALUES (1, ?, 'hello')", [(1,), (2,)])
    con.commit()
    con.close()
    monkeypatch.setattr(molten, "molten_indexes", lambda: [sessions])
    assert {item["id"]: item["turns"] for item in molten.listed()} == {"told-2": 2, "bare-2": 0}


def test_every_source_is_in_the_list_and_the_order_says_which_one_wins():
    """Two places can hold the same conversation: the earlier source gives its title, so the order is a decision and not a habit."""
    assert [source.name for source in chats.GROUPS] == ["ide", "header", "search", "cloud", "host", "grok", "molten", "panel", "cursor", "cli", "claude", "online", "cowork", "web", "history"]
    files = {file.stem for file in Path(sources.__file__).parent.glob("*.py")} - {"__init__", "cursor_common"}
    known = {source.listed.__module__.rsplit(".", 1)[-1] for source in chats.GROUPS}
    assert files == known
    assert {source for _, source in chats.CURSOR} <= set(chats.GROUPS) and set(chats.FIRST) == {source.name for source in chats.GROUPS if source.live} - {"online"}
