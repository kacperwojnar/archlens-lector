"""Settings that are texts for the model: said in one field, put in their place, read, undone, kept under a name, and the same in both apps."""
import json
import urllib.request

from playwright.sync_api import expect


def shared(url):
    return json.loads(urllib.request.urlopen(url + "/api/settings").read())["settings"]


def test_a_wish_is_put_in_its_place_and_both_apps_know_it(apps, visit):
    page = visit(apps.lector + "/#settings")
    page.locator(".st-menu").get_by_role("button", name="Własnymi słowami").click()
    own = page.locator(".st-words")
    pictures = own.get_by_role("textbox", name="Obrazki i rysunki")
    own.get_by_role("textbox", name="Jak ma być?").fill("Więcej schematów, mniej tekstu")
    own.get_by_role("button", name="Ustaw", exact=True).click()
    expect(own.locator(".st-done")).to_contain_text("Od teraz raczej schematy.")
    expect(pictures).to_have_value("Raczej schematy niż ryciny.")
    page.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => (x.settings.guides || {}).pictures && x.settings.answer === 'tools')")
    own.get_by_role("button", name="Cofnij").click()
    expect(pictures).to_have_value("")
    page.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => !(x.settings.guides || {}).pictures && x.settings.answer === 'auto')")
    pictures.fill("Zawsze prawdziwe kwoty.")
    own.get_by_role("textbox", name="Nazwa zestawu").fill("dla zespołu")
    own.get_by_role("button", name="Zapisz", exact=True).click()
    expect(own.locator(".st-set .chip")).to_have_attribute("aria-pressed", "true")
    page.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => (x.settings.saved || []).length)")

    there = visit(apps.archlens + "/")
    there.get_by_role("button", name="Ustawienia").click()
    box = there.locator("#setOwn")
    box.locator("summary").click()
    expect(box.locator("[data-p=pictures]")).to_have_value("Zawsze prawdziwe kwoty.")
    box.locator("[data-p=pictures]").fill("")
    box.locator("[data-p=map]").fill("Bazę pokazuj na końcu.")
    box.locator("[data-p=map]").press("Tab")
    there.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => x.settings.guides.map && !x.settings.guides.pictures)")
    box.get_by_role("button", name="dla zespołu", exact=True).click()
    expect(box.locator("[data-p=pictures]")).to_have_value("Zawsze prawdziwe kwoty.")
    expect(box.locator("[data-p=map]")).to_have_value("")


def test_archlens_takes_a_wish_in_words_too(apps, visit):
    page = visit(apps.archlens + "/")
    page.get_by_role("button", name="Ustawienia").click()
    box = page.locator("#setOwn")
    box.locator("#setSay").fill("Jaka jutro pogoda?")
    box.locator("#setSay").press("Enter")
    expect(box.locator(".own-done")).to_have_text("To nie jest ustawienie.")
    box.locator("#setSay").fill("Więcej schematów")
    box.locator("#setSay").press("Enter")
    expect(box.locator(".own-done")).to_contain_text("Od teraz raczej schematy.")
    page.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => (x.settings.guides || {}).pictures)")
    assert shared(apps.archlens)["guides"] == {"pictures": "Raczej schematy niż ryciny."}
    box.get_by_role("button", name="Cofnij").click()
    page.wait_for_function("fetch('api/settings').then(r => r.json()).then(x => !(x.settings.guides || {}).pictures)")
