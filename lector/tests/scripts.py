"""The scripts of the page without the page: what archlens and Lector share (archlens/archlens/web) and what a model is asked and how its answers are read
(lector/web/deck). They run in node as they are written; nothing has to be installed or built for it. What needs the page itself is tested in lector/web/src."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

LECTOR = Path(__file__).resolve().parents[1]
DECK = LECTOR / "web" / "deck"
SHARED = LECTOR.parent / "archlens" / "archlens" / "web"
BUILT = LECTOR / "web" / "dist" / "index.html"
SCRIPTS = [*(SHARED / f"{name}.js" for name in ("press", "prints", "mind", "stage", "fresh", "guide", "aim", "kit", "strip", "plate", "real", "shot")),
           *(DECK / f"{name}.js" for name in ("walk", "engine", "forms", "prompt", "near", "ways", "slidekit", "board", "slides", "mend", "brief", "dig", "fractal"))]


def plain(file: Path) -> str:
    """The script without the lines that tie it to others: in one row they find each other by their names, also those that are not given away."""
    text = file.read_text(encoding="utf-8")
    if file.parent != DECK:
        return text
    return re.sub(r"^export \{[^}]*\}[^\n]*$", "", re.sub(r"^import [^\n]*$", "", text, flags=re.M), flags=re.M)


def in_node(script: str):
    """What the script prints, with all of them loaded; they need no page until something is drawn."""
    node = shutil.which("node")
    if not node:
        pytest.skip("node is not installed")
    out = subprocess.run([node, "-"], input="\n;\n".join([*map(plain, SCRIPTS), script]), capture_output=True, text=True, encoding="utf-8", timeout=30)
    assert out.returncode == 0, out.stderr[-800:]
    return json.loads(out.stdout)
