"""Stand-in for Claude Code. Signs in on auth login and answers one Lector prompt."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

MARK = Path(os.environ.get("LECTOR_FAKE_CLAUDE_MARK") or Path(__file__).with_name("fake_claude_signed_in"))


def keep(args: list[str]) -> None:
    """What it was asked with, for the test that wants to know. Tests run side by side, so each one names a file of its own."""
    if os.environ.get("FAKE_ARGV"):
        Path(os.environ["FAKE_ARGV"]).write_text(json.dumps(args), encoding="utf-8")


def main() -> None:
    args = sys.argv[1:]
    if args[:2] == ["auth", "status"]:
        if MARK.is_file():
            print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"}))
            return
        print(json.dumps({"loggedIn": False, "authMethod": "none"}))
        raise SystemExit(1)
    if args[:2] == ["auth", "login"]:
        print("Open https://claude.ai/login-test", flush=True)
        MARK.write_text("1", encoding="utf-8")
        return
    keep(args)
    prompt = sys.stdin.read()
    if "LECTOR" not in prompt:
        print("missing prompt", file=sys.stderr)
        raise SystemExit(2)
    events = [
        {"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Hello from Claude"}}},
        {"type": "result", "is_error": False, "result": "Hello from Claude", "usage": {"input_tokens": 5, "output_tokens": 3}},
    ]
    for event in events:
        print(json.dumps(event), flush=True)


if __name__ == "__main__":
    main()
