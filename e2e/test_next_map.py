"""The map of thoughts on the new page (lector/web, under /next): everything explained in a conversation, at once. Both pages keep one tree,
so here they are put side by side as well: what stands on the map, what the model is told, and what is kept."""
import json
import re
import shutil

import pytest
from playwright.sync_api import expect
from test_next_cards import WISH, opened
from test_next_explain import POINT, explain, settled, talk, told, trees
from test_next_talks import shot


def grown(apps, visit, **more):
    """A short answer, and cards of which the map is made."""
    page = opened(apps, visit, **more)
    settled(page)
    page.keyboard.press("Escape")
    expect(page.locator("#wo")).to_be_hidden()
    it = explain(page)
    expect(it.locator("h3")).to_have_text(POINT)
    expect(it.locator(".sx-pic svg")).to_be_visible()  # it comes a little later, and the page moves with it
    settled(page)
    return page


def map_of(page):
    page.keyboard.press("t")
    expect(page.locator(".tr-mind .mi-n").first).to_be_visible()
    page.wait_for_timeout(700)


def thoughts(page):
    return page.evaluate("""[...document.querySelectorAll('.tr-mind .mi-n')].map(e => ['.mi-t', '.mi-k', '.mi-s>b'].map(q => (e.querySelector(q) || {}).textContent || '')
        .concat(e.className.replace(/ (new|on|gen)\\b/g, ''), [...e.querySelectorAll('.st')].map(x => x.title).join('|'), [...e.querySelectorAll('.mi-do button')].map(x => x.textContent).join('|')))""")


def thought(page, text):
    return page.locator(".tr-mind .mi-n:not(.mi-ghost)", has_text=text).first


