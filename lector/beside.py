"""Where archlens is. Lector uses its shared modules (archlens/archlens/shared), so they have to be found before anything else is
imported: `import beside` comes first in serve.py and in the tests. start.py names the folder in PYTHONPATH as well."""
from __future__ import annotations

import importlib.util
import os
import sys
from pathlib import Path

ARCHLENS = Path(os.environ.get("LECTOR_ARCHLENS") or Path(__file__).resolve().parent.parent / "archlens")

if (ARCHLENS / "archlens" / "shared").is_dir() and str(ARCHLENS) not in sys.path:
    sys.path.insert(1, str(ARCHLENS))
if importlib.util.find_spec("archlens") is None or importlib.util.find_spec("archlens.shared") is None:
    raise SystemExit(f"Lector needs the folder archlens of the same repository, and it is not in {ARCHLENS}. Fetch the whole repository, or name the folder in LECTOR_ARCHLENS.")
