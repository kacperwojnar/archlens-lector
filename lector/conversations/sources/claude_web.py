"""web: claude.ai, from what the browser and the Claude app keep of it. The store is read from a temporary copy."""
from __future__ import annotations

import json
import os
import re
import shutil
import sys
import tempfile
import threading
import time
from pathlib import Path

from conversations import kept
from conversations.reading import isolated, note, stat_key, store_apps
from conversations.sources import Source
from conversations.turns import ID_RE, display_title, leaf, push_reply, push_user, step_of, title_of


def _plain(value: object) -> object:
    if isinstance(value, bytes):
        value = value.decode("utf-8", "replace")
    if isinstance(value, str):
        text = value.strip()
        if text[:1] in "{[":
            try:
                return json.loads(text)
            except json.JSONDecodeError:
                return value
        return value
    return value


def _claude_web_fixture() -> dict | None:
    override = os.environ.get("LECTOR_CLAUDE_WEB")
    if not override:
        return None
    path = Path(override)
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def _claude_idb_dirs() -> list[Path]:
    if os.environ.get("LECTOR_CLAUDE_WEB") or isolated():
        return []
    found: list[Path] = []
    local = os.environ.get("LOCALAPPDATA")
    appdata = os.environ.get("APPDATA")
    bases: list[Path] = []
    if local:
        bases.extend(Path(local) / maker / "User Data" for maker in (
            "Microsoft/Edge", "Microsoft/Edge Beta", "Microsoft/Edge Dev", "Google/Chrome", "Google/Chrome Beta", "Google/Chrome SxS",
            "BraveSoftware/Brave-Browser", "Vivaldi", "Chromium", "Perplexity/Comet",
        ))
        bases.extend(Path(local).glob("Packages/TheBrowserCompany.Arc_*/LocalCache/Local/Arc/User Data"))
    if appdata:
        bases.extend([
            Path(appdata) / "Claude",
            Path(appdata) / "Cursor",
            Path(appdata) / "Grok Build",
            Path(appdata) / "Opera Software" / "Opera Stable",
            Path(appdata) / "Opera Software" / "Opera GX Stable",
        ])
    bases.extend(store_apps())
    mac = Path.home() / "Library" / "Application Support"
    bases.extend(mac / name for name in ("Claude", "Google/Chrome", "Microsoft Edge", "BraveSoftware/Brave-Browser", "Arc/User Data", "Vivaldi"))
    linux = Path.home() / ".config"
    bases.extend(linux / name for name in ("Claude", "google-chrome", "chromium", "microsoft-edge", "BraveSoftware/Brave-Browser"))
    for base in bases:
        if not base.is_dir():
            continue
        candidates = [base / "IndexedDB"]
        try:
            candidates.extend(child / "IndexedDB" for child in base.iterdir() if child.is_dir())
        except OSError:
            pass
        for folder in candidates:
            if not folder.is_dir():
                continue
            try:
                entries = list(folder.iterdir())
            except OSError:
                continue
            for entry in entries:
                if entry.is_dir() and entry.name.endswith(".indexeddb.leveldb") and "claude.ai" in entry.name:
                    found.append(entry)
    return found


def _indexeddb():
    vendor = str(Path(__file__).resolve().parents[2] / "vendor")
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    from ccl_chromium_reader import ccl_chromium_indexeddb
    return ccl_chromium_indexeddb


def _copy_readable(src: Path, dst: Path) -> None:
    dst.mkdir(parents=True, exist_ok=True)
    try:
        entries = list(src.iterdir())
    except OSError:
        return
    for entry in entries:
        target = dst / entry.name
        try:
            if entry.is_dir():
                _copy_readable(entry, target)
            elif entry.is_file():
                shutil.copy2(entry, target)
        except OSError:
            continue


def _ignore_idb_error(key, data) -> None:
    return None


OLD_VERSIONS = 8


def _queries(cache: dict) -> list:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    return queries if isinstance(queries, list) else []


