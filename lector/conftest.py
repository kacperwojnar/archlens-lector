import sys
from pathlib import Path

import pytest

import beside  # noqa: F401  (first: it finds archlens)

for folder in Path(__file__).resolve().parent.glob("*/tests"):  # the invented computers and servers of one feature serve the tests of another
    sys.path.append(str(folder))
sys.path.append(str(Path(__file__).resolve().parent / "tests"))

from conversations import find, kept  # noqa: E402
from conversations.sources import claude_web


@pytest.fixture(autouse=True)
def nothing_of_this_computer(tmp_path_factory, monkeypatch):
    """No test reads or writes the conversations that are kept on the computer it runs on."""
    folder = tmp_path_factory.mktemp("kept")
    monkeypatch.setenv("LECTOR_KEPT", str(folder / "claude-chats.db"))
    monkeypatch.setenv("LECTOR_SEARCH", str(folder / "search.db"))
    monkeypatch.setenv("LECTOR_DAYS", str(folder / "days"))
    monkeypatch.setenv("LECTOR_TREES", str(folder / "trees"))
    monkeypatch.setenv("LECTOR_DOWNLOADS", str(folder / "Downloads"))
    monkeypatch.setattr(kept, "_heads", ((), {}))
    monkeypatch.setattr(claude_web, "_web", {})
    yield
    reader = find._reading  # what a test has started to read must not go on into the next one
    if reader is not None:
        reader.join(30)
