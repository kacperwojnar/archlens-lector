import re

from playwright.sync_api import expect


def test_the_map_shows_the_change(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    expect(page.locator("#listChanges")).to_contain_text("1")


def test_the_settings_say_which_version_runs(apps, visit):
    page = visit(apps.archlens + "/")
    page.locator("#openSets").click()
    expect(page.locator("#sets")).to_contain_text(re.compile(r"[0-9a-f]{7}\b"))


def test_a_drawing_that_failed_says_why_and_can_be_asked_for_again(apps, visit):
    page = visit(apps.archlens + "/")
    expect(page.locator("#world")).to_contain_text("PaymentGateway")
    asked = []

    def answer(route):
        asked.append(route.request.post_data_json)
        route.fulfill(body='{"error": "Usage limit reached. It starts again 3pm."}\n')

    page.route("**/api/draw", answer)
    page.locator("#askQ").fill("Skąd wiadomo, że zwrot już był?")
    page.locator("#askDraw").click()
    toast = page.locator("#toast")
    expect(toast).to_contain_text("Plan doszedł do limitu. Ruszy znowu: 3pm.")
    with page.expect_response("**/api/draw"):
        toast.get_by_role("button", name="Spróbuj ponownie").click()
    assert len(asked) == 2 and asked[0]["question"] == asked[1]["question"] and asked[0]["picks"] == asked[1]["picks"]
