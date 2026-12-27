"""The addresses for the days: what was worked on each day, in all conversations."""
from __future__ import annotations

from archlens.shared.hosts import TooLarge
from days import days


def _said(page, find) -> None:
    try:
        said = find(tuple(name for name in page.first("skip").split(",") if name))
    except ValueError as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True, **said})


def history(page) -> None:
    _said(page, days.history)


def one(page) -> None:
    _said(page, lambda skip: days.one(page.first("on"), skip))


def text(page) -> None:
    _said(page, lambda skip: days.material(page.first("on"), skip))


def keep(page) -> None:
    """The map that was made of a day; without one the day is forgotten."""
    try:
        item = page.read_json(days.LARGEST)
        if not isinstance(item, dict) or "map" not in item:
            raise ValueError("which map?")
        days.save(str(item.get("day") or ""), item["map"])
    except TooLarge:
        page.send_json(413, {"error": "too large"})
        return
    except (ValueError, OSError) as exc:
        page.send_json(400, {"error": str(exc)})
        return
    page.send_json(200, {"ok": True})


GET = {"/api/days": history, "/api/day": one, "/api/day/text": text}
POST = {"/api/day": keep}
