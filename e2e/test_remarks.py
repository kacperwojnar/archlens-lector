"""Cards and lessons that are put right, and the choice before a lesson: what the model is told, and what is kept."""
import re

import pytest
from playwright.sync_api import expect
from conftest import in_order
from test_deck import WISH, card, opened
from test_explain import settled, talk, told, trees
from test_map import map_of, thought
from test_talks import shot

SIX = "z 6 elementów, które opisałeś jako całość, opisz w slajdach każdy z osobna"


def explained(page) -> list:
    settled(page)
    return sorted((n for n in trees(page)[0]["nodes"].values() if n.get("world")), key=lambda n: n["at"])


def heads(page, at=0) -> list:
    return [c["lv"][c["base"]]["h"] for c in explained(page)[at]["world"]["stage"]["cards"]]


def say(page, words, choose="", pressed=""):
    page.locator("#woQ").fill(words)
    if choose:
        page.locator("#woAim").get_by_role("button", name=choose).click()
    expect(page.locator("#woAim [aria-pressed=true]")).to_have_text(pressed or choose)
    page.locator("#woQ").press("Enter")


def aim(page, name):
    return page.locator("#woAim").get_by_role("button", name=name)


def lesson(apps, visit, now=True, **more):
    """A lesson about the last reply, with the choice before it."""
    page = talk(apps, visit, **{"before": True, **more})
    page.asked = told(page)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Od podstaw").click()
    box = page.locator("#brBox")
    if now:
        box.get_by_role("button", name="Zacznij od razu").click()
        written(page, 7)
    return page, box


def written(page, count):
    expect(page.locator("#woCount")).to_have_text(re.compile(rf"^\d+ z {count}$"), timeout=15000)
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=15000)


def points(box) -> list:
    return [t.input_value() for t in box.locator("ol textarea").all()]


def cfg(page, key):
    return page.evaluate("k => JSON.parse(localStorage['lector.v1.cfg'])[k]", key)


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_a_remark_about_all_of_it_makes_it_again_without_a_branch(apps, visit, width, high):
    page = opened(apps, visit, width=width, high=high)
    was = heads(page)
    expect(page.locator("#woAim button")).to_have_text(["Zapytaj", "Popraw całość"])  # on the cover there is no single card
    say(page, "za ogólnie, chodzi mi o numery zwrotów", pressed="Popraw całość")
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie, chodzi mi o numery zwrotów")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    shot(page, f"mend-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert len(explained(page)) == 1 and heads(page) != was
    aim(page, "Poprzednia wersja").click()
    expect(aim(page, "Nowsza wersja")).to_be_visible()
    assert heads(page) == was
    aim(page, "Nowsza wersja").click()
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie")
    settled(page)
    page.reload()  # both versions are kept
    page = talk(apps, visit)
    map_of(page)
    thought(page, WISH[:20]).locator(".mi-t").click(force=True)
    expect(page.locator("#woStage")).to_contain_text("Poprawione: za ogólnie")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    aim(page, "Poprzednia wersja").click()
    assert heads(page) == was


