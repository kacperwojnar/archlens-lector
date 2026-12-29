"""Cards and lessons beside the conversation: how one goes through them, what the model is told, and what lies in the tree afterwards."""

import pytest
from playwright.sync_api import expect
from conftest import in_order
from test_explain import settled, talk, told, trees
from test_talks import shot

WISH = "wytłumacz dokładnie, jak idzie zwrot"
KICK = "Bramka zapamiętuje numer, więc powtórzony zwrot już nie wychodzi."

FORMS = [
    {"block": "table", "cols": ["Outbox", "Kolejka"], "rows": [{"l": "co gdy padnie", "c": [{"t": "nic nie ginie", "k": "good"}, {"t": "zwrot ginie", "k": "bad"}]}], "pick": 0, "why": "Outbox, gdy chodzi o pieniądze."},
    {"block": "list", "items": [{"n": "refund", "in": "bramka", "t": "Oddaje pieniądze.", "at": "payments.py", "k": "good"}, {"n": "charge", "in": "bramka", "t": "Pobiera.", "at": "", "k": ""}]},
    {"block": "steps", "items": [{"t": "Uruchom testy", "code": "pytest -q", "ok": "Wszystkie przechodzą"}]},
    {"block": "map", "parts": [{"n": "Sklep", "is": "prosi o zwrot"}, {"n": "Bramka", "is": "pamięta numery"}, {"n": "Bank", "is": "oddaje"}], "links": [{"from": "Sklep", "to": "Bramka", "t": "zwrot 1042"}, {"from": "Bramka", "to": "Bank", "t": "przelew"}]},
    {"block": "bars", "u": "zł", "items": [{"l": "bez klucza", "v": 500, "k": "bad"}, {"l": "z kluczem", "v": 250, "k": ""}], "from": "sum"},
    {"block": "pair", "task": "Ten sam zwrot dwa razy", "sides": [{"n": "Przedtem", "text": "send(number)", "marks": ["send"], "end": "dwa zwroty", "k": "bad"}, {"n": "Teraz", "text": "if number in done:\n    return", "marks": ["done"], "end": "jeden zwrot", "k": "good"}]},
    {"block": "line", "x": "próby", "u": "zł", "s": [{"n": "bez", "p": [[1, 250], [2, 500], [3, 750]]}, {"n": "z", "p": [[1, 250], [2, 250], [3, 250]]}], "at": {"x": 2, "t": "awaria"}},
    {"block": "source", "at": "payments.py", "text": "if number in self.done:\n    return True", "marks": [{"q": "self.done", "t": "zbiór numerów"}]},
    {"block": "live", "v": {"pipe": {"stages": ["sklep", "bramka", "bank"], "item": "zwrot"}}},
    {"block": "terms", "items": [{"n": "klucz", "is": "numer, po którym poznaje się powtórkę"}, {"n": "powtórka", "is": "to samo żądanie jeszcze raz"}]},
    {"block": "sim", "in": [{"k": "n", "t": "ile prób", "u": "", "min": 1, "max": 9, "at": 2}], "out": [{"k": "y", "t": "ile oddano", "f": "n * 250", "u": "zł"}], "means": [{"if": "", "t": "Każda próba kosztuje."}]},
    {"block": "quiz", "ask": "Co zatrzyma powtórkę?", "code": "if key in self.done:\n    return", "options": [{"t": "klucz", "ok": True, "why": "Tak."}, {"t": "czekanie", "ok": False, "why": "Nie."}]},
    {"block": "talk", "who": ["sklep", "bank"], "items": [{"from": 0, "to": 1, "t": "oddaj 250 zł"}, {"from": 1, "to": 0, "t": "oddane", "k": "lost"}]},
    {"block": "cycle", "items": [{"n": "pyta", "is": "o zwrot"}, {"n": "czeka", "is": "na odpowiedź"}, {"n": "ponawia", "is": "gdy cisza"}]},
    {"block": "quad", "x": ["tanio", "drogo"], "y": ["rzadko", "często"], "items": [{"n": "klucz", "x": 0.2, "y": 0.8, "is": "prosty"}, {"n": "ręcznie", "x": 0.9, "y": 0.1, "is": "wolno"}]},
]


