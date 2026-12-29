"""archlens command line.

    archlens serve  [REPO] [--default] [--port 7317] [--no-open]  interactive app: choose the project and the change
    archlens export [REPO] [--scope S ...] [-o archlens.html]   one self-contained HTML file
    archlens model  [REPO] [--scope S ...] [-o model.json]      the raw model as JSON
    archlens digest [REPO] [--scope S ...]                      the change, written for an AI reviewer
    archlens notes  [REPO] [--scope S ...] --set notes.json     store the AI's notes for the map
    archlens outbox [--remove ID ...]                           packs picked on the map, waiting for Lector
    archlens lector [REPO] [--scope S ...] -o project.json      a project document for the Lector lesson app
    archlens groups [REPO] [--scope S ...] [-o clusters.json]   deterministic clusters of the change
    archlens describe [REPO] [--scope S ...] [-o pr.md]         grouped PR description from stored notes
    archlens review [REPO] [--scope S ...] [-o review.md]       review pack with blast radius and rule findings
    archlens explain [REPO] [--scope S ...]                     short explanation of the change, for chat
    archlens mcp    [REPO] [--scope S ...]                      stdio MCP server for architecture questions

Scopes: none | worktree (default) | staged | branch | pr --pr N | range --base A [--head B]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from .gitscope import GitError, resolve_scope


def _scope_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("repo", nargs="?", default=".", help="repository or folder to analyze (default: current)")
    p.add_argument("--scope", default="worktree", choices=["none", "worktree", "staged", "branch", "pr", "range"],
                   help="which changes to overlay (default: worktree = uncommitted changes)")
    p.add_argument("--pr", type=int, help="pull request number for --scope pr (fetched as pull/N/head)")
    p.add_argument("--base", help="base ref: target branch for branch/pr, first ref for range")
    p.add_argument("--head", help="head ref for range (default: working tree)")
    p.add_argument("--no-fetch", action="store_true", help="for --scope pr: use refs already fetched")
    p.add_argument("--no-network", action="store_true", help="do not call the GitHub API for PR title and body")
    p.add_argument("--hub-threshold", type=int, default=4, help="split clusters joined only through a hub used more than this")


def _build(args) -> tuple:
    from .analyzer import build_model
    from .notes import scope_key

    info, scope = resolve_scope(args.repo, args.scope, pr=args.pr, base=args.base, head=args.head,
                                fetch=not args.no_fetch, network=not getattr(args, "no_network", False))
    args._scope = scope
    args._info = info
    return info, scope_key(args.scope, args.pr, args.base, args.head), build_model(info, scope)


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(prog="archlens", description="Architecture map with a change overlay.")
    sub = parser.add_subparsers(dest="cmd", required=True)

    serve = sub.add_parser("serve", help="run the interactive app")
    serve.add_argument("repo", nargs="?", default="", help="repository to open (default: the default project, or the current folder when none was chosen)")
    serve.add_argument("--default", action="store_true", help="make this repository the default project")
    serve.add_argument("--port", type=int, default=7317)
    serve.add_argument("--host", default="127.0.0.1", help="the address to listen on; other names it is opened under go in ARCHLENS_HOSTS")
    serve.add_argument("--no-open", action="store_true", help="do not open a browser")

    export = sub.add_parser("export", help="write a self-contained HTML file")
    _scope_args(export)
    export.add_argument("-o", "--output", default="archlens.html")
    export.add_argument("--drawings", action="store_true", help="include the drawings agents made on this map and the use cases a model wrote (they may quote a conversation)")

    model = sub.add_parser("model", help="write the model as JSON")
    _scope_args(model)
    model.add_argument("-o", "--output", default="-")

    dig = sub.add_parser("digest", help="print the change as plain text for an AI reviewer")
    _scope_args(dig)
    dig.add_argument("-o", "--output", default="-")

    notes = sub.add_parser("notes", help="store, show or clear the AI notes drawn on the map")
    _scope_args(notes)
    group = notes.add_mutually_exclusive_group(required=True)
    group.add_argument("--set", metavar="FILE", help="notes JSON to store ('-' reads stdin)")
    group.add_argument("--show", action="store_true")
    group.add_argument("--clear", action="store_true")

    lek = sub.add_parser("lector", help="write a Lector project document: exact atlas, traces and the change")
    _scope_args(lek)
    lek.add_argument("--existing", help="the project document Lector has now (JSON), to keep the prose an AI wrote")
    lek.add_argument("-o", "--output", default="-", help="project document (default: stdout)")
    lek.add_argument("--inbox", help="also write the change as a Lector inbox item to this file")

    ob = sub.add_parser("outbox", help="list the packs picked on the map and waiting for Lector (~/.archlens/outbox)")
    ob.add_argument("repo", nargs="?", default=".", help="ignored: the outbox is shared by every repository")
    ob.add_argument("--remove", nargs="*", help="ids to move to outbox/sent once they are in Lector")

    grp = sub.add_parser("groups", help="print deterministic clusters of the change as JSON")
    _scope_args(grp)
    grp.add_argument("-o", "--output", default="-")

    desc = sub.add_parser("describe", help="render a grouped pull-request description from stored notes")
    _scope_args(desc)
    desc.add_argument("-o", "--output", default="-")

    rev = sub.add_parser("review", help="write a review pack: blast radius, siblings and rule findings")
    _scope_args(rev)
    rev.add_argument("-o", "--output", default="-")
    rev.add_argument("--json", action="store_true", help="write JSON instead of Markdown")

    exp = sub.add_parser("explain", help="print a short explanation of the change, for a chat")
    _scope_args(exp)
    exp.add_argument("-o", "--output", default="-")
    exp.add_argument("--json", action="store_true", help="write the brief as JSON")

    mcp = sub.add_parser("mcp", help="run a stdio MCP server so an agent in a chat can query the map and draw on it")
    _scope_args(mcp)

    args = parser.parse_args(argv)
    try:
        if args.cmd == "serve":
            from .server import serve as run

            run(os.path.abspath(args.repo) if args.repo else "", args.host, args.port, open_browser=not args.no_open, default=args.default)
            return 0
        from . import notes as notes_mod

        if args.cmd == "outbox":
            if args.remove:
                print(f"moved {notes_mod.outbox_remove(None, args.remove)} to {notes_mod.outbox_dir()}\\sent")
            else:
                print(json.dumps(notes_mod.outbox_list(), ensure_ascii=False))
            return 0
        if args.cmd == "mcp":
            from .mcp_server import serve_mcp

            serve_mcp(os.path.abspath(args.repo), scope=args.scope, pr=args.pr, base=args.base, head=args.head,
                      network=not args.no_network)
            return 0
        info, key, data = _build(args)
        from .enrich import attach

        attach(data, info, args._scope, key=key, network=not args.no_network,
               hub_threshold=getattr(args, "hub_threshold", 4))
        if args.cmd == "notes":
            if args.clear:
                print("notes removed" if notes_mod.clear_notes(info.root, key) else "no notes stored")
            elif args.show:
                stored = notes_mod.load_notes(info.root, key, data)
                print(json.dumps(stored, ensure_ascii=False, indent=2) if stored else "no notes stored")
            else:
                raw = sys.stdin.read() if args.set == "-" else open(args.set, encoding="utf-8").read()
                path = notes_mod.save_notes(info.root, key, data, json.loads(raw))
                print(f"stored notes for scope '{key}' in {path}")
            return 0
        if args.cmd == "lector":
            from .lector import inbox_doc, project_doc, unified_diff

            existing = None
            if args.existing:
                raw = json.load(open(args.existing, encoding="utf-8"))
                existing = raw.get("data", raw) if isinstance(raw, dict) else None
            doc = project_doc(data, existing, notes_mod.load_notes(info.root, key, data),
                              unified_diff(info.root, args._scope) if data.get("summary") else "")
            text = json.dumps(doc, ensure_ascii=False, indent=1)
            if args.output == "-":
                sys.stdout.write(text)
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
                a = doc["atlas"]
                print(f"wrote {args.output}: {len(a['areas'])} areas, {len(a['entries'])} entry points with traces, "
                      f"{len(a['flows'])} flows" + (f", change with {len(doc['changes']['notes'])} notes" if doc.get("changes") else ""))
            if args.inbox:
                item = inbox_doc(doc)
                if item:
                    with open(args.inbox, "w", encoding="utf-8") as fh:
                        json.dump(item, fh, ensure_ascii=False, indent=1)
                    print(f"wrote {args.inbox}: lesson '{item['title']}'")
            return 0
        if args.cmd == "groups":
            text = json.dumps(data.get("clusters") or {}, ensure_ascii=False, indent=2)
            if args.output == "-":
                sys.stdout.write(text + ("" if text.endswith("\n") else "\n"))
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
            return 0
        if args.cmd == "describe":
            from .describe import describe_change

            text = describe_change(data, data.get("notes"))
            if args.output == "-":
                sys.stdout.write(text)
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
            return 0
        if args.cmd == "explain":
            from .explain import brief_markdown, change_brief

            brief = change_brief(data)
            text = json.dumps(brief, ensure_ascii=False, indent=2) if args.json else brief_markdown(brief)
            if args.output == "-":
                sys.stdout.write(text)
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
            return 0
        if args.cmd == "review":
            from .review import build_review, review_markdown

            pack = build_review(data)
            text = json.dumps(pack, ensure_ascii=False, indent=2) if args.json or str(args.output).endswith(".json") \
                else review_markdown(pack)
            if args.output == "-":
                sys.stdout.write(text)
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
            return 0
        if args.cmd in ("model", "digest"):
            text = notes_mod.digest(data) if args.cmd == "digest" else json.dumps(data, ensure_ascii=False)
            if args.output == "-":
                sys.stdout.write(text)
            else:
                with open(args.output, "w", encoding="utf-8") as fh:
                    fh.write(text)
            return 0
        data["notes"] = notes_mod.load_notes(info.root, key, data)
        from .export import export_board, write_html

        write_html(data, args.output, export_board(data, info.root if args.drawings else ""))
        s = data.get("summary")
        detail = ""
        if s:
            detail = (f" — {s['types']['added']} added, {s['types']['modified']} modified, "
                      f"{s['types']['removed']} removed types")
        print(f"wrote {args.output}: {len(data['types'])} types in {len(data['modules'])} modules{detail}")
        return 0
    except GitError as exc:
        print(f"archlens: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