def _cache_from_store(store) -> dict:
    """What claude.ai keeps: the newest version, and from older ones that are still in the store the conversations whose
    text the newest one has dropped. The store holds the versions in the order in which they were written."""
    raw = store._raw_db
    values = raw.make_prefix(store._dbid_no, store._obj_store_id, 1)
    # the newest value first; everything else, the list of large values too, with the newest last, because there the last one counts
    raw._fetched_records.sort(key=lambda record: -record.seq if record.key.startswith(values) else record.seq)
    newest, have, older, versions = {}, set(), [], 0
    for record in store.iterate_records(bad_deserializer_data_handler=_ignore_idb_error):
        try:
            data = _plain(record.value) if record.key is not None and str(record.key.value).startswith("react-query") else None
        except Exception:
            continue
        if not isinstance(data, dict) or not data:
            continue
        if not newest:
            newest = data
            have = set(_claude_trees(data))
        else:
            for query in _queries(data):
                for chat_id in _claude_trees({"clientState": {"queries": [query]}}):
                    if chat_id not in have:
                        have.add(chat_id)
                        older.append(query)
        versions += 1
        # a large value lies in a file of its own, and the reader gives every version the newest file: nothing older there
        if versions >= OLD_VERSIONS or getattr(record, "external_value_path", None):
            break
    if not older:
        return newest
    return {**newest, "clientState": {"queries": [*_queries(newest), *older]}}


def _decode_payload(raw: bytes) -> list[bytes]:
    payloads = [raw]
    vendor = str(Path(__file__).resolve().parents[2] / "vendor")
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    try:
        from ccl_simplesnappy import ccl_simplesnappy
        import io
        payloads.append(ccl_simplesnappy.decompress(io.BytesIO(raw)))
    except Exception:
        pass
    return payloads


def _texts_from_bytes(raw: bytes) -> list[str]:
    texts = []
    for payload in _decode_payload(raw):
        texts.append(payload.decode("utf-8", "replace"))
        if len(payload) >= 2:
            texts.append(payload.decode("utf-16-le", "replace"))
    return texts


def _conversation_rows(text: str) -> list[dict]:
    rows = []
    for match in re.finditer(
        r'"uuid"\s*:\s*"([0-9a-fA-F-]{36})"',
        text,
    ):
        window = text[max(0, match.start() - 400): match.end() + 800]
        name = re.search(r'"name"\s*:\s*"((?:\\.|[^"\\])*)"', window)
        if not name:
            continue
        try:
            title = json.loads('"' + name.group(1) + '"')
        except json.JSONDecodeError:
            title = name.group(1)
        if not isinstance(title, str) or not title.strip():
            continue
        updated = ""
        stamp = re.search(r'"updated_at"\s*:\s*"([^"]+)"', window)
        if stamp:
            updated = stamp.group(1)
        rows.append({"uuid": match.group(1), "name": title, "updated_at": updated})
    return rows


def _conversation_trees(text: str) -> list[dict]:
    trees = []
    for match in re.finditer(r'"chat_messages"\s*:', text):
        start = text.rfind("{", 0, match.start())
        if start < 0:
            continue
        depth = 0
        end = None
        in_string = False
        escape = False
        for index in range(start, min(len(text), start + 2_000_000)):
            char = text[index]
            if in_string:
                if escape:
                    escape = False
                elif char == "\\":
                    escape = True
                elif char == '"':
                    in_string = False
                continue
            if char == '"':
                in_string = True
            elif char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
                if depth == 0:
                    end = index + 1
                    break
        if end is None:
            continue
        try:
            data = json.loads(text[start:end])
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and isinstance(data.get("uuid"), str):
            trees.append(data)
    return trees


def _scan_claude_files(leveldb: Path, blob: Path) -> dict:
    rows = []
    trees = []
    seen_rows: set[str] = set()
    seen_trees: set[str] = set()
    roots = [leveldb]
    if blob.is_dir():
        roots.append(blob)
    files: list[Path] = []
    for root in roots:
        try:
            files.extend(path for path in root.rglob("*") if path.is_file())
        except OSError:
            continue
    for path in files:
        try:
            if path.stat().st_size > 40_000_000:
                continue
            raw = path.read_bytes()
        except OSError:
            continue
        for text in _texts_from_bytes(raw):
            if "uuid" not in text and "chat_messages" not in text:
                continue
            for row in _conversation_rows(text):
                if row["uuid"] in seen_rows:
                    continue
                seen_rows.add(row["uuid"])
                rows.append(row)
            for tree in _conversation_trees(text):
                chat_id = str(tree.get("uuid") or "")
                if not chat_id or chat_id in seen_trees:
                    continue
                seen_trees.add(chat_id)
                trees.append(tree)
    if not rows and not trees:
        return {}
    queries = []
    if rows:
        queries.append({
            "queryKey": ["chat_conversation_list", "scan", "infinite", {"starred": None, "archived": False}],
            "state": {"data": {"pages": [{"data": rows}]}},
        })
    for tree in trees:
        queries.append({
            "queryKey": ["chat_conversation_tree", tree.get("uuid")],
            "state": {"data": tree},
        })
    return {"clientState": {"queries": queries}}


