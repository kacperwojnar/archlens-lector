"""An answer in a few small pictures (strip.js) inside the conversation: they stand where the message is, say what it says, and lead to its words and back."""
import json

import pytest
from playwright.sync_api import expect

BOTH = pytest.mark.parametrize("path", ["/", "/next"])


def talk(apps, visit, path="/next", wide=1440, high=900, **cfg):
    page = visit(apps.lector + path, 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "wish": "kadrami", **cfg})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    page.set_viewport_size({"width": wide, "height": high})
    return page


def explain(page):
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    it = page.locator("#tkTurns .tk-a").last.locator(".sx")
    expect(it.locator(".cs-p")).to_have_count(3)
    expect(it.locator(".cs-art svg.cs-svg")).to_have_count(3)
    return it


def marked(page, name):
    """The words of the conversation that are lit under this name."""
    return page.evaluate("n => [...(CSS.highlights.get(n) || [])].map(r => r.toString())", name)


@BOTH
@pytest.mark.parametrize("wide, high, columns", [(1440, 900, 3), (720, 900, 2), (390, 844, 1)])
def test_the_pictures_stand_beside_each_other_as_far_as_there_is_room(apps, visit, path, wide, high, columns):
    page = talk(apps, visit, path, wide, high)
    it = explain(page)
    assert len({round(b["x"]) for b in (it.locator(".cs-p").nth(i).bounding_box() for i in range(3))}) == columns
    expect(it.locator(".cs-say").nth(0)).to_have_text("Sklep wysyłał tę samą prośbę ponownie, więc zwrot 1042 szedł dwa razy.")
    expect(it.locator(".cs-say code")).to_have_text("self.done")
    expect(it.locator(".sx-say")).to_contain_text("Do decyzji: gdzie trzymać numery po restarcie.")
    assert '"p"' not in page.locator("body").inner_text() and page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    small = it.locator(".cs-svg").evaluate_all("l => Math.min(...l.flatMap(s => [...s.querySelectorAll('text')].map(t => parseFloat(getComputedStyle(t).fontSize) * s.getBoundingClientRect().width / s.viewBox.baseVal.width)))")
    assert small >= 12  # drawn for the width they have, never made smaller to fit
    if wide == 1440:
        column, answer = page.locator("#tkTurns .tk-a").last.bounding_box(), it.bounding_box()
        assert answer["width"] > column["width"] and answer["height"] < high  # it takes the room beside the text, so all of it is seen at once
        assert it.locator(".cs-p").first.bounding_box()["y"] - answer["y"] < 160


@BOTH
def test_a_picture_and_the_words_it_is_about_lead_to_each_other(apps, visit, path):
    page = talk(apps, visit, path)
    it = explain(page)
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")
    assert marked(page, "cs-words") == ["kliknięcie i powtórka po błędzie sieci wysyłają to samo żądanie", "sprawdza teraz self.done, zanim wyśle"]  # what nobody wrote is not marked
    numbers = page.locator(".cs-layer .cs-n:visible")
    expect(numbers).to_have_text(["1", "2"])
    it.locator(".cs-p").nth(1).hover()
    assert marked(page, "cs-now") == ["sprawdza teraz self.done, zanim wyśle"]
    it.locator(".cs-p").nth(0).locator(".cs-n").click()  # the number leads up to the words, even in another message
    expect(page.locator("#tkTurns .tk-a").first).to_be_in_viewport()
    assert marked(page, "cs-now") == ["kliknięcie i powtórka po błędzie sieci wysyłają to samo żądanie"]
    numbers.first.click()  # and the number beside the words leads back down
    expect(it.locator(".cs-p").nth(0)).to_be_in_viewport()
    expect(it.locator(".cs-p").nth(0)).to_have_class("cs-p bad now")


@BOTH
def test_nothing_stays_marked_when_the_answer_is_shut_or_taken_away(apps, visit, path):
    page = talk(apps, visit, path)
    it = explain(page)
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")
    it.get_by_role("button", name="Jadę dalej").click()
    expect(page.locator(".cs-layer")).to_have_count(0)
    assert marked(page, "cs-words") == []
    it.get_by_role("button", name="Bramka pamięta numer").click()
    expect(it.locator(".cs-p")).to_have_count(3)
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")
    it.get_by_role("button", name="Przykład").click()  # another tab of the same answer has no pictures
    expect(page.locator(".cs-layer")).to_have_count(0)


@BOTH
def test_the_pictures_are_kept_with_the_answer(apps, visit, path):
    page = talk(apps, visit, path)
    explain(page)
    page.wait_for_timeout(600)
    page.reload()
    it = page.locator("#tkTurns .tk-a").last.locator(".sx")
    it.get_by_role("button", name="Bramka pamięta numer").click()
    expect(it.locator(".cs-art svg.cs-svg")).to_have_count(3)
    expect(it.locator(".cs-say").nth(2)).to_have_text("Po restarcie numery znikają, bo leżą w pamięci.")


