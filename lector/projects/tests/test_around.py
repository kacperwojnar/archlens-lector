"""What the names in a message are in the project: it goes with an explanation, so nothing private may be in it."""
import json

import pytest

from projects import around, maps
from conversations import chats
from test_maps import at, git, repo, talk  # noqa: F401  (the same invented repository and conversation)

SHOP = '''"""Orders."""
from bank import Bank


class Order:
    def place(self):
        """The money leaves the card here."""
        self.state = "placed"
        return Bank().charge(self.total)

    def cancel(self):
        self.state = "cancelled"
'''


@pytest.fixture
def shop(repo):
    (repo / "README.md").write_text("# Shop\n\n![logo](x.png)\n\nA small shop that sells lanterns to people who sail at night.\n\n## Install\n")
    (repo / "order.py").write_text(SHOP)
    (repo / "web").mkdir()
    (repo / "web" / "client.ts").write_text("export async function cancelOrder(id: string) {\n  return send('/orders/cancel', id)\n}\n\nexport class Cart {\n  empty() {\n    cancelOrder(this.id)\n  }\n}\n")
    (repo / "desk.py").write_text("from order import Order\n\n\ndef close_day(orders):\n    for order in orders:\n        order.cancel()\n")
    (repo / "test_order.py").write_text("def test_cancel():\n    Order().cancel()\n")
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", "shop", when=at(1400))
    return repo


def ask(talk, text, words=""):
    chat = talk(text=text)
    said = chats.read_chat("claude", chat)["turns"][-1]["id"]
    got = around.around("claude", chat, [said], words)
    return got, {one["name"]: one for one in got["names"]}


def test_names_are_told_from_words():
    got = around.names_in("The `ChargeWorker.Handle` calls it, then retry_count grows in apiClient.ts. `true` and `npm` say nothing.\n```\nNotThisOne()\n```\n"
                          "He said `A second operation was started`, see https://example.invalid/SomePage and send().")
    assert got[0] == "ChargeWorker.Handle" and set(got) == {"ChargeWorker.Handle", "retry_count", "apiClient.ts", "send"}
    assert around.names_in("") == [] and len(around.names_in(" ".join(f"`name_{n}`" for n in range(90)))) == around.NAMES


def test_a_name_comes_with_its_code_and_with_those_who_use_it(talk, shop):
    got, names = ask(talk, "Now `Order.cancel` works, and `cancelOrder` in `client.ts` sends `/orders/cancel`.")
    cancel = names["Order.cancel"]
    assert (cancel["path"], cancel["line"]) == ("order.py", 11) and 'self.state = "cancelled"' in cancel["code"]
    assert [(use["path"], use["in"]) for use in cancel["used"]] == [("desk.py", "close_day"), ("test_order.py", "test_cancel")]  # tests come last
    assert names["cancelOrder"]["path"] == "web/client.ts" and names["cancelOrder"]["used"][0]["in"] == "empty"
    assert "export class Cart {" in names["client.ts"]["code"]
    assert names["orders/cancel"]["line"] == 2
    assert got["project"]["says"] == "A small shop that sells lanterns to people who sail at night." and got["project"]["written"].startswith("py (")


def test_a_library_is_shown_by_the_function_that_uses_it(talk, shop):
    _, names = ask(talk, "`Bank` is called too early.")
    assert names["Bank"]["foreign"] and names["Bank"]["line"] == 6 and "return Bank().charge(self.total)" in names["Bank"]["code"]


def test_the_question_of_the_person_and_the_picked_words_count_too(talk, shop):
    _, names = ask(talk, "Done.", words="what does cancelOrder do")
    assert list(names) == ["cancelOrder"]


@pytest.mark.parametrize("name", [".env", "config/secrets.py", "server.pem", "id_ed25519"])
def test_files_with_secrets_stay_here(talk, shop, name):
    path = shop / name
    path.parent.mkdir(exist_ok=True)
    path.write_text("MASTER_KEY = 'abc'\n")
    (shop / "link.py").symlink_to(path)
    got, _ = ask(talk, f"`MASTER_KEY` is read from `{name}` and from `link.py`.")
    assert got["names"] == [] and "abc" not in json.dumps(got)


def test_nothing_outside_of_the_repository_is_read(talk, shop, tmp_path):
    (tmp_path / "outside.py").write_text("def far_away():\n    return 'abc'\n")
    (shop / "away.py").symlink_to(tmp_path / "outside.py")
    git(shop, "add", "-A")
    got, _ = ask(talk, "`far_away` lives in `away.py`, or in `../outside.py`.")
    assert got["names"] == []


def test_a_name_cannot_become_an_option_of_git(talk, shop):
    got, _ = ask(talk, "`--open-files-in-pager=touch_me` and `-O`")
    assert got["names"] == []


def test_much_code_is_cut(talk, shop):
    (shop / "long.py").write_text("".join(f"def step_{n}():\n" + "".join(f"    value_{k} = {k}\n" for k in range(300)) + "\n\n" for n in range(20)))
    got, names = ask(talk, " ".join(f"`step_{n}`" for n in range(20)))
    assert names["step_0"]["code"].endswith("…") and names["step_0"]["code"].count("\n") <= around.LINES + 1
    assert sum(len(one["code"]) for one in got["names"]) < around.SHOWN + 2_000


def test_without_a_repository_there_is_nothing_to_add(talk, tmp_path):
    plain = tmp_path / "plain"
    plain.mkdir()
    chat = talk(cwd=plain, text="`Order.cancel`")
    assert around.around("claude", chat, []) == {"project": None, "names": []} == around.around("claude", "nobody", [])
