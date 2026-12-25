"""A broad question gets a show of what matters most: the answer in a sentence, the things that decide with when each of them pays, and a map of topics.
Every topic opens as the next show and leads back, and the page says whether it was looked up or remembered."""
import json
import re

import pytest
from playwright.sync_api import expect

BROAD = "Opowiedz mi o najlepszych sposobach na zwroty w obecnych czasach"


def opened(apps, visit, wide=1440, high=900, **more):
    page = visit(apps.lector + "/", wide, high, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "before": False, **more})})
    page.asked = []
    page.on("request", lambda r: r.url.endswith("/api/generate") and page.asked.append(r.post_data_json))
    return page


def typed(page, text=BROAD, button="#nwGo"):
    page.keyboard.press("n")
    page.locator("#nwIn").fill(text)
    page.locator(button).click()


def reading(page):
    expect(page.locator("#woCount")).to_have_text(re.compile(r"^\d+ z 4$"), timeout=20000)  # the cover, two things and the map
    expect(page.locator("#woSeg i")).to_have_count(0, timeout=20000)


@pytest.mark.parametrize("wide, high", [(1440, 900), (390, 844)])
def test_a_broad_question_gets_what_matters_most_and_a_map(apps, visit, wide, high):
    page = opened(apps, visit, wide, high)
    typed(page)
    stage = page.locator("#woStage")
    reading(page)
    first = page.asked[0]
    assert "WHAT YOU SHOW\n" in first["prompt"] and first["web"] is True and "LOOKING THINGS UP" in first["prompt"]
    expect(stage).to_contain_text("O zwrotach decyduje numer prośby.")
    expect(stage.locator(".dk-whom")).to_contain_text("Sprawdzone w sieci")
    page.keyboard.press("ArrowRight")
    when = stage.locator(".dg-when")
    expect(when.locator(".dg-yes")).to_contain_text("odpowiedź może zginąć")
    expect(when.locator(".dg-no")).to_contain_text("druga prośba niczego nie zmienia")
    source = stage.locator(".dg-src a")
    expect(source).to_have_text("Dokumentacja bramki")
    assert source.get_attribute("href") == "https://example.com/refunds"
    page.keyboard.press("ArrowRight")
    expect(when.locator(".dg-no")).to_contain_text("to skrypt na jeden raz")
    expect(stage.locator(".dg-src")).to_have_count(0)  # what is no address is no source
    page.keyboard.press("End")
    must, may = stage.locator(".dg-g.must .dg-t"), stage.locator(".dg-g.may .dg-t")
    expect(must).to_have_count(2)
    expect(may).to_have_count(1)
    expect(must.first).to_contain_text("Ponowisz prośbę bez strachu.")
    expect(must.first).to_contain_text("Bez niego pieniądze wyjdą dwa razy.")
    expect(must.first).to_contain_text("ok. 10 min")
    expect(must.first).to_contain_text("najpierw: HTTP")
    expect(must.nth(1)).to_contain_text("Twój projekt: sklep-api")
    expect(stage.locator(".dg-from li")).to_have_count(1)
    assert not page.evaluate("() => document.documentElement.scrollWidth > innerWidth + 1")


def test_every_topic_opens_as_the_next_show_and_leads_back(apps, visit):
    page = opened(apps, visit)
    typed(page)
    reading(page)
    stage = page.locator("#woStage")
    for topic in ("Klucz idempotencji", "Transakcja w bazie"):
        page.keyboard.press("End")
        stage.locator(".dg-t", has_text=topic).click()
        expect(page.locator("#woCount")).to_have_text("1 z 4", timeout=15000)
        reading(page)
        assert topic in page.asked[-1]["prompt"] and "WHAT YOU SHOW\n" in page.asked[-1]["prompt"]
    page.keyboard.press("End")
    expect(page.locator("#woStage .dg-t")).to_have_count(3)
    main = page.locator("#woPlace button").first
    expect(main).to_contain_text(re.compile("Opowiedz mi|Zwroty bez"))
    main.click()
    expect(page.locator("#woCount")).to_have_text("4 z 4")  # where it was left
    known = stage.locator(".dg-t", has_text="Klucz idempotencji")
    expect(known).to_have_class(re.compile("s-(on|ok)"))
    expect(stage.locator(".dg-t", has_text="Kolejka zwrotów")).to_have_class(re.compile("s-wait"))
    asked = len(page.asked)
    known.click()  # what is there opens again, and nothing is written twice
    expect(page.locator("#woPlace")).to_contain_text("Klucz idempotencji")
    page.wait_for_timeout(300)
    assert len(page.asked) == asked


