"""Extractor registry by file extension. A grammar that fails to load only disables its own language."""
from __future__ import annotations

import logging
from functools import lru_cache

from .base import Extractor, FileSymbols

log = logging.getLogger(__name__)

EXTENSIONS = {
    ".cs": "csharp",
    ".py": "python", ".pyi": "python",
    ".ts": "ts", ".mts": "ts", ".cts": "ts",
    ".tsx": "tsx",
    ".js": "js", ".jsx": "js", ".mjs": "js", ".cjs": "js",
    ".java": "java",
    ".go": "go",
}
SKIP_SUFFIXES = (".d.ts", ".min.js", ".bundle.js", ".designer.cs", ".g.cs", ".g.i.cs", ".generated.cs",
                 "_pb2.py", ".pb.go", "_test_gen.go")


def dialect_for(path: str) -> str | None:
    lower = path.lower()
    if lower.endswith(SKIP_SUFFIXES):
        return None
    dot = lower.rfind(".")
    return EXTENSIONS.get(lower[dot:]) if dot >= 0 else None


@lru_cache(maxsize=None)
def _extractor(dialect: str) -> Extractor | None:
    try:
        if dialect == "csharp":
            from .csharp import CSharpExtractor
            return CSharpExtractor()
        if dialect == "python":
            from .python import PythonExtractor
            return PythonExtractor()
        if dialect in ("ts", "tsx", "js"):
            from .typescript import TypeScriptExtractor
            return TypeScriptExtractor(dialect)
        if dialect == "java":
            from .java import JavaExtractor
            return JavaExtractor()
        if dialect == "go":
            from .go import GoExtractor
            return GoExtractor()
    except ImportError as exc:  # grammar package missing
        log.warning("no grammar for %s: %s", dialect, exc)
    return None


def parse_file(path: str, source: str) -> FileSymbols | None:
    dialect = dialect_for(path)
    if dialect is None:
        return None
    extractor = _extractor(dialect)
    if extractor is None:
        return None
    return extractor.extract(path, source)


LANGUAGE_FAMILY = {"csharp": "csharp", "python": "python", "typescript": "js", "javascript": "js",
                   "java": "java", "go": "go"}
