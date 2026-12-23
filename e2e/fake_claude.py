"""Stand-in for Claude Code: signed in, and it answers everything with one short text."""
import json
import sys


def main() -> None:
    args = sys.argv[1:]
    if args[:2] == ["auth", "status"]:
        print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"}))
        return
    if args[:1] == ["auth"]:
        return
    sys.stdin.read()
    print(json.dumps({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Invented answer."}}}))
    print(json.dumps({"type": "result", "is_error": False, "result": "Invented answer.", "usage": {"input_tokens": 5, "output_tokens": 3}}))


if __name__ == "__main__":
    main()
