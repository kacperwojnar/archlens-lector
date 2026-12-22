"""Short change briefs and narrow chat answers come from the model."""
from archlens.analyzer import build_model
from archlens.enrich import attach
from archlens.explain import answer_question, brief_markdown, change_brief, walk_change
from archlens.gitscope import resolve_scope

from .shop import mixed_change, seed


def model_for(repo, kind="worktree"):
    info, scope = resolve_scope(str(repo), kind, network=False)
    model = build_model(info, scope)
    attach(model, info, scope, network=False)
    return model


def test_brief_lists_clusters_until_notes_exist(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    brief = change_brief(model)
    text = brief_markdown(brief)
    assert brief["explained"] is False
    assert brief["walked"] is True
    assert "not an explanation yet" not in text
    assert any("cancel" in (step["title"] + step["text"]).lower() for step in brief["steps"])
    assert any("OrderCancelled" in step["text"] for step in brief["steps"])
    assert any(step.get("picture") == "message-consumer" for step in brief["steps"])
    assert brief["checked"] is True
    assert all(step.get("code") for step in brief["steps"] if step.get("picture") == "request-path")
    assert "Open the map" in text


def test_brief_uses_notes_in_order(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    model["notes"] = {
        "goal": "Customers can cancel an order.",
        "summary": "Cancel now publishes a refund.",
        "notes": [
            {"id": "n1", "title": "Cancel endpoint", "text": "A customer can cancel.",
             "before": "There was no cancel.", "after": "POST cancel exists.",
             "code": ["+ Cancel"], "why": "Starts the flow."},
            {"id": "n2", "title": "Refund", "text": "The worker refunds.",
             "before": "Nothing consumed a cancel.", "after": "The worker refunds.",
             "code": ["+ Consume"], "why": "Closes the order."},
        ],
        "groups": [{"id": "g2", "title": "Rename", "kind": "unrelated", "fitsGoal": False,
                    "suggestSplit": True, "why": "Not part of cancel."}],
    }
    brief = change_brief(model)
    text = brief_markdown(brief)
    assert brief["explained"] is True
    assert text.index("Cancel endpoint") < text.index("Refund")
    assert "Before: There was no cancel." in text
    assert "Does not fit the goal" in text
    answer = answer_question(model, "Explain this change")
    assert answer and "Cancel endpoint" in answer["answer"]
    asked = answer_question(model, "could you explain what kind of changes have we here?")
    assert asked and "Cancel endpoint" in asked["answer"]
    assert "Paste the prompt" not in asked["answer"]
    assert brief["checked"] is True
    assert brief["steps"][0]["picture"] == "before-after"


def test_check_rejects_a_line_that_is_not_in_the_change(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    model["notes"] = {
        "goal": "Customers can cancel an order.",
        "summary": "Cancel works.",
        "notes": [
            {"id": "n1", "title": "Cancel", "text": "Cancel exists.", "code": ["+ Cancel"]},
            {"id": "n2", "title": "Cancel", "text": "Same step again.", "code": ["+ invented line"]},
        ],
    }
    brief = change_brief(model)
    assert brief.get("repaired") is True
    assert len(brief["steps"]) == 1
    assert brief["steps"][0]["title"] == "Cancel"
    assert brief["checked"] is True


def test_repair_replaces_a_missing_line_from_the_target(repo):
    seed(repo)
    mixed_change(repo)
    model = model_for(repo)
    model["notes"] = {
        "goal": "Customers can cancel an order.",
        "summary": "Cancel works.",
        "notes": [{"id": "n1", "title": "Cancel method", "text": "Cancel exists.",
                   "targets": ["Cancel"], "code": ["+ invented line"]}],
    }
    brief = change_brief(model)
    assert brief["repaired"] is True
    assert "invented" not in (brief["steps"][0].get("code") or "")
    assert brief["steps"][0]["code"]
    assert brief["checked"] is True


def test_chat_answers_consumers_from_the_model(repo):
    seed(repo)
    model = model_for(repo, "none")
    answer = answer_question(model, "Who consumes OrderPlaced?")
    assert answer and "OrderPlaced" in answer["answer"]
    assert answer_question(model, "Tell me a story about the weather") is None
    named = answer_question(model, "What does OrderPlacedConsumer do?")
    assert named and "OrderPlaced" in named["answer"]


def test_changed_methods_that_call_each_other_do_not_loop():
    def method(name, *calls):
        return {"id": name, "name": name, "kind": "method", "status": "modified", "calls": [["", "", 0, "", callee] for callee in calls]}

    steps = walk_change({"types": [], "members": [method("again", "again"), method("ping", "pong"), method("pong", "ping")]})
    assert [step["title"] for step in steps] == ["again", "ping", "pong"]
