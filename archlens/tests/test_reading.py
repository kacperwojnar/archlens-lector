"""archlens watches a repository in which somebody works. It must only read: git holds a lock while it writes its index, and a
commit made in that moment fails with "Another git process seems to be running"."""
import os

import pytest

from archlens.gitscope import _diff, git, resolve_scope
from archlens.workspace import worktree_stamp

from .conftest import run_git


@pytest.fixture
def same_text_new_date(tmp_path):
    """One file saved again without a change, which makes git want to write its index, and one that did change."""
    for name in ("same.py", "changed.py"):
        (tmp_path / name).write_text("a = 1\n", encoding="utf-8")
    run_git(tmp_path, "init", "-q", "-b", "main")
    run_git(tmp_path, "add", ".")
    run_git(tmp_path, "commit", "-q", "-m", "one")
    os.utime(tmp_path / "same.py", (1_700_000_000, 1_700_000_000))
    (tmp_path / "changed.py").write_text("a = 1\nb = 2\n", encoding="utf-8")
    return tmp_path


READ = {
    "status": lambda root: worktree_stamp(root),
    "diff": lambda root: [(c.path, c.status, c.adds, c.dels) for c in _diff(root, ["HEAD"])],
    "scope": lambda root: [c.path for c in resolve_scope(root, "worktree")[1].changes],
    "patch": lambda root: git(root, "diff", "--no-color", "HEAD", "--"),
}


@pytest.mark.parametrize("read", READ.values(), ids=READ)
def test_reading_does_not_write_the_index(same_text_new_date, read):
    index = same_text_new_date / ".git" / "index"
    before = (index.read_bytes(), index.stat().st_mtime_ns, index.stat().st_ino)
    said = read(str(same_text_new_date))
    assert (index.read_bytes(), index.stat().st_mtime_ns, index.stat().st_ino) == before
    (same_text_new_date / ".git" / "index.lock").touch()  # somebody commits right now
    assert read(str(same_text_new_date)) == said


def test_a_file_saved_without_a_change_is_not_shown_as_changed(same_text_new_date):
    assert READ["diff"](str(same_text_new_date)) == [("changed.py", "M", 1, 0)]


def test_a_second_worktree_has_an_index_of_its_own(same_text_new_date, tmp_path_factory):
    other = tmp_path_factory.mktemp("second") / "tree"
    run_git(same_text_new_date, "worktree", "add", "-q", str(other), "-b", "other")
    (other / "new.py").write_text("c = 3\n", encoding="utf-8")
    run_git(other, "add", "new.py")
    assert [c.path for c in _diff(str(other), ["HEAD"])] == ["new.py"]


def test_a_repository_without_an_index_can_be_read(tmp_path):
    run_git(tmp_path, "init", "-q")
    assert git(str(tmp_path), "diff", "--name-only") == b""
