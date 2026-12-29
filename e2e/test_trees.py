"""The trees: every conversation is there, explained or not, and what was explained is there in every browser."""
import json
from datetime import datetime, timedelta, timezone

import pytest
from playwright.sync_api import expect

from conftest import TALKS, trees_view
from test_shot import explain, talk

SHELF = "#treesView .poster"
MAP = "#treesView .tr-all .mi-n"


def trees(page):
    trees_view(page)
    page.locator("#trQ").wait_for()


def cfg(**more):
    return {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "library": "shelves", **more})}


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_old_conversations_are_there_before_anything_is_explained(apps, visit, wide, high):
    page = visit(apps.lector, wide, high, cfg())
    trees(page)
    for _, project, _, turns in TALKS:
        expect(page.locator(SHELF, has_text=turns[0][0][:30])).to_be_visible()
        expect(page.locator("#treesView .pg-sec h2", has_text=project)).to_be_visible()
    page.locator("#trQ").fill("influx")
    expect(page.locator(SHELF)).to_have_count(1)
    page.locator(SHELF).click()  # the oldest of all
    expect(page.locator("#tkTurns")).to_contain_text("SQLite holds that easily in one file")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_map_shows_every_project_and_leads_to_an_old_conversation(apps, visit):
    page = visit(apps.lector, 1440, 900, cfg(library="map"))
    trees(page)
    expect(page.locator(MAP)).to_have_count(1 + 2 + len(TALKS))  # all of it, two projects, the conversations
    page.locator(MAP, has_text="Compare SQLite").dblclick()
    expect(page.locator("#tkTurns")).to_contain_text("SQLite holds that easily in one file")


def test_a_long_shelf_is_opened_as_a_whole(apps, visit):
    day = lambda n: (datetime.now(timezone.utc) - timedelta(days=n)).isoformat()
    chats = [{"source": "claude", "id": f"old-{n}", "project": "webshop", "title": f"Stara rozmowa {n + 1}", "updated": day(n), "state": "done", "turns": 2} for n in range(40)]
    page = visit(apps.lector, 1440, 900, cfg(library="map"))
    page.route("**/api/live?*", lambda route: route.fulfill(content_type="text/event-stream", body="retry: 300\nevent: chats\ndata: " + json.dumps({"chats": chats, "whole": True}) + "\n\n"))
    page.reload()
    trees(page)
    expect(page.locator(MAP, has_text="Stara rozmowa")).to_have_count(5)
    page.locator(MAP, has_text="Jeszcze 35 rozmów").dblclick()
    expect(page.locator(SHELF, has_text="Stara rozmowa")).to_have_count(40)
    page.locator("#trQ").fill("rozmowa 40")
    expect(page.locator(SHELF)).to_have_count(1)
    chats.append({**chats[0], "id": "new", "project": "blog", "title": "Nowa rozmowa 40", "updated": day(-1)})
    expect(page.locator(SHELF)).to_have_count(2)  # one that begins while somebody looks, and what was typed stays
    expect(page.locator("#trQ")).to_have_value("rozmowa 40")
    expect(page.locator("#trQ")).to_be_focused()


def test_what_was_explained_is_there_in_another_browser(apps, visit):
    page = talk(apps, visit, library="shelves")
    expect(explain(page).locator("h3")).to_be_visible()
    other = visit(apps.lector, 1280, 800, cfg())
    trees(other)
    card = other.locator(SHELF, has_text="Dlaczego zwrot")
    expect(card).to_contain_text("1 wyjaśnienie")
    card.click()
    expect(other.locator("#woTree .mi-n")).not_to_have_count(0)
    other.evaluate("id => fetch('api/tree', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id, tree: null})})", "chat-claude-" + TALKS[0][0])
    other.reload()
    trees(other)
    expect(card).to_be_visible()
    expect(card).not_to_contain_text("wyjaśnienie")  # the conversation stays, what was explained is gone
    trees(page)
    page.reload()
    trees(page)  # and the first browser, which still holds a copy, does not bring it back
    expect(page.locator(SHELF, has_text="Dlaczego zwrot")).to_be_visible()
    expect(page.locator(SHELF, has_text="Dlaczego zwrot")).not_to_contain_text("wyjaśnienie")


