"""The fourth way of telling: a fractal. The whole is one sentence, it falls into a few parts, each part has the same shape again, and one goes in as far as one wants."""
import json

import pytest
from playwright.sync_api import expect
from conftest import in_order
from test_explain import settled, talk, told, trees
from test_modes import cfg, the_ways
from test_talks import shot
from test_ways import explain, remark, told_and_kept

HOW = "How to explain here: as a fractal."


def fractal(apps, visit, **more):
    page = talk(apps, visit, **{"tell": "fractal", **more})
    page.asked = told(page)
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)  # the whole, three parts of it and five parts inside those; the one that belongs to nothing is left out
    return page


def part(page, at):
    return page.locator(f".fr-in button[data-at='{at}']")


def inside(page):
    return page.locator(".fr-in button").evaluate_all("all => all.map(b => b.dataset.at)")


def chamber(page, at):
    """Clicks a part in the shell itself: at a place inside it that nothing covers."""
    where = page.evaluate("""at => {
        const room = document.querySelector(`.fr-room[data-at="${at}"]`), box = room.getBoundingClientRect()
        for (let y = box.top + 4; y < box.bottom; y += 6) for (let x = box.left + 4; x < box.right; x += 6) if (document.elementFromPoint(x, y) === room) return [x, y]
        return null }""", at)
    assert where, at
    page.mouse.click(*where)


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
def test_one_goes_in_and_out_and_every_size_has_the_same_shape(apps, visit, width, high):
    page = fractal(apps, visit, width=width, high=high)
    stage, shell = page.locator("#woStage"), page.locator(".fr-shell")
    expect(stage.locator("h1")).to_contain_text("bramka nie poznawała żądania")
    expect(stage).to_contain_text("Najpierw pytanie, czy to już było, dopiero potem działanie.")
    expect(stage).to_contain_text("Sprawdź, czy numery przetrwają restart.")
    assert inside(page) == ["1", "2", "3"]
    expect(shell.locator(".fr-room")).to_have_count(3)
    shot(page, f"fractal-{width}")
    part(page, "2").click()
    expect(stage.locator("h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")
    expect(stage).to_contain_text("Bramka pyta swoją pamięć, zanim zapyta bank.")
    expect(shell).to_have_attribute("data-open", "2")
    assert inside(page) == ["2.1", "2.2", "2.3"]
    page.wait_for_timeout(300)
    shot(page, f"fractal-in-{width}")
    chamber(page, "2.3")  # the shell leads inwards too
    expect(stage.locator("h2")).to_have_text("Po restarcie zbiór jest pusty")
    expect(shell).to_have_attribute("data-open", "2")  # there is nothing inside, so its neighbours stay in sight
    expect(shell.locator(".fr-name.on")).to_contain_text("2.3")
    trail = stage.get_by_role("navigation", name="Droga z zewnątrz do środka")
    expect(trail.locator("[aria-current=step]")).to_have_text("2.3 Restart")
    trail.get_by_role("button", name="2 Pamięć bramki").click()
    expect(stage.locator("h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")
    trail.get_by_role("button", name="Całość").click()
    expect(stage.locator("h1")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    names = page.evaluate("""[...document.querySelectorAll('.fr-name')].map(x => { const a = x.getBoundingClientRect(); return [a.left, a.top, a.right, a.bottom] })""")
    assert len(names) == 3
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            assert a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1], (a, b)


def test_the_whorl_outside_leads_back_out(apps, visit):
    page = fractal(apps, visit)
    chamber(page, "1")
    expect(page.locator("#woStage h2")).to_have_text("Sklep prosi o ten sam zwrot drugi raz")
    assert inside(page) == ["1.1", "1.2"]
    box = page.locator(".fr-shell").bounding_box()
    page.mouse.click(box["x"] + box["width"] - 8, box["y"] + 8)
    expect(page.locator("#woStage h1")).to_contain_text("bramka nie poznawała żądania")


def test_the_arrows_walk_through_it(apps, visit):
    page = fractal(apps, visit)
    said = page.locator("#woStage h2")
    page.keyboard.press("ArrowRight")
    expect(said).to_have_text("Sklep prosi o ten sam zwrot drugi raz")
    page.keyboard.press("ArrowRight")  # what lies inside comes before the next one
    expect(said).to_have_text("Odpowiedź banku ginie w drodze")
    page.keyboard.press("ArrowUp")
    expect(said).to_have_text("Sklep prosi o ten sam zwrot drugi raz")
    page.keyboard.press("ArrowDown")
    expect(said).to_have_text("Odpowiedź banku ginie w drodze")
    for key in ("ArrowUp", "ArrowUp"):
        page.keyboard.press(key)
    expect(page.locator("#woStage h1")).to_be_visible()


def test_the_shell_turns_and_comes_to_rest(apps, visit):
    page = visit(apps.lector, 1440, 900, reduced_motion="no-preference", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "tell": "fractal"})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)
    shell = page.locator(".fr-shell")
    expect(shell).to_have_attribute("data-rests", "true")
    still = shell.locator(".fr-walls").inner_html()
    seen = page.evaluate("""() => new Promise(done => { const all = new Set(); document.querySelector('.fr-in button[data-at="2"]').click()
        const look = () => { const s = document.querySelector('.fr-shell'); all.add(s.querySelector('.fr-walls').innerHTML); if (all.size > 3 && s.dataset.rests === 'true') done(all.size); else requestAnimationFrame(look) }
        requestAnimationFrame(look) })""")
    assert seen > 3
    page.locator(".fr-trail button").first.click()
    page.wait_for_timeout(120)
    part(page, "2").click()  # turned round on the way
    page.wait_for_timeout(120)
    page.locator(".fr-trail button").first.click()
    expect(shell).to_have_attribute("data-open", "")
    expect(shell).to_have_attribute("data-rests", "true")
    assert shell.locator(".fr-walls").inner_html() == still


