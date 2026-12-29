import re

import pytest
from conftest import part
from playwright.sync_api import expect


def test_the_map_shows_the_change(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    expect(page.locator("#listChanges")).to_contain_text("1")


def test_the_settings_say_which_version_runs(apps, visit):
    page = visit(apps.archlens + "/")
    page.locator("#openSets").click()
    expect(page.locator("#sets")).to_contain_text(re.compile(r"[0-9a-f]{7}\b"))


def test_the_form_of_an_answer_is_chosen_here_and_holds_in_lector_too(apps, visit):
    page = visit(apps.archlens + "/")
    page.locator("#openSets").click()
    sets = page.locator("#sets")
    sets.get_by_role("button", name="Sam tekst").click()
    expect(sets).to_contain_text("Same słowa, kod i tabele. Najszybciej.")
    pictures = sets.get_by_role("switch", name="Rysunki na temat")
    expect(pictures).to_have_attribute("aria-checked", "true")
    with page.expect_response("**/api/settings"):
        pictures.click()
    expect(pictures).to_have_attribute("aria-checked", "false")
    lector = visit(apps.lector + "/", locale="pl")
    lector.locator("#setsB").click()
    part(lector, "Krótkie odpowiedzi")
    expect(lector.locator("#setsView").get_by_role("button", name="Sam tekst")).to_have_attribute("aria-pressed", "true")
    expect(lector.locator("#setsView").get_by_role("switch", name="Rysunki na temat")).to_have_attribute("aria-checked", "false")
    lector.locator("#setsView").get_by_role("button", name="Schematy", exact=True).click()
    page.reload()
    page.locator("#openSets").click()
    expect(sets.get_by_role("button", name="Schematy")).to_have_attribute("aria-pressed", "true")


def test_a_drawing_that_failed_says_why_and_can_be_asked_for_again(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    asked = []

    def answer(route):
        asked.append(route.request.post_data_json)
        route.fulfill(body='{"error": "Usage limit reached. It starts again 3pm."}\n')

    page.route("**/api/draw", answer)
    page.locator("#askQ").fill("Skąd wiadomo, że zwrot już był?")
    page.locator("#askDraw").click()
    toast = page.locator("#toast")
    expect(toast).to_contain_text("Plan doszedł do limitu. Ruszy znowu: 3pm.")
    with page.expect_response("**/api/draw"):
        toast.get_by_role("button", name="Spróbuj ponownie").click()
    assert len(asked) == 2 and asked[0]["question"] == asked[1]["question"] and asked[0]["picks"] == asked[1]["picks"]


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_what_the_agent_does_while_it_draws_can_be_read(apps, visit, wide, high):
    """The line lay under the switch of the levels, so a drawing that took a minute looked like nothing at all."""
    page = visit(apps.archlens + "/", wide, high)
    expect(page.locator("#lift")).to_be_visible()
    page.route("**/api/draw", lambda route: None)  # it goes on drawing
    page.locator("#askQ").fill("Skąd wiadomo, że zwrot już był?")
    page.locator("#askDraw").click()
    line = page.locator(".bd-work")
    expect(line).to_contain_text("Agent rozgląda się po mapie")
    assert line.evaluate("""e => { const r = e.getBoundingClientRect(); return [.1, .5, .9].every(x => e.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2))) }""")
    page.locator("#askDraw").click()
    expect(line).to_be_hidden()


def scene(page, name):
    page.locator("#lensSlot").get_by_role("button", name=name).click()
    expect(page.locator("#scene")).to_be_visible()
    page.wait_for_function("!document.querySelector('#scene').getAnimations().length")


BEHIND = r"""name => { const c = [...document.querySelectorAll('#world .card')].find(x => x.querySelector('.cname').textContent.replace(/\W/g, '') === name).getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(), v = document.querySelector('#viewport').getBoundingClientRect();
  const beside = c.left >= s.right - 1 || c.bottom <= s.top + 1; return beside && c.top >= v.top - 1 && c.right <= v.right + 1 }"""


@pytest.mark.parametrize("width, height", [(1440, 900), (1000, 760), (390, 844)])
def test_a_scene_hides_no_card_it_talks_about(apps, visit, width, height):
    page = visit(apps.archlens + "/", width, height)
    scene(page, "Oprowadź mnie")
    page.wait_for_function(BEHIND, arg="PaymentGateway")
    if width == 1440:  # there is room for all of the map, so all of it is seen
        page.wait_for_function(BEHIND, arg="OrderService")


@pytest.mark.parametrize("width, height", [(1440, 900), (390, 844), (360, 640), (844, 390)])
def test_the_buttons_of_a_scene_can_be_pressed_on_every_screen(apps, visit, width, height):
    page = visit(apps.archlens + "/", width, height)
    scene(page, "Gdzie jest Order")
    covered = page.evaluate("""() => { const box = document.querySelector('#scene').getBoundingClientRect();
      return [...document.querySelectorAll('#scene footer button:not(:disabled)')].filter(b => { const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.bottom > box.bottom + 1 || !top || top.closest('button') !== b }).map(b => b.dataset.act) }""")
    assert covered == []
    page.locator("#scene [data-act=next]").click()
    expect(page.locator("#scene .sc-steps li").nth(1)).to_have_class("on")
    if width < 620:  # the menu, the views, the search and the settings of the view share one line
        tops = page.evaluate("['#openLeft', '#openSearch', '#openView'].map(q => Math.round(document.querySelector(q).getBoundingClientRect().top))")
        assert len(set(tops)) == 1


def test_a_question_answered_in_words_leaves_no_old_scene_beside_it(apps, visit):
    page = visit(apps.archlens + "/", 1000, 760)
    scene(page, "Gdzie jest Order")
    page.locator("#askQ").fill("dlaczego refund może pójść dwa razy")
    expect(page.locator("#hint")).to_contain_text("krótka odpowiedź od razu tutaj")
    page.locator("#askQ").press("Enter")
    expect(page.locator("#say .sx-say")).to_contain_text("odpowiedź nie doszła")
    expect(page.locator("#scene")).to_be_hidden()
    assert page.locator("#viewport").bounding_box()["width"] > 250


@pytest.mark.parametrize("width, height", [(1440, 900), (390, 844)])
def test_the_empty_flow_says_in_whole_lines_what_to_do(apps, visit, width, height):
    page = visit(apps.archlens + "/", width, height)
    page.locator("#viewFlow").click()
    box = page.locator(".fempty")
    expect(box).to_be_visible()
    size = box.bounding_box()
    assert size["width"] > size["height"] * 2 and size["x"] >= 0 and size["x"] + size["width"] <= width


def test_a_server_that_is_gone_and_an_answer_that_broke_off_are_said(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    page.route("**/api/shot", lambda route: route.abort())
    page.locator("#askSend").click()
    expect(page.locator("#say")).to_contain_text("archlens nie odpowiada")
    page.route("**/api/draw", lambda route: route.fulfill(body=""))
    page.get_by_role("button", name="Narysuj na mapie").first.click()
    expect(page.locator("#toast")).to_contain_text("Odpowiedź się urwała")


def test_the_map_takes_its_room_back_when_the_answer_is_closed(apps, visit):
    page = visit(apps.archlens + "/", 1440, 900)
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    middle = """() => { const v = document.querySelector('#viewport').getBoundingClientRect(), all = [...document.querySelectorAll('#world .card')].map(c => c.getBoundingClientRect()), a = Math.min(...all.map(r => r.left)), b = Math.max(...all.map(r => r.right)); return Math.abs((a + b) / 2 - (v.left + v.right) / 2) < v.width * .12 }"""
    page.wait_for_function(middle)
    page.locator("#askSend").click()
    expect(page.locator("#say .sx-say ol")).to_be_visible()
    page.wait_for_function(middle)
    page.locator("#say").get_by_role("button", name="Jadę dalej").click()
    expect(page.locator("#right")).to_be_hidden()
    page.wait_for_function(middle)
