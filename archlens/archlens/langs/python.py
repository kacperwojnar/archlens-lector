"""Python extractor: one module card per file (top-level functions, the __main__ block), classes with
methods, properties and fields (class-level and self.x in __init__), Flask/FastAPI routes and imports."""
from __future__ import annotations

import re

import tree_sitter_python
from tree_sitter import Language, Node

from .base import (
    PUBLISH_CALLS,
    ROUTE_CALLS,
    CallSite,
    Extractor,
    FileSymbols,
    Import,
    Member,
    TypeSym,
    clean_doc,
    collapse,
    normalize,
)

_SIMPLE_RECV = re.compile(r"^[\w.]+$")


class PythonExtractor(Extractor):
    lang = "python"

    def __init__(self):
        super().__init__(Language(tree_sitter_python.language()))

    def visit_file(self, root: Node, fs: FileSymbols) -> None:
        directory, _, filename = self.path.rpartition("/")
        stem = filename.rsplit(".", 1)[0]
        fs.namespace = directory.replace("/", ".")
        module = TypeSym(name=stem if stem != "__init__" else (directory.rsplit("/", 1)[-1] or stem),
                         kind="module", namespace=fs.namespace, start=1, end=max(1, root.end_point[0] + 1),
                         header="", synthetic=True, doc=self._docstring(root))
        types: list[TypeSym] = []
        for child in root.named_children:
            node, decorators = self._undecorate(child)
            if node.type in ("import_statement", "import_from_statement"):
                fs.imports.extend(self._imports(node))
            elif node.type == "class_definition":
                types.extend(self._class(child, node, decorators, fs.namespace, None))
            elif node.type == "function_definition":
                module.members.append(self._function(child, node, decorators, None))
            elif node.type == "if_statement" and "__name__" in self.t(self.field(node, "condition")):
                m = Member(name="<main>", kind="main", signature="if __name__ == \"__main__\"",
                           start=self.line(node), end=self.end_line(node), text=normalize(self.t(node)))
                self._analyze(node, m)
                module.members.append(m)
            elif node.type == "expression_statement":
                assign = node.named_children[0] if node.named_children else None
                if assign is not None and assign.type == "assignment":
                    left = self.field(assign, "left")
                    if left is not None and left.type == "identifier" and self.t(left).isupper():
                        m = Member(name=self.t(left), kind="field", signature=collapse(self.t(assign), 120),
                                   start=self.line(node), end=self.end_line(node), text=normalize(self.t(node)),
                                   value_type=self.t(self.field(assign, "type")) or None)
                        self._analyze(assign, m)
                        module.members.append(m)
        fs.types = [module, *types] if module.members or not types else types

    # --- declarations ------------------------------------------------------------------------------------
    @staticmethod
    def _undecorate(node: Node) -> tuple[Node, list[Node]]:
        if node.type == "decorated_definition":
            definition = node.child_by_field_name("definition")
            return definition, [c for c in node.named_children if c.type == "decorator"]
        return node, []

    def _class(self, outer_node: Node, node: Node, decorators: list[Node], ns: str, outer: str | None) -> list[TypeSym]:
        name = self.t(self.field(node, "name"))
        full = f"{outer}.{name}" if outer else name
        body = self.field(node, "body")
        bases = []
        supers = self.field(node, "superclasses")
        for arg in self.children_of(supers):
            if arg.type != "keyword_argument":
                bases.append(collapse(self.t(arg)))
        ts = TypeSym(name=full, kind="class", namespace=ns, start=self.line(outer_node), end=self.end_line(outer_node),
                     header=normalize(self.span_text(outer_node.start_byte, body.start_byte if body else node.end_byte)),
                     bases=bases, doc=self._docstring(body), outer=outer,
                     attributes=[self._decorator_name(d) for d in decorators])
        if any(b.split("[")[0].rsplit(".", 1)[-1] in ("Protocol", "ABC") for b in bases):
            ts.kind = "interface" if "Protocol" in " ".join(bases) else "class"
        if any(b.rsplit(".", 1)[-1] in ("Enum", "IntEnum", "StrEnum", "Flag") for b in bases):
            ts.kind = "enum"
        if supers is not None:
            ts.refs |= self._refs_of(supers)
        out = [ts]
        for child in self.children_of(body):
            inner, decs = self._undecorate(child)
            if inner.type == "class_definition":
                out.extend(self._class(child, inner, decs, ns, full))
            elif inner.type == "function_definition":
                m = self._function(child, inner, decs, ts)
                ts.members.append(m)
                if m.name == "__init__":
                    ts.members.extend(self._self_fields(inner, dict((n, t) for t, n in m.params if t)))
            elif inner.type == "expression_statement" and inner.named_children:
                assign = inner.named_children[0]
                if assign.type == "assignment":
                    left = self.field(assign, "left")
                    if left is not None and left.type == "identifier":
                        vtype = self.t(self.field(assign, "type")) or None
                        right = self.field(assign, "right")
                        if ts.kind == "enum":
                            kind = "enum"
                        else:
                            kind = "field"
                        m = Member(name=self.t(left), kind=kind,
                                   signature=collapse(f"{self.t(left)}: {vtype}" if vtype else self.t(assign), 120),
                                   start=self.line(inner), end=self.end_line(inner), text=normalize(self.t(inner)),
                                   value_type=vtype or self._constructed(right))
                        self._analyze(assign, m)
                        ts.members.append(m)
        return out

    def _function(self, outer_node: Node, node: Node, decorators: list[Node], owner: TypeSym | None) -> Member:
        name = self.t(self.field(node, "name"))
        params_node = self.field(node, "parameters")
        returns = self.t(self.field(node, "return_type")) or None
        body = self.field(node, "body")
        dec_names = [self._decorator_name(d) for d in decorators]
        kind = "function" if owner is None else "method"
        if owner is not None and name == "__init__":
            kind = "ctor"
        elif any(d in ("property", "cached_property") or d.endswith(".setter") for d in dec_names):
            kind = "property"
        sig = f"def {name}{self.t(params_node)}" + (f" -> {returns}" if returns else "")
        if "async" in self.t(node).split("def", 1)[0]:
            sig = "async " + sig
        m = Member(name=name, kind=kind, signature=collapse(sig), start=self.line(outer_node),
                   end=self.end_line(outer_node), text=normalize(self.t(outer_node)),
                   params=self._params(params_node), returns=returns, doc=self._docstring(body),
                   decorators=dec_names, value_type=returns if kind == "property" else None,
                   modifiers=["private"] if name.startswith("_") and not name.startswith("__") else [])
        for d in decorators:
            call = next((c for c in d.named_children if c.type == "call"), None)
            if call is None:
                continue
            recv, cname = self._callee(self.field(call, "function"))
            low = cname.lower()
            if low in ROUTE_CALLS and recv:
                args = self.field(call, "arguments")
                first = args.named_children[0] if args is not None and args.named_children else None
                route = self._string(first)
                if route is not None:
                    verb = ROUTE_CALLS[low]
                    methods = re.search(r"methods\s*=\s*\[([^\]]*)\]", self.t(args))
                    if methods:
                        verb = ",".join(x.strip().strip("'\"").upper() for x in methods.group(1).split(",") if x.strip())
                    m.endpoints.append((verb, route))
        for ptype, pname in m.params:
            if ptype:
                m.locals[pname] = ptype
        self._analyze(node, m)
        return m

    def _self_fields(self, init: Node, param_types: dict[str, str]) -> list[Member]:
        out, seen = [], set()
        stack = [self.field(init, "body")]
        while stack:
            n = stack.pop()
            if n is None:
                continue
            if n.type == "assignment":
                left = self.field(n, "left")
                if left is not None and left.type == "attribute" and self.t(self.field(left, "object")) == "self":
                    attr = self.t(self.field(left, "attribute"))
                    if attr not in seen:
                        seen.add(attr)
                        right = self.field(n, "right")
                        vtype = self.t(self.field(n, "type")) or self._constructed(right) or (
                            param_types.get(self.t(right)) if right is not None and right.type == "identifier" else None)
                        out.append(Member(name=attr, kind="field", signature=collapse(
                            f"self.{attr}: {vtype}" if vtype else f"self.{attr}", 120),
                            start=self.line(n), end=self.end_line(n), text=normalize(self.t(n)), value_type=vtype,
                            modifiers=["private"] if attr.startswith("_") else []))
                continue
            if n.type in ("function_definition", "class_definition", "lambda"):
                continue
            stack.extend(n.named_children)
        return out

    # --- bodies ------------------------------------------------------------------------------------------
    def _analyze(self, root: Node, m: Member) -> None:
        skip: set[int] = set()
        stack = [root]
        while stack:
            n = stack.pop()
            tp = n.type
            if tp == "call":
                recv, name = self._callee(self.field(n, "function"))
                args = self.field(n, "arguments")
                argc = len([a for a in self.children_of(args) if a.type != "comment"])
                if name:
                    kind = "new" if recv is None and name[:1].isupper() else "call"
                    m.calls.append(CallSite(name, recv, self.line(n), kind, argc))
                    if name.lower() in PUBLISH_CALLS and args is not None and args.named_children:
                        first = args.named_children[0]
                        msg = self._constructed(first)
                        if msg:
                            m.publishes.append(msg)
                    low = name.lower()
                    if low in ROUTE_CALLS and recv and args is not None and args.named_children:
                        route = self._string(args.named_children[0])
                        if route is not None and route.startswith("/"):
                            m.endpoints.append((ROUTE_CALLS[low], route))
            elif tp == "attribute":
                attr = self.field(n, "attribute")
                if attr is not None:
                    skip.add(attr.id)
            elif tp == "keyword_argument":
                nm = self.field(n, "name")
                if nm is not None:
                    skip.add(nm.id)
            elif tp in ("function_definition", "class_definition") and n is not root:
                nm = self.field(n, "name")
                if nm is not None:
                    skip.add(nm.id)
            elif tp == "assignment":
                left, right, atype = self.field(n, "left"), self.field(n, "right"), self.field(n, "type")
                if left is not None and left.type == "identifier":
                    declared = self.t(atype) if atype is not None else self._constructed(right)
                    if declared:
                        m.locals[self.t(left)] = declared
            elif tp in ("typed_parameter", "typed_default_parameter"):
                tnode = self.field(n, "type")
                ident = next((c for c in n.named_children if c.type == "identifier"), None)
                if tnode is not None and ident is not None:
                    m.locals[self.t(ident)] = self.t(tnode)
            elif tp == "identifier":
                if n.id not in skip:
                    text = self.t(n)
                    if text[:1].isupper() and not text.isupper():
                        m.refs.add(text)
                continue
            stack.extend(reversed(n.named_children))

    def _callee(self, fn: Node | None) -> tuple[str | None, str]:
        if fn is None:
            return None, ""
        if fn.type == "identifier":
            return None, self.t(fn)
        if fn.type == "attribute":
            obj = self.field(fn, "object")
            recv = re.sub(r"\s+", "", self.t(obj))
            return (recv if _SIMPLE_RECV.match(recv) else "…"), self.t(self.field(fn, "attribute"))
        return "…", ""

    def _constructed(self, node: Node | None) -> str | None:
        while node is not None and node.type in ("await", "parenthesized_expression"):
            node = node.named_children[0] if node.named_children else None
        if node is not None and node.type == "call":
            _, name = self._callee(self.field(node, "function"))
            if name[:1].isupper():
                return name
        return None

    def _refs_of(self, node: Node) -> set[str]:
        tmp = Member(name="", kind="", signature="", start=0, end=0, text="")
        self._analyze(node, tmp)
        return tmp.refs

    def _params(self, node: Node | None) -> list[tuple[str | None, str]]:
        out = []
        for p in self.children_of(node):
            if p.type == "identifier":
                out.append((None, self.t(p)))
            elif p.type in ("typed_parameter", "typed_default_parameter", "default_parameter"):
                ident = self.field(p, "name") or next((c for c in p.named_children if c.type == "identifier"), None)
                out.append((self.t(self.field(p, "type")) or None, self.t(ident)))
        return [(t, n) for t, n in out if n not in ("self", "cls")]

    def _decorator_name(self, d: Node) -> str:
        text = self.t(d).lstrip("@").strip()
        return text.split("(", 1)[0]

    def _docstring(self, body: Node | None) -> str:
        if body is None or not body.named_children:
            return ""
        first = body.named_children[0]
        if first.type == "expression_statement" and first.named_children and first.named_children[0].type == "string":
            return clean_doc(self._string(first.named_children[0]) or "")
        return ""

    def _string(self, node: Node | None) -> str | None:
        if node is None or node.type != "string":
            return None
        content = [c for c in node.named_children if c.type == "string_content"]
        if content:
            return "".join(self.t(c) for c in content)
        return re.sub(r"^[rbufRBUF]*('''|\"\"\"|'|\")|('''|\"\"\"|'|\")$", "", self.t(node))

    def _imports(self, node: Node) -> list[Import]:
        out = []
        if node.type == "import_statement":
            for c in node.named_children:
                if c.type == "dotted_name":
                    out.append(Import(module=self.t(c), names={self.t(c): "*"}))
                elif c.type == "aliased_import":
                    out.append(Import(module=self.t(self.field(c, "name")),
                                      names={self.t(self.field(c, "alias")): "*"}))
        else:
            module_node = self.field(node, "module_name")
            module = self.t(module_node)
            imp = Import(module=module)
            for c in node.named_children:
                if module_node is not None and c.id == module_node.id:
                    continue
                if c.type == "dotted_name":
                    imp.names[self.t(c)] = self.t(c)
                elif c.type == "aliased_import":
                    imp.names[self.t(self.field(c, "alias"))] = self.t(self.field(c, "name"))
                elif c.type == "wildcard_import":
                    imp.names["*"] = "*"
            out.append(imp)
        return out
