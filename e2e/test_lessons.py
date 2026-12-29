"""Lessons that belong to no conversation: from a topic, with branches, remarks, questions on the way and captions."""
import json

import pytest
from playwright.sync_api import expect
from conftest import part
from test_fields import check
from test_slides_places import CFG
from test_talks import shot
from test_promises import VOICE

TOPIC = "Czym jest idempotencja?"
# whether the words under the slide lie on anything that has to be read, or are cut themselves
COVERED = """() => { const c = document.querySelector('#cap').getBoundingClientRect(), hits = ['#st', '#pts li', '#foot'].flatMap(q => [...document.querySelectorAll(q)]).filter(e => { const r = e.getBoundingClientRect();
  return r.width && r.left < c.right - 1 && r.right > c.left + 1 && r.top < c.bottom - 1 && r.bottom > c.top + 1; }).map(e => e.id || e.textContent.slice(0, 30));
  return { hits, inside: c.top >= 0 && c.bottom <= innerHeight && c.left >= 0 && c.right <= innerWidth, wide: document.documentElement.scrollWidth <= innerWidth }; }"""


def slides(names):
    """What a model writes for a lesson: one slide in every line."""
    one = lambda i, x: {"title": x, "points": [f"{x}: numer 1042 idzie raz", "Powtórka nic nie wysyła"], "svg": "", "say": [{"t": f"{x}. Bramka pamięta numer 1042.", "s": 0}]}
    return "\n".join(json.dumps(one(i, x), ensure_ascii=False) for i, x in enumerate(names)) + '\n\n@@USAGE {"inputTokens":1,"outputTokens":1}'


def lesson(apps, visit, wide=1440, high=900, **cfg):
    """A lesson about a topic, stopped at its first slide."""
    page = visit("about:blank", wide, high)
    page.context.add_init_script(VOICE)
    page.context.add_init_script("if (localStorage.getItem('lector.v1.cfg') === null) localStorage.setItem('lector.v1.cfg', %s)" % json.dumps(json.dumps({**CFG, "before": False, **cfg})))
    page.goto(apps.lector + "/")
    page.asked, page.planned = [], 0

    def answer(route):
        asked = route.request.post_data_json["prompt"]
        if "You are now the director of these slides" in asked:  # no plan that can be read: the slides are planned while they are written, and nobody waits in vain
            page.planned += 1
            route.fulfill(content_type="text/plain; charset=utf-8", body="Nie umiem ułożyć planu.")
            return
        page.asked.append(asked)
        names = ["Zgubiona odpowiedź", "Ta sama prośba", "Numer prośby", "Co zostaje"] if len(page.asked) == 1 else ["Po restarcie", "Numery w bazie"]
        route.fulfill(content_type="text/plain; charset=utf-8", body=slides(names))
    page.route("**/api/generate", answer)
    page.keyboard.press("n")
    page.locator("#nwIn").fill(TOPIC)
    page.locator("#nwSlides").click()
    expect(page.locator("#count")).to_have_text("1 z 4", timeout=20_000)
    if page.locator("#play[aria-label='Pauza']").count():
        page.locator("#play").click()
    return page


@pytest.mark.parametrize("wide, high", [(1440, 900), (1024, 700), (390, 844)])
def test_a_topic_becomes_slides_and_the_captions_cover_nothing(apps, visit, wide, high):
    page = lesson(apps, visit, wide, high, sound=True)
    assert page.planned == 1 and "How a slide is composed" in page.asked[0]  # they were asked for a plan first
    expect(page.locator("#lsFrom")).to_have_count(0)  # it comes from no conversation
    for _ in range(3):
        page.wait_for_timeout(250)
        assert page.evaluate(COVERED) == {"hits": [], "inside": True, "wide": True}
        page.keyboard.press("ArrowRight")
    shot(page, f"lesson-{wide}")
    page.keyboard.press("c")
    expect(page.locator("#cap")).to_be_hidden()
    page.reload()  # the lesson goes on where it was, and the choice is remembered
    expect(page.locator("#count")).to_have_text("4 z 4")
    expect(page.locator("#cap")).to_be_hidden()


def test_a_branch_grows_from_a_slide_and_leads_back(apps, visit):
    page = lesson(apps, visit)
    title = page.locator("#st").inner_text()
    page.locator("#q").fill("co po restarcie? pokaż na slajdach")
    page.locator("#q").press("Enter")
    expect(page.locator("#slFrom, #lsTop")).not_to_have_count(0)
    expect(page.locator("#treeBtn")).to_contain_text("2", timeout=20_000)
    page.keyboard.press("t")
    expect(page.locator("#treeView .mi-n")).to_have_count(2)
    page.wait_for_timeout(500)
    shot(page, "lesson-map")
    page.keyboard.press("t")
    page.keyboard.press("b")  # up, to the slide it grew from
    expect(page.locator("#st")).to_have_text(title)
    page.keyboard.press("Escape")  # to where it was begun
    expect(page.locator("#newView")).to_be_visible()
    page.locator("#treesB").click()
    expect(page.locator("#treesView")).to_contain_text("idempotencja")


def test_a_question_stands_before_the_answer_and_comes_back_another_day(apps, visit):
    page = lesson(apps, visit, quiz=True)
    page.evaluate("""() => { const all = JSON.parse(localStorage['lector.v1.trees']); const n = all[0].nodes[all[0].rootId]; n.slides[0].check = {q: 'Co robi klucz?', a: 'Rozpoznaje powtórkę.'};
      n.slides[0].srs = {s: 1, d: 5, due: Date.now() - 1000, last: Date.now() - 9e7, reps: 1, lapses: 0}; all[0].updatedAt = new Date(Date.now() + 1000).toISOString(); all[0].dues = [n.slides[0].srs.due]; localStorage['lector.v1.trees'] = JSON.stringify(all);
      return fetch('api/tree', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: all[0].id, tree: all[0]})}); }""")
    page.goto(apps.lector + "/")
    page.keyboard.press("p")
    page.locator("#treesView").get_by_role("button", name="Do powrotu").first.click()
    page.locator("#treesView").get_by_role("button", name="Zacznij powtórkę").click()
    expect(page.locator("#ckQ")).to_have_text("Co robi klucz?")
    check(page.locator("#ckA"))  # an answer may be a long one too
    shot(page, "review-field")
    page.locator("#ckShow").click()
    expect(page.locator("#ckModel")).to_contain_text("Rozpoznaje powtórkę.")
    shot(page, "review")
    page.locator("#ckRate button").last.click()
    expect(page.locator("#ckQ")).to_have_count(0)


def test_the_captions_can_be_larger(apps, visit):
    size = "getComputedStyle(document.querySelector('#cap')).getPropertyValue('--capk')"
    page = lesson(apps, visit)
    assert page.evaluate(size) == "1"
    page.goto(apps.lector + "/#settings")
    part(page, "Głos i czytanie")
    page.get_by_role("group", name="Wielkość napisów").get_by_text("Większe").click()
    page.go_back()  # out of this section
    page.go_back()  # and out of the settings
    expect(page.locator("#cap")).to_be_visible()
    assert page.evaluate(size) == "1.25"
    page.reload()
    expect(page.locator("#cap")).to_be_visible()
    assert page.evaluate(size) == "1.25"
