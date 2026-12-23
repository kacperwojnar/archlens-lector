import os
import re
from pathlib import Path

from playwright.sync_api import expect

PL = {"lector.v1.cfg": '{"lang":"pl"}'}


def test_every_conversation_is_listed_and_opens_whole(apps, visit):
    page = visit(apps.lector + "/")
    rows = page.locator("#tkList .tk-row")
    expect(rows).to_have_count(5)
    rows.filter(has_text="Dlaczego zwrot").first.click()
    turns = page.locator("#tkTurns")
    expect(turns).to_contain_text("Dlaczego zwrot pieniędzy")
    expect(turns).to_contain_text("sprawdza teraz")


def test_the_settings_say_which_version_runs(apps, visit):
    page = visit(apps.lector + "/#settings")
    expect(page.locator("#verRow")).to_contain_text(re.compile(r"[0-9a-f]{7}"))
    expect(page.locator("#verRow button")).to_have_count(0)  # the newest one: nothing to do
    page.route("**/api/version", lambda route: route.fulfill(json={"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": False, "newer": True, "checked": True, "canUpdate": True, "start": {}}))
    page.reload()
    expect(page.locator("#verRow button")).to_have_text(re.compile("Zaktualizuj|Update"))
    expect(page.locator("#setsB")).to_have_class(re.compile("due"))


def test_an_update_reloads_the_page_when_the_new_server_answers(apps, visit):
    page = visit("about:blank")
    said = {"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": False, "newer": True, "checked": True, "canUpdate": True, "start": {}}
    asked = []

    def update(route):
        asked.append(1)
        said.update(pid=2, commit="def5678", newer=False, start={"ok": True, "at": 5, "said": []})
        route.fulfill(json={"ok": True})

    page.route("**/api/version", lambda route: route.fulfill(json=said))
    page.route("**/api/update", update)
    page.goto(apps.lector + "/#settings")
    page.locator("#verRow button").click()
    expect(page.locator("#verRow")).to_contain_text("def5678")
    assert asked == [1]


def test_an_update_that_failed_says_why(apps, visit):
    page = visit("about:blank")
    said = {"pid": 1, "commit": "abc1234", "date": "2026-01-02", "stamp": "x", "page": "p", "old": True, "newer": False, "checked": True, "canUpdate": True, "start": {"ok": True, "at": 4}}

    def update(route):
        said.update(start={"ok": False, "at": 5, "said": [{"key": "taken", "text": "Port 7331 zajmuje inny program"}]})
        route.fulfill(json={"ok": True})

    page.route("**/api/version", lambda route: route.fulfill(json=said))
    page.route("**/api/update", update)
    page.goto(apps.lector + "/#settings")
    page.locator("#verRow button").click()
    expect(page.locator("#verRow")).to_contain_text("Port 7331 zajmuje inny program")


def test_a_word_said_in_an_answer_finds_the_conversation_and_opens_it_there(apps, visit):
    page = visit(apps.lector + "/")
    rows = page.locator("#tkList .tk-row")
    expect(rows).to_have_count(5)
    page.locator("#chatQ").fill("latarnia morska")
    expect(rows).to_have_count(1)
    expect(rows.first.locator("q mark")).to_have_text("latarnia morska")
    page.locator("#chatQ").fill("idempotencji")  # it is in an answer, not in a title
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("Dlaczego zwrot")
    page.locator("#chatQ").press("Enter")
    expect(page.locator("#tkSeek")).to_contain_text("1 z 1")
    expect(page.locator("#tkTurns")).to_contain_text("klucz idempotencji")
    assert page.evaluate("[...CSS.highlights.get('found')].map(String)") == ["idempotencji"]
    page.locator("#chatQ").fill("zwrot")
    page.locator("#chatQ").press("Enter")
    expect(page.locator("#tkSeek")).to_contain_text(re.compile("z 2"))
    page.locator("#tkSeek button").first.click()
    page.screenshot(path=str(Path(os.environ["E2E_SHOTS"]) / "find.png")) if os.environ.get("E2E_SHOTS") else None
    page.locator("#chatQ").fill("nie ma takiego słowa")
    expect(rows).to_have_count(0)
    page.locator("#chatQ").press("Escape")
    expect(rows).to_have_count(5)
