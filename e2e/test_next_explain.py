"""Short answers on the new page (lector/web, under /next): under a message, at marked words, from the line below. The old page is asked the
same in test_shot.py, test_grasp.py, test_marking.py and test_real.py; here both are also put side by side, because they keep one tree."""
import json
import re
import shutil
from datetime import datetime, timezone

import pytest
from conftest import transcript
from playwright.sync_api import expect
from test_marking import MARK, word
from test_next_talks import live, shot  # noqa: F401 (live is a fixture)

POINT = "Bramka pamięta numer, więc drugi zwrot nie wychodzi."


def told(page, sketches=False):
    """What the model was asked. The drawings that come beside an answer by themselves are counted only on request."""
    asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and r.post_data_json["prompt"].startswith("SKETCH") == sketches and asked.append(r.post_data_json))
    return asked


def talk(apps, visit, width=1440, high=900, path="/next", **cfg):
    page = visit(apps.lector + path, 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, **cfg})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    page.set_viewport_size({"width": width, "height": high})
    return page


def explain(page):
    last = page.locator("#tkTurns .tk-a").last
    last.get_by_role("button", name="Wytłumacz to").click()
    return last.locator(".sx")


def trees(page):
    return page.evaluate("JSON.parse(localStorage['lector.v1.talks'] || '[]')")


def settled(page):
    """What was made is written down."""
    page.wait_for_timeout(500)


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_answer_is_written_under_the_message_with_its_picture(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    shot(page, f"next-ask-{wide}")
    asked, drawn = told(page), told(page, sketches=True)
    it = explain(page)
    expect(it.locator("h3")).to_have_text(POINT)
    expect(it.locator(".sx-say ol li")).to_have_count(3)
    expect(it.locator(".sx-pic svg text")).to_have_count(3)
    assert it.locator(".sx-pic").locator("script, style, image, [onclick]").count() == 0
    assert len(asked) == 1 and asked[0]["prompt"].startswith("SHOT") and len(drawn) == 1
    shot(page, f"next-shot-{wide}")
    it.get_by_role("button", name="Przykład").click()
    expect(it.locator(".sx-say pre")).to_contain_text('refund("1042")  # nic')
    assert "They want AN EXAMPLE" in asked[1]["prompt"] and "They are after: Zwrot ma iść tylko raz." in asked[1]["prompt"]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_model_is_told_the_same_as_on_the_old_page(apps, visit):
    """Line for line: the message, what was said around it, the code behind it, and the question."""
    said = {}
    for path in ("/", "/next"):
        page = talk(apps, visit, path=path)
        asked = told(page)
        it = explain(page)
        expect(it.locator("h3")).to_have_text(POINT)
        expect(it.locator(".sx-pic svg")).to_be_visible()
        page.locator("#tkWhole").click()
        expect(page.locator("#tkTurns .sx h3")).to_have_count(2)
        settled(page)
        page.locator("#tkTurns .tk-u").first.scroll_into_view_if_needed()
        page.locator("#tkQ").fill("a co z drugą opcją i z PaymentGateway?")
        page.locator("#tkQ").press("Enter")
        page.wait_for_timeout(900)
        said[path] = [a["prompt"] for a in asked]
        assert len(said[path]) == 3
        page.context.close()
        shutil.rmtree(apps.home / "trees")  # the second page begins without what the first one was told
    for old, new in zip(said["/"], said["/next"], strict=True):
        left, right = old.split("\n"), new.split("\n")
        gone = [line for line in left if line not in right]  # the forms of the cards are drawn only by the old page, so only it offers them
        assert [line for line in left if line in right] == right and len(gone) == 5 and all(re.match(r'- "(\w+)": ', line) for line in gone)


def test_keys_tabs_and_one_line_that_outlives_a_reload(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.keyboard.press("e")
    it = page.locator("#tkTurns .sx")
    expect(it.locator(".sx-pic figcaption")).to_contain_text("1042")
    page.locator("#tkScroll").focus()
    page.keyboard.press("5")
    expect(it.locator(".sx-say")).to_contain_text("odpowiedź nie doszła")
    page.keyboard.press("1")
    expect(it.locator(".sx-pic svg")).to_be_visible()
    assert len(asked) == 2 and "THE REASON" in asked[1]["prompt"]
    page.keyboard.press("Escape")
    expect(it.locator(".sx-fold")).to_contain_text("Bramka pamięta numer")
    settled(page)
    page.reload()
    fold = page.locator("#tkTurns .sx-fold")
    expect(fold).to_contain_text("Bramka pamięta numer")
    fold.click()
    expect(it.locator(".sx-pic svg text")).to_have_count(3)
    page.keyboard.press("Escape")
    page.locator("#tkTurns .sx-off").click()
    expect(it).to_have_count(0)
    settled(page)
    page.reload()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    page.wait_for_timeout(500)
    expect(it).to_have_count(0)


def test_a_click_before_the_tree_has_been_read_is_not_lost(apps, visit):
    page = visit(apps.lector + "/next", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False})})
    page.add_init_script("const ask = window.fetch; window.fetch = (at, o) => String(at).startsWith('api/tree?') ? new Promise(go => setTimeout(go, 900)).then(() => ask(at, o)) : ask(at, o)")
    page.reload()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    expect(explain(page).locator("h3")).to_have_text(POINT)


