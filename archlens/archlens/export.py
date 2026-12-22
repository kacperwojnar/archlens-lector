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


def render_html(model: dict) -> str:
    html = _read("index.html")
    # the file is meant to be shared: keep the repository's name, not where it lives on this disk
    model = {**model, "meta": {k: v for k, v in (model.get("meta") or {}).items() if k != "root"}}
    data = json.dumps(model, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    replacements = {
        '<link rel="stylesheet" href="app.css">': "<style>" + _read("app.css") + "</style>",
        '<link rel="stylesheet" href="looks.css">': "<style>" + _read("looks.css") + "</style>",
        '<script src="vendor/elk.bundled.js"></script>': _script(_read("vendor", "elk.bundled.js")),
        '<script src="press.js"></script>': _script(_read("press.js")),
        '<script src="app.js"></script>': _script(_read("app.js")),
        "<!--ARCHLENS:MODEL-->": "<script>window.ARCHLENS_MODEL = " + data + ";</script>",
    }
    for old, new in replacements.items():
        if old not in html:
            raise RuntimeError(f"index.html lost its placeholder {old!r}")
        html = html.replace(old, new, 1)
    return html.replace("<!--ARCHLENS:HEAD-->", "")


def write_html(model: dict, path: str) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(render_html(model))
