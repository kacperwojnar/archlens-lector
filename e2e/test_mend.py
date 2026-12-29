"""What somebody says about an explanation makes that very explanation better: one place of it or all of it, with a way back and without a new branch."""
import json
import re

import pytest
from conftest import asks
from playwright.sync_api import expect

LAST = "Popraw to w kodzie"


def cfg(**more) -> dict:
    return {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "aim": 1, "tell": "show", **more})}


def explained(apps, visit, wide=1440, high=900, **more):
    page = visit(apps.lector + "/", wide, high, storage=cfg(**more))
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and "SKETCH\n" not in r.post_data_json["prompt"] and asks(r.post_data_json["prompt"]) and page.asked.append(r.post_data_json["prompt"]))
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woCount")).to_have_text(re.compile(r"\d"), timeout=15000)
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=15000)  # all of it is written
    return page


def kept(page, key="talks") -> list:
    """The explanations as they were saved, the oldest first."""
    page.wait_for_timeout(250)
    doc = page.evaluate("key => JSON.parse(localStorage['lector.v1.' + key] || '[]')[0]", key)
    return sorted((n for n in doc["nodes"].values() if n.get("world") or n.get("slides")), key=lambda n: n["at"])


def heads(page) -> list:
    return [c["lv"][c["base"]]["h"] for c in kept(page)[0]["world"]["stage"]["cards"]]


def say(page, words, choose="", pressed=""):
    page.locator("#woQ").fill(words)
    if choose:
        page.locator("#woAim").get_by_role("button", name=choose).click()
    if pressed or choose:
        expect(page.locator("#woAim [aria-pressed=true]")).to_have_text(pressed or choose)
    page.locator("#woQ").press("Enter")


@pytest.mark.parametrize("wide,high", [(1440, 900), (390, 844)])
def test_a_remark_about_the_whole_makes_the_main_topic_again_without_a_branch(apps, visit, wide, high):
    page = explained(apps, visit, wide, high)
    was = heads(page)
    expect(page.locator("#woAim button")).to_have_text(["Zapytaj", "Popraw całość"])  # on the cover there is no single card
    box = page.locator("#woAim").bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= wide
    say(page, "za ogólnie, chodzi mi o numery zwrotów", pressed="Popraw całość")
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie, chodzi mi o numery zwrotów", timeout=15000)
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert len(page.asked) == 2 and "takes the place of the old one" in page.asked[1] and was[0] in page.asked[1]
    assert len(kept(page)) == 1 and heads(page) != was
    page.locator("#woAim").get_by_role("button", name="Poprzednia wersja").click()
    expect(page.locator("#woAim")).to_contain_text("Nowsza wersja")
    assert heads(page) == was
    page.locator("#woAim").get_by_role("button", name="Nowsza wersja").click()
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie")
    page.wait_for_timeout(500)
    page.reload()  # both versions are kept
    page.locator(".tk-stamp").last.click()
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie")
    page.locator("#woAim").get_by_role("button", name="Poprzednia wersja").click()
    assert heads(page) == was


def test_a_remark_about_one_card_changes_this_card_only(apps, visit):
    page = explained(apps, visit)
    was = heads(page)
    page.locator("#woNextB").click()
    say(page, "ten przykład jest niejasny, brakuje numeru", pressed="Popraw to miejsce")
    expect(page.locator("#woStage")).to_contain_text("Poprawione: ten przykład jest niejasny", timeout=15000)
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    now = heads(page)
    assert len(now) == len(was) and [i for i in range(len(was)) if now[i] != was[i]] == [0]
    assert "takes the place of the old one" in page.asked[-1] and "They stand on card 1" in page.asked[-1]
    page.locator("#woAim").get_by_role("button", name="Poprzednia wersja").click()
    assert heads(page) == was
    expect(page.locator("#woStage")).to_contain_text(was[0])  # still at the same card


def test_a_question_is_still_a_question_and_a_click_decides(apps, visit):
    page = explained(apps, visit)
    page.locator("#woNextB").click()
    page.locator("#woQ").fill("czemu bank płaci dwa razy?")
    expect(page.locator("#woAim [aria-pressed=true]")).to_have_text("Zapytaj")
    page.locator("#woAim").get_by_role("button", name="Popraw to miejsce").click()
    expect(page.locator("#woAim [aria-pressed=true]")).to_have_text("Popraw to miejsce")
    expect(page.locator("#woQgo")).to_have_text("Popraw")
    page.locator("#woAim").get_by_role("button", name="Zapytaj").click()
    expect(page.locator("#woQgo")).to_have_text("Dopytaj")
    was = heads(page)
    page.locator("#woQ").press("Enter")
    page.wait_for_timeout(1500)
    assert heads(page) == was and "<<<REMARK" not in "".join(page.asked)