def opened(apps, visit, lean="cards", ready=True, **more):
    """An explanation of a typed question: cards, or a lesson."""
    page = talk(apps, visit, wide=lean, **more)
    page.asked = told(page)
    page.locator("#tkQ").fill(WISH)
    page.locator("#tkQ").press("Enter")
    if ready:
        expect(page.locator("#woStage .dk-toc li:not(.gen)").first).to_be_visible()
        expect(page.locator("#woStage .dk-toc .gen")).to_have_count(0)
    return page


def card(page, name):
    page.locator("#woSeg").get_by_role("button", name=name).first.click()


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_a_big_question_opens_cards_beside_the_conversation(apps, visit, width, high):
    page = opened(apps, visit, width=width, high=high)
    cover = page.locator("#woStage .ds-cover")
    expect(cover.locator("h1")).to_have_text(KICK)
    expect(cover.locator(".sh-came li")).to_have_count(3)
    expect(cover.locator(".dk-words dt")).to_have_text(["self.done", "bramka"])
    expect(page.locator("#woCount")).to_have_text("1 z 6")
    expect(page.locator("#tkAsk")).to_be_hidden()
    shot(page, f"cover-{width}")
    page.locator(".dk-go").click()
    expect(page.locator("#woStage h2")).to_have_text("Sklep prosi o zwrot 1042")
    expect(page.locator("#woStage .wo-at")).to_have_text("żądanie 1")
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woStage h2")).to_have_text("Powtórka wychodzi drugi raz")
    page.locator("#woStage .sh-cases button").nth(1).click()  # the other case, on its own step
    expect(page.locator("#woStage h2")).to_have_text("Bramka poznaje numer")
    expect(page.locator("#woCount")).to_have_text("4 z 6")
    shot(page, f"run-{width}")
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woStage h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")
    page.locator("#woStage dfn", has_text="Bramka").click()
    expect(page.locator(".sh-tip")).to_contain_text("kod, który rozmawia z bankiem")
    page.keyboard.press("Escape")
    expect(page.locator(".sh-tip")).to_have_count(0)
    page.keyboard.press("ArrowRight")
    expect(page.locator("#woStage .ds-end h2")).to_contain_text("Powtórka jest nieszkodliwa")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("Escape")
    expect(page.locator("#wo")).to_have_count(0)
    expect(page.locator("#tkAsk")).to_be_visible()


@pytest.mark.parametrize("lean, more", [("cards", "Inaczej"), ("learn", "Prościej")])
def test_what_the_model_is_told_first_and_about_a_single_card(apps, visit, lean, more):
    page = opened(apps, visit, lean)
    settled(page)
    page.locator("#woSeg button").nth(2 if lean == "learn" else 4).click()
    page.locator("#woStage .dk-acts").get_by_role("button", name=more).click()
    page.wait_for_timeout(900)
    said = [a["prompt"] for a in page.asked]
    assert len(said) == 2 and all("Somebody" in p or "A person" in p for p in said)
    first = ["QUESTION>>>"] if lean == "cards" else ["WHAT THE LESSON IS ABOUT", "HOW YOU TEACH"]
    assert in_order(said[0], "UNDERSTANDING COMES FIRST", "<<<CONVERSATION", "#1 PERSON", "Dlaczego zwrot pieniędzy idzie czasem dwa razy?", "sprawdza teraz `self.done`", "CONVERSATION>>>", "<<<PROJECT", "<<<WHOLE", "HOW TO GO ABOUT IT", "THE PERSON ASKS: " + WISH, "FOR WHOM THIS IS", *first, "YOU CAN LOOK") == []
    there = ["<<<DECK", "Bramka pyta sama siebie"] if lean == "cards" else ["<<<LESSON", "LESSON>>>"]
    assert in_order(said[1], "You add to it" if lean == "cards" else "they ask you for a little more", "UNDERSTANDING COMES FIRST", "CONVERSATION>>>", "THE PERSON ASKS: " + WISH, *there) == []


