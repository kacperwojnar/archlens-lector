"""Slides with a voice from every place: one click there, the same place on the way back, a branch in the map, and nothing important left out in silence."""
import json
import re

import pytest
from playwright.sync_api import expect

from conftest import steps, transcript

LONG = "cccccccc-0000-4000-8000-000000000001"
CFG = {"lang": "pl", "sound": False}


@pytest.fixture(scope="module")
def long_talk(apps):
    """Two hundred messages, far too long for one prompt."""
    folder = apps.home.parent / "code" / "webshop"
    turns = [(f"Pytanie {n} o zwroty?", f"Odpowiedź {n}: bramka zapisuje numer {1000 + n}. " + "To jest dalszy ciąg opowieści o zwrotach. " * 14) for n in range(1, 101)]
    transcript(apps.projects, LONG, folder, 2, turns)
    yield LONG
    next(apps.projects.rglob(LONG + ".jsonl")).unlink()


def talk(apps, visit, title="", says="", wide=1440, high=900, **cfg):
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({**CFG, **cfg})})
    expect(page.locator("#tkTurns").first).not_to_be_empty()
    if title:
        page.locator("#tkList .tk-row").filter(has_text=title).first.click()
        expect(page.locator("#tkTurns")).to_contain_text(says)
    page.set_viewport_size({"width": wide, "height": high})
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    return page


def ready(page, count=None):
    """All slides are there, with a drawing and words. They turn by themselves, so the test stops them."""
    expect(page.locator("#st")).to_contain_text(re.compile(r"Slajd \d+: numer 1042"), timeout=15000)
    expect(page.locator("#lsFrom")).to_be_visible()
    if count:
        expect(page.locator("#count")).to_have_text(re.compile(rf"^\d+ (z|/) {count}$"), timeout=15000)
    stop = page.locator("#play[aria-label='Pauza']")
    if stop.count():
        stop.click()
    expect(page.locator("#vis svg.px").first).to_be_visible()
    expect(page.locator("#vis")).to_contain_text("refund 1042")  # the drawing of the model needs no network


def back(page):
    page.locator("#lsFrom").click()
    expect(page.locator("#st")).to_be_hidden()


def short(page, q="Skąd bramka wie?"):
    page.locator("#tkQ").fill(q)
    page.locator("#tkQ").press("Enter")
    shot = page.locator("#tkTurns .sx").last
    expect(shot.locator(".sx-end")).to_be_visible(timeout=15000)
    return shot


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_reply_of_the_agent_becomes_slides_and_the_way_leads_back_to_it(apps, visit, wide, high):
    page = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie", wide, high)
    page.locator("#tkTurns .tk-slides").nth(1).click()
    ready(page, 6)
    assert steps(page.asked) == ["plan", "slides"] and "PaymentGateway.refund" in page.asked[0]
    expect(page.locator("#slFrom")).to_contain_text("z wiadomości")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("document.querySelector('#q').offsetWidth > innerWidth * .45")  # a question has room to be typed
    back(page)
    expect(page.locator("#tkTurns")).to_contain_text("Zwrot idzie raz")  # it stands under the message
    page.locator("#tkTurns .tk-slides").nth(1).click()
    ready(page)
    assert steps(page.asked) == ["plan", "slides"]  # made once, opened again


def test_the_slides_are_a_branch_of_the_map(apps, visit):
    page = talk(apps, visit, "Czy kolejka", "latarnia")
    page.locator("#tkSlidesB").click()
    ready(page)
    back(page)
    page.locator("#tkTreeB").click()
    page.locator(".mi-n:visible", has_text="Zwrot idzie raz").first.click()
    ready(page)
    assert steps(page.asked) == ["plan", "slides"]


def test_slides_from_a_short_answer(apps, visit):
    page = talk(apps, visit, "Why does the sensor", "DS18B20")
    shot = short(page)
    head = shot.locator("h3").inner_text()
    shot.get_by_role("button", name="Slajdy").click()
    ready(page)
    made = [x for x in page.asked if "into slides with a narrator" in x]  # the answer may still have been asking for its picture
    assert steps(made) == ["plan", "slides"] and head in made[0] and head in made[1]  # they start from what has just been read
    back(page)
    expect(page.locator("#tkTurns .sx h3").last).to_be_visible()


@pytest.mark.parametrize("tell", ["show", "all", "world"])
def test_slides_from_the_big_explanations(apps, visit, tell):
    page = talk(apps, visit, "Compare SQLite", "InfluxDB", tell=tell)
    page.locator("#tkQ").fill(f"Wytłumacz dokładnie, jak to działa ({tell})")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woSlidesB")).to_be_visible(timeout=15000)
    expect(page.locator("#woStage .wo-sc").first).to_be_visible()
    page.locator("#woSlidesB").click()
    ready(page)
    back(page)
    expect(page.locator("#woStage .wo-sc").first).to_be_visible()


def test_a_question_that_asks_for_slides_gets_slides(apps, visit):
    page = talk(apps, visit, "How does the order", "OrderStore")
    page.locator("#tkQ").fill("pokaż mi to jako slajdy")
    page.locator("#tkQ").press("Enter")
    ready(page)
    assert "OrderService.place" in page.asked[0]