def _read_idb_cache(leveldb: Path) -> dict:
    blob = leveldb.with_name(leveldb.name[: -len(".leveldb")] + ".blob")
    tmp = Path(tempfile.mkdtemp(prefix="lector-claude-"))
    cache = {}
    try:
        copied = tmp / leveldb.name
        _copy_readable(leveldb, copied)
        lock = copied / "LOCK"
        if lock.exists():
            try:
                lock.unlink()
            except OSError:
                pass
        blob_dir = blob if blob.is_dir() else None
        module = _indexeddb()
        for folder in (copied, leveldb):
            if not folder.is_dir():
                continue
            wrapper = None
            try:
                wrapper = module.WrappedIndexDB(folder, blob_dir)
                if "keyval-store" in wrapper:
                    cache = _cache_from_store(wrapper["keyval-store"]["keyval"])
            except Exception as exc:
                note(f"web|{leveldb}", exc)
                cache = cache or {}
            finally:
                if wrapper is not None:
                    try:
                        wrapper.close()
                    except Exception:
                        pass
            if cache and (_claude_list_rows(cache) or _claude_trees(cache)):
                note(f"web|{leveldb}", None)
                return cache
    except Exception as exc:
        note(f"web|{leveldb}", exc)
        cache = cache or {}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    if cache and (_claude_list_rows(cache) or _claude_trees(cache)):
        return cache
    scanned = _scan_claude_files(leveldb, blob)
    if scanned:
        note(f"web|{leveldb}", None)
        return scanned
    return cache if isinstance(cache, dict) else {}


def _query_name(query: dict) -> str:
    key = query.get("queryKey")
    if not isinstance(key, list) or not key:
        return ""
    name = _plain(key[0])
    return name if isinstance(name, str) else ""


def _claude_list_rows(cache: dict) -> list[dict]:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    if not isinstance(queries, list):
        return []
    rows = []
    for query in queries:
        if not isinstance(query, dict) or _query_name(query) != "chat_conversation_list":
            continue
        key = query.get("queryKey")
        if not isinstance(key, list) or not key:
            continue
        filt = {}
        for part in key[1:]:
            plain = _plain(part)
            if isinstance(plain, dict):
                filt = plain
        mark = {"_archived": True} if filt.get("archived") is True else {}
        data = _plain((query.get("state") or {}).get("data") if isinstance(query.get("state"), dict) else None)
        if isinstance(data, list):
            rows.extend({**item, **mark} for item in data if isinstance(item, dict))
            continue
        pages = data.get("pages") if isinstance(data, dict) else None
        if not isinstance(pages, list):
            continue
        for page in pages:
            page = _plain(page)
            chunk = page.get("data") if isinstance(page, dict) else page if isinstance(page, list) else None
            if isinstance(chunk, list):
                rows.extend({**item, **mark} for item in chunk if isinstance(item, dict))
    return rows


def _claude_trees(cache: dict) -> dict[str, dict]:
    state = _plain(cache.get("clientState"))
    queries = state.get("queries") if isinstance(state, dict) else None
    found: dict[str, dict] = {}
    if not isinstance(queries, list):
        return found
    for query in queries:
        if not isinstance(query, dict) or _query_name(query) != "chat_conversation_tree":
            continue
        data = _plain((query.get("state") or {}).get("data") if isinstance(query.get("state"), dict) else None)
        if not isinstance(data, dict):
            continue
        chat_id = str(data.get("uuid") or "")
        if ID_RE.match(chat_id):
            found[chat_id] = data
    return found


def _fenced(title: str, text: str, language: str = "") -> str:
    ticks = "`" * max(3, 1 + max((len(run) for run in re.findall(r"`+", text)), default=0))
    return (f"**{title}**\n\n" if title else "") + f"{ticks}{language}\n{text}\n{ticks}"


def _claude_made(block: dict) -> str:
    """What Claude made beside the conversation, an artifact or a file, belongs to what it said."""
    data = block.get("input")
    if not isinstance(data, dict):
        return ""
    text = data.get("content") if block.get("name") == "artifacts" else data.get("file_text") if block.get("name") == "create_file" else None
    if not isinstance(text, str) or not text.strip():
        return ""
    path = str(data.get("path") or "")
    kind = str(data.get("language") or "") or {"image/svg+xml": "svg", "text/html": "html", "text/markdown": "markdown", "application/vnd.ant.react": "jsx",
                                               "application/vnd.ant.mermaid": "mermaid"}.get(str(data.get("type")), path.rsplit(".", 1)[-1] if "." in path else "")
    return _fenced(str(data.get("title") or leaf(path) or "")[:200], text.strip(), re.sub(r"[^\w+#-]", "", kind)[:20])


