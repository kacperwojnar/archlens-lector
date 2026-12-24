"""The big explanation, card by card: the sentences explain, on paper and under their headline, and a drawing hides nothing that is needed to read it."""
import json

import pytest
from playwright.sync_api import expect

from test_shot import talk

SAY = "Kolejka przekazuje wiadomość programowi, ale jeszcze jej nie kasuje. Czeka, aż program powie, że mail wyszedł. Jeżeli program padnie w połowie, potwierdzenie nie przyjdzie i kolejka odda tę samą wiadomość następnemu. Dlatego żaden mail nie ginie, ale czasem ten sam może wyjść dwa razy."
DECK = [
    {"kick": "Kolejka trzyma mail tak długo, aż program potwierdzi, że go wysłał."},
    {"title": "Kolejka maili", "gist": SAY, "came": [], "words": [], "offer": [], "links": [], "goal": "Maile nie giną.", "now": "Jest propozycja."},
    {"a": "how", "h": "Kolejka oddaje mail, aż ktoś go potwierdzi", "say": SAY, "q": "", "at": "", "block": "cycle", "exit": "", "items": [
        {"n": "czeka", "is": "Wiadomość leży w kolejce."}, {"n": "w pracy", "is": "Program próbuje ją wysłać."}, {"n": "wraca", "is": "Potwierdzenie nie przyszło na czas."}]},
    {"a": "core", "h": "Potwierdzenie zginęło po drodze", "say": SAY, "q": "", "at": "", "block": "talk", "who": ["kolejka", "program"], "items": [
        {"from": 0, "to": 1, "t": "wyślij mail 7", "k": "", "note": "Program bierze wiadomość."}, {"from": 1, "to": 0, "t": "wysłane", "k": "lost", "note": "Ta odpowiedź ginie w sieci."}, {"from": 0, "to": 1, "t": "wyślij mail 7", "k": "bad", "note": "Kolejka nic nie wie, więc prosi jeszcze raz."}]},
    {"a": "compare", "h": "Im ważniejszy mail, tym bardziej opłaca się kolejka", "say": SAY, "q": "", "at": "", "block": "quad", "x": ["nikt nie czeka", "klient czeka"], "y": ["może zginąć", "musi dojść"], "items": [
        {"n": "newsletter", "x": .1, "y": .2, "is": "Strata jednego listu nic nie zmienia."}, {"n": "faktura", "x": .4, "y": .9, "is": "Musi dojść, ale nie od razu."}, {"n": "zamówienie", "x": .9, "y": .8, "is": "Klient patrzy na stronę."}]},
    {"a": "when", "h": "Przy kilku mailach dziennie wystarczy tabela", "say": SAY, "q": "", "at": ""},
    {"rule": "Kasuj zadanie dopiero po potwierdzeniu.", "not": "", "next": ["Co z podwójnym mailem?"]}]


@pytest.mark.parametrize("wide, high", [(1440, 900), (1280, 720), (390, 844)])
def test_every_card_can_be_read_without_a_click(apps, visit, wide, high):
    page = talk(apps, visit, wide, high, cfg={"wide": "cards"})
    page.route("**/api/generate", lambda r: r.fulfill(status=200, content_type="text/plain; charset=utf-8", body="\n".join(json.dumps(x, ensure_ascii=False) for x in DECK) + "\n"))
    page.locator("#tkQ").fill("wytłumacz dokładnie jak działa kolejka")
    page.locator("#tkQ").press("Enter")
    stage = page.locator("#woStage .wo-sc").last
    expect(stage.locator("h1.kick")).to_contain_text("Kolejka trzyma mail")
    for card, seen in zip(DECK[2:6], (["Wiadomość leży w kolejce.", "Potwierdzenie nie przyszło na czas."], ["Program bierze wiadomość.", "Ta odpowiedź ginie w sieci."], ["newsletter: Strata jednego listu", "Klient patrzy na stronę."], [])):
        page.keyboard.press("ArrowRight")
        expect(stage.locator("h2")).to_have_text(card["h"])
        expect(stage.locator(".dk-say")).to_have_text(card["say"])  # none of it is cut
        for words in seen:
            expect(stage.locator(".dk-r")).to_contain_text(words)
        assert "[object" not in stage.inner_text()
        look = stage.evaluate("""l => { const h = l.querySelector('h2'), p = l.querySelector('.dk-say p'), a = h.getBoundingClientRect(), b = p.getBoundingClientRect(), r = l.querySelector('.dk-r>.bk'), q = l.querySelector('.dk-r'),
            paper = e => { while (e) { const c = getComputedStyle(e); if (c.backgroundImage !== 'none') return false; if (c.backgroundColor !== 'rgba(0, 0, 0, 0)') return true; e = e.parentElement; } return true; };
            return { under: b.top >= a.bottom, left: Math.abs(b.left - a.left - parseFloat(getComputedStyle(h).paddingLeft)) < 2, paper: paper(p), weight: +getComputedStyle(p).fontWeight, size: parseFloat(getComputedStyle(p).fontSize),
              cut: !!r && r.scrollHeight > r.clientHeight + 2 && getComputedStyle(r).overflowY !== 'visible' && getComputedStyle(r).overflowY !== 'auto', wide: !!q && q.scrollWidth > q.clientWidth + 1 }; }""")
        assert look["under"] and look["left"] and look["paper"] and look["weight"] <= 450 and look["size"] >= 16 and not look["cut"] and not look["wide"], (card["h"], look)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
