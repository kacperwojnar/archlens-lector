"""What the product does, above the map: use cases that a model writes, the way from a step into the code and back, and changing them with words."""
import json
import os
import re
import subprocess
import sys

import pytest
from playwright.sync_api import expect

from conftest import ROOT
from test_levels import billing, level  # noqa: F401  the same project


def described(page):
    """The level with everything written on it, whoever wrote it: this test or one before."""
    page.wait_for_function("window.Archlens && Archlens.laid && Archlens.laid.then(() => true)", timeout=30000)  # the map prints its engravings in one go when it opens, and hears no click meanwhile
    page.locator("#lift").get_by_role("button", name="Co robi").click()
    level(page, "Co robi")
    page.wait_for_function("Business.has || document.querySelector('.bz-none')")
    if page.locator(".bz-none").count():
        page.get_by_role("button", name="Opisz", exact=True).click()
    expect(page.locator(".bz-card")).to_have_count(3)
    expect(page.locator(".bz-busy")).to_have_count(0)
    return page.locator('.bz-card[data-case="submit"]')


def forget(root):
    for f in (root / ".git" / "archlens").glob("business-*.json"):
        f.unlink()


def still(page):
    page.wait_for_function("(() => { const k = Business.tf.k, ok = k > .5 && window.wasAt === k; window.wasAt = k; return ok; })()", polling=120)


def settle(page):
    page.wait_for_function("!document.body.classList.contains('flying')")


def test_a_model_describes_what_the_program_does(billing, visit):
    forget(billing[1])
    page = visit(billing[0] + "/#scope=none")
    expect(page.locator(".unit", has_text="Billing.Domain")).to_contain_text("Najważniejsze pojęcia")
    page.locator("#lift").get_by_role("button", name="Co robi").click()
    expect(page.locator(".bz-none")).to_contain_text("Co ten program robi dla ludzi?")
    card = described(page)
    expect(page.locator(".bz-top")).to_contain_text("a pieniądze przychodzą na czas")
    expect(page.locator(".bz-area")).to_have_count(2)
    expect(page.locator("#biz")).to_have_class(re.compile(r"\bfar\b"))  # from afar only the names
    page.locator(".bz-card", has_text="Wyślij fakturę").click(position={"x": 60, "y": 60})
    expect(page.locator("#biz")).not_to_have_class(re.compile(r"\bfar\b"))
    expect(page.locator("#crumbs")).to_contain_text("Obieg faktury")
    expect(card.locator(".bz-row").nth(1)).to_contain_text("InvoicesController.Submit")
    expect(card.locator(".bz-row").nth(1).locator(".hot")).to_contain_text("Accountant")  # the very line that proves it
    expect(card).to_contain_text("Kod tego nie pokazuje.")
    expect(page.locator(".bz-old")).to_contain_text("1")
    page.locator("#lift").get_by_role("button", name="System").click()
    level(page, "System")
    expect(page.locator(".unit", has_text="Billing.Domain")).to_contain_text("Pilnuje, co wolno zrobić z fakturą.")  # the parts are told in the same words


@pytest.mark.parametrize("motion", ["reduce", "no-preference"])
def test_a_step_leads_into_the_code_and_back(billing, visit, motion):
    page = visit(billing[0] + "/#scope=none", reduced_motion=motion)
    card = described(page)
    card.click(position={"x": 60, "y": 60})
    still(page)
    card.get_by_role("button", name="Sprawdza, że to nadal szkic").click()
    expect(page.locator("#crumbs")).to_contain_text("Invoice")
    settle(page)
    expect(page.locator("#biz")).to_have_class(re.compile(r"\baway\b"))
    level(page, "Kod")
    expect(page.locator("#world .card.selected .selected").first).to_be_in_viewport()
    expect(page.locator("#inspector")).to_contain_text("Co ludzie z tym robią")
    page.get_by_role("button", name="Wróć do: Wyślij fakturę do akceptacji").click()
    settle(page)
    level(page, "Co robi")
    expect(card).to_be_in_viewport()
    assert page.evaluate("Business.tf.k") > .5


