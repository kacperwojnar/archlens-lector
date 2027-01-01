"""Words marked anywhere get the same bubble: an answer in two or three sentences at once, and an explanation of its own on demand."""
from __future__ import annotations

import json

import pytest
from playwright.sync_api import expect

LAST = "sprawdza teraz"
MARK = """([box, words]) => { const w = document.createTreeWalker(document.querySelector(box), NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { const i = n.data.indexOf(words); if (i < 0 || !n.parentElement.getClientRects().length || n.parentElement.closest('button')) continue;
    const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + words.length); n.parentElement.scrollIntoView({ block: 'center' }); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return n.data; }
  return ''; }"""


def cfg(**more) -> dict:
    return {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "aim": 1, "tell": "show", "before": False, "wide": "cards", **more})}


def explained(apps, visit, wide=1440, high=900, **more):
    page = visit(apps.lector + "/", wide, high, storage=cfg(**more))
    page.route("**/api/every?*", lambda route: route.fulfill(json={"items": []}))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.evaluate("e => e.click()")
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    return page


def branches(page) -> int:
    return page.evaluate("Math.max(...JSON.parse(localStorage['lector.v1.talks'] || '[]').map(t => Object.keys(t.nodes).length), 0)")


def word(page, box) -> str:
    """A word of six letters or more that can be seen in this place."""
    got = page.evaluate("""box => { const w = document.createTreeWalker(document.querySelector(box), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const m = /\\p{L}{6,}/u.exec(n.data), p = n.parentElement, b = p.getBoundingClientRect(); if (m && b.width && !p.closest('button,svg,.wo-cast') && getComputedStyle(p).visibility === 'visible' && b.left >= 0 && b.right <= innerWidth) return m[0]; } }""", box)
    assert got, box
    return got


def told(page):
    """The explanation is written to its end."""
    expect(page.locator("#woNext button").first).to_be_visible(timeout=15000)
    page.wait_for_timeout(400)


def ask(page, box, words, question):
    """Marks the words and simply begins to write."""
    page.wait_for_timeout(300)
    assert page.evaluate(MARK, [box, words]), f"no {words!r} in {box}"
    expect(page.locator("#explain")).to_be_visible()
    before = len(page.asked)
    page.keyboard.type(question, delay=20)
    expect(page.locator("#fq")).to_have_value(question)
    page.keyboard.press("Enter")
    expect(page.locator("#exAns .xq").last).to_have_text(question)
    expect(page.locator("#exAns .xmore")).to_have_text("Wyjaśnij to szerzej")
    said = page.asked[-1]
    assert len(page.asked) == before + 1 and "in 2 or 3 short spoken sentences" in said and f"«{words}»" in said and f"«{question}»" in said
    return said


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
@pytest.mark.parametrize("tell, box, step", [("show", "#woStage", True), ("learn", "#woStage", True), ("world", "#woStage", True), ("all", "#woStage", False)])
def test_marked_words_in_an_explanation_are_asked_about_at_once(apps, visit, tell, box, step, wide, high):
    page = explained(apps, visit, wide, high, tell=tell)
    told(page)
    if step:
        page.locator("#woNextB").click()
        page.wait_for_timeout(700)
    was, count = branches(page), step and page.locator("#woCount").inner_text()  # a list has one page, so nothing counts them
    marked = word(page, box)
    said = ask(page, box, marked, "do czego to jest?")
    assert "An explanation that was made for them" in said and "Dlaczego zwrot" in said
    assert branches(page) == was and (step and page.locator("#woCount").inner_text()) == count  # nothing grew, and nobody was moved
    b = page.locator("#explain").bounding_box()
    assert b["x"] >= 0 and b["x"] + b["width"] <= wide and b["y"] >= 0 and b["y"] + b["height"] <= high
    page.keyboard.press("Escape")  # closes the bubble, and not the explanation
    expect(page.locator("#explain")).to_be_hidden()
    expect(page.locator("#wo")).to_be_visible()


