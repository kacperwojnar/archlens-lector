"""The Library on the new page (lector/web, under /next): everything that was explained, as a list to find things in and to keep in order."""
import json

import pytest
from playwright.sync_api import expect
from test_next_cards import KICK, WISH, opened
from test_next_explain import explain, settled, talk
from test_next_talks import shot

LINES = "#trList tbody tr"


def library(page):
    page.locator("#treesB").evaluate("b => b.click()")
    page.locator("#trQ").wait_for()


def act(page, line, name):
    line.locator(".lb-m .q").click()
    line.locator(".menu").get_by_role("button", name=name).click()


def kept(apps):
    return [json.loads(f.read_text(encoding="utf-8")) for f in (apps.home / "trees").glob("*.json")]


def test_an_explanation_is_found_opened_and_named(apps, visit):
    page = opened(apps, visit)
    settled(page)
    library(page)
    line = page.locator(LINES).filter(has_text="Wyjaśnienie")
    expect(line).to_have_count(1)
    expect(line).to_contain_text(WISH)
    act(page, line, "Zmień nazwę")
    page.locator(".lb-name").fill("Zwroty bez powtórek")
    page.locator(".lb-name").press("Enter")
    expect(page.locator(LINES).first).to_contain_text("Zwroty bez powtórek")
    page.reload()
    page.locator("#trQ").fill("powtórek")
    expect(page.locator(LINES)).to_have_count(1)
    shot(page, "next-library")
    page.locator(".lb-open").click()
    expect(page.locator("#wo.full .ds-cover h1")).to_have_text(KICK)  # the explanation itself, and nothing else beside it


def test_what_was_deleted_comes_back_and_what_is_exported_can_be_read(apps, visit):
    page = talk(apps, visit)
    expect(explain(page).locator("h3")).to_be_visible()
    settled(page)
    library(page)
    lines = page.locator(LINES).filter(has_text="Krótka odpowiedź")
    many = lines.count()
    assert many
    act(page, lines.first, "Eksportuj")
    assert page.locator("#exText").input_value().startswith("# ")
    page.locator("#exClose").click()
    lines.first.locator("input[type=checkbox]").check()
    expect(page.locator(".lb-bar")).to_contain_text("Zaznaczone: 1")
    page.locator(".lb-bar").get_by_role("button", name="Usuń").click()
    expect(lines).to_have_count(many - 1)
    page.locator("#toast button").click()
    expect(lines).to_have_count(many)
    act(page, lines.first, "Oznacz do powrotu")
    page.locator(".lb-kinds").get_by_role("button", name="Do powrotu").click()
    expect(page.locator(LINES)).to_have_count(1)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


@pytest.mark.parametrize("words", [True, False])
def test_a_pasted_text_that_the_browser_has_lost_is_still_there(apps, visit, words):
    """Only the newest pasted texts stay in the browser. What was explained of an older one opens all the same, with its words or with its topic."""
    page = talk(apps, visit)
    page.keyboard.press("n")
    page.locator("#newView textarea").fill("idempotencja zwrotów")
    page.locator("#newView textarea").press("Control+Enter")
    expect(page.locator("#tkTurns .sx h3").first).to_be_visible()
    settled(page)
    tree = next(t for t in kept(apps) if t["topic"].startswith("idempotencja"))
    assert tree["talk"][0]["text"] == "idempotencja zwrotów"
    if not words:
        del tree["talk"]
        page.evaluate("t => fetch('api/tree', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: t.id, tree: t})})", tree)
    other = visit(apps.lector + "/next", 1280, 800, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False})})
    library(other)
    other.locator("#trQ").fill("idempotencja")
    other.locator(".lb-open").first.click()
    expect(other.locator("#tkTitle")).to_contain_text("idempotencja")
    expect(other.locator("#tkTurns .sx h3").first).to_be_visible()
    expect(other.locator(".tk-behind")).to_have_count(0 if words else 1)


def test_the_list_is_put_in_order_and_fits_a_phone(apps, visit):
    page = opened(apps, visit)
    settled(page)
    library(page)
    page.locator("#trList th").get_by_role("button", name="Tytuł").click()
    names = page.locator(".lb-open").all_inner_texts()
    assert names == sorted(names, key=str.lower)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(200)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    shot(page, "next-library-phone")
