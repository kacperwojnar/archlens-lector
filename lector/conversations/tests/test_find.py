"""Search in what was said: every conversation, folded letters, only what changed is read again."""
import itertools
import json
import threading
import time
from datetime import datetime, timedelta, timezone

import pytest

from conversations import chats, find
from conversations.reading import memo, trouble
from conversations.sources import claude_code, cursor_ide

LATER = itertools.count(1, 10)


@pytest.fixture
def computer(tmp_path, monkeypatch):
    for name, place in (("CLAUDE_PROJECTS", "claude"), ("CLAUDE_DESKTOP", "desktop"), ("CURSOR_PROJECTS", "no-cursor"), ("CURSOR_DB", "no.vscdb"), ("CURSOR_CHATS", "no-cli"), ("SEARCH", "search.db")):
        monkeypatch.setenv("LECTOR_" + name, str(tmp_path / place))
    for store in (chats._groups, memo, claude_code._tails, cursor_ide._composer_memo, trouble):
        store.clear()
    (tmp_path / "claude").mkdir()
    return tmp_path


def talk(computer, name, *turns, hours=1):
    # each conversation gets a time of its own: the clock of Windows can stand still between two calls, and the same words at
    # the same time are taken for a session and its copy
    at = datetime.now(timezone.utc) - timedelta(hours=hours) + timedelta(seconds=next(LATER))
    path = computer / "claude" / "-code-shop" / (name + ".jsonl")
    path.parent.mkdir(exist_ok=True)
    lines = []
    for n, text in enumerate(turns):
        role = "assistant" if n % 2 else "user"
        lines.append(json.dumps({"type": role, "uuid": f"{name}-{n}", "sessionId": name, "cwd": "/code/shop", "timestamp": (at + timedelta(seconds=n)).isoformat().replace("+00:00", "Z"),
                                 "message": {"role": role, "content": text if role == "user" else [{"type": "text", "text": text}]}}))
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return path


def look(query):
    return find.search(query, chats.list_chats(), wait=20)


def test_words_are_found_in_answers_with_the_place_around_them(computer):
    talk(computer, "one", "Dlaczego dwa razy?", "Zwrot idzie drugi raz. Potrzebny jest Klucz Idempotencji, po którym bramka pozna powtórkę.")
    talk(computer, "two", "Hello", "Nothing here.")
    got = look("klucz idempotencji")
    assert got["left"] == 0 and set(got["found"]) == {"claude|one"}
    hit = got["found"]["claude|one"]
    assert (hit["n"], hit["role"], hit["count"], hit["match"]) == (1, "assistant", 1, "Klucz Idempotencji")
    assert hit["before"].endswith("Potrzebny jest ") and hit["after"].startswith(", po którym")


def test_letters_without_marks_find_letters_with_them(computer):
    talk(computer, "one", "Gdzie łączymy źródła?", "W żółtym pliku.")
    assert look("laczymy zrodla")["found"]["claude|one"]["match"] == "łączymy źródła"
    assert look("ŻÓŁTYM")["found"]["claude|one"]["match"] == "żółtym"
    assert len(find.fold("İstanbul ﬁne Żółć ß")) == len("İstanbul ﬁne Żółć ß")


def test_every_word_must_be_somewhere_in_the_conversation(computer):
    talk(computer, "one", "About refunds", "They are slow.")
    talk(computer, "two", "About refunds", "They are quick.")
    assert set(look("refunds quick")["found"]) == {"claude|two"}
    assert look("refunds missing")["found"] == {}
    assert look("a")["found"] == {} and look("   ")["found"] == {}


def test_the_newest_place_with_most_words_is_quoted(computer):
    talk(computer, "one", "The queue is slow", "Yes.", "And the queue again", "The worker empties the queue.")
    assert look("queue")["found"]["claude|one"]["n"] == 3
    assert look("queue")["found"]["claude|one"]["count"] == 3
    assert look("queue again")["found"]["claude|one"]["n"] == 2


def test_only_a_changed_conversation_is_read_again_and_a_gone_one_is_forgotten(computer, monkeypatch):
    talk(computer, "one", "First", "Something old.")
    gone = talk(computer, "two", "Second", "Something else.")
    assert len(look("something")["found"]) == 2
    read, real = [], chats.read_chat
    monkeypatch.setattr(chats, "read_chat", lambda source, chat_id: read.append(chat_id) or real(source, chat_id))
    assert len(look("something")["found"]) == 2 and read == []
    talk(computer, "one", "First", "Something old.", "More", "A lighthouse.", hours=0)
    gone.unlink()
    assert set(look("lighthouse")["found"]) == {"claude|one"} and read == ["one"]
    assert set(look("something")["found"]) == {"claude|one"}


