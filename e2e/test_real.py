"""Concretes: the real things by name, at once, without basics and without a story. One button beside every question field and under every
answer. A remark puts the same answer right in its place, and a name that the model does not know is looked up, never handed back."""
import json
import re

import pytest
from playwright.sync_api import expect


def new(apps, visit, wide=1440, high=900, **cfg):
    page = visit(apps.lector + "/", wide, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, **cfg})})
    expect(page.locator("#tkTurns").first).not_to_be_empty()
    page.keyboard.press("n")
    expect(page.locator("#nwIn")).to_be_visible()
    return page


def bodies(page, path="/api/generate"):
    out = []
    page.on("request", lambda r: r.url.endswith(path) and out.append(json.loads(r.post_data)))
    return out


def concretes(page, words="narzędzia agentowe"):
    page.locator("#nwIn").fill(words)
    page.locator("#nwReal").click()
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator(".rl-foot")).to_be_visible()
    return shot


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_real_things_by_name_with_a_scheme_and_a_comparison(apps, visit, wide, high):
    page = new(apps, visit, wide, high)
    asked = bodies(page)
    shot = concretes(page)
    expect(shot.locator("h3")).to_have_text("Weź Nocnik: z ticketu robi pull request za 20 USD miesięcznie.")
    expect(shot.locator(".rl-x")).to_have_count(3)
    assert asked[0]["web"] is True and "taught the basics" in asked[0]["prompt"]
    expect(shot).to_contain_text("Sprawdzone w sieci")
    assert "Zaraz sprawdzę" not in shot.inner_text()  # what it says before it searches is no part of the answer
    table = shot.locator(".rl-side table")
    if wide > 500:
        expect(table.locator("tbody tr")).to_have_count(3)
        expect(table.locator("tr.on")).to_contain_text("Nocnik")
        bars = [b.bounding_box()["width"] for b in table.locator(".rl-bar").all()]
        assert bars[2] > bars[0] * 2 > bars[1]  # 45, 20 and 0 are seen as amounts
    else:
        expect(table).to_be_hidden()  # there is no room beside each other: the values stand at each thing
        expect(shot.locator(".rl-x").first.locator(".rl-v")).to_contain_text("20 USD/mies.")
    links = shot.locator(".rl a").evaluate_all("l => l.map(a => a.href)")
    assert links == ["https://example.com/nocnik"] * 2  # and nothing that would run
    svg = shot.locator(".plate svg")
    box = svg.bounding_box()
    assert box["width"] > (290 if wide < 500 else 560) and "02:00" in svg.get_attribute("aria-label")
    small = shot.locator(".plate").evaluate("p => Math.min(...[...p.shadowRoot.querySelectorAll('text')].map(t => parseFloat(getComputedStyle(t).fontSize) * p.shadowRoot.querySelector('svg').getBoundingClientRect().width / p.shadowRoot.querySelector('svg').viewBox.baseVal.width))")
    assert small >= 11
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_a_remark_puts_the_same_answer_right_and_the_old_one_comes_back(apps, visit):
    page = new(apps, visit)
    asked = bodies(page)
    shot = concretes(page, "opisz agentic development")
    expect(shot.get_by_role("button", name="Popraw to")).to_have_attribute("aria-pressed", "true")  # what is typed here narrows it
    shot.locator("textarea").fill("chodzi mi o agentów, którzy pracują w nocy")
    shot.locator("textarea").press("Enter")
    expect(shot.locator(".sx-wait")).to_contain_text(re.compile("Poprawiam według uwagi|nocne agenty cennik"))  # and as soon as it searches, what for
    expect(shot.locator("h3")).to_have_text("Na noc weź Nocnik: o 02:00 pisze kod w chmurze, a rano czeka pull request.")
    expect(shot.locator(".rl-foot")).to_be_visible()
    expect(shot.locator(".rl-x")).to_have_count(2)
    expect(shot.locator(".sx-notes")).to_contain_text("pracują w nocy")
    assert "Weź Nocnik: z ticketu" in asked[1]["prompt"] and "the last one counts most" in asked[1]["prompt"]
    assert shot.locator(".sx-tab").filter(has_text="chodzi mi").count() == 0 and page.locator("#tkTurns .sx").count() == 1  # no branch, no second answer
    shot.get_by_role("button", name="Poprzednia wersja").click()
    expect(shot.locator("h3")).to_contain_text("Weź Nocnik: z ticketu")
    shot.get_by_role("button", name="Nowsza wersja").click()
    expect(shot.locator("h3")).to_contain_text("Na noc weź")
    page.wait_for_timeout(500)
    page.reload()
    page.locator("#tkList .tk-row").filter(has_text="opisz agentic").first.click()
    page.locator("#tkTurns .sx-fold").click()
    expect(shot.locator(".rl-x")).to_have_count(2)
    expect(shot.get_by_role("button", name="Poprzednia wersja")).to_be_visible()  # both are kept with the conversation


