"""Whatever somebody writes in, on the new page: it belongs to the program and not to what is shown beside it. It has the whole width,
room for more than one line, grows with the words, and what was not sent is still there afterwards."""
import pytest
from playwright.sync_api import expect
from test_marking import MARK
from test_next_explain import explain, talk, told
from test_next_read import to_new, topic
from test_next_talks import live, shot  # noqa: F401 (live is a fixture)

LONG = ("Nie rozumiem, dlaczego numer zwrotu zapisuje się przed wysłaniem, a nie po nim. Co się stanie, gdy serwer padnie dokładnie "
        "między zapisem a wysłaniem? Czy klient dostanie pieniądze dwa razy, raz, czy wcale?\n\nI czy da się to sprawdzić testem?")
FIELD = """e => { const s = getComputedStyle(e), box = e.closest('.cp,.sx-ask') || e, b = getComputedStyle(box), root = getComputedStyle(document.documentElement);
  const plain = x => { const i = document.createElement('i'); i.style.color = x; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
  return { tag: e.tagName, high: e.offsetHeight, line: parseFloat(s.lineHeight), hidden: e.scrollHeight - e.clientHeight, wide: box.offsetWidth / box.parentElement.clientWidth,
    font: s.fontFamily, size: parseFloat(s.fontSize), paper: b.backgroundColor === plain(root.getPropertyValue('--field')), ink: s.color === plain(root.getPropertyValue('--ink')), round: parseFloat(b.borderRadius) }; }"""


def check(field, lines=2, wide=.9):
    """A field of the program: several lines at rest, and a long question is seen whole."""
    rest = field.evaluate(FIELD)
    assert rest["tag"] == "TEXTAREA" and rest["high"] >= lines * rest["line"], rest
    assert rest["wide"] >= wide and rest["size"] >= 16 and rest["round"] >= 8 and rest["paper"] and rest["ink"], rest
    assert rest["font"].split(",")[0].strip("\"' ") == "Schibsted Grotesk", rest
    field.fill(LONG)
    full = field.evaluate(FIELD)
    assert full["high"] > rest["high"] and full["hidden"] <= 1, full


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_question_under_the_conversation_has_the_whole_width(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    field = page.locator("#tkQ")
    check(field, 1 if wide < 900 else 2)
    shot(page, f"next-field-{wide}")
    box = page.locator("#tkAsk").bounding_box()
    for button in page.locator("#tkAsk button:visible").all():  # they stand under the words and take nothing of their width
        at = button.bounding_box()
        assert at["y"] >= field.bounding_box()["y"] + field.bounding_box()["height"] - 1 and at["x"] + at["width"] <= box["x"] + box["width"]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_enter_sends_and_shift_with_enter_begins_a_line(apps, visit):
    page = talk(apps, visit)
    asked, field = told(page), page.locator("#tkQ")
    field.click()
    page.keyboard.type("Pierwsza")
    expect(page.locator("#tkAsk .cp-key")).to_have_css("opacity", "1")
    page.keyboard.press("Shift+Enter")
    page.keyboard.type("druga")
    expect(field).to_have_value("Pierwsza\ndruga")
    assert not asked
    page.keyboard.press("Enter")
    expect(field).to_have_value("")
    expect(page.locator(".sx h3").last).to_be_visible()
    assert len(asked) == 1 and "Pierwsza\ndruga" in asked[0]["prompt"]


def test_words_that_were_not_sent_are_kept(apps, visit):
    page = talk(apps, visit)
    page.locator("#tkQ").fill("Pytanie w połowie")
    other = page.locator("#tkList .tk-row").filter(has_not_text="Dlaczego zwrot").first
    other.click()
    expect(page.locator("#tkQ")).to_have_value("")  # another conversation has a question of its own
    to_new(page)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkQ")).to_have_value("Pytanie w połowie")
    expect(page.locator("#tkQcopy")).to_be_visible()  # the buttons know about the words too
    page.locator("#tkQ").press("Enter")
    to_new(page)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkQ")).to_have_value("")


def test_the_height_can_be_pulled_and_stays(apps, visit):
    page = talk(apps, visit)
    high = lambda: page.locator("#tkQ").evaluate("e => e.offsetHeight")  # noqa: E731
    was, grip = high(), page.locator("#tkAsk .cp-grip")
    at = grip.bounding_box()
    page.mouse.move(at["x"] + at["width"] / 2, at["y"] + 5)
    page.mouse.down()
    page.mouse.move(at["x"] + at["width"] / 2, at["y"] - 145, steps=4)
    page.mouse.up()
    pulled = high()
    assert abs(pulled - was - 150) <= 2
    page.reload()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    assert high() == pulled
    grip.focus()
    page.keyboard.press("ArrowDown")
    expect(page.locator("#tkQ")).to_have_css("height", f"{pulled - 24}px")
    grip.dblclick()
    expect(page.locator("#tkQ")).to_have_css("height", f"{was}px")


@pytest.mark.parametrize("look", ["kolaz", "grafit", "tusze"])
def test_the_field_of_an_answer_is_not_printed_like_the_answer(apps, visit, look):
    page = talk(apps, visit, look=look)
    it = explain(page)
    expect(it.locator("h3")).to_be_visible()
    check(it.locator(".sx-ask textarea"))
    it.locator(".sx-ask").scroll_into_view_if_needed()
    shot(page, f"next-field-answer-{look}")


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_page_and_marked_words_are_asked_about_in_the_same_field(apps, visit, wide, high):
    page = topic(apps, visit, width=wide, high=high)
    check(page.locator("#woQ"), 1 if wide < 900 else 2, .85 if wide < 900 else .6)  # as wide as the page that is read
    page.locator("#woQ").fill("")
    words = page.locator(".rd-say").first.inner_text().split(".")[0][:14]
    assert page.evaluate(MARK, [".rd-say", words.split()[0]])
    field = page.locator("#tkPopQ, #fq").first
    expect(field).to_be_visible()
    check(field, 1 if wide < 900 else 2)
    shot(page, f"next-field-marked-{wide}")
    at = page.locator("#tkPop, #explain").first.bounding_box()
    assert at["x"] >= 0 and at["x"] + at["width"] <= wide and at["y"] >= 0 and at["y"] + at["height"] <= high
