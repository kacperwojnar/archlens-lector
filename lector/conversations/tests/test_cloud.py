"""What the add-on for the browser brings: conversations of claude.ai and sessions in the cloud. Everything here is invented."""
import base64
import json
import threading
import urllib.error
import urllib.request

from conversations import chats, cloud, kept
from conversations.reading import _db_uri
from conversations.sources import claude_code, cursor_files
import pytest
import serve


@pytest.fixture(autouse=True)
def fresh(tmp_path, monkeypatch):
    monkeypatch.setenv("LECTOR_KEPT", str(tmp_path / "kept" / "kept.db"))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "projects"))
    for name in ("LECTOR_CURSOR_PROJECTS", "LECTOR_CURSOR_CHATS", "LECTOR_CURSOR_DB"):
        monkeypatch.setenv(name, str(tmp_path / "none"))
    monkeypatch.setattr(cloud, "_heard", 0.0)
    monkeypatch.setattr(cloud, "_counted", ())
    monkeypatch.setattr(cloud, "_known", {})
    monkeypatch.setattr(cloud, "state", {"on": "", "done": 0, "total": 0, "error": ""})
    monkeypatch.setattr(kept, "_listed", {})
    monkeypatch.setattr(cloud, "_looks", {})
    monkeypatch.setattr(cloud, "_asked", {"open": 0.0, "list": 0.0})


def row(chat_id="session_01", title="Popraw zwroty", updated="2026-12-01T10:00:00Z", **more):
    return {"id": chat_id, "title": title, "updated_at": updated, "session_context": {"sources": [{"url": "https://github.com/someone/webshop.git"}]}, **more}


def event(n, kind="user", text="Dlaczego?", **more):
    return {"type": kind, "uuid": f"e{n}", "created_at": f"2026-12-01T10:{n:02d}:00Z", "message": {"role": kind, "content": text}, **more}


def listing(kind, *rows):
    return cloud.take({"do": "list", "kind": kind, "rows": list(rows)})["need"]


def text(chat_id, *events, **more):
    return cloud.take({"do": "text", "kind": "code", "id": chat_id, "events": list(events), "at": "e9", **more})["new"]


def found():
    return {item["id"]: item for item in chats.list_chats()}


def said(chat_id):
    return [turn["text"] for turn in chats.read_chat("claude", chat_id)["turns"]]


def test_a_session_is_asked_for_until_its_text_is_here_and_again_when_it_grows():
    assert listing("code", row()) == {"session_01": ""}
    assert found()["session_01"]["bare"] and found()["session_01"]["project"] == "webshop"
    assert text("session_01", event(1), event(2, "assistant", [{"type": "text", "text": "Bo tak."}]), updated="2026-12-01T10:00:00Z") == 2
    assert listing("code", row()) == {}
    assert said("session_01") == ["Dlaczego?", "Bo tak."] and not found()["session_01"].get("bare")
    assert listing("code", row(updated="2026-12-01T11:00:00Z")) == {"session_01": "e9"}


def test_an_event_that_comes_twice_or_late_stands_once_and_in_its_place():
    listing("code", row())
    assert text("session_01", event(5, text="pierwsze"), event(7, text="trzecie")) == 2
    assert text("session_01", event(7, text="trzecie"), event(6, text="drugie")) == 1
    assert said("session_01")[0].startswith("pierwsze") and "\n".join(said("session_01")).split() == ["pierwsze", "drugie", "trzecie"]
    cloud._known.clear()  # after a new start the file says what is there
    assert text("session_01", event(6, text="drugie"), event(8, text="czwarte")) == 1
    assert "\n".join(said("session_01")).split() == ["pierwsze", "drugie", "trzecie", "czwarte"]


def test_a_new_title_reaches_a_session_that_is_already_written_down():
    listing("code", row(title="Stary"))
    text("session_01", event(1), updated="2026-12-01T10:00:00Z")
    listing("code", row(title="Nowy"))
    assert found()["session_01"]["title"] == "Nowy"


@pytest.mark.parametrize("wrong", [
    {"type": "system", "uuid": "a"}, {"type": "user"}, "text", None, {"type": "user", "uuid": "a", "message": {"content": []}},
    event(1, parent_tool_use_id="t1"), event(1, isSynthetic=True), event(1, isReplay=True), event(1, "assistant", [{"type": "thinking", "thinking": "x"}]),
])
def test_only_what_the_person_and_the_agent_said_is_a_row(wrong):
    assert cloud.row_of(wrong) is None


