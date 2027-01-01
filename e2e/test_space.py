"""Everything of one conversation as one fractal, over the whole page: five ways to move through the same things. What counts: one always sees where one is, every
way leads in and out again, the words can be read, and the living spiral really moves and draws somebody in."""
import json

import pytest
from playwright.sync_api import expect
from test_explain import settled, talk, told
from test_read import topic
from test_talks import shot
from test_ways import explain

VIEWS = ["flow", "zoom", "golden", "fold", "shell"]
DOOR = {"flow": ".fl-d[data-at='{}'] .fl-b", "zoom": ".zm-p[data-at='{}'] > .zm-b", "golden": ".gd-q[data-at='{}']", "fold": ".fo-b[data-at='{}'] .fo-go", "shell": ".fr-in button[data-at='{}']"}
HERE = "#woStage .sp-now"


def space(apps, visit, view, **more):
    page = talk(apps, visit, **{"tell": "fractal", "space": view, **more})
    page.asked = told(page)
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)
    return page


def go(page, view, at):
    door = page.locator(DOOR[view].format(at))
    door.click(position={"x": 5, "y": 5}) if view == "zoom" else door.click()  # in the middle of a page lie the smaller ones


def calm(page):
    """The view is drawn, its words can be seen, and nothing moves any more."""
    page.wait_for_function("() => { const s = document.querySelector('#woStage'), read = s.querySelector('.sp-now'); return read?.checkVisibility({opacityProperty: true, visibilityProperty: true}) && !s.querySelector('[data-rests=false]') && s.getAnimations({subtree: true}).every(a => a.playState !== 'running') }")


def at(page):
    return page.locator("#woStage").get_attribute("data-at")


