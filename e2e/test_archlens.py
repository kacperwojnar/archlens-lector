import re

from playwright.sync_api import expect


def test_the_map_shows_the_change(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    expect(page.locator("#listChanges")).to_contain_text("1")


def test_the_settings_say_which_version_runs(apps, visit):
    page = visit(apps.archlens + "/")
    page.locator("#openSets").click()
    expect(page.locator("#sets")).to_contain_text(re.compile(r"[0-9a-f]{7}\b"))
