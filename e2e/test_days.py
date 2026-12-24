"""The days: what was worked on each day in all conversations, and one day as a map of thoughts that leads back to the messages."""
import json
import os
import re
from pathlib import Path

import pytest
from playwright.sync_api import expect

PL = {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})}


def shot(page, name):
    if os.environ.get("E2E_SHOTS"):
        page.wait_for_timeout(300)
        page.screenshot(path=str(Path(os.environ["E2E_SHOTS"]) / f"{name}.png"))


@pytest.fixture
def days(apps, visit):
    def go(width=1440, height=900):
        page = visit(apps.lector + "/", width, height, storage=PL)
        page.keyboard.press("d")
        expect(page.locator(".dy-day").first).to_be_visible()
        return page
    return go


def made(page):
    """The map of the newest day, made once for all tests of this file."""
    expect(page.locator(".dy-call, .dy-map").first).to_be_visible()
    if page.locator(".dy-call").count():
        page.get_by_role("button", name="Ułóż mapę dnia").click()
    expect(page.locator("#dyBusy")).to_have_count(0)
    expect(page.locator(".dy-mind .mi-n:not(.mi-hub):not(.mi-ghost):not(.mi-root)")).to_have_count(4)
    return page


def test_every_day_says_what_was_worked_on(days):
    page = days()
    assert page.locator(".dy-day").count() >= 3  # two of the invented conversations lie more than a day back, one nine days
    expect(page.locator(".dy-days")).to_contain_text("weather-station")
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_have_count(1)
    expect(page.locator(".dy-talk")).to_contain_text("Compare SQLite and InfluxDB")
    expect(page.locator(".dy-talk small")).to_contain_text("1 Twoja wiadomość")
    shot(page, "days-list")
    page.locator(".dy-talk").click()
    expect(page.locator("#tkTurns")).to_contain_text("five million rows")


def test_the_key_works_before_the_server_has_answered(apps, visit):
    """D pressed right after the page has opened, while it does not know yet whether there is a server."""
    page = visit(apps.lector + "/", 1440, 900, storage=PL)
    page.route("**/api/config", lambda route: (page.wait_for_timeout(700), route.continue_()))
    page.reload(wait_until="domcontentloaded")
    page.keyboard.press("d")
    expect(page.locator(".dy-day").first).to_be_visible()


def test_a_day_becomes_a_map_of_what_was_achieved_thought_and_concluded(days):
    page = made(days())
    mind = page.locator(".dy-mind")
    expect(mind.locator(".mi-root")).to_contain_text("Zwrot tylko raz")
    expect(page.locator(".dy-gist")).to_have_text("Zwrot idzie już tylko raz, a klucz ma swoje miejsce w bramce.")
    expect(mind.locator(".mi-hub")).to_have_count(4)
    for name in ("Osiągnięte", "Myśli", "Otwarte", "Wnioski"):
        expect(mind.locator(".mi-hub").filter(has_text=name)).to_have_count(1)
    for wrong in ("Myśl bez źródła", "Wniosek z jednej myśli", "nić donikąd"):  # nothing stands behind them
        expect(mind).not_to_contain_text(wrong)
    expect(mind.locator(".mi-tag")).to_have_text(["gdzie mieszka klucz"])
    expect(mind.locator(".mi-n").filter(has_text="Bramka pamięta numer")).to_contain_text("agent tak mówi")
    shot(page, "days-map")


def test_a_thought_leads_to_the_message_it_comes_from(days):
    page = made(days())
    page.locator(".dy-mind .mi-card").filter(has_text="Klucz musi trafić do bazy").click()
    see = page.locator("#dySee")
    expect(see).to_contain_text("Z czego to wynika")
    expect(see).to_contain_text("przypuszczenie")
    expect(page.locator(".dy-mind .mi-n.dim:not(.mi-ghost)")).to_have_count(1)  # only the two thoughts it rests on stay with it
    shot(page, "days-conclusion")
    see.get_by_role("button", name="Klucz zapisany przed wysłaniem").click()
    expect(see.locator("h3")).to_have_text("Klucz zapisany przed wysłaniem")
    expect(see.locator(".dy-q")).to_have_count(1)
    expect(see).to_contain_text("Pamięć znika po restarcie (gdzie mieszka klucz)")
    quote = see.locator(".dy-q q").inner_text()
    see.locator(".dy-q").click()
    here = page.locator("#tkTurns .dy-here")
    expect(here).to_contain_text(quote[:20])


def test_the_map_is_there_again_and_can_be_kept_as_notes_or_deleted(days, apps):
    page = made(days())
    page.reload()
    page.locator("#daysB").click()
    expect(page.locator(".dy-mind .mi-root")).to_contain_text("Zwrot tylko raz")
    expect(page.locator(".dy-day.made")).to_have_count(1)
    expect(page.locator(".dy-day.made")).to_contain_text("Zwrot tylko raz")
    more = page.locator(".dy-more > button")
    more.click()
    page.evaluate("dyDraw()")  # news that come while the menu is open do not take it away
    page.locator(".dy-more .menu button").filter(has_text="Notatki").click()
    text = page.locator("#exText").input_value()
    assert text.startswith("# Zwrot tylko raz") and "## Osiągnięte" in text and "- **Klucz musi trafić do bazy** (przypuszczenie)" in text and "Gdzie trzymać numery zwrotów?" in text
    page.locator("#exClose").click()
    more.click()
    page.locator(".dy-more .menu button").filter(has_text="Usuń mapę").click()
    expect(page.locator(".dy-call")).to_be_visible()
    expect(page.locator(".dy-day.made")).to_have_count(0)
    page.locator("#toast button").click()
    expect(page.locator(".dy-mind .mi-root")).to_contain_text("Zwrot tylko raz")


def test_the_model_gets_the_day_once_and_a_failure_is_said(days):
    page = days()
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_have_count(1)
    asked = []

    def refuse(route):
        asked.append(json.loads(route.request.post_data)["prompt"])
        route.fulfill(status=502, json={"error": "Usage limit reached. Try again in a while."})

    page.route("**/api/generate", refuse)
    page.get_by_role("button", name="Ułóż mapę dnia").click()
    expect(page.locator(".dy-err")).to_contain_text(re.compile("limit", re.I))
    expect(page.locator(".dy-call")).to_be_visible()
    assert len(asked) == 1 and "Compare SQLite and InfluxDB" in asked[0] and "Dlaczego zwrot" not in asked[0]


def test_a_phone_has_the_days_in_a_row_above_the_day(days):
    page = days(390, 844)
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    shot(page, "days-phone")
    page.locator(".dy-day").first.click()
    made(page)
    assert page.locator(".dy-mind .mi-hud .go").bounding_box()["x"] >= 0  # no button is cut off by the edge
    shot(page, "days-phone-map")
