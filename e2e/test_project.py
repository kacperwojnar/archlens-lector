"""A plain question gets an answer that stands on the project: the whole of it when nothing was picked, and its very files when somebody asks on."""
import json
import sqlite3

from playwright.sync_api import expect

from test_shot import explain, talk, told

EMPTY = "cccccccc-0000-4000-8000-000000000009"


def part(asked: str, tag: str) -> str:
    return asked.split(f"<{tag}>\n")[1].split(f"</{tag}>")[0] if f"<{tag}>\n" in asked else ""


def test_who_asks_on_gets_what_stands_in_the_code_and_in_the_conversation(apps, visit):
    page = talk(apps, visit)
    asked, sent = told(page), []
    page.on("request", lambda r: r.url.endswith("/api/generate") and sent.append(json.loads(r.post_data)))
    shot = explain(page)
    expect(shot.locator("h3")).to_contain_text("Bramka pamięta numer")
    assert "look" not in sent[-1] and "YOU CAN LOOK" not in asked[-1]  # the first short answer comes at once
    shot.locator(".sx-ask textarea").fill("zajrzyj do kodu: jak to jest zapisywane?")
    shot.locator(".sx-ask textarea").press("Enter")
    expect(shot.locator(".sx-wait")).to_contain_text("Sprawdzam: ")
    expect(shot.locator("h3")).to_contain_text("def save(self, order)")  # the line that stands in the file
    expect(shot.locator(".sx-say")).to_contain_text("Dlaczego zwrot pieniędzy idzie czasem dwa razy?")  # and what was said first
    expect(shot).not_to_contain_text("Zaraz zajrzę")
    expect(shot).not_to_contain_text("piszę odpowiedź")
    expect(shot.locator(".sx-read")).to_have_text("Przeczytane pliki: shop/store.py")
    assert sent[-1]["look"]["id"].endswith("0001") and "Bramka pamięta numer" in part(asked[-1], "already_shown")


def test_the_map_answers_from_the_files_of_its_project(apps, visit):
    page = visit(apps.archlens + "/", 1440, 900)
    asked = told(page, "/api/shot")
    page.locator("#askQ").fill("zajrzyj do kodu: jak to jest zapisywane?")
    page.locator("#askQ").press("Enter")
    shot = page.locator("#say .sx")
    expect(shot.locator("h3")).to_contain_text("def save(self, order)")
    expect(shot.locator(".sx-read")).to_contain_text("shop/store.py")
    assert "Money goes in and out here" in part(asked[0], "project")  # nothing was picked, so it is about all of it


def test_a_question_sent_while_the_project_is_still_being_read_is_answered(apps, visit):
    page = visit(apps.archlens + "/", 1440, 900)
    held = []
    page.route("**/api/model?*", lambda r: held.append(r))
    with page.expect_request("**/api/model?*"):  # it is asked for, and does not come yet
        page.reload()
    page.locator("#askQ").fill("jak ogólnie działa ten projekt?")
    page.locator("#askQ").press("Enter")
    expect(page.locator("body")).to_contain_text("Jeszcze czytam projekt")
    expect(page.locator("#askQ")).to_have_value("jak ogólnie działa ten projekt?")
    for route in held:
        route.continue_()
    expect(page.locator("#say .sx h3")).to_contain_text("Bramka pamięta numer")
    expect(page.locator("#askQ")).to_have_value("")


def test_what_goes_to_lector_with_nothing_picked_is_the_whole_project(apps, visit):
    page = visit(apps.archlens + "/", 1440, 900)
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    page.locator("#askQ").fill("jak ogólnie działa ten projekt?")
    with page.expect_request(lambda r: r.url.endswith("/api/outbox") and r.method == "POST") as sent:
        page.evaluate("document.querySelector('#askLector').click()")
    pack = json.loads(sent.value.post_data)
    assert "Money goes in and out here" in pack["material"] and pack["focus"] == "jak ogólnie działa ten projekt?"


def test_new_asks_about_a_project_without_a_conversation(apps, visit):
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
    asked = told(page)
    page.locator("#newB").click()
    chips = page.locator("#nwPj button")
    expect(chips.filter(has_text="webshop")).to_have_count(1)
    chips.filter(has_text="webshop").click()
    page.locator("#nwIn").fill("jak ogólnie działa ten projekt?")
    page.locator("#nwGo").click()
    expect(page.locator(".sx h3").first).to_contain_text("Bramka pamięta numer")
    assert "Money goes in and out here" in part(asked[0], "project") and "jak ogólnie działa ten projekt?" in asked[0]
    expect(page.locator("#tkTitle")).to_contain_text("jak ogólnie działa")


def test_a_conversation_without_its_words_still_answers_about_its_project(apps, visit):
    db = apps.home / "no.vscdb"
    con = sqlite3.connect(db)
    con.execute("CREATE TABLE IF NOT EXISTS cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)")
    con.execute("CREATE TABLE IF NOT EXISTS ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)")
    con.execute("INSERT INTO cursorDiskKV VALUES (?, ?)", ("composerData:" + EMPTY, json.dumps({
        "composerId": EMPTY, "name": "Project architecture overview", "createdAt": 1767348000000, "lastUpdatedAt": 1767348000000,
        "workspaceIdentifier": {"uri": {"fsPath": str(apps.shop), "path": str(apps.shop), "scheme": "file"}}, "fullConversationHeadersOnly": [{"bubbleId": "gone", "type": 1}]})))
    con.commit(); con.close()
    try:
        page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False})})
        asked = told(page)
        page.locator("#tkList .tk-row").filter(has_text="Project architecture overview").first.click()
        field = page.get_by_role("textbox", name="Zapytaj o ten projekt")  # one line on the old page, several on the new one
        expect(field).to_be_visible()
        expect(page.locator(".tk-none")).to_contain_text("webshop")
        field.fill("jak to działa?")
        field.press("Enter")
        expect(page.locator(".sx h3").first).to_contain_text("Bramka pamięta numer")
        assert "Money goes in and out here" in part(asked[0], "project")
    finally:
        db.unlink()


def test_nobody_has_to_say_which_project_a_question_is_about(apps, visit):
    """The words of the question are the words of one project: it is chosen before the eyes of the person, and one click takes it away."""
    page = visit(apps.lector + "/", 1440, 900, storage={"lector.v1.cfg": json.dumps({"lang": "pl", "sound": False, "brief": False})})
    asked = told(page)
    page.locator("#newB").click()
    chosen = page.locator('#nwPj button[aria-pressed="true"]')
    page.locator("#nwIn").fill("Dlaczego zwrot pieniędzy klienta idzie czasem dwa razy?")
    expect(chosen).to_have_text("webshop")
    page.locator("#nwIn").fill("Jak ugotować rosół na niedzielny obiad?")
    expect(chosen).to_have_count(0)
    page.locator("#nwIn").fill("Dlaczego zwrot pieniędzy klienta idzie czasem dwa razy?")
    page.locator("#nwIn").press("Enter")  # sooner than the choice could be seen
    expect(page.locator(".sx h3").first).to_be_visible()
    assert "Money goes in and out here" in part(asked[0], "project")
