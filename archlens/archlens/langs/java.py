"""Java extractor: packages, classes, interfaces, enums, records, Spring-style routes and bus messages."""
from __future__ import annotations

import re

import tree_sitter_java
from tree_sitter import Language, Node

from .base import (
    PUBLISH_CALLS,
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

TYPE_KINDS = {"class_declaration": "class", "interface_declaration": "interface", "enum_declaration": "enum",
              "record_declaration": "record", "annotation_type_declaration": "interface"}
ROUTE_ANNOTATIONS = {"GetMapping": "GET", "PostMapping": "POST", "PutMapping": "PUT", "DeleteMapping": "DELETE",
                     "PatchMapping": "PATCH", "RequestMapping": "ANY", "GET": "GET", "POST": "POST", "PUT": "PUT",
                     "DELETE": "DELETE", "Path": "ANY"}
CONSUMER_ANNOTATIONS = {"KafkaListener", "RabbitListener", "JmsListener", "EventListener", "SqsListener"}
_SIMPLE_RECV = re.compile(r"^[\w.]+$")


class JavaExtractor(Extractor):
    lang = "java"

    def __init__(self):
        super().__init__(Language(tree_sitter_java.language()))

    def visit_file(self, root: Node, fs: FileSymbols) -> None:
        for child in root.named_children:
            if child.type == "package_declaration":
                fs.namespace = self.t(next((c for c in child.named_children if c.type != "annotation"), None))
            elif child.type == "import_declaration":
                text = self.t(child).replace("import", "", 1).rstrip(";").strip()
                static = text.startswith("static ")
                target = text.replace("static ", "", 1).strip()
                imp = Import(module=target.rsplit(".", 1)[0] if not target.endswith("*") else target[:-2], static=static)
                if not target.endswith("*"):
                    imp.names[target.rsplit(".", 1)[-1]] = target.rsplit(".", 1)[-1]
                fs.imports.append(imp)
            elif child.type in TYPE_KINDS:
                fs.types.extend(self._type(child, fs.namespace, None))

    def _type(self, node: Node, ns: str, outer: str | None) -> list[TypeSym]:
        name = self.t(self.field(node, "name"))
        full = f"{outer}.{name}" if outer else name
        docs, doc = self.leading_comments(node, ("/**",))
        start = docs[0] if docs else node
        body = self.field(node, "body")
        mods_node = next((c for c in node.named_children if c.type == "modifiers"), None)
        bases = []
        for fld in ("superclass", "interfaces"):
            part = self.field(node, fld)
            if part is not None:
                for c in part.named_children:
                    if c.type == "type_list":
                        bases.extend(collapse(self.t(x)) for x in c.named_children)
                    else:
                        bases.append(collapse(self.t(c)))
        ext = next((c for c in node.named_children if c.type == "extends_interfaces"), None)
        for c in self.children_of(ext):
            bases.extend(collapse(self.t(x)) for x in (c.named_children if c.type == "type_list" else [c]))
        ts = TypeSym(name=full, kind=TYPE_KINDS[node.type], namespace=ns, start=self.line(start),
                     end=self.end_line(node), header=normalize(self.span_text(start.start_byte, body.start_byte if body else node.end_byte)),
                     modifiers=self._mods(mods_node), bases=bases, doc=doc, outer=outer,
                     attributes=self._annotations(mods_node))
        prefix = self._route(mods_node)
        if prefix:
            ts.route_prefix = prefix[1]
        params = self.field(node, "parameters")
        if params is not None and ts.kind == "record":
            for p in params.named_children:
                if p.type == "formal_parameter":
                    ptype, pname = self.t(self.field(p, "type")), self.t(self.field(p, "name"))
                    ts.members.append(Member(name=pname, kind="property", signature=f"{ptype} {pname}",
                                             start=self.line(p), end=self.end_line(p), text=normalize(self.t(p)),
                                             value_type=ptype))
        out = [ts]
        for child in self.children_of(body):
            if child.type in TYPE_KINDS:
                out.extend(self._type(child, ns, full))
            elif child.type == "enum_body_declarations":
                for c in child.named_children:
                    if c.type in TYPE_KINDS:
                        out.extend(self._type(c, ns, full))
                    else:
                        ts.members.extend(self._member(c, ts, name))
            elif child.type == "enum_constant":
                nm = self.t(self.field(child, "name"))
                ts.members.append(Member(name=nm, kind="enum", signature=nm, start=self.line(child),
                                         end=self.end_line(child), text=normalize(self.t(child))))
            else:
                ts.members.extend(self._member(child, ts, name))
        return out

    def _member(self, node: Node, owner: TypeSym, short: str) -> list[Member]:
        tp = node.type
        docs, doc = self.leading_comments(node, ("/**",))
        start = docs[0] if docs else node
        mods_node = next((c for c in node.named_children if c.type == "modifiers"), None)
        common = dict(start=self.line(start), end=self.end_line(node), text=normalize(self.span_text(start.start_byte, node.end_byte)),
                      doc=doc, modifiers=self._mods(mods_node), decorators=self._annotations(mods_node))
        if tp in ("field_declaration", "constant_declaration"):
            vtype = self.t(self.field(node, "type"))
            out = []
            for d in self.children_of(node, "variable_declarator"):
                nm = self.t(self.field(d, "name"))
                m = Member(name=nm, kind="field", signature=collapse(f"{vtype} {nm}"), value_type=vtype, **common)
                self._analyze(node, m)
                out.append(m)
            return out
        if tp in ("method_declaration", "constructor_declaration", "compact_constructor_declaration"):
            body = self.field(node, "body")
            sig_from = next((c for c in node.children if c.type != "modifiers"), node)
            sig = collapse(self.span_text(sig_from.start_byte, body.start_byte if body else node.end_byte).rstrip(";"))
            kind = "method" if tp == "method_declaration" else "ctor"
            m = Member(name=self.t(self.field(node, "name")) or short, kind=kind, signature=sig,
                       returns=self.t(self.field(node, "type")) or None,
                       params=[(self.t(self.field(p, "type")), self.t(self.field(p, "name")))
                               for p in self.children_of(self.field(node, "parameters"), "formal_parameter", "spread_parameter")],
                       **common)
            route = self._route(mods_node)
            if route:
                m.endpoints.append((route[0], _join_route(owner.route_prefix, route[1])))
            if any(a in CONSUMER_ANNOTATIONS for a in m.decorators) and m.params:
                owner.consumes.append(base_type_name(m.params[0][0]) or "")
            for ptype, pname in m.params:
                if ptype:
                    m.locals[pname] = ptype
            self._analyze(node, m)
            return [m]
        return []

    def _analyze(self, root: Node, m: Member) -> None:
        skip: set[int] = set()
        stack = [root]
        while stack:
            n = stack.pop()
            tp = n.type
            if tp == "method_invocation":
                obj, name = self.field(n, "object"), self.t(self.field(n, "name"))
                nm = self.field(n, "name")
                if nm is not None:
                    skip.add(nm.id)
                recv = None
                if obj is not None:
                    recv = re.sub(r"\s+", "", self.t(obj))
                    recv = recv if _SIMPLE_RECV.match(recv) else "…"
                args = self.field(n, "arguments")
                m.calls.append(CallSite(name, recv, self.line(n), "call", len(self.children_of(args))))
                if name.lower() in PUBLISH_CALLS and args is not None and args.named_children:
                    first = args.named_children[-1] if name in ("send", "convertAndSend") else args.named_children[0]
                    if first.type == "object_creation_expression":
                        m.publishes.append(base_type_name(self.t(self.field(first, "type"))) or "")
            elif tp == "object_creation_expression":
                nm = base_type_name(self.t(self.field(n, "type")))
                if nm:
                    m.calls.append(CallSite(nm, None, self.line(n), "new"))
            elif tp == "field_access":
                fld = self.field(n, "field")
                if fld is not None:
                    skip.add(fld.id)
            elif tp in ("local_variable_declaration",):
                vtype = self.t(self.field(n, "type"))
                for d in self.children_of(n, "variable_declarator"):
                    nm = self.field(d, "name")
                    value = self.field(d, "value")
                    if nm is None:
                        continue
                    skip.add(nm.id)
                    if vtype != "var":
                        m.locals[self.t(nm)] = vtype
                    elif value is not None and value.type == "object_creation_expression":
                        m.locals[self.t(nm)] = self.t(self.field(value, "type"))
            elif tp in ("method_declaration", "constructor_declaration", "variable_declarator", "formal_parameter"):
                nm = self.field(n, "name")
                if nm is not None:
                    skip.add(nm.id)
            elif tp == "type_identifier":
                m.refs.add(self.t(n))
                continue
            elif tp == "identifier":
                if n.id not in skip and self.t(n)[:1].isupper() and not self.t(n).isupper():
                    m.refs.add(self.t(n))
                continue
            stack.extend(reversed(n.named_children))

    def _mods(self, node: Node | None) -> list[str]:
        if node is None:
            return []
        return [self.t(c) for c in node.children if c.type not in ("annotation", "marker_annotation") and self.t(c).isalpha()]

    def _annotations(self, node: Node | None) -> list[str]:
        if node is None:
            return []
        return [self.t(self.field(c, "name")) for c in node.named_children if c.type in ("annotation", "marker_annotation")]

    def _route(self, node: Node | None) -> tuple[str, str] | None:
        if node is None:
            return None
        for c in node.named_children:
            if c.type in ("annotation", "marker_annotation"):
                verb = ROUTE_ANNOTATIONS.get(self.t(self.field(c, "name")))
                if verb:
                    lit = re.search(r'"([^"]*)"', self.t(c))
                    method = re.search(r"RequestMethod\.(\w+)", self.t(c))
                    return (method.group(1) if method else verb), (lit.group(1) if lit else "")
        return None


def _join_route(prefix: str, route: str) -> str:
    joined = "/".join(p.strip("/") for p in (prefix, route) if p and p.strip("/"))
    return "/" + joined