def test_a_part_is_opened_further_when_somebody_goes_in(apps, visit):
    page = fractal(apps, visit)
    stage = page.locator("#woStage")
    part(page, "2").click()
    part(page, "2.2").click()
    stage.get_by_role("button", name="Wejdź głębiej").click()
    expect(part(page, "2.2.2")).to_be_visible()
    assert inside(page) == ["2.2.1", "2.2.2"]
    expect(page.locator(".fr-shell")).to_have_attribute("data-open", "2.2")
    expect(page.locator("#woSeg button")).to_have_count(11)
    page.locator(".fr-trail button").first.click()
    part(page, "3").click()
    stage.get_by_role("button", name="Wejdź głębiej").click()
    expect(stage).to_contain_text("Bank jest poza tą rozmową, więc nic więcej o nim nie wiadomo.")
    expect(stage.get_by_role("button", name="Wejdź głębiej")).to_have_count(0)
    settled(page)
    grown = [a["prompt"] for a in page.asked if "THEY GO INTO part" in a["prompt"]]
    assert len(grown) == 2 and in_order(grown[0], "EXPLAIN: message #6", HOW, "<<<DONE", "2.1 Pytanie", "DONE>>>", 'THEY GO INTO part 2.2, "Zapis"') == []
    asked = len(page.asked)
    page.reload()  # what was added stays
    page.locator(".tk-stamp").last.click()
    expect(page.locator("#woSeg button")).to_have_count(11)
    assert len(page.asked) == asked


