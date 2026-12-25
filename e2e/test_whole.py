"""A whole conversation, also a very long one: what the model gets of it, and that the page shows it coming."""
import json

from conftest import transcript
from playwright.sync_api import expect

LONG = "eeeeeeee-0000-4000-8000-000000000001"


def long_talk(exchanges: int) -> list:
    said = "Sprawdziłem też sąsiednie pliki i opisuję po kolei, co w nich jest, żeby było wiadomo, skąd to wiem. " * 14
    talk = [("Zrób porządek w sklepie, zaczynamy od zwrotów (sprawa 0).", f"Zrobione zwroty, wynik 0. {said}Koniec 0.")]
    talk += [(f"Teraz sprawa {n}: popraw kolejne miejsce w sklepie." if n % 3 else "ok", f"Zrobione, wynik {n}. {said}Koniec {n}.") for n in range(1, exchanges - 1)]
    return talk + [("Podsumuj, co zostało.", f"Została migracja i zgoda szefa. {said}To jest ostatnie zdanie całej rozmowy.")]


def test_a_very_long_conversation_is_given_whole_and_not_only_its_two_ends(apps, visit):
    transcript(apps.projects, LONG, apps.shop.parent / "webshop", 0.05, long_talk(80))
    try:
        page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
        page.locator("#tkList .tk-row").filter(has_text="Zrób porządek w sklepie").first.click()
        expect(page.locator("#tkTurns")).to_contain_text("Podsumuj, co zostało.")
        asked = []
        page.on("request", lambda r: r.url.endswith("/api/generate") and asked.append(json.loads(r.post_data)["prompt"]))
        page.get_by_role("button", name="Rozmowa w skrócie").click()
        expect(page.locator(".sx").first).to_be_visible()
        page.wait_for_timeout(800)
        told = asked[0].split("<conversation>")[1].split("</conversation>")[0]
        assert len(told) <= 15000
        assert "sprawa 0" in told and "Została migracja i zgoda szefa." in told and "To jest ostatnie zdanie całej rozmowy." in told
        there = [n for n in range(1, 79) if f"wynik {n}." in told or f"sprawa {n}:" in told]
        assert len(there) >= 30 and max(b - a for a, b in zip([0, *there], [*there, 79])) <= 5  # nowhere a hole
        assert "messages of 160 are left out" in told
    finally:
        next(apps.projects.rglob(LONG + ".jsonl")).unlink()


def test_the_list_says_what_waits_in_a_conversation(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    row = page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot")
    row.click()
    expect(row.locator("q")).to_be_hidden()  # nothing is made up
    page.get_by_role("button", name="Rozmowa w skrócie").click()
    said = page.locator(".sx-h").first
    expect(said).not_to_be_empty()
    expect(row.locator("q")).to_be_visible()
    page.wait_for_timeout(600)
    line = row.locator("q").inner_text()
    mine, what = line.split(":", 1)  # what was understood of the conversation names the person's own move
    assert mine == "Twój ruch" and what.strip()[:30] in page.locator("#tkStrip .go").inner_text()
    page.locator("#tkList .tk-row").filter(has_text="How does the order").click()
    page.reload()
    expect(page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").locator("q")).to_have_text(line)  # it stays, and nobody is asked again
    page.evaluate("() => { const c = JSON.parse(localStorage['lector.v1.cfg']); c.gist = false; localStorage['lector.v1.cfg'] = JSON.stringify(c) }")
    page.reload()
    expect(page.locator("#tkList .tk-row").first).to_be_visible()
    expect(page.locator("#tkList .tk-row q:visible")).to_have_count(0)


def test_a_phone_shows_first_what_waits_and_every_way_on_can_be_pressed(apps, visit):
    page = visit(apps.lector + "/", 390, 844, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    page.get_by_role("button", name="Pokaż, gdzie jesteście").click()
    strip = page.locator("#tkStrip")
    expect(strip.locator(".go")).to_be_visible()
    assert strip.locator(".go").bounding_box()["x"] < 40  # not behind the edge
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    expect(page.locator(".sx-go")).to_be_visible()
    boxes = [b.bounding_box() for b in page.locator(".sx-end > *:visible").all()]
    assert len(boxes) == 4 and all(b["height"] < 50 and b["x"] >= 0 and b["x"] + b["width"] <= 390 for b in boxes)
    assert not any(a["x"] < b["x"] + b["width"] + 6 and b["x"] < a["x"] + a["width"] + 6 and a["y"] < b["y"] + b["height"] and b["y"] < a["y"] + a["height"] for i, a in enumerate(boxes) for b in boxes[i + 1:])