def _claude_attached(message: dict) -> str:
    """Pasted text that claude.ai turned into an attachment, and the names of files and pictures."""
    out, named = [], set()
    for item in message.get("attachments") or []:
        if isinstance(item, dict):
            name = str(item.get("file_name") or "").strip()
            named.add(name)
            text = item.get("extracted_content")
            out.append((f"[{name}]\n" if name else "") + (text.strip() if isinstance(text, str) else ""))
    for item in [*(message.get("files") or []), *(message.get("files_v2") or [])]:
        name = str(item.get("file_name") or "").strip() if isinstance(item, dict) else ""
        if name and name not in named:
            named.add(name)
            out.append(f"[{name}]")
    return "\n\n".join(piece.strip() for piece in out if piece.strip())


def _claude_path(tree: dict) -> list[dict]:
    """The messages as claude.ai shows them. After an edited question or another try it keeps the older versions too; they stay out."""
    messages = [item for item in tree.get("chat_messages") or tree.get("messages") or [] if isinstance(item, dict)]
    known = {item["uuid"]: item for item in messages if isinstance(item.get("uuid"), str)}
    if not messages or not any(item.get("parent_message_uuid") in known for item in messages):
        return messages
    at, path, seen = known.get(tree.get("current_leaf_message_uuid")) or messages[-1], [], set()
    while at and at.get("uuid") not in seen:
        seen.add(at.get("uuid"))
        path.append(at)
        at = known.get(at.get("parent_message_uuid"))
    return path[::-1]


def _claude_tree_turns(tree: dict) -> list[dict]:
    turns: list[dict] = []
    for message in _claude_path(tree):
        sender = message.get("sender") or message.get("role")
        content = message.get("content")
        blocks = [block for block in content if isinstance(block, dict)] if isinstance(content, list) else []
        whole = next((value for value in (message.get("text"), content) if isinstance(value, str) and value.strip()), "")
        said = [block["text"] for block in blocks if block.get("type") == "text" and isinstance(block.get("text"), str) and block["text"].strip()]
        more = {"at": str(message.get("created_at") or "")}
        if sender in ("human", "user"):
            text = "\n\n".join(piece for piece in ("\n".join(said).strip() or whole.strip(), _claude_attached(message)) if piece)
            if text:
                push_user(turns, text, **more)
        elif sender == "assistant":
            if not said and whole:
                push_reply(turns, whole, [], **more)
            for block in blocks:
                if block.get("type") == "text" and isinstance(block.get("text"), str):
                    push_reply(turns, block["text"], [], **more)
                elif block.get("type") == "tool_use" and isinstance(block.get("name"), str):
                    push_reply(turns, _claude_made(block), [step_of(block["name"], block.get("input"))], **more)
    return [turn for turn in turns if turn.get("text") or turn.get("tools")]


def claude_talk(tree: dict) -> tuple[str, str, str, list[dict]] | None:
    """(id, title, updated, turns) of one conversation of claude.ai, from the browser or from an export."""
    chat_id = str(tree.get("uuid") or tree.get("id") or "")
    turns = _claude_tree_turns(tree)
    if not ID_RE.match(chat_id) or not turns:
        return None
    title = next((tree[key] for key in ("name", "title") if isinstance(tree.get(key), str)), "")
    return chat_id, display_title(title) or title_of(turns, ""), str(tree.get("updated_at") or tree.get("created_at") or ""), turns


# claude.ai keeps the titles of all conversations in the browser, but the text only of those it had open lately, and drops it
# again after a while. What was read once stays in kept.py. Reading a store can take seconds.
WEB_LINK = "https://claude.ai/chat/"
WEB_KEPT = 400
WEB_LOOK = 20.0
_web: dict[str, dict] = {}
_web_lock = threading.Lock()
_web_dirs: tuple[float, list[Path]] = (0.0, [])


def web_stores() -> list[Path]:
    """The stores of claude.ai in the browsers and the Claude app of this computer."""
    global _web_dirs
    override = os.environ.get("LECTOR_CLAUDE_WEB")
    if override:
        return [Path(override)]
    if not _web_dirs[0] or time.monotonic() - _web_dirs[0] > WEB_LOOK:
        _web_dirs = (time.monotonic(), _claude_idb_dirs())
    return _web_dirs[1]


def web_key(store: Path) -> tuple:
    if store.is_file():
        return stat_key(store)
    try:
        return stat_key(*sorted(store.iterdir()))
    except OSError:
        return ()


