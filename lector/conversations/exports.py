"""The file of Claude's own "Export data": every conversation of the account, whole.

claude.ai, Settings, Privacy, Export data sends a link to a ZIP file by mail. Lector finds that file in Downloads by itself, or
takes it when it is dropped on the page. A large export comes in several files; each one adds to what is kept (kept.py).
"""
from __future__ import annotations

import json
import os
import re
import threading
import time
import zipfile
from pathlib import Path

from conversations import chats, kept
from conversations.sources import claude_web

LOOK_EVERY = 3.0
LARGEST = 3_000_000_000  # of one file inside, unpacked
BATCH = 200
state: dict = {"n": 0, "busy": "", "chats": 0, "new": 0, "error": ""}
_strangers: dict[str, str] = {}  # files in Downloads that are something else
_taking = threading.Lock()


class NotAnExport(ValueError):
    """str() is "manifest" for the list of links that Claude sends for a large export, "other" for anything else."""


def downloads() -> list[Path]:
    override = os.environ.get("LECTOR_DOWNLOADS")
    if override:
        return [Path(item) for item in override.split(os.pathsep) if item]
    if kept.place() is None:
        return []
    found = [Path.home() / "Downloads"]
    if os.name == "nt":  # the folder can be moved to another disk
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as key:
                moved = winreg.QueryValueEx(key, "{374DE290-123F-4565-9164-39C4925E467B}")[0]
            found.insert(0, Path(os.path.expandvars(moved)))
        except OSError:
            pass
    return list(dict.fromkeys(found))


def _candidates() -> list[Path]:
    """ZIP files, and what a ZIP was unpacked to: a conversations.json of its own or one folder down."""
    found: list[Path] = []
    for folder in downloads():
        for pattern in ("*.zip", "conversations*.json", "*/conversations*.json"):
            try:
                found.extend(path for path in folder.glob(pattern) if path.is_file())
            except OSError:
                continue
    return found


def _values(text: str):
    """The values of a JSON list one after another, or of a file with one value in each line."""
    read = json.JSONDecoder().raw_decode
    at, gap = 0, re.compile(r"[\s,\[\]\ufeff]*")
    while True:
        at = gap.match(text, at).end()
        if at >= len(text):
            return
        value, at = read(text, at)
        yield value


def view() -> dict:
    """What the page shows: the file being read, how it went, and how many conversations are here whole."""
    return {**state, "whole": len(kept.heads()), "can": kept.place() is not None}


def _talks(value: object, deep: int = 0):
    """The conversations in a value, wherever in it they are."""
    if isinstance(value, dict):
        if isinstance(value.get("chat_messages") or value.get("messages"), list):
            yield value
        elif deep < 3:
            for inner in value.values():
                if isinstance(inner, (dict, list)):
                    yield from _talks(inner, deep + 1)
    elif isinstance(value, list) and deep < 4:
        for inner in value:
            yield from _talks(inner, deep + 1)


def _texts(path: Path):
    if path.suffix.lower() != ".zip":
        yield path.name, path.read_text(encoding="utf-8-sig", errors="replace")
        return
    with zipfile.ZipFile(path) as pack:
        for item in pack.infolist():
            if item.filename.lower().endswith((".json", ".jsonl")) and item.file_size <= LARGEST:
                yield item.filename, pack.read(item).decode("utf-8-sig", "replace")


def _is_export(path: Path) -> bool:
    """A look at the names inside, without unpacking: Downloads holds many other files."""
    if path.suffix.lower() != ".zip":
        return True
    with zipfile.ZipFile(path) as pack:
        names = [name.rsplit("/", 1)[-1].lower() for name in pack.namelist()]
    return any(re.match(r"(conversations?|chats?)(?![a-z]).*\.jsonl?$", name) or name == "manifest.json" for name in names)


def take(path: Path, name: str = "") -> dict:
    """Keep every conversation of one file. {"chats": how many it has, "new": how many of them were new or longer}."""
    with _taking:
        state.update(n=state["n"] + 1, busy=name or path.name, chats=0, new=0, error="")
        try:
            links = False
            batch: list[tuple[str, str, str, list[dict]]] = []
            for inside, text in _texts(path):
                links = links or "manifest" in inside.lower() and "https://" in text
                try:
                    for value in _values(text):
                        for talk in _talks(value):
                            chat = claude_web.claude_talk(talk)
                            if chat:
                                batch.append(chat)
                                state["chats"] += 1
                        if len(batch) >= BATCH:
                            state["new"] += kept.keep(batch)
                            batch = []
                except ValueError:
                    continue  # one damaged file does not lose the others
            state["new"] += kept.keep(batch)
            if not state["chats"]:
                raise NotAnExport("manifest" if links else "other")
            return {"chats": state["chats"], "new": state["new"]}
        except NotAnExport as exc:
            state["error"] = str(exc)
            raise
        except (OSError, zipfile.BadZipFile, RuntimeError, NotImplementedError) as exc:
            state["error"] = "other"
            raise NotAnExport("other") from exc
        finally:
            state.update(n=state["n"] + 1, busy="")
            chats.look_again("web")


def look() -> int:
    """Take in what has come to Downloads since the last look. Says how many files that were."""
    done = 0
    for path in _candidates():
        try:
            stat = path.stat()
        except OSError:
            continue
        name, key = str(path), f"{stat.st_mtime_ns}:{stat.st_size}"
        if _strangers.get(name) == key or kept.file_key(name) == key:
            continue
        try:
            if not _is_export(path):
                raise NotAnExport("other")
            take(path)
        except (NotAnExport, OSError, zipfile.BadZipFile):
            _strangers[name] = key
            continue
        kept.file_done(name, key)
        done += 1
    return done


def watch() -> None:
    """Look into Downloads for as long as Lector runs."""
    def run() -> None:
        while True:
            try:
                look()
            except Exception as exc:  # noqa: BLE001  (the watching goes on)
                print("lector: could not read the exported chats:", exc)
            time.sleep(LOOK_EVERY)

    if kept.place() is not None:
        threading.Thread(target=run, daemon=True).start()
