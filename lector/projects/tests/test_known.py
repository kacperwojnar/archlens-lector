"""The projects behind the conversations: which there are, what is told about one, and what a model may look up for an answer."""
import json
import os
import subprocess
from pathlib import Path
from urllib.parse import quote

import pytest

from projects import known
from archlens.shared import signin
from test_every_chat import computer  # noqa: F401  the invented computer
from test_serve import get, post, server, use_claude  # noqa: F401

SESSION = "aaaaaaaa-1111-4222-8333-444444444444"
LOOKING = '''import json, os, sys, urllib.request
args = sys.argv[1:]
if args[:2] == ["auth", "status"]:
    print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"})); sys.exit()
asked = sys.stdin.read()
with open(os.environ["FAKE_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": args, "asked": asked}) + "\\n")
text = "No tools."
if "--mcp-config" in args:
    at = args[args.index("--mcp-config") + 1]
    at = json.loads(at if at.lstrip().startswith("{") else open(at, encoding="utf-8").read())["mcpServers"]["look"]["url"]
    def call(name, given):
        body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": given}}
        print(json.dumps({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "mcp__look__" + name, "input": given}]}}), flush=True)
        return json.loads(urllib.request.urlopen(urllib.request.Request(at, json.dumps(body).encode(), {"content-type": "application/json"})).read())["result"]["content"][0]["text"]
    text = call("read_file", {"path": "shop.py"}) + " | " + call("read_message", {"number": 1})
print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": text}}}), flush=True)
print(json.dumps({"type": "result", "is_error": False, "result": text, "usage": {"input_tokens": 5, "output_tokens": 3}}))
'''


@pytest.fixture
def talk(computer, monkeypatch):  # noqa: F811
    """One conversation in one invented project."""
    root = computer / "bakery"
    root.mkdir()
    for args in (["init", "-q"], ["config", "user.email", "test@example.com"], ["config", "user.name", "test"]):
        subprocess.run(["git", "-C", str(root), *args], check=True)
    (root / "README.md").write_text("# Bakery\n\nPeople order bread in the evening.\n", encoding="utf-8")
    (root / "shop.py").write_text('"""Takes the orders."""\nMOST_LOAVES = 7\n', encoding="utf-8")
    folder = computer / "claude" / "projects" / "bakery"
    folder.mkdir()
    rows = [{"type": kind, "uuid": f"u{n}", "timestamp": f"2026-01-02T10:00:0{n}.000Z", "cwd": str(root), "sessionId": SESSION, "message": {"role": kind, "content": text}}
            for n, (kind, text) in enumerate([("user", "Nobody may order the whole oven."), ("assistant", "There is a limit now.")])]
    (folder / f"{SESSION}.jsonl").write_text("\n".join(map(json.dumps, rows)) + "\n", encoding="utf-8")
    monkeypatch.setenv("ARCHLENS_PROJECTS", str(computer / "projects.json"))
    monkeypatch.setitem(known._list, "projects", [])
    return root


def test_a_project_of_a_conversation_and_one_that_was_opened_on_the_map_are_known(talk, computer):  # noqa: F811
    (computer / "harbour").mkdir()
    (computer / "projects.json").write_text(json.dumps({"projects": [str(computer / "harbour"), str(talk), str(computer / "gone")]}), encoding="utf-8")
    assert [one["name"] for one in known.projects(True)] == ["bakery", "harbour"]
    assert known.root_of(known.key_of(str(talk))) == str(talk) and known.root_of("no such key") == ""


def test_a_folder_that_holds_everything_is_no_project(tmp_path, monkeypatch):
    monkeypatch.setattr(Path, "home", lambda: tmp_path / "home")
    (tmp_path / "home" / "code").mkdir(parents=True)
    assert known._folder([str(tmp_path / "home"), str(tmp_path), "/", "relative", str(tmp_path / "gone")]) == ""
    assert known._folder([str(tmp_path / "home" / "code")]) == os.path.realpath(tmp_path / "home" / "code")


