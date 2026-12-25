"""Copy what archlens and Lector share from archlens into Lector: the picture engine, the map of thoughts, the stage on which
a case runs, one answer in place (aim, kit and shot), the word about the version, the sign-in, the common settings and the check of who asks. And copy the deck of cards
that explains a reply, which is written in lector/deck, into the page.

The days are written in lector/day in the same way.

Lector is one file that also runs inside claude.ai, so it carries its own copies of press.js, prints.js, mind.js, stage.js,
fresh.js, aim.js, kit.js, shot.js and shot.css from archlens/archlens/web, each between two marks. lector/signin.py, shared.py, hosts.py, version.py, brief.py and seek.py
are plain copies of the files in archlens/archlens, because Lector also runs without archlens beside it. Run this after
editing any of them; lector/tests/test_press.py fails while the copies differ.
"""
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / "archlens" / "archlens" / "web" / "press.js"
PAGE = HERE / "index.html"
COPIES = [(SOURCE.parents[1] / name, HERE / name) for name in ("signin.py", "shared.py", "hosts.py", "version.py", "brief.py", "seek.py")]
START = "<script>/* PRESS, a copy of archlens/web/press.js; edit there, then run sync_press.py */\n"
END = "/* END PRESS */</script>\n"
PRINTS = (SOURCE.with_name("prints.js"), "<script>/* PRINTS, a copy of archlens/web/prints.js; edit there, then run sync_press.py */\n", "/* END PRINTS */</script>\n")
MIND = SOURCE.with_name("mind.js")
MIND_START = "<script>/* MIND, a copy of archlens/web/mind.js; edit there, then run sync_press.py */\n"
MIND_END = "/* END MIND */</script>\n"
STAGE = SOURCE.with_name("stage.js")
STAGE_START = "<script>/* STAGE, a copy of archlens/web/stage.js; edit there, then run sync_press.py */\n"
STAGE_END = "/* END STAGE */</script>\n"
FRESH = SOURCE.with_name("fresh.js")
FRESH_START = "<script>/* FRESH, a copy of archlens/web/fresh.js; edit there, then run sync_press.py */\n"
FRESH_END = "/* END FRESH */</script>\n"
# one answer in place: what somebody wants (aim), what it can be shown with (kit), and the answer itself (shot)
SHARED = [(SOURCE.with_name(f"{name}.js"), f"<script>/* {name.upper()}, a copy of archlens/web/{name}.js; edit there, then run sync_press.py */\n", f"/* END {name.upper()} */</script>\n") for name in ("aim", "kit", "plate", "real", "shot")]
# the deck of cards belongs to Lector alone; it is written in files of its own, so that it can be read and tested without the page.
# The engine knows nothing of the page. The others use its helpers, so they stand inside its script
NOTE = "a copy of lector/deck/{}; edit there, then run sync_press.py"
ENGINE = (HERE / "deck" / "engine.js", f"<script>/* DECK ENGINE, {NOTE.format('engine.js')} */\n", "/* END DECK ENGINE */</script>\n")
DECK = [ENGINE] + [(HERE / "deck" / f"{name}.js", f"/* DECK {name.upper()}, {NOTE.format(name + '.js')} */\n", f"/* END DECK {name.upper()} */\n") for name in ("forms", "prompt", "show", "near", "slides", "mend", "brief", "dig")]
DAYS = (HERE / "day" / "day.js", "/* DAYS, a copy of lector/day/day.js; edit there, then run sync_press.py */\n", "/* END DAYS */\n")
PURIFY = (HERE / "vendor" / "dompurify" / "purify.min.js", "<script>/* PURIFY, a copy of lector/vendor/dompurify/purify.min.js; run sync_press.py */\n", "\n/* END PURIFY */</script>\n")  # what cleans the drawings of a model; from a CDN they were gone without a network
PARTS = [PURIFY, (SOURCE, START, END), PRINTS, (MIND, MIND_START, MIND_END), (STAGE, STAGE_START, STAGE_END), (FRESH, FRESH_START, FRESH_END), *SHARED, *DECK, DAYS]
STYLES = [(SOURCE.with_name("shot.css"), "<style>/* SHOT CSS, a copy of archlens/web/shot.css; edit there, then run sync_press.py */\n", "/* END SHOT CSS */</style>\n"),
          (HERE / "deck" / "deck.css", f"<style>/* DECK CSS, {NOTE.format('deck.css')} */\n", "/* END DECK CSS */</style>\n"),
          (HERE / "day" / "day.css", "<style>/* DAYS CSS, a copy of lector/day/day.css; edit there, then run sync_press.py */\n", "/* END DAYS CSS */</style>\n")]


def split(page: str, start: str = START, end: str = END) -> tuple[str, str, str]:
    """The page before the copy, the copy, and the page after it."""
    head, rest = page.split(start, 1)
    copy, tail = rest.split(end, 1)
    return head, copy, tail


def main() -> None:
    page = PAGE.read_text(encoding="utf-8")
    for source, start, end in PARTS + STYLES:
        head, _, tail = split(page, start, end)
        page = head + start + source.read_text(encoding="utf-8") + end + tail
    PAGE.write_text(page, encoding="utf-8")
    for theirs, ours in COPIES:
        ours.write_text(theirs.read_text(encoding="utf-8"), encoding="utf-8")
    print("Lector has the current press.js, prints.js, mind.js, stage.js, fresh.js, aim.js, kit.js, plate.js, real.js, shot.js, its deck, its days, " + ", ".join(name.name for _, name in COPIES))


if __name__ == "__main__":
    main()
