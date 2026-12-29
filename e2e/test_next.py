"""The page that is being written anew in lector/web, under /next: the frame around it, and the days. What test_days.py asks of the
old page is asked of the new one here. The conversations are in test_next_talks.py."""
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
    def go(width=1440, height=900, **more):
        page = visit(apps.lector + "/next", width, height, storage=PL, **more)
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


def cfg(page):
    return page.evaluate("JSON.parse(localStorage.getItem('lector.v1.cfg'))")


# ---- the frame ----
def test_the_old_page_stays_where_it_was(apps, visit):
    page = visit(apps.lector + "/", storage=PL)
    expect(page.locator("#tkList .tk-row").first).to_be_visible()
    assert page.locator("#root").count() == 0


def test_the_keys_and_the_way_back_go_from_place_to_place(days):
    page = days()
    page.keyboard.press("p")
    expect(page.get_by_role("heading", level=1)).to_have_text("Biblioteka")
    page.keyboard.press(",")
    expect(page.get_by_role("heading", level=1)).to_have_text("Ustawienia")
    expect(page.locator("#setsB")).to_have_attribute("aria-current", "page")
    page.go_back()
    expect(page.get_by_role("heading", level=1)).to_have_text("Biblioteka")
    page.go_back()
    expect(page.locator(".dy-day").first).to_be_visible()
    page.locator(".dy-day").last.click()
    last = page.locator(".dy-day").last.get_attribute("data-day")
    expect(page.locator(".dy-day[aria-current]")).to_have_attribute("data-day", last)
    page.reload()
    expect(page.locator(".dy-day[aria-current]")).to_have_attribute("data-day", last)
    page.go_back()
    expect(page.locator(".dy-day[aria-current]")).not_to_have_attribute("data-day", last)


def test_the_choices_are_the_same_on_both_pages(apps, visit):
    page = visit(apps.lector + "/next", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "tell": "deep", "aim": 1, "worlds": ["port"]})})
    page.locator("#setsB").click()
    page.get_by_role("button", name="Wygląd i język").click()
    page.get_by_role("button", name="English").click()
    expect(page.get_by_role("heading", level=1)).to_have_text("Settings")
    page.get_by_role("button", name="Night").click()
    assert page.evaluate("document.documentElement.dataset.look") == "grafit"
    kept = cfg(page)
    assert (kept["lang"], kept["tell"], kept["worlds"]) == ("en", "deep", ["port"])
    shot(page, "next-settings-night")
    page.goto(apps.lector + "/")
    expect(page.locator("#treesB")).to_have_attribute("aria-label", "Trees")
    assert page.evaluate("document.documentElement.dataset.look") == "grafit"
    page.goto(apps.lector + "/next")
    expect(page.locator("#setsB")).to_have_attribute("aria-label", "Settings")


def test_the_program_and_what_it_shows_have_looks_of_their_own(apps, visit):
    """The look of a presentation stays with what is presented. The lists, the Library and the settings are plain, light or dark."""
    page = visit(apps.lector + "/next", storage={"lector.v1.cfg": json.dumps({"lang": "pl"})})
    said = lambda: page.evaluate("""() => { const shown = document.createElement('div'); shown.className = 'shown'; document.body.append(shown);
      const out = [getComputedStyle(document.body), getComputedStyle(shown)].map(s => [s.backgroundColor, s.getPropertyValue('--tw').trim()]); shown.remove(); return out }""")
    (light, plain), (paper, printed) = said()
    assert light != paper and "Gloock" in printed and "Gloock" not in plain
    page.keyboard.press(",")
    page.get_by_role("button", name="Wygląd i język").click()
    page.get_by_role("button", name="Ciemny", exact=True).click()
    (dark, _), (still, _) = said()
    assert dark != light and still == paper
    page.reload()
    expect(page.locator("#setsView h2").first).to_have_text("Wygląd i język")  # the section stays, and so does the choice
    assert said()[0][0] == dark
    page.get_by_role("button", name="Okulary AR").click()
    assert [x[0] for x in said()] == ["rgb(0, 0, 0)", "rgb(0, 0, 0)"]


def test_every_place_is_on_the_new_page(days):
    """None of them leads to the old page any more."""
    page = days()
    for key, there in [("p", "#treesView"), (",", "#setsView"), ("d", "#daysView"), ("n", "#newView")]:
        page.keyboard.press(key)
        expect(page.locator(there)).to_be_visible()
        expect(page.locator("#root")).to_have_count(1)
        expect(page.locator("main")).not_to_contain_text("w obecnej wersji")


