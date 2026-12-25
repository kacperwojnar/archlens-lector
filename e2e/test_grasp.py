"""What a conversation comes to is worked out before it is explained: once, with the first answer, and again only when the conversation has gone on.
The note goes into every explanation after it, short or long, and what does not hold in it stands above the conversation."""
import json

import pytest
from playwright.sync_api import expect
from test_shot import explain, talk, told

ASKS = '{"note":{"goal":"what they are after'


def noted(page) -> dict:
    return page.evaluate("() => (JSON.parse(localStorage['lector.v1.talks'] || '[{}]')[0] || {}).note || {}")


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_first_answer_brings_the_note_and_the_next_ones_begin_from_it(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    asked = told(page)
    shot = explain(page)
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    assert "goal" not in shot.inner_text() and ASKS in asked[0] and "<understood_before>" not in asked[0]
    assert noted(page)["goal"] == "Zwrot ma iść tylko raz." and noted(page)["wrong"] == []
    shot.get_by_role("button", name="Przykład").click()
    expect(shot.locator(".sx-say pre")).to_be_visible()
    assert ASKS not in asked[1] and "They are after: Zwrot ma iść tylko raz." in asked[1]


def test_what_does_not_hold_stands_above_the_conversation_and_outlives_a_reload(apps, visit):
    page = talk(apps, visit, 1440, 900)
    page.locator("#tkQ").fill("gdzie jest pomyłka w tej odpowiedzi")
    page.locator("#tkQ").press("Enter")
    strip = page.locator("#tkStrip")
    expect(strip).to_contain_text("Nie zgadza się")
    expect(strip).to_contain_text("znika po restarcie")
    expect(strip).to_contain_text("Bez odpowiedzi")
    strip.locator("p", has_text="znika po restarcie").click()
    expect(strip.locator(".all")).to_have_count(1)  # the whole of it, when there is more than fits
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    kept = noted(page)
    page.reload()
    expect(page.locator("#tkStrip")).to_contain_text("znika po restarcie")
    assert noted(page) == kept


def test_a_long_explanation_writes_the_note_too_and_knows_it_afterwards(apps, visit):
    page = talk(apps, visit, 1440, 900)
    asked = []
    page.on("request", lambda r: asked.append(json.loads(r.post_data)["prompt"]) if r.url.endswith("/api/generate") else None)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Od podstaw", exact=True).click()
    expect(page.locator("#woCount")).to_be_visible(timeout=15000)
    page.wait_for_function("() => ((JSON.parse(localStorage['lector.v1.talks'] || '[{}]')[0] || {}).note || {}).goal")
    first = next(a for a in asked if "HOW YOU TEACH" in a)
    assert ASKS in first and "ONE LINE BEFORE ALL OF THIS" in first and "Never go through the reply" in first
    expect(page.locator("#woStage")).not_to_contain_text("goal")
    page.locator("#woClose").click()
    expect(explain(page).locator("h3")).to_be_visible()
    short = [a for a in asked if a.startswith("SHOT")]  # the drawing beside it is asked for as well, before or after this looks
    assert len(short) == 1 and "They are after: Zwrot ma iść tylko raz." in short[0] and ASKS not in short[0]


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_way_of_telling_can_be_changed_under_the_answer(apps, visit, wide, high):
    """The agent picks how to tell it; a story, a comparison and two sentences are one press away, and what was there stays."""
    page = talk(apps, visit, wide, high)
    asked = told(page)
    shot = explain(page)
    expect(shot.locator("h3")).to_be_visible()
    for name, sign, says in (("Historia", "it AS A STORY", "O 10:00 sklep prosi o zwrot 1042"), ("Porównanie", "A COMPARISON", "Gdzie porównanie się kończy"), ("Krótko", "it IN SHORT", "Zdecyduj, gdzie trzymać numery")):
        shot.get_by_role("button", name=name, exact=True).click()
        expect(shot.locator(".sx-say")).to_contain_text(says)
        assert f"They want {sign}" in asked[-1] and "They are after: Zwrot ma iść tylko raz." in asked[-1]
    shot.get_by_role("button", name="Sedno", exact=True).click()
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    assert len(asked) == 4 and page.evaluate("document.documentElement.scrollWidth <= innerWidth")
