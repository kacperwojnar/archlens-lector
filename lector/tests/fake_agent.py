"""Stand-in for the Cursor CLI. Records argv and answers one Lector prompt."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def keep(args: list[str]) -> None:
    """What it was asked with, for the test that wants to know. Tests run side by side, so each one names a file of its own."""
    if os.environ.get("FAKE_ARGV"):
        Path(os.environ["FAKE_ARGV"]).write_text(json.dumps(args), encoding="utf-8")


def main() -> None:
    args = sys.argv[1:]
    if args[:1] == ["status"]:
        print("Logged in as test")
        return
    if args[:1] == ["login"]:
        print("Open https://cursor.com/login-test", flush=True)
        return
    keep(args)
    models = os.environ.get("FAKE_CURSOR_MODELS")
    if models is not None:  # like the real one: it knows its models by names of its own, and names them when it refuses
        asked = args[args.index("--model") + 1]
        with open(os.environ["FAKE_CURSOR_ASKED"], "a", encoding="utf-8") as log:
            log.write(asked + "\n")
        if asked not in models.split(", "):
            print(f"Cannot use this model: {asked}. Available models: {models}", file=sys.stderr)
            raise SystemExit(1)
    prompt = sys.stdin.read()
    if "LECTOR" not in prompt:
        print("missing prompt", file=sys.stderr)
        raise SystemExit(2)
    events = [
        {"type": "system", "subtype": "init", "model": "Grok 4.7"},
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
            "type": "assistant",
            "message": {"role": "assistant", "content": [{"type": "text", "text": "Hello from Cursor"}]},
        },
        {
            "type": "result",
            "is_error": False,
            "result": "Hello from Cursor",
            "usage": {"inputTokens": 11, "outputTokens": 4},
        },
    ]
    for event in events:
        print(json.dumps(event), flush=True)


if __name__ == "__main__":
    main()
