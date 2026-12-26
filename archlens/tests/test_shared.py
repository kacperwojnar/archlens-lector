"""archlens/shared is loaded by Lector, whose server needs nothing but Python, and by start.py before anything is installed."""
import ast
import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SHARED = ROOT / "archlens" / "archlens" / "shared"
MODULES = sorted(file.stem for file in SHARED.glob("*.py") if file.stem != "__init__")

LOAD = """
import importlib, json, sys
sys.path.insert(0, sys.argv[1])
for name in sys.argv[2:]:
    importlib.import_module("archlens.shared." + name)
print(json.dumps(sorted(name for name in sys.modules if name.split(".")[0] == "archlens")))
"""


def test_the_shared_modules_load_without_any_installed_package():
    """-S leaves out site-packages and -I the environment: only the standard library is there."""
    got = subprocess.run([sys.executable, "-I", "-S", "-c", LOAD, str(ROOT / "archlens"), *MODULES], capture_output=True, text=True, timeout=60)
    assert got.returncode == 0, got.stderr[-1500:]
    assert set(json.loads(got.stdout)) == {"archlens", "archlens.shared", *("archlens.shared." + name for name in MODULES)}  # and no other part of archlens


@pytest.mark.parametrize("name", MODULES)
def test_a_shared_module_imports_the_standard_library_and_its_neighbours_only(name):
    """Also inside functions, where loading the module would not show it."""
    for node in ast.walk(ast.parse((SHARED / f"{name}.py").read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            assert all(alias.name.split(".")[0] in sys.stdlib_module_names for alias in node.names), ast.unparse(node)
        elif isinstance(node, ast.ImportFrom):
            wanted = {(node.module or "").split(".")[0]} if node.module else {alias.name for alias in node.names}
            assert node.level == 1 and wanted <= set(MODULES) or node.level == 0 and wanted <= sys.stdlib_module_names, ast.unparse(node)
