"""Every day in all conversations: what belongs to which day, what the model is given of it, and the maps that are kept."""
import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

import pytest

from conversations import chats, find
from conversations.sources import cursor_files, cursor_ide
from conversations.turns import said_at
from days import days
from test_find import computer  # noqa: F401
from test_serve import post, server  # noqa: F401

NOON = datetime(2026, 3, 10, 12, 0)  # on the clock of this computer


def iso(at):
    return at.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def talk(computer, name, *turns, folder="shop"):  # noqa: F811
    """turns: (local time, text) or (local time, text, files that the answer changed); the person begins, then they take turns"""
    lines = []
    for n, (at, text, *files) in enumerate(turns):
        role = "assistant" if n % 2 else "user"
        content = text if role == "user" else [{"type": "text", "text": text}] + [
            {"type": "tool_use", "id": path, "name": "Write", "input": {"file_path": path, "content": "a line that is new here"}} for path in (files[0] if files else [])]
        lines.append(json.dumps({"type": role, "uuid": f"{name}-{n}", "sessionId": name, "cwd": "/code/" + folder, "timestamp": iso(at), "message": {"role": role, "content": content}}))
    path = computer / "claude" / ("-code-" + folder) / (name + ".jsonl")
    path.parent.mkdir(exist_ok=True)
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    stamp = turns[-1][0].timestamp()
    os.utime(path, (stamp, stamp))
    return path


def test_a_conversation_belongs_to_every_day_on_which_something_was_asked(computer):  # noqa: F811
    talk(computer, "one", (NOON, "Why twice?"), (NOON + timedelta(minutes=5), "Because of a retry."), (NOON + timedelta(days=1), "Fix it."), (NOON + timedelta(days=1, minutes=9), "Done.", ["/code/shop/pay.py"]))
    talk(computer, "two", (NOON + timedelta(hours=2), "And the sensor?"), (NOON + timedelta(hours=2, minutes=1), "Wait 750 ms."), folder="weather")
    got = days.history(wait=20)
    assert got["left"] == 0 and [(day["day"], day["talks"], day["asked"], day["projects"]) for day in got["days"]] == [("2026-03-11", 1, 1, ["shop"]), ("2026-03-10", 2, 2, ["shop", "weather"])]
    assert datetime.fromisoformat(got["days"][1]["from"]).astimezone().strftime("%H:%M") == "12:00"
    first = days.one("2026-03-10", wait=20)
    assert [(x["id"], x["first"], x["turns"], x["files"]) for x in first["talks"]] == [("one", "Why twice?", 2, []), ("two", "And the sensor?", 2, [])]
    assert days.one("2026-03-11", wait=20)["talks"][0]["files"] == ["pay.py"]
    assert days.one("2026-03-09", wait=20)["talks"] == []


def test_an_answer_that_ends_after_midnight_belongs_to_its_question(computer):  # noqa: F811
    late = NOON.replace(hour=23, minute=50)
    talk(computer, "one", (late, "One more thing"), (late + timedelta(minutes=30), "Here it is."))
    assert [day["day"] for day in days.history(wait=20)["days"]] == ["2026-03-10"]
    only = days.one("2026-03-10", wait=20)["talks"][0]
    assert only["turns"] == 2 and datetime.fromisoformat(only["to"]).astimezone().strftime("%H:%M") == "00:20"


def test_turns_without_a_time_keep_the_day_on_which_they_were_first_seen():
    said = [{"n": 0, "role": "user"}, {"n": 1, "role": "assistant"}, {"n": 2, "role": "user"}]
    assert find._times(said[:2], {}, 100.0) == [(100.0, 100.0, 0), (100.0, 100.0, 0)]
    assert find._times(said, {0: 100.0, 1: 100.0}, 900.0) == [(100.0, 100.0, 0), (100.0, 100.0, 0), (900.0, 900.0, 0)]


def test_a_summary_that_the_program_wrote_is_nobodys_work():
    said = [{"n": 0, "role": "user", "at": "2026-03-10T10:00:00Z"}, {"n": 1, "role": "user", "kind": "summary", "at": "2026-03-11T10:00:00Z"}]
    assert [asked > 0 for _, asked, _ in find._times(said, {}, 0.0)] == [True, False]


def test_cursor_tells_the_time_in_several_ways():
    assert cursor_ide._bubble_at({"createdAt": "2026-03-10T10:00:00.000Z"}) == "2026-03-10T10:00:00+00:00"
    assert cursor_ide._bubble_at({"timingInfo": {"clientStartTime": 5120.4, "clientEndTime": 1773136800000}}) == "2026-03-10T10:00:00+00:00"
    assert cursor_ide._bubble_at({"timingInfo": {"clientStartTime": 5120.4}, "createdAt": "soon"}) == ""
    rows = [{"role": "user", "message": {"content": [{"type": "text", "text": "<timestamp>Tuesday, Mar 10, 2026, 12:05 PM (UTC+2)</timestamp>\n<user_query>\nWhy?\n</user_query>"}]}}]
    assert [(turn["text"], turn["at"]) for turn in cursor_files.parse_cursor(rows)] == [("Why?", "2026-03-10T12:05:00+02:00")]
    assert said_at("<timestamp>now</timestamp>") == "" and said_at("<timestamp>Tuesday, Mar 40, 2026, 12:05 PM (UTC)</timestamp>") == ""


