"""Conversations as they happen: what the page is sent while an agent is still writing."""
import json
import sqlite3
import threading
import time
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from conversations import chats, live
from conversations.reading import memo, own
from conversations.sources import claude_code
from conversations.turns import MAX_TURNS, newest
import serve


def user(text, n=0, **more):
    return {"type": "user", "uuid": f"u{n}", "timestamp": f"2026-01-01T10:00:{n:02d}.000Z",
            "message": {"role": "user", "content": text}, **more}


def agent(blocks, stop=None, n=0):
    blocks = [{"type": "text", "text": blocks}] if isinstance(blocks, str) else blocks
    return {"type": "assistant", "uuid": f"a{n}", "timestamp": f"2026-01-01T10:01:{n:02d}.000Z",
            "message": {"id": f"m{n}", "role": "assistant", "content": blocks, "stop_reason": stop}}


def tool(name, **data):
    return {"type": "tool_use", "id": "t1", "name": name, "input": data}


RESULT = {"type": "user", "message": {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "t1", "content": "secret"}]}}


def write(path, *rows):
    with path.open("a", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row) + "\n")


@pytest.fixture
def home(tmp_path, monkeypatch):
    """A computer with nothing on it but one Claude Code project."""
    project = tmp_path / "claude" / "-home-dev-shop"
    project.mkdir(parents=True)
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "claude"))
    monkeypatch.setenv("LECTOR_CURSOR_PROJECTS", str(tmp_path / "cursor"))
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "missing.vscdb"))
    monkeypatch.setenv("LECTOR_CURSOR_CHATS", str(tmp_path / "no-cli"))
    for store in (chats._groups, memo, claude_code._tails):
        store.clear()
    return project


# ---------- reading a transcript ----------

def test_a_reply_keeps_the_order_of_words_and_steps():
    turns = claude_code.parse_claude([
        user("Fix the login"),
        agent([{"type": "text", "text": "I look first."}, tool("Read", file_path="/home/dev/shop/src/login.ts")], "tool_use", 1),
        RESULT,
        agent([tool("Bash", command="npm test", description="Run the tests")], "tool_use", 2),
        RESULT,
        agent("Fixed.", "end_turn", 3),
    ])
    assert [turn["role"] for turn in turns] == ["user", "assistant"]
    assert [turn["n"] for turn in turns] == [0, 1]
    parts = turns[1]["parts"]
    assert [part.get("n") or part.get("t") for part in parts] == ["I look first.", "Read", "Bash", "Fixed."]
    assert "login.ts" in json.dumps(parts[1])
    assert "secret" not in json.dumps(turns)


@pytest.mark.parametrize("rows, state", [
    ([user("Go")], "working"),
    ([user("Go"), agent([tool("Read", file_path="a")], "tool_use")], "working"),
    ([user("Go"), agent([tool("Read", file_path="a")], "tool_use"), RESULT], "working"),
    ([user("Go"), agent("Half a sen")], "writing"),
    ([user("Go"), agent([tool("AskUserQuestion", questions=[{"question": "Which?"}])], "tool_use")], "asks"),
    ([user("Go"), agent([tool("ExitPlanMode", plan="1. Do it")], "tool_use")], "asks"),
    ([user("Go"), agent("Done.", "end_turn")], "done"),
    ([user("Go"), agent("I will"), user("[Request interrupted by user]")], "done"),
])
def test_what_the_agent_is_doing(rows, state):
    reader = claude_code.ClaudeTurns()
    for row in rows:
        reader.feed(row)
    assert reader.state == state


def test_an_agent_that_fell_silent_is_not_working():
    assert claude_code.settled("writing", 5) == "working"
    assert claude_code.settled("writing", 60) == "done"
    assert claude_code.settled("working", 600) == "working"
    assert claude_code.settled("working", 1000) == "done"
    assert claude_code.settled("asks", 3600) == "asks"


def test_a_long_conversation_keeps_the_newest_turns_and_their_numbers():
    turns = newest([{"role": "user", "text": str(n)} for n in range(MAX_TURNS + 25)])
    assert len(turns) == MAX_TURNS
    assert (turns[0]["n"], turns[0]["text"]) == (25, "25")
    assert turns[-1]["n"] == MAX_TURNS + 24


def test_a_growing_file_is_read_from_where_it_was_left(tmp_path):
    path = tmp_path / "chat.jsonl"
    write(path, user("Hi"), agent("One.", None, 1))
    tail = claude_code._Tail(path)
    assert tail.read().result()[-1]["text"] == "One."
    before = tail.offset
    assert before == path.stat().st_size

    line = json.dumps(agent("Two, żółw.", "end_turn", 2), ensure_ascii=False).encode()
    with path.open("ab") as fh:  # the agent is caught in the middle of a line, and of a letter
        fh.write(line[:line.index("ż".encode()) + 1])
    assert tail.read().result()[-1]["text"] == "One."
    assert tail.offset == before
    with path.open("ab") as fh:
        fh.write(line[line.index("ż".encode()) + 1:] + b"\n")
    assert tail.read().result()[-1]["text"].endswith("Two, żółw.")
    assert tail.read().state == "done"


