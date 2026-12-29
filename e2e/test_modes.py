"""A reply can be explained in three ways: straight, everything of a kind one by one, or an imagined place. Straight is a deck of
cards: one thought on the screen in the form it needs, three depths of each card, and more angles on request. The imagined place
works as it always did, and no way takes anything away from another."""
import json
import re

import pytest
from conftest import asks
from playwright.sync_api import expect

LAST = "Popraw to w kodzie"


def cfg(**more) -> dict:
    return {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "aim": 1, "tell": "show", **more})}


def the_ways(page):
    """New says in one line how it will be explained. The rest stands behind one word."""
    box = page.locator("#nwWay")
    box.get_by_role("button", name="Zmień").click()
    return box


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
    expect(page.locator("#woPlace")).to_have_text("Główny temat›Garderoba przed premierą")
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


def test_the_first_page_explains_the_words_that_will_be_used(apps, visit):
    page = explained(apps, visit, tell="show")
    book = page.locator("#woStage .dk-words")
    expect(book).to_contain_text("Słowa, które tu padną")
    expect(book.locator("dt")).to_have_text(["self.done", "bramka"])
    expect(book.locator("dd").first).to_have_text("zbiór numerów, które już obsłużono")


def test_going_on_never_skips_the_answer_of_the_riddle(apps, visit):
    page = explained(apps, visit, tell="world")
    stage = page.locator("#woStage")
    expect(stage.locator("h1")).to_contain_text("bramka nie poznawała żądania")
    page.locator("#woNextB").click()
    page.locator("#woNextB").click()
    expect(stage.locator(".wo-veil")).to_have_count(1)
    page.locator("#woNextB").click()  # once: what was covered
    expect(stage.locator("h2")).to_have_text("Ten sam kwit wraca")
    expect(stage.locator(".wo-real")).to_be_visible()
    page.locator("#woNextB").click()  # twice: on to the end
    expect(stage.locator(".wo-stop")).to_have_count(2)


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


def card(page, name):
    """Opens a card from the contents on the cover."""
    page.keyboard.press("Home")
    page.locator("#woStage .dk-toc").get_by_role("button", name=name).click()
    return page.locator("#woStage .wo-sc.dk")


def test_a_run_shows_both_cases_step_by_step(apps, visit):
    page = explained(apps, visit)  # the way in which an explanation begins when nobody has chosen another
    stage = page.locator("#woStage")
    expect(page.locator("#woShowB")).to_have_attribute("aria-pressed", "true")
    expect(stage).to_contain_text("Bramka zapamiętuje numer")
    expect(stage).to_contain_text("Zdecyduj, gdzie trzymać numery na stałe")
    expect(page.locator("#woPlay")).to_be_visible()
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


