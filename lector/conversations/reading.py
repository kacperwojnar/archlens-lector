"""Reading the files and databases of other programs without disturbing them, and only once while they do not change.

A database is opened to read only, or read from a copy; nothing is written back. What could not be read is noted (see problems) and
never stops the rest.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime, timezone
from pathlib import Path




def _linux_homes() -> list[Path]:
    """The homes in the Linux systems that run inside this Windows (WSL). One that is switched off is not started for this."""
    said = subprocess.run(["wsl.exe", "--list", "--running", "--quiet"], capture_output=True, timeout=6, creationflags=0x08000000).stdout
    names = said.decode("utf-16-le" if b"\0" in said else "utf-8", "replace").replace("\ufeff", "").splitlines()
    return [home for name in map(str.strip, names) if name and not name.startswith("docker-desktop") for root in [Path(rf"\\wsl.localhost\{name}")] for home in [root / "root", *(root / "home").iterdir()]]


def _windows_homes() -> list[Path]:
    """The homes of Windows, seen from a Linux inside it."""
    if "microsoft" not in Path("/proc/version").read_text(encoding="utf-8", errors="replace").lower():
        return []
    return [home for disk in Path("/mnt").iterdir() if len(disk.name) == 1 for home in (disk / "Users").glob("*") if home.name not in ("Public", "Default", "All Users", "Default User")]


_homes: tuple[float, list[Path]] = (0.0, [])
HOMES_LOOK = 60.0


def other_homes() -> list[Path]:
    """Agents are often used on both sides of one computer, in Windows and in the Linux inside it. Each side has a home of its own."""
    global _homes
    override = os.environ.get("LECTOR_HOMES")
    if override is not None:
        return [Path(item) for item in override.split(os.pathsep) if item]
    if isolated():
        return []
    if not _homes[0] or time.monotonic() - _homes[0] > HOMES_LOOK:
        found = []
        try:
            for home in _linux_homes() if os.name == "nt" else _windows_homes() if sys.platform == "linux" else []:
                try:
                    if any((home / name).is_dir() for name in (".claude", ".cursor", "AppData/Roaming/Cursor", ".config/Cursor")):
                        found.append(home)
                except OSError:
                    continue
        except (OSError, subprocess.SubprocessError):
            pass
        _homes = (time.monotonic(), found)
    return _homes[1]


def store_apps() -> list[Path]:
    """Where the Claude app from the Microsoft Store or its installer package keeps what others keep in %APPDATA%/Claude."""
    local = os.environ.get("LOCALAPPDATA")
    try:
        return sorted((Path(local) / "Packages").glob("Claude_*/LocalCache/Roaming/Claude")) if local else []
    except OSError:
        return []


def mtime(path: Path) -> str:
    try:
        stamp = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
    except OSError:
        return ""
    return stamp.isoformat()


def read_lines(path: Path) -> list[dict]:
    try:
        size = path.stat().st_size
    except OSError:
        return []
    if size <= 0:
        return []
    rows: list[dict] = []
    try:
        with path.open(encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if isinstance(item, dict):
                    rows.append(item)
    except OSError:
        return []
    return rows


files_lock = threading.RLock()
memo: dict[str, tuple[tuple, object]] = {}


def stat_key(*paths: Path) -> tuple:
    key = []
    for path in paths:
        try:
            stat = path.stat()
            key.append((stat.st_ino, stat.st_mtime_ns, stat.st_size))
        except OSError:
            key.append(None)
    return tuple(key)


trouble: dict[str, str] = {}  # what could not be read the last time: "source|place" -> why


def note(name: str, exc: BaseException | None) -> None:
    if exc is None:
        trouble.pop(name, None)
    else:
        trouble[name] = f"{type(exc).__name__}: {exc}"[:300]


def problems() -> list[dict]:
    """Places that hold conversations and could not be read."""
    out: dict[str, dict] = {}
    for name, why in sorted(trouble.items()):
        source, _, place = name.partition("|")
        out.setdefault(place or source, {"source": source, "place": place, "why": why})  # one broken file is one problem
    return list(out.values())


def remember(name: str, paths: list[Path], make, default=None, age: float = 0.0):
    """The value made from these files, made again only after one of them changed (or, with age, when it is that old:
    Windows can write into a database without moving its time). When making it fails, because a program is writing
    just now or a file is damaged, what was read before stays and the failure is noted."""
    key = stat_key(*paths)
    with files_lock:
        known = memo.get(name)
        if known and known[0] == key and not (age and time.monotonic() - _made.get(name, 0.0) > age):
            return known[1]
    try:
        value = make()
    except Exception as exc:  # one file never takes the others with it
        note(name, exc)
        return known[1] if known else default
    note(name, None)
    with files_lock:
        memo[name] = (key, value)
        _made[name] = time.monotonic()
    return value


_made: dict[str, float] = {}
DB_AGE = 30.0


def sql(db: Path, table: str, query: str, args: tuple = ()) -> list[tuple]:
    """The rows of a query on one table; none when the database has no such table. Raises when it cannot be read now."""
    con = connect(db)
    try:
        if not con.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (table,)).fetchone():
            return []
        return con.execute(query, args).fetchall()
    finally:
        con.close()


def per_db(source: str, dbs: list[Path], read) -> list[dict]:
    """What read() finds in each database, each read again only after it changed."""
    items: list[dict] = []
    for db in dbs:
        if db.is_file():
            items.extend(remember(f"{source}|{db}", with_journal(db), lambda db=db: read(db), default=[], age=DB_AGE))
    return items


def quiet_for(path: Path) -> float:
    try:
        return max(0.0, time.time() - path.stat().st_mtime)
    except OSError:
        return 1e9


def ms_iso(value: object) -> str:
    try:
        stamp = float(value)
    except (TypeError, ValueError):
        return ""
    if stamp > 10_000_000_000:
        stamp = stamp / 1000
    if stamp <= 0:
        return ""
    return datetime.fromtimestamp(stamp, timezone.utc).isoformat()


def age_of(iso: str) -> float:
    try:
        stamp = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return 1e9
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=timezone.utc)
    return max(0.0, time.time() - stamp.timestamp())


def _db_uri(path: Path) -> str:
    """Read only. A file on a share (\\\\wsl.localhost\\...) has its server written as a part of the path: SQLite refuses it as a host."""
    uri = path.resolve().as_uri()
    return (uri if uri.startswith("file:///") else "file:////" + uri.removeprefix("file://")) + "?mode=ro"


class _Copied(sqlite3.Connection):
    """A database that is read from a copy; the copy goes with the connection."""
    folder = ""

    def close(self) -> None:
        super().close()
        if self.folder:
            shutil.rmtree(self.folder, ignore_errors=True)


COPY_MAX = 400 * 1024 * 1024


def connect(path: Path) -> sqlite3.Connection:
    """The database, only to read it. One with a journal beside it (WAL) may be opened only where a file can be made next to it:
    when that is refused, a finished one is read as it lies and one in use from a copy. Raises when nothing helps."""

    def tried(where: str, **more) -> sqlite3.Connection:
        con = sqlite3.connect(where, uri=True, timeout=3, **more)
        try:
            con.execute("PRAGMA query_only=ON")
            con.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        except sqlite3.Error:
            con.close()
            raise
        return con

    try:
        return tried(_db_uri(path))
    except sqlite3.OperationalError as exc:
        if "locked" in str(exc) or "busy" in str(exc) or not path.is_file():
            raise
        journal = path.with_name(path.name + "-wal")
        try:
            waiting = journal.stat().st_size
        except OSError:
            waiting = 0
        if not waiting:
            return tried(_db_uri(path).replace("mode=ro", "immutable=1"))
        if path.stat().st_size + waiting > COPY_MAX:
            raise
        folder = tempfile.mkdtemp(prefix="lector-db-")
        try:
            for one in (path, journal):
                shutil.copyfile(one, Path(folder) / one.name)
            con = tried((Path(folder) / path.name).as_uri(), factory=_Copied)
        except (OSError, sqlite3.Error):
            shutil.rmtree(folder, ignore_errors=True)
            raise
        con.folder = folder
        return con


def open_db(path: Path) -> sqlite3.Connection | None:
    try:
        return connect(path)
    except (OSError, sqlite3.Error):
        return None


def tables_of(con: sqlite3.Connection) -> set[str]:
    try:
        rows = con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    except sqlite3.Error:
        return set()
    return {str(row[0]) for row in rows}


def with_journal(db: Path) -> list[Path]:
    return [db, db.with_name(db.name + "-wal")]


# archlens/shared/models.py runs the CLIs in folders with these names. What Lector asks for itself is not a conversation.
OWN_RE = re.compile(r"(?:lector-(?:claude|cursor)|archlens-(?:claude|cursor|draw))-[A-Za-z0-9_-]{8}$")


def own(folder: str) -> bool:
    return bool(OWN_RE.search(folder.rstrip("/\\")))


def isolated() -> bool:
    return any(os.environ.get(name) for name in (
        "LECTOR_CURSOR_DB",
        "LECTOR_CURSOR_PROJECTS",
        "LECTOR_CURSOR_CHATS",
        "LECTOR_CLAUDE_PROJECTS",
    ))


def as_bytes(raw: object) -> bytes:
    if isinstance(raw, bytes):
        return raw
    if isinstance(raw, str):
        return raw.encode("utf-8")
    return b""
