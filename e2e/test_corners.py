"""Every corner of both apps: each look, dark, English, a phone, a computer with nothing on it and one with very much.
corners.js looks for what is wrong without knowing the page: a word of the other language, a raw sign, a button with no
name or under something, text that is cut or cannot be read, a page wider than its window."""
import json
import os
from pathlib import Path

import pytest
from playwright.sync_api import expect

import conftest

SHOTS = os.environ.get("E2E_SHOTS")
LOOK = Path(__file__).with_name("corners.js").read_text(encoding="utf-8")
# what people, their code and the model have said is not the page's own text
SAID = "#treesView b,.lb-t,.lb-f,.tk-row,.tk-u,.tk-a,#tkTitle,#tkSub,#tkStrip dd,#tkStrip p,.sx,.wo-stage,.wo-place,.wo-tree,.wo-next,.dy-talk,.dy-day,.dy-mind,.dy-line,.dy-text,.tr-card,.mind,.shelf,#slFrom,#st,#pts,#cap,#vis,#code,#world,#inspector,.tab-body,#project,select,svg,pre,code,#say,#crumbs,.crumb,[data-raw]"
CORNERS = [("current", "pl", 1440, "light"), ("kolaz", "pl", 390, "dark"), ("kolaz", "en", 390, "light"), ("current", "en", 390, "dark"), ("grafit", "pl", 1440, "light"), ("kolaz", "en", 1440, "dark")]


def store(look, lang):
    shared = {"lector.v1.look": json.dumps(look), "lector.v1.lookPicked": "true", "lector.v1.cfg": json.dumps({"lang": lang, "sound": False, "library": {"current": "shelves", "grafit": "map"}.get(look, "list")}),
              "archlens.look": look, "archlens.lookPicked": "1", "archlens.lang": lang}
    return shared


def wrong(page, lang, where, seen):
    page.wait_for_timeout(350)
    if SHOTS:
        page.screenshot(path=f"{SHOTS}/corner-{'-'.join(map(str, page.corner))}-{where.replace(' ', '_')}.png")
    seen += [f"{where}: {line}" for line in page.evaluate(LOOK, [lang, SAID])]


@pytest.mark.parametrize("look, lang, wide, scheme", CORNERS)
def test_lector_in_every_look(apps, visit, look, lang, wide, scheme):
    high, seen = 900 if wide > 500 else 844, []
    page = visit(apps.lector + "/", wide, high, storage=store(look, lang), color_scheme=scheme, locale=lang)
    page.corner = ("lector", look, lang, wide)
    assert page.evaluate("document.documentElement.dataset.look || 'current'") == look
    expect(page.locator("#tkTurns .tk-a").first).to_be_visible()
    wrong(page, lang, "a conversation", seen)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to" if lang == "pl" else "Explain this").click()
    expect(page.locator("#tkTurns .sx-end").last).to_be_visible(timeout=15000)
    wrong(page, lang, "a short answer", seen)
    page.locator("#tkTurns .sx-wide").last.click()
    expect(page.locator("#woStage .wo-sc").first).to_be_visible(timeout=15000)
    page.wait_for_timeout(700)
    wrong(page, lang, "the whole matter", seen)
    page.keyboard.press("ArrowRight")
    wrong(page, lang, "a card", seen)
    page.keyboard.press("Escape")
    for button, name in (("#newB", "new"), ("#daysB", "days"), ("#treesB", "trees")):
        page.locator(button).evaluate("b => b.click()")
        wrong(page, lang, name, seen)
    page.goto(apps.lector + "/?again#settings")
    expect(page.locator("#setsView")).to_be_visible()
    for section in page.locator(".st-menu button").all():
        section.click()
        for button in page.get_by_role("button", name="Szczegóły" if lang == "pl" else "Details").all():
            if button.is_visible():
                button.click()
        wrong(page, lang, f"settings {section.inner_text()}", seen)
    for part in range(1, 5):
        page.mouse.move(wide / 2 + 100, high / 2)
        page.mouse.wheel(0, high * .8)
        wrong(page, lang, f"settings {part}", seen)
    assert not seen, "\n".join(dict.fromkeys(seen))


