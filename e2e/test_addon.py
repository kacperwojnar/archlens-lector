"""The add-on in a real browser: it reads the person's conversations from an invented claude.ai and hands them to Lector."""
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request

import pytest
from conftest import ROOT, free_port
from fake_claude_ai import ORG, Site, said, talk

SAID = [said("user" if n % 2 else "assistant", n, f"Wypowiedź {n}") for n in range(1, 11)]


class Desk:
    """A computer with Lector, and a browser with the add-on that reads from `site`."""

    def __init__(self, base, browser_type, site):
        self.base, self.site, self.running = base, site, None
        self.port, home = free_port(), base / "home"
        (home / "Downloads").mkdir(parents=True)
        self.url = f"http://127.0.0.1:{self.port}"
        self.env = {**{k: v for k, v in os.environ.items() if k in ("PATH", "SYSTEMROOT", "TEMP", "LANG")}, "HOME": str(home), "USERPROFILE": str(home), "APPDATA": str(home), "LOCALAPPDATA": str(home), "LECTOR_PORT": str(self.port),
                    "LECTOR_CLAUDE_PROJECTS": str(home / "none"), "LECTOR_CURSOR_PROJECTS": str(home / "none"), "LECTOR_CURSOR_DB": str(home / "none.vscdb"), "LECTOR_CURSOR_CHATS": str(home / "none"),
                    "LECTOR_DOWNLOADS": str(home / "Downloads"), "LECTOR_KEPT": str(home / "kept" / "kept.db"), "LECTOR_CLAUDE": str(ROOT / "e2e" / "fake_claude.py"), "LECTOR_CURSOR_AGENT": str(home / "none"),
                    "ARCHLENS_NO_UPDATE_CHECK": "1", "PYTHONUTF8": "1", "LECTOR_NEAR": "1"}
        addon = base / "addon"
        shutil.copytree(ROOT / "lector" / "addon", addon)
        where = addon / "where.js"
        where.write_text(where.read_text(encoding="utf-8").replace("http://127.0.0.1:7331", self.url).replace("https://claude.ai", site.url), encoding="utf-8")
        # the small browser that Playwright takes for tests has no add-ons, the whole one has
        browser = {"executable_path": os.environ["E2E_CHROMIUM"]} if os.environ.get("E2E_CHROMIUM") else {"channel": "chromium"}
        self.context = browser_type.launch_persistent_context(str(base / "profile"), **browser, viewport={"width": 1280, "height": 800}, locale="pl-PL",
                                                              args=[f"--disable-extensions-except={addon}", f"--load-extension={addon}", "--no-proxy-server"])
        self.worker = self.context.service_workers[0] if self.context.service_workers else self.context.wait_for_event("serviceworker")

    def begin(self):
        self.running = subprocess.Popen([sys.executable, str(ROOT / "lector" / "serve.py")], env=self.env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(100):
            try:
                return self.get("/api/config")
            except OSError:
                time.sleep(.1)
        raise RuntimeError("Lector did not start")

    def end(self):
        if self.running:
            self.running.terminate()
            self.running.wait(10)
            self.running = None

    def get(self, path):
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(self.url + path, timeout=10) as answer:
            return json.load(answer)

    def sign_in(self):
        page = self.context.new_page()
        page.goto(self.site.url + "/login")
        page.close()

    def round(self):
        self.worker.evaluate("async () => { while (running) await wait(20); await go(); }")

    def chats(self):
        return {c["id"]: c for c in self.get("/api/chats")["chats"]}

    def text(self, chat_id):
        return [turn["text"] for turn in self.get("/api/chats/claude/" + chat_id)["chat"]["turns"]]


@pytest.fixture
def desk(tmp_path, chromium, request):
    made = Desk(tmp_path, chromium.browser_type, Site(forward=getattr(request, "param", True)))
    yield made
    made.context.close()
    made.end()
    made.site.server.shutdown()


def quick(desk):
    desk.site.talks = desk.site.talks[-8:]  # the pause between two requests is for the real claude.ai
    desk.worker.evaluate("() => { read.gap = 0 }")


@pytest.mark.parametrize("desk", [True, False], indirect=True, ids=["from-the-beginning", "from-the-end"])
def test_every_conversation_comes_by_itself_and_only_once(desk):
    quick(desk)
    desk.site.session("session_01BBBB", "Długa sesja", list(SAID))
    desk.begin()
    desk.sign_in()
    desk.round()
    listed = desk.chats()
    assert len(listed) == 10
    assert desk.text(talk(1)["uuid"]) == ["Pytanie 1", "Odpowiedź 1"]
    assert listed[talk(3)["uuid"]]["bare"] and listed[talk(5)["uuid"]]["bare"]  # nothing was said, and one that cannot be read
    assert desk.text("session_01AAAA") == ["Dlaczego zwrot idzie dwa razy?", "Bramka nie pamięta numeru."]  # what the model thought stays out
    assert desk.text("session_01BBBB") == [f"Wypowiedź {n}" for n in range(1, 11)]
    session = listed["session_01AAAA"]
    assert (session["title"], session["project"], session["there"]) == ("Popraw zwroty", "webshop", "https://claude.ai/code/session_01AAAA") and "link" not in session

    before = len(desk.site.asked)
    desk.round()
    assert [path.split("?")[0].rsplit("/", 1)[1] for path in desk.site.asked[before:]] == ["organizations", "sessions", "chat_conversations"]  # a quiet minute costs three questions

    desk.site.sessions["session_01BBBB"]["events"] += [said("user", 11, "Dopisane"), said("assistant", 12, "Odpowiedziane")]
    desk.site.talks.insert(0, talk(500))
    before = len(desk.site.asked)
    desk.round()
    assert desk.text("session_01BBBB")[-2:] == ["Dopisane", "Odpowiedziane"] and len(desk.text("session_01BBBB")) == 12
    assert desk.text(talk(500)["uuid"]) == ["Pytanie 500", "Odpowiedź 500"]
    assert not any("chat_conversations/" in path and "00000500" not in path for path in desk.site.asked[before:])


def test_a_long_list_is_read_to_its_end_and_goes_on_after_a_break(desk):
    desk.worker.evaluate("() => { read.gap = 0 }")
    desk.round()  # Lector is not running: nothing happens and nothing breaks
    assert not desk.site.asked
    desk.begin()
    desk.round()
    assert desk.get("/api/claude/cloud")["cloud"]["on"] == "signin"  # nobody is signed in to Claude in this browser
    desk.sign_in()
    desk.round()
    cloud = desk.get("/api/claude/cloud")["cloud"]
    assert cloud["on"] == "ready" and cloud["here"] and cloud["chats"] == [228, 230] and cloud["code"] == [1, 1] and not cloud["error"]
    desk.end()
    desk.begin()
    before = len(desk.site.asked)
    desk.round()
    assert len(desk.site.asked) - before == 3 and len(desk.chats()) == 231  # all of it is still here


def test_nobody_else_can_hand_over_conversations(desk):
    desk.begin()
    page = desk.context.new_page()
    page.goto(desk.site.url + "/login")
    said = page.evaluate("""url => fetch(url, {method: 'POST', mode: 'no-cors', body: JSON.stringify({do: 'list', kind: 'chat', rows: [{uuid: 'planted', name: 'Podrzucona'}]})}).then(r => r.type)""", desk.url + "/api/claude/sync")
    assert said == "opaque" and not desk.chats()
    assert ORG not in json.dumps(desk.get("/api/claude/cloud"))


def test_the_page_says_what_is_missing_and_shows_it_coming(desk):
    quick(desk)
    desk.worker.evaluate("async () => { while (running) await new Promise(r => setTimeout(r, 20)); running = true }")  # as if it were not there yet: silent before Lector starts
    desk.begin()
    page, errors = desk.context.new_page(), []
    page.on("pageerror", lambda error: errors.append(str(error)))
    shots = os.environ.get("E2E_SHOTS")
    snap = lambda name: shots and page.screenshot(path=os.path.join(shots, f"addon-{name}.png"))
    page.goto(desk.url)
    page.locator(".tk-miss").wait_for()
    snap("missing")
    page.locator(".tk-miss").get_by_role("button", name="Dołącz je raz").click()
    view = page.locator("#fullView")
    assert "Czekam na dodatek" in view.inner_text() and str(ROOT / "lector" / "addon") in view.inner_text() and "chrome://extensions" in view.inner_text()
    snap("steps")
    desk.worker.evaluate("() => { running = false }")
    desk.round()
    page.get_by_text("Dodatek działa. Zaloguj się w tej przeglądarce").first.wait_for()
    desk.sign_in()
    desk.round()
    page.get_by_text("Gotowe. Z claude.ai: 6, sesje w chmurze: 1.").first.wait_for()
    assert not view.locator("ol").first.is_visible() and not page.locator(".tk-miss").count()
    page.get_by_text("Claude w chmurze 1").wait_for()
    snap("ready")
    page.locator(".tk-row", has_text="Popraw zwroty").click()
    page.get_by_text("Bramka nie pamięta numeru.").first.wait_for()
    snap("session")
    page.set_viewport_size({"width": 390, "height": 844})
    page.reload()
    page.wait_for_timeout(500)
    snap("phone")
    assert not errors


def test_the_conversation_on_the_screen_goes_on_by_itself(desk):
    """Nobody waits a minute for the next words of a session in the cloud, and nothing is asked of Claude when nobody looks."""
    quick(desk)
    desk.site.session("session_01BBBB", "Długa sesja", list(SAID))
    desk.begin()
    desk.sign_in()
    desk.round()
    page = desk.context.new_page()
    page.goto(desk.url)
    page.locator(".tk-row", has_text="Długa sesja").click()
    page.get_by_text("Wypowiedź 10").first.wait_for()
    desk.worker.evaluate("() => { follow() }")  # what the alarm does every minute
    desk.site.sessions["session_01BBBB"]["events"] += [said("user", 11, "Dopisane przed chwilą"), said("assistant", 12, "Odpowiedziane od razu")]
    page.get_by_text("Odpowiedziane od razu").first.wait_for(timeout=9000)
    lines = [path for path in desk.site.asked if "session_01BBBB/events" in path]
    assert all("after_id" in path for path in lines[-2:])  # only what is new is asked for
    page.close()
    page = desk.context.new_page()
    for _ in range(6):  # the server hears within a few seconds that the page has gone
        before = len(desk.site.asked)
        page.wait_for_timeout(2500)
        if len(desk.site.asked) == before:
            break
    assert len(desk.site.asked) == before