def test_a_file_written_anew_is_read_from_the_start(tmp_path):
    path = tmp_path / "chat.jsonl"
    write(path, user("A long first question about many things"), agent("Yes.", "end_turn", 1))
    tail = claude_code._Tail(path)
    tail.read()
    path.write_text(json.dumps(user("Hi")) + "\n", encoding="utf-8")
    assert [turn["text"] for turn in tail.read().result()] == ["Hi"]


# ---------- the list ----------

def test_the_list_leaves_out_what_lector_asked_itself(home):
    write(home / "sess-1.jsonl", user("Fix the login"), agent("Done.", "end_turn"))
    own = home.parent / "-tmp-lector-claude-ab12cd-f"
    own.mkdir()
    write(own / "sess-2.jsonl", user("A person works with a coding agent."), agent("{}", "end_turn"))
    (home.parent / "-home-dev-lector-claude-tools").mkdir()
    write(home.parent / "-home-dev-lector-claude-tools" / "sess-3.jsonl", user("My own project"), agent("Ok.", "end_turn"))
    assert {item["title"] for item in chats.list_chats()} == {"Fix the login", "My own project"}


def test_the_list_says_who_is_waited_for(home):
    write(home / "sess-1.jsonl", user("Fix the login", 7), agent([tool("AskUserQuestion", questions=[])], "tool_use"))
    item = chats.list_chats()[0]
    assert (item["state"], item["asked"]) == ("asks", "2026-01-01T10:00:07.000Z")


# ---------- the stream ----------

def test_only_turns_from_the_first_difference_on_are_sent():
    a, b, c = ({"n": n, "text": str(n)} for n in range(3))
    assert live.changed_from([a, b], [a, b]) == -1
    assert live.changed_from([a, b], [a, b, c]) == 2
    assert live.changed_from([a, b], [a, {**b, "text": "longer"}, c]) == 1
    assert live.changed_from([a, b, c], [a, b]) == 1
    assert live.changed_from([], [a]) == 0
    assert live.changed_from([a, b], [b, c]) == 1, "the window moved: everything is sent again"


class Page:
    """Stands in for the browser. Acts between two looks of the stream, then closes."""

    def __init__(self, *acts):
        self.acts = list(acts)
        self.events = []

    def send(self, event, data):
        self.events.append((event, json.loads(json.dumps(data))))

    def sleep(self, _):
        if not self.acts:
            raise OSError("closed")
        self.acts.pop(0)()
        time.sleep(0.06)  # a conversation that was just read rests for a moment

    def of(self, name):
        return [data for event, data in self.events if event == name]


def test_the_stream_sends_the_conversation_and_then_only_its_growth(home):
    path = home / "sess-1.jsonl"
    write(path, user("Fix the login"), agent("Fixed.", "end_turn", 1))
    page = Page(
        lambda: None,
        lambda: write(path, user("Add a test", 2)),
        lambda: write(path, agent([tool("Write", file_path="login.test.ts")], "tool_use", 3)),
        lambda: write(path, RESULT, agent("Added.", "end_turn", 4)),
        lambda: None,
    )
    with pytest.raises(OSError):
        live.stream("claude", "sess-1", page.send, page.sleep)
    got = page.of("chat")
    assert [turn["text"] for turn in got[0]["turns"]] == ["Fix the login", "Fixed."]
    assert [(data["from"], data["state"]) for data in got] == [(0, "done"), (2, "working"), (3, "working"), (3, "done")]
    assert got[-1]["turns"][0]["text"] == "Added."
    assert got[-1]["total"] == 4
    assert page.of("chats")[0]["chats"][0]["title"] == "Fix the login"


def test_the_page_learns_when_the_whole_list_is_there(home, monkeypatch):
    """also when the slow sources added nothing to the first list"""
    monkeypatch.setattr(live, "LIST_EVERY", 0.0)
    page = Page(*[lambda: None] * 4)
    with pytest.raises(OSError):
        live.stream("", "", page.send, page.sleep)
    assert [sent["whole"] for sent in page.of("chats")] == [False, True]


def test_a_cursor_agent_is_followed_while_it_writes(home, tmp_path):
    folder = tmp_path / "cursor" / "demo" / "agent-transcripts" / "chat-1"
    folder.mkdir(parents=True)
    path = folder / "chat-1.jsonl"

    def say(role, *blocks):
        write(path, {"role": role, "message": {"content": list(blocks)}})

    say("user", {"type": "text", "text": "<user_query>\nFix the button\n</user_query>"})
    page = Page(
        lambda: say("assistant", {"type": "text", "text": "I open the page."}, {"type": "tool_use", "name": "Read", "input": {"path": "a.py"}}),
        lambda: say("assistant", {"type": "text", "text": "It works now."}),
        lambda: None,
    )
    with pytest.raises(OSError):
        live.stream("cursor", "chat-1", page.send, page.sleep)
    got = page.of("chat")
    assert got[0]["turns"][0]["text"] == "Fix the button"
    assert got[-1]["from"] == 1
    assert got[-1]["turns"][0]["text"].endswith("It works now.")
    assert got[-1]["turns"][0]["tools"] == ["Read"]


