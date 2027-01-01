"""One self-contained HTML file: styles, scripts, the layout engine and the model inlined, so it can be
attached to a pull request, sent to someone, or opened offline."""
from __future__ import annotations

import json
import os

WEB = os.path.join(os.path.dirname(__file__), "web")


def _read(*parts: str) -> str:
    with open(os.path.join(WEB, *parts), encoding="utf-8") as fh:
        return fh.read()


def _script(code: str) -> str:
    return "<script>" + code.replace("</script", "<\\/script") + "</script>"


def export_board(model: dict, root: str = "") -> dict:
    """The lenses of a model with their drawings, ready for a file that has no server to ask; with root, the kept drawings too."""
    from . import business, drawings
    from .lenses import catalog, lens
    from .look import Look

    look, out = Look(model), {"lenses": {}, "views": {}, "drawings": []}
    for lang in ("en", "pl"):
        out["lenses"][lang] = catalog(look, lang)[:14]
        out["views"][lang] = {x["id"]: lens(look, x["id"], lang) for x in out["lenses"][lang]}
    out["show"] = export_scenes(look)
    if root:
        kept = {lang: business.load(root, lang, other=False) for lang in ("en", "pl")}
        out["business"] = {lang: business.check(look, book) for lang, book in kept.items() if book}
        out["drawings"] = [{k: v for k, v in drawings.check(look, d).items() if k != "chat"} for d in drawings.load(root)]
    return out


def export_scenes(look, most: int = 60) -> dict:
    """The scenes of a model for a file without a server: the list, the scenes themselves with their other angles, and the words that
    lead to each of them, so the field still answers when somebody asks in their own words."""
    from . import intent, scenes

    out: dict = {"requests": scenes.requests(look), "list": {}, "views": {}, "keys": {}, "cues": [[k, p] for k, p in intent.CUES], "stop": sorted(intent.STOP)}
    for lang in ("en", "pl"):
        listed = scenes.catalog(look, lang)
        ids = [x["id"] for x in listed]
        ids += [a["id"] for x in listed if x["kind"] == "thing" for a in scenes.angles(look, x["id"], lang)]
        ids += ["part:" + m["id"] for m in look.modules.values()] + ["way:" + i for i in scenes.entrances(look)[:16]] + ["mail:" + m for m in scenes.message_names(look)[:16]]
        views = {}
        for sid in dict.fromkeys(ids):
            got = scenes.scene(look, sid, lang) if len(views) < most else None
            if got:
                views[got["id"]] = got
        out["list"][lang], out["views"][lang] = listed, views
        for sid in views:
            out["keys"].setdefault(sid, intent.keys_of(look, sid))
    return out


def _data(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def render_html(model: dict, board: dict | None = None) -> str:
    html = _read("index.html")
    # the file is meant to be shared: keep the repository's name, not where it lives on this disk
    model = {**model, "meta": {k: v for k, v in (model.get("meta") or {}).items() if k != "root"}}
    replacements = {
        '<link rel="stylesheet" href="program.css">': "<style>" + _read("program.css") + "</style>",
        '<link rel="stylesheet" href="app.css">': "<style>" + _read("app.css") + "</style>",
        '<link rel="stylesheet" href="looks.css">': "<style>" + _read("looks.css") + "</style>",
        '<link rel="stylesheet" href="shot.css">': "<style>" + _read("shot.css") + "</style>",
        '<script src="vendor/elk.bundled.js"></script>': _script(_read("vendor", "elk.bundled.js")),
        '<script src="press.js"></script>': _script(_read("press.js")),
        '<script src="prints.js"></script>': _script(_read("prints.js")),
        '<script src="strip.js"></script>': _script(_read("strip.js")),
        '<script src="plate.js"></script>': _script(_read("plate.js")),
        '<script src="free.js"></script>': _script(_read("free.js")),
        '<script src="real.js"></script>': _script(_read("real.js")),
        '<script src="mind.js"></script>': _script(_read("mind.js")),
        '<script src="fresh.js"></script>': _script(_read("fresh.js")),
        '<script src="guide.js"></script>': _script(_read("guide.js")),
        '<script src="words.js"></script>': _script(_read("words.js")),
        '<script src="board.js"></script>': _script(_read("board.js")),
        '<script src="business.js"></script>': _script(_read("business.js")),
        '<script src="levels.js"></script>': _script(_read("levels.js")),
        '<script src="scene.js"></script>': _script(_read("scene.js")),
        '<script src="aim.js"></script>': _script(_read("aim.js")),
        '<script src="kit.js"></script>': _script(_read("kit.js")),
        '<script src="shot.js"></script>': _script(_read("shot.js")),
        '<script src="here.js"></script>': _script(_read("here.js")),
        '<script src="app.js"></script>': _script(_read("app.js")),
        "<!--ARCHLENS:MODEL-->": "<script>window.ARCHLENS_MODEL = " + _data(model) + ";" + ("window.ARCHLENS_BOARD = " + _data(board) + ";" if board else "") + "</script>",
    }
    for old, new in replacements.items():
        if old not in html:
            raise RuntimeError(f"index.html lost its placeholder {old!r}")
        html = html.replace(old, new, 1)
    return html.replace("<!--ARCHLENS:HEAD-->", "")


def write_html(model: dict, path: str, board: dict | None = None) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(render_html(model, board))
