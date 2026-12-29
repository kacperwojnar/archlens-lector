"""A question about a whole field on the new page (lector/web, under /next): what matters most, when each thing pays, and a map of topics. The old page
is asked the same in test_dig.py; a topic is still typed there, and both pages keep one tree."""
import re
import shutil

import pytest
from playwright.sync_api import expect
from test_dig import BROAD, opened as old, reading, typed
from test_next_explain import settled
from test_next_mend import lesson, written
from test_next_talks import shot


def tour(apps, visit, wide=1440, high=900, **more):
    """Asked on the old page, opened on the new one."""
    page = old(apps, visit, 1440, 900, **more)
    typed(page)
    reading(page)
    settled(page)
    page.goto(apps.lector + "/next")
    page.locator("#tkList .tk-row").filter(has_text="Opowiedz mi o najlepszych").first.click()
    page.locator("#tkTreeB").click()
    page.locator(".tr-mind .mi-n:not(.mi-root, .mi-ghost) .mi-t").first.click(force=True)
    expect(page.locator("#woCount")).to_have_text(re.compile("z 4$"))
    page.set_viewport_size({"width": wide, "height": high})
    page.asked.clear()
    return page


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_what_matters_most_with_when_it_pays_its_sources_and_the_map(apps, visit, wide, high):
    page = tour(apps, visit, wide, high)
    stage = page.locator("#woStage")
    page.locator("#woSeg button").first.click()
    expect(stage.locator(".dk-whom")).to_contain_text("Sprawdzone w sieci")
    page.locator("#woSeg button").nth(1).click()
    expect(stage.locator(".dg-when .dg-yes")).to_contain_text("odpowiedź może zginąć")
    source = stage.locator(".dg-src a")
    expect(source).to_have_text("Dokumentacja bramki")
    assert source.get_attribute("href") == "https://example.com/refunds"
    page.locator("#woSeg button").nth(2).click()
    expect(stage.locator(".dg-when .dg-no")).to_contain_text("to skrypt na jeden raz")
    expect(stage.locator(".dg-src")).to_have_count(0)  # what is no address is no source
    page.locator("#woSeg button").last.click()
    must, may = stage.locator(".dg-g.must .dg-t"), stage.locator(".dg-g.may .dg-t")
    expect(must).to_have_count(2)
    expect(may).to_have_count(1)
    for words in ("Ponowisz prośbę bez strachu.", "Bez niego pieniądze wyjdą dwa razy.", "ok. 10 min", "najpierw: HTTP"):
        expect(must.first).to_contain_text(words)
    expect(must.nth(1)).to_contain_text("Twój projekt: sklep-api")
    expect(stage.locator(".dg-from li")).to_have_count(1)
    shot(page, f"next-dig-{wide}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_every_topic_opens_as_the_next_show_and_leads_back(apps, visit):
    page = tour(apps, visit)
    stage = page.locator("#woStage")
    page.locator("#woSeg button").last.click()
    stage.locator(".dg-t", has_text="Klucz idempotencji").click()
    expect(page.locator("#woCount")).to_have_text("1 z 4", timeout=15000)
    written(page, 4)
    asked = page.asked[-1]
    assert "Klucz idempotencji" in asked["prompt"] and "WHAT YOU SHOW\n" in asked["prompt"] and asked["web"] is True
    page.locator("#woPlace .wo-up:not(.wo-ahead)").last.click()
    expect(page.locator("#woCount")).to_have_text("4 z 4")  # where it was left
    known = stage.locator(".dg-t", has_text="Klucz idempotencji")
    expect(known).to_have_class(re.compile("s-(on|ok)"))
    expect(stage.locator(".dg-t", has_text="Kolejka zwrotów")).to_have_class(re.compile("s-wait"))
    count = len(page.asked)
    known.click()  # what is there opens again, and nothing is written twice
    expect(page.locator("#woPlace")).to_contain_text("Klucz idempotencji")
    page.wait_for_timeout(300)
    assert len(page.asked) == count
    page.keyboard.press("t")
    page.locator(".tr-mind .mi-ghost", has_text="Kolejka zwrotów").first.locator(".mi-card").click(force=True)  # it waits on the map too
    page.wait_for_function("() => document.querySelector('#woPlace')?.textContent.includes('Kolejka zwrotów')")
    written(page, 4)
    assert "WHAT YOU SHOW\n" in page.asked[-1]["prompt"]


def test_a_broad_question_below_a_topic_and_the_same_words_to_the_model(apps, visit):
    """The first show is asked for on each page, and one of its topics too."""
    said = {}
    for path in ("/", "/next"):
        page = old(apps, visit)
        typed(page, "Zwroty w sklepie internetowym")
        page.wait_for_timeout(900)
        settled(page)
        page.goto(apps.lector + path)
        page.locator("#tkList .tk-row").filter(has_text="Zwroty w sklepie").first.click()
        page.asked.clear()
        page.locator("#tkQ").fill(BROAD)
        page.locator("#tkQ").press("Enter")
        written(page, 4)
        page.locator("#woSeg button").last.click()
        page.locator("#woStage .dg-t", has_text="Klucz idempotencji").click()
        page.wait_for_timeout(300)
        written(page, 4)
        said[path] = [(a["prompt"], a.get("web")) for a in page.asked if "WHAT YOU SHOW\n" in a["prompt"]]
        page.context.close()
        shutil.rmtree(apps.home / "trees")
    assert len(said["/"]) == 2
    for a, b in zip(said["/"], said["/next"], strict=True):
        assert b == a


HOLD = """window.held = [];
const add = EventSource.prototype.addEventListener;
EventSource.prototype.addEventListener = function (name, heard, ...more) {
  return add.call(this, name, name === 'chats' ? e => (window.held ? window.held.push(() => heard(e)) : heard(e)) : heard, ...more);
};"""


def test_what_they_work_on_is_told_even_when_the_list_of_conversations_comes_later_than_the_question(apps, visit):
    page = old(apps, visit)
    typed(page, "Zwroty w sklepie internetowym")
    page.wait_for_timeout(900)
    settled(page)
    page.add_init_script(HOLD)
    page.goto(apps.lector + "/next")
    page.locator("#tkList .tk-row").filter(has_text="Zwroty w sklepie").first.click()
    page.asked.clear()
    page.locator("#tkQ").fill(BROAD)
    page.locator("#tkQ").press("Enter")
    page.wait_for_function("window.held.length > 0")
    page.wait_for_timeout(600)
    page.evaluate("() => { const l = window.held; window.held = null; l.forEach(f => f()); }")
    written(page, 4)
    said = [a["prompt"] for a in page.asked if "WHAT YOU SHOW\n" in a["prompt"]]
    assert len(said) == 1 and "<<<WORK" in said[0]


def test_an_overview_can_be_chosen_before_a_lesson(apps, visit):
    page, box = lesson(apps, visit, now=False)
    box.get_by_role("button", name="Przegląd tematu").click()
    expect(box.locator("ol textarea").first).to_have_value(re.compile("Punkt 1"))
    box.get_by_role("button", name="Napisz według planu").click()
    written(page, 4)
    assert "WHAT YOU SHOW\n" in page.asked[-1]["prompt"] and "WORK>>>" in page.asked[-1]["prompt"]
    page.locator("#woSeg button").last.click()
    expect(page.locator("#woStage .dg-t")).to_have_count(3)


def test_without_the_web_it_says_that_it_speaks_from_memory(apps, visit):
    page, box = lesson(apps, visit, now=False, web=False)
    box.get_by_role("button", name="Przegląd tematu").click()
    box.get_by_role("button", name="Zacznij od razu").click()
    written(page, 4)
    assert not page.asked[-1].get("web") and "You CANNOT look anything up" in page.asked[-1]["prompt"]
    expect(page.locator("#woStage .dk-whom")).to_contain_text("Z pamięci modelu, bez szukania w sieci. Wiedza do: maj 2026")
    page.locator("#woSeg button").last.click()
    expect(page.locator("#woStage .dg-from")).to_contain_text("Szukanie w sieci włączysz w Ustawieniach")
    expect(page.locator("#woStage .dg-from a")).to_have_count(0)


def test_an_address_that_is_no_web_page_is_no_link(apps, visit):
    page = tour(apps, visit)
    tree = page.evaluate("JSON.parse(localStorage['lector.v1.talks'])[0]")
    node = next(n for n in tree["nodes"].values() if n.get("world"))
    node["world"]["stage"]["src"] = [{"t": "zła", "u": "javascript:window.hurt=1", "d": "", "c": [1]}]
    page.evaluate("t => localStorage.setItem('lector.v1.talks', JSON.stringify([t]))", {**tree, "updatedAt": "2099-01-01T00:00:00Z"})
    page.reload()
    page.locator("#tkTreeB").click()
    page.locator(".tr-mind .mi-n:not(.mi-root, .mi-ghost) .mi-t").first.click(force=True)
    page.locator("#woSeg button").nth(1).click()
    expect(page.locator("#woStage h2")).to_be_visible()
    assert page.locator("#wo a").count() == 0
