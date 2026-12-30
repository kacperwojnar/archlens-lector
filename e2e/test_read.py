"""An explanation on one page (lector/web, features/explain/read), judged on two topics written by hand: the Strategy pattern in C#, and Big-O with six
classes. What counts: the whole answer with its picture is there at once, nothing waits behind a click, the words stand at what they are about, and
whoever asks or corrects something gets it in its place."""
import json
import re

import examples
import pytest
from playwright.sync_api import expect
from test_deck import VOICE
from test_explain import settled, talk, told
from test_talks import shot

TOPICS = {"strategy": ("Wzorzec Strategia w C#: po co, skoro jest if?", examples.STRATEGY), "bigo": ("Big-O: sześć klas złożoności", examples.BIG_O)}
PAGE = "#woStage .pg"


def plain(text):
    return text.replace("`", "")


def to_new(page):
    page.evaluate("() => { const s = {lector: {v: 'new'}}; history.pushState(s, ''); dispatchEvent(new PopStateEvent('popstate', {state: s})) }")


def topic(apps, visit, name="strategy", width=1440, high=900, **cfg):
    """A topic that somebody types by itself. Without cfg it is the way it goes for who has never opened the settings."""
    page = visit(apps.lector + "/#new", width, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "cards": False, **cfg})})
    page.asked = told(page)
    to_new(page)
    page.locator("#nwIn").fill(TOPICS[name][0])
    page.locator("#nwGo").click()
    expect(page.locator(".rd-part")).to_have_count(len(TOPICS[name][1]["cards"]))
    expect(page.locator(".rd-list .gen")).to_have_count(0)
    settled(page)
    return page


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_while_nothing_is_known_yet_the_question_and_what_comes_first_stand_there(apps, visit, width, high):
    page, held = visit(apps.lector + "/#new", width, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "cards": False})}), []
    page.route("**/api/generate", held.append)
    to_new(page)
    page.locator("#nwIn").fill(TOPICS["bigo"][0])
    page.locator("#nwGo").click()
    wait = page.locator(".wo-sc.wait")
    expect(wait.locator("blockquote")).to_have_text(TOPICS["bigo"][0])
    expect(wait).to_contain_text("Najpierw przyjdzie odpowiedź w jednym zdaniu")
    assert page.evaluate("document.querySelector('#woStage').scrollWidth <= document.querySelector('#woStage').clientWidth + 1")
    held[0].continue_()
    expect(page.locator(".rd-part")).to_have_count(len(examples.BIG_O["cards"]))


def part(page, i):
    """Goes to a part, as somebody does who scrolls there."""
    it = page.locator(".rd-part").nth(i)
    it.evaluate("e => { const b = e.closest('.pg'); b.scrollTo(0, b.scrollTop + e.getBoundingClientRect().top - b.getBoundingClientRect().top) }")
    expect(it).to_have_class(re.compile(r"\bon\b"))
    return it


def heads(page):
    return page.locator(".rd-part .rd-h h2").all_inner_texts()


def ask(page, words):
    page.locator("#woQ").fill(words)
    page.locator("#woQgo").click()


@pytest.mark.parametrize("name", list(TOPICS))
@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_the_answer_and_its_picture_are_there_at_once(apps, visit, name, width, high):
    page = topic(apps, visit, name, width, high)
    x, first = TOPICS[name][1], page.locator(".rd-first")
    expect(first.locator("h1")).to_have_text(plain(x["first"]["kick"]))
    expect(first.locator(".wo-gist")).to_have_text(plain(x["first"]["gist"]))
    assert len(page.asked) == 1  # one question to the model, and nothing had to be chosen before it
    assert '{"key":' in page.asked[0]["prompt"] and '"level":' not in page.asked[0]["prompt"]  # the answer first, and nothing ahead of time at other depths
    top, key = page.locator(PAGE).bounding_box(), first.locator(".rd-key").bounding_box()
    assert top["y"] < 60  # one bar stands above it
    assert key["y"] < high * 0.75 and (width < 700 or key["y"] + key["height"] < high)  # the picture is on the first screen, on a large one all of it
    assert page.evaluate(f"document.querySelector('{PAGE}').scrollWidth <= document.querySelector('{PAGE}').clientWidth + 1")
    shot(page, f"read-{name}-{width}")


@pytest.mark.parametrize("name", list(TOPICS))
def test_nothing_waits_behind_a_click(apps, visit, name):
    """Every headline, every sentence and every line of code of every part stands on the page as soon as it is written."""
    page = topic(apps, visit, name)
    text = " ".join(page.locator(PAGE).inner_text().replace("\xa0", " ").split())
    for c in TOPICS[name][1]["cards"]:
        steps = c.get("steps", [])
        for said in [c["h"], *c["say"].split("\n"), *(s["h"] for s in steps), *(s["say"] for s in steps), *(s["note"] for s in steps if s.get("note"))]:
            assert " ".join(plain(said).split()) in text
        for line in filter(str.strip, c.get("code", {}).get("text", "").split("\n")):
            assert " ".join(line.split()) in text


