"""Deterministic clusters of a change: which pieces belong together, and facts that need no AI.

Nodes are every changed member, every changed type that has no changed member, and every changed file
that has no symbols (configuration, docs, assets). Two nodes are linked when the model already links
them: a call, a published message the other consumes, inheritance, the same type, a newly added
symbol used by the other, or a frontend call whose route matches a backend endpoint.

Connected components are candidate clusters. A type that many changed nodes touch (a DbContext, a
logger) is treated as a hub: links that exist only through that hub are dropped, so one shared type
does not merge unrelated work. The hub threshold is a parameter.
"""
from __future__ import annotations

import posixpath
import re
from collections import defaultdict

TEST_PATH = re.compile(
    r"(^|/)([^/]*Tests?[^/]*|test_[^/]+\.py|[^/]+\.(spec|test)\.[jt]sx?|__tests__)(/|$)", re.I)
INFRA_PATH = re.compile(
    r"(^|/)(Dockerfile[^/]*|docker-compose[^/]*|compose\.ya?ml|Caddyfile|nginx\.conf|"
    r".*\.github/workflows/.*|\.gitlab-ci\.yml|azure-pipelines.*|Jenkinsfile|"
    r"k8s/.*|deploy/.*|helm/.*|.*\.tf)$", re.I)
CONFIG_PATH = re.compile(
    r"(^|/)(appsettings[^/]*\.json|\.env(\.example)?|launchSettings\.json|"
    r"web\.config|app\.config|.*\.config)$", re.I)
DEPS_PATH = re.compile(r"(^|/)([^/]+\.csproj|package\.json|pyproject\.toml|go\.mod|pom\.xml|"
                       r"build\.gradle(\.kts)?|requirements\.txt)$", re.I)
MIGRATION_PATH = re.compile(
    r"(^|/)(Migrations/.*|.*Migration.*\.cs|.*ModelSnapshot\.cs|.*\.sql)$", re.I)
DOCS_PATH = re.compile(r"(^|/)(.*\.(md|rst|adoc)|docs?/.*|LICENSE|CHANGELOG.*)$", re.I)
GENERATED_PATH = re.compile(
    r"(^|/)(.*\.(lock|Designer\.cs)|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|"
    r"poetry\.lock|.*\.min\.(js|css)|.*\.g\.cs)$", re.I)
ROUTE_CALL = re.compile(
    r"""(?:api|fetch|axios(?:\.\w+)?|http\.(?:get|post|put|delete|patch))\s*\(\s*['"`]([^'"`]+)['"`]""",
    re.I)
WS = re.compile(r"\s+")
PUBLIC = {"public", "export", "pub"}


def _norm_ws(text: str) -> str:
    return WS.sub("", text or "")


def _file_text(model: dict, path: str, base: bool = False) -> str:
    store = (model.get("otherBaseText") if base else model.get("otherText")) or {}
    if path in store:
        return store[path]
    texts = model.get("baseText" if base else "text") or {}
    return texts.get(path) or ""


def _changed_files(model: dict) -> list[dict]:
    files = [f for f in model.get("files") or [] if f.get("status")]
    return files + list(model.get("otherChanges") or [])


def _is_test(path: str, module: dict | None) -> bool:
    if module and module.get("test"):
        return True
    return bool(TEST_PATH.search(path.replace("\\", "/")))


def _path_tags(path: str) -> list[str]:
    p = path.replace("\\", "/")
    tags = []
    if TEST_PATH.search(p):
        tags.append("tests")
    if INFRA_PATH.search(p) or p.lower().endswith("dockerfile"):
        tags.append("infra")
    if CONFIG_PATH.search(p):
        tags.append("config")
    if DEPS_PATH.search(p):
        tags.append("deps")
    if MIGRATION_PATH.search(p):
        tags.append("migrations")
    if DOCS_PATH.search(p):
        tags.append("docs")
    if GENERATED_PATH.search(p):
        tags.append("generated")
    return tags


