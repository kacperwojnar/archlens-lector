"""Measure the deterministic rules on the project's own rule tests.

This is context for an agent, not model training. The three arms in docs/eval-review.md are:
diff only, diff plus the review pack, and diff plus the MCP tools. This script scores the rules
that the review pack includes.
"""
from __future__ import annotations

import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, ROOT)

# The pytest suite already asserts a positive and a negative case per rule. Re-run those tests
# and write a small JSON summary next to this script's stdout.
import pytest  # noqa: E402


def main() -> int:
    code = pytest.main(["-q", os.path.join(ROOT, "tests", "test_rules.py")])
    summary = {
        "rulesTestsExit": code,
        "note": "Exit 0 means every rule's positive and negative case passed.",
        "arms": {
            "diff-only": "needs an agent run; not executed by this script",
            "diff-plus-review-pack": "rules scored by tests/test_rules.py",
            "diff-plus-mcp": "needs an agent run with archlens mcp",
        },
    }
    print(json.dumps(summary, indent=2))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
