import os
import subprocess

import pytest


def run_git(root, *args):
    subprocess.run(["git", "-C", str(root), "-c", "user.name=archlens", "-c", "user.email=archlens@example.invalid",
                    "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", *args],
                   check=True, capture_output=True)


def write(root, rel, text):
    path = os.path.join(str(root), *rel.split("/"))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)


@pytest.fixture(autouse=True)
def own_projects(tmp_path_factory, monkeypatch):
    """No test reads or changes the list of projects of the person who runs it."""
    path = tmp_path_factory.mktemp("home") / "projects.json"
    monkeypatch.setenv("ARCHLENS_PROJECTS", str(path))
    return path


@pytest.fixture
def repo(tmp_path):
    run_git(tmp_path, "init", "-q", "-b", "main")
    return tmp_path
