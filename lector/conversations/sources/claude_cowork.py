"""cowork: sessions of the Claude app whose transcript is nowhere else."""
from __future__ import annotations

from pathlib import Path

from conversations.reading import ms_iso, mtime, read_lines, remember
from conversations.sources import Source
from conversations.sources.claude_code import best_files, ClaudeTurns, desktop_entry, desktop_files
from conversations.turns import ID_RE, display_title, leaf, title_of


# A session of the Claude app whose transcript is nowhere else: Cowork keeps its own record beside the description.
def _audit_turns(path: Path) -> list[dict]:
    parser = ClaudeTurns()
    for row in read_lines(path):
        parser.feed({**row, "timestamp": row.get("timestamp") or row.get("_audit_timestamp")})
    return parser.result()


def _cowork_sessions(known: set[str]) -> list[tuple[dict, list[dict]]]:
    found: dict[str, tuple[dict, list[dict]]] = {}
    for path in desktop_files():
        meta = desktop_entry(path)
        cli_id = str(meta.get("cliSessionId") or "")
        chat_id = cli_id or path.stem
        if not ID_RE.match(chat_id) or chat_id in known or chat_id in found:
            continue
        audit = path.with_suffix("") / "audit.jsonl"
        turns = remember(f"cowork|{audit}", [audit], lambda: _audit_turns(audit), default=[]) if audit.is_file() else []
        said = next((meta[key] for key in ("title", "initialMessage") if isinstance(meta.get(key), str) and meta[key].strip()), "")
        if not said and not turns:
            continue
        cwd = next((meta[key] for key in ("originCwd", "cwd") if isinstance(meta.get(key), str) and meta[key].strip()), "")
        found[chat_id] = ({
            "id": chat_id,
            "source": "claude",
            "project": leaf(cwd) or "Claude",
            "title": display_title(said) or title_of(turns, ""),
            "updated": ms_iso(meta.get("lastActivityAt") or meta.get("createdAt")) or mtime(path),
            "turns": len(turns),
            **({"archived": True} if meta.get("isArchived") is True else {}),
        }, turns)
    return list(found.values())


def listed() -> list[dict]:
    return [item for item, _ in _cowork_sessions(set(best_files()))]


def read(chat_id: str) -> dict | None:
    for item, turns in _cowork_sessions(set()):
        if item["id"] == chat_id:
            return {**item, "turns": [dict(turn) for turn in turns]}
    return None


SOURCE = Source("cowork", listed, live=True, read=read)