@pytest.mark.parametrize("width, high", [(1440, 900), (390, 844)])
@pytest.mark.parametrize("view", VIEWS)
def test_every_view_leads_in_and_out_and_can_be_read(apps, visit, view, width, high):
    page = space(apps, visit, view, width=width, high=high)
    here, box = page.locator(HERE), page.locator("#woStage").bounding_box()
    expect(here.locator("h2")).to_contain_text("bramka nie poznawała żądania")
    expect(here).to_contain_text("Najpierw pytanie, czy to już było, dopiero potem działanie.")
    expect(page.locator("#spTrail")).to_have_text("Cała rozmowa› Zwrot tylko raz")
    shot(page, f"space-{view}-{width}")
    go(page, view, "1.2")
    expect(here.locator("h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")
    assert at(page) == "1.2"
    calm(page)
    shot(page, f"space-{view}-in-{width}")
    go(page, view, "1.2.3")
    expect(here.locator("h2")).to_have_text("Po restarcie zbiór jest pusty")
    calm(page)
    fits = page.evaluate("""() => { const e = document.querySelector('#woStage .sp-now'), a = document.querySelector('#woStage').getBoundingClientRect(), b = e.getBoundingClientRect(), h = e.querySelector('h2').getBoundingClientRect()
        const small = [...document.querySelectorAll('#wo *')].filter(x => x.children.length === 0 && x.textContent.trim() && x.checkVisibility({opacityProperty: true, visibilityProperty: true}))
          .map(x => { let k = 1; for (let p = x; p && p.id !== 'woStage'; p = p.parentElement) { const m = new DOMMatrix(getComputedStyle(p).transform); k *= Math.hypot(m.a, m.b) } return [x.textContent.slice(0, 20), parseFloat(getComputedStyle(x).fontSize) * k] })
          .filter(x => x[1] < 11.9)
        return { inside: h.left >= a.left - 1 && h.right <= a.right + 1 && h.top >= a.top - 1 && h.bottom <= a.bottom + 1, wide: e.scrollWidth <= e.clientWidth + 1, page: document.documentElement.scrollWidth <= innerWidth, small } }""")
    assert fits == {"inside": True, "wide": True, "page": True, "small": []}
    assert page.locator("#woStage").bounding_box() == box  # the frame stands still while one moves in it
    page.locator("#spOut").click()
    expect(here.locator("h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")
    page.locator("#spTrail").get_by_role("button", name="Cała rozmowa").click()
    expect(here.locator("h1")).to_have_text("Zwrot ma iść raz.")
    expect(page.locator("#spOut")).to_be_disabled()


def test_the_view_is_chosen_above_and_kept_and_nobody_loses_their_place(apps, visit):
    page = space(apps, visit, "flow")
    page.keyboard.press("ArrowDown")
    said = page.locator(HERE).locator("h2")
    for view in VIEWS[1:]:
        page.locator(f"#sp_{view}").click()
        expect(page.locator(f"#sp_{view}")).to_have_attribute("aria-pressed", "true")
        expect(page.locator(DOOR[view].format("1.1.1"))).to_be_attached()
        expect(said).to_have_text("Sklep prosi o ten sam zwrot drugi raz")
    page.locator("#sp_fold").click()
    page.keyboard.press("Escape")
    expect(page.locator("#wo")).to_have_count(0)
    page.reload()
    page.locator("#tkSpaceB").click()
    expect(page.locator("#sp_fold")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#woStage h1")).to_have_text("Zwrot ma iść raz.")
    assert len(page.asked) == 1  # to look at it costs nothing


def moving(apps, visit, view):
    page = visit(apps.lector, 1440, 900, reduced_motion="no-preference", storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "tell": "fractal", "space": view})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)
    return page


INK = "() => { const c = document.querySelector('.fl canvas'), d = c.getContext('2d').getImageData(c.width * .55, c.height * .1, 240, 240).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] + d[i + 2] + d[i + 3]) | 0; return h }"


def test_the_living_spiral_never_stands_still_and_the_place_to_read_never_moves(apps, visit):
    page = moving(apps, visit, "flow")
    host = page.locator(".fl")
    expect(host).to_have_attribute("data-rests", "true")
    seen = set()
    for _ in range(4):
        seen.add(page.evaluate(INK))
        page.wait_for_timeout(200)
    assert len(seen) == 4  # the ribs flow while nobody does anything
    way = page.evaluate("""() => new Promise(done => { const box = q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width] }, all = []
        const words = () => Math.max(...[...document.querySelectorAll('[data-words]')].map(e => Number(e.style.opacity)))
        const look = () => { all.push({ at: performance.now(), one: box('.fl-d[data-at="1.2"] .fl-b'), big: box('.fl-big'), words: words() }); if (all.length > 5 && document.querySelector('.fl').dataset.rests === 'true') done(all); else requestAnimationFrame(look) }
        document.querySelector('.fl-d[data-at="1.2"] .fl-b').click(); requestAnimationFrame(look) })""")
    one, far = [x["one"] for x in way], lambda a, b: ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5
    assert {tuple(x["big"]) for x in way} == {tuple(way[0]["big"])}  # the disc with the words stands where it stood
    assert way[-1]["at"] - way[0]["at"] > 900 and far(one[0], one[-1]) > 200  # the picture of what was chosen comes over to it, without a hurry
    assert sum(far(a, b) for a, b in zip(one, one[1:])) < far(one[0], one[-1]) * 1.12  # on a short way, not round the shell
    assert min(x["words"] for x in way) > 0.4  # there is always something to read
    expect(page.locator(HERE).locator("h2")).to_have_text("Bramka poznaje numer 1042 i nie wysyła go znowu")
    expect(page.locator(".fl-from")).to_have_text("Powtórka szła drugi raz, bo bramka nie poznawała żądania.")  # and what it belongs to stays over it
    page.locator(".fl-from").click()
    expect(page.locator(HERE).locator("h2")).to_have_text("Powtórka szła drugi raz, bo bramka nie poznawała żądania.")


@pytest.mark.parametrize("view, things", [("flow", ".fl-d"), ("golden", ".gd-q"), ("fold", ".fo-b")])
def test_only_what_was_chosen_moves_on_the_way(apps, visit, view, things):
    page = moving(apps, visit, view)
    calm(page)
    for door, one in (("1.2", "1.2"), ("1", "1.2")):  # in, and out again
        moved = page.evaluate("""([door, things]) => new Promise(done => { const was = new Map(), moved = new Set(); let count = 0
            const look = () => { count++
              for (const e of document.querySelectorAll(things)) { const b = (e.querySelector('.fl-b') || e).getBoundingClientRect(), o = Number(getComputedStyle(e).opacity), a = was.get(e.dataset.at), now = o > .05 && e.checkVisibility({visibilityProperty: true}) ? [b.left + b.width / 2, b.top + b.height / 2] : null
                if (a && now && Math.hypot(a[0] - now[0], a[1] - now[1]) > 2) moved.add(e.dataset.at)
                was.set(e.dataset.at, now) }
              if (count > 90) done([...moved]); else requestAnimationFrame(look) }
            const e = document.querySelector(door); if (e) e.click(); requestAnimationFrame(look) })""", [DOOR[view].format(door) if door == "1.2" else "#spOut", things])
        assert set(moved) == {one}, door
        calm(page)


def test_who_wants_no_movement_gets_the_same_spiral_standing_still(apps, visit):
    page = space(apps, visit, "flow")
    first = page.evaluate(INK)
    page.wait_for_timeout(400)
    assert page.evaluate(INK) == first
    go(page, "flow", "1.2")
    expect(page.locator(".fl")).to_have_attribute("data-rests", "true")
    assert page.evaluate(INK) != first


@pytest.mark.parametrize("view", ["flow", "zoom", "golden", "fold"])
def test_the_wheel_goes_in_at_the_mouse_and_out_again(apps, visit, view):
    page = moving(apps, visit, view)
    calm(page)
    box = page.locator(DOOR[view].format("1.2")).bounding_box()
    page.mouse.move(box["x"] + 12 if view != "flow" else box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.mouse.wheel(0, 120 if view == "golden" else -120)
    page.wait_for_timeout(500)
    assert at(page) == ("1.1" if view == "golden" else "1.2")  # the golden spiral goes through all of it in its order
    calm(page)
    page.wait_for_timeout(700)
    page.mouse.wheel(0, -120 if view == "golden" else 120)
    page.wait_for_timeout(500)
    assert at(page) == "1"


def test_how_far_the_golden_spiral_goes_in_can_be_chosen(apps, visit):
    page = space(apps, visit, "golden")
    expect(page.locator(".gd-q")).to_have_count(10)  # the conversation, the explanation and its eight parts
    page.get_by_label("Jak dokładnie").fill("2")
    expect(page.locator(".gd-q")).to_have_count(5)
    page.locator("#woStage").get_by_role("button", name="Wejdź: 2 Pamięć bramki").click()
    page.locator("#spTrail").get_by_role("button", name="Cała rozmowa").click()
    page.get_by_label("Jak dokładnie").fill("1")
    expect(page.locator(".gd-q")).to_have_count(2)


def test_what_is_written_on_a_page_can_be_walked_through_and_led_back_to(apps, visit):
    page = topic(apps, visit, "bigo", space="flow")
    asked = len(page.asked)
    page.locator("#rdSpace").click()
    stage = page.locator("#woStage")
    expect(stage.locator("h1")).to_contain_text("Big-O mówi, ile przybywa pracy")  # there is no conversation around a typed topic
    expect(stage.locator(".fl-d:not(.on)")).to_have_count(7)
    names = stage.locator(".fl-n").all_text_contents()
    assert "O(log n)" in names and len(set(names)) == len(names)  # several parts of one kind have names of their own
    go(page, "flow", "2")
    expect(stage.locator("h2")).to_contain_text("O(log n): każde pytanie")
    page.locator("#woClose").click()
    expect(page.locator(".rd-part")).to_have_count(7)
    expect(page.locator(".rd-part.on")).to_contain_text("O(log n)")  # the page stands at the same part
    assert len(page.asked) == asked


def test_a_question_lies_inside_what_it_was_asked_about(apps, visit):
    page = space(apps, visit, "fold")
    go(page, "fold", "1.2")
    page.keyboard.press("q")
    page.locator("#woQ").fill("Co po restarcie?")
    page.locator("#woQgo").click()
    settled(page)
    expect(page.locator("#spTrail")).to_contain_text("Cała rozmowa› Zwrot tylko raz› ")
    page.keyboard.press("Home")
    expect(page.locator(".fo-b[data-at='2']")).to_have_count(0)  # it is no second thing beside the first one
    page.keyboard.press("1")
    inside = page.locator(".fo-b.as-side[data-at^='1.']")
    expect(inside).to_have_count(4)
    expect(page.locator("#woCount, #woSeg").first).to_be_visible()


@pytest.mark.parametrize("name", ["kolaz", "porcelana", "grafit", "tusze", "current"])
def test_the_words_can_be_read_in_every_look(apps, visit, name):
    page = visit(apps.lector, 1440, 900, storage={"lector.v1.look": json.dumps(name), "lector.v1.lookPicked": "true",
                                                "lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "follow": False, "aim": 1, "tell": "fractal", "space": "flow"})})
    page.locator("#tkList .tk-row").filter(has_text="Dlaczego zwrot").first.click()
    explain(page)
    expect(page.locator("#woSeg button")).to_have_count(9)
    for view in VIEWS:
        page.locator(f"#sp_{view}").click()
        calm(page)
        read, low = page.evaluate("""() => { const c = document.createElement('canvas').getContext('2d', {willReadFrequently: true}), rgb = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data] }
            const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
            const paper = e => { const p = e.closest('.zm-p,.gd-w'), at = p && (p.dataset.at ?? null); if (p?.matches('.gd-w')) return document.querySelectorAll('.gd-q')[[...document.querySelectorAll('.gd-w')].indexOf(p)]; return at === null ? null : p.querySelector('.zm-b') }
            const ground = e => { for (let x = e; x; x = x.parentElement) { const v = rgb(getComputedStyle(x).backgroundColor); if (v[3] > 250) return v; if (x.matches('.zm-p,.gd-w')) return rgb(getComputedStyle(paper(e)).backgroundColor); if (x.matches('.fl-full,.fl-from')) return rgb(getComputedStyle(document.querySelector('.fl-big')).backgroundColor); if (x.matches('.fl-d[data-dot=true]')) return rgb(getComputedStyle(x.querySelector('.fl-b')).backgroundColor) } return [255, 255, 255, 255] }
            const all = [...document.querySelectorAll('#woStage *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && e.checkVisibility({opacityProperty: true, visibilityProperty: true}))
            return [all.length, all.map(e => { const a = lum(rgb(getComputedStyle(e).color)), b = lum(ground(e)); return [e.className || e.tagName, e.textContent.slice(0, 20), Math.round((Math.max(a, b) + .05) / (Math.min(a, b) + .05) * 10) / 10] })
              .filter(x => x[2] < 4.5)] }""")
        assert read > 8 and low == [], view


@pytest.mark.parametrize("view", VIEWS)
def test_words_marked_in_it_get_the_same_bubble_as_everywhere(apps, visit, view):
    page = space(apps, visit, view)
    calm(page)
    box = page.locator(HERE).locator("h2").bounding_box()
    page.mouse.dblclick(box["x"] + 30, box["y"] + 14)
    expect(page.locator("#explain")).to_be_visible()


def test_the_button_back_leads_out_of_it_and_the_map_of_thoughts_changes_with_it(apps, visit):
    page = space(apps, visit, "flow")
    page.locator("#woClose").click()
    expect(page.locator("#wo")).to_have_count(0)
    page.keyboard.press("t")
    expect(page.locator(".wo.thoughts")).to_be_visible()
    page.keyboard.press("t")
    page.keyboard.press("z")
    expect(page.locator("#woStage h1")).to_have_text("Zwrot ma iść raz.")
    go(page, "flow", "1")
    expect(page.locator("#woStage h2")).to_contain_text("bramka nie poznawała żądania")
    page.go_back()
    expect(page.locator("#wo")).to_have_count(0)
    expect(page.locator("#tkTurns")).to_contain_text("Popraw to w kodzie")