def use(page, text, name):
    """One of the buttons of a thought; they come up when it is pointed at."""
    it = thought(page, text)
    it.hover(force=True)
    it.get_by_role("button", name=name).click(force=True)


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_everything_that_was_explained_stands_on_one_map(apps, visit, width, high):
    page = grown(apps, visit)
    expect(page.locator("#tkTreeB")).to_have_text("Mapa myśli · 2")
    page.set_viewport_size({"width": width, "height": high})
    before = page.locator("#tkScroll").evaluate("e => e.scrollTop")
    map_of(page)
    expect(page.locator(".mi-root")).to_have_count(1)
    expect(page.locator(".tr-mind .mi-n:not(.mi-ghost, .mi-root)")).to_have_count(2)
    expect(page.locator(".mi-ghost")).not_to_have_count(0)
    shot(page, f"next-map-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator(".tr-top").get_by_role("button", name="Po wiadomościach").click()
    expect(page.locator(".tr-card")).to_have_count(2)
    shot(page, f"next-list-{width}")
    expect(page.locator(".wo-top").get_by_role("button", name="Więcej")).to_be_visible()
    page.locator(".wo-top").get_by_role("button", name="Zamknij").click()
    expect(page.locator("#wo")).to_have_count(0)
    page.wait_for_timeout(300)
    assert abs(page.locator("#tkScroll").evaluate("e => e.scrollTop") - before) < 3  # the conversation has kept its place


def test_the_map_is_the_same_as_on_the_old_page(apps, visit):
    page = grown(apps, visit)
    map_of(page)
    page.keyboard.press("Escape")
    settled(page)
    seen = {}
    for path in ("/", "/next"):
        page = talk(apps, visit, path=path)
        map_of(page)
        seen[path] = [[x.replace("|▶ Slajdy", "") for x in t] for t in thoughts(page)]
        shot(page, f"map{path.replace('/', '-')}")
    assert len(seen["/"]) > 3 and seen["/next"] == seen["/"]


def test_the_model_is_told_the_same_as_on_the_old_page(apps, visit):
    """To the letter: a question about everything, one that starts at a thought, an open question, and what joins two thoughts."""
    said = {}
    for path in ("/", "/next"):
        page = opened(apps, visit, path=path)
        settled(page)
        steps = [
            lambda: page.get_by_role("button", name="Czego jeszcze nie sprawdziliśmy?").click(),
            lambda: (use(page, WISH[:20], "Zapytaj stąd"), page.locator("#woQ").fill("a co z bankiem?"), page.locator("#woQ").press("Enter")),
            lambda: page.locator(f".mi-ghost[data-id^='?{thought(page, WISH[:20]).get_attribute('data-id')}'] .mi-card").first.click(force=True),
            lambda: (use(page, WISH[:20], "Połącz"), page.locator(".tr-mind .mi-n:not(.mi-ghost,.mi-root) .mi-card", has_text="a co z bankiem?").first.click(force=True)),
        ]
        for step in steps:
            many = len(page.asked)
            map_of(page)
            step()
            page.wait_for_timeout(1200)
            assert len(page.asked) == many + 1
        said[path] = [a["prompt"] for a in page.asked]
        page.context.close()
        shutil.rmtree(apps.home / "trees")
    assert "They ask about everything explained so far" in said["/"][1] and "wants to see what connects them: [" in said["/"][4]
    for old, new in zip(said["/"], said["/next"], strict=True):
        assert new == old


def test_a_mark_stays_and_both_pages_know_it(apps, visit):
    page = grown(apps, visit)
    map_of(page)
    use(page, POINT[:20], "Do powrotu")
    expect(thought(page, POINT[:20]).locator(".mi-s .back")).to_have_text("Do powrotu")
    page.locator(".tr-top").get_by_role("button", name="Do powrotu 1").click()
    expect(page.locator(".mi-n.dim")).to_have_count(1)
    page.locator(".tr-top").get_by_role("button", name="Po wiadomościach").click()
    expect(page.locator(".tr-card")).to_have_count(1)
    page.locator(".tr-card").get_by_role("button", name="Do powrotu").click()  # once more takes it away, and with it the filter
    expect(page.locator(".tr-card")).to_have_count(2)
    page.locator(".tr-card", has_text=WISH[:20]).get_by_role("button", name="Jasne").click()
    settled(page)
    for path in ("/", "/next"):
        page = talk(apps, visit, path=path)
        map_of(page)
        expect(thought(page, WISH[:20]).locator(".mi-s>b")).to_have_text("Jasne")
        expect(thought(page, POINT[:20]).locator(".mi-s>b")).to_have_count(0)


def test_at_the_end_it_asks_whether_it_is_clear(apps, visit):
    page = opened(apps, visit)
    expect(page.locator(".markq")).to_have_count(0)
    page.locator("#woSeg button").last.click()
    expect(page.locator(".markq")).to_have_text("Czy to już jasne?")
    page.locator("#woNext").get_by_role("button", name="Do powrotu").click()
    expect(page.locator("#woNext .marks .back")).to_have_attribute("aria-pressed", "true")
    shot(page, "next-end-mark")
    settled(page)
    page.reload()
    expect(page.locator("#tkTreeB")).to_be_visible()
    map_of(page)
    expect(thought(page, WISH[:20]).locator(".mi-s>b")).to_have_text("Do powrotu")


def test_a_thought_stays_where_somebody_has_put_it(apps, visit):
    page = grown(apps, visit)
    map_of(page)
    for name in (WISH[:20], POINT[:20]):
        it = thought(page, name).bounding_box()
        page.mouse.move(it["x"] + 40, it["y"] + 12)
        page.mouse.down()
        page.mouse.move(it["x"] + 140, it["y"] + 72, steps=6)
        page.mouse.up()
    settled(page)
    kept = page.evaluate("[...document.querySelectorAll('.tr-mind .mi-n:not(.mi-ghost)')].map(e => [e.dataset.id, e.style.left, e.style.top])")
    page.reload()
    expect(page.locator("#tkTreeB")).to_be_visible()
    map_of(page)
    assert page.evaluate("[...document.querySelectorAll('.tr-mind .mi-n:not(.mi-ghost)')].map(e => [e.dataset.id, e.style.left, e.style.top])") == kept


def test_the_map_leads_back_to_the_place_of_a_short_answer(apps, visit):
    page = grown(apps, visit)
    map_of(page)
    thought(page, POINT[:20]).locator(".mi-card").click(force=True)
    expect(page.locator("#wo")).to_have_count(0)
    expect(page.locator("#tkTurns .sx h3")).to_be_in_viewport()
    map_of(page)
    thought(page, WISH[:20]).locator(".mi-s .st").nth(1).click(force=True)  # a stop on the card opens that very card
    expect(page.locator("#woCount")).to_have_text(re.compile(r"^[2-9] z "))
    page.keyboard.press("t")
    page.keyboard.press("t")
    expect(page.locator("#woCount")).to_be_visible()  # back to the explanation from which the map was opened


def test_a_branch_and_everything_can_be_deleted_and_come_back(apps, visit):
    page = grown(apps, visit)
    tree = lambda: json.loads(next((apps.home / "trees").glob("*.json")).read_text(encoding="utf-8"))
    many = len(tree()["nodes"])
    map_of(page)
    thought(page, WISH[:20]).locator(".mi-t").click(force=True)
    page.locator(".wo-top").get_by_role("button", name="Więcej").click()
    page.get_by_role("button", name="Usuń gałąź").click()
    expect(page.locator(".tr-mind .mi-n:not(.mi-ghost, .mi-root)")).to_have_count(1)
    settled(page)
    assert len(tree()["nodes"]) == many - 1
    page.locator("#toast").get_by_role("button", name="Cofnij").click()
    expect(page.locator("#woStage")).to_be_visible()
    settled(page)
    assert len(tree()["nodes"]) == many
    map_of(page)
    page.locator(".wo-top").get_by_role("button", name="Więcej").click()
    page.get_by_role("button", name="Usuń wszystkie wyjaśnienia").click()
    expect(page.locator("#tkTreeB")).to_have_count(0)
    expect(page.locator("#tkTurns .sx")).to_have_count(0)
    settled(page)
    assert len(tree()["nodes"]) == 1 and not tree()["shots"]
    page.locator("#toast").get_by_role("button", name="Cofnij").click()
    expect(page.locator("#tkTreeB")).to_have_text("Mapa myśli · 2")
    settled(page)
    assert len(tree()["nodes"]) == many and len(tree()["shots"]) == 1
    old = talk(apps, visit, path="/")
    expect(old.locator("#tkTreeB")).to_have_text("Mapa myśli · 2")


def test_the_notes_are_the_same_as_on_the_old_page(apps, visit):
    page = grown(apps, visit)
    map_of(page)
    page.locator(".tr-top").get_by_role("button", name="Notatki").click()
    new = page.locator(".modal textarea").input_value()
    page.keyboard.press("Escape")
    settled(page)
    old = talk(apps, visit, path="/")
    map_of(old)
    old.locator(".tr-top").get_by_role("button", name="Notatki").click()
    text = old.locator(".modal:visible textarea, dialog:visible textarea").first.input_value()
    left = [line for line in new.split("\n") if line]
    assert len(text) > 400 and [line for line in text.split("\n") if line] == left[: len([line for line in text.split("\n") if line])]
    assert any(POINT in line for line in left)  # the short answers come after them
    assert trees(page)
