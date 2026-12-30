"""Slides that a model composes: the plan stands before them, every element at the place that was chosen for it, and the narrator lights the part that is spoken about."""
import json
import os

import decks
import pytest
from playwright.sync_api import expect
from test_promises import VOICE
from test_slides_places import CFG

USAGE = '\n\n@@USAGE {"inputTokens":1,"outputTokens":1}'
TOPIC = "Dlaczego drugi zwrot nie wychodzi?"
# elements that cover each other, and those whose content does not fit
WRONG = """() => { const els = [...document.querySelectorAll('.sg-stage>.sg-el')].map(e => ({ id: e.dataset.el, tool: e.dataset.tool, r: e.getBoundingClientRect(), long: !!e.querySelector(':scope>.sg-fit.long') })), out = [];
  for (const a of els) { if (a.long) out.push(a.id + ' is too long'); if (!a.r.width || !a.r.height) a.tool !== 'frame' && out.push(a.id + ' is empty');
    for (const b of els) if (a.id < b.id && a.tool !== 'frame' && b.tool !== 'frame' && a.r.left < b.r.right - 2 && b.r.left < a.r.right - 2 && a.r.top < b.r.bottom - 2 && b.r.top < a.r.bottom - 2) out.push(a.id + ' covers ' + b.id); }
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide'); return out; }"""


def watch(apps, visit, wide=1440, high=900, hold=None, **cfg):
    """The slides of the invented deck. hold: a step ('plan' or 'write') that is answered only when the test says so."""
    page = visit("about:blank", wide, high)
    page.context.add_init_script(VOICE)
    page.context.add_init_script("if (localStorage.getItem('lector.v1.cfg') === null) localStorage.setItem('lector.v1.cfg', %s)" % json.dumps(json.dumps({**CFG, "before": False, **cfg})))
    page.goto(apps.lector + "/")
    page.asked, page.held = [], []

    def answer(route):
        asked = route.request.post_data_json["prompt"]
        page.asked.append(asked)
        step = "plan" if "You are now the director" in asked else "write" if "exactly 9 slide lines" in asked else ""
        go = lambda: route.fulfill(content_type="text/plain; charset=utf-8", body=decks.answer(asked) + USAGE)
        page.held.append(go) if step == hold else go()
    page.route("**/api/generate", answer)
    page.keyboard.press("n")
    page.locator("#nwIn").fill(TOPIC)
    page.locator("#nwSlides").click()
    return page


def shoot(page, name):
    if os.environ.get("E2E_SHOTS"):
        page.screenshot(path=f"{os.environ['E2E_SHOTS']}/stage-{name}.png")


