"""Conversations of the newer Cursor: a tree of pieces, each under its hash. The pieces are written here as Cursor writes them
(checked once against its own package, @cursor/sdk 1.7.0)."""
import base64
import hashlib
import json
import sqlite3

import pytest

from conversations import chats, cursor_state
from test_every_chat import by_id, computer, cursor_db  # noqa: F401  the invented computer

CHAT = "11111111-2222-4333-8444-555555555555"
WHERE = "C:\\Users\\me\\Projects\\shop-map"


def number(value):
    out = b""
    while value > 0x7F:
        out, value = out + bytes([value & 0x7F | 0x80]), value >> 7
    return out + bytes([value])


def pb(*rows):
    out = b""
    for name, value in rows:
        if isinstance(value, int):
            out += number(name << 3) + number(value)
        else:
            value = value.encode() if isinstance(value, str) else value
            out += number(name << 3 | 2) + number(len(value)) + value
    return out


class Tree:
    """The pieces of one conversation."""

    def __init__(self):
        self.pieces = {}

    def put(self, data):
        ref = hashlib.sha256(data).digest()
        self.pieces[ref] = data
        return ref

    def turn(self, asked, *steps, **more):
        said = pb((1, asked), (2, "id-" + asked[:4]), *([(5, 1)] if more.get("simulated") else []), (25, 1_766_660_000_000))
        return self.put(pb((1, pb((1, self.put(said)), *((2, self.put(step)) for step in steps), (3, "request")))))

    def root(self, *turns):
        return self.put(pb((3, b"x" * 32), *((8, turn) for turn in turns)))


def say(text):
    return pb((1, pb((1, text), (3, 1_766_660_004_000))))


def tool(kind, *args, **beside):
    return pb((2, pb((kind, pb((1, pb(*args)), *((3, v) for v in beside.values()))), (57, "call_1"))))


def talk(tree):
    first = tree.turn("Describe the architecture", pb((3, pb((1, "thinking aloud")))), tool(8, (1, WHERE + "\\README.md")), tool(1, (1, "dir /s"), said="List the files"),
                      say("Two applications: a map and a reader."))
    second = tree.turn("and how do they talk?", say("Over port 4100."), tool(17, (1, "# Plan\n1. Describe the port"), (4, "Port")),
                       tool(23, (2, pb((1, "q"), (2, "The tests too?"), (3, pb((1, "a"), (2, "Yes"))), (3, pb((1, "b"), (2, "No")))))))
    return first, second


def session(home, tree, root, title="Project architecture overview", meta=True):
    folder = home / "chats" / "0123" / CHAT
    folder.mkdir(parents=True)
    con = sqlite3.connect(folder / "store.db")
    con.execute("CREATE TABLE blobs (id TEXT PRIMARY KEY, data BLOB)")
    con.execute("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)")
    con.executemany("INSERT INTO blobs VALUES (?, ?)", [(ref.hex(), data) for ref, data in tree.pieces.items()])
    if meta:
        con.execute("INSERT INTO meta VALUES ('0', ?)", (json.dumps({"agentId": CHAT, "latestRootBlobId": root.hex(), "name": title}).encode().hex(),))
    con.commit()
    con.close()
    (folder / "meta.json").write_text(json.dumps({"schemaVersion": 1, "title": title, "cwd": WHERE, "updatedAtMs": 1_766_660_060_000, "hasConversation": True}), encoding="utf-8")
    return folder


def whole(chat):
    assert [turn["role"] for turn in chat["turns"]] == ["user", "assistant", "user", "assistant"]
    first, second = chat["turns"][1], chat["turns"][3]
    assert chat["turns"][0]["text"] == "Describe the architecture" and first["text"] == "Two applications: a map and a reader."
    assert [part.get("n") for part in first["parts"]] == ["Read", "Shell", None] and first["parts"][0]["d"] == "README.md" and first["parts"][1]["d"] == "List the files"
    assert "thinking aloud" not in json.dumps(chat)
    assert "Over port 4100." in second["text"] and "1. Describe the port" in second["text"] and "The tests too?\n- Yes\n- No" in second["text"]


@pytest.fixture
def cli(computer, monkeypatch):  # noqa: F811
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(computer / "chats"))
    return computer


@pytest.mark.parametrize("meta", [True, False], ids=["with a root", "with no name of the root"])
def test_a_session_of_the_agent_is_there_with_all_that_was_said(cli, meta):
    tree = Tree()
    session(cli, tree, tree.root(*talk(tree)), meta=meta)
    listed = by_id()[CHAT]
    assert listed["turns"] == 4 and "bare" not in listed and listed["project"] == "shop-map"
    chat = chats.read_chat("cursor", CHAT)
    whole(chat)
    assert chat["title"] == "Project architecture overview" and chat["project"] == "shop-map"
    assert chat["turns"][0]["at"].startswith("2025-12-25")


