"""archlens and Lector are one program with two pages: what lists, sets and asks looks the same in both (archlens/archlens/web/program.css),
and only what is shown, the map or an explanation, has the look that was chosen for it."""
import json

import pytest
from playwright.sync_api import expect
from conftest import part
from test_explain import talk

PL = {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})}
# a part of the program: how archlens writes it, how Lector does, and what may differ
PARTS = {
    "the button that does it": ('<button class="pill k">Dalej</button>', '<button class="btn">Dalej</button>'),
    "a button": ('<button class="pill">Dalej</button>', '<button class="sm">Dalej</button>'),
    "a sign alone": ('<button class="ib">+</button>', '<button class="q">+</button>'),
    "a row of choices": ('<div class="seg"><button>Dalej</button></div>', '<div class="seg"><button>Dalej</button></div>'),
    "a switch that is off": ('<button class="switch" aria-checked="false"></button>', '<button class="sw" aria-checked="false"></button>'),
    "a switch that is on": ('<button class="switch" aria-checked="true"></button>', '<button class="sw" aria-checked="true"></button>'),
    "a field": ('<input class="line">', '<input class="fld">'),
    "a field with room": ('<textarea class="line">Dalej</textarea>', '<textarea class="wr">Dalej</textarea>'),
}
INSIDE = {"what may be chosen": '<button aria-pressed="false">Dalej</button>', "what is chosen": '<button aria-pressed="true">Dalej</button>'}
SEEN = """e => { const s = getComputedStyle(e), b = getComputedStyle(e, '::before'); return { high: e.tagName === 'TEXTAREA' ? '' : s.height, line: s.borderTopWidth, edge: s.borderTopColor, round: s.borderTopLeftRadius,
  paper: s.backgroundColor, ink: s.color, face: s.fontFamily, size: s.fontSize, weight: s.fontWeight, room: s.paddingLeft + ' ' + s.paddingTop, shadow: s.boxShadow, knob: b.width + b.backgroundColor }; }"""
MADE = "html => { const box = document.createElement('div'); box.id = 'probe'; box.innerHTML = html; document.body.append(box); const seen = (%s)(box.querySelector('.probed') || box.firstElementChild); box.remove(); return seen; }" % SEEN


def both(apps, visit, **more):
    archlens, lector = visit(apps.archlens + "/", 1440, 900, **more), visit(apps.lector + "/", 1440, 900, storage=PL, **more)
    expect(archlens.locator("#world")).to_contain_text("PaymentGateway")
    expect(lector.locator("#setsB")).to_be_visible()
    return archlens, lector


@pytest.mark.parametrize("scheme", ["light", "dark"])
def test_a_part_of_the_program_looks_the_same_in_both(apps, visit, scheme):
    archlens, lector = both(apps, visit, color_scheme=scheme)
    for name, (here, there) in PARTS.items():
        assert archlens.evaluate(MADE, here) == lector.evaluate(MADE, there), name
    for name, inside in INSIDE.items():
        choice = '<div class="seg">' + inside.replace("<button", '<button class="probed"') + "</div>"
        assert archlens.evaluate(MADE, choice) == lector.evaluate(MADE, choice), name


@pytest.mark.parametrize("scheme", ["light", "dark"])
def test_the_frame_stands_where_it_stands_in_the_other(apps, visit, scheme):
    """Somebody who goes from one page to the other finds the name, the lists and the settings where they were."""
    archlens, lector = both(apps, visit, color_scheme=scheme)
    say = "([box, name, star, sets]) => { const of = q => document.querySelector(q), s = q => getComputedStyle(of(q)), r = q => of(q).getBoundingClientRect(); return { " \
          "page: [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color, getComputedStyle(document.body).fontFamily], " \
          "side: [r(box).width, s(box).backgroundColor, s(box).borderRightWidth, s(box).borderRightColor], " \
          "name: [r(name).x, r(name).y, r(name).height, s(name).fontFamily, s(name).fontSize, s(name).fontWeight, s(name).color], star: [r(star).width, s(star).backgroundColor], " \
          "sets: [r(sets).x, r(sets).height, innerHeight - r(sets).bottom, s(sets).fontSize, s(sets).fontWeight, s(sets).borderRadius] }; }"
    assert archlens.evaluate(say, ["#left", ".brand", ".brand .logo", "#openSets"]) == lector.evaluate(say, [".side", ".side .sd-logo", ".side .sd-logo i", "#setsB"])


