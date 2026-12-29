"""Files that answer, archlens joined on claude.ai, a list put right, and where a conversation stands."""
import json

from playwright.sync_api import expect
from conftest import in_order
from test_marking import MARK
from test_explain import settled, talk, told, trees
from test_projects import added, folder  # noqa: F401 (a fixture)
from test_talks import shot

DESK = """(() => { const files = { '~/.archlens/outbox/a.json': JSON.stringify({ id: 'a', title: 'Zwroty w sklepie', material: 'class Gate { bool Refund(int id) => done.Add(id); }', lang: 'pl' }) }, moved = window.moved = [], docs = new Map(); let heard = null;
  const tell = () => heard && heard({ docs: [...docs].map(([id, x]) => ({ id, data: () => x, exists: true })), metadata: { fromCache: false } });
  let state = 'prompt';
  const desktop = { app: { dock: { setIcon() {} } }, window: { show() { window.shown = true } }, install: {},
    permissions: { state: async () => state, request: async () => { state = 'granted'; return { 'full-access': state } }, manage: async () => {} },
    fs: { exists: async () => true, readdir: async () => Object.keys(files).map(p => ({ name: p.split('/').pop(), isFile: true })), readFile: async p => files[p], mkdir: async () => {}, rename: async (a, b) => { moved.push(b); delete files[a] } } };
  window.claude = { use: async n => n === 'desktop' ? desktop : n === 'sample' ? async p => { (window.asked ??= []).push(p); return { text: '' } } : null }; })()"""


def test_archlens_is_joined_as_an_app_on_claude_ai(apps, chromium):
    context = chromium.new_context(locale="pl-PL", reduced_motion="reduce", viewport={"width": 1280, "height": 860})
    context.add_init_script(DESK)
    page = context.new_page()
    page.route(lambda url: url.split("#")[0] != apps.lector + "/", lambda route: route.fulfill(status=404, body=""))
    page.goto(apps.lector + "/#projects")
    card = page.locator("#archCard")
    expect(card).to_contain_text("Pozwól Lectorowi czytać")
    shot(page, "archlens-card")
    card.get_by_role("button", name="Połącz archlensa").click()
    page.wait_for_function("moved.length === 1 && window.shown && (window.asked || []).some(p => p.includes('done.Add'))")  # taken once, and a lesson is asked for
    assert page.evaluate("moved") == ["~/.archlens/outbox/sent/a.json"]
    context.close()


def test_with_the_server_the_card_only_says_how(apps, visit):
    page = visit(apps.lector + "/#projects", 1280, 860, storage={"lector.v1.cfg": json.dumps({"lang": "en"})})
    expect(page.locator("#archCard")).to_contain_text("press Explain in Lector")
    expect(page.locator("#archCard button")).to_have_count(0)


def test_words_in_a_file_are_asked_about(apps, visit, folder):  # noqa: F811
    page = added(apps, visit, folder)
    page.locator(".pj-item", has_text="Gate.cs").last.get_by_role("button", name="Otwórz").click()
    expect(page.locator("#fvCode")).to_contain_text("done.Add")
    assert page.evaluate(MARK, ["#fvCode", "HashSet"])
    expect(page.locator("#explain")).to_be_visible()
    expect(page.locator("#goDeeper")).to_have_count(0)  # nothing can grow here
    page.keyboard.type("co to jest?", delay=20)
    page.keyboard.press("Enter")
    expect(page.locator("#exAns .xa")).not_to_have_text("…")
    said = page.asked[-1]["prompt"]
    assert "a fragment of a code file" in said and "Gate.cs" in said and "«HashSet»" in said and "«co to jest?»" in said


def test_where_it_stands_is_said_on_request(apps, visit):
    for tree in (apps.home / "trees").glob("*.json"):
        tree.unlink()
    page = talk(apps, visit)
    asked = told(page)
    page.get_by_role("button", name="Pokaż, gdzie jesteście").click()
    expect(page.locator("#tkStrip .go, #tkStrip div").first).to_be_visible(timeout=15_000)
    settled(page)
    assert len(asked) == 1 and asked[0]["prompt"].startswith("A person works with a coding agent and has lost the thread.")
    assert in_order(asked[0]["prompt"], "<<<CONVERSATION", "#1 PERSON", "Dlaczego zwrot pieniędzy idzie czasem dwa razy?", "sprawdza teraz `self.done`", "CONVERSATION>>>", "Language: Polish", '{"note":{"goal":') == []


def test_what_came_next_is_told_from_where_it_was_left(apps, visit):
    page = talk(apps, visit, tell="show", wide="cards")
    asked = told(page)
    whole = page.locator("#tkWhole")
    expect(whole).to_have_text("Zwizualizuj rozmowę")
    whole.click()
    expect(page.locator("#woNext button").first).to_be_visible(timeout=15_000)
    page.locator("#woClose").click()
    expect(whole).to_have_text("Wróć do wizualizacji")
    settled(page)
    page.evaluate("""async () => { const t = JSON.parse(localStorage['lector.v1.talks'])[0], id = t.id, r = t.nodes[t.rootId]; r.upto = 1; r.uptoSize = 9999; t.updatedAt = new Date(Date.now() + 1000).toISOString();
      localStorage['lector.v1.talks'] = JSON.stringify([t]); await fetch('api/tree', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id, tree: t})}) }""")
    page.reload()
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(whole).to_have_text("Dorysuj ciąg dalszy")
    whole.click()
    expect(page.locator("#woNext button").first).to_be_visible(timeout=15_000)
    prompt = asked[-1]["prompt"]
    assert "EXPLAIN only what came after" in prompt and "#3 PERSON (NEW)" in prompt and "#2 AGENT (NEW)" not in prompt


def test_one_thing_on_a_list_is_put_right_and_the_list_becomes_slides(apps, visit):
    page = talk(apps, visit, tell="all", wide="cards")
    asked = told(page)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    page.locator("#woStage .ev-i").first.wait_for(timeout=15_000)
    expect(page.locator("#woAim")).to_be_visible(timeout=15_000)
    page.wait_for_timeout(500)
    items = lambda: [x["does"] for n in trees(page)[0]["nodes"].values() if n["world"] and n["world"].get("every") for x in n["world"]["every"]["items"]]
    was = items()
    page.locator("#woAim").get_by_role("button", name="Popraw to miejsce").click()
    page.locator("#woQ").fill("opis jest niejasny")
    page.locator("#woQ").press("Enter")
    expect(page.locator("#woAim")).to_contain_text("Poprzednia wersja", timeout=15_000)
    settled(page)
    assert len(items()) == len(was) and sum(a != b for a, b in zip(items(), was)) == 1
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Przygotuj slajdy jeszcze raz").click()
    expect(page.locator("#slAim")).to_be_visible(timeout=20_000)
    assert any("into slides with a narrator" in a["prompt"] for a in asked)
