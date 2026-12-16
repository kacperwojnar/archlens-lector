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


@pytest.fixture
def repo(tmp_path):
    run_git(tmp_path, "init", "-q", "-b", "main")
    return tmp_path
