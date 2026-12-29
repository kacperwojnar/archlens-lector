"""The walk on the new page: code and a drawing that grow one step at a time, with the words that are read."""
import pytest
from playwright.sync_api import expect
from test_next_explain import settled, talk
from test_next_talks import shot


def walked(apps, visit, width=1440, high=900, **more):
    page = talk(apps, visit, width=width, high=high, wide="cards", tell="show", **more)
    page.locator("#tkQ").fill("Pokaż na kodzie, dokładnie: skąd bramka wie?")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .dk-toc li:not(.gen)").first).to_be_visible(timeout=15000)
    settled(page)
    page.locator(".dk-go").click()
    expect(page.locator("#woStage h2")).to_have_text("Sklep prosi bramkę o zwrot")
    return page


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_nothing_stands_there_before_it_is_spoken_of(apps, visit, width, high):
    page = walked(apps, visit, width, high)
    stage = page.locator("#woStage")
    parts = lambda: stage.locator(".wk-i:not(.out):visible").evaluate_all("l => l.map(e => e.dataset.id).sort()")
    assert parts() == ["gate", "shop"]
    expect(stage.locator(".wk-code")).to_be_hidden()  # nothing has been said of the code yet, so the drawing has all the room
    expect(stage.locator(".wk-of")).to_contain_text("krok 1 z 3")
    page.keyboard.press("ArrowRight")
    expect(stage.locator("h2")).to_have_text("Bramka zapisuje numer")
    assert parts() == ["done", "gate", "shop"]
    expect(stage.locator('.wk-i[data-id="done"]')).to_contain_text("1042")
    expect(stage.locator(".wk-code li.on")).to_have_count(2)
    expect(stage.locator(".wk-note")).to_have_text("tu numer zostaje")
    # what goes beyond the step waits until they want it
    expect(stage.get_by_text("Między tymi liniami program może się zatrzymać.")).to_be_hidden()
    stage.locator(".dk-more summary").click()
    expect(stage.get_by_text("Między tymi liniami program może się zatrzymać.")).to_be_visible()
    shot(page, f"next-walk-{width}")
    page.keyboard.press("ArrowRight")
    expect(stage.locator("h2")).to_have_text("Powtórka kończy się od razu")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    inside = page.evaluate("""() => { const s = document.querySelector('#woStage .wk').getBoundingClientRect(); return [...document.querySelectorAll('#woStage .wk-i:not(.out)')].every(e => { const r = e.getBoundingClientRect(); return !r.width || r.left >= s.left - 2 && r.right <= s.right + 2 }) }""")
    assert inside


def test_a_walk_is_there_again_with_its_code(apps, visit):
    page = walked(apps, visit)
    page.wait_for_timeout(600)  # it is saved a moment later
    page.reload()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name="Pokaż na kodzie").last.click()
    expect(page.locator("#woStage h2")).to_have_text("Sklep prosi bramkę o zwrot")  # at the card, from its first step
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woStage h2")).to_have_text("Bramka zapisuje numer")
    expect(page.locator("#woStage .wk-code")).to_contain_text("self.done.add(order.id)")
    expect(page.locator('#woStage .wk-i[data-id="done"]')).to_contain_text("1042")