def test_the_model_gets_every_conversation_with_numbers_that_lead_back(computer):  # noqa: F811
    talk(computer, "one", (NOON, "Why twice?"), (NOON + timedelta(minutes=5), "Because of a retry.", ["/code/shop/pay.py"]))
    talk(computer, "two", (NOON + timedelta(hours=1), "And the sensor?"), (NOON + timedelta(hours=1, minutes=1), "Wait 750 ms."), folder="weather")
    got = days.material("2026-03-10")
    assert "### 1. Why twice? | project: shop\n[1.1] 12:00 PERSON: Why twice?\n[1.2] 12:05 AGENT (changed pay.py): Because of a retry." in got["text"]
    assert got["out"] == 0 and {name: got["refs"]["2.2"][name] for name in ("source", "chat", "id", "n", "role", "q")} == {"source": "claude", "chat": "two", "id": "two-1", "n": 1, "role": "assistant", "q": "Wait 750 ms."}


def test_a_long_conversation_takes_no_room_from_a_short_one(computer, monkeypatch):  # noqa: F811
    monkeypatch.setattr(days, "LETTERS", 6000)
    talk(computer, "long", *[(NOON + timedelta(minutes=n), f"Message {n} " + "word " * 400) for n in range(60)])
    talk(computer, "short", (NOON + timedelta(hours=3), "A small thing"), (NOON + timedelta(hours=3, minutes=1), "It holds."), folder="weather")
    got = days.material("2026-03-10")
    assert len(got["text"]) < 8000 and "A small thing" in got["text"] and "It holds." in got["text"]
    assert "Message 0 " in got["text"] and "Message 58 " in got["text"]
    assert got["out"] > 30 and "messages are left out here" in got["text"]


def test_a_hidden_source_is_in_no_day(computer):  # noqa: F811
    talk(computer, "one", (NOON, "Why twice?"), (NOON, "Because."))
    assert days.history(("claude",), wait=20)["days"] == [] and days.one("2026-03-10", ("claude",), wait=20)["talks"] == []
    assert days.material("2026-03-10", ("claude",))["text"] == ""
    assert len(days.history(("cursor",), wait=20)["days"]) == 1


def test_a_map_is_kept_when_its_conversations_are_gone(computer):  # noqa: F811
    path = talk(computer, "one", (NOON, "Why twice?"), (NOON, "Because."))
    talk(computer, "two", (NOON - timedelta(days=4), "Another day"), (NOON - timedelta(days=4), "Yes."))
    days.save("2026-03-10", {"title": "A refund", "gist": "It goes once now.", "talks": days.material("2026-03-10")["talks"]})
    same = days.one("2026-03-10", wait=20)
    assert same["news"] == 0 and same["map"]["day"] == "2026-03-10" and same["map"]["v"] == 1
    talk(computer, "one", (NOON, "Why twice?"), (NOON, "Because."), (NOON + timedelta(minutes=1), "More"), (NOON + timedelta(minutes=2), "Here."))
    assert days.one("2026-03-10", items=chats.list_chats(), wait=20)["news"] == 1
    path.unlink()
    left = days.one("2026-03-10", items=chats.list_chats(), wait=20)
    assert [(x["id"], x.get("gone")) for x in left["talks"]] == [("one", True)]
    day = days.history(wait=20)["days"][0]
    assert (day["day"], day["talks"], day["gist"], day["projects"]) == ("2026-03-10", 1, "It goes once now.", ["shop"])
    days.save("2026-03-10", None)
    assert [day["day"] for day in days.history(wait=20)["days"]] == ["2026-03-06"]


@pytest.mark.parametrize("name", ["", "../../etc", "2026-3-1", "20260310", "2026-02-30", None])
def test_only_a_day_names_a_file(name):
    with pytest.raises(ValueError):
        days.save(name, {"title": "x"})
    with pytest.raises(ValueError):
        days.load(name)


def test_the_maps_of_other_peoples_files_stay_in_memory(monkeypatch, tmp_path):
    monkeypatch.delenv("LECTOR_DAYS")
    monkeypatch.setenv("LECTOR_CURSOR_DB", str(tmp_path / "x"))
    monkeypatch.setattr(days, "_memory", {})
    assert days.place() is None
    days.save("2026-03-10", {"title": "x"})
    assert days.load("2026-03-10")["title"] == "x"


def test_the_server_gives_the_days_and_keeps_a_map(server, computer):  # noqa: F811
    talk(computer, "one", (NOON, "Why twice?"), (NOON, "Because."))
    get = lambda path: json.loads(urllib.request.urlopen("http://%s:%d" % server.server_address + path, timeout=30).read())  # noqa: E731
    for _ in range(50):
        got = get("/api/days")
        if not got["left"] and got["days"]:
            break
    assert [day["day"] for day in got["days"]] == ["2026-03-10"]
    assert "[1.1]" in get("/api/day/text?on=2026-03-10")["text"]
    assert post(server, "/api/day", {"day": "../x", "map": {}})[0] == 400 and post(server, "/api/day", {"day": "2026-03-10"})[0] == 400
    assert post(server, "/api/day", {"day": "2026-03-10", "map": {"title": "A refund"}})[0] == 200 and get("/api/day?on=2026-03-10")["map"]["title"] == "A refund"
    with pytest.raises(urllib.error.HTTPError) as wrong:
        get("/api/day?on=yesterday")
    assert wrong.value.code == 400