def test_a_remark_about_one_card_changes_this_card_only(apps, visit):
    page = opened(apps, visit)
    was = heads(page)
    card(page, "Bramka pyta sama siebie")
    say(page, "ten przykład jest niejasny, brakuje numeru", pressed="Popraw to miejsce")
    expect(page.locator("#woStage h2")).to_contain_text("Poprawione: ten przykład jest niejasny")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    now = heads(page)
    assert len(now) == len(was) and [i for i in range(len(was)) if now[i] != was[i]] == [1]
    shot(page, "mend-card")
    aim(page, "Poprzednia wersja").click()
    expect(page.locator("#woStage h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")  # still at the same card
    assert heads(page) == was


def test_one_card_becomes_a_card_for_each_thing(apps, visit):
    page = opened(apps, visit)
    was = heads(page)
    card(page, "Bramka pyta sama siebie")
    say(page, SIX, choose="Popraw to miejsce")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    assert heads(page) == [was[0], *[f"Element {n} robi swoje" for n in range(1, 7)], *was[2:]]
    aim(page, "Poprzednia wersja").click()
    assert heads(page) == was


def test_the_words_say_what_is_meant_and_a_click_decides(apps, visit):
    page = opened(apps, visit)
    chosen = page.locator("#woAim [aria-pressed=true]")
    for words, read in [("opisz każdy z 6 elementów osobno", "Popraw całość"), ("każdy consumer na osobnej karcie", "Popraw całość"), ("rozwiń ten wątek", "Zapytaj"),
                        ("opisz każdy consumer osobno", "Zapytaj"), ("opisz te trzy opcje po kolei", "Zapytaj"), ("opisz każdy endpoint", "Zapytaj")]:
        page.locator("#woQ").fill(words)
        expect(chosen).to_have_text(read)
    card(page, "Bramka pyta sama siebie")
    page.locator("#woQ").fill("czemu bank płaci dwa razy?")
    expect(chosen).to_have_text("Zapytaj")
    aim(page, "Popraw to miejsce").click()
    expect(page.locator("#woQgo")).to_have_text("Popraw")
    aim(page, "Zapytaj").click()
    expect(page.locator("#woQgo")).to_have_text("Dopytaj")
    was = heads(page)
    page.locator("#woQ").press("Enter")
    expect(page.locator("#woNear .sx h3")).to_be_visible()
    assert heads(page) == was and "<<<REMARK" not in "".join(a["prompt"] for a in page.asked)


def test_a_failed_remark_leaves_it_as_it_was(apps, visit):
    page = opened(apps, visit)
    was = heads(page)
    page.route("**/api/generate", lambda route: route.abort())
    say(page, "za ogólnie", choose="Popraw całość")
    expect(page.locator("#toast")).to_contain_text("Nie udało się")
    expect(page.locator("#woStage .dk-toc li")).to_have_count(len(was))
    assert heads(page) == was


def test_what_grew_from_an_old_base_waits_to_be_refreshed(apps, visit):
    page = opened(apps, visit)
    settled(page)
    map_of(page)
    page.locator(".mi-ghost .mi-card").first.click(force=True)
    expect(page.locator("#woStage .dk-toc li:not(.gen)").first).to_be_visible()
    expect(page.locator("#woSeg i")).to_have_count(0)
    page.locator("#woPlace .wo-up").first.click()  # the way up leads to its base
    say(page, "nie o to mi chodzi, pokaż prawdziwe narzędzia", pressed="Popraw całość")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    map_of(page)
    stale = page.locator(".tr-mind .mi-n").filter(has_text="do odświeżenia")
    expect(stale).to_have_count(1)
    stale.locator(".mi-t").click(force=True)
    page.locator("#woNext").get_by_role("button", name="Odśwież").click()
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    map_of(page)
    expect(stale).to_have_count(0)


def test_things_on_a_card_can_be_pointed_at(apps, visit):
    page = opened(apps, visit)
    card(page, "Bramka pyta sama siebie")
    page.locator("#woAsk").get_by_role("button", name="Zaznacz").click()
    page.locator("#woStage h2").click()
    expect(page.locator(".wo-foot>div>.sx-marks .sx-tab").first).to_contain_text("Bramka pyta")
    page.locator("#woQ").fill("skąd to wiadomo?")
    page.locator("#woQ").press("Enter")
    expect(page.locator("#woNear .sx h3")).to_be_visible()
    assert "skąd to wiadomo? (" in page.asked[-1]["prompt"] and "«Bramka pyta sama siebie" in page.asked[-1]["prompt"]
    expect(page.locator(".wo-foot>div:not(.wo-near)>.sx-marks")).to_be_hidden()


def test_a_list_of_choices_is_seen_whole_on_a_phone(apps, visit):
    page, _ = lesson(apps, visit, width=390, high=844)
    page.locator("#woSeg button").nth(2).click()
    page.locator("#dkTurn").click()
    page.locator("#dkMenu button").last.click(trial=True)
    box = page.locator("#dkMenu").bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= 390 and box["height"] > 200
    shot(page, "turn-390")
    page.keyboard.press("Escape")
    expect(page.locator("#dkMenu")).to_have_count(0)
    expect(page.locator("#wo")).to_be_visible()


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_the_plan_is_shown_first_and_the_lesson_keeps_to_it(apps, visit, width, high):
    page, box = lesson(apps, visit, now=False, width=width, high=high)
    expect(box.locator("ol textarea")).to_have_count(5)
    expect(box.locator(".auto")).to_have_text(["Pracuję z tym na co dzień", "Użyć w projekcie", "Wykład"])  # what the agent would take
    shot(page, f"plan-{width}")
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
    expect(box).to_have_count(0)
    written(page, 7)
    asked = page.asked[before]["prompt"]
    assert "1. (!) Punkt 2, warsztat\n  2. Punkt 1, warsztat\n" in asked and "5. (!) Ile to kosztuje" in asked and "Punkt 5" not in asked
    assert "- Level: EXPERT" in asked and "a WORKSHOP" in asked and "SHORT: 3 parts" in asked and "pomiń podstawy" in asked
    expect(page.locator("#woStage .dk-whom")).to_contain_text("Warsztat z kodem")
    assert cfg(page, "fields")["płatności"]["who"] == "top" and cfg(page, "fields")["płatności"]["by"]


def test_a_lesson_is_changed_from_its_first_page(apps, visit):
    page, box = lesson(apps, visit)
    whom = page.locator("#woStage .dk-whom")
    expect(whom).to_contain_text("Dla kogoś z poziomu deep")
    whom.get_by_role("button", name="Zmień").click()
    expect(box.get_by_role("button", name="Pracuję z tym na co dzień")).to_have_attribute("aria-pressed", "true")
    page.keyboard.press("Escape")  # closes this, and not the lesson
    expect(box).to_have_count(0)
    whom.get_by_role("button", name="Zmień").click()
    box.get_by_role("button", name="Znam podstawy").click()
    box.get_by_role("button", name="Zacznij od razu").click()
    expect(whom).to_contain_text("Dla kogoś z poziomu mid")
    written(page, 7)
    assert len(explained(page)) == 1 and "- Level: NORMAL" in page.asked[-1]["prompt"]
    expect(aim(page, "Poprzednia wersja")).to_be_visible()


def test_who_does_not_want_the_question_never_sees_it_again(apps, visit):
    page, box = lesson(apps, visit, now=False)
    box.get_by_role("button", name="Nie pytaj przed lekcją").click()
    written(page, 7)
    assert cfg(page, "before") is False
    page.keyboard.press("Escape")
    page.keyboard.press(",")
    switch = page.get_by_role("switch", name="Przed lekcją")
    expect(switch).to_have_attribute("aria-checked", "false")
    expect(page.locator(".br-fs b")).to_have_text(["płatności"])
    shot(page, "lesson-settings")
    switch.click()
    assert cfg(page, "before") is True


def test_the_rest_changes_and_what_was_read_stays(apps, visit):
    page, _ = lesson(apps, visit)
    was = heads(page)
    page.locator("#woSeg button").nth(2).click()
    expect(page.locator("#woStage h2")).to_have_text(was[1])
    page.locator("#dkTurn").click()
    page.locator("#dkMenu").get_by_role("button", name="Za trudne").click()
    written(page, 6)
    expect(page.locator("#woStage h2")).to_have_text(was[1])
    assert heads(page) == [*was[:2], "Dalej inaczej", "I jeszcze jeden"]
    assert cfg(page, "fields")["płatności"]["who"] == "mid" and cfg(page, "fields")["płatności"]["by"] == 1
    aim(page, "Poprzednia wersja").click()
    written(page, 7)
    assert heads(page) == was
    page.route("**/api/generate", lambda route: route.abort())
    page.locator("#dkTurn").click()
    page.locator("#dkMenu").get_by_role("button", name="Więcej kodu").click()
    expect(page.locator("#toast")).to_contain_text("Nie udało się")
    written(page, 7)
    assert heads(page) == was


def test_what_the_model_is_told_about_a_remark(apps, visit):
    page = opened(apps, visit)
    settled(page)
    page.locator("#woSeg button").nth(4).click()
    say(page, "brakuje numeru zwrotu", choose="Popraw to miejsce")
    expect(aim(page, "Poprzednia wersja")).to_be_visible()
    say(page, "za ogólnie, chodzi mi o numery", choose="Popraw całość")
    page.wait_for_timeout(1500)
    said = [a["prompt"] for a in page.asked if not a["prompt"].startswith("SKETCH")]
    _, card, whole = said
    assert in_order(card, "You add to it", "THE PERSON ASKS: " + WISH, "<<<DECK", "They stand on card 2, \"Bramka pyta sama siebie", "brakuje numeru zwrotu", "REMARK>>>") == []
    assert in_order(whole, "THE PERSON ASKS: " + WISH, "IT IS NOT WHAT THEY NEED", "<<<REMARK", "za ogólnie, chodzi mi o numery", "<<<OLD", "### Wynik zależy od tego, kto pamięta numer", "### Poprawione: brakuje numeru zwrotu", "BEFORE YOU WRITE, ONCE MORE") == []


def test_what_the_model_is_told_before_and_inside_a_lesson(apps, visit):
    page, box = lesson(apps, visit, now=False)
    expect(box.locator("ol textarea")).to_have_count(5)
    box.get_by_role("button", name="Napisz według planu").click()
    written(page, 7)
    page.locator("#woSeg button").nth(2).click()
    page.locator("#dkTurn").click()
    page.locator("#dkMenu").get_by_role("button", name="Za trudne").click()
    written(page, 6)
    page.locator("#woSeg button").first.click()
    page.locator("#woStage .dk-whom").get_by_role("button", name="Zmień").click()
    box.get_by_role("button", name="Ekspert").click()
    box.get_by_role("button", name="Zacznij od razu").click()
    page.wait_for_timeout(1500)
    said = [a["prompt"] for a in page.asked if not a["prompt"].startswith("SKETCH")]
    assert [p.split("\n")[0] for p in said] == ["PLAN", "LESSON", "LESSON", "PLAN", "LESSON"]
    plan, first, rest, again, last = said
    assert in_order(plan, "CONVERSATION>>>", "EXPLAIN: message #6", "FOR WHOM THIS IS, AND WHAT FOR:") == [] and in_order(first, "EXPLAIN: message #6", "WHAT THE LESSON IS ABOUT", "HOW YOU TEACH", "HOW YOU WRITE") == []
    assert in_order(rest, "What they have read stays as it is", "They have settled it beforehand", "<<<READ", "<<<REST", "HOW YOU TEACH") == []
    assert "They have settled it beforehand" in again and in_order(last, "They have settled it beforehand", "<<<OLD", "WHAT THE LESSON IS ABOUT") == []