def test_the_words_stand_at_the_lines_they_are_about(apps, visit):
    page = topic(apps, visit)
    it, how = part(page, 1), examples.STRATEGY["cards"][1]
    gaps = it.evaluate("""(e, steps) => steps.map(s => {
      const w = [...e.querySelectorAll('.rd-w')].find(x => x.innerText.includes(s.h)).getBoundingClientRect(),
        l = [...e.querySelectorAll('.rd-code li')].find(x => x.querySelector('i').innerText.trim() === String(s.lines[0])).getBoundingClientRect();
      return Math.round(l.top - w.bottom) })""", [{"h": s["h"], "lines": s["lines"]} for s in how["steps"]])
    assert all(0 <= g < 120 for g in gaps)  # right under the words, and not in another column
    note = it.locator(".rd-note").first
    assert note.evaluate("e => e.closest('li').querySelector('i').innerText.trim()") == str(how["steps"][0]["lines"][1])


@pytest.mark.parametrize("name", list(TOPICS))
@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_no_arrow_and_no_word_lies_on_a_box(apps, visit, name, width, high):
    """A drawing is understood by itself only when nothing in it covers something else."""
    page = topic(apps, visit, name, width, high)
    page.evaluate("document.fonts.ready")
    bad = page.evaluate("""() => [...document.querySelectorAll('.rd .wk-grid')].flatMap(g => {
      const seen = e => !e.hidden && (!e.classList.contains('out') || e.classList.contains('later')), out = [],
        boxes = [...g.querySelectorAll('.wk-i:not(.k-group)')].filter(seen).map(e => [e.dataset.id, e.getBoundingClientRect()]);
      const on = (x, y, r, k) => x > r.left + k && x < r.right - k && y > r.top + k && y < r.bottom - k;
      g.querySelectorAll('.wk-links g').forEach(q => { if (!seen(q)) return; const p = q.querySelector('path'), m = p.getScreenCTM(), n = p.getTotalLength();
        for (let i = 0; i <= n; i += 3) { const a = p.getPointAtLength(i).matrixTransform(m); boxes.forEach(([id, r]) => { if (on(a.x, a.y, r, 1)) out.push(['arrow', id]); }); } });
      g.querySelectorAll('.wk-t').forEach(t => { if (!seen(t)) return; const a = t.getBoundingClientRect(); boxes.forEach(([id, r]) => {
        if (Math.min(a.right, r.right) - Math.max(a.left, r.left) > 3 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 3) out.push([t.textContent, id]); }); });
      return out; })""")
    assert bad == []


def test_a_drawing_shows_all_of_it_and_the_step_that_is_picked(apps, visit):
    page = topic(apps, visit)
    it = part(page, 1)
    names = [x["id"] for x in examples.STRATEGY["cards"][1]["scene"]["items"]]
    for x in names:  # what comes later is in its place already, only paler
        expect(it.locator(f'.rd-aside .wk-i[data-id="{x}"]')).to_be_visible()
    it.locator(".rd-no").nth(4).click()
    expect(it.locator(".rd-w.on h3")).to_contain_text("Ta sama linijka liczy każdy rabat")
    expect(it.locator('.rd-aside .wk-i[data-id="suma"]')).to_contain_text("160 zł")
    expect(it.locator(".rd-aside .later")).to_have_count(0)


def test_a_step_that_is_picked_right_after_scrolling_stays_picked(apps, visit):
    """The page reads a moment later where it was scrolled to, and a step near the edge is then not the one that stands where one reads."""
    page = topic(apps, visit)
    it = part(page, 1)
    for n in (4, 3):
        it.locator(".rd-no").nth(n).evaluate("e => { const b = e.closest('.pg'), r = b.getBoundingClientRect(); b.scrollTo(0, b.scrollTop + e.getBoundingClientRect().top - r.top - r.height * .8); e.click() }")
        expect(it.locator(".rd-w.on .rd-no")).to_have_text(str(n + 1))
        page.wait_for_timeout(300)
        expect(it.locator(".rd-w.on .rd-no")).to_have_text(str(n + 1))


def test_growth_can_be_counted_on_the_picture(apps, visit):
    """Each class has as many cells lit as its code takes steps, and every state is seen at once."""
    page = topic(apps, visit, "bigo")
    got = page.evaluate("""() => [...document.querySelectorAll('.rd-part')].map(p => [...p.querySelectorAll('.rd-frame .wk-cells')].map(c => [c.children.length, c.querySelectorAll('.on,.good,.bad').length]))""")
    many = [x for x in got if x]
    assert len(many) >= 4 and any(len(x) > 1 for x in many)
    assert any(n == 400 for x in many for n, _ in x)  # 20 times 20 pairs, and not a word about them