def test_one_part_is_put_right_and_the_others_stay(apps, visit):
    page = fractal(apps, visit)
    part(page, "2").click()
    remark(page, "to za trudne, napisz to prościej")
    said, kept = told_and_kept(page, "ALL OF THIS IS WRITTEN ALREADY")
    assert len(said) == 1 and in_order(said[0][0], HOW, "<<<DONE", "They have stopped at part 2,", "<<<REMARK", "to za trudne, napisz to prościej") == []
    parts = {p["at"]: p["h"] for p in kept[0]["world"]["frac"]["parts"]}
    assert parts["2"] == "Poprawione: to za trudne, napisz to prościej" and parts["2.1"] == "`refund` szuka numeru w `self.done`" and len(parts) == 8
    assert len(kept[0]["was"]) == 1 and [n["t"] for n in kept[0]["notes"]] == ["to za trudne, napisz to prościej"]
    expect(page.locator("#woStage h2")).to_have_text("Poprawione: to za trudne, napisz to prościej")
    page.get_by_role("button", name="Poprzednia wersja").click()
    expect(page.locator("#woStage h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")


def test_what_the_model_is_told_and_what_is_kept(apps, visit):
    page = fractal(apps, visit)
    page.locator("#woNext").get_by_text("Co po restarcie?").click()  # a question about a fractal is answered as one
    page.wait_for_timeout(900)
    said, kept = told_and_kept(page, HOW)
    assert len(said) == 2 and in_order(said[0][0], "CONVERSATION>>>", "EXPLAIN: message #6", HOW, '{"kick"', '{"whole"', '{"next"') == []
    assert in_order(said[1][0], "<<<WHOLE", "THE PERSON ASKS: Co po restarcie?", "<<<READ", "2 Pamięć bramki: Bramka poznaje numer 1042", HOW) == []
    world = kept[0]["world"]
    assert world["kick"].startswith("Powtórka szła drugi raz") and world["frac"]["rule"].startswith("Najpierw pytanie")
    assert [p["at"] for p in world["frac"]["parts"]] == ["1", "1.1", "1.2", "2", "2.1", "2.2", "2.3", "3"]


def test_it_is_one_of_the_ways_and_lives_beside_the_others(apps, visit):
    page = talk(apps, visit, tell="world")
    page.asked = told(page)
    explain(page)
    stage = page.locator("#woStage")
    expect(page.locator("#woSeg button")).to_have_count(4)
    page.locator("#woFracB").click()
    expect(stage).to_contain_text("nikt jeszcze nie rozłożył na części")
    assert not [a for a in page.asked if HOW in a["prompt"]]  # it is made only when somebody asks for it
    stage.get_by_role("button", name="Rozłóż jak muszlę").click()
    expect(page.locator("#woSeg button")).to_have_count(9)
    page.locator("#woWorldB").click()
    expect(stage).to_contain_text("Garderoba przed premierą")
    page.locator("#woFracB").click()
    expect(part(page, "3")).to_be_visible()
    settled(page)
    nodes = [n for n in trees(page)[0]["nodes"].values() if n.get("world")]
    assert len(nodes) == 1 and len([a for a in page.asked if HOW in a["prompt"]]) == 1


def test_a_typed_topic_is_told_as_a_fractal_when_that_was_picked(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage=cfg(tell="aim"))
    asked = told(page)
    page.keyboard.press("n")
    ways = the_ways(page)
    ways.get_by_role("button", name="Fraktal").click()
    expect(ways).to_contain_text("Muszla")
    page.locator("#nwIn").fill("jak działa idempotencja")
    page.locator("#nwGo").click()
    expect(part(page, "2")).to_be_visible()
    assert HOW in asked[-1]["prompt"] and "jak działa idempotencja" in asked[-1]["prompt"]


def test_it_is_read_aloud_only_when_somebody_wants_it(apps, visit):
    page = fractal(apps, visit, rate=1.5)
    expect(page.locator("#woPlay")).to_have_attribute("aria-label", "Odtwórz")
    page.locator("#woPlay").click()
    expect(page.locator("#woStage [data-say] > .on")).to_have_count(1)
    expect(page.locator("#woStage h2")).to_have_text("Sklep prosi o ten sam zwrot drugi raz", timeout=30000)
    page.locator("#woPlay").click()
    expect(page.locator("#woPlay")).to_have_attribute("aria-label", "Odtwórz")


@pytest.mark.parametrize("name", ["porcelana", "grafit", "tusze", "current"])
def test_every_look_has_a_shell_that_can_be_read(apps, visit, name):
    page = visit(apps.lector, 1440, 900, storage={"lector.v1.look": json.dumps(name), "lector.v1.lookPicked": "true",
                                                "lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "tell": "fractal"})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)
    shot(page, f"fractal-{name}")
    read, low = page.evaluate("""() => { const c = document.createElement('canvas').getContext('2d'), rgb = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data] }
        const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
        const ground = e => { for (; e; e = e.parentElement) { const v = rgb(getComputedStyle(e).backgroundColor); if (v[3] > 250) return v } return [255, 255, 255, 255] }
        const all = [...document.querySelectorAll('.frac :is(h1,.wo-say,.fr-rule,.fr-rule i,.wo-todo,.fr-in b,.fr-in span,.fr-in i),.fr-name :is(i,b)')]
        return [all.length, all.map(e => { const a = lum(rgb(getComputedStyle(e).color)), b = lum(ground(e))
          return [e.className || e.tagName, e.textContent.slice(0, 20), Math.round((Math.max(a, b) + .05) / (Math.min(a, b) + .05) * 10) / 10] })
          .filter(x => x[2] < 4.5)] }""")
    assert read > 15 and low == []