def test_a_word_with_an_explanation_can_be_marked_like_any_other(apps, visit):
    """Chrome marks nothing when the mouse goes down on a thing in the middle of a text that can have the focus."""
    page = explained(apps, visit)
    told(page)
    page.locator("#woNextB").click()
    page.locator("#woNextB").click()
    term = page.locator("#woStage .dk-say dfn").first
    expect(term).to_have_text("Bramka")
    page.wait_for_timeout(700)
    b = term.bounding_box()
    y = b["y"] + b["height"] / 2
    for far in (b["width"] + 90, b["width"] - 2):  # from the word on, and the word alone
        page.mouse.move(b["x"] + 1, y)
        page.mouse.down()
        page.mouse.move(b["x"] + far, y, steps=6)
        page.mouse.up()
        expect(page.locator("#explain")).to_be_visible()
        assert page.evaluate("String(getSelection())").startswith("Bramka")
        expect(page.locator(".sh-tip")).to_have_count(0)
        page.keyboard.press("Escape")
        expect(page.locator("#explain")).to_be_hidden()
    term.click()  # a plain click still says what it means
    expect(page.locator(".sh-tip")).to_be_visible()
    expect(term).to_have_attribute("tabindex", "0")  # and the keyboard still finds it


def test_deeper_and_more_grow_a_branch_of_the_explanation(apps, visit):
    page = explained(apps, visit)
    told(page)
    page.locator("#woNextB").click()
    page.wait_for_timeout(700)
    was, words = branches(page), word(page, "#woStage")
    ask(page, "#woStage", words, "skąd to się bierze?")
    page.locator("#exAns .xmore").click()
    expect(page.locator("#explain")).to_be_hidden()
    page.wait_for_timeout(600)
    assert "skąd to się bierze?" in page.asked[-1] and words in page.asked[-1] and "spoken sentences" not in page.asked[-1]
    told(page)
    page.locator("#woNextB").click()
    page.wait_for_timeout(700)
    assert branches(page) == was + 1
    assert page.evaluate(MARK, ["#woStage", word(page, "#woStage")])
    page.locator("#goDeeper").click()
    page.wait_for_timeout(600)
    told(page)
    assert "Co to znaczy: „" in page.asked[-1] and branches(page) == was + 2


READABLE = """box => { const rgb = c => c.match(/[\\d.]+/g).map(Number), light = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b };
  const under = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor, a = rgb(c)[3]; if (a === undefined || a > .9) return c } return 'rgb(255, 255, 255)' };
  return [...document.querySelector(box).querySelectorAll('.xq,.xa,button')].filter(e => e.textContent.trim()).map(e => { const a = light(getComputedStyle(e).color), b = light(under(e)); return [e.textContent.slice(0, 30), (Math.max(a, b) + .05) / (Math.min(a, b) + .05)] }); }"""


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_the_bubble_can_be_read_in_a_light_and_in_a_dark_program(apps, visit, theme):
    """What is shown is light paper, also in a dark program; the bubble over it belongs to the program."""
    page = explained(apps, visit, theme=theme)
    told(page)
    page.locator("#woNextB").click()
    page.wait_for_timeout(700)
    ask(page, "#woStage", word(page, "#woStage"), "skąd to się bierze?")
    seen = page.evaluate(READABLE, "#explain")
    assert len(seen) > 4 and [x for x in seen if x[1] < 4.5] == []


