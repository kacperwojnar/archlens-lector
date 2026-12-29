import os
import re
from pathlib import Path

import pytest
from conftest import part
from playwright.sync_api import expect

VERSION = re.compile("^(Wersja|Version)$")
PL = {"lector.v1.cfg": '{"lang":"pl"}'}


def test_every_conversation_is_listed_and_opens_whole(apps, visit):
    page = visit(apps.lector + "/")
    rows = page.locator("#tkList .tk-row")
    expect(rows).to_have_count(5)
    rows.filter(has_text="Dlaczego zwrot").first.click()
    turns = page.locator("#tkTurns")
    expect(turns).to_contain_text("Dlaczego zwrot pieniędzy")
    expect(turns).to_contain_text("sprawdza teraz")


def test_the_settings_say_which_version_runs(apps, visit):
    page = visit(apps.lector + "/#settings")
    part(page, VERSION)
    expect(page.locator("#verRow")).to_contain_text(re.compile(r"[0-9a-f]{7}"))
    expect(page.locator("#verRow button")).to_have_count(0)  # the newest one: nothing to do
    page.route("**/api/version", lambda route: route.fulfill(json={"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": False, "newer": True, "checked": True, "canUpdate": True, "start": {}}))
    page.reload()
    expect(page.locator("#verRow button")).to_have_text(re.compile("Zaktualizuj|Update"))
    expect(page.locator("#setsB")).to_have_class(re.compile("due"))


def test_an_update_reloads_the_page_when_the_new_server_answers(apps, visit):
    page = visit("about:blank")
    said = {"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": False, "newer": True, "checked": True, "canUpdate": True, "start": {}}
    asked = []

    def update(route):
        asked.append(1)
        said.update(pid=2, commit="def5678", newer=False, start={"ok": True, "at": 5, "said": []})
        route.fulfill(json={"ok": True})

    page.route("**/api/version", lambda route: route.fulfill(json=said))
    page.route("**/api/update", update)
    page.goto(apps.lector + "/#settings")
    part(page, VERSION)
    page.locator("#verRow button").click()
    expect(page.locator("#verRow")).to_contain_text("def5678")
    assert asked == [1]


def test_an_update_that_failed_says_why(apps, visit):
    page = visit("about:blank")
    said = {"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": True, "newer": False, "checked": True, "canUpdate": True, "start": {"ok": True, "at": 4}}

    def update(route):
        said.update(start={"ok": False, "at": 5, "said": [{"key": "taken", "text": "Port 7331 zajmuje inny program"}]})
        route.fulfill(json={"ok": True})

    page.route("**/api/version", lambda route: route.fulfill(json=said))
    page.route("**/api/update", update)
    page.goto(apps.lector + "/#settings")
    part(page, VERSION)
    page.locator("#verRow button").click()
    expect(page.locator("#verRow")).to_contain_text("Port 7331 zajmuje inny program")


def test_a_word_said_in_an_answer_finds_the_conversation_and_opens_it_there(apps, visit):
    page = visit(apps.lector + "/")
    rows = page.locator("#tkList .tk-row")
    expect(rows).to_have_count(5)
    page.locator("#chatQ").fill("latarnia morska")
    expect(rows).to_have_count(1)
    expect(rows.first.locator("q mark")).to_have_text("latarnia morska")
    assert rows.first.locator("q").inner_text().startswith("…nie wysłał, wraca do kolejki.")  # from a whole word on
    page.locator("#chatQ").fill("idempotencji")  # it is in an answer, not in a title
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("Dlaczego zwrot")
    page.locator("#chatQ").press("Enter")
    expect(page.locator("#tkSeek")).to_contain_text("1 z 1")
    expect(page.locator("#tkTurns")).to_contain_text("klucz idempotencji")
    assert page.evaluate("[...CSS.highlights.get('found')].map(String)") == ["idempotencji"]
    page.locator("#chatQ").fill("zwrot")
    page.locator("#chatQ").press("Enter")
    expect(page.locator("#tkSeek")).to_contain_text(re.compile("z 2"))
    page.locator("#tkSeek button").first.click()
    page.screenshot(path=str(Path(os.environ["E2E_SHOTS"]) / "find.png")) if os.environ.get("E2E_SHOTS") else None
    page.locator("#chatQ").fill("nie ma takiego słowa")
    expect(rows).to_have_count(0)
    page.locator("#chatQ").press("Escape")
    expect(rows).to_have_count(5)


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_button_back_goes_back_inside_the_app(apps, visit, wide, high):
    page = visit(apps.lector + "/", wide, high, storage={"lector.v1.cfg": '{"lang":"pl","sound":false,"follow":false}'})
    title = page.locator("#tkTitle")

    def pick(words):
        if wide < 600:
            page.locator("#menuB").click()
        page.locator("#tkList .tk-row").filter(has_text=words).first.click()
        expect(title).to_contain_text(words)

    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    pick("How does the order")
    pick("Dlaczego zwrot")
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("d")
    expect(page.locator("#daysView")).to_be_visible()
    page.keyboard.press(",")
    expect(page.locator("#setsView")).to_be_visible()
    page.go_back()
    expect(page.locator("#daysView")).to_be_visible()
    page.go_back()
    expect(page.locator("#chatView")).to_be_visible()
    expect(title).to_contain_text("Dlaczego zwrot")
    page.go_back()
    expect(title).to_contain_text("How does the order")
    page.go_forward()
    expect(title).to_contain_text("Dlaczego zwrot")
    page.reload()  # what was opened by hand is there again
    expect(title).to_contain_text("Dlaczego zwrot")