def test_a_lesson_is_read_like_a_page(apps, visit):
    page = opened(apps, visit, "learn")
    page.locator(".dk-go").click()
    expect(page.locator("#woStage .dk-part")).to_have_text("Zanim zaczniemy")
    page.locator(".dk-next").click()
    expect(page.locator("#woStage .dk-part")).to_have_text("Rozdział 1 z 3")
    expect(page.locator("#woStage .dk-pic svg")).to_be_visible()  # drawn when somebody comes near it
    assert page.locator("#woStage .dk-pic").locator("script, style, image, [onclick]").count() == 0
    page.locator(".dk-legend summary").click()
    expect(page.locator(".dk-legend dt")).to_have_text(["1042", "PaymentGateway", "bank"])
    shot(page, "chapter")
    settled(page)
    page.reload()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    card(page, "Zgubiona odpowiedź")
    expect(page.locator("#woStage .dk-pic svg")).to_be_visible()  # kept with the lesson
    assert len(page.asked) == 1


def test_the_same_card_simpler_and_more_exact_without_waiting(apps, visit):
    page = opened(apps, visit)
    card(page, "Bramka pyta sama siebie")
    first = page.locator("#woStage .dk-say").inner_text()
    page.keyboard.press("ArrowUp")
    expect(page.locator(".dk-depth [aria-pressed=true]")).to_have_text("Od zera")
    expect(page.locator("#woStage .dk-say")).not_to_have_text(first)
    page.keyboard.press("ArrowDown")
    expect(page.locator("#woStage .dk-say")).to_have_text(first)
    before = len(page.asked)
    page.get_by_role("button", name="Ekspert").click()  # not written yet: it is asked for
    page.wait_for_timeout(500)
    assert len(page.asked) == before + 1 and "at another depth, EXPERT" in page.asked[-1]["prompt"]


def test_all_cards_on_one_page(apps, visit):
    page = opened(apps, visit)
    page.locator("#dkTune").click()
    page.locator(".dk-view button").nth(1).click()
    expect(page.locator("#woStage .dk-sec")).to_have_count(4)
    page.locator("#woStage .dk-sec.ds-end").scroll_into_view_if_needed()
    page.locator("#woStage .pg").evaluate("e => { e.scrollTop = e.scrollHeight }")
    expect(page.locator("#woCount")).to_have_text("6 z 6")  # who scrolls takes the player along
    shot(page, "page")


def test_one_more_angle_comes_in_where_somebody_waits_for_it(apps, visit):
    page = opened(apps, visit)
    card(page, "Co zostaje")
    page.locator(".dk-tile", has_text="Pułapki").click()
    expect(page.locator("#woCount")).to_have_text("6 z 7")
    expect(page.locator("#woStage .dk-k span")).to_have_text("Pułapki")
    page.locator("#dkTune").click()
    expect(page.locator(".dk-rail [aria-pressed=true]")).to_have_text("Pułapki")
    settled(page)
    assert len(page.asked) == 2 and "one more angle" in page.asked[1]["prompt"]


def test_a_question_about_a_card_is_answered_over_it(apps, visit):
    page = opened(apps, visit)
    card(page, "Bramka pyta sama siebie")
    page.locator("#woQ").fill("a po restarcie?")
    page.locator("#woQ").press("Enter")
    near = page.locator("#woNear .sx")
    expect(near.locator("h3")).to_be_visible()
    expect(page.locator("#woStage h2")).to_have_text("Bramka pyta sama siebie, zanim zapyta bank")
    ask = page.asked[-1]["prompt"]
    assert ask.startswith("SHOT") and "reading an explanation that was made for them" in ask and "Numer zapisany przed wysłaniem" in ask
    page.keyboard.press("Escape")
    expect(near.locator(".sx-fold")).to_be_visible()  # first the answer folds, then the cards close
    page.keyboard.press("Escape")
    expect(page.locator("#wo")).to_have_count(0)


