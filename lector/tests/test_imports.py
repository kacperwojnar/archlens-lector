"""Who may import whom. A change in one feature should need one folder, and that lasts only while the imports go one way.

    days, projects, explain  ->  conversations  ->  shared (archlens/archlens/shared)

serve.py gathers all of them, and nothing imports serve.py. archlens knows nothing of Lector. An import inside a function counts like
any other: it hides a circle and does not remove it.
"""
import ast
from pathlib import Path

LECTOR = Path(__file__).resolve().parents[1]
ARCHLENS = LECTOR.parent / "archlens" / "archlens"

MAY = {"conversations": set(), "days": {"conversations"}, "projects": {"conversations"}, "explain": {"conversations"}}  # and all of them archlens.shared

# What breaks the rule today. This list only gets shorter: a new entry is a wrong import, and an entry that is no longer true fails as well.
KNOWN = {
    "projects/maps.py -> archlens.server", "projects/maps.py -> archlens.workspace",  # the map beside a conversation is the whole archlens app
}
KNOWN_CIRCLES = set()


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
    broken = set()
    for part, may in MAY.items():
        for file in (LECTOR / part).rglob("*.py"):
            if "tests" in file.relative_to(LECTOR).parts or file.name == "__main__.py":  # a test may need the invented computer of another feature
                continue
            for target in imports(file):
                top = target.split(".")[0]
                of_archlens = target.startswith("archlens.") and target.count(".") == 1 and target != "archlens.shared"
                if top in {*MAY, "serve"} - {part} - may or of_archlens:
                    broken.add(f"{file.relative_to(LECTOR).as_posix()} -> {target}")
    assert broken == KNOWN


def test_every_file_of_lector_belongs_to_a_feature():
    assert {file.name for file in LECTOR.glob("*.py")} == {"serve.py", "beside.py", "sync_press.py", "conftest.py"}
    assert {folder.parent.name for folder in LECTOR.glob("*/__init__.py")} == set(MAY)


def test_nothing_that_both_share_is_kept_twice():
    ours = {file.name for file in LECTOR.rglob("*.py") if "tests" not in file.parts and "vendor" not in file.parts} - {"__init__.py"}
    assert not ours & {file.name for file in (ARCHLENS / "shared").glob("*.py")}


def test_archlens_has_no_circles_and_knows_nothing_of_lector():
    names = {file.stem for file in ARCHLENS.glob("*.py")}
    to = {name: {target.lstrip(".").split(".")[0] for target in imports(ARCHLENS / f"{name}.py") if target.startswith(".")} & names for name in names}
    assert not {name for name in names if imports(ARCHLENS / f"{name}.py") & {"serve", "conversations", "days", "projects", "explain"}}

    def reach(start: str) -> set[str]:
        seen, todo = set(), [start]
        while todo:
            for step in to[todo.pop()] - seen:
                seen.add(step)
                todo.append(step)
        return seen

    far = {name: reach(name) for name in names}
    assert {tuple(sorted(other for other in names if other in far[name] and name in far[other])) for name in names if name in far[name]} == KNOWN_CIRCLES