def test_a_question_is_answered_under_the_part_it_is_about(apps, visit):
    page = topic(apps, visit)
    was = heads(page)
    part(page, 1)
    page.locator("#woQ").fill("A co, gdy rabat zależy od dwóch rzeczy naraz?")
    expect(page.locator("#woAim [aria-pressed=true]")).to_have_text("Odpowiedz pod częścią 2")
    page.locator("#woQgo").click()
    expect(page.locator(".rd-part")).to_have_count(5)
    expect(page.locator(".rd-part.ds-sub .rd-k").first).to_contain_text("A co, gdy rabat zależy od dwóch rzeczy naraz?")
    settled(page)
    now = heads(page)
    assert now[:2] == was[:2] and now[3:] == was[2:]  # right under it, and nothing else has changed
    said = page.asked[-1]["prompt"]
    assert TOPICS["strategy"][0] in said and "A co, gdy rabat zależy od dwóch rzeczy naraz?" in said and plain(was[1]) in plain(said)


def test_a_remark_changes_the_part_and_can_be_taken_back(apps, visit):
    page = topic(apps, visit)
    was, it = heads(page), part(page, 2)
    before = it.inner_text()
    ask(page, "Popraw to: pokaż prostszy kod")
    expect(page.locator(".toast, [role=status]").filter(has_text="Cofnij").first).to_be_visible()
    settled(page)
    assert it.inner_text() != before
    assert [h for i, h in enumerate(heads(page)) if i != 2] == [h for i, h in enumerate(was) if i != 2]
    said = page.asked[-1]["prompt"]
    assert "pokaż prostszy kod" in said and TOPICS["strategy"][0] in said
    page.get_by_role("button", name="Cofnij").first.click()
    settled(page)
    assert heads(page) == was


def test_the_next_question_knows_every_remark_before_it(apps, visit):
    page = topic(apps, visit)
    it = part(page, 3)
    it.get_by_role("button", name="Co zrobić z tą częścią").click()
    page.get_by_role("button", name="Usuń tę część").click()
    expect(page.locator(".rd-part")).to_have_count(3)
    part(page, 1)
    ask(page, "Popraw to: używaj nazw z polskiego sklepu")
    settled(page)
    part(page, 0)
    ask(page, "Skąd wiadomo, że to się opłaca?")
    expect(page.locator(".rd-part.ds-sub")).to_have_count(1)
    said = page.asked[-1]["prompt"]
    assert "używaj nazw z polskiego sklepu" in said and "jest niepotrzebna, została usunięta" in said and TOPICS["strategy"][0] in said


def test_parts_are_put_in_order_by_hand_and_stay_so(apps, visit):
    """At once, without a model, with one click back, and it is written down."""
    page = topic(apps, visit)
    was, many = heads(page), len(page.asked)

    def tool(i, name):
        part(page, i).get_by_role("button", name="Co zrobić z tą częścią").click()
        page.get_by_role("button", name=name, exact=True).click()

    tool(1, "Wyżej")
    assert heads(page) == [was[1], was[0], *was[2:]]
    tool(2, "Usuń tę część")
    assert heads(page) == [was[1], was[0], was[3]]
    page.get_by_role("button", name="Cofnij").first.click()
    assert heads(page) == [was[1], was[0], was[2], was[3]]
    settled(page)
    assert len(page.asked) == many
    page.reload()  # there is nothing to read beside a typed topic, so it opens at once
    expect(page.locator(".rd-part")).to_have_count(4)
    assert heads(page) == [was[1], was[0], was[2], was[3]]


def test_marked_words_stay_with_what_was_written_at_them(apps, visit):
    page = topic(apps, visit)
    it = part(page, 1)
    it.locator(".rd-w p").first.evaluate("e => { const r = document.createRange(); r.selectNodeContents(e); getSelection().removeAllRanges(); getSelection().addRange(r); e.dispatchEvent(new PointerEvent('pointerup', {bubbles: true})); e.dispatchEvent(new MouseEvent('mouseup', {bubbles: true})) }")
    page.locator("#fq").fill("spytać o to na przeglądzie")
    page.get_by_role("button", name="Podświetl", exact=True).click()
    expect(it).to_contain_text("spytać o to na przeglądzie")
    settled(page)
    assert len(page.asked) == 1


