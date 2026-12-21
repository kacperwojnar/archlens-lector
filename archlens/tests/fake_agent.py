"""Stand-in for the Cursor CLI. Records argv and answers one archlens prompt."""
from __future__ import annotations

import json
import sys
from pathlib import Path

LOG = Path(__file__).with_name("fake_agent_argv.json")


def main() -> None:
    args = sys.argv[1:]
    LOG.write_text(json.dumps(args), encoding="utf-8")
    if args[:1] == ["status"]:
        print("Logged in as test")
        return
    prompt = sys.stdin.read()
    if "ARCHLENS" not in prompt:
        print("missing prompt", file=sys.stderr)
        raise SystemExit(2)
    events = [
        {
            "type": "assistant",
            "timestamp_ms": 1,
            "message": {"role": "assistant", "content": [{"type": "text", "text": "Hello "}]},
        },
        {
            "type": "assistant",
            "timestamp_ms": 2,
            "model_call_id": "dup",
            "message": {"role": "assistant", "content": [{"type": "text", "text": "Hello "}]},
        },
        {
            "type": "result",
            "is_error": False,
            "result": "The cancel flow is the change.",
            "usage": {"inputTokens": 11, "outputTokens": 4},
        },
    ]
    for event in events:
        print(json.dumps(event), flush=True)


if __name__ == "__main__":
    main()