def test_a_short_answer_leads_on_to_cards_and_steps_aside(apps, visit):
    page = talk(apps, visit, wide="cards")
    asked = told(page)
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    answer = page.locator("#tkTurns .sx")
    expect(answer.locator(".sx-pic svg")).to_be_visible()
    answer.get_by_role("button", name="Rozwiń temat").click()
    expect(page.locator("#woStage .ds-cover h1")).to_have_text(KICK)
    expect(answer.locator(".sx-fold")).to_be_visible()
    assert "They have just read this short answer and now want the whole matter" in asked[-1]["prompt"]
    page.locator("#wo").get_by_role("button", name="Zamknij").click()
    expect(page.locator("#tkTurns .tk-stamp")).to_have_count(1)  # and the way back to it stands under the message
    page.locator("#tkTurns .tk-stamp").click()
    expect(page.locator("#woStage .ds-cover h1")).to_have_text(KICK)
    settled(page)
    assert len([a for a in asked if not a["prompt"].startswith("SHOT")]) == 1


def test_kept_cards_open_again_and_grow_without_touching_the_rest(apps, visit):
    page = opened(apps, visit)
    page.wait_for_function("() => /\"stage\"/.test(localStorage['lector.v1.talks'])")
    tree = trees(page)[0]
    page.goto(apps.lector + "/")
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    card(page, "Bramka pyta sama siebie")
    page.locator("#woStage .dk-acts").get_by_role("button", name="Przykład").click()
    expect(page.locator("#woCount")).to_have_text("6 z 7")
    settled(page)
    after = trees(page)[0]
    ids = [n for n in tree["nodes"] if n != tree["rootId"]]
    cards = [after["nodes"][i]["world"]["stage"]["cards"] for i in ids][0]
    root = {k: v for k, v in after["nodes"][tree["rootId"]].items() if k != "xy"}  # its place on the map, which was opened here
    assert root == tree["nodes"][tree["rootId"]] and set(after["nodes"]) == set(tree["nodes"]) and len(cards) == 3
    assert page.request.get(f"{apps.lector}/api/tree?id={after['id']}").json()["tree"] == after
    page.goto(apps.lector + "/")
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    expect(page.locator("#woCount")).to_have_text("6 z 7")  # the card that came last is where it was left
    page.locator("#woStage").press("Home")
    expect(page.locator("#woStage .dk-toc li")).to_have_count(3)


def test_when_nothing_comes_it_says_why_and_can_be_asked_again(apps, visit):
    page = talk(apps, visit, wide="cards")
    page.route("**/api/generate", lambda r: r.fulfill(status=500, body="Usage limit reached. Try again in a while."))
    page.locator("#tkQ").fill(WISH)
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage")).to_contain_text("Plan doszedł do limitu")
    page.unroute("**/api/generate")
    page.locator("#woStage").get_by_role("button", name="Spróbuj jeszcze raz").click()
    expect(page.locator("#woStage .ds-cover h1")).to_have_text(KICK)