def test_closing_an_explanation_leaves_no_empty_step(apps, visit):
    page = visit(apps.lector + "/", storage={"lector.v1.cfg": '{"lang":"pl","sound":false,"follow":false}'})
    title = page.locator("#tkTitle")
    for words in ("How does the order", "Dlaczego zwrot"):
        page.locator("#tkList .tk-row").filter(has_text=words).first.click()
        expect(title).to_contain_text(words)
    page.locator("#tkQ").fill("wytłumacz dokładnie, od podstaw")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#wo")).to_be_visible()
    page.locator("#woClose").click()
    expect(page.locator("#wo")).to_be_hidden()
    page.wait_for_function("history.state.lector.w === ''")
    page.go_back()  # one press, and it is the conversation before
    expect(title).to_contain_text("How does the order")


def test_no_step_is_lost_when_the_next_key_comes_at_once(apps, visit):
    page = visit(apps.lector + "/", storage={"lector.v1.cfg": '{"lang":"pl","sound":false,"follow":false}'})
    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    before = page.evaluate("history.length")
    page.evaluate("""() => { const row = t => [...document.querySelectorAll('#tkList .tk-row')].find(r => r.innerText.includes(t)), key = k => document.body.dispatchEvent(new KeyboardEvent('keydown', {key: k, bubbles: true}));
      const next = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) }); // the next event, sooner than any timer
      const steps = [() => row('How does').click(), () => row('Dlaczego zwrot').click(), () => key('d'), () => key(',')]; return steps.reduce((p, s) => p.then(s).then(next), Promise.resolve()) }""")
    expect(page.locator("#setsView")).to_be_visible()
    assert page.evaluate("history.length") == before + 4
    page.go_back()
    page.go_back()
    expect(page.locator("#tkTitle")).to_contain_text("Dlaczego zwrot")


def test_an_open_explanation_is_one_step_and_a_followed_conversation_is_none(apps, visit):
    page = visit(apps.lector + "/", storage=PL)
    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    steps = page.evaluate("history.length")
    page.locator("#tkQ").fill("wytłumacz dokładnie, od podstaw")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#wo")).to_be_visible()
    page.wait_for_function("n => history.length === n + 1", arg=steps)
    page.go_back()
    expect(page.locator("#wo")).to_be_hidden()
    expect(page.locator("#chatView")).to_be_visible()
    page.go_forward()
    expect(page.locator("#wo")).to_be_visible()
    page.reload()  # nothing was picked by hand, so the newest conversation goes on being followed
    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    assert page.evaluate("history.state.lector.p") == ""


@pytest.mark.parametrize("lang, spaced", [("pl", False), ("en", False), ("en", True)])
@pytest.mark.parametrize("wide", [360, 390])
def test_the_words_have_a_line_of_their_own_on_a_phone_and_the_buttons_two_at_most(apps, visit, lang, spaced, wide):
    page = visit(apps.lector + "/", wide, 800, storage=PL)
    page.route("**/api/settings*", lambda route: route.abort())  # both apps share the language, and the other tests speak Polish
    page.evaluate("lang => localStorage.setItem('lector.v1.cfg', JSON.stringify({lang}))", lang)
    page.reload()
    expect(page.locator("#tkQgo")).to_have_text({"pl": "Zapytaj", "en": "Ask"}[lang])
    if spaced:  # not every computer has the same letters, and some are wider
        page.add_style_tag(content="#tkAsk * { letter-spacing: .12em !important }")
    expect(page.locator("#tkWhole")).to_be_visible()
    at = page.evaluate("[...document.querySelectorAll('#tkAsk button')].filter(e => e.offsetParent && !e.closest('.menu')).map(e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), left: r.left, right: r.right } })")
    words, bar = page.locator("#tkQ").bounding_box(), page.locator("#tkAsk").bounding_box()
    assert words["width"] > bar["width"] * .9 and all(b["top"] >= words["y"] + words["height"] - 1 and b["left"] >= bar["x"] and b["right"] <= bar["x"] + bar["width"] for b in at)
    assert len({b["top"] for b in at}) <= (3 if spaced else 2) and page.evaluate("document.querySelector('#tkWhole').scrollWidth <= document.querySelector('#tkWhole').clientWidth + 1")


def test_another_form_of_a_word_finds_the_conversation_and_is_marked_there(apps, visit):
    page = visit(apps.lector + "/", storage=PL)
    rows = page.locator("#tkList .tk-row")
    expect(rows).to_have_count(5)
    for typed, title in (("zwroty", "Dlaczego zwrot"), ("kolejek", "Czy kolejka"), ("czujniki", None), ("readings", "Compare SQLite")):
        page.locator("#chatQ").fill(typed)
        if title:
            expect(rows.filter(has_text=title)).to_have_count(1)
        else:
            expect(rows).to_have_count(0)
    page.locator("#chatQ").fill("zwroty")
    expect(rows).to_have_count(1)
    expect(rows.first.locator("q mark")).to_have_text(re.compile("^[Zz]wro"))
    rows.first.click()
    expect(page.locator("#tkSeek")).to_be_visible()
    page.wait_for_function("() => { const h = CSS.highlights.get('found'); return h && [...h].some(r => String(r).toLowerCase().startsWith('zwro')) }")


def test_a_word_that_is_nowhere_is_said_as_such(apps, visit):
    page = visit(apps.lector + "/", storage=PL)
    expect(page.locator("#tkList .tk-row").first).to_be_visible()
    page.locator("#chatQ").fill("zwrotnicaxyz")
    expect(page.locator("#tkList")).to_contain_text("Tego słowa nie ma w żadnej rozmowie")