@BOTH
def test_one_picture_is_taken_apart_right_under_all_of_them(apps, visit, path):
    page = talk(apps, visit, path)
    asked = []
    page.on("request", lambda r: asked.append(r.url) if r.url.endswith("/api/generate") else None)
    it = explain(page)
    page.wait_for_timeout(300)
    asked.clear()
    it.locator(".cs-into").nth(1).click()
    expect(it.locator(".sx-sub")).to_have_text("Numer trafia na listę, zanim zwrot wyjdzie.")
    expect(it.locator(".cs-p")).to_have_count(3)  # the whole stays before their eyes
    expect(it.locator(".cs-p.at .cs-h b")).to_have_text("Teraz")
    expect(it.locator(".sx-h")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    expect(it.locator(".sx-say pre")).to_contain_text("self.done.add(number)")
    code, words = it.locator(".sx-say pre").bounding_box(), it.locator(".sx-say p").last.bounding_box()
    assert words["x"] + 40 < code["x"] and words["y"] < code["y"] + code["height"]  # the code stands beside the words about it
    assert len(asked) == 1  # one question, and no drawing after it
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")  # and the message is still marked
    it.locator(".cs-into").nth(1).click()  # shut: the answer as it was
    expect(it.locator(".sx-sub")).to_have_count(0)
    expect(it.locator(".sx-say")).to_contain_text("Do decyzji: gdzie trzymać numery po restarcie.")
    it.locator(".cs-into").nth(1).click()
    expect(it.locator(".sx-sub")).to_have_text("Numer trafia na listę, zanim zwrot wyjdzie.")
    assert len(asked) == 1  # what has been told is not asked for again
    page.wait_for_timeout(600)
    page.reload()
    it = page.locator("#tkTurns .tk-a").last.locator(".sx")
    it.get_by_role("button", name="Bramka pamięta numer").click()
    expect(it.locator(".cs-p.at .cs-h b")).to_have_text("Teraz")
    expect(it.locator(".sx-sub")).to_have_text("Numer trafia na listę, zanim zwrot wyjdzie.")


def test_the_pictures_can_be_listened_to_where_they_stand(apps, visit):
    page = talk(apps, visit, rate=2)
    it = explain(page)
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")
    it.get_by_role("button", name="Posłuchaj").click()
    for i, words in enumerate((["kliknięcie i powtórka po błędzie sieci wysyłają to samo żądanie"], ["sprawdza teraz self.done, zanim wyśle"], [])):
        expect(it.locator(".cs-p").nth(i)).to_have_class(["cs-p bad at", "cs-p good at", "cs-p wait at"][i])
        assert marked(page, "cs-now") == words  # what is read is lit in the message too
    it.get_by_role("button", name="Zatrzymaj").click()
    expect(it.locator(".cs-p.at")).to_have_count(0)
    expect(it.get_by_role("button", name="Posłuchaj")).to_be_visible()


def test_the_page_goes_on_from_the_same_pictures(apps, visit):
    page = talk(apps, visit, cards=False)
    it = explain(page)
    said = it.locator(".cs-say").all_inner_texts()
    page.evaluate("() => { window.sent = 0; const f = window.fetch; window.fetch = (u, o) => String(u).endsWith('api/generate') ? new Promise((ok) => { window.go = () => ok(f(u, o)) }) : f(u, o); return true }")
    it.get_by_role("button", name="Rozwiń temat").click()
    first = page.locator(".rd-first")
    expect(first.locator("h1")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")  # before the model has said a word
    expect(first.locator(".cs-p")).to_have_count(3)
    assert first.locator(".cs-say").all_inner_texts() == said
    page.evaluate("window.go()")
    parts = page.locator(".rd-part")
    expect(parts).to_have_count(2)
    expect(parts.nth(1).locator(".rd-into")).to_have_text("2 Teraz")
    expect(first.locator(".cs-into")).to_have_count(2)  # there is a part for the first two of them
    first.locator(".cs-into").nth(1).click()
    expect(parts.nth(1).locator("h2")).to_be_in_viewport()
    parts.nth(1).locator(".rd-into").click()  # and back
    expect(first.locator(".cs-p").nth(1)).to_be_in_viewport()
    page.wait_for_function("CSS.highlights.get('cs-words')?.size === 2")  # the message beside the page has the same numbers
    page.wait_for_timeout(600)
    page.reload()
    page.locator("#tkTurns .tk-stamp").click()  # what was made of the message stands under it
    expect(page.locator(".rd-first .cs-p")).to_have_count(3)
    expect(page.locator(".rd-part")).to_have_count(2)