def test_nothing_moves_before_somebody_asks_and_every_step_can_be_taken_back(apps, visit):
    page = explained(apps, visit)
    count = page.locator("#woCount")
    expect(count).to_have_text("1 z 6")  # the cover, three steps, a card, what stays
    page.wait_for_timeout(1500)
    expect(count).to_have_text("1 z 6")
    page.locator("#woPlay").click()
    expect(count).to_have_text("2 z 6", timeout=15000)
    page.locator("#woPlay").click()  # stopped where it was
    now = count.inner_text()
    page.wait_for_timeout(1500)
    expect(count).to_have_text(now)
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowLeft")
    expect(count).to_have_text(now)
    page.locator("#woSeg button").nth(4).click()
    expect(page.locator("#woStage h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")


def test_every_card_has_three_depths_and_a_missing_one_is_written(apps, visit):
    page = explained(apps, visit)
    expect(page.locator("#woCount")).to_have_text("1 z 6")
    asked = told(page)
    sheet = card(page, "Bramka pyta sama siebie")
    page.keyboard.press("ArrowUp")
    expect(sheet.locator("h2")).to_have_text("Sklep dostaje pieniądze raz")  # it came with the answer
    assert not asked
    page.keyboard.press("ArrowDown")
    expect(sheet.locator("h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")
    page.locator("#dkBar").get_by_role("button", name="Na co dzień").click()
    expect(sheet).to_contain_text("Warunek i wyjątek numer 2.")  # nobody had written it, so it was made for all of them at once
    assert len(asked) == 1 and "wants these cards at another depth" in asked[0]
    page.keyboard.press("ArrowLeft")
    expect(sheet).to_contain_text("Warunek i wyjątek numer 1.")  # a run says it beside its steps
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woCount")).to_have_text("5 z 6")


def test_a_card_answers_and_the_answer_stands_right_behind_it(apps, visit):
    page = explained(apps, visit)
    expect(page.locator("#woCount")).to_have_text("1 z 6")
    asked = told(page)
    sheet = card(page, "Bramka pyta sama siebie")
    sheet.get_by_role("button", name="Przykład").click()
    expect(sheet.locator("h2")).to_have_text("Zamówienie 1042 wraca po pięciu sekundach")
    expect(sheet.locator(".df-chain li")).to_have_count(3)
    assert len(asked) == 1 and "want an example" in asked[0] and 'They stand on card 2, "Bramka pyta' in asked[0]
    page.keyboard.press("ArrowLeft")
    expect(sheet.locator("h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")
    page.locator("#dkTune").click()  # the angles stand behind one button
    page.locator("#dkBar").get_by_role("button", name="Pułapki").click()  # an angle that nobody has written yet
    expect(sheet.locator("h2")).to_have_text("Zamówienie 1042 wraca po pięciu sekundach")
    expect(page.locator("#woCount")).to_have_text("7 z 8")
    assert len(asked) == 2 and "Co się stanie po restarcie" in asked[1]
    page.locator("#dkMore").click()
    page.locator("#dkMenu").get_by_role("button", name="Po swojemu").click()
    page.locator("#woQ").fill("jako rozmowę dwóch osób")
    page.locator("#woQ").press("Enter")
    expect(page.locator("#woCount")).to_have_text("8 z 9")
    assert len(asked) == 3 and "jako rozmowę dwóch osób" in asked[2]
    page.wait_for_timeout(700)
    page.reload()  # all of it is kept
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkTurns .tk-a").last.locator("[data-node]").first.click()
    expect(page.locator("#woCount")).to_have_text("8 z 9")  # and it opens where it was left
    page.locator("#woStage").press("Home")
    expect(page.locator("#woStage .dk-toc li")).to_have_count(5)


def test_all_three_ways_live_in_one_explanation_and_are_kept(apps, visit):
    page = explained(apps, visit, tell="world")
    stage = page.locator("#woStage")
    expect(page.locator("#woPlace")).to_have_text("Główny temat›Garderoba przed premierą")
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


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_question_that_does_not_run_in_time_gets_the_forms_it_needs(apps, visit, wide, high):
    page = visit(apps.lector + "/", wide, high, storage=cfg())
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.evaluate("e => e.click()")
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    ask(page, "Gdzie trzymać numery?")
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator("h1")).to_have_text("Numer zapisuj w bazie, bo pamięć znika po restarcie.")
    expect(sheet.locator(".dk-toc li")).to_have_count(4)
    expect(page.locator("#woNext")).to_contain_text("Jak to wdrożyć?")
    card(page, "Trzy miejsca na numer")
    expect(sheet.locator(".bk.table td.pick")).to_have_count(2)
    expect(sheet.locator(".bk.table tr").nth(1)).to_contain_text("✓")
    page.locator("#woNextB").click()
    expect(sheet.locator(".bk-steps > li")).to_have_count(2)
    expect(sheet.locator(".bk-code")).to_contain_text("python manage.py migrate")
    expect(sheet.locator(".bk-ok")).to_have_count(1)
    page.locator("#woNextB").click()
    assert "1540" in re.sub(r"\s", "", sheet.locator(".bk-bars").inner_text())
    page.locator("#woNextB").click()
    expect(sheet).to_contain_text("<b>Baza</b> jest wspólna")  # nothing a model writes is ever markup
    page.locator("#woNextB").click()
    expect(sheet.locator("h2")).to_have_text("Co ma przetrwać restart, musi leżeć na dysku.")
    expect(page.locator("#woNextB")).to_be_disabled()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#dkTune").click()
    if wide < 500:
        page.locator(".dk-view button").last.evaluate("e => e.click()")
    else:
        page.locator(".dk-view button").last.click()  # the same as one page, for reading from top to bottom
    expect(sheet.locator(".dk-sec")).to_have_count(6)
    expect(sheet.locator(".bk")).to_have_count(3)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_page_and_the_player_stand_at_the_same_card(apps, visit):
    page = explained(apps, visit, view="page")
    ask(page, "Gdzie trzymać numery?")
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator(".dk-sec")).to_have_count(6)
    expect(page.locator("#woCount")).to_have_text("1 z 6")
    page.wait_for_timeout(1000)
    sheet.evaluate("e => { e.scrollTop = e.scrollHeight }")
    expect(page.locator("#woCount")).to_have_text("6 z 6")
    page.locator("#woPrev").click()
    expect(page.locator("#woCount")).to_have_text("5 z 6")
    expect(sheet.locator(".dk-sec.on h2")).to_have_text("A dwa serwery?")


def test_parts_joined_and_an_original_with_notes_and_what_does_not_fit_is_left_out(apps, visit):
    page = explained(apps, visit)
    ask(page, "Z czego to się składa?")
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator(".dk-toc li")).to_have_count(3)  # a form that nobody knows is not a card
    card(page, "Kto z kim rozmawia")
    expect(sheet.locator(".ev-s")).to_have_count(3)
    expect(sheet.locator(".ev-t")).to_have_count(2)  # a line to a part that is not there is not drawn either
    page.locator("#woNextB").click()
    expect(sheet.locator(".bk-src mark")).to_have_count(1)
    expect(sheet.locator(".bk-notes li")).to_have_text("Zbiór numerów już obsłużonych.")
    page.locator("#woNextB").click()
    expect(sheet.locator(".bk-list li")).to_have_count(2)
    page.locator("#woWorldB").click()  # the world of the same question is made on request, and the deck stays
    page.locator("#woStage").get_by_role("button").first.click()
    expect(page.locator("#woStage")).to_contain_text("Garderoba przed premierą")
    page.locator("#woShowB").click()
    expect(sheet.locator(".bk-list li")).to_have_count(2)  # the way back leads to the very card
    page.keyboard.press("Home")
    expect(sheet.locator(".dk-toc li")).to_have_count(3)
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Notatki").first.click()
    expect(page.locator("#exText")).to_have_value(re.compile(r"sklep → PaymentGateway: zwrot 1042[\s\S]*`self\.done`: Zbiór numerów"))