@pytest.mark.parametrize("look, lang, wide, scheme", CORNERS)
def test_archlens_in_every_look(apps, visit, look, lang, wide, scheme):
    high, seen = 900 if wide > 500 else 844, []
    page = visit(apps.archlens + "/", wide, high, storage=store(look, lang), color_scheme=scheme, locale=lang)
    page.corner = ("archlens", look, lang, wide)
    expect(page.locator("#world")).to_contain_text("PaymentGateway", timeout=15000)
    wrong(page, lang, "the map", seen)
    page.locator("#askQ").fill("Skąd wiadomo, że zwrot już był?")
    page.locator("#askQ").press("Enter")
    expect(page.locator("#say h3").last).to_be_visible(timeout=15000)
    wrong(page, lang, "an answer", seen)
    page.keyboard.press("Escape")
    if wide < 900:
        page.locator("#openLeft").click()
        wrong(page, lang, "the list", seen)
        page.keyboard.press("Escape")
    page.goto(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway", timeout=15000)
    if wide < 900:
        page.locator("#openLeft").click()
    page.locator("#openSets").click()
    wrong(page, lang, "settings", seen)
    assert not seen, "\n".join(dict.fromkeys(seen))


@pytest.fixture(scope="module")
def nothing(tmp_path_factory):
    """A computer on which nobody has talked to an agent yet."""
    kept, conftest.TALKS = conftest.TALKS, []
    try:
        made = conftest.Apps(tmp_path_factory.mktemp("nothing"))
    finally:
        conftest.TALKS = kept
    yield made
    made.stop()


@pytest.fixture(scope="module")
def plenty(tmp_path_factory):
    """Very much: twelve hundred conversations in forty projects, titles without a space, one talk of six hundred messages."""
    word = "BardzoDlugaNazwaBezSpacji" * 8
    talks = [(f"dddddddd-0000-4000-8000-{n:012d}", f"projekt-{n % 40}", n * .7 + .2, [(f"Sprawa {n}: " + (word if n % 9 == 0 else "czemu to nie działa, chociaż wczoraj działało? " * (1 + n % 7)), "Bo plik ma starą wersję. " * (1 + n % 30))]) for n in range(1, 1200)]
    talks.append(("dddddddd-0000-4000-8000-000000000000", "projekt-0", .05, [(f"Pytanie {n}?", f"Odpowiedź {n}. " + "Tekst z tabelą i kodem.\n\n```\n" + "x = 1; " * 60 + "\n```\n\n| a | b |\n|---|---|\n| " + word + " | 2 |\n") for n in range(300)]))
    kept, conftest.TALKS = conftest.TALKS, talks
    try:
        made = conftest.Apps(tmp_path_factory.mktemp("plenty"))
    finally:
        conftest.TALKS = kept
    yield made
    made.stop()


@pytest.mark.parametrize("wide, lang", [(1440, "pl"), (390, "en")])
def test_a_computer_with_nothing_on_it(nothing, visit, wide, lang):
    page, seen = visit(nothing.lector + "/", wide, 844, storage=store("kolaz", lang), locale=lang), []
    page.corner = ("nothing", lang, wide)
    page.wait_for_timeout(900)
    wrong(page, lang, "the first page", seen)
    expect(page.locator("#tkTurns").get_by_role("button")).to_be_visible()  # there is something to do without a conversation too
    for button, name in (("#talkB", "conversations"), ("#newB", "new"), ("#daysB", "days"), ("#treesB", "trees"), ("#setsB", "settings")):
        page.locator(button).evaluate("b => b.click()")
        wrong(page, lang, name, seen)
        assert len(page.locator("body").inner_text().split()) > 8, name  # it says what is to be done, instead of an empty page
    assert not seen, "\n".join(dict.fromkeys(seen))


@pytest.mark.parametrize("wide, lang", [(1440, "pl"), (390, "pl")])
def test_a_computer_with_very_much_on_it(plenty, visit, wide, lang):
    page, seen = visit(plenty.lector + "/", wide, 844, storage={**store("kolaz", lang), "lector.v1.cfg": json.dumps({"lang": lang, "sound": False, "library": "shelves"})}, locale=lang), []
    page.corner = ("plenty", lang, wide)
    expect(page.locator("#tkTurns")).to_contain_text("Odpowiedź 299", timeout=20000)
    page.wait_for_function("+document.getElementById('sdN')?.textContent.replace(/\\D/g, '') >= 1200 || document.querySelectorAll('#tkList .tk-row').length > 20", timeout=30000)
    wrong(page, lang, "a long conversation", seen)
    for button, name in (("#daysB", "days"), ("#treesB", "trees")):
        before = page.evaluate("performance.now()")
        page.locator(button).evaluate("b => b.click()")
        expect(page.locator(".dy-day" if name == "days" else "#treesView b").first).to_be_visible(timeout=15000)
        wrong(page, lang, name, seen)
        assert page.evaluate("performance.now()") - before < 8000, name
    assert not seen, "\n".join(dict.fromkeys(seen))
