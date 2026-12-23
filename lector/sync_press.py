"""Copy what archlens and Lector share from archlens into Lector: the picture engine, the map of thoughts, the sign-in,
the common settings and the check of who asks.

Lector is one file that also runs inside claude.ai, so it carries its own copies of press.js and mind.js from
archlens/archlens/web, each between two marks. lector/signin.py, shared.py, hosts.py and version.py
are plain copies of the files in archlens/archlens, because Lector also runs without archlens beside it. Run this after
editing any of them; lector/tests/test_press.py fails while the copies differ.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "archlens" / "archlens" / "web" / "press.js"
PAGE = HERE / "index.html"
COPIES = [(SOURCE.parents[1] / name, HERE / name) for name in ("signin.py", "shared.py", "hosts.py", "version.py")]
START = "<script>/* PRESS, a copy of archlens/web/press.js; edit there, then run sync_press.py */\n"
END = "/* END PRESS */</script>\n"
MIND = SOURCE.with_name("mind.js")
MIND_START = "<script>/* MIND, a copy of archlens/web/mind.js; edit there, then run sync_press.py */\n"
MIND_END = "/* END MIND */</script>\n"
PARTS = [(SOURCE, START, END), (MIND, MIND_START, MIND_END)]


def split(page: str, start: str = START, end: str = END) -> tuple[str, str, str]:
    """The page before the copy, the copy, and the page after it."""
    head, rest = page.split(start, 1)
    copy, tail = rest.split(end, 1)
    return head, copy, tail


def main() -> None:
    page = PAGE.read_text(encoding="utf-8")
    for source, start, end in PARTS:
        head, _, tail = split(page, start, end)
        page = head + start + source.read_text(encoding="utf-8") + end + tail
    PAGE.write_text(page, encoding="utf-8")
    for theirs, ours in COPIES:
        ours.write_text(theirs.read_text(encoding="utf-8"), encoding="utf-8")
    print("Lector has the current press.js, mind.js, " + ", ".join(name.name for _, name in COPIES))


if __name__ == "__main__":
    main()
