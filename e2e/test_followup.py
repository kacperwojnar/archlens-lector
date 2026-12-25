"""What somebody asks next. It may be one word or half a page, it may leave the last question behind, and it always gets an answer of its own.
And every answer can be found again among the trees."""
import json

import pytest
from playwright.sync_api import expect

from test_shot import explain, talk, told

LONG = ("Mam taki problem: zwrot idzie dwa razy, czasem leci błąd z sieci i sklep pyta jeszcze raz. Gdzie w takim razie mam trzymać numer, żeby przetrwał restart, "
        "i co się stanie, jak dwa serwery dostaną to samo żądanie naraz? Nie chcę na razie zmieniać bazy, bo robi to inny zespół, więc powiedz też, czy da się to zrobić bez nich. "
        "I jeszcze jedno: co z numerami, które zostaną po błędzie w połowie, kto je potem sprząta i skąd ma wiedzieć, że może?")


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_long_question_fits_the_field_and_each_part_of_it_is_answered(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    asked = told(page)
    shot = explain(page)
    field = shot.locator(".sx-ask textarea")
    expect(shot.locator(".sx-pic figcaption")).to_be_visible()
    small = field.bounding_box()["height"]
    field.fill(LONG)
    box = field.evaluate("f => ({h: f.offsetHeight, all: f.scrollHeight <= f.clientHeight + 1, wide: f.scrollWidth <= f.clientWidth, most: innerHeight * .4 + 1})")
    assert box["h"] > small * 2 and box["wide"] and box["h"] <= max(111, box["most"]) and (box["all"] or box["h"] > box["most"] - 3), box
    field.press("Shift+Enter")  # a new line, and nothing is sent
    assert field.input_value().endswith("\n") and len(asked) == 1
    field.press("Enter")
    expect(shot.locator(".sx-say .sx-part")).to_have_count(3)
    expect(shot.locator(".sx-say")).to_contain_text("baza przyjmie tylko pierwszy zapis")
    expect(shot.locator(".sx-say td")).to_have_count(2)  # a small table, and nothing of it in raw signs
    assert "|" not in shot.locator(".sx-say").inner_text() and "**" not in shot.locator(".sx-say").inner_text()
    assert LONG in asked[1] and asked[1].index("<already_shown>") < asked[1].index("THE QUESTION\n<question>")  # whole, and the last thing that is read
    assert field.input_value() == "" and field.bounding_box()["height"] <= small + 1
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_who_asks_on_while_the_answer_is_being_written_loses_nothing(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    page.locator("#tkQ").fill("powoli: co się stało ze zwrotem")
    page.locator("#tkQ").press("Enter")
    shot = page.locator("#tkTurns .sx")
    expect(shot.locator("h3")).to_contain_text("Bramka pamięta numer")  # its beginning is there and the rest is on its way
    assert len(asked) == 1
    shot.locator(".sx-ask textarea").fill("a dwa serwery?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator("h3")).to_contain_text("Nowa odpowiedź: a dwa serwery")
    assert "Bramka pamięta numer" in asked[1].split("<already_shown>\n")[1].split("</already_shown>")[0]  # it knows what they have read
    page.wait_for_timeout(1500)
    expect(shot.locator("h3")).to_contain_text("Nowa odpowiedź: a dwa serwery")  # the first one is done by now and does not push itself in front
    shot.get_by_role("button", name="Sedno").click()
    expect(shot.locator(".sx-say")).to_contain_text("Zdecyduj")


def test_a_button_pressed_while_the_answer_is_being_written_is_about_that_answer(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    tabs, text = shot.locator(".sx-tabs"), shot.locator("h3")
    expect(shot.locator(".sx-pic figcaption")).to_be_visible()
    shot.locator(".sx-ask textarea").fill("pomału: kto czyści stare numery")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(text).to_contain_text("kto czyści stare")  # its beginning is there and the rest is on its way
    before = len(asked)
    tabs.get_by_role("button", name="Prościej").click()
    expect(text).to_contain_text("Kto raz oddał")
    assert len(asked) == before + 1
    assert '[on their screen now] "pomału: kto czyści stare numery"' in asked[-1].split("<already_shown>\n")[1]
    here = tabs.get_by_role("button", name="pomału: kto czyści")
    expect(here).to_have_class("sx-tab made of")  # it was finished meanwhile and nothing of it is lost
    here.click()
    expect(text).to_contain_text("kto czyści stare")


def test_the_first_answer_said_again_is_not_an_answer(apps, visit):
    """The stand-in repeats its first answer to a new question. Nobody gets to see that: it is told what was read already, and asked once more."""
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    first = shot.locator("h3").inner_text()
    shot.locator(".sx-ask textarea").fill("papuga: a po restarcie?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator("h3")).to_contain_text("Nowa odpowiedź")
    assert shot.locator("h3").inner_text() != first and len(asked) == 3 and "They have read that already" in asked[2]


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_what_was_asked_in_place_grows_on_the_tree(apps, visit, wide, high):
    page = talk(apps, visit, wide, high)
    expect(page.locator("#tkTreeB")).to_be_hidden()  # nothing was explained yet
    shot = explain(page)
    expect(shot.locator("h3")).to_be_visible()
    for q in ("a co jeśli bank nie odpowie", "kto czyści stare numery"):
        shot.locator(".sx-ask textarea").fill(q)
        shot.locator(".sx-ask textarea").press("Enter")
        expect(shot.locator("h3")).to_contain_text(q[:18])
    page.evaluate("setView('trees')")
    poster = page.locator("#treesView .poster", has_text="Dlaczego zwrot")
    expect(poster).to_contain_text("3 wyjaśnienia")
    page.locator("#trQ").fill("bank nie odpowie")  # found by what was asked, not only by the title of the conversation
    expect(poster).to_be_visible()
    poster.click()
    expect(page.locator("#woTree .mi-n")).not_to_have_count(0)
    page.locator("#woTree").get_by_role("button", name="Po wiadomościach").click()
    cards = page.locator("#woTree .tr-card")
    expect(cards).to_have_count(3)
    expect(page.locator("#woTree .tr-kids .tr-kids .tr-card")).to_have_count(2)  # what they went on to ask grows from the first answer
    second = cards.filter(has_text="a co jeśli bank nie odpowie")
    second.get_by_role("button", name="Do powrotu").click()
    second.locator(".tr-open").click()
    expect(page.locator("#wo")).to_be_hidden()
    expect(page.locator("#tkTurns .sx h3")).to_contain_text("a co jeśli bank")
    page.evaluate("setView('trees')")
    expect(poster).to_contain_text("1 do powrotu")
    page.reload()
    page.evaluate("setView('trees')")
    expect(poster).to_contain_text("3 wyjaśnienia")
    expect(poster).to_contain_text("1 do powrotu")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def test_the_map_of_everything_leads_to_the_very_answer(apps, visit):
    page = talk(apps, visit, trees="map")
    shot = explain(page)
    expect(shot.locator("h3")).to_be_visible()
    shot.locator(".sx-ask textarea").fill("kto czyści stare numery")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator("h3")).to_contain_text("kto czyści stare")
    page.evaluate("setView('trees')")
    cards = page.locator("#treesView .tr-all .mi-n")
    expect(cards).to_have_count(8)  # all of it, two projects and all five conversations
    page.locator("#treesView").get_by_role("button", name="Wyjaśnione").click()
    expect(cards).to_have_count(3)  # all of it, the project, the conversation
    expect(cards.last).to_contain_text("Dlaczego zwrot")
    cards.last.locator("[title$='kto czyści stare numery']").first.click()
    expect(page.locator("#tkTurns .sx h3")).to_contain_text("kto czyści stare")


def test_a_question_about_another_class_brings_the_code_of_that_class(apps, visit):
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    expect(shot.locator("h3")).to_be_visible()
    facts = lambda prompt: prompt.split("<code_facts>")[1].split("</code_facts>")[0]
    assert "class OrderStore" not in facts(asked[0])
    shot.locator(".sx-ask textarea").fill("a czym zajmuje się OrderStore?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator("h3")).to_contain_text("Nowa odpowiedź: a czym zajmuje się OrderStore")
    assert "class OrderStore" in facts(asked[1])  # looked up for this question, and not only for the first one
    assert "PaymentGateway" in facts(asked[1])  # what the last answer stood on is still there


def test_the_buttons_belong_to_the_question_that_is_on_the_screen(apps, visit):
    """"Simpler" under a later answer makes that one simpler. It used to be one button for all of them: it told the first answer again, or showed what was made for it."""
    page = talk(apps, visit)
    asked = told(page)
    shot = explain(page)
    tabs, text = shot.locator(".sx-tabs"), shot.locator("h3")
    expect(shot.locator(".sx-pic figcaption")).to_be_visible()
    tabs.get_by_role("button", name="Prościej").click()
    expect(text).to_contain_text("Kto raz oddał")
    shot.locator(".sx-ask textarea").fill("kto czyści stare numery")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(text).to_contain_text("kto czyści stare")
    before = len(asked)
    expect(tabs.get_by_role("button", name="Prościej")).to_have_attribute("aria-pressed", "false")
    tabs.get_by_role("button", name="Prościej").click()
    expect(text).to_contain_text("Kto raz oddał")
    assert len(asked) == before + 1  # asked anew, and not the one of the first answer
    said = asked[-1]
    shown = said.split("<already_shown>\n")[1].split("</already_shown>")[0]
    assert '"kto czyści stare numery", and the button is about this one, not about what they asked before it' in said
    assert "[on their screen now] \"kto czyści stare numery\"" in shown
    assert "self.done" not in shown  # the first answer is named and not told again
    here = tabs.get_by_role("button", name="kto czyści stare")
    expect(here).to_have_class("sx-tab made of")  # and one sees to which question it belongs
    shot.locator(".sx-ask textarea").fill("daj przykład")  # a few words that name nothing are about it too
    shot.locator(".sx-ask textarea").press("Enter")
    expect(text).to_contain_text("Zwrot 1042 przychodzi")
    assert "not about what they asked before it" in asked[-1] or '"kto czyści stare numery"' in asked[-1].split("<already_shown>\n")[1]
    here.click()
    expect(text).to_contain_text("kto czyści stare")
    tabs.get_by_role("button", name="Sedno").click()  # the first answer and what was made for it are still there
    expect(text).to_contain_text("Bramka pamięta numer")
    count = len(asked)
    tabs.get_by_role("button", name="Prościej").click()
    expect(text).to_contain_text("Kto raz oddał")
    page.wait_for_timeout(300)
    assert len(asked) == count


def test_a_long_exchange_keeps_its_first_answer(apps, visit):
    page = talk(apps, visit)
    few = page.evaluate("""() => { const c = [{key: 'point'}, {key: 'simple'}]; for (let i = 0; i < 12; i++) c.push({key: 'q:' + i}, {key: 'simple@q:' + i});
        const S = window.Shot || null; return S && S.few(c, 'simple@q:3', S.MOST).map(x => x.key); }""")
    if few is None:  # the page keeps its parts to itself: then as a person would, through the question field
        few = page.evaluate("async () => { const t = await (await fetch('/')).text(), a = t.indexOf('  function few('), b = t.indexOf('\\n  }', a) + 4, h = t.slice(t.indexOf('  const tabOf = '), a), k = t.slice(t.indexOf('  const TABS = ['), t.indexOf(\"'keep']\", t.indexOf('  const TABS = [')) + 7) + ', MOST = 18;';"
                            "const S = new Function(k + h + t.slice(a, b) + ';return {few, MOST}')(); const c = [{key: 'point'}, {key: 'simple'}]; for (let i = 0; i < 12; i++) c.push({key: 'q:' + i}, {key: 'simple@q:' + i}); return S.few(c, 'simple@q:3', S.MOST).map(x => x.key); }")
    assert len(few) == 18 and few[0] == "point" and "simple@q:3" in few and "q:3" in few and all(f"q:{i}" in few for i in range(12))