def _deps_changed(path: str, model: dict) -> bool:
    if not DEPS_PATH.search(path.replace("\\", "/")):
        return False
    head, base = _file_text(model, path), _file_text(model, path, base=True)
    if not head and not base:
        return True
    ver = re.compile(r"""(?:Version|version)\s*[=:]\s*["']?[\w.*^~<>=-]+""")
    return bool(ver.search(head) or ver.search(base) or "PackageReference" in (head + base)
                or '"dependencies"' in (head + base) or "require " in (head + base))


def _format_only_member(m: dict, model: dict) -> bool:
    if m.get("status") != "modified":
        return False
    head = (model.get("text") or {}).get(m.get("file") or "")
    base = (model.get("baseText") or {}).get(m.get("baseFile") or "")
    if not head or not base:
        return False
    h = "\n".join(head.split("\n")[m["line"] - 1 : m["end"]])
    b = "\n".join(base.split("\n")[m["baseLine"] - 1 : m["baseEnd"]])
    return _norm_ws(h) == _norm_ws(b) and h != b


def _format_only_file(path: str, model: dict) -> bool:
    head, base = _file_text(model, path), _file_text(model, path, base=True)
    return bool(head and base and head != base and _norm_ws(head) == _norm_ws(base))


def _rename_member(m: dict, members: dict, model: dict) -> bool:
    if m.get("renamedFrom") or m.get("movedFrom"):
        return True
    if m.get("status") not in ("added", "removed"):
        return False
    body = _member_body(m, model)
    if not body:
        return False
    want = "removed" if m["status"] == "added" else "added"
    for other in members.values():
        if other["id"] == m["id"] or other.get("status") != want:
            continue
        if other.get("t") == m.get("t") and _member_body(other, model) == body:
            return True
    return False


def _member_body(m: dict, model: dict) -> str:
    if m.get("status") == "removed":
        text = (model.get("baseText") or {}).get(m.get("baseFile") or "")
        start, end = m.get("baseLine") or m.get("line"), m.get("baseEnd") or m.get("end")
    else:
        text = (model.get("text") or {}).get(m.get("file") or "")
        start, end = m.get("line"), m.get("end")
    if not text or not start:
        return ""
    return _norm_ws("\n".join(text.split("\n")[start - 1 : end]))


def _still_referenced(mid: str, name: str, model: dict) -> bool:
    for m in model.get("members") or []:
        if m.get("status") == "removed":
            continue
        for c in m.get("calls") or []:
            if c[4] == mid or (c[0] == name and not c[4]):
                return True
    return False


def _api_surface(m: dict, t: dict | None) -> bool:
    if m.get("kind") == "endpoint" or m.get("ep") or m.get("pub"):
        return True
    if t and (t.get("consumes") or "message" in (t.get("stereo") or []) or "endpoints" in (t.get("stereo") or [])):
        return True
    mods = set(m.get("mods") or [])
    return bool(mods & PUBLIC) and m.get("kind") in ("method", "function", "property", "endpoint")


def _routes_in(text: str) -> set[str]:
    found = set()
    for m in ROUTE_CALL.finditer(text or ""):
        path = m.group(1).split("?")[0]
        if path.startswith("/") or path.startswith("http"):
            found.add(re.sub(r"^https?://[^/]+", "", path) or path)
    return found


def _endpoint_routes(model: dict) -> dict[str, list[str]]:
    """route string -> member ids that define it."""
    out: dict[str, list[str]] = defaultdict(list)
    for m in model.get("members") or []:
        for verb, route in m.get("ep") or []:
            out[route].append(m["id"])
            if not route.startswith("/"):
                out["/" + route].append(m["id"])
    return out


class _UF:
    def __init__(self, ids):
        self.p = {i: i for i in ids}

    def find(self, x):
        while self.p[x] != x:
            self.p[x] = self.p[self.p[x]]
            x = self.p[x]
        return x

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[rb] = ra


