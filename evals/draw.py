"""Is the picture behind "Show me" better when the model draws it from nothing, and does it get better by what it has learned?

    python evals/draw.py git panel                     the button of the app, drawn from nothing; the app marks the picture by itself
    python evals/draw.py git panel --ready             the same from the ready forms
    python evals/draw.py git panel --marks table.json  drawn with what such a table has taught; a table is ~/.archlens/marks.json of an earlier run
    python evals/draw.py git panel --judge a b         which of two kept runs is better, asked of a model that does not know which is which

A run is kept in evals/out as draw-<name>-<conversation>.png (--name), its table as draw-<name>.json. Everything is invented.
Draw other conversations than those that the table comes from, otherwise it proves nothing.
It stops by itself after EVAL_MOST (60) questions since evals/out/asked was emptied, or when EVAL_LIMIT (0.25) of the five hours of the plan is used."""
from __future__ import annotations

import argparse
import base64
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock

import run
import talks

OUT = run.OUT
SPENT, ASKED = OUT / "spent.jsonl", OUT / "asked"
DRAWS = os.environ.get("EVAL_DRAWS") or "claude-opus-5-6"
one = Lock()


# ---------- asking, with a limit ----------
def ask(what: str, text: str, pictures: list[Path] = (), effort: str = "low") -> str:
    with one:
        rows = [json.loads(r) for r in SPENT.read_text(encoding="utf-8").splitlines()] if SPENT.exists() else []
        used = max([r["window"] or 0 for r in rows[-12:]], default=0)
        if ASKED.exists() and ASKED.stat().st_size >= int(os.environ.get("EVAL_MOST", "60")):
            raise SystemExit("Asked often enough (EVAL_MOST).")
        if used >= float(os.environ.get("EVAL_LIMIT", "0.25")):
            raise SystemExit(f"{used:.0%} of the five hours is used (EVAL_LIMIT).")
        with ASKED.open("a") as f:
            f.write("x")
    said = [{"type": "image", "source": {"type": "base64", "media_type": "image/jpeg" if p.suffix == ".jpg" else "image/png", "data": base64.b64encode(p.read_bytes()).decode()}} for p in pictures] + [{"type": "text", "text": text}]
    begun = time.time()
    r = subprocess.run([run.shutil.which("claude"), "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--tools", "", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--effort", effort, "--model", DRAWS],
                       input=json.dumps({"type": "user", "message": {"role": "user", "content": said}}) + "\n", capture_output=True, text=True, encoding="utf-8", timeout=420, cwd=tempfile.gettempdir())
    events = [json.loads(x) for x in r.stdout.splitlines() if x.startswith("{")]
    end = next((e for e in reversed(events) if e.get("type") == "result"), {})
    window = [w for w in re.findall(r'"five_hour":\s*\{[^}]*"utilization":\s*([\d.]+)', r.stdout)]
    u = end.get("usage") or {}
    with one, SPENT.open("a", encoding="utf-8") as f:
        f.write(json.dumps({"what": what, "seconds": round(time.time() - begun), "in": sum(u.get(k) or 0 for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens")), "out": u.get("output_tokens"), "cost": end.get("total_cost_usd"), "window": float(window[-1]) if window else None}) + "\n")
    if end.get("is_error") or not end.get("result"):
        raise RuntimeError((str(end) or r.stderr)[:400])
    return end["result"]


def told(talk: str) -> str:
    return "\n\n".join(f"[{who}]\n{text}" for turn in talks.TALKS[talk][1] for who, text in zip(("person", "agent"), turn))


# ---------- drawing ----------


# ---------- the app ----------
def show(url: str, talk: str, name: str, ready: bool) -> None:
    """The button "Show me" of the app itself."""
    p = run.Page(url, talk, wide=1440, high=1500, scale=2, auto=False, freehand=not ready)
    marks = lambda: p.page.evaluate("fetch('api/marks').then(r => r.json()).then(r => r.marks)")  # noqa: E731
    try:
        p.page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
        p.settle(0)
        asked = len(p.said)
        last = p.page.locator("#tkTurns .sx").last
        begun = time.time()
        last.get_by_role("button", name="Pokaż", exact=True).click()
        p.page.wait_for_timeout(500)
        last.locator(".sx-wait").wait_for(state="detached", timeout=400_000)
        seconds = round(time.time() - begun)
        p.settle(asked, 90)  # somebody else marks it meanwhile
        p.page.wait_for_timeout(700)
        last.locator(".sx-body").screenshot(path=str(OUT / f"draw-{name}-{talk}.png"))
        with ASKED.open("a") as f:
            f.write("x" * len(p.said))
        row = None if ready else (marks()["rows"] or [None])[-1]
        print(name, talk, seconds, "s", len(p.said) - asked, "questions", row and {k: row[k] for k in ("shows", "quick", "true", "looks", "bad", "faults")}, p.errors or "", flush=True)
    finally:
        p.close()


RATE = """Above are 2 explanations of the same conversation, in this order: A, B. Each was made by another program.

<conversation>
{talk}
</conversation>

They are for somebody who has just read the last message and still does not see what it is about. Judge each one as that person, strictly: 3 is what one is used to, 5 is rare. First look at the drawing alone, then compare it with the conversation.
- shows: can the mechanism itself be SEEN in the drawing, or is it only named there by words, symbols and arrows?
- quick: how soon is it clear? 5 is one look.
- true: does all of it agree with the conversation, also what is done and what is not done yet?
- looks: composition, balance, whether the things drawn are recognisable
Write only one line of JSON: {{"A": {{"shows": 1-5, "quick": 1-5, "true": 1-5, "looks": 1-5, "why": "at most 20 English words"}}, "B": the same, "better": "A" or "B"}}"""


def judge(talk: str, names: list[str]) -> None:
    order = random.sample(names, 2)
    said = ask(f"compare {talk}", RATE.format(talk=told(talk)), [OUT / f"draw-{n}-{talk}.png" for n in order], "medium")
    got = json.loads(said[said.index("{"):said.rindex("}") + 1])
    for letter, n in zip("AB", order):
        print(talk, n, got[letter], "<- better" if got["better"] == letter else "", flush=True)


def main():
    asks = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    asks.add_argument("talks", nargs="+", choices=list(talks.TALKS))
    asks.add_argument("--ready", action="store_true")
    asks.add_argument("--marks", type=Path)
    asks.add_argument("--name")
    asks.add_argument("--judge", nargs=2, metavar="NAME")
    a = asks.parse_args()
    OUT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(2) as pool:
        if a.judge:
            return list(pool.map(lambda t: judge(t, a.judge), a.talks))
        name = a.name or ("ready" if a.ready else "free")
        with tempfile.TemporaryDirectory(prefix="draw-") as base:
            apps = run.computer(Path(base))
            try:
                table = apps.home / ".archlens" / "marks.json"
                table.parent.mkdir(exist_ok=True)
                if a.marks:
                    table.write_bytes(a.marks.read_bytes())
                list(pool.map(lambda t: show(apps.lector + "/", t, name, a.ready), a.talks))
                if table.exists():
                    (OUT / f"draw-{name}.json").write_bytes(table.read_bytes())
            finally:
                apps.stop()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
