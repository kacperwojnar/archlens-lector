"""The map of the code beside the conversation on the new page (lector/web, under /next): what a message speaks of lights up, an agent draws on it, its
steps are told, and the drawing stays in the tree. The old page goes through the same here, and both must ask the server for the same."""
import json

import pytest
from playwright.sync_api import expect
from test_next_explain import settled, talk, trees
from test_next_talks import shot

DRAWN = {
    "title": "Drugi zwrot tego samego numeru", "kick": "Bramka pamięta numer i drugi raz nic nie wysyła", "pull": "Skąd bramka wie, że to powtórka?", "level": "steps", "summary": "Numer zostaje w bramce.", "lang": "pl",
    "nodes": [{"id": "a", "label": "OrderService.refund", "kind": "step", "at": ["OrderService.refund"]}, {"id": "b", "label": "PaymentGateway.refund", "kind": "service", "at": ["PaymentGateway.refund"], "cover": True}],
    "edges": [{"from": "a", "to": "b", "label": "prosi o zwrot"}],
    "steps": [{"h": "Sklep prosi o zwrot", "say": "Sklep podaje numer 1042. Prosi o zwrot.", "r": "`OrderService.refund` woła bramkę.", "show": ["a"]},
              {"h": "Bramka zna numer", "say": "Bramka zagląda do zapisków. Numer już tam jest.", "by": "but", "aha": True, "show": ["b"], "v": {"flow": 1}}],
    "next": ["Co po restarcie?"],
}


@pytest.fixture(params=["/", "/next"])
def on_map(request, apps, visit):
    page = talk(apps, visit, path=request.param)
    page.path = request.param
    page.drawing = []
    expect(page.locator("#tkMapB")).to_be_visible(timeout=20_000)
    info = page.request.get(apps.lector + "/api/map?source=claude&id=aaaaaaaa-0000-4000-8000-000000000001").json()

    def draw(route):
        page.drawing.append(route.request.post_data_json)
        checked = page.request.post(f"{apps.lector}/map/{info['key']}/api/drawings/check", data={"drawing": DRAWN, "scope": info["scope"]}).json()
        d = {**checked, "id": page.drawing[-1]["id"]}
        lines = [{"step": {"about": "payments.py", "places": []}}, {"drawing_starts": True}, {"done": True, "drawing": d, "usage": {"inputTokens": 5, "outputTokens": 7}}]
        route.fulfill(body="".join(json.dumps(x) + "\n" for x in lines))
    page.route("**/api/draw", draw)
    return page


def spots(page):
    """A message is shown on the map, and its places are named under it."""
    page.locator("#tkTurns .tk-a").last.locator(".tk-map").click()
    expect(page.locator("#woTale .wo-spots button").first).to_be_visible(timeout=20_000)
    return page.locator("#woTale")


def test_places_light_up_and_an_agent_draws(on_map):
    page, name = on_map, "old" if on_map.path == "/" else "next"
    tale = spots(page)
    expect(tale.locator("h2")).to_contain_text("Tu jest mowa o")
    page.wait_for_timeout(900)
    shot(page, f"{name}-codemap-spots")
    page.wait_for_function("document.querySelector('.wo-frame').contentWindow.Archlens")
    tale.get_by_role("button", name="Wytłumacz na mapie").click()
    expect(tale.locator("h2")).to_have_text("Sklep prosi o zwrot", timeout=15_000)
    expect(tale.locator(".wo-real")).to_contain_text("woła bramkę")
    expect(page.locator("#woSeg button")).to_have_count(2)
    page.wait_for_timeout(900)
    shot(page, f"{name}-codemap-drawn")
    page.locator("#woNextB").click()
    expect(tale.locator(".wo-turn")).to_contain_text("Skąd bramka wie, że to powtórka?")
    page.wait_for_function("document.querySelector('.wo-frame').contentWindow.Archlens.board.state.step === 1")
    tale.locator(".wo-turn").click()
    expect(tale.locator("h2")).to_have_text("Bramka zna numer")
    settled(page)
    kept = [n for n in trees(page)[0]["nodes"].values() if n["kind"] == "map"]
    assert len(kept) == 1 and kept[0]["title"] == DRAWN["title"] and len(kept[0]["d"]["steps"]) == 2 and len(kept[0]["slides"]) == 2
    assert "proof" not in kept[0]["d"]["nodes"][0]  # what the code says is asked again when it opens
    page.locator("#woClose").click()
    page.locator("#tkTurns .tk-a").last.locator(".tk-stamp").click()  # and again out of the tree
    expect(tale.locator("h2, .wo-turn").first).to_be_visible(timeout=20_000)
    page.locator("#woQ").fill("Co po restarcie?")
    page.locator("#woQgo").click()
    expect(page.locator("#woSeg button")).to_have_count(2, timeout=15_000)
    assert len(page.drawing) == 2 and page.drawing[1]["start"] == kept[0]["id"] and page.drawing[1]["question"].startswith("Co po restarcie?")


def test_both_pages_ask_the_agent_for_the_same(apps, visit, request):
    asked = []
    for path in ("/", "/next"):
        page = talk(apps, visit, path=path)
        page.route("**/api/draw", lambda route: (asked.append(route.request.post_data_json), route.fulfill(body='{"error":"Nic z tego"}\n')))
        spots(page).get_by_role("button", name="Wytłumacz na mapie").click()
        expect(page.locator("#woTale")).to_contain_text("Nic z tego", timeout=15_000)
        expect(page.locator("#woTale").get_by_role("button", name="Spróbuj jeszcze raz")).to_be_visible()
    old, new = ({k: v for k, v in x.items() if k != "id"} for x in asked)
    assert old == new


def test_a_folder_without_a_map_says_why(apps, visit):
    page = visit(apps.lector + "/next", 1280, 860, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False})})
    page.route("**/api/map?*", lambda route: route.fulfill(json={"ok": False, "why": "parsers", "name": "webshop", "setup": {"state": "failed", "detail": "Brak sieci"}}))
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkMapB").click()
    expect(page.locator("#woTale")).to_contain_text("Tu nie ma jeszcze mapy")
    expect(page.locator("#woTale").get_by_role("button", name="Zainstaluj")).to_be_enabled()


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_from_the_cards_to_the_map_and_back(apps, visit, width, high):
    page = talk(apps, visit, width, high)
    expect(page.locator("#tkMapB")).to_be_visible(timeout=20_000)
    page.keyboard.press("g")
    expect(page.locator("#woTale h2")).to_contain_text("rozmowa", timeout=20_000)
    page.wait_for_timeout(900)
    shot(page, f"next-codemap-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#woShowB").click()  # nobody has told it yet: a page with a button, and no question to a model
    expect(page.locator("#woStage").get_by_role("button", name="Zbuduj działający model")).to_be_visible()
    page.keyboard.press("g")
    expect(page.locator("#woTale h2")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#wo")).to_have_count(0)