def test_on_claude_ai_there_is_no_server_and_the_page_says_so(apps, visit, chromium):
    context = chromium.new_context(locale="pl-PL", reduced_motion="reduce")
    context.add_init_script("window.claude={use:async n=>n==='sample'?async()=>({text:'ok'}):null}")
    page, errors = context.new_page(), []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route(lambda url: not url.startswith(apps.lector + "/next"), lambda route: route.fulfill(status=404, body=""))
    page.goto(apps.lector + "/next")
    expect(page.locator("main")).to_contain_text("Rozmowy na żywo działają na Twoim komputerze")
    page.keyboard.press(",")
    page.get_by_role("button", name="Model i konta").click()
    expect(page.locator("#setsView")).to_contain_text("Strona działa na Twoim planie Claude.")
    expect(page.locator("#daysB")).to_have_count(0)
    page.keyboard.press("d")
    page.locator("#treesB").click()
    expect(page.locator("#treesView")).to_be_visible()
    page.locator("#treesView").get_by_text("Dodaj folder").click()
    expect(page.locator(".pj-drop")).to_be_visible()
    context.close()
    assert not errors


# ---- the days ----
def test_every_day_says_what_was_worked_on_and_a_conversation_opens(days):
    page = days()
    assert page.locator(".dy-day").count() >= 3
    expect(page.locator(".dy-days")).to_contain_text("weather-station")
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_have_count(1)
    expect(page.locator(".dy-talk")).to_contain_text("Compare SQLite and InfluxDB")
    expect(page.locator(".dy-talk small")).to_contain_text("1 Twoja wiadomość")
    shot(page, "next-days-list")
    page.locator(".dy-talk").click()
    expect(page.locator("#tkTurns")).to_contain_text("five million rows")
    page.go_back()
    expect(page.locator(".dy-talk")).to_contain_text("Compare SQLite and InfluxDB")


