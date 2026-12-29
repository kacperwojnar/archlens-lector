"""Before a lesson somebody says whom it is for and settles its plan, or starts at once. While reading they change the rest, and at the end three ways lead on, with a way back to the very same place."""
import json
import re

import pytest
from conftest import part, steps
from playwright.sync_api import expect


def opened(apps, visit, wide=1440, high=900, **more):
    page = visit(apps.lector + "/", wide, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "before": True, **more})})
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and "SKETCH\n" not in r.post_data_json["prompt"] and page.asked.append(r.post_data_json["prompt"]))
    return page


def topic(page, name="Zwroty w sklepie", button="#nwLesson"):
    page.keyboard.press("n")
    page.locator("#nwIn").fill(name)
    page.locator(button).click()
    return page.locator("#brBox")


def points(box) -> list:
    return [t.input_value() for t in box.locator("ol textarea").all()]


def reading(page, count):
    expect(page.locator("#woCount")).to_have_text(re.compile(rf"^\d+ z {count}$"), timeout=15000)
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=15000)


def cfg(page, key):
    return page.evaluate("k => JSON.parse(localStorage['lector.v1.cfg'])[k]", key)


def nodes(page) -> list:
    page.wait_for_timeout(250)
    doc = page.evaluate("() => JSON.parse(localStorage['lector.v1.talks'] || '[]')[0]")
    return sorted((n for n in doc["nodes"].values() if n.get("world")), key=lambda n: n["at"])


def heads(node) -> list:
    return [c["lv"][c["base"]]["h"] for c in node["world"]["stage"]["cards"]]


def started(apps, visit, **more):
    """A lesson that was started at once, all of it written."""
    page = opened(apps, visit, **more)
    topic(page).get_by_role("button", name="Zacznij od razu").click()
    reading(page, 7)  # the cover, the story, three chapters, a question and the end
    return page


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_plan_is_shown_first_and_the_lesson_keeps_to_what_was_settled(apps, visit, wide, high):
    page = opened(apps, visit, wide, high)
    box = topic(page)
    expect(box.locator("h2")).to_have_text("Zwroty w sklepie")
    expect(box.locator("ol textarea")).to_have_count(5)
    assert points(box)[1] == "Punkt 2, wykład"
    expect(box.locator("[aria-pressed=true]")).to_have_count(1)  # only the point that the agent has marked, nothing is chosen for them
    expect(box.locator(".auto")).to_have_text(["Pracuję z tym na co dzień", "Użyć w projekcie", "Wykład"])  # what the agent would take
    box.get_by_role("button", name="Warsztat z kodem").click()
    expect(box.locator("ol textarea").first).to_have_value("Punkt 1, warsztat")  # another kind is another plan
    box.get_by_role("button", name="Ekspert").click()
    expect(box.locator("ol textarea")).to_have_count(5)
    box.locator("ol li").nth(0).get_by_role("button", name="Niżej").click()
    box.locator("ol li").nth(4).get_by_role("button", name="Usuń punkt").click()
    box.locator("#brAdd").fill("Ile to kosztuje")
    box.locator("#brAdd").press("Enter")
    box.locator("ol li").nth(4).get_by_role("button", name="Najważniejsze").click()
    assert points(box) == ["Punkt 2, warsztat", "Punkt 1, warsztat", "Punkt 3, warsztat", "Punkt 4, warsztat", "Ile to kosztuje"]
    box.get_by_role("button", name="Krótko").click()
    expect(box.locator("ol textarea")).to_have_count(5)  # what somebody has worked on is not thrown away
    box.locator("[data-k=own]").fill("pomiń podstawy")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    before = len(page.asked)
    box.get_by_role("button", name="Napisz według planu").click()
    expect(box).to_be_hidden()
    reading(page, 7)
    asked = page.asked[before]
    assert "1. (!) Punkt 2, warsztat\n  2. Punkt 1, warsztat\n" in asked and "5. (!) Ile to kosztuje" in asked and "Punkt 5" not in asked
    assert "- Level: EXPERT" in asked and "a WORKSHOP" in asked and "SHORT: 3 parts" in asked and "pomiń podstawy" in asked
    expect(page.locator("#woStage .dk-whom")).to_contain_text("Dla kogoś z poziomu top")
    expect(page.locator("#woStage .dk-whom")).to_contain_text("Warsztat z kodem")
    assert cfg(page, "fields")["płatności"]["who"] == "top" and cfg(page, "fields")["płatności"]["by"]


