"""One short answer in the place where somebody is looking: in Lector under the message, in archlens above the details. The point
comes first, an example is one key away, and one press sends the person back to work. Nobody has to walk through slides for it."""
import json
from datetime import datetime, timezone
from pathlib import Path

import pytest
from conftest import ROOT, asks, part
from playwright.sync_api import expect

CASES = json.loads((Path(__file__).resolve().parents[1] / "lector" / "tests" / "kit_cases.json").read_text(encoding="utf-8"))
CFG = {"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})}


def told(page, path: str = "/api/generate", sketches: bool = False) -> list:
    """What the model was asked, one text for each time. The drawings that come beside an answer by themselves are counted only on request; what the page
    asks to understand a remark, and to see whether all is there, is counted in test_intent.py."""
    asked = []
    page.on("request", lambda r: r.url.endswith(path) and json.loads(r.post_data)["prompt"].startswith("SKETCH") == sketches and asks(json.loads(r.post_data)["prompt"]) and asked.append(json.loads(r.post_data)["prompt"]))
    return asked


def talk(apps, visit, wide=1440, high=900, cfg=None, **more):
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, **more, **(cfg or {})})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    page.set_viewport_size({"width": wide, "height": high})
    return page


def explain(page):
    page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
    return page.locator("#tkTurns .tk-a").last.locator(".sx")


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_answer_is_written_under_the_message_and_a_picture_of_it_follows(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    asked, drawn = told(page), told(page, sketches=True)
    shot = explain(page)
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    expect(shot.locator(".sx-say ol li")).to_have_count(3)  # steps are steps, and a decision stands under a line of its own
    expect(shot.locator(".sx-say .sx-part")).to_have_text("Do Twojej decyzji")
    picture = shot.locator(".sx-pic svg")
    expect(picture.locator("text")).to_have_count(3)
    expect(shot.locator(".sx-pic figcaption")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    assert picture.locator("script, style, image, [onclick]").count() == 0 and page.title() != "x" and picture.locator("line").get_attribute("marker-end").startswith("url(#sk")  # shapes and letters, and nothing that could run
    assert len(drawn) == 1 and "sklep prosi drugi raz o zwrot 1042" in drawn[0] and "Numer trafia do `self.done`" in drawn[0]  # about this very answer
    box = picture.bounding_box()
    assert box["width"] > (280 if wide < 500 else 420) and box["height"] < high * .7
    expect(page.locator("#woStage")).to_be_hidden()  # no slides, no panel
    shot.get_by_role("button", name="Przykład").click()
    expect(shot.locator(".sx-say pre")).to_contain_text('refund("1042")  # nic')
    assert len(asked) == 2 and asked[0].startswith("SHOT") and "They want AN EXAMPLE" in asked[1] and "They have read that" in asked[1]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_keyboard_is_enough_and_back_to_work_leaves_one_line(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    expect(shot.locator(".sx-pic figcaption")).to_contain_text("1042")
    page.keyboard.press("5")
    expect(shot.locator(".sx-say")).to_contain_text("odpowiedź nie doszła")
    expect(shot.locator(".sx-pic")).to_have_count(0)  # there is nothing to see in it, so nothing is drawn
    page.keyboard.press("1")
    expect(shot.locator(".sx-pic svg")).to_be_visible()  # what was there comes back with its picture, nobody is asked again
    assert len(asked) == 2 and "THE REASON" in asked[1]
    page.keyboard.press("Escape")
    expect(shot.locator("h3")).to_have_count(0)
    expect(shot.locator(".sx-fold")).to_contain_text("Bramka pamięta numer")
    page.wait_for_timeout(400)
    page.reload()
    fold = page.locator("#tkTurns .sx-fold")
    expect(fold).to_contain_text("Bramka pamięta numer")  # kept with the conversation
    fold.click()
    expect(page.locator("#tkTurns .sx .sx-say ol li")).to_have_count(3)
    expect(page.locator("#tkTurns .sx .sx-pic svg text")).to_have_count(3)  # the picture is kept too
    page.keyboard.press("Escape")
    page.locator("#tkTurns .sx-off").click()
    expect(page.locator("#tkTurns .sx")).to_have_count(0)


def test_a_wish_that_the_model_did_not_keep_is_asked_for_again_without_a_word(apps, visit):
    """"Show me" is drawn for this very matter. Another way takes a tool from the box, and there the invented model names one that does not exist."""
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    expect(shot.locator(".sx-pic figcaption")).to_be_visible()
    shot.get_by_role("button", name="Pokaż", exact=True).click()
    expect(shot.locator("h3")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    expect(shot.locator(".sx-pic svg text")).to_have_count(3)
    assert len(asked) == 1
    shot.get_by_role("button", name="Inaczej").click()
    expect(shot.locator(".kt")).to_contain_text("Dalej nic nie idzie.")
    assert len(asked) == 3 and "IN ANOTHER WAY" in asked[1] and "Write ONLY the line of the tool again" in asked[2]


def test_one_paragraph_has_its_own_answer_right_below_it(apps, visit):
    page = talk(apps, visit)
    first = page.locator("#tkTurns .tk-a").first
    first.locator("[data-ans] p").first.hover()
    page.locator("#tkStar").click()
    expect(first.locator("[data-ans] p + .nr .sx h3")).to_be_visible()


def test_a_typed_wish_picks_the_size_and_the_form(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.locator("#tkQ").fill("daj mi prosty przyklad")
    page.locator("#tkQ").press("Enter")
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator(".sx-say pre")).to_be_visible()
    expect(page.locator("#woStage")).to_be_hidden()
    assert len(asked) == 1 and "They want AN EXAMPLE" in asked[0] and "simple words" in asked[0]
    page.locator("#tkQ").fill("a teraz wytłumacz dokładnie, od podstaw")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#woStage .dk-toc li").first).to_be_visible()  # now they want to sit down with it
    assert not asked[1].startswith("SHOT")


def test_the_whole_conversation_in_short_and_the_whole_matter_on_request(apps, visit):
    page = talk(apps, visit)
    whole = page.locator("#tkWhole")
    expect(whole).to_contain_text("Rozmowa w skrócie")
    asked = told(page)
    whole.click()
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator("h3")).to_be_visible()
    assert "They ask about the whole conversation" in asked[0]
    shot.get_by_role("button", name="Rozwiń temat").click()
    expect(page.locator("#woStage .dk-toc li").first).to_be_visible()
    expect(shot.locator(".sx-fold")).to_be_visible()  # the short one steps aside


def test_a_topic_without_a_conversation_gets_its_answer_too(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=CFG)
    asked = told(page)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("Czym jest idempotencja?")
    page.locator("#nwGo").click()
    expect(page.locator("#tkTurns .sx h3")).to_be_visible()
    assert len(asked) == 1 and "There is no conversation" in asked[0]


def test_the_settings_say_which_tools_there_are_and_a_tool_can_be_left_out(apps, visit):
    page = talk(apps, visit)
    page.locator("#setsB").click()
    part(page, "Krótkie odpowiedzi")
    expect(page.get_by_role("heading", name="Narzędzia: 46")).to_be_visible()
    page.locator(".st-row", has_text="Narzędzia: 46").get_by_role("button", name="Szczegóły").click()
    page.get_by_role("button", name="Droga i miejsce awarii").click()
    expect(page.get_by_role("heading", name="Narzędzia: 45")).to_be_visible()
    expect(page.get_by_role("switch", name="Sedno bez pytania")).to_have_attribute("aria-checked", "false")  # it uses the plan, so it waits for a decision
    page.keyboard.press("Escape")
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    asked = told(page)
    shot = explain(page)
    shot.get_by_role("button", name="Pokaż", exact=True).click()
    expect(shot.locator("h3")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    shot.get_by_role("button", name="Inaczej").click()
    expect(shot.locator(".kt")).to_be_visible()
    assert "IN ANOTHER WAY" in asked[1] and '- "cycle"' in asked[1] and '- "path"' not in asked[1]


SELECT = """words => { const all = [...document.querySelectorAll('#tkTurns [data-ans] p')], p = all.find(e => e.textContent.includes(words)), r = document.createRange(); r.selectNodeContents(p); p.scrollIntoView({ block: 'center' });
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); }"""


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_passage_becomes_one_picture_and_the_names_can_be_covered(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    asked = told(page)
    page.evaluate(SELECT, "Zapisz go przed wysłaniem")
    page.locator("#tkPopKeep").click()
    picture = page.locator("#tkTurns .kt-memo")
    expect(picture.locator(".m")).to_have_count(3)
    expect(picture.locator(".word")).to_have_count(0)  # KOT does not spell these three, so nobody has to learn it
    expect(picture.locator(".f").nth(2).locator(".fg")).to_have_count(2)  # two doors, because the point is that there is a second one
    assert len(asked) == 1 and "KEEP IT IN THE HEAD" in asked[0] and "They marked these words" in asked[0] and "FIGURES: " in asked[0]
    page.get_by_role("button", name="Zakryj nazwy").click()
    expect(picture.locator(".n").first).to_be_hidden()
    for i in range(3):
        picture.locator(".m").nth(i).click()
    expect(page.locator("#tkTurns .kt-walk")).to_contain_text("Masz wszystkie.")
    assert len(asked) == 1 and page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_a_pasted_list_is_no_code_and_can_be_remembered_at_once(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=CFG)
    asked = told(page)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("Typowe przypadki brzegowe:\npusta lista, null, pusty string;\njeden element;\nduplikaty.")
    expect(page.locator("#nwKind")).not_to_contain_text("Kod")
    page.locator("#nwKeep").click()
    expect(page.locator("#tkTurns .kt-memo")).to_be_visible()
    assert "exactly 3 items" in asked[0]
    expect(page.locator("#tkTitle")).to_have_text("Typowe przypadki brzegowe")
    expect(page.locator("#tkTurns .tk-said.parts > b")).to_have_text("Typowe przypadki brzegowe:")  # one headline, and not a headline of eight lines


def test_several_things_are_marked_and_explained_together(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    steps = shot.locator(".sx-say ol li")
    expect(shot.locator(".sx-pic figcaption")).to_be_visible()
    shot.get_by_role("button", name="Zaznacz").click()
    steps.nth(0).click()
    steps.nth(2).click()
    marks = shot.locator(".sx-marks")
    expect(marks.locator(".sx-tab")).to_have_count(4)  # the two things, and what can be done with them
    expect(marks).to_be_in_viewport()
    page.keyboard.press("Escape")  # leaves marking, and not the answer
    expect(marks).to_be_hidden()
    expect(shot.locator("h3")).to_be_visible()
    steps.nth(0).click(modifiers=["Control"])  # the same without the button
    shot.locator("h3").click()
    shot.locator(".sx-ask textarea").fill("dlaczego?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator(".sx-say")).to_contain_text("odpowiedź nie doszła")
    assert len(asked) == 2 and "dlaczego? (chodzi o: «sklep" in asked[1] and "» · «Bramka pamięta numer" in asked[1] and "they marked on their screen" in asked[1]


@pytest.mark.parametrize("how, drawn", [("auto", 1), ("text", 0), ("tools", 0)])
def test_the_form_of_a_short_answer_can_be_chosen(apps, visit, how, drawn):
    page = talk(apps, visit, cfg={"answer": how})
    asked, sketches = told(page), told(page, sketches=True)
    shot = explain(page)
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    if how == "tools":
        expect(shot.locator(".kt-path, .sx-tool").first).to_contain_text("Tu powtórka się zatrzymuje.")
        shot.locator('.sx-tab[data-k="example"]').click()  # it has come with the first answer
        expect(shot.locator(".kt-io")).to_contain_text("numer już znany")
    else:
        expect(shot.locator(".sx-say ol li")).to_have_count(3)
    expect(shot.locator(".sx-pic svg")).to_have_count(drawn)
    page.wait_for_timeout(300)
    assert len(asked) == 1 and len(sketches) == drawn


def test_pictures_that_come_by_themselves_can_be_switched_off(apps, visit):
    page = talk(apps, visit)
    page.locator("#setsB").click()
    part(page, "Krótkie odpowiedzi")
    page.locator("#setsView").get_by_role("switch", name="Rysunki na temat").click()
    page.go_back()
    sketches = told(page, sketches=True)
    shot = explain(page)
    expect(shot.locator(".sx-say ol li")).to_have_count(3)
    page.wait_for_timeout(300)
    assert not sketches
    shot.get_by_role("button", name="Pokaż", exact=True).click()  # whoever asks for a picture gets it all the same
    expect(shot.locator(".sx-pic svg")).to_be_visible()
    assert len(sketches) == 1


def test_the_model_chooses_something_to_try_over_a_picture(apps, visit):
    page = talk(apps, visit)
    asked, sketches = told(page), told(page, sketches=True)
    page.locator("#tkQ").fill("chcę to wypróbować na numerze 1042")
    page.locator("#tkQ").press("Enter")
    shot = page.locator("#tkTurns .sx").last
    expect(shot.locator(".kt-io")).to_contain_text("numer już znany")
    assert '- "io":' in asked[0] and asked[1].startswith("TOOL") and "refund dostaje 1042 dwa razy" in asked[1] and not sketches
    page.wait_for_timeout(500)
    page.reload()
    page.locator("#tkTurns .sx-fold").click()  # it waits folded, with what it had
    expect(page.locator("#tkTurns .sx .kt-io")).to_contain_text("numer już znany")


def test_an_order_for_every_time_is_kept_and_can_be_taken_back(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.locator("#tkQ").fill("od teraz zawsze dawaj przykłady w Pythonie")
    page.locator("#tkQ").press("Enter")
    expect(page.locator("#toast")).to_contain_text("od teraz tak tłumaczę")
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator(".sx-say pre")).to_be_visible()
    shot.locator(".sx-ask textarea").fill("a po restarcie?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator("h3")).to_contain_text("Nowa odpowiedź: a po restarcie")  # not the picture of the first answer again
    assert "always want" in asked[1] and "od teraz zawsze dawaj przykłady w Pythonie." in asked[1]
    page.locator("#toast").get_by_role("button", name="Cofnij").click()
    shot.locator(".sx-ask textarea").fill("a dwa serwery?")
    shot.locator(".sx-ask textarea").press("Enter")
    page.wait_for_timeout(300)
    assert len(asked) == 3 and "always want" not in asked[2]


@pytest.mark.parametrize("on, long", [(True, True), (True, False), (False, True)])
def test_when_the_agent_finishes_the_point_is_there_only_for_who_wants_it(apps, visit, on, long):
    """Somebody watches the agent work. With the switch on, a longer reply comes with its point and no click; a reply of two sentences needs none."""
    chat, lines = f"0d5e0000-0000-4000-8000-00000000a{on:d}{long:d}1", []
    question = f"Sprawdź zwroty na żywo, próba {on:d}{long:d}"  # each time its own: the list may still show the conversation of the last time, whose file is gone

    def says(role, text, **more):
        n = len(lines)
        lines.append({"type": role, "uuid": f"{chat[:-4]}{n:04d}", "parentUuid": lines[-1]["uuid"] if lines else None, "sessionId": chat, "cwd": str(apps.shop), "isSidechain": False,
                      "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), "message": {"role": role, "content": text if role == "user" else [{"type": "text", "text": text}], **more}})
        path.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in lines), encoding="utf-8")

    path = next(apps.projects.rglob("*.jsonl")).with_name(chat + ".jsonl")
    try:
        says("user", question)
        page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "selfShot": on})})
        asked = told(page)
        page.locator("#tkList .tk-row").filter(has_text=question).first.click()
        expect(page.locator("#tkTurns")).to_contain_text(question)
        page.wait_for_timeout(300)
        says("assistant", "Sprawdziłem. " + "Numer zwrotu trafia do zbioru, zanim pójdzie do banku. " * (12 if long else 1) + "Bramka drugi raz go nie wyśle.", id="msg_live", model="invented", stop_reason="end_turn")
        expect(page.locator("#tkTurns")).to_contain_text("drugi raz go nie wyśle", timeout=15000)
        if on and long:
            expect(page.locator("#tkTurns .sx h3")).to_be_visible()
            assert len(asked) == 1
        else:
            page.wait_for_timeout(700)
            assert asked == []
    finally:
        path.unlink(missing_ok=True)


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_every_tool_is_drawn_and_none_is_wider_than_its_place(apps, visit, wide, high):
    page = visit(apps.lector + "/", wide, high, storage=CFG)
    for name in ("press", "prints", "aim", "kit"):  # the built page gives none of its names away; its rules for how a tool looks are what is tried here
        page.add_script_tag(path=str(ROOT / "archlens" / "archlens" / "web" / f"{name}.js"))
    bad = page.evaluate("""cases => { const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;overflow:auto;z-index:99;background:var(--bg)'; document.body.append(box); const bad = [];
        for (const c of cases) { const s = document.createElement('section'), b = document.createElement('div'); s.className = 'sx'; b.className = 'sx-body'; s.append(b); box.append(s);
          const x = Kit.clean(JSON.parse(JSON.stringify(Kit.clean(c)))); if (!x || !Kit.draw(b, x, { lang: 'pl', copy() {} })) { bad.push([c.tool, 'nothing']); continue; }
          if (s.offsetHeight < 60) bad.push([c.tool, 'empty']); if (b.scrollWidth > s.clientWidth + 1) bad.push([c.tool, b.scrollWidth, s.clientWidth]);
          const on = s.querySelector('.kt-on'); if (on) for (let i = 0; i < 4; i++) on.click(); s.querySelectorAll('.kt button').forEach(e => e.isConnected && e.click()); }
        return bad; }""", CASES)
    assert bad == []


@pytest.mark.parametrize("wide", [400, 330])
def test_every_tool_keeps_inside_its_frame_beside_the_map_too(apps, visit, wide):
    """archlens has rules of its own, and none of them may reach into a tool: a row of buttons once stuck out of its frame."""
    page = visit(apps.archlens + "/", 1440, 900)
    page.wait_for_function("typeof Kit === 'object' && window.Archlens && Archlens.model")
    bad = page.evaluate("""([cases, wide]) => { const box = document.createElement('div'); box.style.cssText = `position:fixed;inset:0 auto 0 0;width:${wide}px;overflow:auto;z-index:99;background:var(--bg)`; document.body.append(box); const bad = [];
        for (const c of cases) { const s = document.createElement('section'), b = document.createElement('div'); s.className = 'sx'; b.className = 'sx-body'; s.append(b); box.append(s);
          const x = Kit.clean(JSON.parse(JSON.stringify(c))); if (!x || !Kit.draw(b, x, { lang: 'pl', copy() {} })) { bad.push([c.tool, 'nothing']); continue; }
          if (b.scrollWidth > s.clientWidth + 1) bad.push([c.tool, 'wide', b.scrollWidth]);
          for (const e of s.querySelectorAll('.kt button')) { const r = e.getBoundingClientRect(); for (let p = e.parentElement; p && p !== s; p = p.parentElement) { const q = p.getBoundingClientRect(); if (r.height && getComputedStyle(p).overflow === 'visible' && r.bottom > q.bottom + 3) { bad.push([c.tool, p.className, Math.round(r.bottom - q.bottom)]); break; } } } }
        return bad; }""", [CASES, wide])
    assert bad == []


# ---------- archlens ----------
def the_map(apps, visit, wide=1440, high=900):
    page = visit(apps.archlens + "/", wide, high)
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    return page


def test_a_short_answer_knows_the_code_around_the_picked_place(apps, visit):
    """Who calls it and what stands there, or that nobody does. From a signature alone the answers had to guess."""
    page = the_map(apps, visit)
    asked = told(page, "/api/shot")
    for name, shown in (("PaymentGateway", "OrderService.refund, lines"), ("OrderService", "no code in it calls or uses OrderService")):
        page.evaluate("n => Archlens.select([...Archlens.model.types].find(t => t.name === n).id)", name)
        page.locator("#inspector").get_by_role("button", name="Wytłumacz", exact=True).first.click()
        expect(page.locator("#say h3")).to_be_visible()
        assert "have picked " + name in asked[-1] and shown in asked[-1]
    assert "self.gateway.refund(" in asked[0]


def test_a_picked_type_is_explained_beside_the_map(apps, visit):
    page = the_map(apps, visit)
    asked = told(page, "/api/shot")
    page.evaluate("Archlens.select([...Archlens.model.types].find(t => t.name === 'OrderService').id)")
    page.locator("#inspector").get_by_role("button", name="Wytłumacz", exact=True).first.click()
    say = page.locator("#say")
    expect(say.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    assert len(asked) == 1 and "have picked OrderService" in asked[0] and "class OrderService" in asked[0] and "There is no conversation with an agent here" in asked[0]
    expect(page.locator("#inspector h2")).to_have_text("OrderService")  # the details stay below
    say.locator("[data-place]", has_text="PaymentGateway").click()  # a name in the answer is a way to its place
    expect(page.locator("#inspector h2")).to_have_text("PaymentGateway")
    expect(say.locator("h3")).to_be_visible()
    page.keyboard.press("Escape")
    expect(say).to_be_hidden()
    page.evaluate("Archlens.select([...Archlens.model.types].find(t => t.name === 'OrderService').id)")
    page.keyboard.press("e")
    expect(say.locator("h3")).to_be_visible()
    assert len(asked) == 1  # the same place, the same code: the answer that is already there


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_the_whole_change_is_one_click_and_a_question_is_answered_here(apps, visit, wide, high):
    page = the_map(apps, visit, wide, high)
    asked = told(page, "/api/shot")
    page.locator("#askSend").click()
    say = page.locator("#say")
    expect(say).to_contain_text("Cała zmiana")
    expect(say.locator(".sx-say ol li")).to_have_count(3)
    assert "<looking_at> is the whole change" in asked[0] and "self.done.add" in asked[0]
    say.locator("textarea").fill("dlaczego zwrot szedł dwa razy?")
    say.locator("textarea").press("Enter")
    expect(say.locator(".sx-say")).to_contain_text("odpowiedź nie doszła")
    assert "THE REASON" in asked[1] and page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_marking_and_remembering_work_beside_the_map_too(apps, visit):
    page = the_map(apps, visit)
    asked = told(page, "/api/shot")
    page.locator("#askSend").click()
    say = page.locator("#say")
    expect(say.locator(".sx-pic figcaption")).to_be_visible()
    say.get_by_role("button", name="Zaznacz").click()
    say.locator(".sx-say ol li").nth(0).click()
    say.locator(".sx-say ol li").nth(1).click()
    say.locator(".sx-marks").get_by_role("button", name="Zapamiętaj").click()
    expect(say.locator(".kt-memo svg image").first).to_be_attached()  # the same engravings as in Lector
    expect(say.locator(".kt-memo .m")).to_have_count(3)
    assert "KEEP IT IN THE HEAD" in asked[1] and "Zapamiętaj (chodzi o: «sklep" in asked[1]


def test_who_wants_the_whole_matter_gets_a_drawing_on_the_map(apps, visit):
    page = the_map(apps, visit)
    drawn = []
    page.route("**/api/draw", lambda route: (drawn.append(route.request.post_data_json), route.fulfill(body='{"error": "stop"}\n')))
    page.locator("#askQ").fill("wytłumacz dokładnie, od podstaw, jak idzie zwrot")
    page.locator("#askQ").press("Control+Enter")
    expect(page.locator("#toast")).to_be_visible()
    page.locator("#askSend").click()
    page.locator("#say").get_by_role("button", name="Narysuj na mapie").click()
    expect(page.locator("#say")).to_be_hidden()
    assert len(drawn) == 2


def test_a_failed_answer_says_why_and_can_be_asked_for_again(apps, visit):
    page = the_map(apps, visit)
    answers = ['{"error": "Usage limit reached. It starts again 3pm."}\n', '{"text": "{\\"h\\":\\"Drugi raz się udało.\\"}"}\n{"done": true}\n']
    page.route("**/api/shot", lambda route: route.fulfill(body=answers.pop(0)))
    page.locator("#askSend").click()
    say = page.locator("#say")
    expect(say).to_contain_text("Plan doszedł do limitu. Ruszy znowu: 3pm.")
    say.get_by_role("button", name="Spróbuj jeszcze raz").click()
    expect(say.locator("h3")).to_have_text("Drugi raz się udało.")


def test_show_me_can_be_drawn_from_nothing_and_the_model_sees_it_before_the_person_does(apps, visit):
    """Chosen in the settings. The first drawing has faults that can be measured; they go back with a photograph, and what stands at the end has none."""
    page = talk(apps, visit, freehand=True)
    sent = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and not r.post_data_json["prompt"].startswith("MARKS") and sent.append(r.post_data_json))
    shot = explain(page)
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    expect(shot.locator(".sx-pic figcaption")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    sent.clear()
    shot.get_by_role("button", name="Pokaż", exact=True).click()
    expect(shot.locator("h3")).to_have_text("Druga prośba o zwrot 1042 odbija się od zapisanego numeru.")
    expect(shot.locator(".sx-wait")).to_have_count(0)
    first, second = sent
    assert first["free"] and first["tier"] == "best" and "pictures" not in first and "Dlaczego zwrot" in first["prompt"]
    assert len(second["pictures"]) == 1 and second["pictures"][0].startswith("/9j/") and len(second["pictures"][0]) > 5000
    assert '"bank nic nie dostaje" is cut off by the edge' in second["prompt"] and 'there is no engraving "zeppelin"' in second["prompt"]
    picture = shot.locator(".sx-pic svg")
    assert picture.locator("g[data-fig=printer] image").count() and not picture.locator("g[data-fig=zeppelin], script").count() and page.title() != "x"
    assert picture.locator("text", has_text="bank nic nie dostaje").get_attribute("x") == "700"  # it was moved into the picture
    # another way is another idea, and it knows the one that they have seen
    shot.get_by_role("button", name="Inaczej").click()
    expect(shot.locator(".sx-wait")).to_have_count(0)
    assert "THEY HAVE SEEN THESE ALREADY" in sent[2]["prompt"] and "hits a written number" in sent[2]["prompt"]


def test_show_me_stays_as_it_was_for_who_has_chosen_nothing(apps, visit):
    page = talk(apps, visit)
    drawn = told(page, sketches=True)
    shot = explain(page)
    expect(shot.locator(".sx-pic figcaption")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    shot.get_by_role("button", name="Pokaż", exact=True).click()
    expect(shot.locator("h3")).to_have_text("Numer 1042 zatrzymuje drugą prośbę.")
    assert len(drawn) == 2 and not any("THERE IS NO LIST" in x for x in drawn) and "viewBox=\"0 0 760 H\"" in drawn[1]


def test_the_model_marks_its_pictures_by_itself_and_learns_from_them(apps, visit):
    """Nobody presses anything. After a few pictures there are rules; they go with the next drawing, stand in the settings, and can be forgotten."""
    page = talk(apps, visit, freehand=True)
    marks = lambda: page.evaluate("fetch('api/marks').then(r => r.json()).then(r => r.marks)")  # noqa: E731

    def until(there):
        for _ in range(60):
            if there(marks()):
                return
            page.wait_for_timeout(200)
        raise AssertionError(marks())

    page.evaluate("fetch('api/marks', { method: 'POST', body: JSON.stringify({ forget: true }) })")
    old = {"at": 5, "by": 0, "shows": 3, "quick": 4, "true": 4, "looks": 3, "idea": "An old idea.", "good": "scale", "bad": "small", "faults": []}
    for n in range(3):
        page.evaluate("row => fetch('api/marks', { method: 'POST', body: JSON.stringify({ row }) })", {**old, "id": f"p{n}"})
    sent = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and sent.append(r.post_data_json))
    shot = explain(page)
    expect(shot.locator("h3")).to_have_text("Bramka pamięta numer, więc drugi zwrot nie wychodzi.")
    shot.get_by_role("button", name="Pokaż", exact=True).click()
    until(lambda now: now["rules"])
    now = marks()
    judged = next(x for x in sent if x["prompt"].startswith("MARKS"))
    assert len(judged["pictures"]) == 1 and "You have not drawn it" in judged["prompt"]
    row = now["rows"][-1]
    assert (row["shows"], row["quick"], row["by"]) == (4, 3, 0) and row["idea"].startswith("The second request") and len(row["faults"]) == 1
    assert [r["rule"] for r in now["rules"]] == ["Draw what stops the thing as the largest shape."]  # the other one came from a single picture
    sent.clear()
    shot.get_by_role("button", name="Inaczej").click()
    until(lambda now: len(now["rows"]) == 5)
    assert "WHAT EARLIER PICTURES HAVE TAUGHT" in sent[0]["prompt"] and "- Draw what stops the thing as the largest shape." in sent[0]["prompt"]
    assert marks()["rows"][-1]["by"] == now["at"]
    page.locator("#setsB").click()
    part(page, "Krótkie odpowiedzi")
    expect(page.locator("#stLearned li")).to_have_text(["To, co zatrzymuje, rysuj największe."])
    page.get_by_role("button", name="Zapomnij to").click()
    expect(page.locator("#stLearned")).to_have_count(0)
    assert marks()["rows"] == []