def test_turns_that_no_root_names_are_found(cli):
    tree = Tree()
    talk(tree)
    session(cli, tree, b"\0" * 32)
    whole(chats.read_chat("cursor", CHAT))


def test_what_the_program_wrote_itself_is_no_question_of_the_person(cli):
    tree = Tree()
    session(cli, tree, tree.root(tree.turn("Hello", say("Hi.")), tree.turn("Continue with the goal", say("Done."), simulated=True)))
    assert [turn["text"] for turn in chats.read_chat("cursor", CHAT)["turns"]] == ["Hello", "Hi.\n\nDone."]


def test_a_session_that_somebody_is_writing_can_be_read_and_so_can_a_closed_one(cli):
    tree = Tree()
    folder = session(cli, tree, tree.root(*talk(tree)))
    writer = sqlite3.connect(folder / "store.db")
    assert writer.execute("PRAGMA journal_mode = WAL").fetchone() == ("wal",)
    later = tree.root(*talk(tree), tree.turn("thanks", say("You are welcome.")))
    writer.executemany("INSERT OR IGNORE INTO blobs VALUES (?, ?)", [(ref.hex(), data) for ref, data in tree.pieces.items()])
    writer.execute("UPDATE meta SET value = ?", (json.dumps({"latestRootBlobId": later.hex()}).encode().hex(),))
    writer.commit()
    assert chats.read_chat("cursor", CHAT)["turns"][-1]["text"] == "You are welcome."
    writer.close()
    assert chats.read_chat("cursor", CHAT)["turns"][-1]["text"] == "You are welcome."


def test_the_editor_keeps_the_same_pieces_in_its_own_database(computer):  # noqa: F811
    tree = Tree()
    root = tree.pieces[tree.root(*talk(tree))]
    cursor_db(computer / "state.vscdb", **{CHAT: {"name": "Project architecture overview", "lastUpdatedAt": 1_766_660_060_000, "fullConversationHeadersOnly": [],
                                                  "conversationState": "~" + base64.b64encode(root).decode()}})
    con = sqlite3.connect(computer / "state.vscdb")
    con.executemany("INSERT INTO cursorDiskKV VALUES (?, ?)", [("agentKv:blob:" + ref.hex(), data) for ref, data in tree.pieces.items()])
    con.commit()
    con.close()
    assert by_id()[CHAT]["turns"] == 4
    whole(chats.read_chat("cursor", CHAT))


def test_a_place_with_only_the_name_does_not_hide_the_one_with_the_words(cli):
    tree = Tree()
    session(cli, tree, tree.root(*talk(tree)))
    cursor_db(cli / "state.vscdb", **{CHAT: {"name": "Its name in the editor", "lastUpdatedAt": 1_766_660_060_000, "fullConversationHeadersOnly": []}})
    chat = chats.read_chat("cursor", CHAT)
    whole(chat)
    assert chat["title"] == "Its name in the editor"
    assert "bare" not in by_id()[CHAT]


def test_a_transcript_in_plain_text(computer, monkeypatch):  # noqa: F811
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(computer / "projects"))
    folder = computer / "projects" / "c-Users-ola-Projects-shop-map" / "agent-transcripts" / CHAT
    folder.mkdir(parents=True)
    (folder / (CHAT + ".txt")).write_text("user:\n<user_query>\nHow does it work?\n</user_query>\n\nassistant:\n[Thinking] let me look\nat it\n[Tool call] Read\n  path: a.md\n\n"
                                          "It reads a file.\n\nThen it draws.\n\n[Tool result] Read\n\nuser:\nthanks", encoding="utf-8")
    chat = chats.read_chat("cursor", CHAT)
    assert [turn["text"] for turn in chat["turns"]] == ["How does it work?", "It reads a file.\n\nThen it draws.", "thanks"] and chat["turns"][1]["tools"] == ["Read"]
    assert by_id()[CHAT]["turns"] == 3


def test_what_is_no_protobuf_breaks_nothing():
    for raw in (b"", b"\xff" * 40, b"\x0a\x20short", b"{}", b"\x42\x20" + b"a" * 32):
        assert cursor_state.conversation(raw, {}.get) == [] and cursor_state.messages(raw, {}.get) == []
    assert isinstance(cursor_state.packed("~not base64!"), bytes) and cursor_state.packed(None) == b"" and cursor_state.packed("0a0b") == b"\x0a\x0b"