def test_all_of_it_at_a_glance(apps, visit):
    page = topic(apps, visit)
    tall = "document.querySelector('#woStage .pg').scrollHeight"
    was = page.evaluate(tall)
    page.locator("#rdSkim").click()
    expect(page.locator(".rd-part .rd-say").first).to_be_hidden()
    expect(page.locator(".rd-part h2").first).to_be_visible()
    expect(page.locator(".rd-part .rd-code").first).to_be_visible()
    assert page.evaluate(tall) < was * 0.8
    page.locator("#rdSkim").click()
    expect(page.locator(".rd-part .rd-say").first).to_be_visible()


def test_it_can_be_read_card_by_card_and_back(apps, visit):
    page = topic(apps, visit)
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Karta po karcie").click()
    expect(page.locator(".rd-part")).to_have_count(0)
    expect(page.locator("#woStage .ds-card, #woStage .ds-cover")).to_have_count(1)
    page.locator("#woMore").click()
    page.locator("#woMenu").get_by_text("Jedna strona").click()
    expect(page.locator(".rd-part")).to_have_count(4)
    assert len(page.asked) == 1


def test_a_lesson_comes_only_for_who_asks_for_one(apps, visit):
    page = topic(apps, visit)
    assert "HOW YOU TEACH" not in page.asked[0]["prompt"]
    to_new(page)
    page.locator("#nwIn").fill("Naucz mnie od podstaw, czym jest kolejka wiadomości")
    page.locator("#nwGo").click()
    expect(page.locator("#woStage")).to_contain_text("Historia, na której się uczymy")
    assert "HOW YOU TEACH" in page.asked[-1]["prompt"]


def test_the_library_says_what_the_answer_was(apps, visit):
    page = topic(apps, visit)
    page.locator("#woClose").click()
    page.get_by_role("button", name="Biblioteka").first.click()
    row = page.locator(".lb tbody tr").filter(has_text="Strategia").first
    expect(row.locator(".lb-said")).to_have_text(plain(examples.STRATEGY["first"]["kick"]))
    page.locator("#trQ").fill("tylko pyta o wynik")
    expect(page.locator(".lb tbody tr")).to_have_count(1)


def test_what_was_changed_just_before_the_page_goes_is_there_on_the_next(apps, visit):
    """The file is written a moment later than the click; whoever closes the page in between finds the change done all the same."""
    page = topic(apps, visit)
    page.route("**/api/tree", lambda route: route.abort() if route.request.method == "POST" else route.continue_())
    part(page, 3).get_by_role("button", name="Co zrobić z tą częścią").click()
    page.get_by_role("button", name="Usuń tę część").click()
    expect(page.locator(".rd-part")).to_have_count(3)
    page.unroute("**/api/tree")
    page.reload()
    expect(page.locator(".rd-part")).to_have_count(3)


def test_under_a_message_the_short_answer_stays_and_leads_to_the_page(apps, visit):
    page = talk(apps, visit, cards=False)
    last = page.locator("#tkTurns .tk-a").last
    last.get_by_role("button", name="Wytłumacz to").click()
    expect(last.locator(".sx h3")).to_be_visible()
    expect(page.locator("#woStage")).to_have_count(0)  # quick, in its place, and beside the words it is about
    last.locator(".sx").get_by_role("button", name="Rozwiń temat").click()
    expect(page.locator(".rd-first h1")).to_be_visible()
    expect(page.locator(".rd-part").first).to_be_visible()
    expect(last).to_be_visible()  # the conversation is still there beside it


def test_it_is_read_aloud_from_the_words_that_somebody_marks(apps, visit):
    page = visit("about:blank", 1440, 900)
    page.context.add_init_script(VOICE + "\nwindow.slow = 60000")
    page.context.add_init_script("if (localStorage.getItem('lector.v1.cfg') === null) localStorage.setItem('lector.v1.cfg', %s)" % json.dumps(json.dumps({"lang": "pl", "sound": True, "cards": False, "before": False})))
    page.goto(apps.lector + "/#new")
    told(page)
    to_new(page)
    page.locator("#nwIn").fill(TOPICS["strategy"][0])
    page.locator("#nwGo").click()
    expect(page.locator(".rd-part")).to_have_count(len(TOPICS["strategy"][1]["cards"]))
    settled(page)
    for i in (2, 1):  # further down, and back again
        words = page.locator(".rd-part").nth(i).locator("p[data-aloud], [data-aloud] p").last
        sentence = words.evaluate("e => { e.scrollIntoView({block: 'center'}); const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode(), r = document.createRange(); r.setStart(t, 2); r.setEnd(t, Math.min(t.length, 12)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return e.textContent }")
        page.locator("#explain").get_by_role("button", name="Słuchaj stąd").click()
        page.wait_for_function("t => said.length && t.replace(/\\s+/g, ' ').trim().startsWith(said.at(-1))", arg=sentence)  # its sentence, and not the headline of the part
        expect(page.locator("#explain")).to_be_hidden()
        expect(page.locator(".rd-part").nth(i)).to_have_class(re.compile(r"\bon\b"))