def test_topics_that_wait_stand_on_the_mind_map_and_open_from_there(apps, visit):
    page = opened(apps, visit)
    typed(page)
    reading(page)
    page.get_by_role("button", name=re.compile("Mapa myśli")).first.click()
    waits = page.locator("#woTree").get_by_text("Kolejka zwrotów")
    expect(waits).to_be_visible()
    waits.click()
    expect(page.locator("#woCount")).to_have_text(re.compile("z 4$"), timeout=20000)
    assert "Kolejka zwrotów" in page.asked[-1]["prompt"] and "WHAT YOU SHOW\n" in page.asked[-1]["prompt"]


def test_without_the_web_it_says_that_it_speaks_from_memory(apps, visit):
    page = opened(apps, visit, web=False)
    typed(page)
    reading(page)
    assert not page.asked[0].get("web") and "You CANNOT look anything up" in page.asked[0]["prompt"]
    expect(page.locator("#woStage .dk-whom")).to_contain_text("Z pamięci modelu, bez szukania w sieci. Wiedza do: maj 2026")
    page.keyboard.press("End")
    expect(page.locator("#woStage .dg-from")).to_contain_text("Szukanie w sieci włączysz w Ustawieniach")
    expect(page.locator("#woStage .dg-from a")).to_have_count(0)  # what was not looked up has no sources


def test_a_narrow_topic_is_answered_as_before_and_can_be_dug_into(apps, visit):
    page = opened(apps, visit)
    page.keyboard.press("n")
    page.locator("#nwIn").fill("Czym jest klucz idempotencji?")
    expect(page.locator("#nwDig")).to_have_text("Zgłęb temat")
    page.locator("#nwGo").click()
    page.wait_for_timeout(1200)
    assert page.asked and all("WHAT YOU SHOW\n" not in a["prompt"] for a in page.asked)
    typed(page, "Klucz idempotencji", "#nwDig")
    reading(page)
    assert "WHAT YOU SHOW\n" in page.asked[-1]["prompt"]


def test_the_rest_told_another_way_keeps_the_map(apps, visit):
    page = opened(apps, visit)
    typed(page)
    reading(page)
    page.keyboard.press("ArrowRight")
    page.locator("#woStage, #wo").get_by_role("button", name=re.compile("Za proste")).first.click()
    page.get_by_role("menuitem", name=re.compile("Za proste")).or_(page.locator(".menu button", has_text="Za proste")).first.click()
    expect(page.locator("#woCount")).to_have_text(re.compile("z 5$"), timeout=20000)
    assert "ends with these two paragraphs" in page.asked[-1]["prompt"]
    page.keyboard.press("End")
    expect(page.locator("#woStage .dg-t")).to_have_count(3)


def test_only_a_question_about_a_whole_field_is_a_broad_one(apps, visit):
    page = opened(apps, visit)
    broad = ["Najlepsze praktyki PostgreSQL na produkcji", "Od czego zacząć inwestowanie?", "Co warto wiedzieć o śnie?", "Opowiedz mi o mechanice kwantowej", "Najważniejsze zmiany w prawie pracy teraz",
             "Jak zacząć biegać po czterdziestce?", "Przegląd frameworków frontendowych", "Tell me about vector databases", "What should I know about pensions?", "best practices for API design"]
    small = ["Czym jest idempotencja?", "Jak zacząć transakcję w psycopg?", "najlepszy sposób na sortowanie listy", "Opowiedz mi o różnicy między async a wątkami", "opowiedz mi o CAP w jednym zdaniu", "best way to sort a list in python", "indeksy w Postgresie", "Raft"]
    assert [q for q in broad if not page.evaluate("q => dgWide(q)", q)] == [] and [q for q in small if page.evaluate("q => dgWide(q)", q)] == []


def test_while_it_searches_the_page_says_what_for(apps, visit):
    page = opened(apps, visit)
    typed(page)
    expect(page.locator("#woStage")).to_contain_text("Szukam w sieci: nocne agenty cennik", timeout=8000)

