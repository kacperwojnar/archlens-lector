"""What was asked for and agreed to, tried the way a person tries it: conversations that keep up by themselves,
captions, a voice that runs out, the small bubble on a slide, the project that opens first."""
import json
import urllib.error
import urllib.request

import pytest
from playwright.sync_api import expect

from conftest import git, transcript, write

PL = {"lang": "pl", "sound": False}
LIVE = "cccccccc-0000-4000-8000-0000000000%02d"
VOICE = """
window.heard = []; let on = true;
window.SpeechSynthesisUtterance = function (text) { this.text = text };
Object.defineProperty(window, 'speechSynthesis', { value: { cancel() {}, pause() {}, resume() {}, addEventListener() {},
  getVoices: () => [{ name: 'Zofia', lang: 'pl-PL', voiceURI: 'zofia' }],
  speak(u) { heard.push(u.text); setTimeout(() => u.onstart && u.onstart(), 5); setTimeout(() => u.onend && u.onend(), 40) } } });
"""


def cfg(**more):
    return {"lector.v1.cfg": json.dumps({**PL, **more})}


def lesson(page):
    """Slides out of an answer of the agent, stopped on the second one."""
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkTurns .tk-slides").nth(1).click()
    expect(page.locator("#st")).to_contain_text("numer 1042", timeout=15000)
    expect(page.locator("#lsFrom")).to_be_visible()
    stop = page.locator("#play[aria-label='Pauza']")
    if stop.count():
        stop.click()
    if page.locator("#count").inner_text().startswith("1 "):
        page.keyboard.press("ArrowRight")
    expect(page.locator("#pts li").first).to_be_visible()


@pytest.fixture
def fresh(apps):
    """A conversation that begins while the page is open, and goes away with the test."""
    made = set()

    def talk(n, turns, project="webshop"):
        transcript(apps.projects, LIVE % n, apps.home.parent / "code" / project, 0, turns)
        made.add(LIVE % n)

    yield talk
    for name in made:
        next(apps.projects.rglob(name + ".jsonl")).unlink()


def test_a_new_conversation_and_a_new_message_come_by_themselves(apps, visit, fresh):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    expect(page.locator("#tkList .tk-row").first).to_be_visible()
    first = ("Czemu faktura ma zły adres?", "Adres idzie z koszyka, a nie z profilu klienta.")
    fresh(1, [first])
    row = page.locator("#tkList .tk-row").filter(has_text="Czemu faktura ma zły adres")
    expect(row).to_be_visible(timeout=20000)  # nobody has reloaded or imported anything
    row.click()
    expect(page.locator("#tkTurns")).to_contain_text("a nie z profilu klienta")
    fresh(1, [first, ("To popraw.", "Poprawione: faktura bierze adres z profilu.")])
    expect(page.locator("#tkTurns")).to_contain_text("faktura bierze adres z profilu", timeout=20000)


def test_two_conversations_with_the_same_words_are_both_there_and_a_long_message_is_whole(apps, visit, fresh):
    long = " ".join(f"Zdanie numer {n} o magazynie." for n in range(2500)) + " Ostatnie słowo: wiosło."
    fresh(2, [("Odpal projekt.", "Działa na porcie 8080.")])
    fresh(3, [("Odpal projekt.", long)])
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    rows = page.locator("#tkList .tk-row").filter(has_text="Odpal projekt")
    expect(rows).to_have_count(2)
    seen = ""
    for i in range(2):
        rows.nth(i).click()
        page.wait_for_function("was => { const t = document.getElementById('tkTurns').innerText; return t !== was && /porcie 8080|wiosło/.test(t) }", arg=seen)
        now = page.locator("#tkTurns").inner_text()
        assert ("Ostatnie słowo: wiosło." in now) != ("porcie 8080" in now)
        assert not seen or ("wiosło" in now) != ("wiosło" in seen)
        seen = now


def aloud(apps, visit, *size):
    """Lector in a browser that has a voice; what it says is written down."""
    page = visit("about:blank", *size)
    page.context.add_init_script(VOICE)
    page.context.add_init_script("if (localStorage.getItem('lector.v1.cfg') === null) localStorage.setItem('lector.v1.cfg', %s)" % json.dumps(json.dumps({"lang": "pl", "sound": True, "before": False})))
    page.goto(apps.lector + "/")
    return page