def test_results_of_tools_are_not_written_down():
    kept_row = cloud.row_of(event(1, "user", [{"type": "tool_result", "tool_use_id": "t", "content": "dużo"}]))
    assert kept_row["message"]["content"] == [{"type": "tool_result"}]


def test_a_conversation_of_claude_ai_has_its_title_at_once_and_its_text_later():
    chat = {"uuid": "chat-1", "name": "Plan podróży", "updated_at": "2026-12-01T10:00:00Z"}
    assert listing("chat", chat, {**chat, "uuid": "chat-2", "is_temporary": True}, {"uuid": "../../etc"}) == {"chat-1": ""}
    assert found()["chat-1"]["bare"] and found()["chat-1"]["link"].endswith("/chat-1")
    talk = {**chat, "chat_messages": [{"uuid": "m1", "sender": "human", "text": "Dokąd?", "created_at": "2026-12-01T10:00:00Z"}]}
    assert cloud.take({"do": "text", "kind": "chat", "id": "chat-1", "talk": talk, "updated": chat["updated_at"]})["new"] == 1
    assert said("chat-1") == ["Dokąd?"] and listing("chat", chat) == {}


def test_what_cannot_be_read_is_not_asked_for_every_minute():
    listing("chat", {"uuid": "chat-1", "name": "Pusta", "updated_at": "2026-12-01T10:00:00Z"})
    cloud.take({"do": "text", "kind": "chat", "id": "chat-1", "talk": None, "updated": "2026-12-01T10:00:00Z"})
    assert listing("chat", {"uuid": "chat-1", "name": "Pusta", "updated_at": "2026-12-01T10:00:00Z"}) == {}
    assert listing("chat", {"uuid": "chat-1", "name": "Pusta", "updated_at": "2026-12-02T10:00:00Z"}) == {"chat-1": ""}


def test_a_name_of_a_repository_cannot_lead_out_of_the_folder(tmp_path):
    for url in ("https://x/..", "https://x/../..", "git@host:a/.git", "https://x/a\\..\\b"):
        listing("code", row("session_02", session_context={"sources": [{"url": url}]}))
        text("session_02", event(1))
    written = [path for path in tmp_path.rglob("*.jsonl")]
    assert written and all(path.parent.parent == kept.cloud() for path in written)


def test_a_session_in_the_cloud_knows_the_same_repository_on_this_computer(tmp_path):
    here = tmp_path / "code" / "webshop"
    here.mkdir(parents=True)
    local = tmp_path / "projects" / "p" / "local.jsonl"
    local.parent.mkdir(parents=True)
    local.write_text(json.dumps({"type": "user", "uuid": "u", "cwd": str(here), "timestamp": "2026-12-01T09:00:00Z", "message": {"role": "user", "content": "Tu"}}) + "\n", encoding="utf-8")
    listing("code", row())
    text("session_01", event(1))
    assert str(here) in json.dumps(chats.place_of("claude", "session_01")).replace("\\\\", "\\")


def test_the_view_says_whether_the_add_on_is_there_and_how_much_came():
    assert not cloud.view()["ever"] and not cloud.view()["here"]
    cloud.take({"do": "hello", "v": "1.0"})
    listing("code", row(), row("session_02"))
    text("session_01", event(1), updated="2026-12-01T10:00:00Z")
    cloud.take({"do": "state", "on": "code", "done": 1, "total": 2, "error": ""})
    seen = cloud.view()
    assert seen["here"] and seen["ever"] and seen["code"] == [1, 2] and (seen["on"], seen["done"], seen["total"]) == ("code", 1, 2)


def test_only_the_add_on_may_hand_over_and_only_there():
    server = serve.Server(("127.0.0.1", 0), serve.Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def ask(origin, path="/api/claude/sync"):
        request = urllib.request.Request(f"http://127.0.0.1:{server.server_port}{path}", b'{"do": "hello"}', {"Origin": origin, "Content-Type": "application/json"})
        try:
            with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=5) as answer:
                return answer.status
        except urllib.error.HTTPError as exc:
            return exc.code

    try:
        assert ask(cloud.origin()) == 200
        assert ask("chrome-extension://" + "a" * 32) == ask("https://claude.ai") == ask("https://example.com") == 403
        assert ask(cloud.origin(), "/api/settings") == 403
    finally:
        server.shutdown()
        server.server_close()


