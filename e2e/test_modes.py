"""A reply can be explained in three ways: straight, everything of a kind one by one, or an imagined place. Straight is a run step
by step or a page, whichever the question needs. The imagined place works as it always did, and no way takes anything away from
another."""
import json
import re

import pytest
from playwright.sync_api import expect

LAST = "Popraw to w kodzie"


def cfg(**more) -> dict:
    return {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, **more})}


def explained(apps, visit, **more):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg(**more))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    return page


def test_the_imagined_place_is_told_as_it_always_was(apps, visit):
    """The answer, who stands for whom, the covered turn, the swap to the real names and the whole way at the end."""
    page = explained(apps, visit, tell="world")
    stage = page.locator("#woStage")
    expect(stage.locator("h1")).to_contain_text("bramka nie poznawała żądania")
    expect(stage).to_contain_text("Garderoba przed premierą")
    expect(stage).to_contain_text("Dlaczego bramka zwracała pieniądze dwa razy?")
    expect(stage.locator(".wo-troupe .wo-act")).to_have_count(2)
    expect(page.locator("#woPlace")).to_have_text("Garderoba przed premierą")
    expect(page.locator("#woSeg button")).to_have_count(4)  # the answer, two scenes, the whole way
    page.locator("#woNextB").click()
    expect(stage.locator("h2")).to_have_text("Kwit przychodzi pierwszy raz")
    page.locator("#woNextB").click()
    expect(stage.locator(".wo-veil")).to_have_count(1)  # the turn is covered until it is told
    stage.locator(".wo-veil").click()
    expect(stage.locator("h2")).to_have_text("Ten sam kwit wraca")
    expect(stage.locator(".wo-real")).to_contain_text("self.done")
    page.keyboard.press("r")
    expect(stage.locator("h2")).to_have_text("Powtórka")
    page.keyboard.press("r")
    page.locator("#woNextB").click()
    expect(stage.locator(".wo-stop")).to_have_count(2)
    expect(stage).to_contain_text("Prawdziwa bramka nie pamięta twarzy.")
    page.locator("#woMore").click()
    expect(page.locator("#woMenu")).to_contain_text("Inny świat")


def test_a_place_picked_for_one_matter_is_not_forced_on_another(apps, visit):
    """What the page asks for: a true picture first, one place for the conversation second."""
    page = visit(apps.lector + "/", 1440, 900, storage=cfg(tell="world"))
    asked = []
    page.on("request", lambda r: asked.append(json.loads(r.post_data)["prompt"]) if r.url.endswith("/api/generate") else None)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woNext").get_by_text("Co po restarcie?").click()
    page.wait_for_timeout(1200)
    assert len(asked) == 2 and "garderobiana = PaymentGateway" in asked[1] and "leave: take a new place" in asked[1]


def test_the_working_model_shows_both_cases_step_by_step(apps, visit):
    page = explained(apps, visit)  # the way in which an explanation begins when nobody has chosen another
    stage = page.locator("#woStage")
    expect(page.locator("#woShowB")).to_have_attribute("aria-pressed", "true")
    expect(stage).to_contain_text("Bramka zapamiętuje numer")
    expect(stage).to_contain_text("Zdecyduj, gdzie trzymać numery na stałe")
    page.locator("#woNextB").click()
    expect(stage).to_contain_text("Sklep prosi o zwrot 1042")
    seen = set()
    for _ in range(6):
        seen.add(stage.inner_text())
        if page.locator("#woNextB").is_disabled():
            break
        page.locator("#woNextB").click()
        page.wait_for_timeout(150)
    seen = " ".join(seen)
    assert "Powtórka wychodzi drugi raz" in seen and "Bramka poznaje numer" in seen and "Powtórka jest nieszkodliwa" in seen
    assert "to jest zmyślona linia" not in seen  # a line of code that is not in the project is not shown


def test_all_three_ways_live_in_one_explanation_and_are_kept(apps, visit):
    page = explained(apps, visit, tell="world")
    stage = page.locator("#woStage")
    expect(page.locator("#woPlace")).to_have_text("Garderoba przed premierą")
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woShowB").click()
    stage.get_by_role("button").first.click()  # it is made only when somebody asks for it
    expect(stage).to_contain_text("Bramka zapamiętuje numer")
    page.locator("#woWorldB").click()
    expect(stage).to_contain_text("Garderoba przed premierą")
    expect(page.locator("#woSeg button")).to_have_count(4)
    page.wait_for_timeout(700)
    page.reload()
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    kept = page.evaluate("""async () => { for (const k of Object.keys(localStorage)) { const v = localStorage.getItem(k) || ''; if (v.includes('garderobiana') && v.includes('self.done') && v.includes('"alts"')) return true } return !!(await indexedDB.databases()).length }""")
    assert kept


