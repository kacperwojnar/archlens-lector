"""Where conversations come from: one file for each source, and all of them give the same.

A source only reads. It skips what it cannot understand and notes it, so that one broken file hides nothing else. To add one, write a
file here that ends with a SOURCE, and put it into GROUPS in chats.py, whose order says which source wins.
"""
from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple


class Source(NamedTuple):
    name: str
    listed: Callable[[], list[dict]]  # every conversation, for the list: id, source ("cursor" or "claude"), project, title, updated, and turns as their number
    live: bool  # plain files or one database, cheap to look at again. The others are read again only after they changed, and can take seconds then
    read: Callable[[str], dict | None] | None = None  # one conversation with its turns, by its id
    place: Callable[[str], tuple[list[str], str] | None] | None = None  # the folders it was started in, newest first, and when it began
    files: Callable[[str], list[Path]] | None = None  # what changes on the disk while it goes on