def test_one_named_thing_is_shown_by_its_pieces(apps, visit):
    page = new(apps, visit)
    shot = concretes(page, "co to jest Nocnik")
    expect(shot.locator(".rl.one .rl-x")).to_have_count(4)
    expect(shot.locator(".rl-x").nth(3)).to_contain_text("Scalacz")
    expect(shot.locator(".rl-foot")).to_contain_text("Dla kogo")


def test_the_button_stands_beside_every_question_and_under_every_answer(apps, visit):
    page = visit(apps.lector + "/", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkReal")).to_have_text("Konkrety")
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator("h3")).to_contain_text("Bramka pamięta numer")
    names = shot.locator(".sx-tab").all_inner_texts()
    assert names[:3] == ["Sedno", "Konkrety", "Przykład"]
    shot.get_by_role("button", name="Konkrety", exact=True).click()
    expect(shot.locator(".rl-x")).to_have_count(3)
    shot.get_by_role("button", name="Sedno", exact=True).click()
    expect(shot.locator("h3")).to_contain_text("Bramka pamięta numer")
    page.locator("#tkQ").fill("jakie są narzędzia do tego?")  # asked in words, without the button
    page.locator("#tkQ").press("Enter")
    expect(shot.locator(".rl-x")).to_have_count(3)


def test_an_answer_in_words_is_corrected_in_its_place_too(apps, visit):
    page = visit(apps.lector + "/", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    asked = bodies(page)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator(".sx-pic svg")).to_be_visible()
    before = shot.locator(".sx-tab").count()
    expect(shot.get_by_role("button", name="Zapytaj dalej")).to_have_attribute("aria-pressed", "true")
    shot.locator("textarea").fill("popraw drugi krok, jest niejasny")
    expect(shot.get_by_role("button", name="Popraw to")).to_have_attribute("aria-pressed", "true")  # it is seen before it is sent
    shot.locator("textarea").press("Enter")
    expect(shot.locator(".sx-notes")).to_contain_text("popraw drugi krok")
    fix = [a["prompt"] for a in asked if "THIS IS A CORRECTION" in a["prompt"]]
    assert len(fix) == 1 and "Bramka pamięta numer" in fix[0].split("<your_answer>")[1] and "word for word" in fix[0]
    assert shot.locator(".sx-tab").count() == before


def test_a_name_that_is_not_known_is_looked_up_in_every_way_of_answering(apps, visit):
    page = new(apps, visit)
    asked = bodies(page)
    page.locator("#nwIn").fill("do czego służy Nieznajka?")
    page.locator("#nwGo").click()
    expect(page.locator("#tkTurns .sx h3")).to_have_text("Nieznajka to dodatek do Jiry.")
    assert asked[0]["web"] is True and "Never write that they have not said what it is" in asked[0]["prompt"]


def test_without_the_web_it_says_so_and_nothing_is_searched(apps, visit):
    page = new(apps, visit, web=False)
    asked = bodies(page)
    shot = concretes(page)
    expect(shot).to_contain_text("Z pamięci modelu, niesprawdzone w sieci")
    assert "web" not in asked[0] and "You cannot search now" in asked[0]["prompt"]


def test_the_map_has_the_button_too(apps, visit):
    page = visit(apps.archlens + "/", storage={"archlens.lang": "pl"})
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    button = page.locator("#askReal")
    expect(button).to_be_visible()
    button.click()
    expect(page.locator("#say .rl-x")).to_have_count(3)
    expect(page.locator("#say")).to_contain_text("Sprawdzone w sieci")