def ask(page, question):
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woQ").fill(question)
    page.locator("#woQ").press("Enter")
    return page.locator("#woStage .page")


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_question_that_does_not_run_in_time_gets_a_page_in_the_form_it_needs(apps, visit, wide, high):
    page = visit(apps.lector + "/", wide, high, storage=cfg())
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.evaluate("e => e.click()")
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    sheet = ask(page, "Gdzie trzymać numery?")
    expect(sheet.locator("h1")).to_have_text("Numer zapisuj w bazie, bo pamięć znika po restarcie.")
    expect(sheet.locator(".bk")).to_have_count(4)
    expect(sheet.locator(".bk.table td.pick")).to_have_count(2)
    expect(sheet.locator(".bk.table tr").nth(1)).to_contain_text("✓")
    expect(sheet.locator(".bk-steps > li")).to_have_count(2)
    expect(sheet.locator(".bk-code")).to_contain_text("python manage.py migrate")
    expect(sheet.locator(".bk-ok")).to_have_count(1)
    assert "1540" in re.sub(r"\s", "", sheet.locator(".bk-bars").inner_text())
    expect(sheet.locator(".bk.text")).to_contain_text("<b>Baza</b> jest wspólna")  # nothing a model writes is ever markup
    expect(sheet.locator(".bk-rule")).to_have_text("Co ma przetrwać restart, musi leżeć na dysku.")
    expect(page.locator("#woNextB")).to_be_hidden()
    expect(page.locator("#woNext")).to_contain_text("Jak to wdrożyć?")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_parts_joined_and_an_original_with_notes_and_what_does_not_fit_is_left_out(apps, visit):
    page = explained(apps, visit)
    sheet = ask(page, "Z czego to się składa?")
    expect(sheet.locator(".bk")).to_have_count(3)  # a form that nobody knows is not drawn
    expect(sheet.locator(".ev-s")).to_have_count(3)
    expect(sheet.locator(".ev-t")).to_have_count(2)  # a line to a part that is not there is not drawn either
    expect(sheet.locator(".bk-src mark")).to_have_count(1)
    expect(sheet.locator(".bk-notes li")).to_have_text("Zbiór numerów już obsłużonych.")
    expect(sheet.locator(".bk-list li")).to_have_count(2)
    page.locator("#woWorldB").click()  # the world of the same question is made on request, and the page stays
    page.locator("#woStage").get_by_role("button").first.click()
    expect(page.locator("#woStage")).to_contain_text("Garderoba przed premierą")
    page.locator("#woShowB").click()
    expect(sheet.locator(".bk")).to_have_count(3)
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Notatki").first.click()
    expect(page.locator("#exText")).to_have_value(re.compile(r"sklep → PaymentGateway: zwrot 1042[\s\S]*`self\.done`: Zbiór numerów"))


def told(page) -> list:
    """What the model was asked, one text for each explanation."""
    asked = []
    page.on("request", lambda r: asked.append(json.loads(r.post_data)["prompt"]) if r.url.endswith("/api/generate") else None)
    return asked


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_typed_topic_is_explained_in_the_way_picked_beforehand(apps, visit, wide, high):
    """No slides and no story: the same small task without the thing and with it. The lesson is one button further."""
    page = visit(apps.lector + "/", wide, high, storage=cfg())
    asked = told(page)
    page.keyboard.press("n")
    ways = page.locator("#nwWay")
    expect(ways.locator("[aria-pressed=true]")).to_have_text("Sam dobierz")
    ways.get_by_role("button", name="Prosto").click()
    expect(ways).to_contain_text("Bez historyjek")
    page.locator("#nwIn").fill("co mi daje oop")
    expect(page.locator("#nwLesson")).to_be_visible()
    page.locator("#nwGo").click()
    sheet = page.locator("#woStage .page")
    expect(sheet.locator(".bk")).to_have_count(2)  # a comparison with one side is not drawn
    expect(sheet.locator(".bk-pair figure")).to_have_count(2)
    expect(sheet.locator(".bk-pair mark")).to_have_text(["-= 200", "wyplac"])
    expect(sheet.locator(".bk-end").last).to_contain_text("✓")
    expect(sheet.locator("dfn")).to_have_count(0)  # "n" is a term, "nieco" is not
    expect(sheet.locator(".sh-came")).to_have_count(0)  # nobody replied, so there is nothing to sort
    assert len(asked) == 1 and "has chosen SIMPLE" in asked[0] and "There is no reply" in asked[0] and "ASKS: co mi daje oop" in asked[0]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.locator("#woNext")).to_contain_text("Twarde dane")
    page.locator("#woNext").get_by_role("button", name="Twarde dane").click()  # the other way grows as a further thought
    expect(sheet.locator(".bk.line")).to_have_count(1)
    assert len(asked) == 2 and "has chosen HARD DATA" in asked[1]