def test_started_at_once_it_is_not_for_a_layman_and_can_be_changed_from_the_cover(apps, visit):
    page = started(apps, visit)
    asked = page.asked[-1]
    assert "find it before you write" in asked and 'When nothing tells it, it is "mid"' in asked and "They have seen this plan" not in asked
    whom = page.locator("#woStage .dk-whom")
    expect(whom).to_contain_text("Dla kogoś z poziomu deep")
    whom.get_by_role("button", name="Zmień").click()
    box = page.locator("#brBox")
    expect(box.get_by_role("button", name="Pracuję z tym na co dzień")).to_have_attribute("aria-pressed", "true")
    box.get_by_role("button", name="Znam podstawy").click()
    box.get_by_role("button", name="Zacznij od razu").click()
    expect(whom).to_contain_text("Dla kogoś z poziomu mid", timeout=15000)
    reading(page, 7)
    assert len(nodes(page)) == 1 and "- Level: NORMAL" in page.asked[-1] and "<<<OLD" in page.asked[-1]
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja")


def test_who_does_not_want_the_question_never_sees_it_again(apps, visit):
    page = opened(apps, visit)
    topic(page).get_by_role("button", name="Nie pytaj przed lekcją").click()
    reading(page, 7)
    assert cfg(page, "before") is False
    page.locator("#woClose").click()
    topic(page, "Kolejka zamówień")
    reading(page, 7)
    expect(page.locator("#brBox[open]")).to_have_count(0)


def test_the_rest_changes_what_was_read_stays_and_the_old_rest_can_come_back(apps, visit):
    page = started(apps, visit)
    was = heads(nodes(page)[0])
    page.locator("#woNextB").click()
    page.locator("#woNextB").click()
    expect(page.locator("#woStage h2")).to_have_text(was[1])
    page.locator("#dkTurn").click()
    page.locator("#dkMenu").get_by_role("button", name="Za trudne").click()
    reading(page, 6)
    expect(page.locator("#woStage h2")).to_have_text(was[1])  # they stay on the chapter they are reading
    now = nodes(page)
    assert len(now) == 1 and heads(now[0]) == [*was[:2], "Dalej inaczej", "I jeszcze jeden"]
    asked = page.asked[-1]
    assert "it is TOO HARD" in asked and "one level lower: NORMAL" in asked and was[1] in asked.split("<<<REST")[0] and was[2] in asked.split("<<<REST")[1]
    assert cfg(page, "fields")["płatności"] == {**cfg(page, "fields")["płatności"], "who": "mid", "by": 1}  # and it is remembered for this field
    page.locator("#woNextB").click()
    expect(page.locator("#woStage h2")).to_have_text("Dalej inaczej")
    page.locator("#woAim").get_by_role("button", name="Poprzednia wersja").click()
    reading(page, 7)
    assert heads(nodes(page)[0]) == was


def test_a_failed_change_leaves_the_lesson_as_it_was(apps, visit):
    page = started(apps, visit)
    was = heads(nodes(page)[0])
    page.locator("#woNextB").click()
    page.route("**/api/generate", lambda route: route.abort())
    page.locator("#dkTurn").click()
    page.locator("#dkMenu").get_by_role("button", name="Więcej kodu").click()
    expect(page.locator("#toast")).to_contain_text("Nie udało się")
    reading(page, 7)
    assert heads(nodes(page)[0]) == was