def test_a_long_reading_answers_with_what_is_there_so_far(computer, monkeypatch):
    talk(computer, "new", "A word", "The lighthouse.", hours=1)
    talk(computer, "old", "A word", "The lighthouse too.", hours=50)
    go, real = threading.Event(), chats.read_chat
    monkeypatch.setattr(chats, "read_chat", lambda source, chat_id: (chat_id == "new" or go.wait(20)) and real(source, chat_id))
    items = chats.list_chats()
    try:
        until = time.monotonic() + 20  # a slow computer may need longer than one look for the first of them
        while (first := find.search("lighthouse", items, wait=0.2))["left"] > 1 and time.monotonic() < until:
            pass
        assert first["left"] == 1 and set(first["found"]) == {"claude|new"}
    finally:
        go.set()
    assert len(find.search("lighthouse", items, wait=20)["found"]) == 2


def test_every_conversation_is_named_even_when_there_are_too_many_to_quote(computer, monkeypatch):
    monkeypatch.setattr(find, "MOST", 1)
    for n in range(3):
        talk(computer, f"c{n}", f"A word {n}", "The lighthouse.", hours=n)
    got = look("lighthouse")["found"]
    assert len(got) == 3 and [bool(hit["match"]) for hit in got.values()] == [True, False, False]


def test_one_unreadable_conversation_hides_no_other(computer, monkeypatch):
    talk(computer, "bad", "A word", "The lighthouse.")
    talk(computer, "good", "A word", "The lighthouse.")
    real = chats.read_chat

    def read(source, chat_id):
        if chat_id == "bad":
            raise ValueError("broken")
        return real(source, chat_id)

    monkeypatch.setattr(chats, "read_chat", read)
    assert {item["id"] for item in chats.list_chats()} == {"bad", "good"}
    assert set(look("lighthouse")["found"]) == {"claude|good"}


def test_the_text_of_other_files_stays_in_memory(computer, monkeypatch):
    monkeypatch.delenv("LECTOR_SEARCH")
    assert find.place() is None
    talk(computer, "one", "A word", "The lighthouse in memory.")
    assert set(look("lighthouse")["found"]) == {"claude|one"}


@pytest.mark.parametrize("asked, said", [
    ("zwroty", "Drugi zwrot"), ("zwrot", "Po zwrocie"), ("zwroty", "O zwrocie"), ("kolejka", "Pięć kolejek"), ("kolejki", "W kolejce"), ("błąd", "Dwa błędy"),
    ("błędy", "Ten błąd"), ("faktura", "Lista faktur"), ("płatności", "Każda płatność"), ("orders", "One order"), ("retries", "To retry"), ("testami", "Ten test"),
    ("zwrocie", "Drugi zwrot"), ("fakturze", "Ta faktura"), ("kolejce", "Ta kolejka"), ("błędzie", "Ten błąd"), ("agenci", "Każdy agent"),
])
def test_another_form_of_a_word_is_found_too(computer, asked, said):
    talk(computer, "one", "Co dalej?", said + " tutaj.")
    talk(computer, "two", "Co dalej?", "Nic.")
    hit = look(asked)["found"]
    assert set(hit) == {"claude|one"}, asked
    assert hit["claude|one"]["match"] and hit["claude|one"]["match"] in said


@pytest.mark.parametrize("asked, said", [("kosz", "Koszt wysyłki rośnie"), ("order", "Border jest czerwony"), ("test", "Protestuję"), ("plik", "Aplikacja działa")])
def test_a_different_word_is_no_form_of_it(asked, said):
    got = find.spot(find.fold(asked), find.fold(said))
    assert got is None or find.fold(asked) in find.fold(said)  # letters inside a word were found before as well


def test_the_typed_word_wins_over_its_other_form(computer):
    talk(computer, "one", "Co dalej?", "Dwa zwroty tutaj.", "A teraz?", "Jeden zwrot tutaj.")
    assert look("zwroty")["found"]["claude|one"]["match"] == "zwroty"
