"""The addresses for the project behind a conversation: which it is, what is in it, and its map."""
from __future__ import annotations

from collections.abc import Callable

from projects import around, every, known, maps

# Counts what a drawing on the map has used (provider, usage). It is kept with the answers in explain/, which this folder does not
# import; serve.py puts the function here.
spent: Callable[[str, dict], None] = lambda provider, usage: None  # noqa: E731


def _words(page) -> str:
    return page.first("words")[:4000]


def listed(page) -> None:
    """What can be asked about without a conversation."""
    page.send_json(200, {"projects": [{key: one[key] for key in ("key", "name", "updated")} for one in known.projects()]})


def guess(page) -> None:
    """Which of them a question speaks of, when it does not say so."""
    page.send_json(200, {"key": known.guess(page.first("q"))})


def brief(page) -> None:
    page.send_json(200, known.about(*page.talk(), _words(page), 7_000 if page.query.get("short") else 26_000))


def changed(page) -> None:
    page.send_json(200, maps.changed(*page.talk(), page.query.get("turn") or []))


def names(page) -> None:
    page.send_json(200, around.around(*page.talk(), page.query.get("turn") or [], _words(page)))


def kinds(page) -> None:
    page.send_json(200, every.every(*page.talk(), page.query.get("turn") or [], _words(page)))


def map_of_talk(page) -> None:
    page.send_json(200, maps.for_talk(*page.talk(), spent))


def touched(page) -> None:
    scope = {key: page.first(key) for key in ("scope", "base", "head", "pr") if page.query.get(key)}
    try:
        page.send_json(200, maps.touched(*page.talk(), page.query.get("turn") or [], scope, _words(page)))
    except (ValueError, OSError, RuntimeError) as exc:
        page.send_json(400, {"error": str(exc)})


def setup(page) -> None:
    page.send_json(200, {"ok": True, "setup": maps.install()})


def in_map(page) -> None:
    """The whole archlens app of one repository."""
    answer = maps.get(page.url.path, page.url.query)
    if not answer:
        page.not_found()
        return
    code, body, ctype = answer
    page.send_bytes(code, body, ctype + ("; charset=utf-8" if ctype.startswith(("text", "application/j")) else ""))


def to_map(page) -> None:
    answer = maps.post(page, page.url.path, page.url.query)
    if answer:
        page.send_bytes(*answer)


GET = {
    "/api/projects": listed,
    "/api/guess": guess,
    "/api/brief": brief,
    "/api/changed": changed,
    "/api/around": names,
    "/api/every": kinds,
    "/api/map": map_of_talk,
    "/api/map/touched": touched,
    "/map/": in_map,
}
POST = {"/api/map/setup": setup, "/map/": to_map}
