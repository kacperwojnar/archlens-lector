"""cloud: the agents of Cursor that run in the cloud. Titles, no text."""
from __future__ import annotations

import json
from pathlib import Path

from conversations.reading import ms_iso, per_db, sql
from conversations.sources import Source
from conversations.sources.cursor_common import cursor_dbs
from conversations.turns import ID_RE, display_title


def _cloud_agents(db: Path) -> list[dict]:
    items = []
    for (value,) in sql(db, "ItemTable", "SELECT value FROM ItemTable WHERE key LIKE 'cloudAgentRepository.agents.%'"):
        raw = value.decode("utf-8", "replace") if isinstance(value, bytes) else value
        try:
            agents = json.loads(raw) if isinstance(raw, str) else None
        except json.JSONDecodeError:
            agents = None
        if not isinstance(agents, list):
            continue
        for agent in agents:
            chat_id = str(agent.get("bcId") or "") if isinstance(agent, dict) else ""
            if not ID_RE.match(chat_id):
                continue
            repo = agent.get("repoUrl") if isinstance(agent.get("repoUrl"), str) else ""
            items.append({
                "id": chat_id,
                "source": "cursor",
                "project": repo.rstrip("/").split("/")[-1] or "Cursor",
                "title": display_title(agent.get("name") if isinstance(agent.get("name"), str) else ""),
                "updated": ms_iso(agent.get("lastMessageActivityAtMs") or agent.get("updatedAt") or agent.get("createdAt")),
                "turns": 0,
                **({"archived": True} if agent.get("isArchived") is True else {}),
            })
    return items


def listed() -> list[dict]:
    return per_db("cloud", cursor_dbs(), _cloud_agents)


SOURCE = Source("cloud", listed, live=False)