@pytest.mark.parametrize("where", ["#woStage", "#tkTurns"])
def test_an_answer_in_the_bubble_can_be_marked_and_copied(apps, visit, where):
    page = explained(apps, visit)
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    told(page)
    if where == "#woStage":
        page.locator("#woNextB").click()
        page.wait_for_timeout(700)
        ask(page, where, word(page, where), "skąd to się bierze?")
    else:
        assert page.evaluate(MARK, [where, "PaymentGateway.refund"])
        expect(page.locator("#tkPop")).to_be_visible()
        page.keyboard.type("dlaczego?", delay=20)
        page.keyboard.press("Enter")
        expect(page.locator("#exAns .xmore")).to_be_visible()
    said, copied = page.locator("#exAns .xa").inner_text(), "navigator.clipboard.readText()"
    at = page.locator("#exAns .xa").bounding_box()
    page.mouse.move(at["x"] + 1, at["y"] + 8)
    page.mouse.down()
    page.mouse.move(at["x"] + 180, at["y"] + 9, steps=6)
    page.mouse.up()
    marked = page.evaluate("String(getSelection())")
    assert len(marked) > 8 and marked in said
    page.wait_for_timeout(500)  # longer than the page waits before it looks at what is marked
    expect(page.locator("#exAns")).to_be_visible()
    page.keyboard.press("Control+c")
    assert page.evaluate(copied) == marked
    page.locator("#exAns").get_by_role("button", name="Kopiuj").click()
    expect(page.locator("#toast")).to_contain_text("Skopiowane")
    assert page.evaluate(copied) == said
    page.mouse.click(at["x"] + 40, at["y"] + 8)  # a plain click in it does not close it
    page.wait_for_timeout(400)
    expect(page.locator("#exAns")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#explain")).to_be_hidden()


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_marked_words_of_a_conversation_and_of_a_short_answer(apps, visit, wide, high):
    page = explained(apps, visit, wide, high, tell="aim")
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator("h3")).to_contain_text("Bramka pamięta numer", timeout=15000)
    page.wait_for_timeout(1200)
    for box, seen in (("#tkTurns", "Their conversation with a coding agent"), ("#tkTurns .sx", "The explanation on their screen")):
        words = "PaymentGateway.refund" if box == "#tkTurns" else word(page, box)
        assert page.evaluate(MARK, [box, words])
        expect(page.locator("#tkPop")).to_be_visible()
        expect(page.locator("#tkPopGo")).to_be_visible()  # what was there before is still there
        for part in ("#tkPop", "#tkPopQ", "#tkPopAsk button:not(.micb)"):
            b = page.locator(part).bounding_box()
            assert b["x"] >= 0 and b["x"] + b["width"] <= wide and b["y"] >= 0 and b["y"] + b["height"] <= high, part
        before = len(page.asked)
        page.keyboard.type("dlaczego akurat tak?", delay=20)
        expect(page.locator("#tkPopQ")).to_have_value("dlaczego akurat tak?")
        page.keyboard.press("Enter")
        expect(page.locator("#tkPop")).to_be_hidden()
        expect(page.locator("#exAns .xq")).to_have_text("dlaczego akurat tak?")
        expect(page.locator("#exAns .xmore")).to_be_visible()
        assert len(page.asked) == before + 1 and seen in page.asked[-1] and f"«{words}»" in page.asked[-1]
        page.locator("#fq").fill("a potem?")  # one asks on in the bubble
        page.locator("#fq").press("Enter")
        expect(page.locator("#exAns .xq")).to_have_count(2)
        page.locator("#fq").press("Escape")
        expect(page.locator("#explain")).to_be_hidden()
    expect(page.locator("#wo")).to_be_hidden()
    assert page.evaluate(MARK, ["#tkTurns", "PaymentGateway.refund"])
    expect(page.locator("#tkPop")).to_be_visible()
    page.locator("#tkPopQ").click()  # the field can be clicked, and the menu stays
    page.wait_for_timeout(400)
    expect(page.locator("#tkPop")).to_be_visible()
    page.locator("#tkTitle").click()
    expect(page.locator("#tkPop")).to_be_hidden()


def test_marked_words_of_a_day(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    # the tests of the days leave their maps with the server, and here the plain list of what was said is read
    page.evaluate("""async () => { for (const d of (await (await fetch('api/days')).json()).days) await fetch('api/day', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({day: d.day, map: null})}) }""")
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    page.locator("#daysB").click()
    expect(page.locator("#dyMain")).to_contain_text("webshop")
    assert page.evaluate(MARK, ["#dyMain", "webshop"])
    expect(page.locator("#explain")).to_be_visible()
    expect(page.locator("#goDeeper")).to_be_hidden()  # there is no tree here that could grow
    page.keyboard.type("co to za projekt?", delay=20)
    page.keyboard.press("Enter")
    expect(page.locator("#exAns .xa")).not_to_have_text("…")
    assert "A page that says what they worked on" in page.asked[-1] and "webshop" in page.asked[-1]
