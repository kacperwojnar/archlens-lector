"""Stand-in for Claude Code that draws: it reads the tools' address from --mcp-config, looks around, draws once wrong and once right."""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import urllib.request


def ask(url: str, method: str, params: dict) -> dict:
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode()
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(url, body, {"Content-Type": "application/json"}), timeout=20) as r:
        return json.loads(r.read())["result"]


def say(event: dict) -> None:
    print(json.dumps(event), flush=True)


def read_question() -> str:
    """What Claude Code does with -p: it waits a moment for its input, and without any it gives up."""
    got: list[str] = []
    reader = threading.Thread(target=lambda: got.append(sys.stdin.read()), daemon=True)
    reader.start()
    reader.join(float(os.environ.get("FAKE_ARTIST_WAITS") or 3))
    if not got or not got[0].strip():
        print("Warning: no stdin data received in 3s, proceeding without it.\nError: Input must be provided either through stdin or as a prompt argument when using --print",
              file=sys.stderr, flush=True)
        os._exit(1)  # the reader still holds stdin
    return got[0]


def main() -> None:
    args = sys.argv[1:]
    if args[:2] == ["auth", "status"]:
        print(json.dumps({"loggedIn": True, "authMethod": "claude.ai"}))
        return
    prompt = read_question()
    fails = os.environ.get("FAKE_ARTIST_FAILS")  # a file with one line for every time it should stumble
    if fails and open(fails, encoding="utf-8").read().strip():
        first, *rest = open(fails, encoding="utf-8").read().strip().splitlines()
        with open(fails, "w", encoding="utf-8") as fh:
            fh.write("\n".join(rest))
        say({"type": "result", "is_error": True, "result": first})
        return
    if "--mcp-config" not in args:  # without tools: the drawing is the answer
        drawing = {"title": "Cancelling", "nodes": [{"id": "a", "label": "Cancel", "kind": "step", "at": ["InvoiceService.Cancel"]}, {"id": "b", "label": "InvoiceCancelled", "kind": "event", "at": ["InvoiceCancelled"]}],
                   "edges": [], "steps": [{"h": "Announced", "say": "Everyone is told.", "r": "Publish", "show": ["a", "b"]}]}
        text = json.dumps(drawing)
        for part in (text[: text.index('"edges"')], text[text.index('"edges"'):]):
            say({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": part}}})
        say({"type": "result", "is_error": False, "result": text, "usage": {"input_tokens": 3, "output_tokens": 2}})
        return
    if os.environ.get("FAKE_ARTIST_SILENT"):  # it waits for tools that never come
        time.sleep(60)
    with open(args[args.index("--mcp-config") + 1], encoding="utf-8") as fh:
        url = json.load(fh)["mcpServers"]["archlens"]["url"]
    if os.environ.get("FAKE_ARTIST_LOG"):
        with open(os.environ["FAKE_ARTIST_LOG"], "w", encoding="utf-8") as fh:
            json.dump({"args": args, "prompt": prompt, "url": url}, fh)
    assert any(t["name"] == "draw_on_map" for t in ask(url, "tools/list", {})["tools"])
    ask(url, "tools/call", {"name": "get_member", "arguments": {"id": "InvoiceService.Cancel"}})
    for wrong in (True, False):
        drawing = {"title": "Cancelling", "level": "events", "summary": "It is announced.", "next": [],
                   "nodes": [{"id": "a", "label": "Cancel", "kind": "step", "at": ["InvoiceService.Refund" if wrong else "InvoiceService.Cancel"]},
                             {"id": "b", "label": "InvoiceCancelled", "kind": "event", "at": ["InvoiceCancelled"]}],
                   "edges": [{"from": "a", "to": "b", "label": "publishes"}],
                   "steps": [{"h": "Announced", "say": "Everyone is told.", "r": "Publish", "show": ["a", "b"]}]}
        text = json.dumps(drawing)
        say({"type": "stream_event", "event": {"type": "content_block_start", "content_block": {"type": "tool_use", "name": "mcp__archlens__draw_on_map"}}})
        say({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "input_json_delta", "partial_json": text[: text.index('"edges"')]}}})
        ask(url, "tools/call", {"name": "draw_on_map", "arguments": drawing})
    say({"type": "result", "is_error": False, "result": "done", "usage": {"input_tokens": 7, "output_tokens": 5}})


if __name__ == "__main__":
    main()