def test_a_scene_and_the_whole_story_are_put_right_too(apps, visit):
    page = explained(apps, visit, tell="world")
    was = [s["title"] for s in kept(page)[0]["slides"]]
    page.locator("#woSeg button").nth(1).click()
    say(page, "ta scena jest niejasna", choose="Popraw to miejsce")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    now = [s["title"] for s in kept(page)[0]["slides"]]
    assert now[0].startswith("Poprawione:") and now[1:] == was[1:] and "Your whole output now is ONE line" in page.asked[-1]
    say(page, "to jest o niczym, za dużo bajdurzenia", pressed="Popraw całość")
    expect(page.locator("#woStage")).to_contain_text("Poprawione: to jest o niczym", timeout=15000)
    assert len(kept(page)) == 1 and "This already has its place" in page.asked[-1] and "ta scena jest niejasna" in page.asked[-1]  # what was said before still holds


def test_one_thing_on_a_list_is_put_right(apps, visit):
    page = explained(apps, visit, tell="all")
    page.locator("#woStage .ev-i").first.wait_for()
    was = [x["does"] for x in kept(page)[0]["world"]["every"]["items"]]
    say(page, "opis jest niejasny", choose="Popraw to miejsce")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    now = [x["does"] for x in kept(page)[0]["world"]["every"]["items"]]
    assert len(now) == len(was) and sum(a != b for a, b in zip(now, was)) == 1