def test_the_key_works_before_the_server_has_answered(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    page.route("**/api/config", lambda route: (page.wait_for_timeout(700), route.continue_()))
    page.reload(wait_until="domcontentloaded")
    page.keyboard.press("d")
    expect(page.locator(".dy-day").first).to_be_visible()


def test_a_day_becomes_a_map_of_what_was_achieved_thought_and_concluded(days):
    page = made(days())
    mind = page.locator(".dy-mind")
    expect(mind.locator(".mi-root")).to_contain_text("Zwrot tylko raz")
    expect(page.locator(".dy-gist")).to_have_text("Zwrot idzie już tylko raz, a klucz ma swoje miejsce w bramce.")
    for name in ("Osiągnięte", "Myśli", "Otwarte", "Wnioski"):
        expect(mind.locator(".mi-hub").filter(has_text=name)).to_have_count(1)
    for wrong in ("Myśl bez źródła", "Wniosek z jednej myśli", "nić donikąd"):  # nothing stands behind them
        expect(mind).not_to_contain_text(wrong)
    expect(mind.locator(".mi-tag")).to_have_text(["gdzie mieszka klucz"])
    expect(mind.locator(".mi-n").filter(has_text="Bramka pamięta numer")).to_contain_text("agent tak mówi")
    shot(page, "next-days-map")


def test_a_thought_leads_to_the_message_it_comes_from(days):
    page = made(days())
    page.locator(".dy-mind .mi-card").filter(has_text="Klucz musi trafić do bazy").click()
    see = page.locator("#dySee")
    expect(see).to_contain_text("Z czego to wynika")
    expect(see).to_contain_text("przypuszczenie")
    expect(page.locator(".dy-mind .mi-n.dim:not(.mi-ghost)")).to_have_count(1)
    shot(page, "next-days-conclusion")
    see.get_by_role("button", name="Klucz zapisany przed wysłaniem").click()
    expect(see.locator("h3")).to_have_text("Klucz zapisany przed wysłaniem")
    expect(see.locator(".dy-q")).to_have_count(1)
    expect(see).to_contain_text("Pamięć znika po restarcie (gdzie mieszka klucz)")
    page.keyboard.press("Escape")
    expect(see).to_be_hidden()
    expect(page.locator(".dy-mind .mi-n.dim")).to_have_count(0)
    page.locator(".dy-mind .mi-card").filter(has_text="Klucz zapisany przed wysłaniem").click()
    quote = see.locator(".dy-q q").inner_text()
    see.locator(".dy-q").click()
    expect(page.locator("#tkTurns .dy-here")).to_contain_text(quote[:20])


def test_the_map_is_there_again_and_can_be_kept_as_notes_or_deleted(days):
    page = made(days())
    page.reload()
    expect(page.locator(".dy-mind .mi-root")).to_contain_text("Zwrot tylko raz")
    expect(page.locator(".dy-day.made")).to_have_count(1)
    more = page.locator(".dy-head").get_by_role("button", name="Więcej")
    more.click()
    page.keyboard.press("Escape")
    expect(page.locator(".dy-head .menu")).to_be_hidden()
    more.click()
    page.locator(".dy-head .menu button").filter(has_text="Notatki").click()
    text = page.locator("#exText").input_value()
    assert text.startswith("# Zwrot tylko raz") and "## Osiągnięte" in text and "- **Klucz musi trafić do bazy** (przypuszczenie)" in text and "Gdzie trzymać numery zwrotów?" in text
    page.locator("#exClose").click()
    more.click()
    page.locator(".dy-head .menu button").filter(has_text="Usuń mapę").click()
    expect(page.locator(".dy-call")).to_be_visible()
    expect(page.locator(".dy-day.made")).to_have_count(0)
    page.locator("#toast button").click()
    expect(page.locator(".dy-mind .mi-root")).to_contain_text("Zwrot tylko raz")


def test_a_map_made_here_is_the_same_on_the_old_page_with_the_place_of_a_moved_card(days, apps):
    page = made(days())
    card = page.locator(".dy-mind .mi-n").filter(has_text="Bramka pamięta numer")
    box = card.bounding_box()
    page.mouse.move(box["x"] + 30, box["y"] + 20)
    page.mouse.down()
    page.mouse.move(box["x"] - 40, box["y"] + 60, steps=5)
    with page.expect_response("**/api/day") as kept:
        page.mouse.up()
    sent = json.loads(kept.value.request.post_data)
    assert kept.value.ok and len(sent["map"]["at"]) >= 8
    left = card.evaluate("e=>e.style.left")
    page.goto(apps.lector + "/#days")
    there = page.locator(".dy-mind .mi-n").filter(has_text="Bramka pamięta numer")
    expect(there).to_be_visible()
    assert there.evaluate("e=>e.style.left") == left


def test_a_map_is_finished_while_somebody_looks_elsewhere(days):
    page = days()
    page.locator(".dy-day").nth(1).click()
    page.route("**/api/generate", lambda route: (page.wait_for_timeout(600), route.continue_()))
    page.get_by_role("button", name="Ułóż mapę dnia").click()
    page.keyboard.press("p")
    expect(page.locator("#toast")).to_contain_text("Mapa dnia gotowa")
    page.locator("#toast button").click()
    expect(page.locator(".dy-mind .mi-root")).to_be_visible()
    page.locator(".dy-head").get_by_role("button", name="Więcej").click()
    page.locator(".dy-head .menu button").filter(has_text="Usuń mapę").click()
    expect(page.locator(".dy-call")).to_be_visible()


def test_an_answer_that_comes_late_does_not_bring_a_deleted_map_back(days):
    page = days()
    page.locator(".dy-day").nth(1).click()
    page.get_by_role("button", name="Ułóż mapę dnia").click()
    expect(page.locator(".dy-mind .mi-root")).to_be_visible()
    expect(page.locator(".dy-day").nth(1)).to_contain_text("Zwrot tylko raz")
    held = []
    page.route("**/api/day?*", lambda route: held.append((route, route.fetch())) if not held else route.continue_())
    page.keyboard.press("p")
    page.keyboard.press("d")  # the page of the days asks for this day again, and the answer is on its way
    while not held:
        page.wait_for_timeout(50)
    page.locator(".dy-head").get_by_role("button", name="Więcej").click()
    page.locator(".dy-head .menu button").filter(has_text="Usuń mapę").click()
    expect(page.locator("#toast")).to_contain_text("Mapa usunięta")
    route, answer = held[0]
    route.fulfill(response=answer)
    page.wait_for_timeout(500)
    expect(page.locator(".dy-call")).to_be_visible()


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
    expect(page.locator("#setsB em")).to_have_text("plan się skończył")
    assert len(asked) == 1 and "Compare SQLite and InfluxDB" in asked[0] and "Dlaczego zwrot" not in asked[0]


def test_what_a_model_wrote_is_text_and_never_markup(days):
    page = days()
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_have_count(1)
    evil = "<img src=x onerror=window.hurt=1><b>x</b>"
    lines = [{"gist": evil, "title": evil}, {"id": "a1", "in": "done", "h": evil, "say": evil, "from": ["1.1"]}, {"id": "a2", "in": "think", "h": "b", "from": ["1.2"]}, {"a": "a1", "b": "a2", "how": evil}, {"next": [evil]}]
    page.route("**/api/generate", lambda route: route.fulfill(body="\n".join(map(json.dumps, lines)), content_type="text/plain"))
    page.route("**/api/day", lambda route: route.fulfill(json={"ok": True}))  # it is not kept
    page.get_by_role("button", name="Ułóż mapę dnia").click()
    expect(page.locator(".dy-gist")).to_have_text(evil)
    page.locator('.dy-mind .mi-n[data-id="a1"] .mi-card').click()
    expect(page.locator("#dySee h3")).to_have_text(evil[:90])
    assert page.locator("#root img").count() == 0 and page.evaluate("window.hurt") is None


def test_a_phone_has_the_days_in_a_row_above_the_day(days):
    page = days(390, 844)
    page.locator(".dy-day").last.click()
    expect(page.locator(".dy-talk")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    shot(page, "next-days-phone")
    page.locator(".dy-day").first.click()
    made(page)
    assert page.locator(".dy-mind .mi-hud .go").bounding_box()["x"] >= 0
    shot(page, "next-days-phone-map")
    page.locator("#menuB").click()
    page.locator("#setsB").click()
    expect(page.get_by_role("heading", level=1)).to_have_text("Ustawienia")
    expect(page.locator("#side")).to_be_hidden()
