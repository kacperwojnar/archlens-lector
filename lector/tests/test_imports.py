"""Who may import whom. A change in one feature should need one folder, and that lasts only while the imports go one way.

    days, projects, explain  ->  conversations  ->  shared (archlens/archlens/shared)

serve.py gathers all of them, and nothing imports serve.py. archlens knows nothing of Lector. An import inside a function counts like
any other: it hides a circle and does not remove it.
"""
import ast
from pathlib import Path

LECTOR = Path(__file__).resolve().parents[1]
ARCHLENS = LECTOR.parent / "archlens" / "archlens"

SLICES = {"conversations": ("chats", "cursor_state", "live", "find", "kept", "exports", "cloud"), "days": ("days",),
          "projects": ("known", "around", "every", "maps"), "explain": ("trees", "packs")}
MAY = {"conversations": {"shared"}, "days": {"conversations", "shared"}, "projects": {"conversations", "shared"}, "explain": {"conversations", "shared"}}

# What breaks the rule today. This list only gets shorter: a new entry is a wrong import, and an entry that is no longer true fails as well.
KNOWN = {
    "chats -> known",  # the project of a conversation
    "maps -> archlens.server", "maps -> archlens.workspace",  # the map beside a conversation is the whole archlens app
}
KNOWN_CIRCLES = {("artist", "shot")}


def imports(file: Path) -> set[str]:
    """Every module that a file names in an import, wherever the import stands; "from a import b" gives a and a.b."""
    found = set()
    for node in ast.walk(ast.parse(file.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            found |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom):
            base = "." * node.level + (node.module or "")
            found |= {base} | {base + ("" if base.endswith(".") else ".") + alias.name for alias in node.names}
    return found


def test_the_features_of_lector_import_only_what_they_may():
    home = {name: part for part, names in SLICES.items() for name in names}
    broken = set()
    for name, part in home.items():
        for target in imports(LECTOR / f"{name}.py"):
            to = home.get(target)
            of_archlens = target.startswith("archlens.") and not target.startswith("archlens.shared") and "." not in target[9:]
            if to and to != part and to not in MAY[part] or target == "serve" or of_archlens:
                broken.add(f"{name} -> {target}")
    assert broken == KNOWN


def test_every_file_of_lector_belongs_somewhere():
    assert {file.stem for file in LECTOR.glob("*.py")} == {"serve", "beside", "sync_press", *(name for names in SLICES.values() for name in names)}


def test_nothing_that_both_share_is_kept_twice():
    ours = {file.name for file in LECTOR.rglob("*.py") if "tests" not in file.parts and "vendor" not in file.parts} - {"__init__.py"}
    assert not ours & {file.name for file in (ARCHLENS / "shared").glob("*.py")}


def test_archlens_has_no_circles_and_knows_nothing_of_lector():
    names = {file.stem for file in ARCHLENS.glob("*.py")}
    to = {name: {target.lstrip(".").split(".")[0] for target in imports(ARCHLENS / f"{name}.py") if target.startswith(".")} & names for name in names}
    assert not {name for name in names if imports(ARCHLENS / f"{name}.py") & {"serve", "chats", "lector"}}

    def reach(start: str) -> set[str]:
        seen, todo = set(), [start]
        while todo:
            for step in to[todo.pop()] - seen:
                seen.add(step)
                todo.append(step)
        return seen

    far = {name: reach(name) for name in names}
    assert {tuple(sorted(other for other in names if other in far[name] and name in far[other])) for name in names if name in far[name]} == KNOWN_CIRCLES