def test_three_ways_lead_on_and_five_topics_later_the_way_back_leads_to_the_same_place(apps, visit):
    page = opened(apps, visit)
    box = topic(page)
    box.get_by_role("button", name="Ekspert").click()
    box.get_by_role("button", name="Warsztat z kodem").click()
    expect(box.locator("ol textarea").first).to_have_value("Punkt 1, warsztat")
    box.get_by_role("button", name="Zacznij od razu").click()
    reading(page, 7)
    for way in ("Dalej", "Głębiej", "W bok", "Dalej"):
        page.keyboard.press("End")
        ways = page.locator("#woStage .br-way")
        expect(ways).to_have_count(3)
        expect(ways.first).to_contain_text("Przetrwają restart serwera.")
        page.keyboard.press("ArrowLeft")
        page.keyboard.press("ArrowLeft")
        expect(page.locator("#woCount")).to_have_text("5 z 7")
        page.keyboard.press("End")
        ways.filter(has=page.locator("i", has_text=way)).click()
        expect(page.locator("#woCount")).to_have_text("1 z 7", timeout=15000)
        reading(page, 7)
        asked = page.asked[-1]
        assert "have understood it, and go on to this" in asked and "- Level: EXPERT" in asked and "a WORKSHOP" in asked and "They have seen this plan" not in asked
    kept = nodes(page)
    assert len(kept) == 5 and "The road so far" in page.asked[-1]
    path = page.locator("#woPlace")
    main = path.locator("button").first
    expect(main).to_have_text("Zwroty w sklepie")
    expect(path).to_contain_text("dalej: Zapis numerów w bazie")
    main.click()
    expect(page.locator("#woCount")).to_have_text("7 z 7")  # where the first one was left
    expect(path).to_contain_text("dalej:")
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("ArrowLeft")
    page.locator("#woPlace .wo-ahead").click()
    expect(page.locator("#woCount")).to_have_text("7 z 7")
    main.click()
    expect(page.locator("#woCount")).to_have_text("5 z 7")
    page.reload()
    page.locator("#tkList .tk-row").filter(has_text="Zwroty w sklepie").first.click()
    page.locator("#tkTurns [data-node]").first.click()
    expect(page.locator("#woCount")).to_have_text("5 z 7")  # another day too


def test_slides_with_a_voice_are_settled_the_same_way(apps, visit):
    page = opened(apps, visit)
    box = topic(page, button="#nwSlides")
    expect(box.locator("ol textarea")).to_have_count(5)
    box.get_by_role("button", name="Od zera").click()
    expect(box.locator("ol textarea")).to_have_count(5)
    before = len(page.asked)
    with page.expect_request(lambda r: r.url.endswith("/api/generate") and '"ways"' in r.post_data_json["prompt"] and "slide lines" in r.post_data_json["prompt"]):
        box.get_by_role("button", name="Przygotuj slajdy według planu").click()
    plan, slides = page.asked[before:]
    assert steps([plan, slides]) == ["plan", "slides"]
    assert all("- Level: EASY" in x and "1. Punkt 1, wykład" in x and "They have seen this plan" in x for x in (plan, slides))  # who plans the slides and who writes them know the same
    assert '"ways"' not in plan and '"ways"' in slides  # where to go on is said once, at the end


def test_the_level_of_every_field_stands_in_the_settings(apps, visit):
    page = opened(apps, visit, fields={"bazy danych": {"who": "mid", "at": 2}, "płatności": {"who": "top", "by": 1, "at": 1, "read": ["Zwroty"]}})
    topic(page)
    expect(page.locator("#brBox ol textarea")).to_have_count(5)
    assert '"płatności": "top", chosen by them; has read here about: Zwroty' in page.asked[0] and '"bazy danych": "mid", as it was guessed before' in page.asked[0]
    page.keyboard.press("Escape")
    page.locator("#setsB").click()
    part(page, "Wyjaśnienia")
    row = page.locator(".br-fs > div").filter(has_text="bazy danych")
    row.get_by_role("button", name="Ekspert").click()
    assert cfg(page, "fields")["bazy danych"]["who"] == "top"
    page.locator(".br-fs > div").filter(has_text="płatności").get_by_role("button", name="Zapomnij").click()
    assert list(cfg(page, "fields")) == ["bazy danych"]