def _web_store(store: Path, fresh: bool) -> dict:
    """{"rows", "turns"} of one store. It is read again only after it changed, and, unless fresh is asked for, not even then."""
    name = str(store)
    known = _web.get(name)
    if known and (not fresh or known["key"] == web_key(store)):
        return known
    with _web_lock:
        known, key = _web.get(name), web_key(store)
        if known and known["key"] == key:
            return known
        cache = (_claude_web_fixture() or {}) if os.environ.get("LECTOR_CLAUDE_WEB") else _read_idb_cache(store)
        rows = _claude_list_rows(cache) or (known["rows"] if known else [])
        dated = {str(row.get("uuid") or ""): row for row in rows}
        talks = []
        for chat_id, tree in _claude_trees(cache).items():
            row = dated.get(chat_id) or {}
            talk = claude_talk({**tree, "uuid": chat_id, "name": tree.get("name") or row.get("name"), "updated_at": tree.get("updated_at") or row.get("updated_at")})
            if talk:
                talks.append((talk, tree.get("is_temporary")))
        kept.keep([talk for talk, passing in talks if not passing])  # an incognito chat is not written down
        turns = {talk[0]: talk[3] for talk, _ in talks}
        older = {chat_id: read for chat_id, read in (known["turns"] if known else {}).items() if chat_id not in turns}
        while len(older) + len(turns) > WEB_KEPT and older:
            older.pop(next(iter(older)))
        # a browser that writes at this moment can hide the text, so a store without any is looked into again
        got = {"key": key if turns else None, "rows": rows, "turns": {**older, **turns}}
        _web[name] = got
        return got


def _web_all(fresh: bool) -> tuple[dict[str, dict], dict[str, list[dict]]]:
    """Every conversation once, although two browsers may know it: the newest title and the longest text."""
    rows: dict[str, dict] = {chat_id: {"uuid": chat_id, "name": head.get("title"), "updated_at": head.get("updated"), "_archived": head.get("archived")}
                             for chat_id, head in kept.listed("chat").items()}  # what the add-on for the browser says there is
    turns: dict[str, list[dict]] = {}
    for store in web_stores():
        got = _web_store(store, fresh)
        for row in got["rows"]:
            chat_id = str(row.get("uuid") or "")
            if ID_RE.match(chat_id) and str(row.get("updated_at") or "") >= str((rows.get(chat_id) or {}).get("updated_at") or ""):
                rows[chat_id] = row
        for chat_id, read in got["turns"].items():
            if len(read) > len(turns.get(chat_id) or []):
                turns[chat_id] = read
    return rows, turns


def _web_chat(chat_id: str, row: dict, turns: list[dict], head: dict) -> dict:
    """head: what kept.py knows about the conversation. behind: since when claude.ai may have more than is known here."""
    listed = row.get("updated_at") if isinstance(row.get("updated_at"), str) else ""
    known = head.get("updated") or ""
    chat = {
        "id": chat_id,
        "source": "claude",
        "project": "Claude",
        "title": display_title(row.get("name") if isinstance(row.get("name"), str) else "") or head.get("title") or title_of(turns, ""),
        "updated": listed if kept.when(listed) >= kept.when(known) else known,
        "link": WEB_LINK + chat_id,
        "bare": not turns and not head.get("count"),
    }
    if known and kept.when(listed) - kept.when(known) > 90:
        chat["behind"] = known
    if row.get("_archived") is True:
        chat["archived"] = True
    return chat


def listed() -> list[dict]:
    rows, turns = _web_all(fresh=True)
    heads = kept.heads()
    items = []
    for chat_id in {**rows, **heads}:
        read, head = turns.get(chat_id) or [], heads.get(chat_id) or {}
        items.append({**_web_chat(chat_id, rows.get(chat_id) or {}, read, head), "turns": head.get("count") or len(read)})
    return items


def read(chat_id: str, fresh: bool = True) -> dict | None:
    """One conversation. Without fresh, text that is already known is given back at once."""
    head = kept.heads().get(chat_id) or {}
    rows, turns = _web_all(fresh=False) if not fresh else ({}, {})
    if chat_id not in turns and (fresh or not head):
        rows, turns = _web_all(fresh=True)
        head = kept.heads().get(chat_id) or {}
    if chat_id not in rows and chat_id not in turns and not head:
        return None
    read = [dict(turn) for turn in kept.turns(chat_id) or turns.get(chat_id) or []]
    return {**_web_chat(chat_id, rows.get(chat_id) or {}, read, head), "turns": read}


SOURCE = Source("web", listed, live=False, read=read)