def test_one_paragraph_has_its_own_answer_right_below_it(apps, visit):
    page = talk(apps, visit)
    first = page.locator("#tkTurns .tk-a").first
    first.locator("[data-ans] p").first.hover()
    page.locator("#tkStar").click()
    expect(first.locator("[data-ans] p + .nr .sx h3")).to_be_visible()


def test_a_question_below_goes_on_in_the_answer_on_the_screen(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.locator("#tkQ").fill("daj mi prosty przyklad")
    expect(page.locator("#tkQcopy")).to_be_visible()
    page.locator("#tkQ").press("Enter")
    it = page.locator("#tkTurns .sx")
    expect(it.locator(".sx-say pre")).to_be_visible()
    expect(page.locator("#tkQcopy")).to_have_count(0)
    assert len(asked) == 1 and "They want AN EXAMPLE" in asked[0]["prompt"]
    page.locator("#tkReal").click()
    expect(it.locator(".rl-x")).to_have_count(3)
    assert asked[1]["web"] is True
    expect(it).to_have_count(1)


def test_a_big_question_is_answered_here_and_the_rest_is_offered(apps, visit):
    page = talk(apps, visit)
    it = explain(page)
    expect(it.locator("h3")).to_have_text(POINT)
    page.locator("#tkQ").fill("wytłumacz dokładnie, od podstaw, jak działa kolejka")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#toast")).to_contain_text("Szersze wyjaśnienia")
    expect(it.locator("h3")).to_be_visible()
    page.locator("#toast button").click()
    page.wait_for_url(re.compile(r":\d+/$"))
    expect(page.locator("#tkTitle")).to_contain_text("Dlaczego zwrot")
    expect(page.locator("#tkTurns .sx-fold")).to_contain_text("Bramka pamięta numer")  # the answer has come along


def test_the_whole_conversation_in_short_says_where_it_stands(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.locator("#tkWhole").click()
    it = page.locator("#tkTurns .sx")
    expect(it.locator("h3")).to_be_visible()
    assert "They ask about the whole conversation" in asked[0]["prompt"]
    expect(page.locator("#tkStrip")).to_contain_text("Numer jest sprawdzany")


def test_what_does_not_hold_stands_above_the_conversation(apps, visit):
    page = talk(apps, visit)
    page.locator("#tkQ").fill("gdzie jest pomyłka w tej odpowiedzi")
    page.locator("#tkQ").press("Enter")
    strip = page.locator("#tkStrip")
    expect(strip).to_contain_text("Nie zgadza się")
    expect(strip).to_contain_text("znika po restarcie")
    settled(page)
    page.reload()
    expect(strip).to_contain_text("znika po restarcie")


def test_an_order_for_every_time_is_kept_and_can_be_taken_back(apps, visit):
    page = talk(apps, visit)
    page.locator("#tkQ").fill("od teraz zawsze odpowiadaj po angielsku")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#toast")).to_contain_text("Noted")
    expect(page.locator("#tkWhole")).to_have_text("Conversation in short")
    page.locator("#toast button").click()
    expect(page.locator("#tkWhole")).to_have_text("Rozmowa w skrócie")
    assert page.evaluate("JSON.parse(localStorage['lector.v1.cfg']).lang") == "pl"


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_marked_words_are_asked_about_at_once(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    it = explain(page)
    expect(it.locator("h3")).to_have_text(POINT)
    page.wait_for_timeout(1200)
    asked = told(page)
    for box, words, seen in (("#tkTurns", "PaymentGateway.refund", "Their conversation with a coding agent"), ("#tkTurns .sx", "drugi zwrot", "The explanation on their screen")):
        assert page.evaluate(MARK, [box, words])
        for part in ("#tkPop", "#tkPopGo", "#tkPopQ", "#tkPopAsk button"):
            expect(page.locator(part)).to_be_visible()
            b = page.locator(part).bounding_box()
            assert b["x"] >= 0 and b["x"] + b["width"] <= wide and b["y"] >= 0 and b["y"] + b["height"] <= high, part
        shot(page, f"next-pop-{wide}")
        page.keyboard.type("ej, dlaczego tak?", delay=20)  # "e" alone is a key of the bubble
        expect(page.locator("#tkPopQ")).to_have_value("ej, dlaczego tak?")
        page.keyboard.press("Enter")
        expect(page.locator("#tkPop")).to_have_count(0)
        expect(page.locator("#exAns .xq")).to_have_text("ej, dlaczego tak?")
        expect(page.locator("#exAns .xmore")).to_be_visible()
        assert seen in asked[-1]["prompt"] and f"«{words}»" in asked[-1]["prompt"] and "in 2 or 3 short spoken sentences" in asked[-1]["prompt"]
        page.locator("#fq").fill("a potem?")
        page.locator("#fq").press("Enter")
        expect(page.locator("#exAns .xq")).to_have_count(2)
        expect(page.locator("#exAns .xmore")).to_be_visible()
        shot(page, f"next-bubble-{wide}")
        page.locator("#fq").press("Escape")
        expect(page.locator("#explain")).to_have_count(0)


def test_marked_words_are_explained_in_place_and_e_does_the_same(apps, visit):
    page = talk(apps, visit)
    assert page.evaluate(MARK, ["#tkTurns", "PaymentGateway.refund"])
    expect(page.locator("#tkPop")).to_be_visible()
    page.keyboard.press("e")
    expect(page.locator("#tkTurns [data-ans] .nr .sx h3")).to_be_visible()
    expect(page.locator("#tkPop")).to_have_count(0)
    assert page.evaluate(MARK, ["#tkTurns .sx", "drugi zwrot"])
    page.locator("#tkPopGo").click()  # inside an answer it goes on there
    expect(page.locator("#tkTurns .sx .sx-tab").filter(has_text="Co to znaczy")).to_have_count(1)
    expect(page.locator("#tkTurns .sx")).to_have_count(1)


def test_marked_words_of_a_day(apps, visit):
    page = visit(apps.lector + "/next", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    asked = told(page)
    page.keyboard.press("d")
    expect(page.locator("#daysView")).to_contain_text("webshop")
    assert page.evaluate(MARK, ["#daysView", word(page, "#daysView")])
    expect(page.locator("#explain")).to_be_visible()
    page.locator("#exQuick").click()
    expect(page.locator("#exAns .xa")).not_to_have_text("…")
    assert "A page that says what they worked on, day by day." in asked[-1]["prompt"]
    expect(page.locator("#goDeeper")).to_have_count(0)


def test_what_the_old_page_made_comes_through_untouched_and_back_again(apps, visit):
    """One tree for both pages: cards, forms that only the old page draws, and answers over a card may not get lost here."""
    page = talk(apps, visit, path="/", wide="cards")
    page.locator("#tkQ").fill("wytłumacz dokładnie, jak idzie zwrot")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .dk-toc li").first).to_be_visible()
    page.locator("#woAsk").get_by_role("button", name="Zaznacz").click()
    page.locator("#woStage .dk-toc li").first.click()
    page.locator(".wo-foot > .sx-marks").get_by_role("button", name="Wytłumacz razem").click()
    expect(page.locator("#woNear .sx h3")).to_be_visible()
    page.wait_for_timeout(1500)
    before = trees(page)[0]
    assert len(before["nodes"]) > 1 and before["shots"][0]["node"]
    page.goto(apps.lector + "/next")
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    it = explain(page)
    expect(it.locator(".sx-say")).not_to_be_empty()
    settled(page)
    shot(page, "next-tree")
    after = trees(page)[0]
    assert after["id"] == before["id"] and after["nodes"] == before["nodes"] and before["shots"][0] in after["shots"] and len(after["shots"]) == 2
    same = [k for k in before if k not in ("shots", "shape", "things", "updatedAt", "usage", "tokens", "note", "goal", "now", "todo", "seen")]
    assert {k: after.get(k) for k in same} == {k: before[k] for k in same}
    assert [r for r in after["shape"] if r[3] != "shot"] == [r for r in before["shape"] if r[3] != "shot"]
    on_disk = page.request.get(f"{apps.lector}/api/tree?id={after['id']}").json()["tree"]
    assert on_disk == after
    page.goto(apps.lector + "/")
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns .sx-fold")).to_contain_text("Bramka pamięta numer")


def test_what_another_page_has_written_meanwhile_is_not_lost(apps, visit):
    page = talk(apps, visit)
    it = explain(page)
    expect(it.locator(".sx-pic svg")).to_be_visible()
    settled(page)
    tree = trees(page)[0]
    other = {**tree, "plan": {"by": "the other page"}, "updatedAt": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")}
    page.request.post(f"{apps.lector}/api/tree", data={"id": tree["id"], "tree": other}, headers={"origin": apps.lector})
    it.get_by_role("button", name="Przykład").click()
    expect(it.locator(".sx-say pre")).to_be_visible()
    settled(page)
    now = trees(page)[0]
    assert now["plan"] == {"by": "the other page"} and [c["key"] for c in now["shots"][0]["cards"]] == ["point", "example"]


@pytest.mark.parametrize("on", [True, False])
def test_when_the_agent_finishes_the_point_is_there_only_for_who_wants_it(apps, visit, live, on):  # noqa: F811
    page = visit(apps.lector + "/next", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "selfShot": on})})
    expect(page.locator("#tkTurns")).to_contain_text("Pytanie numer 29?")
    live("user", "I co dalej?")
    expect(page.locator("#tkLive")).to_be_visible()
    live("assistant", [{"type": "text", "text": "Zwrot wraca do kolejki. " * 40}], stop_reason="end_turn")
    expect(page.locator("#tkLive")).to_have_count(0, timeout=20000)
    if on:
        expect(page.locator("#tkTurns .tk-a").last.locator(".sx h3")).to_be_visible()
    else:
        page.wait_for_timeout(800)
        expect(page.locator("#tkTurns .sx")).to_have_count(0)


def test_a_failed_answer_says_why_and_can_be_asked_for_again(apps, visit):
    page = talk(apps, visit)
    page.route("**/api/generate", lambda r: r.fulfill(status=500, body="Usage limit reached. Try again in a while."))
    it = explain(page)
    expect(it.locator(".sx-bad")).to_contain_text("Plan doszedł do limitu")
    page.unroute("**/api/generate")
    it.get_by_role("button", name="Jeszcze raz").click()
    expect(it.locator("h3")).to_have_text(POINT)