def _nodes(model: dict) -> list[dict]:
    types = {t["id"]: t for t in model.get("types") or []}
    members = {m["id"]: m for m in model.get("members") or []}
    modules = {m["id"]: m for m in model.get("modules") or []}
    nodes = []
    covered_types = set()
    covered_files = set()
    for m in model.get("members") or []:
        if not m.get("status"):
            continue
        t = types.get(m["t"])
        nodes.append({"id": m["id"], "kind": "member", "member": m, "type": t,
                      "file": m.get("file"), "module": (t or {}).get("module")})
        covered_types.add(m["t"])
        if m.get("file"):
            covered_files.add(m["file"])
    for t in model.get("types") or []:
        if not t.get("status") or t["id"] in covered_types:
            continue
        nodes.append({"id": t["id"], "kind": "type", "member": None, "type": t,
                      "file": t.get("file"), "module": t.get("module")})
        if t.get("file"):
            covered_files.add(t["file"])
    for f in _changed_files(model):
        path = f["path"]
        if path in covered_files:
            continue
        # a source file whose symbols did not change still belongs in the graph as a file node
        nodes.append({"id": "file:" + path, "kind": "file", "member": None, "type": None,
                      "file": path, "module": f.get("module"), "change": f})
    for n in nodes:
        n["mod"] = modules.get(n.get("module") or "")
    return nodes


def _links(model: dict, nodes: list[dict]) -> list[tuple[str, str, str]]:
    """Undirected links (a, b, via) between node ids. `via` is a type id when the link goes through a type."""
    by_id = {n["id"]: n for n in nodes}
    types = {t["id"]: t for t in model.get("types") or []}
    members = {m["id"]: m for m in model.get("members") or []}
    node_of_member = {n["id"]: n["id"] for n in nodes if n["kind"] == "member"}
    node_of_type = {}
    for n in nodes:
        if n["kind"] == "type":
            node_of_type[n["id"]] = n["id"]
        elif n["kind"] == "member" and n["type"]:
            node_of_type.setdefault(n["type"]["id"], n["id"])
    file_nodes = {n["file"]: n["id"] for n in nodes if n["kind"] == "file"}
    links = []

    def add(a, b, via=""):
        if a and b and a != b and a in by_id and b in by_id:
            links.append((a, b, via))

    # same type: every changed member of a type belongs together
    by_type: dict[str, list[str]] = defaultdict(list)
    for n in nodes:
        if n["kind"] == "member" and n["type"]:
            by_type[n["type"]["id"]].append(n["id"])
        elif n["kind"] == "type":
            by_type[n["id"]].append(n["id"])
    for ids in by_type.values():
        for i in ids[1:]:
            add(ids[0], i)

    consumers: dict[str, list[str]] = defaultdict(list)
    for t in model.get("types") or []:
        for msg, _ in t.get("consumes") or []:
            consumers[msg].append(t["id"])

    for n in nodes:
        m = n.get("member")
        if not m:
            continue
        for c in m.get("calls") or []:
            target = c[4]
            if target and target in node_of_member:
                add(n["id"], target, members.get(target, {}).get("t") or "")
            elif c[5] and c[5] in node_of_type:
                add(n["id"], node_of_type[c[5]], c[5])
        for msg, _ in m.get("pub") or []:
            for cid in consumers.get(msg, []):
                add(n["id"], node_of_type.get(cid), cid)
        t = n.get("type")
        if t:
            for _name, tid, _rel in t.get("bases") or []:
                if tid:
                    add(n["id"], node_of_type.get(tid), tid)

    # a symbol added in one place and used in another (already covered by calls; also type-level uses)
    for e in model.get("edges") or []:
        if not set(e.get("k") or []) & {"uses", "inherits", "implements", "calls", "message"}:
            continue
        a, b = node_of_type.get(e["s"]), node_of_type.get(e["t"])
        add(a, b, e["t"])

    # frontend route strings to backend endpoints
    routes = _endpoint_routes(model)
    texts = {**(model.get("text") or {}), **(model.get("otherText") or {})}
    for n in nodes:
        path = n.get("file") or ""
        if not path.endswith((".ts", ".tsx", ".js", ".jsx", ".py")):
            continue
        for route in _routes_in(texts.get(path, "")):
            for mid in routes.get(route, []):
                add(n["id"], node_of_member.get(mid) or node_of_type.get(members.get(mid, {}).get("t")),
                    members.get(mid, {}).get("t") or "")

    # file nodes that share a directory with a changed symbol file
    for n in nodes:
        if n["kind"] != "file":
            continue
        folder = posixpath.dirname(n["file"] or "")
        for other in nodes:
            if other["id"] == n["id"] or not other.get("file"):
                continue
            if posixpath.dirname(other["file"]) == folder and folder:
                add(n["id"], other["id"])
        if n["file"] in file_nodes:
            pass
    return links