def test_captions_go_on_and_off_with_a_key_and_in_the_settings(apps, visit):
    page = aloud(apps, visit, 1366, 700)
    lesson(page)
    expect(page.locator("#cap")).to_be_visible()  # there from the start
    page.keyboard.press("c")
    expect(page.locator("#cap")).to_be_hidden()
    page.reload()
    lesson(page)
    expect(page.locator("#cap")).to_be_hidden()  # and it is remembered
    page.evaluate("location.hash = 'settings'")
    page.locator(".st-row", has_text="Tempo i napisy").get_by_role("button", name="Szczegóły").click()
    page.get_by_role("switch", name="Napisy").click()
    page.evaluate("location.hash = ''")
    page.reload()
    lesson(page)
    expect(page.locator("#cap")).to_be_visible()


def test_a_lesson_reads_itself_and_the_loader_is_gone(apps, visit):
    page = aloud(apps, visit)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkTurns .tk-slides").nth(1).click()
    expect(page.locator("#st")).to_contain_text("numer 1042", timeout=15000)
    page.wait_for_function("heard.length > 3")
    expect(page.locator("#st")).not_to_contain_text("Przygotowuję")
    assert page.evaluate("[...document.querySelectorAll('.ld,.loader,[data-loader]')].filter(e => e.getClientRects().length).length") == 0
    stop = page.locator("#play")
    stop.click()
    n = page.evaluate("heard.length")
    page.wait_for_timeout(500)
    assert page.evaluate("heard.length") <= n + 1  # it can be stopped
    was = page.locator("#count").inner_text()
    page.keyboard.press("ArrowLeft" if was.startswith("6") else "ArrowRight")
    expect(page.locator("#count")).not_to_have_text(was)
    page.keyboard.press("ArrowRight" if was.startswith("6") else "ArrowLeft")
    expect(page.locator("#count")).to_have_text(was)


def test_the_bubble_answers_shortly_remembers_and_makes_slides(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    lesson(page)
    point = page.locator("#pts li").first
    point.evaluate("e => { const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange')) }")
    point.dispatch_event("pointerup")
    expect(page.locator("#fq")).to_be_visible()
    for n in range(1, 5):
        page.locator("#fq").fill(f"Pytanie numer {n}?")
        page.locator("#fq").press("Enter")
        expect(page.locator("#exAns .xq").last).to_have_text(f"Pytanie numer {n}?")
        expect(page.locator("#exAns .xmore")).to_be_visible()
    assert page.locator("#exAns .xq").all_inner_texts() == [f"Pytanie numer {n}?" for n in (2, 3, 4)]
    with page.expect_request("**/api/generate") as sent:
        page.locator("#exAns .xmore").click()
    assert "Pytanie numer 4?" in sent.value.post_data


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_question_during_the_slides_gets_a_short_answer_and_no_new_slides(apps, visit, wide, high):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    lesson(page)
    page.set_viewport_size({"width": wide, "height": high})
    title, count = page.locator("#st").inner_text(), page.locator("#count").inner_text()
    asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and asked.append(r.post_data_json["prompt"]))
    expect(page.locator("#q")).to_have_attribute("placeholder", "Dopytaj o cokolwiek, krótka odpowiedź pojawi się tutaj")
    for n, q in enumerate(["co znaczy ten slajd?", "a skąd ten numer?"], 1):
        page.locator("#q").fill(q)
        page.locator("#q").press("Enter")
        expect(page.locator("#exAns .xq")).to_have_count(n)
        expect(page.locator("#exAns .xq").last).to_have_text(q)
        expect(page.locator("#exAns .xmore")).to_be_visible()
        expect(page.locator("#q")).to_have_value("")
        page.locator("#q").click()  # asking on does not close what was answered
    assert len(asked) == 2 and "On the screen now: slide" in asked[0] and "in 2 or 3 short spoken sentences" in asked[0] and "co znaczy ten slajd?" in asked[1].split("Already said")[1]
    assert page.locator("#st").inner_text() == title and page.locator("#count").inner_text() == count  # the show stands where it stood
    box, field = page.locator("#explain").bounding_box(), page.locator("#foot").bounding_box()
    assert box["y"] >= 0 and box["y"] + box["height"] <= field["y"] and page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.set_viewport_size({"width": 390, "height": 700})  # a phone whose keyboard comes or goes: the answer stays, in the middle
    page.wait_for_timeout(200)
    box = page.locator("#explain").bounding_box()
    assert abs(box["x"] + box["width"] / 2 - 195) < 3 and box["y"] >= 0
    expect(page.locator("#explain > :visible")).to_have_count(1)  # the answers alone: the field below is the place to ask on, and the player stays free
    with page.expect_request("**/api/generate") as sent:
        page.locator("#exAns .xmore").click()  # slides only when somebody wants them
    assert "a skąd ten numer?" in sent.value.post_data and "slide lines" in sent.value.post_data
    expect(page.locator("#explain")).to_be_hidden()


