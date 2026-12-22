"""Copy what archlens and Lector share from archlens into Lector: the picture engine and the sign-in.

Lector is one file that also runs inside claude.ai, so it carries its own copy of
archlens/archlens/web/press.js between two marks. lector/signin.py is a plain copy of
archlens/archlens/signin.py, because Lector also runs without archlens beside it. Run this after
editing either; lector/tests/test_press.py fails while the copies differ.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "archlens" / "archlens" / "web" / "press.js"
PAGE = HERE / "index.html"
SIGNIN, SIGNIN_COPY = HERE.parent / "archlens" / "archlens" / "signin.py", HERE / "signin.py"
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
    SIGNIN_COPY.write_text(SIGNIN.read_text(encoding="utf-8"), encoding="utf-8")
    print("Lector has the current press.js and signin.py")


if __name__ == "__main__":
    main()
