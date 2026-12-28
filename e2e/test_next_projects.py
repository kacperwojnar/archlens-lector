"""Projects on the new page (lector/web, under /next): a folder with code that somebody has added, its map, and the way through its files. Both pages keep
the same maps; that they read the same out of the code is checked in lector/web/src/features/projects/projects.test.ts."""
import json

import pytest
from playwright.sync_api import expect
from test_next import PL
from test_next_explain import told
from test_next_talks import shot

ORDERS = """[Route("orders")]
public class OrdersController(Gate gate) : ControllerBase
{
    [HttpPost("{id}/cancel")]
    public IActionResult Cancel(int id) => Ok(gate.Refund(id));
}
"""
GATE = """public class Gate
{
    public bool Refund(int id) => done.Add(id); // <img src=x onerror=hurt()>
    readonly HashSet<int> done = [];
}
"""


@pytest.fixture
def folder(tmp_path):
    root = tmp_path / "sklep"
    for name, text in {"src/OrdersController.cs": ORDERS, "src/Gate.cs": GATE, "node_modules/x/index.js": "function hidden() {}", "logo.png": "png"}.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text)
    return root


def added(apps, visit, folder, width=1440, high=900):
    page = visit(apps.lector + "/next#projects", storage=PL)
    page.asked = told(page)
    expect(page.locator(".pj-drop")).to_be_visible()
    page.locator(".pj-drop input").set_input_files(str(folder))
    expect(page.locator(".pj-map .ar")).to_have_count(2)
    page.set_viewport_size({"width": width, "height": high})  # a phone cannot choose a folder, but it can read a map
    return page


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_a_folder_becomes_a_map_and_only_its_names_go_to_the_model(apps, visit, folder, width, high):
    page = added(apps, visit, folder, width, high)
    expect(page.locator(".treehead b")).to_have_text("Sklep ze zwrotami")
    expect(page.locator(".treehead span")).to_contain_text("Pliki: 2")
    assert len(page.asked) == 1 and "Refund L3" in page.asked[0]["prompt"]
    assert "done.Add" not in page.asked[0]["prompt"] and "hidden" not in page.asked[0]["prompt"]
    page.locator(".pj-map .ar", has_text="Bramka").click()
    expect(page.locator("#atlasView")).to_contain_text("Oddaje pieniądze dokładnie raz.")
    for words in ("POST /orders/{id}/cancel", "Odwołuje zamówienie.", "pieniądze wracają do klienta", "Klucz idempotencji"):
        expect(page.locator("#atlasView")).to_contain_text(words)
    expect(page.locator(".pj-kind")).to_have_count(1)  # what the map names and what stands in the code is one
    shot(page, f"next-project-{width}")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_a_name_in_a_file_leads_to_where_it_is_defined(apps, visit, folder):
    page = added(apps, visit, folder)
    page.locator("#fileQ").fill("orders")
    page.locator(".pj-list.scroll .pj-item").get_by_role("button", name="Otwórz").click()
    expect(page.locator(".treehead b")).to_have_text("src/OrdersController.cs")
    shot(page, "next-project-file")
    page.locator("#fvCode").get_by_role("button", name="Refund").click()
    expect(page.locator(".treehead b")).to_have_text("src/Gate.cs")
    expect(page.locator("#fvCode .ln.on")).to_contain_text("public bool Refund")
    assert page.locator("#fvCode img").count() == 0
    page.keyboard.press("Escape")
    expect(page.locator(".pj-map .ar")).to_have_count(2)


def test_where_something_happens(apps, visit, folder):
    page = added(apps, visit, folder)
    page.locator("#whereIn").fill("gdzie oddajemy pieniądze?")
    page.locator("#whereIn").press("Enter")
    found = page.locator("#whereRes")
    expect(found).to_contain_text("Zwrot wychodzi z bramki.")
    expect(found.locator(".pj-snip")).to_contain_text("done.Add")
    expect(found.get_by_role("button")).to_have_count(1)  # a file that is not there cannot be opened
    found.get_by_role("button").click()
    expect(page.locator("#fvCode .ln.on")).to_contain_text("public bool Refund")


def test_a_project_is_kept_deleted_and_taken_back_and_the_old_page_opens_it(apps, visit, folder):
    page = added(apps, visit, folder)
    page.reload()
    expect(page.locator(".pj-map .ar")).to_have_count(2)  # its address is the project
    page.get_by_role("button", name="Inne foldery").click()
    row = page.locator(".pj-item", has_text="Sklep ze zwrotami")
    row.get_by_role("button", name="Usuń").click()
    expect(row).to_have_count(0)
    page.locator("#toast").get_by_role("button").click()
    expect(row).to_have_count(1)
    row.get_by_role("button", name="Otwórz").click()
    expect(page.locator("#fileQ")).to_be_visible()  # with its code
    kept = page.evaluate("JSON.parse(localStorage['lector.v1.projects'])[0]")
    assert {"id", "name", "updatedAt", "fileCount", "lines", "paths", "atlas", "source", "changes"} <= set(kept)
    page.goto(apps.lector + "/#projects")
    page.locator("#atlasView .atitem").get_by_role("button", name="Otwórz").click()
    expect(page.locator("#atTitle")).to_have_text("Sklep ze zwrotami")
    expect(page.locator("#fileQ")).to_be_visible()


def test_the_exact_map_and_the_change_from_archlens(apps, visit, folder):
    saved = {"id": "p-sklep", "name": "sklep", "updatedAt": "2026-12-01T00:00:00Z", "fileCount": 2, "lines": 11, "paths": ["src/Gate.cs"], "source": "archlens",
             "atlas": {"title": "Sklep", "summary": "", "areas": [{"id": "a", "name": "Bramka", "role": "", "files": ["src/Gate.cs"]}], "flows": [], "entries": [{"name": "GET /x", "kind": "http", "file": "src/Gate.cs", "line": 1, "what": "", "trace": ["src/Gate.cs"]}], "terms": [], "patterns": []},
             "changes": {"title": "Zwrot tylko raz", "label": "main", "brief": {"goal": "Powtórka nie kosztuje.", "explained": True, "steps": [{"n": 1, "title": "Bramka pamięta", "text": "Numer zostaje.", "picture": "cache-aside"}]},
                         "notes": [{"n": 1, "title": "Refund", "kind": "added", "file": "src/Gate.cs", "line": 3, "before": "dwa zwroty", "after": "jeden", "code": ["done.Add(id)"]}]}}
    page = visit(apps.lector + "/next#projects", storage={**PL, "lector.v1.projects": json.dumps([saved])})
    page.locator(".pj-item").get_by_role("button", name="Otwórz").click()
    expect(page.locator("#toast")).to_contain_text("nie ma kodu projektu")
    card = page.locator(".pj-card").first
    for words in ("Zwrot tylko raz (main)", "Powtórka nie kosztuje.", "Przedtem: dwa zwroty", "Teraz: jeden"):
        expect(card).to_contain_text(words)
    page.wait_for_function("() => document.querySelector('.pj-pic').shadowRoot.querySelector('svg')")
    page.locator(".pj-drop input").set_input_files(str(folder))
    expect(page.locator("#toast")).to_contain_text("Dokładna mapa z archlensa zostaje")
    page.locator(".pj-card").first.get_by_role("button", name="Otwórz").click()
    expect(page.locator("#fvCode .ln.on")).to_contain_text("public bool Refund")
    kept = page.evaluate("JSON.parse(localStorage['lector.v1.projects'])[0]")
    assert kept["atlas"]["entries"][0]["trace"] == ["src/Gate.cs"] and kept["changes"] == saved["changes"]