def test_the_page_gets_the_projects_without_their_paths_and_what_one_is(server, talk):  # noqa: F811
    listed = json.loads(get(server, "/api/projects")[1])["projects"]
    assert [one["name"] for one in listed] == ["bakery"] and str(talk) not in json.dumps(listed)
    for at in (f"source=claude&id={SESSION}", f"source=project&id={listed[0]['key']}"):
        told = json.loads(get(server, f"/api/brief?{at}&words=how+does+it+work")[1])
        assert told["name"] == "bakery" and "order bread in the evening" in told["text"], at
    assert json.loads(get(server, "/api/brief?source=project&id=nothing")[1])["text"] == ""


@pytest.fixture
def model(server, tmp_path, monkeypatch):  # noqa: F811
    fake, log = tmp_path / "looking.py", tmp_path / "log.jsonl"
    fake.write_text(LOOKING, encoding="utf-8")
    monkeypatch.setenv("FAKE_LOG", str(log))
    use_claude(monkeypatch, str(fake))
    monkeypatch.setattr("serve.PORT", server.server_address[1])
    signin.clear_status()

    def send(**item):
        status, body = post(server, "/api/generate", {"prompt": "What is the limit?", "provider": "claude", **item})
        assert status == 200, body
        return body, json.loads(log.read_text(encoding="utf-8").splitlines()[-1])

    return send


def test_a_question_in_a_conversation_reads_its_code_and_its_words(model, talk):
    body, _ = model(look={"source": "claude", "id": SESSION})
    assert "MOST_LOAVES = 7" in body and "Nobody may order the whole oven." in body
    assert '"on": "look"' in body and "shop.py" in body.split("MOST_LOAVES")[0]
    assert json.loads(body.split("@@USAGE ")[1])["read"] == ["shop.py"]


def test_without_being_asked_for_there_are_no_tools(model, talk):
    body, told = model()
    assert "No tools." in body and "--mcp-config" not in told["args"] and "read" not in json.loads(body.split("@@USAGE ")[1])


def test_where_there_is_nothing_to_look_into_nothing_is_said_about_looking(model, talk):
    body, told = model(prompt="Before.\nYOU CAN LOOK\nYou have tools.\n- Search first.\nAfter.", look={"source": "claude", "id": "unknown"})
    assert "No tools." in body and "YOU CAN LOOK" not in told["asked"] and "Before.\nAfter." in told["asked"]


def test_cursor_looks_things_up_in_rounds(server, talk, tmp_path, monkeypatch):  # noqa: F811
    fake = tmp_path / "agent.py"
    fake.write_text('''import json, sys
if sys.argv[1:2] == ["status"]:
    print("Logged in as test"); sys.exit()
asked = sys.stdin.read()
text = "At most 7 loaves." if "MOST_LOAVES = 7" in asked else '@@LOOK {"search_code": {"pattern": "loaves"}}'
print(json.dumps({"type": "assistant", "timestamp_ms": 1, "message": {"role": "assistant", "content": [{"type": "text", "text": text}]}}), flush=True)
print(json.dumps({"type": "result", "is_error": False, "result": text, "usage": {"inputTokens": 1, "outputTokens": 1}}))
''', encoding="utf-8")
    monkeypatch.setenv("LECTOR_CURSOR_AGENT", str(fake))
    signin.clear_status()
    status, body = post(server, "/api/generate", {"prompt": "What is the limit?", "provider": "cursor", "look": {"source": "claude", "id": SESSION}})
    assert status == 200 and "At most 7 loaves." in body and "@@LOOK" not in body and '"on": "look"' in body


def test_a_question_in_the_words_of_a_project_finds_it_without_being_told(server, talk, computer):  # noqa: F811
    """Nobody has to say which project they mean; a question about anything else belongs to none."""
    (computer / "harbour").mkdir()
    (computer / "harbour" / "README.md").write_text("# Harbour\n\nShips wait for a free berth and pay by the hour.\n", encoding="utf-8")
    (computer / "projects.json").write_text(json.dumps({"projects": [str(computer / "harbour"), str(talk)]}), encoding="utf-8")
    known.projects(True)
    asked = lambda q: next((one["name"] for one in known.projects() if one["key"] == json.loads(get(server, "/api/guess?q=" + quote(q))[1])["key"]), "")  # noqa: E731
    assert asked("how many ships fit when no berth is free?") == "harbour"
    assert asked("when can people order bread for the evening?") == "bakery"
    assert asked("may somebody order the whole oven?") == "bakery"  # said only in a conversation
    assert asked("what is a berth of ships") == asked("how do I cook a soup for sunday") == asked("bread") == ""
