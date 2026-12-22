"""Copy the picture engine of the Collage look from archlens into the Lector page.

Lector is one file that also runs inside claude.ai, so it carries its own copy of
archlens/archlens/web/press.js between two marks. Run this after editing press.js;
lector/tests/test_press.py fails while the two copies differ.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "archlens" / "archlens" / "web" / "press.js"
PAGE = HERE / "index.html"
START = "<script>/* PRESS, a copy of archlens/web/press.js; edit there, then run sync_press.py */\n"
END = "/* END PRESS */</script>\n"


def split(page: str) -> tuple[str, str, str]:
    """The page before the copy, the copy, and the page after it."""
    head, rest = page.split(START, 1)
    copy, tail = rest.split(END, 1)
    return head, copy, tail


def main() -> None:
    head, _, tail = split(PAGE.read_text(encoding="utf-8"))
    PAGE.write_text(head + START + SOURCE.read_text(encoding="utf-8") + END + tail, encoding="utf-8")
    print("Lector has the current press.js")


if __name__ == "__main__":
    main()