def test_slides_are_put_right_one_by_one_and_all_together(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and "SKETCH\n" not in r.post_data_json["prompt"] and asks(r.post_data_json["prompt"]) and page.asked.append(r.post_data_json["prompt"]))
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkSlidesB").click()
    expect(page.locator("#slAim")).to_be_visible(timeout=15000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    titles = lambda: [s["title"] for s in kept(page, "trees")[0]["slides"]]
    was = titles()
    page.locator("#q").fill("tu brakuje kwoty")
    page.locator("#slAim").get_by_role("button", name="Popraw to miejsce").click()
    page.locator("#q").press("Enter")
    expect(page.locator("#slAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    now = titles()
    assert len(now) == len(was) and sum(a != b for a, b in zip(now, was)) == 1 and "Poprawione: tu brakuje kwoty" in now
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    page.locator("#q").fill("całość jest za ogólna, chodzi mi o pieniądze")
    expect(page.locator("#slAim [aria-pressed=true]")).to_have_text("Popraw całość")
    page.locator("#q").press("Enter")
    expect(page.locator("#st")).to_contain_text("Poprawione: całość jest za ogólna", timeout=15000)
    expect(page.locator("#count")).to_have_text(re.compile(r"(z|/) 3$"), timeout=15000)
    expect(page.locator("#slAim")).to_contain_text("Poprzednia wersja")
    assert "tu brakuje kwoty" in page.asked[-1] and len(kept(page, "trees")) == 1
    page.locator("#slAim").get_by_role("button", name="Poprzednia wersja").click()
    assert titles() == now


def test_what_grew_from_the_old_base_waits_to_be_refreshed(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("po co jest interfejs w C#")
    page.locator("#nwGo").click()
    expect(page.locator("#woCount")).to_have_text(re.compile(r"\d"), timeout=15000)
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=15000)
    base = kept(page)[0]["id"]
    page.evaluate("id => woExplain({ q: 'Kiedy to się nie opłaca?', parent: id, turn: null, tell: 'show', lean: '' })", base)
    expect(page.locator("#woPlace")).to_contain_text("Kiedy to się nie opłaca")
    expect(page.locator("#woSeg button").first).to_be_visible(timeout=15000)
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=15000)
    child = kept(page)[1]["id"]
    page.evaluate("id => woOpen(id)", base)
    say(page, "nie o to mi chodzi, pokaż prawdziwe narzędzia", pressed="Popraw całość")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    page.locator("#woTreeB").click()
    expect(page.locator("#woTree .mi-n").filter(has_text="do odświeżenia")).to_have_count(1)
    page.evaluate("id => woOpen(id)", child)
    page.locator("#woNext").get_by_role("button", name="Odśwież").click()
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    page.locator("#woTreeB").click()
    expect(page.locator("#woTree .mi-n").filter(has_text="do odświeżenia")).to_have_count(0)


SIX = "z 6 elementów, które opisałeś jako całość, opisz w slajdach każdy z osobna"
NAMES = [f"Element {n}" for n in range(1, 7)]


def ends(prompt) -> str:
    """What the model reads last."""
    return prompt.split("BEFORE YOU WRITE, ONCE MORE WHAT COUNTS MOST.")[1]


def test_what_was_told_as_a_whole_is_told_one_by_one(apps, visit):
    page = explained(apps, visit)
    was = heads(page)
    page.locator("#woNextB").click()
    say(page, SIX, pressed="Popraw całość")  # nobody has to press anything: it is a remark, and one about all of it
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert heads(page) == [f"{x} robi swoje" for x in NAMES] and len(kept(page)) == 1
    asked = page.asked[-1]
    assert "Then 6 to 8 cards" in asked and SIX in ends(asked) and "6 things are 6 cards" in ends(asked) and f'They had "{was[0]}" on the screen' in asked
    say(page, "za ogólnie, brakuje numerów", choose="Popraw całość")  # what was taken apart stays apart
    for _ in range(40):  # it comes when the remark has been understood
        if page.asked[-1] is not asked:
            break
        page.wait_for_timeout(250)
    assert "Then 6 or 7 cards" in page.asked[-1] and "za ogólnie, brakuje numerów" in ends(page.asked[-1])


@pytest.mark.parametrize("words, read", [
    ("opisz każdy z 6 elementów osobno", "Popraw całość"), ("każdy consumer na osobnej karcie", "Popraw całość"), ("consumery opisałeś jako całość, opisz każdy osobno", "Popraw całość"),
    ("miałeś lepiej rozpisać te 6 elementów, a nadal skupiasz się na całości", "Popraw całość"), ("rozwiń ten wątek", "Zapytaj"),
    ("opisz każdy consumer osobno", "Zapytaj"), ("opisz te trzy opcje po kolei", "Zapytaj"), ("opisz każdy endpoint", "Zapytaj")])
def test_a_question_about_all_of_a_kind_still_gets_the_list(apps, visit, words, read):
    page = explained(apps, visit)
    page.locator("#woQ").fill(words)
    expect(page.locator("#woAim [aria-pressed=true]")).to_have_text(read)


def test_one_card_becomes_a_card_for_each_thing(apps, visit):
    page = explained(apps, visit)
    was = heads(page)
    page.locator("#woNextB").click()
    say(page, SIX, choose="Popraw to miejsce")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert heads(page) == [f"{x} robi swoje" for x in NAMES] + was[1:]
    assert "Write 6 cards, one for each thing." in page.asked[-1] and "Write ONE card" not in page.asked[-1]
    page.locator("#woAim").get_by_role("button", name="Poprzednia wersja").click()
    assert heads(page) == was


@pytest.mark.parametrize("choose", ["", "Popraw to miejsce", "Zapytaj"])
def test_slides_tell_each_thing_on_its_own_slide(apps, visit, choose):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkSlidesB").click()
    expect(page.locator("#slAim")).to_be_visible(timeout=15000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    titles = lambda: [s["title"] for s in kept(page, "trees")[0]["slides"]]
    was = titles()
    at = next(i for i, x in enumerate(was) if x in page.locator("#st").inner_text())  # the slide on the screen
    page.locator("#q").fill(SIX)
    if choose:
        page.locator("#slAim").get_by_role("button", name=choose).click()
    expect(page.locator("#slAim [aria-pressed=true]")).to_have_text(choose or "Popraw całość")
    page.locator("#q").press("Enter")
    if choose == "Zapytaj":  # a question stays a question, and still gets as many slides as there are things
        page.wait_for_timeout(1500)
        assert "Then exactly 6 slide lines" in page.asked[-1] and titles() == was
        return
    expect(page.locator("#slAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert titles() == (NAMES if not choose else was[:at] + NAMES + was[at + 1:])
    assert "exactly one new slide" not in page.asked[-1]
    if not choose:
        assert "Slides: 6 for the 6 things" in page.asked[-1] and SIX in ends(page.asked[-1])


def test_one_place_becomes_several_when_only_the_model_sees_that_it_is_about_several(apps, visit):
    """No list of words knows every way to say it. What decides then is what comes back, and it is taken whole."""
    words = "o bramce, numerach i kwicie jest po jednym słowie"
    page = explained(apps, visit)
    was = heads(page)
    page.locator("#woNextB").click()
    say(page, words, choose="Popraw to miejsce")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert heads(page) == [f"{x} robi swoje" for x in NAMES[:3]] + was[1:]
    assert "or one for each thing when the remark is about several" in page.asked[-1]
    page.locator("#woSlidesB").click()
    expect(page.locator("#slAim")).to_be_visible(timeout=15000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    titles = lambda: [s["title"] for s in kept(page, "trees")[0]["slides"]]
    was = titles()
    at = next(i for i, x in enumerate(was) if x in page.locator("#st").inner_text())
    page.locator("#q").fill(words)
    page.locator("#slAim").get_by_role("button", name="Popraw to miejsce").click()
    page.locator("#q").press("Enter")
    expect(page.locator("#slAim")).to_contain_text("Poprzednia wersja", timeout=15000)
    assert titles() == was[:at] + NAMES[:3] + was[at + 1:]


def test_a_short_answer_opens_slides_with_each_thing_by_itself(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg(tell="aim"))
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json["prompt"]))
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator(".sx-h")).to_contain_text("Bramka pamięta numer", timeout=15000)
    page.locator(".sx-ask textarea").fill(SIX)
    page.locator(".sx-ask textarea").press("Enter")
    expect(page.locator("#slAim")).to_be_visible(timeout=20000)
    made = next(p for p in page.asked if "into slides with a narrator" in p)
    assert "Slides: exactly 8." in made and "Bramka pamięta numer" in made.split("<<<TOLD")[1] and "6 things are 6 slides" in ends(made)


def test_a_list_on_one_page_becomes_slides_when_they_ask_for_slides(apps, visit):
    page = explained(apps, visit, tell="all")
    page.locator("#woStage .ev-i").first.wait_for()
    say(page, SIX, pressed="Popraw całość")
    expect(page.locator("#slAim")).to_be_visible(timeout=20000)
    made = next(p for p in page.asked if "into slides with a narrator" in p)
    assert "Slides: exactly 8." in made and "<<<TOLD" in made