def test_the_wheel_goes_from_the_use_case_into_the_code_and_all_the_way_out(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    card = described(page)
    card.click(position={"x": 60, "y": 60})
    page.wait_for_timeout(100)
    box = card.locator(".bz-row").nth(2).bounding_box()
    page.mouse.move(box["x"] + 80, box["y"] + 20)
    for _ in range(60):
        page.mouse.wheel(0, -240)
        page.wait_for_timeout(30)
        if not page.evaluate("Business.on"):
            break
    settle(page)
    level(page, "Kod")
    expect(page.locator("#crumbs")).to_contain_text("Billing.")
    page.mouse.move(500, 400)
    for _ in range(140):
        page.mouse.wheel(0, 240)
        page.wait_for_timeout(30)
        if page.evaluate("Business.on"):
            break
    level(page, "Co robi")


def test_it_is_changed_with_words_and_the_words_can_stay(billing, visit):
    forget(billing[1])
    page = visit(billing[0] + "/#scope=none")
    card = described(page)
    page.get_by_role("button", name="Zmień słowami").click()
    pop = page.locator(".bz-pop")
    pop.locator("[name=guide]").fill("Mów o kierowniku, nie o menedżerze.")
    pop.locator("[name=remark]").fill("Pierwszy przypadek nazwij tak, żeby było widać kierownika.")
    pop.locator("[name=remark]").press("Enter")
    expect(card.locator("h3")).to_have_text("Oddaj fakturę kierownikowi")
    expect(page.locator(".bz-card")).to_have_count(3)  # the others stay as they are
    expect(page.locator(".bz-busy")).to_have_count(0)
    page.get_by_role("button", name="Zmień słowami").click()
    expect(pop.locator("[name=guide]")).to_have_value("Mów o kierowniku, nie o menedżerze.")
    assert json.loads(page.evaluate("fetch('api/settings').then(r => r.text())"))["settings"]["guides"]["cases"] == "Mów o kierowniku, nie o menedżerze."
    pop.get_by_role("button", name="Wróć do poprzedniej wersji").click()
    expect(card.locator("h3")).to_have_text("Wyślij fakturę do akceptacji")


def test_one_person_is_picked_out(billing, visit):
    page = visit(billing[0] + "/#scope=none")
    card = described(page)
    page.get_by_role("group", name="Kto to robi").get_by_role("button", name="Kierownik").click()
    expect(page.locator(".bz-card.off")).to_have_count(2)
    expect(card).to_have_class(re.compile(r"\boff\b"))
    page.keyboard.press("0")
    level(page, "Co robi")
    page.keyboard.press("1")
    level(page, "System")
    page.keyboard.press("0")
    level(page, "Co robi")


def test_it_can_be_used_on_a_phone(billing, visit):
    page = visit(billing[0] + "/#scope=none", 390, 844)
    card = described(page)
    card.click(position={"x": 40, "y": 40})
    still(page)
    row = card.get_by_role("button", name="Wpuszcza tylko księgowość")
    expect(row).to_be_in_viewport()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    row.click()
    settle(page)
    expect(page.locator("#biz")).to_have_class(re.compile(r"\baway\b"))
    page.get_by_role("button", name="Wróć do: Wyślij fakturę do akceptacji").click()
    level(page, "Co robi")


def test_an_exported_file_carries_the_use_cases(billing, visit, tmp_path):
    described(visit(billing[0] + "/#scope=none"))
    out = tmp_path / "map.html"
    subprocess.run([sys.executable, "-m", "archlens", "export", str(billing[1]), "--out", str(out), "--drawings"], check=True, capture_output=True, env={**os.environ, "PYTHONPATH": str(ROOT / "archlens"), "PYTHONUTF8": "1"})
    page = visit(out.as_uri())
    page.locator("#lift").get_by_role("button", name="Co robi").click()
    expect(page.locator(".bz-card")).to_have_count(3)
    expect(page.get_by_role("button", name="Zmień słowami")).to_have_count(0)  # nobody answers in a file
    page.locator('.bz-card[data-case="submit"]').click(position={"x": 60, "y": 60})
    page.locator('.bz-card[data-case="submit"]').get_by_role("button", name="Sprawdza, że to nadal szkic").click()
    expect(page.locator("#crumbs")).to_contain_text("Billing.Domain")