def test_slides_grow_when_the_words_ask_for_slides(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    lesson(page)
    page.locator("#q").fill("jak to działa po restarcie? pokaż na slajdach")
    with page.expect_request("**/api/generate") as sent:
        page.locator("#q").press("Enter")
    assert "slide lines" in sent.value.post_data
    expect(page.locator("#explain")).to_be_hidden()


def test_writing_after_marking_a_word_asks_about_it(apps, visit):
    """The letters used to be shortcuts: "e" made new slides and "d" opened the days, while somebody was typing a question."""
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    lesson(page)
    mark = lambda: page.locator("#pts li").first.evaluate("e => { const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }")
    for words in ("efekt jaki?", "dlaczego tak?", "skąd to?"):
        mark()
        expect(page.locator("#fq")).to_be_visible()
        page.keyboard.type(words, delay=30)
        expect(page.locator("#fq")).to_have_value(words)
        page.keyboard.press("Enter")
        expect(page.locator("#exAns .xq").last).to_have_text(words)
        page.keyboard.press("Escape")
        expect(page.locator("#explain")).to_be_hidden()
    mark()
    expect(page.locator("#fq")).to_be_visible()
    with page.expect_request("**/api/generate") as sent:
        page.keyboard.press("e")  # alone it is still the shortcut
    assert "slide lines" in sent.value.post_data


def test_the_project_that_opens_first_is_picked_on_the_page(apps, visit):
    other = apps.home.parent / "code" / "library"
    write(other, {"books.py": "class Shelf:\n    def lend(self, title):\n        return Loan(title)\n\n\nclass Loan:\n    def __init__(self, title):\n        self.title = title\n"})
    page = visit(apps.archlens + "/", 1440, 900)
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    page.locator("#project").select_option("")
    page.locator("#projectPath").fill(str(other))
    page.locator("#projectPath").press("Enter")
    expect(page.get_by_text("W tym folderze nie ma repozytorium gita")).to_be_visible()  # it says why it does not open
    git(other, "init", "-q", "-b", "main"); git(other, "add", "."); git(other, "commit", "-qm", "The library")
    page.locator("#project").select_option("")
    page.locator("#projectPath").fill(str(other))
    page.locator("#projectPath").press("Enter")
    expect(page.locator("#world")).to_contain_text("Shelf", timeout=15000)
    first = page.locator("#projectFirst")
    expect(first).to_have_attribute("aria-checked", "false")
    first.click()
    expect(first).to_have_attribute("aria-checked", "true")
    try:
        page.goto(apps.archlens + "/")  # the address without a project
        expect(page.locator("#world")).to_contain_text("Shelf", timeout=15000)
        page.locator("#project").select_option(label="webshop")  # another one can still be chosen
        expect(page.locator("#world")).to_contain_text("PaymentGateway", timeout=15000)
    finally:
        page.goto(apps.archlens + "/")
        page.locator("#projectFirst[aria-checked=true]").click()
        expect(page.locator("#projectFirst")).to_have_attribute("aria-checked", "false")


def test_a_page_from_elsewhere_is_turned_away(apps):
    for app in (apps.lector, apps.archlens):
        ask = urllib.request.Request(app + "/", headers={"Host": "evil.example"})
        with pytest.raises(urllib.error.HTTPError) as no:
            urllib.request.build_opener(urllib.request.ProxyHandler({})).open(ask, timeout=5)
        assert no.value.code == 403
