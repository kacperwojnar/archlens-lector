"""The map of thoughts, with invented thoughts: finding one, the way between two, a picture to keep."""
import os
import re
from pathlib import Path

import pytest
from playwright.sync_api import expect

THOUGHTS = """() => {
  document.body.insertAdjacentHTML('beforeend', '<div id="m" style="position:fixed;inset:0;z-index:999;background:var(--bg)"></div>');
  const n = (id, parent, title, kick, fig, stops = [], more = {}) => ({ id, parent, title, kick, fig, stops: stops.map(([t, f]) => ({ t, f })), ...more });
  const nodes = [
    n('r', null, 'Zwroty w sklepie', 'Pieniądze wracają raz, bo bramka pamięta numer.', 'coin'),
    n('a', 'r', 'Podwójny zwrot', 'Powtórka po błędzie sieci wygląda jak nowe żądanie.', 'domino', [['Kliknięcie', 'bell'], ['Powtórka', 'domino']], { via: 'co psuje' }),
    n('b', 'r', 'Kolejka wiadomości', 'Klient nie czeka na serwer pocztowy.', 'envelope', [['List', 'folder']]),
    n('c', 'a', 'Klucz idempotencji', 'Jeden numer mówi: to już było.', 'key', [['Klucz', 'key'], ['Księga', 'ledger']], { via: 'co pomaga' }),
    n('d', 'b', 'Potwierdzenie odbioru', 'List bez podpisu wraca do kolejki.', 'parcel'),
    n('e', 'c', 'Zapis przed wysłaniem', 'Kto zapisze później, ten po awarii nie pamięta.', 'ledger'),
    n('f', 'r', 'Kto może oddać pieniądze', 'Tylko kasjer z drugim podpisem.', 'gateway'),
  ];
  const node = id => nodes.find(x => x.id === id);
  window.opened = [];
  window.map = Mind.mount(document.getElementById('m'), { lang: () => 'pl', open: id => window.opened.push(id), connect: () => {}, speak: async () => false });
  window.map.set({ nodes, links: [{ a: 'c', b: 'd', how: 'numer, po którym widać powtórkę' }], on: 'r' });
}"""


@pytest.fixture
def mind(apps, visit):
    page = visit(apps.archlens + "/", width=1500, height=900, locale="pl-PL")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    page.evaluate(THOUGHTS)
    expect(page.locator("#m .mi-n")).to_have_count(7)
    return page


def test_a_word_finds_its_thought(mind):
    mind.locator("#m").press("/")
    mind.keyboard.type("ksiega")  # without the Polish mark
    expect(mind.locator(".mi-find b")).to_have_text("1 / 1")
    expect(mind.locator(".mi-n.on")).to_contain_text("Klucz idempotencji")
    expect(mind.locator(".mi-n.miss")).to_have_count(6)
    mind.keyboard.press("Escape")
    expect(mind.locator(".mi-n.miss")).to_have_count(0)


def test_the_way_between_two_thoughts_goes_along_the_thread_that_joins_them(mind):
    mind.evaluate("void map.trail('a', 'd')")
    cap = mind.locator(".mi-cap")
    expect(cap).to_contain_text("1 z 3")
    for word in ("Z tego wyrosło: co pomaga", "Łączy je: numer, po którym widać powtórkę"):
        mind.locator("#m").press("ArrowRight")
        expect(cap).to_contain_text(word)
    mind.locator("#m").press("ArrowRight")
    expect(cap.locator(".chain span")).to_have_text(["Podwójny zwrot", "Klucz idempotencji", "Potwierdzenie odbioru"])
    expect(mind.locator(".mi-n.miss")).to_have_count(4)
    mind.wait_for_timeout(500)
    under = mind.evaluate("[...document.querySelectorAll('#m .mi-n:not(.miss) .mi-card')].map(e => e.getBoundingClientRect().bottom - document.querySelector('#m .mi-cap').getBoundingClientRect().top)")
    assert len(under) == 3 and max(under) < 1  # the words lie under the way, not on it
    if os.environ.get("E2E_SHOTS"):
        mind.screenshot(path=os.path.join(os.environ["E2E_SHOTS"], "mind-way.png"))
    mind.keyboard.press("Escape")
    expect(mind.locator(".mi-n.miss")).to_have_count(0)


def test_the_map_is_saved_as_a_picture(mind, tmp_path):
    with mind.expect_download() as got:
        mind.get_by_role("button", name=re.compile("Zapisz jako obrazek")).click()
    assert got.value.suggested_filename == "zwroty-w-sklepie.png"
    got.value.save_as(tmp_path / "map.png")
    data = (tmp_path / "map.png").read_bytes()
    if os.environ.get("E2E_SHOTS"):
        Path(os.environ["E2E_SHOTS"], "mind-poster.png").write_bytes(data)
    assert data[:4] == b"\x89PNG" and len(data) > 100_000