def test_a_topic_can_still_be_a_lesson(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    asked = told(page)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("Czym jest idempotencja?")
    with page.expect_request("**/api/generate"):
        page.locator("#nwLesson").click()
    expect(page.locator("#newView")).to_be_hidden()
    assert len(asked) == 1 and "What is this person missing?" not in asked[0] and "Czym jest idempotencja?" in asked[0]


def test_hard_data_is_a_chart_with_its_numbers_and_says_where_they_come_from(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkWay").click()  # picked beside the conversation
    page.locator("#tkWayMenu").get_by_role("button", name="Twarde dane").click()
    expect(page.locator("#tkWay")).to_contain_text("Twarde dane")
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    sheet = page.locator("#woStage .page")
    expect(sheet.locator(".bk")).to_have_count(2)  # one point is not a line
    chart = sheet.locator(".bk-line svg")
    expect(chart.locator("path.ln")).to_have_count(2)
    expect(chart.locator("text.nm")).to_have_text(["tu się zrównują", "równa", "malejąca"])
    box = chart.bounding_box()
    page.mouse.move(box["x"] + box["width"] * .4, box["y"] + box["height"] / 2)
    expect(sheet.locator(".bk-tip")).to_contain_text("malejąca: 2827")
    sheet.locator(".bk-nums summary").click()
    expect(sheet.locator(".bk-nums tr")).to_have_count(4)
    expect(sheet.locator(".bk-from")).to_have_text(["Policzone z podanych liczb", re.compile("^Z pamięci modelu")])
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Notatki").first.click()
    expect(page.locator("#exText")).to_have_value(re.compile(r"\| 10 \| 2827 \| 2827 \|"))


def test_another_way_for_the_same_message_adds_and_takes_nothing_away(apps, visit):
    page = explained(apps, visit)
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.keyboard.press("Escape")
    last = page.locator("#tkTurns .tk-a").last
    page.locator("#tkWay").click()
    page.locator("#tkWayMenu").get_by_role("button", name="Prosto").click()
    last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woStage .bk-pair figure")).to_have_count(2)
    expect(page.locator("#woNext")).to_contain_text("Jak to wdrożyć?")
    page.keyboard.press("Escape")
    expect(last.locator(".tk-stamp, .tk-node, [data-node]").or_(last.locator(".tk-do button")).filter(has_text=re.compile("Wprost"))).to_have_count(2)


FOUND = {"kind": "consumer", "count": 10, "total": 10, "where": "", "services": ["Parcels", "Payments"], "items": [
    {"n": f"Step{n}Consumer", "path": f"src/{s}/Step{n}Consumer.cs", "line": 6, "s": s, "of": "", "ep": [], "code": f"class Step{n}Consumer {{}}", "help": [],
     "from": [{"m": "ParcelSent", "by": [{"n": "ParcelsController.Send", "s": "Parcels"}]}], "to": [{"m": "MoneyMoved", "via": "", "by": [{"n": "Step2Consumer", "s": "Payments"}] if n == 1 else []}]}
    for n in range(1, 11) for s in [("Parcels" if n < 4 else "Payments")]]}


def test_a_question_about_all_of_them_gets_every_one_and_no_slides(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    page.route("**/api/every?*", lambda route: route.fulfill(json=FOUND))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woQ").fill("wytłumacz mi wszystkich 10 consumerów")
    page.locator("#woQ").press("Enter")
    stage = page.locator("#woStage")
    expect(stage.locator(".ev-i")).to_have_count(10)
    expect(stage.locator(".ev-does").last).to_have_text("Zapisuje zmianę numer 10.")
    expect(page.locator("#woAllB")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#woNextB")).to_be_hidden()  # one page to read, nothing to click through
    first = stage.locator(".ev-i").first
    for text in ("Step1Consumer", "Step1Consumer.cs:6", "ParcelSent", "Parcels · ParcelsController.Send", "MoneyMoved", "zapis numer 1", "Powtórka zapisze to drugi raz."):
        expect(first).to_contain_text(text)
    expect(stage.locator(".ev-i").nth(4)).to_contain_text("nikt w tym kodzie tego nie odbiera")
    expect(stage.locator(".ev-s")).to_have_count(2)
    expect(stage.locator(".ev-end")).to_contain_text("Dwa z nich czekają na tę samą wiadomość.")
    page.locator("#woShowB").click()  # the other ways of this question are one click away
    expect(stage.get_by_role("button").first).to_be_visible()
    page.locator("#woAllB").click()
    expect(stage.locator(".ev-i")).to_have_count(10)


def test_the_list_fits_a_phone(apps, visit):
    page = visit(apps.lector + "/", 390, 844, storage=cfg())
    page.route("**/api/every?*", lambda route: route.fulfill(json=FOUND))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.evaluate("e => e.click()")
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woQ").fill("opisz każdy consumer")
    page.locator("#woQ").press("Enter")
    expect(page.locator(".ev-does").last).to_have_text("Zapisuje zmianę numer 10.")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    for tab in page.locator("#woFaces button:visible").all():  # the open one has its name, the others a sign
        assert tab.bounding_box()["width"] >= 30 and tab.locator("> :visible").count() == 1
