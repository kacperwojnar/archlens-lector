"""The conversations on the new page (lector/web, under /next): the list, the search, one of them as it goes on. The old page is
asked the same in test_lector.py, test_whole.py and test_addon.py."""
import itertools
import json
import os
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import pytest
from conftest import transcript
from playwright.sync_api import expect
from test_addon import SAID, desk, quick  # noqa: F401 (desk is a fixture)
from test_corners import nothing, plenty  # noqa: F401 (fixtures: an empty computer, and one with very much on it)

PL = {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})}
STAYS = {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False})}
LIVE = "eeeeeeee-0000-4000-8000-%012d"
NUMBER = itertools.count(9)


def shot(page, name):
    if os.environ.get("E2E_SHOTS"):
        page.wait_for_timeout(300)
        page.screenshot(path=str(Path(os.environ["E2E_SHOTS"]) / f"{name}.png"))


def rows(page):
    return page.locator("#tkList .tk-row")


@pytest.fixture
def live(apps):
    """A conversation that goes on while the page looks: say(role, text or blocks) writes the next message."""
    turns = [(f"Pytanie numer {n}?", f"Odpowiedź numer {n}. " + "Dłuższe zdanie, żeby było co przewijać. " * 12) for n in range(30)]
    name = LIVE % next(NUMBER)  # each test has its own: the server goes on reading a file where it stopped, and would mix two of one name
    transcript(apps.projects, name, apps.shop.parent / "webshop", 0.02, turns)
    path = next(apps.projects.rglob(name + ".jsonl"))
    said = []

    def say(role, content, **more):
        said.append(1)
        now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        line = {"type": role, "uuid": f"live-{len(said)}", "parentUuid": f"live-{len(said) - 1}" if len(said) > 1 else json.loads(path.read_text(encoding="utf-8").splitlines()[-1])["uuid"], "sessionId": name,
                "cwd": str(apps.shop.parent / "webshop"), "isSidechain": False, "timestamp": now, "message": {"role": role, "content": content, **({"id": f"msg-{len(said)}", "model": "invented", **more} if role == "assistant" else {})}}
        with path.open("a", encoding="utf-8") as out:
            out.write(json.dumps(line, ensure_ascii=False) + "\n")

    yield say
    path.unlink()


def test_the_newest_conversation_is_open_and_every_other_one_is_a_click_away(apps, visit):
    page = visit(apps.lector + "/next", 1440, 900, storage=PL)
    expect(rows(page)).to_have_count(5)
    expect(page.locator("#tkTitle")).to_contain_text("Dlaczego zwrot")
    turns = page.locator("#tkTurns")
    expect(turns).to_contain_text("sprawdza teraz")
    expect(turns.locator("code").filter(has_text="PaymentGateway.refund").first).to_be_visible()
    expect(page.locator(".tk-count")).to_contain_text("Rozmowy: 5")
    shot(page, "next-talk")
    rows(page).filter(has_text="How does the order").click()
    expect(page.locator("#tkTitle")).to_contain_text("How does the order")
    expect(page.locator(".tk-row[aria-current]")).to_contain_text("How does the order")
    expect(turns).to_contain_text("marks the order as paid")


