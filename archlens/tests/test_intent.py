"""Intent: a question in somebody's own words becomes the scene they meant."""
import pytest

from archlens.workspace import Workspace

from .billing import cancel_change, seed_billing

WHOLE, WORK = {"scope": "none"}, {"scope": "worktree"}
INVOICE, STATUS, SAGA = "csharp:Billing.Domain.Invoice", "csharp:Billing.Domain.InvoiceStatus", "csharp:Billing.Payments.InvoiceSaga"
GATE = "csharp:Billing.Api.InvoicesController::"


@pytest.fixture(scope="module")
def ws(tmp_path_factory):
    from .conftest import run_git

    root = tmp_path_factory.mktemp("asked")
    run_git(root, "init", "-q", "-b", "main")
    run_git(root, "config", "user.email", "dev@example.invalid")
    run_git(root, "config", "user.name", "dev")
    seed_billing(root)
    cancel_change(root)
    return Workspace(str(root), network=False)


@pytest.mark.parametrize("question, first", [
    ("gdzie są faktury", "thing:" + INVOICE), ("pokaż mi faktury w aplikacji", "thing:" + INVOICE), ("where are the invoices", "thing:" + INVOICE), ("Invoice", "thing:" + INVOICE),
    ("jak żyje faktura", "life:" + STATUS), ("statusy faktury", "life:" + STATUS), ("saga", "life:" + SAGA),
    ("kto może zatwierdzić fakturę", f"access:{GATE}Approve(Guid)"), ("who can approve an invoice", f"access:{GATE}Approve(Guid)"),
    ("co się dzieje po wysłaniu faktury", f"way:{GATE}Submit(Guid)"),
    ("kto komu wysyła wiadomości", "mail"), ("gdzie są zapisywane dane", "store"), ("oprowadź mnie", "tour"),
])
def test_the_first_reading_is_the_one_that_was_meant(ws, question, first):
    got = ws.understand(WHOLE, question, "pl")
    assert got["readings"][0]["id"] == first, [r["id"] for r in got["readings"]]
    assert got["enter"]


def test_a_typing_slip_does_not_matter(ws):
    assert ws.understand(WHOLE, "gdzie sa fakturyy", "pl")["readings"][0]["id"] == "thing:" + INVOICE


def test_it_says_which_words_it_used_and_which_it_does_not_know(ws):
    got = ws.understand(WHOLE, "gdzie są faktury", "pl")
    assert got["readings"][0]["from"] == ["faktury"] and got["unknown"] == []
    lost = ws.understand(WHOLE, "co z kurierem", "pl")
    assert lost["readings"] == [] and lost["unknown"] == ["kurierem"] and not lost["enter"]


def test_a_question_about_the_change_keeps_to_the_change(ws):
    got = ws.understand(WORK, "co się zmieniło w fakturach", "pl")
    assert any(r.get("only") == "changed" or r["kind"] == "ripple" for r in got["readings"])


def test_a_question_for_a_person_goes_to_lector(ws):
    got = ws.understand(WHOLE, "dlaczego faktura ma dwa statusy", "pl")
    assert got["explain"] and not got["enter"]


def test_a_picked_place_is_what_this_means(ws):
    got = ws.understand(WHOLE, "co się stanie jak to zmienię", "pl", at=[INVOICE])
    assert got["readings"][0]["id"] == "ripple:" + INVOICE


@pytest.mark.parametrize("question", ["", "   ", "?!", "a", "🙂", "x" * 4000, "od do", "(((", "\\d+", "gdzie jest"])
def test_no_question_breaks_it(ws, question):
    got = ws.understand(WHOLE, question, "pl")
    assert isinstance(got["readings"], list) and isinstance(got["unknown"], list)