def told(page) -> list:
    """What the model was asked, one text for each explanation."""
    asked = []
    page.on("request", lambda r: asked.append(json.loads(r.post_data)["prompt"]) if r.url.endswith("/api/generate") and asks(json.loads(r.post_data)["prompt"]) else None)
    return asked


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_typed_topic_is_explained_in_the_way_picked_beforehand(apps, visit, wide, high):
    """No story: the same small task without the thing and with it. The lesson is one button further."""
    page = visit(apps.lector + "/", wide, high, storage=cfg(tell="aim"))
    asked = told(page)
    page.keyboard.press("n")
    ways = the_ways(page)
    expect(ways.locator(".dk-ways [aria-pressed=true]")).to_have_text("Sam dobierz")
    ways.get_by_role("button", name="Prosto").click()
    expect(ways).to_contain_text("Bez historyjek")
    page.locator("#nwIn").fill("co mi daje oop")
    expect(page.locator("#nwLesson")).to_be_visible()
    page.locator("#nwGo").click()
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator(".dk-toc li")).to_have_count(2)  # a comparison with one side is not drawn
    expect(sheet.locator(".sh-came")).to_have_count(0)  # nobody replied, so there is nothing to sort
    page.locator("#dkTune").click()
    expect(page.locator("#dkWay")).to_contain_text("Prosto")
    card(page, "Ta sama wypłata")
    expect(sheet.locator(".bk-pair figure")).to_have_count(2)
    expect(sheet.locator(".bk-pair mark")).to_have_text(["-= 200", "wyplac"])
    expect(sheet.locator(".bk-end").last).to_contain_text("✓")
    expect(sheet.locator("dfn")).to_have_count(0)  # "n" is a term, "nieco" is not
    assert len(asked) == 1 and "has chosen SIMPLE" in asked[0] and "There is no reply" in asked[0] and "ASKS: co mi daje oop" in asked[0]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#dkWay").click()
    page.locator("#dkMenu").get_by_role("button", name="Twarde dane").click()  # the other way grows beside the first one
    expect(sheet.locator(".dk-toc")).to_contain_text("Od 10. roku malejąca jest niższa")
    assert len(asked) == 2 and "has chosen HARD DATA" in asked[1]


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_who_knows_the_topic_gets_a_summary_to_refresh_it(apps, visit, wide, high):
    """Before a conversation: every main term on one page, what is confused with what, and what people ask. Nothing from the start."""
    page = visit(apps.lector + "/", wide, high, storage=cfg())
    asked = told(page)
    page.keyboard.press("n")
    the_ways(page).get_by_role("button", name="Przypomnij").click()
    expect(page.locator("#nwWay")).to_contain_text("Bez tłumaczenia od zera")
    page.locator("#nwIn").fill("oop")
    page.locator("#nwGo").click()
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator(".dk-sec")).to_have_count(5)  # one page: the cover, three cards, what stays; a formula that is a program is no card
    assert len(asked) == 1 and "has chosen REMIND ME" in asked[0]
    terms = sheet.locator(".df-terms > div")
    expect(terms).to_have_count(3)
    expect(terms.nth(1)).to_contain_text("reguła stoi w jednym miejscu")
    sheet.get_by_role("button", name="Zasłoń i sprawdź się").click()
    expect(terms.nth(1).locator("dd")).to_be_hidden()
    terms.nth(1).get_by_role("button", name="enkapsulacja").click()
    expect(terms.nth(1).locator("dd")).to_be_visible()
    expect(terms.nth(0).locator("dd")).to_be_hidden()
    answer = sheet.locator(".df-q div").first
    expect(answer).to_be_hidden()
    sheet.locator(".df-q summary").first.click()
    expect(answer).to_contain_text("Interfejs opisuje zdolność.")
    knob = sheet.locator(".df-knob input")
    expect(sheet.locator(".df-res b")).to_have_text("6")
    expect(sheet.locator(".df-say")).to_have_text("Tu jeszcze wystarczy if.")
    expect(sheet).to_contain_text("Przesuń liczbę wariantów.")
    knob.fill("8")
    expect(sheet.locator(".df-res b")).to_have_text("16")
    expect(sheet.locator(".df-say")).to_have_text("Tu warunki zaczynają boleć.")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_a_mix_of_ones_own_is_kept_and_asked_for(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    asked = told(page)
    page.keyboard.press("n")
    pick = the_ways(page)
    pick.get_by_role("button", name="Mój zestaw").click()
    mix = pick.locator(".dk-mix")
    mix.get_by_role("button", name="Krótko").click()
    mix.get_by_role("button", name="Pułapki").click()
    mix.get_by_role("button", name="Na co dzień").click()
    page.reload()
    page.keyboard.press("n")
    expect(pick).to_contain_text("Mój zestaw")  # kept, and said in one line again
    page.locator("#nwIn").fill("indeksy w bazie")
    page.locator("#nwGo").click()
    expect(page.locator("#woStage .dk-toc li").first).to_be_visible()
    assert len(asked) == 1 and 'wants these angles first, in this order: "traps"' in asked[0] and "Then 2 or 3 cards" in asked[0]


def test_explanations_saved_before_the_cards_open_as_cards(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    old = page.evaluate("""() => dkSaved({blocks: [{block: 'text', h: 'Po co to', t: 'Regułę zmieniasz raz.'}, {block: 'steps', h: 'Jak', items: [{t: 'Zapisz.', code: '', ok: ''}]}, {block: 'wymyślony'}],
        parts: [{id: 'a', n: 'sklep', is: 'prosi', f: 'stall', at: [0, 0]}, {id: 'b', n: 'bank', is: 'oddaje', f: 'bank', at: [1, 0]}], cases: [{id: 'x', l: 'dziś', end: 'raz', ok: true}],
        steps: [{title: 'Sklep prosi', lines: [{t: 'Bank oddaje.', s: 0}], do: [{go: ['a', 'b'], t: 'zwrot'}], in: ['x']}]}).map(c => [c.a, c.lv.mid.h, c.lv.mid.b && c.lv.mid.b.block, c.lv.mid.say])""")
    assert [o[:3] for o in old] == [["core", "Po co to", None], ["do", "Jak", "steps"], ["how", old[2][1], "run"]] and old[0][3] == "Regułę zmieniasz raz."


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
    sheet = page.locator("#woStage .wo-sc.dk")
    expect(sheet.locator(".dk-toc li")).to_have_count(2)  # one point is not a line
    card(page, "Od 10. roku")
    chart = sheet.locator(".bk-line svg")
    expect(chart.locator("path.ln")).to_have_count(2)
    expect(chart.locator("text.nm")).to_have_text(["tu się zrównują", "równa", "malejąca"])
    box = chart.bounding_box()
    page.mouse.move(box["x"] + box["width"] * .4, box["y"] + box["height"] / 2)
    expect(sheet.locator(".bk-tip")).to_contain_text("malejąca: 2827")
    sheet.locator(".bk-nums summary").click()
    expect(sheet.locator(".bk-nums tr")).to_have_count(4)
    expect(sheet.locator(".bk-from")).to_have_text("Policzone z podanych liczb")
    page.locator("#woNextB").click()
    expect(sheet.locator(".bk-from")).to_have_text(re.compile("^Z pamięci modelu"))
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
    expect(page.locator("#woNext")).to_contain_text("Jak to wdrożyć?")
    expect(page.locator("#woStage .dk-toc")).to_contain_text("Ta sama wypłata")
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


def test_options_are_compared_by_their_own_measures(apps, visit):
    """What is no part of a program receives and sends nothing: it has what it costs and what it gives, the same for each."""
    page = visit(apps.lector + "/", 1440, 900, storage=cfg())
    page.route("**/api/every?*", lambda route: route.fulfill(json={"items": []}))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text(LAST)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator("#woNext")).to_contain_text("Co po restarcie?")
    page.locator("#woQ").fill("opisz te trzy opcje po kolei")
    page.locator("#woQ").press("Enter")
    things = page.locator("#woStage .ev-i")
    expect(things).to_have_count(3)
    for i in range(3):
        expect(things.nth(i).locator("dt")).to_have_text(["Koszt", "Po restarcie"])
    expect(things.nth(1).locator("dd")).to_have_text(["1 dzień pracy", "numery zostają"])
    expect(page.locator("#woStage")).not_to_contain_text("Wysyła")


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


def test_a_scene_of_the_world_is_drawn_and_its_moving_picture_stays_one_click_away(apps, visit):
    page = explained(apps, visit, tell="world")
    asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and asked.append(json.loads(r.post_data)["prompt"]))
    expect(page.locator("#woStage h1")).to_contain_text("bramka nie poznawała żądania")
    page.keyboard.press("ArrowRight")
    pic = page.locator("#woStage .wo-pic").last
    expect(pic.locator(".wd svg text").first).to_be_visible()
    drawn = [x for x in asked if x.startswith("SKETCH")]  # a slow computer may still have sent the question for the World itself
    assert drawn and all("Garderoba przed premierą" in x and "stands for" in x for x in drawn)
    expect(pic.locator(".wo-play")).to_be_hidden()
    pic.get_by_role("button", name="Ruchomy obrazek").click()
    expect(pic.locator(".wo-play")).to_be_visible()
    expect(pic.locator(".wd")).to_be_hidden()
    pic.get_by_role("button", name="Rysunek").click()
    expect(pic.locator(".wd svg")).to_be_visible()
    page.wait_for_timeout(500)
    page.reload()
    page.locator(".tk-stamp").last.click()  # it is kept with the scene, nobody is asked again
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woStage .wo-pic").last.locator(".wd svg")).to_be_visible()


def test_a_scene_keeps_only_its_moving_picture_when_drawings_are_off(apps, visit):
    page = explained(apps, visit, tell="world", draw=False)
    expect(page.locator("#woStage h1")).to_contain_text("bramka nie poznawała żądania")
    page.keyboard.press("ArrowRight")
    pic = page.locator("#woStage .wo-pic").last
    expect(pic.locator(".wo-play")).to_be_visible()
    expect(pic.locator(".wd-alt, .wd")).to_have_count(0)