def _hub_types(model: dict, nodes: list[dict], links: list[tuple[str, str, str]], threshold: int) -> set[str]:
    types = {t["id"]: t for t in model.get("types") or []}
    touch: dict[str, set[str]] = defaultdict(set)
    for a, b, via in links:
        if via:
            touch[via].add(a)
            touch[via].add(b)
    hubs = set()
    for tid, users in touch.items():
        t = types.get(tid) or {}
        name = (t.get("name") or "").rsplit(".", 1)[-1]
        stereo = set(t.get("stereo") or [])
        named = name.endswith(("DbContext", "Db", "Logger", "Log")) or "db" in stereo
        if len(users) > threshold or (named and len(users) > max(2, threshold // 2)):
            hubs.add(tid)
    return hubs


def tag_node(node: dict, model: dict) -> list[str]:
    members = {m["id"]: m for m in model.get("members") or []}
    types = {t["id"]: t for t in model.get("types") or []}
    tags: list[str] = []
    path = (node.get("file") or "").replace("\\", "/")
    tags += _path_tags(path)
    if _is_test(path, node.get("mod")):
        if "tests" not in tags:
            tags.append("tests")
    if _deps_changed(path, model) and "deps" not in tags:
        tags.append("deps")
    m, t = node.get("member"), node.get("type")
    if m:
        if _rename_member(m, members, model) or (t and t.get("movedFrom")):
            tags.append("rename")
        if _format_only_member(m, model):
            tags.append("format-only")
        if m.get("status") == "removed":
            tags.append("removal")
            if _still_referenced(m["id"], m["name"], model):
                tags.append("still-referenced")
        if _api_surface(m, t):
            tags.append("api-surface")
    elif t:
        if t.get("movedFrom"):
            tags.append("rename")
        if t.get("status") == "removed":
            tags.append("removal")
        if t.get("consumes") or "endpoints" in (t.get("stereo") or []) or "message" in (t.get("stereo") or []):
            tags.append("api-surface")
    elif node["kind"] == "file":
        if _format_only_file(path, model):
            tags.append("format-only")
        ch = node.get("change") or {}
        if ch.get("status") == "D":
            tags.append("removal")
    # unique, stable order
    order = ["rename", "format-only", "tests", "infra", "config", "deps", "migrations", "docs",
             "generated", "removal", "still-referenced", "api-surface"]
    seen = []
    for tag in order:
        if tag in tags and tag not in seen:
            seen.append(tag)
    return seen


def cluster_changes(model: dict, hub_threshold: int = 4) -> dict:
    """Return {clusters: [...], hubThreshold, hubs} for the current change overlay."""
    if not model.get("summary"):
        return {"clusters": [], "hubThreshold": hub_threshold, "hubs": []}
    nodes = _nodes(model)
    if not nodes:
        return {"clusters": [], "hubThreshold": hub_threshold, "hubs": []}
    links = _links(model, nodes)
    hubs = _hub_types(model, nodes, links, hub_threshold)
    uf = _UF([n["id"] for n in nodes])
    for a, b, via in links:
        if via and via in hubs:
            continue
        uf.union(a, b)
    groups: dict[str, list[dict]] = defaultdict(list)
    for n in nodes:
        groups[uf.find(n["id"])].append(n)

    types = {t["id"]: t for t in model.get("types") or []}
    members = {m["id"]: m for m in model.get("members") or []}
    modules = {m["id"]: m for m in model.get("modules") or []}
    files = {f["path"]: f for f in _changed_files(model)}
    clusters = []
    for i, items in enumerate(sorted(groups.values(), key=lambda xs: (-len(xs), xs[0]["id"])), 1):
        tags, files_out, entries, messages, span = [], [], [], [], defaultdict(set)
        adds = dels = 0
        seen_files = set()
        node_out = []
        for n in items:
            nt = tag_node(n, model)
            for tag in nt:
                if tag not in tags:
                    tags.append(tag)
            path = n.get("file")
            if path and path not in seen_files:
                seen_files.add(path)
                rec = files.get(path) or {"path": path, "adds": 0, "dels": 0, "status": "M"}
                files_out.append({"path": path, "status": rec.get("status"), "adds": rec.get("adds") or 0,
                                  "dels": rec.get("dels") or 0})
                adds += rec.get("adds") or 0
                dels += rec.get("dels") or 0
            m, t = n.get("member"), n.get("type")
            if m:
                if m.get("kind") == "endpoint" or m.get("ep"):
                    entries.append(m["id"])
                for msg, _ in m.get("pub") or []:
                    if msg not in messages:
                        messages.append(msg)
                if t:
                    for msg, _ in t.get("consumes") or []:
                        if msg not in messages:
                            messages.append(msg)
                    if "consumer" in (t.get("stereo") or []) and m["id"] not in entries:
                        entries.append(m["id"])
            if t:
                mod = modules.get(t.get("module") or "", {})
                span[mod.get("name") or t.get("module") or "?"].add(t["name"])
            node_out.append({"id": n["id"], "kind": n["kind"], "file": path, "tags": nt,
                             "status": (m or t or n.get("change") or {}).get("status")})
        clusters.append({
            "id": f"c{i}",
            "nodes": node_out,
            "files": files_out,
            "tags": tags,
            "adds": adds,
            "dels": dels,
            "entryPoints": entries,
            "messages": messages,
            "types": {k: sorted(v) for k, v in span.items()},
        })
    return {"clusters": clusters, "hubThreshold": hub_threshold, "hubs": sorted(hubs)}


def clusters_digest(clustered: dict) -> str:
    lines = ["## Change clusters",
             "Each cluster is a connected piece of the change. Name groups from these ids; do not invent members."]
    if not clustered.get("clusters"):
        lines.append("No clusters: nothing changed.")
        return "\n".join(lines)
    if clustered.get("hubs"):
        lines.append("Hubs ignored when joining clusters: " + ", ".join(clustered["hubs"]))
    for c in clustered["clusters"]:
        lines.append("")
        lines.append(f"### {c['id']}  +{c['adds']} -{c['dels']}  tags: {', '.join(c['tags']) or '(none)'}")
        if c.get("entryPoints"):
            lines.append("entry points: " + ", ".join(c["entryPoints"]))
        if c.get("messages"):
            lines.append("messages: " + ", ".join(c["messages"]))
        if c.get("types"):
            lines.append("types: " + "; ".join(f"{mod}: {', '.join(names)}" for mod, names in c["types"].items()))
        lines.append("files: " + ", ".join(f["path"] for f in c["files"]))
        lines.append("members: " + ", ".join(n["id"] for n in c["nodes"]))
    return "\n".join(lines)