def test_slides_can_be_the_way_of_every_explanation(apps, visit):
    page = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie", tell="slides")
    page.locator("#tkQ").fill("Gdzie trzymać klucz po restarcie?")
    page.locator("#tkQ").press("Enter")
    ready(page)
    assert "Gdzie trzymać klucz po restarcie?" in page.asked[0]


def test_two_hundred_messages_are_read_in_parts_and_nothing_important_goes_missing(apps, visit, long_talk):
    page = talk(apps, visit, "Pytanie 1 o zwroty", "Odpowiedź 100")
    page.locator("#tkSlidesB").click()
    ready(page, 12)
    parts, last = page.asked[:-2], page.asked[-1]  # the plan of the slides stands between them
    assert len(parts) > 2 and all(sum(f"\n#{n} " in p for p in parts) for n in (1, 2, 100, 101, 199, 200))  # every message is read by somebody
    shown = []
    page.get_by_role("button", name="Slajd 1", exact=True).click()
    for i in range(12):
        shown += [int(n) for n in re.findall(r"\d+", page.locator("#slFrom button").first.inner_text())]
        if i < 11:
            page.keyboard.press("ArrowRight")
            expect(page.locator("#count")).to_have_text(re.compile(rf"{i + 2} (z|/) 12$"))
    assert min(shown) < 20 and max(shown) > 180 and any(80 < n < 120 for n in shown)
    page.get_by_role("button", name="Czego nie ma na slajdach").click()
    expect(page.locator("#slMenu")).to_contain_text("Restart serwera nie był sprawdzony")
    assert page.locator("#slMenu button").count() > 1  # the page adds what the author left out without a word
    page.locator("#slMenu button").nth(1).click()
    expect(page.locator("#tkTurns .sl-hit")).to_be_visible()


def test_agents_prepare_the_slides_and_can_be_stopped(apps, visit):
    page = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie", crew=True)
    held = []
    page.route("**/api/generate", lambda r: held.append(r))
    page.locator("#tkSlidesB").click()
    expect(page.locator("#slHow li")).to_have_count(2)
    expect(page.locator("#slHow")).to_contain_text("Agent sprawdza w kodzie")
    page.locator("#genBar button", has_text="Anuluj").click()
    expect(page.locator("#slHow")).to_be_hidden()
    page.unroute("**/api/generate")
    assert len(held) == 2 and not page.locator("#lsFrom").is_visible() or page.locator("#tkSlidesB").is_visible()


def test_agents_find_out_first_and_the_editor_decides(apps, visit):
    page = talk(apps, visit, "How does the order", "OrderStore", crew=True)
    page.locator("#tkSlidesB").click()
    ready(page)
    assert [any(x in p for p in page.asked) for x in ("write down what matters in it", "check it against the code", "You are the editor", "Pierwszy krok redaktora")] == [True] * 4
    page.get_by_role("button", name="Slajd 6", exact=True).click()
    page.get_by_role("button", name="Czego nie ma na slajdach").click()
    expect(page.locator("#slMenu")).to_contain_text("Zapach kawy")
    before = len(page.asked)
    page.keyboard.press("Escape")
    back(page)
    page.wait_for_timeout(500)
    page.reload()
    page.locator("#tkSlidesB").click()
    ready(page)
    assert len(page.asked) == before  # they are remembered as made by agents


def test_a_day_becomes_slides(apps, visit):
    page = talk(apps, visit)
    page.keyboard.press("d")
    page.get_by_role("button", name="Slajdy").first.click()
    ready(page)
    back(page)
    expect(page.locator(".dy-day").first).to_be_visible()


def test_a_day_with_a_very_long_conversation_becomes_slides(apps, visit, long_talk):
    """More than one prompt can hold: it is read in parts first, and nobody is told that it could not be read."""
    page = talk(apps, visit)
    page.keyboard.press("d")
    page.get_by_role("button", name="Slajdy").first.click()
    ready(page)
    assert sum("and write down what matters in it" in p for p in page.asked) > 1 and "Fakt 6 z tego dnia" in page.asked[-1]


def test_archlens_hands_its_short_answer_over(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    page.evaluate("Archlens.select([...Archlens.model.types].find(t => t.name === 'PaymentGateway').id)")
    page.locator("#askQ").fill("Skąd wiadomo, że zwrot już był?")
    page.locator("#askQ").press("Enter")
    head = page.locator("#say .sx h3, #say h3").last
    expect(head).to_be_visible(timeout=15000)
    with page.expect_response("**/api/outbox") as sent:
        page.locator("#say").get_by_text("Slajdy").last.click()
    body = sent.value.request.post_data_json
    assert body["focus"] == "Skąd wiadomo, że zwrot już był?" and head.inner_text() in body["material"]
    lector = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps(CFG)})  # the next page of Lector that opens begins the slides by itself
    expect(lector.locator("#lsTop")).to_be_visible()
    expect(lector.locator("#lsTop")).to_contain_text("PaymentGateway")