def test_a_chat_in_the_cursor_editor_is_followed_while_it_grows(home, tmp_path, monkeypatch):
    path = tmp_path / "state.vscdb"
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(path))
    con = sqlite3.connect(path)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT)")
    texts = []

    def say(kind, text):
        texts.append((kind, text))
        heads = [{"bubbleId": f"b{n}", "type": k} for n, (k, _) in enumerate(texts)]
        con.execute("INSERT OR REPLACE INTO cursorDiskKV VALUES (?, ?)", ("composerData:composer-1", json.dumps({
            "composerId": "composer-1", "name": "The cancel flow", "createdAt": 1767261600000,
            "lastUpdatedAt": 1767261600000 + len(texts) * 1000, "fullConversationHeadersOnly": heads})))
        con.execute("INSERT OR REPLACE INTO cursorDiskKV VALUES (?, ?)", (
            f"bubbleId:composer-1:b{len(texts) - 1}", json.dumps({"bubbleId": f"b{len(texts) - 1}", "type": kind, "text": text})))
        con.commit()

    say(1, "Where does cancel start?")
    page = Page(lambda: None, lambda: say(2, "In the form archive."), lambda: None, lambda: None)
    try:
        with pytest.raises(OSError):
            live.stream("cursor", "composer-1", page.send, page.sleep)
    finally:
        con.close()
    got = page.of("chat")
    assert [turn["text"] for turn in got[0]["turns"]] == ["Where does cancel start?"]
    assert (got[-1]["from"], got[-1]["turns"][0]["text"]) == (1, "In the form archive.")


def test_the_stream_says_when_there_is_no_such_conversation(home):
    page = Page(lambda: None)
    with pytest.raises(OSError):
        live.stream("claude", "nobody", page.send, page.sleep)
    assert len(page.of("gone")) == 1
    page = Page()
    with pytest.raises(OSError):
        live.stream("claude", "../../etc/passwd", page.send, page.sleep)
    assert page.of("gone") and not page.of("chat")


def test_the_server_streams_events(home):
    path = home / "sess-1.jsonl"
    write(path, user("Fix the login"))
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{httpd.server_address[1]}/api/live?source=claude&id=sess-1", timeout=5) as res:
            assert res.headers["Content-Type"].startswith("text/event-stream")

            def next_chat():
                name = ""
                for raw in res:
                    line = raw.decode("utf-8").rstrip("\n")
                    if line.startswith("event: "):
                        name = line[7:]
                    elif line.startswith("data: ") and name == "chat":
                        return json.loads(line[6:])

            assert next_chat()["turns"][0]["text"] == "Fix the login"
            begun = time.monotonic()
            write(path, agent("Fixed.", "end_turn", 1))
            assert next_chat()["turns"][0]["text"] == "Fixed."
            assert time.monotonic() - begun < 2
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_a_message_sent_while_the_agent_works_is_part_of_the_conversation():
    say = lambda text, **more: {"type": "assistant", "message": {"content": [{"type": "text", "text": text}], **more}}
    queued = lambda **kept: {"type": "attachment", "uuid": "q1", "timestamp": "2026-12-22T10:00:00Z", "attachment": {"type": "queued_command", "commandMode": "prompt", **kept}}
    turns = claude_code.parse_claude([
        {"type": "user", "uuid": "a", "message": {"content": "Fix the queue"}},
        say("I read the code."),
        queued(prompt="Keep the old field too", origin={"kind": "human"}),
        queued(prompt="<task-notification>done</task-notification>", commandMode="task-notification", origin={"kind": "task-notification"}),
        queued(prompt="Report of a helper", origin={"kind": "peer"}, isMeta=True),
        say("Both are there now.", stop_reason="end_turn"),
    ])
    assert [(turn["role"], turn["text"]) for turn in turns] == [
        ("user", "Fix the queue"), ("assistant", "I read the code."), ("user", "Keep the old field too"), ("assistant", "Both are there now."),
    ]


def test_a_message_that_was_stopped_and_sent_again_is_shown_once():
    ask = lambda uuid, text, after: {"type": "user", "uuid": uuid, "parentUuid": after, "message": {"content": text}}
    turns = claude_code.parse_claude([ask("a", "Not a chat", "z"), ask("b", "Not a chat, a picture of it", "z"), ask("c", "And keep the questions", "b")])
    assert [turn["text"] for turn in turns] == ["Not a chat, a picture of it", "And keep the questions"]


def test_the_sessions_of_the_drawing_agent_are_not_conversations():
    assert own("/tmp/archlens-draw-_gjn_f7j") and own("-tmp-archlens-claude-ab12cd34") and own("/tmp/lector-claude-ab12cd34")
    assert not own("/work/archlens") and not own("/work/archlens-draw")