@pytest.mark.parametrize("width", [1440, 390])
def test_every_form_is_drawn_and_none_is_wider_than_its_place(apps, visit, width):
    """One card for each form, read from a tree as it is kept."""
    page = opened(apps, visit, width=width, high=900)
    page.wait_for_function("() => /\"stage\"/.test(localStorage['lector.v1.talks'])")  # written down
    tree = trees(page)[0]
    node = next(n for n in tree["nodes"].values() if n.get("world"))
    cards = [{"id": f"f{i}", "a": "core", "h": f"Karta {b['block']}", "say": "Zdanie obok.", **b} for i, b in enumerate(FORMS)]
    node["world"]["stage"]["cards"] = cards
    page.evaluate("t => localStorage.setItem('lector.v1.talks', JSON.stringify([t]))", {**tree, "updatedAt": "2099-01-01T00:00:00Z"})
    page.reload()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    expect(page.locator("#woStage .dk-toc li")).to_have_count(len(cards))
    for i, b in enumerate(FORMS):
        page.locator("#woStage .dk-toc button").nth(i).click()
        form = page.locator("#woStage .wo-sc :is(.bk, .dk-plate)").first
        expect(form).to_be_visible()
        page.wait_for_timeout(60)
        assert form.evaluate("e => e.scrollWidth <= e.clientWidth + 2 && e.getBoundingClientRect().height > 40"), b["block"]
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), b["block"]
        if b["block"] == "live":
            assert page.wait_for_function("document.querySelector('#woStage .df-live').shadowRoot.querySelector('svg:not(#ic) text')")  # a moving picture, and not only its words
        page.locator("#woSeg button").first.click()


VOICE = """const said = window.said = [], voice = {lang: 'pl-PL', name: 'Test', voiceURI: 'test'}
class Utterance { constructor(text) { this.text = text } }
let on = 0
Object.defineProperty(window, 'SpeechSynthesisUtterance', {value: Utterance})
Object.defineProperty(window, 'speechSynthesis', {value: {getVoices: () => [voice], cancel() { on++ }, speak(u) { const my = on; said.push(u.text); setTimeout(() => { if (my === on) u.onend() }, window.slow || 60) }}})"""


def test_the_cards_read_themselves_aloud_and_stop_where_somebody_wants(apps, visit):
    page = opened(apps, visit, sound=True)
    settled(page)
    page.add_init_script(VOICE)
    page.reload()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    page.keyboard.press("Space")
    expect(page.locator("#woPlay")).to_have_attribute("aria-label", "Pauza")
    expect(page.locator("#woCount")).to_have_text("2 z 6", timeout=15000)  # it goes on by itself
    page.wait_for_function("said.length > 3")
    said = page.evaluate("said")
    assert said[0] == KICK and any("Sklep prosi" in s for s in said) and not any("`" in s for s in said)
    page.evaluate("window.slow = 60000")
    page.locator("#woSeg button").nth(4).click()  # who goes to another card is read that one
    page.wait_for_function("said.at(-1).startsWith('Bramka pyta sama siebie')")
    assert page.evaluate("[...CSS.highlights.get('woread')][0].toString()").startswith("Bramka pyta sama siebie")
    shot(page, "aloud")
    page.locator("#woPlay").click()
    count = page.evaluate("said.length")
    page.wait_for_timeout(900)
    expect(page.locator("#woCount")).to_have_text("5 z 6")
    assert page.evaluate("said.length") == count and page.evaluate("CSS.highlights.has('woread')") is False
    page.locator("#woPlay").click()
    page.keyboard.press("Escape")  # who leaves is read nothing
    page.wait_for_timeout(700)
    count = page.evaluate("said.length")
    page.wait_for_timeout(700)
    assert page.evaluate("said.length") == count


def test_without_a_voice_the_cards_still_go_on(apps, visit):
    page = opened(apps, visit, sound=False, rate=1.5)
    page.locator("#woPlay").click()
    expect(page.locator(".rateB")).to_have_text("1,5×")
    expect(page.locator("#woCount")).to_have_text("2 z 6", timeout=15000)


def test_a_lesson_is_read_aloud_without_its_code_and_signs(apps, visit):
    page = opened(apps, visit, "learn", sound=True)
    settled(page)
    page.add_init_script(VOICE)
    page.reload()
    page.locator("#tkTreeB").click()
    page.get_by_role("button", name=WISH).last.click()
    page.locator("#woSeg button").nth(2).click()
    page.locator("#woPlay").click()
    page.wait_for_function("said.length > 4")
    said = page.evaluate("said")
    assert not any("**" in s or "self.done.add" in s for s in said) and said.count("sklep pyta") <= 1
