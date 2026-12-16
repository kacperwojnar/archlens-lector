"""Go extractor: packages, struct and interface types, methods attached to their receiver type, package-level
functions on a per-file card, embedded fields as inheritance, and net/http / gin / chi routes."""
from __future__ import annotations

import re

import tree_sitter_go
from tree_sitter import Language, Node

from .base import (
    ROUTE_CALLS,
    CallSite,
    Extractor,
    FileSymbols,
    Import,
    Member,
    TypeSym,
    base_type_name,
    collapse,
    normalize,
)

_SIMPLE_RECV = re.compile(r"^[\w.]+$")


class GoExtractor(Extractor):
    lang = "go"

    def __init__(self):
        super().__init__(Language(tree_sitter_go.language()))

    def visit_file(self, root: Node, fs: FileSymbols) -> None:
        directory, _, filename = self.path.rpartition("/")
        fs.namespace = directory or "."
        module = TypeSym(name=filename, kind="module", namespace=fs.namespace, start=1,
                         end=max(1, root.end_point[0] + 1), header="", synthetic=True)
        types: dict[str, TypeSym] = {}
        methods: list[tuple[str, Member]] = []
        for child in root.named_children:
            tp = child.type
            if tp == "package_clause":
                pkg = next((c for c in child.named_children), None)
                module.doc = f"package {self.t(pkg)}"
            elif tp == "import_declaration":
                for spec in _all(child, "import_spec"):
                    path = self.t(self.field(spec, "path")).strip('"`')
                    alias = self.t(self.field(spec, "name")) or path.rsplit("/", 1)[-1]
                    fs.imports.append(Import(module=path, names={alias: "*"}))
            elif tp == "type_declaration":
                for spec in self.children_of(child, "type_spec", "type_alias"):
                    ts = self._type(child, spec, fs.namespace)
                    types[ts.name] = ts
            elif tp == "function_declaration":
                module.members.append(self._func(child, "function"))
            elif tp == "method_declaration":
                recv = self.field(child, "receiver")
                rtype = base_type_name(self.t(next((self.field(p, "type") for p in self.children_of(recv)), None)))
                m = self._func(child, "method")
                if recv is not None and recv.named_children:
                    rname = self.t(self.field(recv.named_children[0], "name"))
                    if rname and rtype:
                        m.locals[rname] = rtype
                        m.modifiers.append(f"recv:{rname}")
                methods.append((rtype or "", m))
        for rtype, m in methods:
            if rtype in types:
                types[rtype].members.append(m)
                types[rtype].end = max(types[rtype].end, m.end)
            else:
                module.members.append(m)
        fs.types = ([module] if module.members else []) + list(types.values())

    def _type(self, decl: Node, spec: Node, ns: str) -> TypeSym:
        docs, doc = self.leading_comments(decl, ("//",))
        start = docs[0] if docs else decl
        name = self.t(self.field(spec, "name"))
        body = self.field(spec, "type")
        kind = {"struct_type": "struct", "interface_type": "interface"}.get(body.type if body else "", "type")
        ts = TypeSym(name=name, kind=kind, namespace=ns, start=self.line(start), end=self.end_line(decl),
                     header=normalize(self.span_text(start.start_byte, body.start_byte if body is not None else decl.end_byte)),
                     doc=doc, modifiers=["exported"] if name[:1].isupper() else [])
        if body is not None and body.type == "struct_type":
            for f in _all(body, "field_declaration"):
                ftype = self.t(self.field(f, "type"))
                names = [self.t(c) for c in f.named_children if c.type == "field_identifier"]
                if not names:  # embedded field
                    ts.bases.append(ftype.lstrip("*"))
                    continue
                for nm in names:
                    ts.members.append(Member(name=nm, kind="field", signature=f"{nm} {ftype}", start=self.line(f),
                                             end=self.end_line(f), text=normalize(self.t(f)), value_type=ftype,
                                             refs=set(re.findall(r"[A-Za-z_]\w*", ftype))))
        elif body is not None and body.type == "interface_type":
            for elem in body.named_children:
                if elem.type in ("method_elem", "method_spec"):
                    nm = self.t(self.field(elem, "name"))
                    ts.members.append(Member(name=nm, kind="method", signature=collapse(self.t(elem)),
                                             start=self.line(elem), end=self.end_line(elem), text=normalize(self.t(elem))))
                else:
                    ts.bases.append(collapse(self.t(elem)))
        elif body is not None:
            ts.refs |= set(re.findall(r"[A-Za-z_]\w*", self.t(body)))
        return ts

    def _func(self, node: Node, kind: str) -> Member:
        docs, doc = self.leading_comments(node, ("//",))
        start = docs[0] if docs else node
        body = self.field(node, "body")
        name = self.t(self.field(node, "name"))
        params = []
        for p in self.children_of(self.field(node, "parameters"), "parameter_declaration", "variadic_parameter_declaration"):
            ptype = self.t(self.field(p, "type"))
            for ident in [c for c in p.named_children if c.type == "identifier"] or [None]:
                params.append((ptype, self.t(ident) if ident is not None else ""))
        m = Member(name=name, kind=kind, signature=collapse(self.span_text(node.start_byte, body.start_byte if body else node.end_byte)),
                   start=self.line(start), end=self.end_line(node), text=normalize(self.span_text(start.start_byte, node.end_byte)),
                   params=params, returns=self.t(self.field(node, "result")) or None, doc=doc,
                   modifiers=["exported"] if name[:1].isupper() else [])
        for ptype, pname in params:
            if pname:
                m.locals[pname] = ptype
        self._analyze(node, m)
        return m

    def _analyze(self, root: Node, m: Member) -> None:
        stack = [root]
        while stack:
            n = stack.pop()
            tp = n.type
            if tp == "call_expression":
                fn = self.field(n, "function")
                args = self.field(n, "arguments")
                recv, name = None, ""
                if fn is not None and fn.type == "identifier":
                    name = self.t(fn)
                elif fn is not None and fn.type == "selector_expression":
                    obj = re.sub(r"\s+", "", self.t(self.field(fn, "operand")))
                    recv = obj if _SIMPLE_RECV.match(obj) else "…"
                    name = self.t(self.field(fn, "field"))
                if name:
                    m.calls.append(CallSite(name, recv, self.line(n), "call", len(self.children_of(args))))
                    first = args.named_children[0] if args is not None and args.named_children else None
                    if name.lower() in ROUTE_CALLS and recv and first is not None and first.type in (
                            "interpreted_string_literal", "raw_string_literal"):
                        route = self.t(first).strip('"`')
                        if route.startswith("/") or " /" in route:
                            verb, _, path = route.partition(" ") if " /" in route else (ROUTE_CALLS[name.lower()], "", route)
                            m.endpoints.append((verb, path))
            elif tp == "composite_literal":
                nm = base_type_name(self.t(self.field(n, "type")))
                if nm:
                    m.calls.append(CallSite(nm, None, self.line(n), "new"))
            elif tp == "short_var_declaration":
                left, right = self.field(n, "left"), self.field(n, "right")
                lnames = [c for c in self.children_of(left) if c.type == "identifier"]
                rvals = self.children_of(right)
                for ident, val in zip(lnames, rvals):
                    while val is not None and val.type == "unary_expression":
                        val = val.named_children[0] if val.named_children else None
                    if val is not None and val.type == "composite_literal":
                        m.locals[self.t(ident)] = self.t(self.field(val, "type"))
            elif tp == "var_spec":
                tnode = self.field(n, "type")
                if tnode is not None:
                    for ident in self.children_of(n, "identifier"):
                        m.locals[self.t(ident)] = self.t(tnode)
            elif tp == "type_identifier":
                m.refs.add(self.t(n))
                continue
            elif tp == "qualified_type":
                m.refs.add(self.t(self.field(n, "name")))
                continue
            stack.extend(reversed(n.named_children))


def _all(node: Node, *types: str) -> list[Node]:
    out, stack = [], [node]
    while stack:
        n = stack.pop()
        if n.type in types:
            out.append(n)
            continue
        stack.extend(reversed(n.named_children))
    return out