def test_a_word_said_in_an_answer_finds_the_conversation_and_opens_it_there(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    expect(rows(page)).to_have_count(5)
    q = page.locator("#chatQ")
    q.fill("latarnia morska")
    expect(rows(page)).to_have_count(1)
    expect(rows(page).first.locator("q mark")).to_have_text("latarnia morska")
    assert rows(page).first.locator("q").inner_text().startswith("…nie wysłał, wraca do kolejki.")
    q.fill("idempotencji")
    q.press("Enter")  # before the search is through
    expect(page.locator("#tkSeek")).to_contain_text("1 z 1")
    expect(page.locator("#tkTurns")).to_contain_text("klucz idempotencji")
    page.wait_for_function("() => { const h = CSS.highlights.get('found'); return h && [...h].map(String).join() === 'idempotencji' }")
    q.fill("zwrot")
    q.press("Enter")
    expect(page.locator("#tkSeek")).to_contain_text(re.compile("z 2"))
    now = page.locator("#tkSeek span").inner_text()
    page.locator("#tkSeek button").first.click()
    expect(page.locator("#tkSeek span")).not_to_have_text(now)
    shot(page, "next-find")
    page.locator("#tkSeek button").last.click()
    expect(page.locator("#tkSeek")).to_have_count(0)
    assert page.evaluate("CSS.highlights.has('found')") is False
    q.fill("nie ma takiego słowa")
    expect(rows(page)).to_have_count(0)
    expect(page.locator("#tkList")).to_contain_text("Tego słowa nie ma w żadnej rozmowie")
    q.press("Escape")
    expect(rows(page)).to_have_count(5)


def test_another_form_of_a_word_finds_the_conversation_and_is_marked_there(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    expect(rows(page)).to_have_count(5)
    for typed, title in (("kolejek", "Czy kolejka"), ("czujniki", None), ("readings", "Compare SQLite")):
        page.locator("#chatQ").fill(typed)
        expect(rows(page).filter(has_text=title) if title else rows(page)).to_have_count(1 if title else 0)
    page.locator("#chatQ").fill("zwroty")
    expect(rows(page)).to_have_count(1)
    expect(rows(page).first.locator("q mark")).to_have_text(re.compile("^[Zz]wro"))
    rows(page).first.click()
    page.wait_for_function("() => { const h = CSS.highlights.get('found'); return h && [...h].some(r => String(r).toLowerCase().startsWith('zwro')) }")


def test_the_filters_and_the_keys_of_the_list(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    expect(rows(page)).to_have_count(5)
    page.keyboard.press("/")
    expect(page.locator("#chatQ")).to_be_focused()
    page.keyboard.press("ArrowDown")
    expect(rows(page).first).to_be_focused()
    page.keyboard.press("ArrowDown")
    expect(rows(page).nth(1)).to_be_focused()
    page.keyboard.press("ArrowUp")
    page.keyboard.press("ArrowUp")
    expect(page.locator("#chatQ")).to_be_focused()
    page.locator("#tkFilt").click()
    page.locator("#chatProject").select_option("weather-station")
    expect(rows(page)).to_have_count(2)
    expect(page.locator(".tk-count")).to_contain_text("Pokazane: 2 z 5")
    page.locator("#chatWhen").select_option("7")
    expect(rows(page)).to_have_count(1)
    page.locator("#tkFilt").click()
    expect(rows(page)).to_have_count(5)


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_button_back_goes_back_inside_the_app(apps, visit, wide, high):
    page = visit(apps.lector + "/next", wide, high, storage=STAYS)
    title = page.locator("#tkTitle")

    def pick(words):
        if wide < 600:
            page.locator("#menuB").click()
        rows(page).filter(has_text=words).first.click()
        expect(title).to_contain_text(words)

    expect(page.locator("#tkTurns .tk-t").first).to_be_attached()
    pick("How does the order")
    pick("Dlaczego zwrot")
    page.evaluate("document.activeElement.blur()")
    page.keyboard.press("d")
    expect(page.locator("#daysView")).to_be_visible()
    page.keyboard.press(",")
    expect(page.locator("#setsView")).to_be_visible()
    page.go_back()
    expect(page.locator("#daysView")).to_be_visible()
    page.go_back()
    expect(title).to_contain_text("Dlaczego zwrot")
    page.go_back()
    expect(title).to_contain_text("How does the order")
    page.go_forward()
    expect(title).to_contain_text("Dlaczego zwrot")
    pick("How does the order")
    page.reload()  # what was opened by hand is there again
    expect(title).to_contain_text("How does the order")
    page.wait_for_timeout(600)
    expect(title).to_contain_text("How does the order")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_a_conversation_goes_on_while_somebody_looks(apps, visit, live):
    page = visit(apps.lector + "/next", 1280, 800, storage=PL)
    expect(page.locator("#tkTitle")).to_contain_text("Pytanie numer 0")
    turns, end = page.locator("#tkTurns"), "() => { const s = document.getElementById('tkScroll'); return s.scrollHeight - s.scrollTop - s.clientHeight < 90 }"
    expect(turns).to_contain_text("Odpowiedź numer 29")
    assert turns.locator(".tk-t").count() < 60  # not all of it at once
    live("user", "A teraz popraw testy.")
    expect(turns).to_contain_text("A teraz popraw testy.")
    page.wait_for_function(end)
    live("assistant", [{"type": "tool_use", "id": "u1", "name": "Read", "input": {"file_path": "shop/payments.py"}}], stop_reason="tool_use")
    now = page.locator("#tkLive")
    expect(now).to_contain_text("Agent czyta")
    expect(now).to_contain_text("payments.py")
    shot(page, "next-live")
    live("user", [{"type": "tool_result", "tool_use_id": "u1", "content": "ok"}])
    live("assistant", [{"type": "text", "text": "Gotowe, **wszystko** działa.\n\n- pierwszy\n- drugi"}], stop_reason="end_turn")
    last = turns.locator(".tk-a").last
    expect(last.locator("strong")).to_have_text("wszystko")
    expect(last.locator("li")).to_have_count(2)
    page.wait_for_function(end)
    last.locator("summary").click()
    expect(last.locator(".tk-steps ol")).to_contain_text("payments.py")

    page.locator("#tkScroll").evaluate("s => s.scrollTo(0, 0)")  # older ones come, and what is read stays where it is
    expect(turns).to_contain_text("Pytanie numer 15?")
    page.wait_for_timeout(200)
    page.locator("#tkScroll").evaluate("s => s.scrollTo(0, 700)")
    page.wait_for_timeout(100)
    live("assistant", [{"type": "text", "text": "I jeszcze jedno na koniec."}], stop_reason="end_turn")
    expect(page.locator("#tkNew")).to_be_visible()
    assert page.evaluate("document.getElementById('tkScroll').scrollTop") < 3000
    page.locator("#tkNew").click()
    page.wait_for_function(end)


def test_what_was_opened_by_hand_stays_until_somebody_writes_to_an_agent_again(apps, visit, live):
    page = visit(apps.lector + "/next", 1280, 800, storage=PL)
    title = page.locator("#tkTitle")
    expect(title).to_contain_text("Pytanie numer 0")
    rows(page).filter(has_text="Compare SQLite").click()
    expect(title).to_contain_text("Compare SQLite")
    live("assistant", [{"type": "text", "text": "Agent mówi dalej."}], stop_reason="end_turn")
    page.wait_for_timeout(2500)
    expect(title).to_contain_text("Compare SQLite")
    time.sleep(0.1)
    live("user", "Wracam do Ciebie.")
    expect(title).to_contain_text("Pytanie numer 0", timeout=8000)
    expect(page.locator("#tkTurns")).to_contain_text("Wracam do Ciebie.")


def test_a_place_far_up_in_a_long_conversation_is_shown(apps, visit, live):
    page = visit(apps.lector + "/next", 1280, 800, storage=PL)
    expect(page.locator("#tkTurns")).to_contain_text("Odpowiedź numer 29")
    page.locator("#chatQ").fill("Odpowiedź numer 3.")
    expect(rows(page)).to_have_count(1)
    rows(page).first.click()
    there = page.locator(".tk-a").filter(has_text="Odpowiedź numer 3.")
    expect(there).to_be_in_viewport()


def test_what_an_agent_wrote_is_text_and_never_markup(apps, visit, live):
    live("user", "<img src=x onerror='window.hurt=1'>")
    live("assistant", [{"type": "text", "text": "<img src=x onerror='window.hurt=1'> [tu](javascript:window.hurt=1) <script>window.hurt=1</script>"}], stop_reason="end_turn")
    page = visit(apps.lector + "/next", storage=PL)
    expect(page.locator("#tkTurns .tk-a").last).to_contain_text("<script>window.hurt=1</script>")
    assert page.locator("#tkTurns img, #tkTurns a").count() == 0 and page.evaluate("window.hurt") is None


def test_pasted_conversations_and_what_was_explained_are_there(apps, visit):
    pasted = [{"id": "p1", "title": "Wklejona o kolejkach", "updated": "2026-12-01T10:00:00Z", "turns": [{"id": "t0", "n": 0, "role": "user", "text": "Czym jest kolejka?"}, {"id": "t1", "n": 1, "role": "assistant", "text": "To **poczekalnia** na zadania."}]}]
    page = visit(apps.lector + "/", storage={**PL, "lector.v1.pasted": json.dumps(pasted)})
    tree = {"id": "chat-claude-aaaaaaaa-0000-4000-8000-000000000001", "topic": "Zwroty", "chat": {"source": "claude", "id": "aaaaaaaa-0000-4000-8000-000000000001"}, "rootId": "root", "updatedAt": "2026-12-20T10:00:00Z",
            "goal": "Jeden zwrot na zamówienie", "now": "Klucz jest w bramce", "todo": "Wybierz miejsce na klucz", "seen": 5, "shape": [["root", None, "x", "root", "", 0, 0], ["a", "root", "y", "world", "", 1, 1]], "nodes": {"root": {"id": "root"}, "a": {"id": "a"}}}
    assert page.evaluate("t => fetch('api/tree', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: t.id, tree: t})}).then(r => r.ok)", tree)
    page.goto(apps.lector + "/next")
    expect(rows(page)).to_have_count(6)
    row = rows(page).filter(has_text="Dlaczego zwrot")
    expect(row.locator("em")).to_have_text("1")
    expect(row.locator("q")).to_have_text("Twój ruch: Wybierz miejsce na klucz")
    expect(page.locator("#tkStrip")).to_contain_text("Klucz jest w bramce")
    rows(page).filter(has_text="Wklejona").click()
    expect(page.locator("#tkTurns strong")).to_have_text("poczekalnia")
    assert page.evaluate("JSON.parse(localStorage.getItem('lector.v1.pasted')).length") == 1


def test_lessons_and_the_map_are_a_click_away_on_the_old_page(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    rows(page).filter(has_text="How does the order").click()
    expect(page.locator("#tkTitle")).to_contain_text("How does the order")
    page.get_by_role("button", name="Lekcje i mapa").click()
    expect(page.locator("#tkWay")).to_be_visible()  # only the old page has it
    expect(page.locator("#tkTitle")).to_contain_text("How does the order")
    page.go_back()
    expect(page.locator("#root")).to_have_count(1)
    expect(page.locator("#tkTitle")).to_contain_text("How does the order")


def test_the_add_on_is_explained_and_shown_coming(desk):  # noqa: F811
    quick(desk)
    desk.worker.evaluate("async () => { while (running) await new Promise(r => setTimeout(r, 20)); running = true }")
    desk.site.session("session_01BBBB", "Długa sesja", list(SAID))
    desk.begin()
    page, errors = desk.context.new_page(), []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(desk.url + "/next")
    page.locator(".tk-miss").get_by_role("button", name="Dołącz je raz").click()
    view = page.locator("#fullView")
    expect(view).to_contain_text("Czekam na dodatek")
    expect(view).to_contain_text("chrome://extensions")
    desk.worker.evaluate("() => { running = false }")
    desk.round()
    expect(view).to_contain_text("Dodatek działa. Zaloguj się w tej przeglądarce")
    desk.sign_in()
    desk.round()
    expect(view).to_contain_text("Gotowe. Z claude.ai: 6, sesje w chmurze: 2.")
    expect(view.locator("ol").first).to_be_hidden()
    expect(page.locator(".tk-miss")).to_have_count(0)
    page.locator(".tk-row", has_text="Długa sesja").click()
    expect(page.locator("#tkTurns")).to_contain_text("Wypowiedź 10")
    assert not errors


def test_a_file_that_is_not_from_claude_is_refused_in_words(apps, visit):
    page = visit(apps.lector + "/next", storage=PL)
    expect(rows(page)).to_have_count(5)
    page.evaluate("history.pushState({lector: {v: 'full'}, was: ''}, ''); dispatchEvent(new PopStateEvent('popstate', {state: history.state}))")
    page.locator(".tk-file summary").click()
    page.locator(".tk-file input").set_input_files({"name": "notes.json", "mimeType": "application/json", "buffer": b'{"a": 1}'})
    expect(page.locator(".tk-exp")).to_have_text("W tym pliku nie ma rozmów z Claude.")


def test_a_computer_with_nothing_on_it_says_what_to_do(nothing, visit):  # noqa: F811
    page = visit(nothing.lector + "/next", storage=PL)
    expect(page.locator("#tkTurns")).to_contain_text("Czekam na rozmowę")
    expect(page.locator("#tkList")).to_contain_text("Zacznij rozmawiać z agentem")
    page.keyboard.press("d")
    expect(page.locator("#daysView")).to_contain_text("Tu pojawią się dni")


@pytest.mark.parametrize("wide", [1440, 390])
def test_a_computer_with_very_much_on_it_stays_quick(plenty, visit, wide):  # noqa: F811
    page = visit(plenty.lector + "/next", wide, 844, storage=STAYS)
    expect(page.locator("#tkTurns")).to_contain_text("Odpowiedź 299", timeout=20000)
    expect(page.locator(".tk-count")).to_contain_text("Rozmowy: 1200", timeout=30000)
    assert rows(page).count() == 120  # the others come while one scrolls
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.tk-col').scrollWidth <= document.querySelector('.tk-col').clientWidth")
    took = page.evaluate("""async () => { const q = document.getElementById('chatQ'), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      const t = performance.now(); for (const s of ['s', 'sp', 'spr', 'spra']) { set.call(q, s); q.dispatchEvent(new Event('input', {bubbles: true})); await new Promise(requestAnimationFrame) } return performance.now() - t }""")
    assert took < 2500, took