def test_the_key_of_the_add_on_is_a_public_one():
    key = base64.b64decode(cloud.manifest()["key"])
    assert b"rsaEncryption" not in key and len(key) < 400 and key[:2] == b"\x30\x82"  # a public key in DER: a private one is over 1000 bytes long
    assert set(cloud.manifest()["host_permissions"]) == {"https://claude.ai/*", "http://127.0.0.1/*"} and "cookies" not in cloud.manifest()["permissions"]


def test_conversations_of_the_other_side_of_a_computer_are_found(tmp_path, monkeypatch):
    """Windows and the Linux inside it have a home each."""
    other = tmp_path / "other"
    at = other / ".claude" / "projects" / "p" / "over-there.jsonl"
    at.parent.mkdir(parents=True)
    at.write_text(json.dumps({"type": "user", "uuid": "u", "cwd": "/home/x/api", "timestamp": "2026-12-01T09:00:00Z", "message": {"role": "user", "content": "Z drugiej strony"}}) + "\n", encoding="utf-8")
    monkeypatch.setenv("LECTOR_HOMES", str(other))
    monkeypatch.delenv("LECTOR_CLAUDE_PROJECTS")
    monkeypatch.setenv("HOME", str(tmp_path / "home"))
    monkeypatch.setenv("USERPROFILE", str(tmp_path / "home"))
    assert at.parent.parent in claude_code.claude_project_roots()
    assert other / ".cursor" / "projects" in cursor_files.cursor_roots()


def test_a_database_on_a_share_is_opened_by_a_path_sqlite_takes(monkeypatch):
    class Share:
        def resolve(self):
            return self

        def as_uri(self):
            return "file://wsl.localhost/Ubuntu/home/x/state.vscdb"

    assert _db_uri(Share()) == "file:////wsl.localhost/Ubuntu/home/x/state.vscdb?mode=ro"


class Clock:
    def __init__(self, monkeypatch):
        self.now = 1000.0
        monkeypatch.setattr(cloud.time, "monotonic", lambda: self.now)

    def sleep(self, seconds):
        self.now += seconds


def test_the_addon_is_sent_to_the_conversation_on_the_screen_and_nowhere_while_nobody_looks(monkeypatch):
    clock = Clock(monkeypatch)
    cloud.take({"do": "hello"})
    listing("code", row())
    text("session_01", event(1), updated="2026-12-01T10:00:00Z")
    cloud.take({"do": "state", "on": "ready"})
    begun = clock.now
    assert cloud.wait(clock.sleep) == {"go": ""} and clock.now - begun >= cloud.HOLD  # held, so that it does not ask again and again

    def watched(chat_id):
        def sleep(seconds):
            clock.sleep(seconds)
            cloud.looks(chat_id)
        cloud.looks(chat_id)
        return cloud.wait(sleep)

    cloud.take({"do": "hello"})  # the minute's round has just read the lists
    sent = [(clock.now, watched("session_01")) for _ in range(8)]
    kinds = [errand["go"] for _, errand in sent if errand["go"]]
    assert sent[0][1] == {"go": "code", "id": "session_01", "at": "e9"} and kinds.count("lists") >= 1
    assert clock.now - begun < 120 and len(kinds) <= (clock.now - begun) / cloud.OPEN + 3  # never quicker than it was said
    assert {errand["go"] for errand in (watched("") for _ in range(4))} <= {"", "lists"}  # a conversation of this computer needs nothing from there


def test_the_addon_does_not_hurry_when_nobody_is_signed_in(monkeypatch):
    clock = Clock(monkeypatch)
    cloud.take({"do": "hello"})
    cloud.take({"do": "state", "on": "signin"})

    def sleep(seconds):
        clock.sleep(seconds)
        cloud.looks("session_01")

    begun = clock.now
    while cloud.wait(sleep)["go"] != "lists":
        pass
    assert clock.now - begun >= 2 * cloud.LIST - 1
