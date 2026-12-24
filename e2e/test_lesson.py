"""A lesson from the beginning: where it can be asked for, how it is read, and the way back to what it grew from."""
import json

import pytest
from playwright.sync_api import expect

from test_shot import talk, told


def learn(page, where=None):
    (where or page.locator("#tkTurns .tk-a").last).get_by_role("button", name="Od podstaw", exact=True).click()
    stage = page.locator("#woStage")
    expect(stage.get_by_role("button", name="Zacznij lekcję")).to_be_visible()
    expect(stage.locator(".dk-toc li")).to_have_count(5)  # the story, three chapters and a question to see whether it is understood
    return stage


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_lesson_sets_up_its_example_and_keeps_it_at_hand(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    asked, drawn = told(page), told(page, sketches=True)
    stage = learn(page)
    assert len(asked) == 1 and "HOW YOU TEACH" in asked[0] and "PaymentGateway" in asked[0]
    expect(stage.locator("h1")).to_have_text("Każdy zwrot dostaje numer, żeby pieniądze wyszły tylko raz.")
    stage.get_by_role("button", name="Zacznij lekcję").click()
    expect(stage.locator("h2")).to_have_text("Historia, na której się uczymy")
    expect(stage.locator(".dk-say li")).to_have_count(3)
    expect(stage.locator(".dk-legend")).to_have_count(0)
    stage.locator(".dk-next").click()
    expect(stage.locator(".dk-part")).to_have_text("Rozdział 1 z 3")
    expect(stage.locator(".dk-say ol li")).to_have_count(3)
    expect(stage.locator(".dk-pic svg text")).to_have_count(3)
    assert len(drawn) == 1 and "sklep pyta o zwrot 1042, bank płaci" in drawn[0] and "Bank oddaje 250 zł" in drawn[0]
    legend = stage.locator(".dk-legend")
    expect(legend.locator("summary")).to_contain_text("1042 · PaymentGateway · bank")
    expect(legend.locator("dl")).to_be_hidden()
    legend.locator("summary").click()
    expect(legend.locator("dd").first).to_have_text("numer tego zwrotu")
    expect(legend).to_contain_text("Sklep z butami oddaje klientce 250 zł.")
    stage.locator(".dk-next").click()
    expect(stage.locator(".dk-legend dd").first).to_be_visible()  # who opens it has it open in every chapter
    expect(stage.locator("pre")).to_contain_text("if refund_id in self.done")
    expect(stage.locator(".dk-say td")).to_have_count(2)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("End")
    expect(stage.locator("h2")).to_have_text("Najpierw zapisz numer, potem płać.")
    expect(stage.locator(".dk-q")).to_have_count(2)


def test_a_lesson_is_a_branch_with_a_way_back(apps, visit):
    page = talk(apps, visit)
    learn(page)
    expect(page.locator("#woPlace")).to_contain_text("Główny temat")
    expect(page.locator("#woPlace")).to_contain_text("Zwrot tylko raz")
    page.locator("#woPlace").get_by_role("button", name="Główny temat").click()
    expect(page.locator("#woTree")).to_be_visible()
    expect(page.locator("#woTree")).to_contain_text("Zwrot tylko raz")
    page.locator("#woTree").get_by_text("Zwrot tylko raz").first.click()
    page.wait_for_timeout(300)
    page.reload()  # it is kept with its story, its chapters and its picture
    page.locator(".tk-stamp").last.click()
    stage = page.locator("#woStage")
    expect(stage.locator(".dk-toc li")).to_have_count(5)
    stage.locator(".dk-toc li button").nth(1).click()
    expect(stage.locator(".dk-legend summary")).to_contain_text("1042")
    expect(stage.locator(".dk-pic svg text")).to_have_count(3)


def test_a_chapter_can_be_said_simpler_and_the_whole_lesson_improved(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    stage = learn(page)
    stage.locator(".dk-toc li button").nth(2).click()
    stage.get_by_role("button", name="Prościej").click()
    expect(stage.locator("h2")).to_have_text("Jeszcze raz, mniejszymi krokami")
    expect(stage.locator(".dk-say")).to_contain_text("To dopisek do rozdziału")
    assert len(asked) == 2 and "on the same example, with the same names and values" in asked[1] and "Bramka zapamiętuje numer" in asked[1]
    page.keyboard.press("End")
    stage.get_by_role("button", name="Dopracuj lekcję").click()
    page.locator("#woQ").fill("wolniej na początku")
    page.locator("#woQ").press("Enter")
    expect(stage.locator(".dk-toc")).to_contain_text("Poprawione: wolniej na początku")
    assert len(asked) == 3 and "wolniej na początku" in asked[2] and "Druga prośba o 1042 trafia na zapisany numer" in asked[2]


def test_marked_words_an_answer_and_a_topic_can_be_learned_too(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.evaluate("""() => { const p = document.querySelector('#tkTurns .tk-a [data-ans] p'), r = document.createRange(); r.selectNodeContents(p); getSelection().removeAllRanges(); getSelection().addRange(r); }""")
    page.locator("#tkPopLearn").click()
    expect(page.locator("#woStage .dk-toc li")).to_have_count(5)
    assert len(asked) == 1 and "HOW YOU TEACH" in asked[0] and "what the marked words are about" in asked[0]
    page.locator("#woClose").click()
    page.locator("#tkQ").fill("dlaczego zwrot szedł dwa razy?")
    page.locator("#tkQ").press("Enter")
    shot = page.locator("#tkTurns .sx").last
    expect(shot.locator("h3")).to_be_visible()
    shot.locator(".sx-learn").click()
    expect(page.locator("#woStage .dk-toc li")).to_have_count(5)
    assert "HOW YOU TEACH" in asked[-1] and "dlaczego zwrot szedł dwa razy" in asked[-1]


def test_a_topic_without_a_conversation_is_a_lesson_with_one_click(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    asked = told(page)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("idempotencja")
    page.locator("#nwLesson").click()
    expect(page.locator("#woStage .dk-toc li")).to_have_count(5)
    assert len(asked) == 1 and "HOW YOU TEACH" in asked[0] and "has typed what it is" in asked[0]


def test_a_lesson_is_read_aloud_without_its_code_and_signs(apps, visit):
    page = talk(apps, visit)
    stage = learn(page)
    stage.locator(".dk-toc li button").nth(2).click()
    page.locator("#woPlay").click()
    expect(stage.locator("[data-say] span.on")).to_have_count(1)
    said = stage.locator("[data-say] span").all_inner_texts()
    assert said and not any("**" in s or "self.done.add" in s for s in said)
