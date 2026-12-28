"""Slides with a voice on the new page (lector/web, under /next): from every place, with the way back, the branches, the corrections and the questions. What test_slides.py
asks of the old page is asked of the new one here, with the same invented answers."""
import json
import re

import pytest
from playwright.sync_api import expect
from test_next_talks import shot
from test_slides import back, long_talk, ready, short  # noqa: F401 (long_talk is a fixture)

CFG = {"lang": "pl", "sound": False, "follow": False}


def talk(apps, visit, title="", says="", wide=1440, high=900, **cfg):
    page = visit(apps.lector + "/next", 1440, 900, storage={"lector.v1.cfg": json.dumps({**CFG, **cfg})})
    expect(page.locator("#tkTurns").first).not_to_be_empty()
    if title:
        page.locator("#tkList .tk-row").filter(has_text=title).first.click()
        expect(page.locator("#tkTurns")).to_contain_text(says)
    page.set_viewport_size({"width": wide, "height": high})
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    return page


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_reply_of_the_agent_becomes_slides_and_the_way_leads_back_to_it(apps, visit, wide, high):
    page = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie", wide, high)
    page.locator("#tkTurns .tk-slides").nth(1).click()
    ready(page, 6)
    assert len(page.asked) == 1 and "PaymentGateway.refund" in page.asked[0]
    expect(page.locator("#slFrom")).to_contain_text("z wiadomości")
    shot(page, f"next-slides-{wide}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("document.querySelector('#q').offsetWidth > innerWidth * .45")  # a question has room to be typed
    back(page)
    expect(page.locator("#tkTurns")).to_contain_text("Zwrot idzie raz")  # it stands under the message
    page.locator("#tkTurns .tk-slides").nth(1).click()
    ready(page)
    assert len(page.asked) == 1  # made once, opened again


def test_the_slides_are_a_branch_of_the_map(apps, visit):
    page = talk(apps, visit, "Czy kolejka", "latarnia")
    page.locator("#tkSlidesB").click()
    ready(page)
    back(page)
    page.locator("#tkTreeB").click()
    page.locator(".mi-n:visible", has_text="Zwrot idzie raz").first.click()
    ready(page)
    assert len(page.asked) == 1


def test_slides_from_a_short_answer(apps, visit):
    page = talk(apps, visit, "Why does the sensor", "DS18B20")
    answer = short(page)
    head = answer.locator("h3").inner_text()
    answer.get_by_role("button", name="Slajdy").click()
    ready(page)
    made = [x for x in page.asked if "into slides with a narrator" in x]
    assert len(made) == 1 and head in made[0]
    back(page)
    expect(page.locator("#tkTurns .sx h3").last).to_be_visible()


@pytest.mark.parametrize("tell", ["show", "all", "world"])
def test_slides_from_the_big_explanations(apps, visit, tell):
    page = talk(apps, visit, "Compare SQLite", "InfluxDB", tell=tell)
    page.locator("#tkQ").fill(f"Wytłumacz dokładnie, jak to działa ({tell})")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woSlidesB")).to_be_visible(timeout=15000)
    expect(page.locator("#woStage .wo-sc:not(.wait)").first).to_be_visible(timeout=15000)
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


def test_two_hundred_messages_are_read_in_parts_and_nothing_important_goes_missing(apps, visit, long_talk):  # noqa: F811
    page = talk(apps, visit, "Pytanie 1 o zwroty", "Odpowiedź 100")
    page.locator("#tkSlidesB").click()
    ready(page, 12)
    parts, last = page.asked[:-1], page.asked[-1]
    assert len(parts) > 2 and all(sum(f"\n#{n} " in p for p in parts) for n in (1, 2, 100, 101, 199, 200))
    assert "FACTS" in last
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
    assert page.locator("#slMenu button").count() > 1
    page.locator("#slMenu button").nth(1).click()
    expect(page.locator("#tkTurns .tk-a, #tkTurns .tk-u").first).to_be_visible()


def test_agents_prepare_the_slides_and_can_be_stopped(apps, visit):
    page = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie", crew=True)
    held = []
    page.route("**/api/generate", lambda r: held.append(r))
    page.locator("#tkSlidesB").click()
    expect(page.locator("#slHow li")).to_have_count(2)
    expect(page.locator("#slHow")).to_contain_text("Agent sprawdza w kodzie")
    page.locator("#genBar button", has_text="Anuluj").click()
    expect(page.locator("#slHow")).to_be_hidden()
    expect(page.locator("#tkSlidesB")).to_be_visible()
    page.unroute("**/api/generate")
    assert len(held) == 2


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


def test_the_old_page_opens_what_the_new_one_has_made_and_the_model_was_asked_the_same(apps, visit):
    new = talk(apps, visit, "Dlaczego zwrot", "Popraw to w kodzie")
    new.locator("#tkTurns .tk-slides").nth(0).click()
    ready(new, 6)
    new.wait_for_timeout(600)
    kept = new.evaluate("[localStorage['lector.v1.trees'], localStorage['lector.v1.talks']]")
    old = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps(CFG), "lector.v1.trees": kept[0], "lector.v1.talks": kept[1]})
    asked = []
    old.on("request", lambda r: r.url.endswith("/api/generate") and asked.append(r.post_data_json["prompt"]))
    old.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(old.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    old.locator("#tkTurns .tk-slides").nth(0).click()
    ready(old, 6)
    assert not asked  # it is the same lesson
    old.locator("#lsMore").click()
    old.get_by_role("button", name="Przygotuj slajdy jeszcze raz").click()
    old.wait_for_timeout(1500)
    assert asked == new.asked  # to the letter


LESSON = "Czym jest idempotencja?"


def lesson(apps, visit, wide=1440, high=900, **cfg):
    """A lesson about a topic, which stands alone."""
    page = visit(apps.lector + "/next", wide, high, storage={"lector.v1.cfg": json.dumps({**CFG, "before": False, **cfg})})
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    page.keyboard.press("n")
    page.locator("#nwIn").fill(LESSON)
    page.locator("#nwSlides").click()
    expect(page.locator("#st")).to_contain_text("Slajd", timeout=15000)
    expect(page.locator("#line i")).to_have_count(0, timeout=15000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    return page
