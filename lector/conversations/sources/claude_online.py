"""online: the sessions of Claude Code in the cloud, by their titles. cloud.py brings the text, and then claude_code.py reads it."""
from __future__ import annotations



from conversations import kept
from conversations.sources import Source
from conversations.sources.claude_code import CODE_LINK
from conversations.turns import display_title


def listed() -> list[dict]:
    """Every session in the cloud by its title, also those whose text is not here yet."""
    return [{
        "id": chat_id, "source": "claude", "project": head.get("repo") or "Claude Code", "title": display_title(head.get("title") or ""),
        "updated": head.get("updated") or "", "turns": 0, "there": CODE_LINK + chat_id, **({"archived": True} if head.get("archived") else {}),
    } for chat_id, head in kept.listed("code").items()]


def read(chat_id: str) -> dict | None:
    return next(({**item, "turns": [], "bare": True} for item in listed() if item["id"] == chat_id), None)


SOURCE = Source("online", listed, live=True, read=read)