@pytest.mark.parametrize("wide, high, look", [(1440, 900, "kolaz"), (1440, 900, "klar"), (390, 844, "kolaz")])
def test_every_element_stands_at_its_place(apps, visit, wide, high, look):
    page = watch(apps, visit, wide, high, look=look)
    expect(page.locator("#count")).to_have_text("1 z 9", timeout=20_000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    wrong = []
    for n, (plan, _) in enumerate(decks.DECK, 1):
        expect(page.locator("#count")).to_have_text(f"{n} z 9")
        expect(page.locator(".sg-stage>.sg-el")).to_have_count(sum(e["tool"] != "arrow" for e in plan["els"]))
        page.wait_for_timeout(250)
        shoot(page, f"{look}-{wide}-{n}")
        wrong += [f"{n}: {x}" for x in page.evaluate(WRONG)]
        page.keyboard.press("ArrowRight")
    assert not wrong, wrong


def test_the_plan_stands_before_the_slides(apps, visit):
    page = watch(apps, visit, hold="write")
    plan = page.locator("#planView")
    expect(plan.locator(".pv-list li")).to_have_count(9)
    expect(plan.locator("li").first).to_contain_text("Drugi zwrot nie wychodzi")
    expect(plan.locator("li").nth(1)).to_contain_text("Prośba idzie ze sklepu przez bramkę do banku")
    expect(plan.locator("li").nth(1).locator(".pv-stage>i")).to_have_count(5)  # the title, the graph, a remark, a word and the points, each at its place
    expect(plan.locator("li").nth(1)).to_contain_text("Schemat")
    expect(plan.locator("li button").first).to_be_disabled()  # it is not written yet
    expect(plan).to_contain_text("zwrot 1042 na 250 zł")
    shoot(page, "plan")
    assert len(page.asked) == 2 and "You are now the director of these slides" in page.asked[0] and "- graph (6×3 or more)" in page.asked[0]
    assert "<<<BOARD" in page.asked[1] and "exactly 9 slide lines" in page.asked[1] and "Slides: exactly 9." in page.asked[1]
    assert "- timeline: {" in page.asked[1] and "- memo: {" not in page.asked[1]  # only the tools of the plan are explained to the writer
    page.held.pop()()
    expect(page.locator("#count")).to_have_text("1 z 9")
    expect(plan).to_have_count(0)


def test_a_remark_changes_the_plan_while_it_is_made(apps, visit):
    page = watch(apps, visit, hold="write")
    plan = page.locator("#planView")
    expect(plan.locator(".pv-list li")).to_have_count(9)
    plan.locator("#planQ").fill("Zamiast tabeli daj wykres")
    plan.get_by_role("button", name="Zmień plan").click()
    page.wait_for_function("document.querySelectorAll('#planView li').length === 9")
    expect(plan.locator("#planQ")).to_have_value("")
    while len(page.asked) < 4:  # the plan again, and the slides of the new one
        page.wait_for_timeout(50)
    assert "You are now the director" in page.asked[2] and "Zamiast tabeli daj wykres" in page.asked[2] and "Gdzie trzymać numery" in page.asked[2].split("<<<BOARD")[1]
    page.held.pop()()
    expect(page.locator("#count")).to_have_text("1 z 9")


def test_whoever_writes_about_the_plan_is_not_taken_away_from_it(apps, visit):
    page = watch(apps, visit, hold="write")
    plan = page.locator("#planView")
    expect(plan.locator(".pv-list li")).to_have_count(9)
    plan.locator("#planQ").fill("Zamiast tabeli daj wykres")
    page.held.pop()()  # now the slides are there
    expect(plan.locator("li.there")).to_have_count(9)
    expect(plan.locator("#planGo")).to_have_text("Pokaż slajdy")
    expect(plan.locator("#planQ")).to_have_value("Zamiast tabeli daj wykres")
    plan.get_by_role("button", name="Zmień plan").click()
    expect(plan.locator("li.soon")).to_have_count(9)
    again = [x for x in page.asked if "You are now the director" in x]
    assert len(again) == 2 and "<<<REMARK\nZamiast tabeli daj wykres" in again[1]
    page.held.pop()()
    expect(page.locator("#count")).to_have_text("1 z 9")


def test_the_part_that_is_spoken_about_stands_out(apps, visit):
    page = watch(apps, visit, sound=True)
    expect(page.locator("#count")).to_have_text("1 z 9", timeout=20_000)
    page.locator("#play[aria-label='Pauza']").click()
    page.locator("#line button").nth(1).click()
    stage = page.locator(".sg-stage")
    stage.locator("[data-id=gate]").click()  # a click on a part: the narrator goes on there
    expect(stage.locator(".t-graph.on [data-id=gate].now")).to_have_count(1)
    expect(stage.locator(".sg-el.on")).to_have_count(1)
    shoot(page, "spoken")
    note = stage.locator("[data-el=note]")
    expect(note).to_be_visible(timeout=10_000)  # it was planned to come with its sentence


def test_what_was_composed_is_kept(apps, visit):
    page = watch(apps, visit)
    expect(page.locator("#count")).to_have_text("1 z 9", timeout=20_000)
    page.wait_for_timeout(500)
    page.reload()
    expect(page.locator(".sg-stage [data-el=point]")).to_contain_text("Klient klika dwa razy")
    page.locator("#lsMore").click()
    page.get_by_text("Plan slajdów", exact=True).click()
    plan = page.locator("#planView")
    expect(plan.locator("li.there")).to_have_count(9)
    expect(plan).to_contain_text("zwrot 1042 na 250 zł")
    plan.locator("li button").nth(4).click()
    expect(page.locator("#count")).to_have_text("5 z 9")


SELECT = """e => { const r = document.createRange(); r.selectNodeContents(e); const s = getSelection(); s.removeAllRanges(); s.addRange(r) }"""


def led_to(page, act):
    """The first sentence that is lit after this; the ones that follow it come by themselves and prove nothing."""
    now = "[...document.querySelectorAll('#cap span')].findIndex(e => e.classList.contains('on'))"
    was = page.evaluate(now)
    act()
    return page.wait_for_function(f"() => {{ const at = {now}; return at < 0 || at === {was} ? null : {{ at }} }}").json_value()["at"]


def stopped(page, n):
    """Slide n, and the narrator is quiet."""
    expect(page.locator("#count")).to_have_text("1 z 9", timeout=20_000)
    page.locator("#line button").nth(n - 1).click()
    expect(page.locator("#count")).to_have_text(f"{n} z 9")
    page.evaluate("() => document.querySelector('#play[aria-label=Pauza]')?.click()")
    expect(page.locator("#play")).to_have_attribute("aria-label", "Odtwórz")


@pytest.mark.parametrize("n, place, line", [
    (2, "[data-el=head] h1", 0),  # a headline is never spoken about: it is the whole slide
    (2, "[data-id=bank] b", 4),  # no sentence names this part, and one speaks of the bank
    (3, "#code .ln:nth-child(2) .id", 0),  # a name in the code is as good as any other word there
    (3, "#code .ln:nth-child(4) .id", 1),  # and each line leads to the sentence about it
    (3, "[data-el=run] .kt-ln:nth-child(2)", 4),
    (4, "[data-el=when] li:nth-child(4) p", 5),
])
def test_a_click_on_anything_brings_the_narrator_back_to_it(apps, visit, n, place, line):
    page = watch(apps, visit)
    stopped(page, n)
    all_of_them = page.locator("#cap span")
    all_of_them.nth(0 if line == all_of_them.count() - 1 else -1).click()  # somewhere else on this slide
    page.evaluate("() => document.querySelector('#play[aria-label=Pauza]')?.click()")
    assert led_to(page, page.locator(f".sg-stage {place}").first.click) == line
    expect(page.locator("#play")).to_have_attribute("aria-label", "Pauza")  # and it goes on from there


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_narrator_goes_back_to_marked_words(apps, visit, wide, high):
    page = watch(apps, visit, wide, high)
    stopped(page, 2)
    page.locator("[data-el=word] dd").evaluate(SELECT)
    button = page.locator("#explain").get_by_role("button", name="Słuchaj stąd")
    expect(button).to_be_visible()
    box = page.locator("#explain").bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= wide
    shoot(page, f"back-{wide}")
    assert led_to(page, button.click) == 6
    expect(page.locator("#explain")).to_be_hidden()
    expect(page.locator("#play")).to_have_attribute("aria-label", "Pauza")


def test_a_riddle_that_was_solved_does_not_cover_the_slide_again(apps, visit):
    page = watch(apps, visit)
    stopped(page, 5)
    page.locator(".wo-veil").click()
    expect(page.locator(".wo-veil")).to_have_count(0)
    assert led_to(page, page.locator("[data-el=race] [data-p='2']").first.click) == 1  # it can be seen, so it is not hidden from whoever points at it
    expect(page.locator(".wo-veil")).to_have_count(0)
