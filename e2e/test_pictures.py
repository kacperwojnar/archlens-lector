"""Every explanation carries a large picture right under its headline: the short answer, the lesson, the deck, the World, one after another."""
import json

import pytest
from playwright.sync_api import expect

SIZES = pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])


def new(apps, visit, wide=1440, high=900, **cfg):
    page = visit(apps.lector + "/", wide, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, **cfg})})
    expect(page.locator("#tkTurns").first).not_to_be_empty()
    page.keyboard.press("n")
    page.locator("#nwIn").fill("Latawiec")
    page.sketches = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and "SKETCH" in r.post_data and page.sketches.append(1))
    return page


def seen(page, plate, words, least=150):
    """It is there, it is large, it stays inside the page, and the data of it is never read as text."""
    svg = plate.locator("svg.plate-svg").first
    expect(svg).to_be_visible()
    expect(svg).to_contain_text(words)
    box = svg.bounding_box()
    assert box["height"] > least and box["x"] >= 0 and box["x"] + box["width"] <= page.viewport_size["width"] + 1
    assert '"pic"' not in page.locator("body").inner_text() and '"kind"' not in page.locator("body").inner_text()
    return box


@SIZES
def test_a_short_answer_has_its_picture_between_the_headline_and_the_text(apps, visit, wide, high):
    page = new(apps, visit, wide, high)
    page.locator("#nwGo").click()
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator("h3")).to_have_text("Latawiec wybiera trasę w 2 minuty zamiast 40.")
    box = seen(page, shot.locator(".sx-plate"), "z Latawcem")
    assert shot.locator("h3").bounding_box()["y"] < box["y"] < shot.locator(".sx-say").bounding_box()["y"]
    assert not page.sketches  # the picture came with the answer, nobody is asked for another one
    page.wait_for_timeout(400)
    page.reload()
    page.locator("#tkTurns .sx").get_by_role("button", name="Latawiec wybiera trasę").click()  # after a reload it is closed to its headline
    seen(page, page.locator("#tkTurns .sx .sx-plate"), "z Latawcem")


@SIZES
def test_every_chapter_of_a_lesson_has_its_picture(apps, visit, wide, high):
    page = new(apps, visit, wide, high)
    page.locator("#nwLesson").click()
    stage = page.locator("#woStage")
    expect(stage.locator(".dk-toc li")).to_have_count(4)
    expect(stage.locator(".dk-toc button.pic")).to_have_count(3)  # and the first page shows them small beside the headlines
    stage.get_by_role("button", name="Zacznij lekcję").click()
    for headline, words in (("Historia, na której się uczymy", "zlecenie"), ("Dyspozytor traci 40 minut na trasę", "40 min"), ("Latawiec liczy trasę w 2 minuty", "adres")):
        expect(stage.locator("h2")).to_have_text(headline)
        box = seen(page, stage.locator(".dk-plate"), words)
        assert stage.locator("h2").bounding_box()["y"] < box["y"] < stage.locator(".dk-say").bounding_box()["y"]
        page.keyboard.press("ArrowRight")
    assert not page.sketches


@SIZES
def test_a_deck_shows_the_picture_and_the_people_of_a_talk(apps, visit, wide, high):
    page = new(apps, visit, wide, high)
    page.locator("#nwGo").click()
    page.locator(".sx-wide").click()
    stage = page.locator("#woStage")
    expect(stage.locator(".dk-toc li")).to_have_count(2)
    page.keyboard.press("ArrowRight")
    expect(stage.locator("h2")).to_have_text("Zlecenie 77 idzie najkrótszą drogą")
    seen(page, stage.locator(".dk-plate"), "nr 77")
    page.keyboard.press("ArrowRight")
    expect(stage.locator(".df-who .fg")).to_have_count(2)
    page.locator("#woWorldB").click()
    stage.locator("button.btn").first.click()
    page.locator("#woNextB").click()
    expect(stage.locator("h2").last).to_have_text("Listonosz bierze list")
    seen(page, stage.locator(".wo-sc.plated").last.locator(".wo-play"), "zlecenie")
    assert not page.sketches
    page.locator("#woAllB").click()
    stage.locator("button.btn").first.click()
    expect(stage.locator(".ev-i .ev-f")).to_have_count(2)
    seen(page, stage.locator(".ev-plate"), "zlecenie")


def test_who_wants_text_only_gets_no_picture(apps, visit):
    page = new(apps, visit, answer="text", draw=False)
    asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and asked.append(json.loads(r.post_data)["prompt"]))
    page.locator("#nwGo").click()
    expect(page.locator("#tkTurns .sx .sx-say")).to_contain_text("korki co minutę")
    assert "THE PICTURE" not in asked[0]
    expect(page.locator("#tkTurns .sx-plate svg")).to_have_count(0)
