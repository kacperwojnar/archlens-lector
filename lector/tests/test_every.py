"""Everything of one kind is found in the code: none forgotten, none made up, each with its place and its connections."""
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import chats
import every
import maps

PARCELS = {
    "src/Parcels/Parcels.csproj": "<Project/>",
    "src/Parcels/ParcelsController.cs": "public class ParcelsController {\n    public async Task Register(IBus bus) {\n        await bus.Publish(new ParcelRegistered(1));\n    }\n}\n",
    "src/Payments/Payments.csproj": "<Project/>",
    "src/Payments/HoldPaymentConsumer.cs": "public class HoldPaymentConsumer : IConsumer<ParcelRegistered> {\n    public async Task Consume(ConsumeContext<ParcelRegistered> context) {\n        await context.Publish(new PaymentRefused(1));\n    }\n}\n",
    "src/Notifications/Notifications.csproj": "<Project/>",
    "src/Notifications/WelcomeMailConsumer.cs": "public class WelcomeMailConsumer : IConsumer<ParcelRegistered> {\n    public Task Consume(ConsumeContext<ParcelRegistered> context) => Task.CompletedTask;\n}\n",
    "tests/Payments.Tests/FakeConsumer.cs": "public class FakeConsumer : IConsumer<ParcelRegistered> {\n    public Task Consume(ConsumeContext<ParcelRegistered> context) => Task.CompletedTask;\n}\n",
    ".env": "SECRET=IConsumer<Nothing>\n",
}


