"""The map from far and near, the scenes that move on it, and the field that understands what somebody wants to see."""
import os
import re
import subprocess
import sys

import pytest
from playwright.sync_api import expect

from conftest import ROOT, free_port

sys.path.insert(0, str(ROOT / "archlens"))


@pytest.fixture(scope="session")
def billing(apps, tmp_path_factory):
    """archlens on a project of several parts, with a change that is not saved yet."""
    from tests.billing import cancel_change, seed_billing
    from tests.conftest import run_git

    root = tmp_path_factory.mktemp("code") / "billing"
    root.mkdir()
    run_git(root, "init", "-q", "-b", "main")
    run_git(root, "config", "user.email", "e2e@example.invalid")
    run_git(root, "config", "user.name", "e2e")
    seed_billing(root)
    cancel_change(root)
    url = f"http://127.0.0.1:{free_port()}"
    apps.begin([sys.executable, "-m", "archlens", "serve", str(root), "--port", url.rsplit(":", 1)[1], "--no-open"], {}, url + "/api/info", root.parent / "archlens.log")
    return url, root


def level(page, name):
    expect(page.locator("#lift [aria-pressed=true]")).to_have_text(name)


def test_it_opens_on_the_system_and_goes_down_to_the_code_and_back(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    level(page, "System")
    api = page.locator(".unit", has_text="Billing.Api")
    expect(api).to_contain_text("Przyjmuje zapytania przez 5 wejść i ogłasza 4 wiadomości.")
    expect(page.locator("#sys")).to_be_visible()
    api.click()
    expect(page.locator("#sys")).to_be_hidden()
    expect(page.locator("#crumbs")).to_contain_text("Billing.Api")
    expect(page.locator(".card", has_text="InvoiceService").first).to_be_in_viewport()
    page.keyboard.press("4")
    level(page, "Kod")
    expect(page.locator(".peek").first).to_be_attached()
    page.keyboard.press("2")
    level(page, "Części")
    page.locator("#crumbs button").first.click()
    level(page, "System")
    expect(page.locator("#sys")).to_be_visible()


@pytest.mark.parametrize("motion", ["reduce", "no-preference"])
def test_the_wheel_goes_through_a_poster_and_back(billing, visit, motion):
    page = visit(billing[0] + "/#scope=none", reduced_motion=motion)
    level(page, "System")
    box = page.locator(".unit", has_text="Billing.Data").bounding_box()
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    for _ in range(40):
        page.mouse.wheel(0, -240)
        page.wait_for_timeout(40)
        if page.locator("#sys").is_hidden():
            break
    expect(page.locator("#sys")).to_be_hidden()
    expect(page.locator("#crumbs")).to_contain_text("Billing.Data")
    page.wait_for_function("!document.body.classList.contains('flying')")
    for _ in range(60):
        page.mouse.wheel(0, 240)
        page.wait_for_timeout(40)
        if page.locator("#sys").is_visible():
            break
    expect(page.locator("#sys")).to_be_visible()
    level(page, "System")


def test_the_change_is_on_the_posters(billing, visit):
    page = visit(billing[0] + "/")
    expect(page.locator(".unit.changed")).to_have_count(3)
    expect(page.locator(".unit", has_text="Billing.Contracts")).to_contain_text("nowe: 1")
    expect(page.locator(".unit", has_text="billing-web")).not_to_contain_text("zmienione")


def test_a_question_becomes_a_scene(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    ask, hint, scene = page.locator("#askQ"), page.locator("#hint"), page.locator("#scene")
    ask.click()
    expect(hint).to_contain_text("Co chcesz zobaczyć?")
    ask.press_sequentially("gdzie są faktury")
    expect(hint).to_contain_text("Mogę to pokazać tak")
    expect(hint.locator(".hn").first).to_contain_text("Gdzie jest Invoice")
    ask.press("Enter")
    expect(scene).to_contain_text("Gdzie jest Invoice")
    expect(scene).to_contain_text("faktury")
    expect(page.locator("#stage .sc-mark")).to_have_count(6)
    page.keyboard.press("ArrowRight")
    expect(scene.locator("li.on")).to_contain_text("Tu widzą to ludzie")
    scene.get_by_role("button", name="jak żyje").click()
    expect(page.locator("#strip")).to_contain_text("Submitted")
    page.keyboard.press("Escape")
    expect(scene).to_be_hidden()
    expect(page.locator("#stage .sc-mark")).to_have_count(0)


def test_another_reading_can_be_chosen(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    page.locator("#askQ").click()
    page.locator("#askQ").press_sequentially("kto może zatwierdzić fakturę")
    expect(page.locator("#hint .hn").first).to_contain_text("Manager i Owner")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Enter")
    expect(page.locator("#scene h2")).not_to_have_text("")
    page.locator("#scene").get_by_text("Chodziło mi o coś innego").click()
    page.locator(".sc-others button").first.click()
    expect(page.locator("#scene h2")).to_contain_text("Approve invoice")


def test_the_marks_stay_on_their_cards_while_the_camera_moves(billing, visit):
    page = visit(billing[0] + "/#scope=none", 1456, 827, reduced_motion="no-preference")
    page.locator("#lensSlot").get_by_role("button", name="Jak żyje Invoice", exact=True).click()
    expect(page.locator("#strip")).to_be_visible()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(120)
    page.keyboard.press("ArrowRight")  # a second flight takes over from the first
    level(page, "Części")
    page.wait_for_timeout(1300)
    far = """() => { const cards = [...document.querySelectorAll('#world .card.cast')].map(c => c.getBoundingClientRect());
      const strip = document.querySelector('#strip').getBoundingClientRect().top;
      return { hidden: cards.filter(c => c.bottom > strip).length, cards: cards.length, off: [...document.querySelectorAll('#stage .sc-mark .disc')].map(m => m.getBoundingClientRect()).map(m => ({ x: m.x + m.width / 2, y: m.y + m.height / 2 }))
        .filter(m => !cards.some(c => Math.abs(c.right - m.x) < 45 && Math.abs(c.top - m.y) < 25)).length }; }"""
    assert page.evaluate(far) == {"hidden": 0, "cards": 3, "off": 0}


def test_what_the_code_does_not_know_is_said_and_is_answered_beside_the_map(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    sent = []
    page.route("**/api/shot", lambda route: (sent.append(route.request.post_data_json), route.fulfill(body='{"text": "{\\"h\\":\\"W tym kodzie nie ma kuriera.\\"}"}\n{"done": true}\n')))
    page.locator("#askQ").click()
    page.locator("#askQ").press_sequentially("dlaczego kurier czeka")
    expect(page.locator("#hint")).to_contain_text("Nie ma w tym kodzie: „kurier”")
    page.locator("#askQ").press("Enter")
    expect(page.locator("#hint")).to_be_hidden()
    expect(page.locator("#scene")).to_be_hidden()
    expect(page.locator("#say h3")).to_have_text("W tym kodzie nie ma kuriera.")
    assert "dlaczego kurier czeka" in sent[0]["prompt"]


def test_the_scenes_of_the_header_open_and_close(billing, visit):
    page = visit(billing[0] + "/")
    chip = page.locator("#lensSlot").get_by_role("button", name="Co porusza ta zmiana")
    chip.click()
    expect(page.locator("#scene")).to_contain_text("Co się zmieniło")
    expect(page.locator(".unit.cast")).to_have_count(3)
    chip.click()
    expect(page.locator("#scene")).to_be_hidden()


@pytest.mark.parametrize("width, height", [(390, 844), (1440, 900)])
def test_everything_stays_on_the_screen(billing, visit, width, height):
    page = visit(billing[0] + "/#scope=none", width, height, reduced_motion="no-preference")
    page.locator("#lensSlot").get_by_role("button", name="Oprowadź mnie").click()
    expect(page.locator("#scene")).to_be_visible()
    page.wait_for_function("!document.querySelector('#scene').getAnimations().length")
    for sel in ("#scene", "#lift", "#ask"):
        box = page.locator(sel).bounding_box()
        assert box["x"] >= 0 and box["x"] + box["width"] <= width and box["y"] + box["height"] <= height, sel
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_other_language_says_it_all_again(billing, visit):
    page = visit(billing[0] + "/#scope=none", storage={"archlens.lang": "en"})
    expect(page.locator(".unit", has_text="Billing.Api")).to_contain_text("Takes requests through 5 ways in and announces 4 messages.")
    page.locator("#lensSlot").get_by_role("button", name="Where Invoice is").click()
    expect(page.locator("#scene")).to_contain_text("In short")
    page.evaluate("Words.set('pl')")
    expect(page.locator("#scene")).to_contain_text("W skrócie")
    expect(page.locator(".unit", has_text="Billing.Api")).to_contain_text("Przyjmuje zapytania")


def test_an_exported_file_shows_the_same(billing, visit, tmp_path):
    out = tmp_path / "billing.html"
    subprocess.run([sys.executable, "-m", "archlens", "export", str(billing[1]), "--out", str(out)], check=True, capture_output=True, env={**os.environ, "PYTHONPATH": str(ROOT / "archlens"), "ARCHLENS_NO_UPDATE_CHECK": "1"})
    page = visit(out.as_uri())
    expect(page.locator(".unit")).to_have_count(6)
    page.locator("#askQ").click()
    page.locator("#askQ").press_sequentially("gdzie są faktury")
    expect(page.locator("#hint .hn").first).to_contain_text("Invoice")
    page.locator("#askQ").press("Enter")
    expect(page.locator("#scene h2")).to_contain_text("Invoice")
    expect(page.locator("#stage .sc-mark").first).to_be_attached()


def test_the_map_inside_another_page_stays_as_it_was(billing, visit):
    page = visit(billing[0] + "/?embed=1&lang=pl#scope=none")
    expect(page.locator(".card").first).to_be_visible()
    for sel in ("#sys", "#lift", "#scene", "#hint", "#crumbs"):
        expect(page.locator(sel)).to_be_hidden()
    assert re.search(r"lens|zmian|Invoice", page.locator(".lc").first.inner_text())


@pytest.fixture(scope="session")
def huge(apps, tmp_path_factory):
    """One package of 26 folders with 494 classes: too much for one look at every level but the first."""
    from tests.conftest import run_git

    root = tmp_path_factory.mktemp("code") / "world"
    for i in range(26):
        for j in range(19):
            path = root / "src" / f"area{i:02d}" / f"thing{j:02d}.py"
            path.parent.mkdir(parents=True, exist_ok=True)
            to, other = (i + 1 + j % 7) % 26, (j + 1) % 19
            path.write_text(f"from src.area{to:02d}.thing{other:02d} import A{to}Thing{other}\n\n\nclass A{i}Thing{j}:\n    def __init__(self, other: A{to}Thing{other}):\n        self.other = other\n\n    def run(self):\n        return self.other.run()\n", encoding="utf-8")
    run_git(root, "init", "-q", "-b", "main")
    run_git(root, "config", "user.email", "e2e@example.invalid")
    run_git(root, "config", "user.name", "e2e")
    run_git(root, "add", "-A")
    run_git(root, "commit", "-qm", "The world")
    url = f"http://127.0.0.1:{free_port()}"
    apps.begin([sys.executable, "-m", "archlens", "serve", str(root), "--port", url.rsplit(":", 1)[1], "--no-open"], {}, url + "/api/info", root.parent / "archlens.log")
    return url


def test_a_very_large_project_opens_part_by_part(huge, visit):
    page = visit(huge + "/#scope=none")
    expect(page.locator(".unit")).to_have_count(24)
    expect(page.locator(".unit", has_text="pozostałe")).to_have_count(1)
    expect(page.locator(".sys-note")).to_be_visible()
    drawn = page.locator("#sys .way:not(.faint)").count()
    assert 24 <= drawn <= 40 and page.locator("#sys .way").count() > 100
    page.locator(".unit", has_text="area03").hover()
    expect(page.locator(".unit.mate").nth(8)).to_be_attached()
    page.locator(".unit", has_text="area03").click()
    expect(page.locator("#sys")).to_be_hidden()
    expect(page.locator(".card")).to_have_count(19)
    expect(page.locator("#crumbs")).to_contain_text("area03")
    expect(page.locator(".module")).to_contain_text("19 z 494 typów")
