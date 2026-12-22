"""Lenses and places: what archlens reads out of the code by itself, and how words and edits find their place on the map."""
import pytest

from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing
from .conftest import run_git, write

WORK = {"scope": "worktree"}


@pytest.fixture
def billing(repo):
    seed_billing(repo)
    cancel_change(repo)
    return Workspace(str(repo), network=False)


def arrows(d):
    name = {n["id"]: n["label"] for n in d["nodes"]}
    return {(name[e["from"]], e.get("label") or "", name[e["to"]]) for e in d["edges"]}


def lens(ws, kind, scope=WORK, lang="en"):
    found = next(x for x in ws.lenses(scope, lang) if x["id"].startswith(kind))
    return ws.lens(scope, found["id"], lang)


def test_each_lens_is_there_and_the_code_confirms_it(billing):
    ids = [x["id"].split(":")[0] for x in billing.lenses(WORK)]
    assert ids == ["change", "states", "states", "events", "roles", "object"]
    for x in billing.lenses(WORK):
        d = billing.lens(WORK, x["id"])
        assert d["count"]["none"] == 0 and d["steps"], x["id"]
        assert all(n["places"] for n in d["nodes"] if n["kind"] not in ("idea", "role")), x["id"]


def test_states_of_a_saga(billing):
    got = arrows(lens(billing, "states:csharp:Billing.Payments.InvoiceSaga"))
    assert got == {("Start", "InvoiceSubmitted", "AwaitingApproval"), ("AwaitingApproval", "InvoiceApproved", "AwaitingPayment"),
                   ("AwaitingPayment", "PaymentReceived", "End"), ("AwaitingPayment", "PaymentOverdue", "Overdue"), ("Overdue", "PaymentReceived", "End")}


def test_states_of_an_enum_with_the_new_one_marked(billing):
    d = lens(billing, "states:csharp:Billing.Domain.InvoiceStatus")
    assert ("Submitted", "Approve", "Approved") in arrows(d)
    assert ("any state", "Cancel, not from Paid", "Cancelled") in arrows(d)
    assert [n["label"] for n in d["nodes"] if n.get("change") == "added"] == ["Cancelled"]


def test_events_show_the_message_nobody_hears(billing):
    got = arrows(lens(billing, "events"))
    assert ("InvoiceService", "Cancel", "InvoiceCancelled") in got
    assert not [a for a in got if a[0] == "InvoiceCancelled"]
    assert ("InvoiceApproved", "", "InvoiceSaga") in got


def test_roles_split_the_doors_by_who_may_open_them(billing):
    got = {(a, b) for a, _, b in arrows(lens(billing, "roles"))}
    assert ("Accountant", "POST /{id}/submit") in got and ("Manager", "POST /{id}/approve") in got
    assert ("Any signed-in user", "POST /{id}/cancel") in got and ("Anyone", "POST /paid") in got


def test_one_domain_object_across_the_application(billing):
    d = lens(billing, "object:csharp:Billing.Domain.Invoice")
    assert {"InvoicesController", "InvoiceRepository", "InvoiceSaga", "InvoiceCancelled", "invoices.tsx"} <= {n["label"] for n in d["nodes"]}
    assert d["form"] == "lanes" and all(n["lane"] for n in d["nodes"])


def test_the_change_as_one_way_through_the_code(billing):
    d = lens(billing, "change", lang="pl")
    assert ("POST /api/invoices/{id}/cancel", "", "InvoiceService.Cancel") in arrows(d)
    assert ("Invoice.Cancel", "", "InvoiceStatus.Cancelled") in arrows(d)
    assert d["title"] == "Ta zmiana"


def test_no_change_and_no_lens_that_has_nothing_to_show(repo):
    write(repo, "app.py", "def add(a, b):\n    return a + b\n")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "one function")
    ws = Workspace(str(repo), network=False)
    assert ws.lenses(WORK) == [] and ws.lens(WORK, "events") is None and ws.lens(WORK, "states:Nothing") is None


def test_an_edit_finds_the_member_it_wrote(billing):
    look = billing.look(WORK)
    names = [p["name"] for p in look.edited("Billing.Api/InvoiceService.cs", ["        invoice.Cancel();", "        await bus.Publish(new InvoiceCancelled(invoice.Id));"])]
    assert names == ["InvoiceService.Cancel"]
    # lines that are no longer there: the changed places of the file
    assert [p["name"] for p in look.edited("Billing.Domain/Invoice.cs", ["        something.Else();"])] != []
    assert look.edited("README.md", ["# nothing on the map"]) == []


def test_names_in_a_message_find_their_places(billing):
    look = billing.look(WORK)
    text = "`Invoice.Cancel` sets the state, but InvoiceSaga never hears of it. Nothing else in This Sentence is code."
    assert [p["name"] for p in look.mentions(text)] == ["Invoice.Cancel", "InvoiceSaga"]


def test_a_new_edit_changes_the_model(billing, repo):
    before = billing.stamp(WORK)
    write(repo, "Billing.Contracts/Messages.cs", "public record Different(int X);\n")
    assert billing.stamp(WORK) != before
    assert billing.look(WORK).resolve("Different") and not billing.look(WORK).resolve("InvoiceCancelled")
