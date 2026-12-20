"""Attach clusters, goal, rule findings and stored notes to a built model."""
from __future__ import annotations

from .categorize import cluster_changes
from .goal import change_goal
from .notes import load_notes, scope_key
from .explain import walk_change
from .rules import findings_as_notes, run_rules


def attach(model: dict, info, scope, *, key: str | None = None, network: bool = True,
           hub_threshold: int = 4) -> dict:
    model["goal"] = change_goal(info.root, scope, info.remote, network=network) if info.is_git else {
        "title": "", "body": "", "commits": [], "text": scope.label, "source": ["scope"]}
    model["clusters"] = cluster_changes(model, hub_threshold=hub_threshold)
    model["findings"] = run_rules(model)
    model["walk"] = walk_change(model)
    model["ruleNotes"] = findings_as_notes(model["findings"])
    if info.is_git:
        model["notes"] = load_notes(info.root, key or scope_key(scope.kind, (scope.info or {}).get("pr"),
                                                             (scope.info or {}).get("base"),
                                                             (scope.info or {}).get("head")), model)
    return model
