"""What was explained is kept on the computer, one file for each tree, and not only in one browser."""
import json

import pytest

from explain import trees
from test_serve import get, post, server  # noqa: F401


def tree(topic, at="2026-12-24T10:00:00.000Z", **more):
    return {"topic": topic, "updatedAt": at, "rootId": "root", "shape": [["root", None, topic, "root", "", 1, 0]], "source": "print(1)", "plan": {"patterns": ["Outbox"], "answer": "long"},
            "nodes": {"root": {"id": "root", "parent": None, "title": topic}}, **more}


def test_a_tree_is_kept_listed_and_forgotten():
    trees.save("chat-claude-1", tree("Zwrot idzie dwa razy"))
    trees.save("chat-claude-2", tree("Kolejka", "2026-12-24T11:00:00.000Z"))
    said = trees.listed()
    assert [t["topic"] for t in said["trees"]] == ["Kolejka", "Zwrot idzie dwa razy"] and said["gone"] == {}  # the newest first
    assert "nodes" not in said["trees"][0] and said["trees"][0]["source"] is True and said["trees"][0]["plan"] == {"patterns": ["Outbox"]}  # a list carries no contents
    assert trees.load("chat-claude-1")["nodes"]["root"]["title"] == "Zwrot idzie dwa razy"
    trees.save("chat-claude-1", tree("Zwrot raz", "2026-12-24T12:00:00.000Z"))
    assert [t["topic"] for t in trees.listed()["trees"]] == ["Zwrot raz", "Kolejka"]
    trees.save("chat-claude-1", None)
    said = trees.listed()
    assert [t["topic"] for t in said["trees"]] == ["Kolejka"] and list(said["gone"]) == ["chat-claude-1"] and trees.load("chat-claude-1") is None
    trees.save("chat-claude-1", tree("Przywrócone"))  # the deletion was taken back
    assert trees.listed()["gone"] == {} and len(trees.listed()["trees"]) == 2


def test_one_broken_file_hides_no_other():
    trees.save("good", tree("Dobre"))
    (trees.place() / "broken.json").write_text('{"topic": "ucięte', encoding="utf-8")
    (trees.place() / "other.json").write_text("[1, 2]", encoding="utf-8")
    assert [t["topic"] for t in trees.listed()["trees"]] == ["Dobre"] and trees.load("broken") is None


@pytest.mark.parametrize("name", ["", "../settings", "a/b", "a\\b", "x.json", "-x", "é", "a" * 141, None])
def test_a_name_never_leads_out_of_the_folder(name):
    with pytest.raises(ValueError):
        trees.save(name, tree("x"))
    with pytest.raises(ValueError):
        trees.load(name)


def test_nothing_is_written_while_other_files_are_read(monkeypatch, tmp_path):
    monkeypatch.delenv("LECTOR_TREES")
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("USERPROFILE", str(tmp_path))
    monkeypatch.setenv("LECTOR_CLAUDE_PROJECTS", str(tmp_path / "other"))
    monkeypatch.setattr(trees, "_memory", {})
    monkeypatch.setattr(trees, "_gone", {})
    trees.save("one", tree("W pamięci"))
    assert trees.listed()["trees"][0]["topic"] == "W pamięci" and trees.load("one")["topic"] == "W pamięci"
    trees.save("one", None)
    assert trees.listed()["trees"] == [] and "one" in trees.listed()["gone"] and not (tmp_path / ".lector").exists()


def test_the_page_can_keep_and_read_a_tree(server):  # noqa: F811
    assert post(server, "/api/tree", {"id": "chat-claude-7", "tree": tree("Przez serwer")}) == (200, '{"ok": true}')
    assert [t["id"] for t in json.loads(get(server, "/api/trees")[1])["trees"]] == ["chat-claude-7"]
    assert json.loads(get(server, "/api/tree?id=chat-claude-7")[1])["tree"]["topic"] == "Przez serwer"
    assert json.loads(get(server, "/api/tree?id=nobody")[1])["tree"] is None
    for wrong in ({"id": "../x", "tree": tree("x")}, {"id": "x"}, {"id": "x", "tree": [1]}, {"id": "x", "tree": {"topic": "no nodes"}}):
        assert post(server, "/api/tree", wrong)[0] == 400
    assert post(server, "/api/tree", {"id": "chat-claude-7", "tree": None})[0] == 200 and json.loads(get(server, "/api/trees")[1])["trees"] == []
