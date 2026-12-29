"""What somebody means by a remark, on the new page: it is settled before anything is written again, shown to them, and looked for in the result."""
import json

from conftest import asks
from playwright.sync_api import expect
from test_next_cards import opened
from test_next_explain import settled
from test_next_mend import explained, heads, say
from test_next_talks import shot

REMARK = "nadal nie rozumiem, wytłumacz to prosto, na kodzie"
GOT = "Chcesz zrozumieć, skąd brał się drugi zwrot, krótko i na kodzie bramki."


def all_asked(page) -> list:
    """Every question to the model, also the two that stand around an explanation."""
    said = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and "SKETCH\n" not in r.post_data_json["prompt"] and said.append(r.post_data_json["prompt"]))
    return said


def test_a_remark_is_understood_first_and_what_was_agreed_is_there_in_the_end(apps, visit):
    page = opened(apps, visit)
    settled(page)
    said = all_asked(page)
    say(page, REMARK, choose="Popraw całość")
    got = page.locator("#wo .dk-got")
    expect(got).to_contain_text(f"Zrozumiałem to tak: {GOT}", timeout=15000)
    page.wait_for_function("document.querySelectorAll('#woStage .dk-toc .gen').length === 0")
    settled(page)
    expect(page.locator("#toast")).to_contain_text("co się dzieje z numerem po restarcie")
    asked_first, written, looked, filled = said
    assert not asks(asked_first) and REMARK in asked_first and "Read in this order: what they asked for in the first place" in asked_first
    # what was settled goes before what was chosen earlier
    assert asks(written) and GOT in written and "kod metody refund z numerem 1042" in written and "This stays away: historia zmian" in written
    assert "EASY: for somebody" in written and "Then 2 or 3 cards" in written
    # the result is held against it, and the part that is missing is written where it belongs
    assert not asks(looked) and "co się dzieje z numerem po restarcie" in looked and heads(page)[0] in looked
    assert "still missing" in filled and "co się dzieje z numerem po restarcie" in filled
    assert heads(page)[1] == "Zamówienie 1042 wraca po pięciu sekundach"
    kept = explained(page)[0]
    assert kept["brief"]["who"] == "easy" and kept["brief"]["len"] == "short"
    shot(page, "next-intent")


def test_who_meant_something_else_says_so_and_gets_it_that_way(apps, visit):
    page = opened(apps, visit)
    settled(page)
    say(page, REMARK, choose="Popraw całość")
    got = page.locator("#wo .dk-got")
    expect(got.get_by_role("button", name="Nie o to chodzi")).to_be_visible(timeout=15000)
    settled(page)
    said = all_asked(page)
    got.get_by_role("button", name="Nie o to chodzi").click()
    field = got.get_by_role("textbox")
    expect(field).to_have_value(GOT)
    field.fill("Chodzi mi o to, kto pamięta numer")
    got.get_by_role("button", name="Popraw według tego").click()
    expect(page.locator("#woStage")).to_contain_text("Poprawione: Źle zrozumiane", timeout=15000)
    assert "Chodzi mi o to: Chodzi mi o to, kto pamięta numer" in said[0] and GOT in said[0]


def test_a_first_question_is_answered_without_a_detour(apps, visit):
    """Only a remark is worked out by itself. A new question gets its answer at once."""
    page = visit(apps.lector + "/next", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "wide": "cards"})})
    said = all_asked(page)
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkQ").fill("wytłumacz dokładnie, skąd drugi zwrot")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .dk-toc li:not(.gen)").first).to_be_visible(timeout=15000)
    settled(page)
    assert said and all(asks(p) for p in said)
    expect(page.locator("#wo .dk-got")).to_have_count(0)