def test_what_only_the_browser_held_is_kept_on_the_computer(apps, visit):
    """Left by a version that knew the storage of the browser alone."""
    old = {"id": "chat-claude-gone", "topic": "Rozmowa sprzed miesiąca", "lang": "pl", "chat": {"source": "claude", "id": "gone", "project": "webshop"}, "rootId": "root", "updatedAt": "2026-11-20T10:00:00.000Z", "shape": [],
           "nodes": {"root": {"id": "root", "parent": None, "title": "Rozmowa sprzed miesiąca", "kind": "root", "slides": []}, "a": {"id": "a", "parent": "root", "title": "Klucz idempotencji", "kind": "zoom", "at": 1, "slides": [],
                     "world": {"title": "Klucz", "kick": "Powtórka nic nie zmienia.", "place": "Szatnia", "gist": "Numerek z szatni zapisany przed wysłaniem."}}}}
    page = visit(apps.lector, 1280, 800, {**cfg(), "lector.v1.talks": json.dumps([old])})
    trees(page)
    expect(page.locator(SHELF, has_text="Rozmowa sprzed miesiąca")).to_contain_text("1 wyjaśnienie")
    other = visit(apps.lector, 1280, 800, cfg())
    trees(other)
    card = other.locator(SHELF, has_text="Rozmowa sprzed miesiąca")
    expect(card).to_contain_text("1 wyjaśnienie")
    card.click()  # the conversation itself is no longer on this computer, what was explained is
    expect(other.locator("#woTree .mi-n", has_text="Klucz idempotencji")).to_be_visible()


def test_a_browser_without_room_loses_nothing(apps, visit):
    page = talk(apps, visit, library="shelves")
    page.evaluate("() => { let n = 1 << 20; while (n > 10) try { localStorage.setItem('fill' + localStorage.length, 'x'.repeat(n)) } catch (e) { n >>= 1 } }")
    expect(explain(page).locator("h3")).to_be_visible()
    page.wait_for_function("fetch('api/trees').then(r => r.json()).then(d => d.trees.length)")
    page.reload()
    trees(page)
    expect(page.locator(SHELF, has_text="Dlaczego zwrot")).to_contain_text("1 wyjaśnienie")


def test_everything_explained_in_a_conversation_goes_at_once_and_comes_back(apps, visit):
    page = talk(apps, visit, library="shelves")
    expect(explain(page).locator("h3")).to_be_visible()
    page.wait_for_function("fetch('api/trees').then(r => r.json()).then(d => d.trees.length)")

    def wipe():
        page.locator("#tkTreeB").click()
        page.locator("#woMore").click()
        page.locator("#woMenu").get_by_role("button", name="Usuń wszystkie wyjaśnienia").click()

    wipe()
    expect(page.locator("#tkTurns .sx")).to_have_count(0)
    expect(page.locator("#toast")).to_contain_text("Usunięte wyjaśnienia: 1.")
    page.locator("#toast").get_by_role("button", name="Cofnij").click()
    trees(page)
    expect(page.locator(SHELF, has_text="Dlaczego zwrot")).to_contain_text("1 wyjaśnienie")
    page.locator("#tkList .tk-row", has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    wipe()
    page.wait_for_function("fetch('api/trees').then(r => r.json()).then(d => d.trees.every(t => !(t.shots || []).length))")
    page.reload()
    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()  # the conversation itself is whole
    expect(page.locator("#tkTurns .sx")).to_have_count(0)
    trees(page)
    expect(page.locator(SHELF, has_text="Dlaczego zwrot")).not_to_contain_text("wyjaśnienie")


def test_a_map_that_cannot_be_drawn_leaves_the_shelves(apps, visit):
    page = visit(apps.lector, 1280, 800, cfg(library="map"))
    page.locator("#tkTurns .tk-t").first.wait_for()
    page.evaluate("() => { const find = document.getElementById; document.getElementById = function (id) { if (id === 'mind-css') throw new Error('invented'); return find.call(this, id) } }")  # the first thing that mind.js asks for
    trees(page)
    expect(page.locator(SHELF, has_text="Compare SQLite")).to_be_visible()