def test_light_or_dark_is_one_choice_for_both(apps, visit):
    """It is chosen in either of them, and what is shown stays on its paper."""
    archlens, lector = both(apps, visit, color_scheme="light")
    papers = "['body', '#viewport'].map(q => getComputedStyle(document.querySelector(q)).backgroundColor)"
    light, paper = archlens.evaluate(papers)
    archlens.locator("#openSets").click()
    choice = archlens.locator("#sets").get_by_role("group", name="Program")
    with archlens.expect_response("**/api/settings"):
        choice.get_by_role("button", name="Ciemny").click()
    dark, still = archlens.evaluate(papers)
    assert dark != light and still == paper
    lector.reload()
    expect(lector.locator("html")).to_have_attribute("data-app", "dark")
    assert lector.evaluate("getComputedStyle(document.body).backgroundColor") == dark
    lector.locator("#setsB").click()
    part(lector, "Wygląd i język")
    with lector.expect_response("**/api/settings"):
        lector.get_by_role("button", name="Jasny", exact=True).click()
    archlens.reload()
    expect(archlens.locator("#world")).to_contain_text("PaymentGateway")
    assert archlens.evaluate(papers) == [light, paper]


def test_a_look_changes_what_is_shown_and_nothing_around_it(apps, visit):
    page = visit(apps.archlens + "/", 1440, 900, color_scheme="light")
    page.locator("#world .card").first.click()
    expect(page.locator("#inspector h2")).to_be_visible()
    # what stands in the frame, and the same sign on both sides of it
    around = "['#left', '#head', '#right', '#ask', '#askSend', '#lift', '#crumbs', '#inspector h2', '#inspector .chip', '#left .pl'].map(q => { const s = getComputedStyle(document.querySelector(q)); " \
             "return [q, s.backgroundColor, s.color, s.borderTopLeftRadius, s.borderTopColor, s.fontFamily, s.fontSize].join(' ') })"
    shown = "['#world .card', '#world .ki', '#viewport'].map(q => { const s = getComputedStyle(document.querySelector(q)); return [s.backgroundColor, s.borderTopColor, s.borderTopLeftRadius, s.fontFamily].join(' ') })"
    page.locator("#openSets").click()
    looks = page.locator("#sets").get_by_role("group", name="Wygląd")
    page.locator("#sets").get_by_role("group", name="Program").get_by_role("button", name="Jasny").click()  # Night alone would make the program dark
    frame, collage = page.evaluate(around), page.evaluate(shown)
    looks.get_by_role("button", name="Nocny").click()
    expect(page.locator("html")).to_have_attribute("data-look", "grafit")
    expect(page.locator("#world svg.sheets")).to_have_count(0)
    assert page.evaluate(around) == frame and page.evaluate(shown) != collage
    looks.get_by_role("button", name="Okulary AR").click()  # black is what cannot be seen there, so all of it is black
    assert page.evaluate("['body', '#left', '#head', '#right', '#viewport'].map(q => getComputedStyle(document.querySelector(q)).backgroundColor)") == ["rgb(0, 0, 0)"] * 5


def test_the_map_inside_lector_follows_the_page_it_stands_in(apps, visit):
    page = talk(apps, visit, theme="dark")
    page.locator("#tkTurns .tk-a").last.locator(".tk-map").click()
    inside = page.frame_locator(".wo-frame")
    expect(inside.locator("#world .card").first).to_be_visible(timeout=20_000)
    expect(inside.locator("html")).to_have_attribute("data-app", "dark")
    colour = "e => getComputedStyle(e).backgroundColor"
    assert inside.locator("#hud").evaluate(colour) == "rgb(39, 40, 43)" and inside.locator("#viewport").evaluate(colour) == "rgb(247, 244, 237)"
