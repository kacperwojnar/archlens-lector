"""Signing in from the page: the program is asked, nobody hangs, and the page learns the truth."""
import json
import os
import sys
import threading
import time

import pytest

from archlens.shared import signin

WINDOW = os.name == "nt"  # there Cursor signs in in a console window of its own, and the person reads in it what the program says
PROGRAM = '''
import os, sys, time
mark, how = {mark!r}, {how!r}
with open(mark + ".log", "a") as fh: fh.write(sys.argv[1] + "\\n")
if sys.argv[1] == "status":
    time.sleep({slow})
    print("\\x1b[32mLogged in as me\\x1b[0m" if os.path.exists(mark) else "Not logged in")  # the real one ends with 0 either way
elif how == "leaves":                 # it goes away at once, and the browser finishes later
    print("Open https://cursor.com/login?x=1")
elif how == "refuses":
    print("Something went wrong")
    sys.exit(1)
else:
    print("Open https://cursor.com/login?x=1", flush=True)
    time.sleep(1.2)
    open(mark, "w").close()
'''


@pytest.fixture
def cursor(tmp_path, monkeypatch):
    monkeypatch.setattr(signin, "LOOK", .4)
    monkeypatch.setattr(signin, "GRACE", 2.5)
    monkeypatch.delenv("CURSOR_API_KEY", raising=False)
    signin.clear_status()
    signin._logins.clear()
    mark = tmp_path / "signed-in"

    def make(how="works", slow=0):
        program = tmp_path / "agent.py"
        program.write_text(PROGRAM.format(mark=str(mark), how=how, slow=slow))
        monkeypatch.setenv("ARCHLENS_CURSOR_AGENT", str(program))
        return mark

    yield make
    for login in signin._logins.values():
        login.end("failed", "the test is over")
    signin.clear_status()
    signin._logins.clear()


def until(state, seconds=12):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        view = signin.login_view()["cursor"]
        if view["state"] == state:
            return view
        time.sleep(.05)
    raise AssertionError(signin.login_view())


def test_the_page_learns_the_address_at_once_and_then_that_it_is_signed_in(cursor):
    cursor()
    assert signin.cursor_status()["available"] is False
    signin.start_login("cursor")
    until("waiting")
    time.sleep(.6)
    view = signin.login_view()["cursor"]
    assert "A window with Cursor's sign-in opened" in view["detail"] if WINDOW else view["url"] == "https://cursor.com/login?x=1"
    until("done")
    state = signin.sign_in_state()
    assert state["providers"]["cursor"]["available"] and state["providers"]["cursor"]["account"] == "Logged in as me"


def test_a_second_click_neither_hangs_nor_breaks_the_answer(cursor):
    cursor()
    signin.start_login("cursor")
    until("waiting")
    got = []
    click = threading.Thread(target=lambda: got.append(signin.start_login("cursor")), daemon=True)
    click.start()
    click.join(3)
    assert got and json.dumps(got[0]) and json.dumps(signin.login_view())
    until("done")


def test_a_program_that_leaves_before_the_browser_is_done(cursor):
    mark = cursor("leaves")
    signin.start_login("cursor")
    until("waiting")
    threading.Timer(1.3, lambda: mark.write_text("")).start()
    until("done")


def test_a_failure_says_what_the_program_said_and_a_later_sign_in_is_noticed(cursor):
    mark = cursor("refuses")
    signin.start_login("cursor")
    if WINDOW:  # it stays open with the error in it, and the page goes on waiting
        until("waiting")
    else:
        failed = until("failed")
        assert "Something went wrong" in failed["detail"] and "agent login" in failed["detail"]
    mark.write_text("")  # the person signed in in a terminal
    if WINDOW:  # while the window waits, the sign-in asks the program by itself, and until it has asked again the page gets the answer from before
        until("done")
    assert signin.sign_in_state()["providers"]["cursor"]["available"]


def test_already_signed_in_opens_nothing(cursor):
    mark = cursor()
    mark.write_text("")
    signin.start_login("cursor")
    until("done")
    assert "login" not in (mark.parent / "signed-in.log").read_text().split()


def test_many_questions_at_once_start_one_program(cursor):
    mark = cursor(slow=.5)
    threads = [threading.Thread(target=signin.cursor_status) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert (mark.parent / "signed-in.log").read_text().split() == ["status"]


def test_an_api_key_is_enough_for_cursor(cursor, monkeypatch):
    cursor()
    monkeypatch.setenv("CURSOR_API_KEY", "key")
    assert signin.cursor_status()["available"] and signin.cursor_status()["via"] == "api"


def test_a_program_that_never_answers_is_stopped(cursor, monkeypatch):
    cursor(slow=30)
    monkeypatch.setattr(signin, "ANSWER", .5)
    start = time.monotonic()
    got = signin.cursor_status()
    assert time.monotonic() - start < 5 and not got["available"] and "did not answer in time" in got["reason"]


def test_the_window_on_windows_stays_open_after_an_error():
    line = signin.window_command(r"C:\Users\Jan K\AppData\Local\cursor-agent\agent.cmd", ["login"])
    assert line == r'cmd /s /c "call "C:\Users\Jan K\AppData\Local\cursor-agent\agent.cmd" login || pause"'
    assert sys.executable in signin.window_command("agent.py", ["login"]) or "PYTHON" in __import__("os").environ


def test_a_failure_says_what_happened_and_whether_to_try_again():
    from archlens.shared.signin import cause

    limit, crowded, away = "Usage limit reached. Try again in a while.", "The model has too much to do right now. Try again in a minute.", "The model could not be reached. Check the internet connection."
    for said, told, again in (
        ("Claude AI usage limit reached", limit, False),
        ("5-hour limit reached ∙ resets 3pm", "Usage limit reached. It starts again 3pm.", False),
        ("You're out of extra usage · resets Dec 25 at 9am", "Usage limit reached. It starts again Dec 25 at 9am.", False),
        ("Invalid API key · Please run /login", "Claude is not signed in. Use Sign in to Claude.", False),
        ('API Error: 529 {"type":"error","error":{"type":"overloaded_error"}}', crowded, True),
        ("API Error: Unable to connect to API (ECONNRESET)", away, True),
        ("Prompt is too long", "This is too long for the model. Ask about a smaller part.", False),
        ("(node:4321) Warning: old API\nError: the file is missing", "Error: the file is missing", False),
        ("The agent finished without a drawing.", "The agent finished without a drawing.", True),
        ("Claude returned an empty answer.", "Claude returned an empty answer.", True),
        ("Claude Code is not installed. Use Sign in to Claude.", "Claude Code is not installed. Use Sign in to Claude.", False),
        ("Choose Claude or Cursor.", "Choose Claude or Cursor.", False),
    ):
        assert cause(said) == (told, again), said
    assert cause("Not logged in", "Cursor")[0].startswith("Cursor is not signed in.")
    assert cause("Claude AI usage limit reached|1766500000")[0].startswith("Usage limit reached. It starts again ")
