"""Runs the tests of the old page on the new one (lector/web, under /next), as they are: python -m pytest -q e2e -p next_page -n auto (with e2e in PYTHONPATH).
What is on this page is found by the same words, ids and classes as on the old one. The few tests below cannot say anything about it, each for the reason that stands there;
every one of them has a twin in test_next_*.py or one that can ask the page itself."""
import re

import pytest
from playwright.sync_api import Page

INSIDE = "calls functions of the old page"
ELSE = {
    "test_explanations_saved_before_the_cards_open_as_cards": INSIDE,
    "test_only_a_question_about_a_whole_field_is_a_broad_one": INSIDE,
    "test_a_map_that_cannot_be_drawn_leaves_the_shelves": INSIDE,
    "test_what_grew_from_the_old_base_waits_to_be_refreshed": INSIDE,
    "test_every_tool_is_drawn_and_none_is_wider_than_its_place": INSIDE,
    "test_captions_cover_nothing": INSIDE,
    "test_the_captions_can_be_larger": INSIDE,
    "test_the_map_is_there_again_and_can_be_kept_as_notes_or_deleted": INSIDE,
    "test_a_lesson_is_read_aloud_without_its_code_and_signs": "the sentence that is read is lit in the words themselves, and not in a copy of them",
    "test_things_on_a_card_are_asked_about_without_leaving_it": "the bar of what is marked has an element of React around it",
    "test_parts_joined_and_an_original_with_notes_and_what_does_not_fit_is_left_out": "the words on the arrows are letters of the drawing",
    "test_one_thing_on_a_list_is_put_right": "a list has one page, so nothing counts them",
    "test_a_list_on_one_page_becomes_slides_when_they_ask_for_slides": "a list has one page, so nothing counts them",
    "test_marked_words_in_an_explanation_are_asked_about_at_once[all": "a list has one page, so nothing counts them",
    "test_captions_go_on_and_off_with_a_key_and_in_the_settings": "a lesson that is loaded again goes on as a lesson",
}
# the Library of the new page opens as a list; these tests know the shelves and the map, which are there too. An explanation opens there on one
# page (test_next_read.py); these tests go from card to card, which can be chosen in the settings
VIEW = """if (location.pathname === '/next') { const c = JSON.parse(localStorage['lector.v1.cfg'] || '{}'); if (!c.library) localStorage['lector.v1.cfg'] = JSON.stringify({...c, library: c.trees === 'map' ? 'map' : 'shelves', cards: c.cards ?? c.view !== 'page'}); window.setView = v => { const p = {lector: {v}}; history.pushState(p, ''); dispatchEvent(new PopStateEvent('popstate', {state: p})) } }"""
lector, goto = [""], Page.goto


def there(self, url, **more):
    m = lector[0] and re.fullmatch(re.escape(lector[0]) + r"/?(#.*)?", url)
    if m:
        self.add_init_script(VIEW)
        url = lector[0] + "/next" + (m[1] or "")
    return goto(self, url, **more)


Page.goto = there


@pytest.fixture(autouse=True)
def _on_the_new_page(request):
    if "apps" in request.fixturenames:
        lector[0] = request.getfixturevalue("apps").lector


def pytest_collection_modifyitems(config, items):
    mine = [x for x in items if not x.path.name.startswith("test_next") and not x.name.startswith(tuple(ELSE))]
    config.hook.pytest_deselected(items=[x for x in items if x not in mine])
    items[:] = mine
