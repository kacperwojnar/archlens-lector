"""The two other ways of telling: an imagined place, and all of them one after another. How they are shown, what the model is told, and what lies in the tree."""
import json
import re

import pytest
from playwright.sync_api import expect
from conftest import in_order
from test_modes import FOUND
from test_explain import settled, talk, told, trees
from test_talks import shot


def explain(page, name="Wytłumacz to"):
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name=name).click()


def world(apps, visit, **more):
    page = talk(apps, visit, **{"tell": "world", **more})
    page.asked = told(page)
    explain(page)
    expect(page.locator("#woStage h1")).to_contain_text("bramka nie poznawała żądania")
    return page


def whole(page):
    """The story is there to its end."""
    expect(page.locator("#woSeg button")).to_have_count(4)


def listed(apps, visit, question="wytłumacz mi wszystkich 10 consumerów", found=FOUND, **more):
    page = talk(apps, visit, **more)
    page.asked = told(page)
    page.route("**/api/every?*", lambda route: route.fulfill(json=found))
    page.locator("#tkQ").fill(question)
    page.locator("#tkQ").press("Enter")
    return page


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_the_imagined_place(apps, visit, width, high):
    """The answer, who stands for whom, the covered turn, the swap to the real names and the whole way at the end."""
    page = world(apps, visit, width=width, high=high)
    stage = page.locator("#woStage")
    whole(page)
    expect(stage).to_contain_text("Garderoba przed premierą")
    expect(stage).to_contain_text("Dlaczego bramka zwracała pieniądze dwa razy?")
    expect(stage.locator(".wo-troupe .wo-act")).to_have_count(2)
    shot(page, f"world-{width}")
    page.locator(".wo-on").click()
    expect(stage.locator("h2")).to_have_text("Kwit przychodzi pierwszy raz")
    page.wait_for_timeout(300)
    shot(page, f"scene-{width}")
    page.locator(".wo-on").click()
    expect(stage.locator("button.wo-veil")).to_have_count(1)  # the turn is covered until it is told
    stage.locator("button.wo-veil").click()
    expect(stage.locator("h2")).to_have_text("Ten sam kwit wraca")
    expect(stage.locator(".wo-real")).to_contain_text("self.done")
    page.keyboard.press("r")
    expect(stage.locator("h2")).to_have_text("Powtórka")
    page.keyboard.press("r")
    expect(stage.locator("h2")).to_have_text("Ten sam kwit wraca")
    page.locator(".wo-on").click()
    expect(stage.locator(".wo-stop")).to_have_count(2)
    expect(stage).to_contain_text("Prawdziwa bramka nie pamięta twarzy.")
    page.wait_for_timeout(300)
    shot(page, f"way-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_going_on_never_skips_the_answer_of_the_riddle(apps, visit):
    page = world(apps, visit)
    stage = page.locator("#woStage")
    whole(page)
    page.locator(".wo-on").click()
    page.locator(".wo-on").click()
    expect(stage.locator("button.wo-veil")).to_have_count(1)
    page.locator(".wo-on").click()  # once: what was covered
    expect(stage.locator("h2")).to_have_text("Ten sam kwit wraca")
    expect(stage.locator("button.wo-veil")).to_have_count(0)
    page.locator(".wo-on").click()  # twice: on to the end
    expect(stage.locator(".wo-stop")).to_have_count(2)


def test_a_story_tells_itself_and_can_be_stopped(apps, visit):
    page = world(apps, visit, rate=1.5)
    whole(page)
    expect(page.locator("#woPlay")).to_have_attribute("aria-label", "Pauza")
    expect(page.locator("#woStage [data-say] > .on")).to_have_count(1)
    expect(page.locator("#woStage h2")).to_have_text("Kwit przychodzi pierwszy raz", timeout=30000)
    page.locator("#woPlay").click()
    expect(page.locator("#woPlay")).to_have_attribute("aria-label", "Odtwórz")
    expect(page.locator("#woStage .wo-say.all")).to_have_count(1)


def test_a_place_picked_for_one_matter_is_not_forced_on_another(apps, visit):
    page = world(apps, visit)
    whole(page)
    page.locator("#woNext").get_by_text("Co po restarcie?").click()
    page.wait_for_timeout(1200)
    asked = [a["prompt"] for a in page.asked if "taken to an imagined place" in a["prompt"]]
    assert len(asked) == 2 and "garderobiana = PaymentGateway" in asked[1] and "leave: take a new place" in asked[1]


def test_all_three_ways_live_in_one_explanation_and_are_kept(apps, visit):
    page = world(apps, visit)
    stage = page.locator("#woStage")
    whole(page)
    page.locator("#woShowB").click()
    asked = len(page.asked)
    expect(stage).to_contain_text("Działającego modelu tego wyjaśnienia jeszcze nie ma.")
    stage.get_by_role("button", name="Zbuduj działający model").click()  # it is made only when somebody asks for it
    expect(stage.locator(".dk-toc li").first).to_be_visible()
    settled(page)
    assert len(page.asked) > asked
    page.locator("#woWorldB").click()
    expect(stage).to_contain_text("Garderoba przed premierą")
    whole(page)
    settled(page)
    nodes = [n for n in trees(page)[0]["nodes"].values() if n.get("world")]
    assert len(nodes) == 1 and nodes[0]["world"]["place"] == "Garderoba przed premierą" and nodes[0]["alts"]["show"]["world"]["stage"]["cards"]
    asked = len(page.asked)
    page.reload()
    page.locator(".tk-stamp").last.click()
    whole(page)
    page.locator("#woShowB").click()
    expect(stage.locator(".ds-cover, .ds-card, .ds-end").first).to_be_visible()
    page.wait_for_timeout(300)
    assert len(page.asked) == asked  # nothing is written twice


def test_a_way_that_is_being_made_does_not_take_the_open_one_away(apps, visit):
    page = world(apps, visit)
    whole(page)
    page.locator("#woShowB").click()
    page.locator("#woStage").get_by_role("button", name="Zbuduj działający model").click()
    page.locator("#woWorldB").click()
    expect(page.locator("#woStage h1")).to_contain_text("bramka nie poznawała żądania")
    expect(page.locator("#toast")).to_contain_text("Wyjaśnienie gotowe")
    whole(page)
    page.locator("#woShowB").click()
    expect(page.locator("#woStage .dk-toc li").first).to_be_visible()


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_a_question_about_all_of_them_gets_every_one(apps, visit, width, high):
    page = listed(apps, visit, width=width, high=high)
    stage = page.locator("#woStage")
    expect(stage.locator(".ev-i")).to_have_count(10)
    expect(stage.locator(".ev-does").last).to_have_text("Zapisuje zmianę numer 10.")
    expect(page.locator("#woAllB")).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".wo-ctl")).to_have_count(0)  # one page to read, nothing to click through
    first = stage.locator(".ev-i").first
    for text in ("Step1Consumer", "Step1Consumer.cs:6", "ParcelSent", "Parcels · ParcelsController.Send", "MoneyMoved", "zapis numer 1", "Powtórka zapisze to drugi raz."):
        expect(first).to_contain_text(text)
    expect(stage.locator(".ev-i").nth(4)).to_contain_text("nikt w tym kodzie tego nie odbiera")
    expect(stage.locator(".ev-s")).to_have_count(2)
    expect(stage.locator(".ev-end")).to_contain_text("Dwa z nich czekają na tę samą wiadomość.")
    shot(page, f"each-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for tab in page.locator("#woFaces button:visible").all():  # the open one has its name, the others a sign on a phone
        assert tab.bounding_box()["width"] >= 30
    stage.locator(".ev-i").nth(6).hover()
    expect(stage.locator(".ev-i").nth(6)).to_have_class("ev-i on")
    expect(stage.locator(".ev-s.on")).to_have_text(re.compile("Payments"))
    settled(page)
    node = next(n for n in trees(page)[0]["nodes"].values() if n.get("world"))
    assert len(node["world"]["every"]["items"]) == 10 and node["kind"] == "question"


def test_options_are_compared_by_their_own_measures(apps, visit):
    """What is no part of a program receives and sends nothing: it has what it costs and what it gives, the same for each."""
    page = listed(apps, visit, "opisz te trzy opcje po kolei", {"items": []})
    things = page.locator("#woStage .ev-i")
    expect(things).to_have_count(3)
    for i in range(3):
        expect(things.nth(i).locator("dt")).to_have_text(["Koszt", "Po restarcie"])
    expect(things.nth(1).locator("dd")).to_have_text(["1 dzień pracy", "numery zostają"])
    expect(page.locator("#woStage")).not_to_contain_text("Wysyła")


def test_a_scene_is_drawn_and_its_moving_picture_stays_one_click_away(apps, visit):
    page = talk(apps, visit, tell="world")
    drawn = told(page, sketches=True)
    explain(page)
    whole(page)
    page.keyboard.press("ArrowRight")
    pic = page.locator("#woStage .wo-pic").last
    expect(pic.locator(".wd svg text").first).to_be_visible()
    assert drawn and all("Garderoba przed premierą" in x["prompt"] and "stands for" in x["prompt"] for x in drawn)
    expect(pic.locator(".wo-play")).to_be_hidden()
    pic.get_by_role("button", name="Ruchomy obrazek").click()
    expect(pic.locator(".wo-play")).to_be_visible()
    expect(pic.locator(".wd")).to_be_hidden()
    pic.get_by_role("button", name="Rysunek").click()
    expect(pic.locator(".wd svg")).to_be_visible()
    settled(page)
    page.reload()
    page.locator(".tk-stamp").last.click()  # it is kept with the scene, nobody is asked again
    page.locator("#woSeg button").nth(1).click()
    expect(page.locator("#woStage .wo-pic").last.locator(".wd svg")).to_be_visible()


def test_a_scene_keeps_only_its_moving_picture_when_drawings_are_off(apps, visit):
    page = world(apps, visit, draw=False)
    whole(page)
    page.keyboard.press("ArrowRight")
    pic = page.locator("#woStage .wo-pic").last
    expect(pic.locator(".wo-play")).to_be_visible()
    expect(pic.locator(".wd-alt, .wd")).to_have_count(0)


def test_what_a_model_wrote_is_never_run(apps, visit):
    bad = '<img src=x onerror="window.hurt=1">'
    found = json.loads(json.dumps(FOUND).replace("ParcelSent", bad.replace('"', "'")))
    page = listed(apps, visit, found=found)
    expect(page.locator("#woStage .ev-i")).to_have_count(10)
    expect(page.locator("#woStage .ev-i").first).to_contain_text("<img src=x")
    assert page.locator("#woStage img").count() == 0 and page.evaluate("window.hurt") is None


def told_and_kept(page, mark):
    """What the model was told in this way, and the thoughts that lie in the tree."""
    settled(page)
    return [(a["prompt"], a.get("web"), a.get("tier"), a.get("look")) for a in page.asked if mark in a["prompt"]], [n for n in trees(page)[0]["nodes"].values() if n.get("world")]


def test_what_the_model_is_told_about_a_place_and_what_is_kept_of_it(apps, visit):
    page = talk(apps, visit, tell="world", worlds=["opera", "stary zamek"])
    page.asked = told(page)
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(4)
    page.locator("#woNext").get_by_text("Co po restarcie?").click()
    page.wait_for_timeout(900)
    settled(page)
    page.locator("#woQ").fill("to za trudne, napisz to prościej")
    page.locator("#woAim").get_by_role("button", name="Popraw całość").click()
    page.locator("#woQgo").click()
    page.wait_for_timeout(900)
    said, kept = told_and_kept(page, "taken to an imagined place")
    first, deeper, easier = (p for p, *_ in said)
    assert in_order(first, "taken to an imagined place", "CONVERSATION>>>", "EXPLAIN: message #6", "FOR WHOM THIS IS") == [] and "opera" in first and "stary zamek" in first
    assert in_order(deeper, "<<<WHOLE", "THE PERSON ASKS: Co po restarcie?", "<<<READ") == []
    assert in_order(easier, "THE PERSON ASKS: Co po restarcie?", "IT IS NOT WHAT THEY NEED", "<<<REMARK", "to za trudne, napisz to prościej", "<<<OLD") == []
    assert [(web, tier) for _, web, tier, _ in said] == [(None, "clear"), (True, "clear"), (True, "clear")]  # the message needs no search, a question may
    assert len(kept) == 2 and all({"kick", "pull", "gist", "place", "cast", "limit", "open", "todo"} <= set(n["world"]) for n in kept)
    assert kept[0]["world"]["place"] == "Garderoba przed premierą" and [c["r"] for c in kept[0]["world"]["cast"]] == ["PaymentGateway", "klucz idempotencji"]


@pytest.mark.parametrize("found", [FOUND, {"items": []}])
def test_what_the_model_is_told_about_all_of_them(apps, visit, found):
    page = talk(apps, visit)
    page.asked = told(page)
    page.route("**/api/every?*", lambda route: route.fulfill(json=found))
    page.locator("#tkQ").fill("wytłumacz mi wszystkich 10 consumerów")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .ev-does").last).not_to_have_text(re.compile("Czytam"))
    page.wait_for_timeout(600)
    said, kept = told_and_kept(page, "How to write:")
    every = kept[0]["world"]["every"]
    assert len(said) == 1 and said[0][1:] == (True, "standard", None) and len(kept) == 1 and every["count"] == len(every["items"]) and all(x["does"] for x in every["items"])
    if found["items"]:
        assert in_order(said[0][0], "understand ALL 10 of its consumers", "<<<LIST", "Step1Consumer", "Step10Consumer", "<<<CODE") == []
        assert every["code"] and every["items"][0]["path"] == "src/Parcels/Step1Consumer.cs" and every["items"][0]["from"][0]["m"] == "ParcelSent"
    else:  # nothing of that kind is in the code: the model names them out of the conversation
        assert in_order(said[0][0], "EVERY one of several things", "CONVERSATION>>>", "THE PERSON ASKS: wytłumacz mi wszystkich 10 consumerów") == [] and not every["code"]


def remark(page, words):
    page.locator("#woQ").fill(words)
    page.locator("#woAim").get_by_role("button", name="Popraw to miejsce").click()
    page.locator("#woQgo").click()
    expect(page.locator("#toast")).to_contain_text("Poprawione")
    settled(page)


def test_one_scene_is_put_right_and_the_others_stay(apps, visit):
    page = talk(apps, visit, tell="world")
    page.asked = told(page)
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(4)
    page.locator("#woSeg button").nth(1).click()
    expect(page.locator("#woStage h2")).to_have_text("Kwit przychodzi pierwszy raz")
    remark(page, "to za trudne, napisz to prościej")
    said, kept = told_and_kept(page, "ALL OF THIS IS WRITTEN ALREADY")
    assert len(said) == 1 and in_order(said[0][0], "EXPLAIN: message #6", "ALL OF THIS IS WRITTEN ALREADY", "<<<DONE", "<<<REMARK", "to za trudne, napisz to prościej") == []
    assert [x["title"] for x in kept[0]["slides"]] == ["Poprawione: to za trudne, napisz to prościej", "Ten sam kwit wraca"] and len(kept[0]["was"]) == 1
    assert kept[0]["notes"] == [{"t": "to za trudne, napisz to prościej", "p": "Kwit przychodzi pierwszy raz"}]


def test_one_thing_on_the_list_is_put_right_and_the_others_stay(apps, visit):
    page = talk(apps, visit)
    page.asked = told(page)
    page.route("**/api/every?*", lambda route: route.fulfill(json=FOUND))
    page.locator("#tkQ").fill("wytłumacz mi wszystkich 10 consumerów")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .ev-does").last).to_have_text("Zapisuje zmianę numer 10.")
    page.wait_for_timeout(500)
    remark(page, "Step3Consumer: to za mało, napisz dokładniej")
    said, kept = told_and_kept(page, "ALL OF THIS IS WRITTEN ALREADY")
    assert len(said) == 1 and in_order(said[0][0], "THE PERSON ASKS: wytłumacz mi wszystkich 10 consumerów", "ALL OF THIS IS WRITTEN ALREADY", "<<<DONE", "<<<REMARK", "to za mało, napisz dokładniej") == []
    assert [n["p"] for n in kept[0]["notes"]] == ["Step3Consumer"] and len(kept[0]["was"]) == 1
