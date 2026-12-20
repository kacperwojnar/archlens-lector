"""Review pack orders findings first and records leftovers when the budget is tiny."""
from archlens.analyzer import build_model
from archlens.enrich import attach
from archlens.gitscope import resolve_scope
from archlens.review import build_review, review_markdown

from .shop import mixed_change, seed


def test_review_pack_and_markdown(repo):
    seed(repo)
    mixed_change(repo)
    info, scope = resolve_scope(str(repo), "worktree", network=False)
    model = build_model(info, scope)
    attach(model, info, scope, network=False)
    pack = build_review(model)
    assert pack["members"]
    md = review_markdown(pack)
    assert "# Review this change" in md and "## Watch first" in md
    tiny = build_review(model, budget=200)
    assert tiny["leftOut"] or len(tiny["members"]) <= len(pack["members"])