def made(folder: Path, files: dict) -> Path:
    for name, text in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    for args in (["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "start"]):
        subprocess.run(["git", "-C", str(folder), *args], check=True, capture_output=True)
    return folder


@pytest.fixture(params=["with the parsers", "by the text"])
def ask(tmp_path, monkeypatch, request):
    """A conversation in an invented project; what is found has to be the same with the parsers of the map and without them."""
    if request.param == "by the text":
        monkeypatch.setattr(maps, "missing", lambda: "not here")
    elif maps.missing():
        pytest.skip("the parsers are not here")

    def asked(question: str, folder: Path | None = None, words: str = "", answer: str = "") -> dict:
        code = folder or tmp_path / "parcels"
        if not code.exists():
            made(code, PARCELS)
        turns = [{"id": "u", "role": "user", "text": question}, {"id": "a", "role": "assistant", "text": answer}]
        monkeypatch.setattr(chats, "read_chat", lambda source, chat_id: {"turns": turns})
        monkeypatch.setattr(chats, "place_of", lambda source, chat_id: {"folders": [str(code)], "edits": {}})
        return every.every("claude", "chat", ["a"], words)
    return asked


def test_every_consumer_comes_with_its_service_its_senders_and_its_receivers(ask):
    got = ask("wytłumacz mi wszystkie consumery")
    found = {one["n"]: one for one in got["items"]}
    assert got["kind"] == "consumer" and got["count"] == got["total"] == 2
    assert set(found) == {"HoldPaymentConsumer", "WelcomeMailConsumer"}  # the one in the tests is not a part of the system
    hold = found["HoldPaymentConsumer"]
    assert (hold["s"], hold["path"], hold["line"]) == ("Payments", "src/Payments/HoldPaymentConsumer.cs", 1)
    assert hold["from"] == [{"m": "ParcelRegistered", "by": [{"n": "ParcelsController.Register", "s": "Parcels"}]}]
    assert [(to["m"], to["by"]) for to in hold["to"]] == [("PaymentRefused", [])]  # nobody receives it, and that is said
    assert "Publish(new PaymentRefused" in hold["code"] and "SECRET" not in str(got)
    assert found["WelcomeMailConsumer"]["s"] == "Notifications" and not found["WelcomeMailConsumer"]["to"]


def test_a_question_about_one_service_is_answered_for_that_service(ask):
    got = ask("", words="co robi każdy consumer w payments")
    assert (got["where"], got["count"], got["total"]) == ("Payments", 1, 2) and got["items"][0]["n"] == "HoldPaymentConsumer"


def test_the_services_themselves_can_be_listed(ask):
    got = ask("opisz każdy mikroserwis")
    ways = {one["n"]: ([x["m"] for x in one["from"]], [x["m"] for x in one["to"]]) for one in got["items"]}
    assert got["kind"] == "module" and ways == {"Parcels": ([], ["ParcelRegistered"]), "Payments": (["ParcelRegistered"], ["PaymentRefused"]), "Notifications": (["ParcelRegistered"], [])}


def test_a_service_named_in_a_question_is_the_one_that_runs(ask):
    """"The payments service" is a program, also when classes in the code are called Service."""
    assert ask("", words="jak padnie serwis payments to co przestanie działać")["kind"] == "module"


def test_every_event_comes_with_who_sends_it_and_who_receives_it(ask):
    got = ask("", words="czy któryś event idzie w próżnię")
    ways = {one["n"]: (one["s"], [x["n"] for x in one["from"][0]["by"]], sorted(x["n"] for x in one["to"][0]["by"])) for one in got["items"]}
    assert got["kind"] == "message" and ways["ParcelRegistered"] == ("Parcels", ["ParcelsController.Register"], ["HoldPaymentConsumer", "WelcomeMailConsumer"])
    assert ways["PaymentRefused"] == ("Payments", ["HoldPaymentConsumer.Consume"], [])
    code = next(one["code"] for one in got["items"] if one["n"] == "ParcelRegistered")
    assert "sent by ParcelsController.Register" in code and "received by HoldPaymentConsumer" in code


def test_a_folder_with_a_repository_for_every_service(ask, tmp_path):
    home = tmp_path / "all"
    for name in ("Parcels", "Payments", "Notifications"):
        made(home / name.lower(), {file.split("/", 2)[2]: text for file, text in PARCELS.items() if file.startswith(f"src/{name}/")})
    got = ask("wymień wszystkie consumery", folder=home)
    assert {(one["n"], one["s"].lower()) for one in got["items"]} == {("HoldPaymentConsumer", "payments"), ("WelcomeMailConsumer", "notifications")}
    assert next(one for one in got["items"] if one["n"] == "HoldPaymentConsumer")["from"][0]["by"][0]["n"] == "ParcelsController.Register"


def test_other_languages(ask, tmp_path):
    code = made(tmp_path / "mixed", {
        "billing/package.json": "{}", "billing/src/invoice.listener.ts": "export class InvoiceListener {\n  @EventPattern('order.paid')\n  handle(event) {\n    this.client.emit('invoice.made', event)\n  }\n}\n",
        "orders/pyproject.toml": "", "orders/app.py": "def pay(bus, order):\n    bus.publish('order.paid', order)\n",
    })
    one, = ask("list every listener", folder=code)["items"]
    assert (one["n"], one["s"]) == ("InvoiceListener", "billing")
    assert one["from"][0]["m"] == "order.paid" and one["from"][0]["by"][0]["s"] == "orders" and [to["m"] for to in one["to"]] == ["invoice.made"]


def test_nothing_is_invented_when_the_code_has_no_such_thing(ask):
    assert ask("opisz wszystkie sagi")["items"] == [] and ask("dzięki")["items"] == []


@pytest.mark.parametrize("text, kind", [
    ("wytłumacz mi wszystkich 15 consumerów", "consumer"), ("mam 15 consumentow w mikroserwisach, co robi kazdy", "consumer"), ("co kazddy cosument robi", "consumer"),
    ("explain every background service", "worker"), ("list all endpoints of the orders service", "endpoint"), ("opisz każdy mikroserwis", "module"), ("dlaczego to nie działa", ""),
])
def test_the_kind_is_heard_also_with_typing_mistakes(text, kind):
    assert every.kind_of(text) == kind
