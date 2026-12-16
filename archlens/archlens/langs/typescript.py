"""TypeScript / JavaScript (incl. TSX/JSX) extractor: a module card per file holding its functions and React
components, plus classes, interfaces, type aliases and enums. JSX usage of components counts as a call, so
pages link to the components they render; Next.js route/page files and Express-style routes become endpoints."""
from __future__ import annotations

import re

import tree_sitter_javascript
import tree_sitter_typescript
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
    base_type_name,
    collapse,
    normalize,
)

_SIMPLE_RECV = re.compile(r"^[\w.$]+$")
GENERIC_FILES = {"index", "page", "route", "layout", "loading", "error", "not-found", "template", "default",
                 "main", "app", "mod", "types", "utils", "constants", "config", "styles", "server", "client"}
JSX_NODES = ("jsx_element", "jsx_self_closing_element", "jsx_fragment")
FUNCTION_VALUES = ("arrow_function", "function_expression", "function", "generator_function")
HTTP_EXPORTS = {"GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"}


class TypeScriptExtractor(Extractor):
    def __init__(self, dialect: str):
        if dialect == "tsx":
            language = Language(tree_sitter_typescript.language_tsx())
        elif dialect == "ts":
            language = Language(tree_sitter_typescript.language_typescript())
        else:
            language = Language(tree_sitter_javascript.language())
        super().__init__(language)
        self.lang = "typescript" if dialect in ("ts", "tsx") else "javascript"

    def visit_file(self, root: Node, fs: FileSymbols) -> None:
        directory, _, filename = self.path.rpartition("/")
        stem = filename.split(".", 1)[0]
        fs.namespace = directory
        label = filename if stem not in GENERIC_FILES or not directory else f"{directory.rsplit('/', 1)[-1]}/{filename}"
        module = TypeSym(name=label, kind="module", namespace=directory, start=1, end=max(1, root.end_point[0] + 1),
                         header="", synthetic=True)
        self._next_route = _next_route(self.path)
        types: list[TypeSym] = []
        for child in root.named_children:
            exported = child.type == "export_statement"
            node = self.field(child, "declaration") if exported else child
            if exported and node is None:
                value = self.field(child, "value")
                if value is not None and value.type in FUNCTION_VALUES + ("class",):
                    node = value
                else:
                    continue
            self._top_level(child, node, exported, module, types, fs)
        if self._next_route and self._next_route[1] == "PAGE":
            for m in module.members:
                if m.kind == "component" and "default" in m.modifiers:
                    m.endpoints.append(("PAGE", self._next_route[0]))
        fs.types = [module, *types] if module.members or not types else types

    def _top_level(self, outer: Node, node: Node, exported: bool, module: TypeSym, types: list[TypeSym],
                   fs: FileSymbols) -> None:
        tp = node.type
        mods = ["export"] if exported else []
        if exported and any(c.type == "default" or self.t(c) == "default" for c in outer.children):
            mods.append("default")
        if tp == "import_statement":
            imp = self._import(node)
            if imp:
                fs.imports.append(imp)
        elif tp in ("class_declaration", "abstract_class_declaration", "class"):
            types.extend(self._class(outer, node, module.namespace, mods))
        elif tp == "interface_declaration":
            types.append(self._interface(outer, node, module.namespace, mods))
        elif tp == "type_alias_declaration":
            types.append(self._alias(outer, node, module.namespace, mods))
        elif tp == "enum_declaration":
            types.append(self._enum(outer, node, module.namespace, mods))
        elif tp in ("function_declaration", "generator_function_declaration", "function_expression", "arrow_function"):
            module.members.append(self._function(outer, node, self.t(self.field(node, "name")) or "default", mods))
        elif tp in ("lexical_declaration", "variable_declaration"):
            for decl in self.children_of(node, "variable_declarator"):
                name_node, value = self.field(decl, "name"), self.field(decl, "value")
                name = self.t(name_node)
                if value is not None and value.type in FUNCTION_VALUES:
                    module.members.append(self._function(outer, value, name, mods, decl))
                elif value is not None and value.type in ("class",):
                    types.extend(self._class(outer, value, module.namespace, mods, name))
                elif value is not None and value.type == "call_expression" and self.t(
                        self.field(value, "function")) == "require":
                    src = self._string(self.field(value, "arguments"))
                    if src:
                        fs.imports.append(Import(module=src, names={name: "*"}))
                elif name_node is not None and name_node.type == "identifier" and (exported or name.isupper()):
                    vtype = self._annotation(self.field(decl, "type"))
                    m = Member(name=name, kind="field", signature=collapse(f"const {name}" + (f": {vtype}" if vtype else ""), 120),
                               start=self.line(outer), end=self.end_line(outer), text=normalize(self.t(outer)),
                               modifiers=mods, value_type=vtype)
                    self._analyze(decl, m)
                    module.members.append(m)
        elif tp == "expression_statement":
            expr = node.named_children[0] if node.named_children else None
            if expr is not None and expr.type == "call_expression":
                m = Member(name=f"<{collapse(self.t(self.field(expr, 'function')), 40)}>", kind="main",
                           signature=collapse(self.t(expr), 120), start=self.line(node), end=self.end_line(node),
                           text=normalize(self.t(node)))
                self._analyze(expr, m)
                if m.calls:
                    module.members.append(m)

    # --- declarations ------------------------------------------------------------------------------------
    def _doc(self, outer: Node) -> tuple[Node, str]:
        docs, doc = self.leading_comments(outer, ("/**", "//"))
        return (docs[0] if docs else outer), doc

    def _class(self, outer: Node, node: Node, ns: str, mods: list[str], name: str | None = None) -> list[TypeSym]:
        name = name or self.t(self.field(node, "name")) or "default"
        start, doc = self._doc(outer)
        body = self.field(node, "body")
        bases: list[str] = []
        heritage = next((c for c in node.named_children if c.type == "class_heritage"), None)
        for clause in self.children_of(heritage):
            if clause.type in ("extends_clause", "implements_clause"):
                bases.extend(collapse(self.t(c)) for c in clause.named_children if c.type != "type_arguments")
            else:
                bases.append(collapse(self.t(clause)))
        ts = TypeSym(name=name, kind="class", namespace=ns, start=self.line(start), end=self.end_line(outer),
                     header=normalize(self.span_text(start.start_byte, body.start_byte if body else node.end_byte)),
                     modifiers=mods + (["abstract"] if node.type == "abstract_class_declaration" else []),
                     bases=bases, doc=doc,
                     attributes=[self.t(d).lstrip("@").split("(")[0] for d in node.children if d.type == "decorator"])
        if heritage is not None:
            ts.refs |= self._refs_of(heritage)
        for child in self.children_of(body):
            ts.members.extend(self._class_member(child, ts))
        return [ts]

    def _class_member(self, node: Node, owner: TypeSym) -> list[Member]:
        tp = node.type
        start, doc = self._doc(node)
        mods = [self.t(c) for c in node.children if c.type in ("accessibility_modifier", "override_modifier")]
        mods += [self.t(c) for c in node.children if self.t(c) in ("static", "readonly", "async", "abstract", "get", "set")]
        name = self.t(self.field(node, "name"))
        common = dict(start=self.line(start), end=self.end_line(node), text=normalize(
            self.span_text(start.start_byte, node.end_byte)), doc=doc, modifiers=mods)
        if tp in ("method_definition", "method_signature", "abstract_method_signature"):
            params_node = self.field(node, "parameters")
            returns = self._annotation(self.field(node, "return_type"))
            kind = "ctor" if name == "constructor" else ("property" if ("get" in mods or "set" in mods) else "method")
            body = self.field(node, "body")
            sig_end = body.start_byte if body is not None else node.end_byte
            m = Member(name=name, kind=kind, signature=collapse(self.span_text(node.start_byte, sig_end).rstrip(";")),
                       params=self._params(params_node), returns=returns, value_type=returns if kind == "property" else None,
                       **common)
            self._analyze(node, m)
            out = [m]
            if kind == "ctor":
                for p in self.children_of(params_node):
                    if any(c.type == "accessibility_modifier" or self.t(c) == "readonly" for c in p.children):
                        pname = self.t(self.field(p, "pattern"))
                        ptype = self._annotation(self.field(p, "type"))
                        out.append(Member(name=pname, kind="field", signature=collapse(f"{pname}: {ptype or 'any'}"),
                                          start=self.line(p), end=self.end_line(p), text=normalize(self.t(p)),
                                          value_type=ptype, modifiers=["private"] if "private" in self.t(p) else []))
            return out
        if tp in ("public_field_definition", "field_definition", "property_signature"):
            name = name or self.t(self.field(node, "property"))
            value = self.field(node, "value")
            vtype = self._annotation(self.field(node, "type"))
            if value is not None and value.type in FUNCTION_VALUES:
                m = Member(name=name, kind="method", signature=collapse(f"{name}{self.t(self.field(value, 'parameters'))}"),
                           params=self._params(self.field(value, "parameters")), **common)
            else:
                if vtype is None and value is not None and value.type == "new_expression":
                    vtype = self.t(self.field(value, "constructor"))
                m = Member(name=name, kind="field", signature=collapse(f"{name}: {vtype}" if vtype else name, 120),
                           value_type=vtype, **common)
            self._analyze(node, m)
            return [m]
        return []

    def _interface(self, outer: Node, node: Node, ns: str, mods: list[str]) -> TypeSym:
        start, doc = self._doc(outer)
        body = self.field(node, "body")
        ext = next((c for c in node.named_children if c.type in ("extends_type_clause", "extends_clause")), None)
        ts = TypeSym(name=self.t(self.field(node, "name")), kind="interface", namespace=ns, start=self.line(start),
                     end=self.end_line(outer), doc=doc, modifiers=mods,
                     header=normalize(self.span_text(start.start_byte, body.start_byte if body else node.end_byte)),
                     bases=[collapse(self.t(c)) for c in self.children_of(ext)])
        if ext is not None:
            ts.refs |= self._refs_of(ext)
        for child in self.children_of(body):
            ts.members.extend(self._class_member(child, ts))
        return ts

    def _alias(self, outer: Node, node: Node, ns: str, mods: list[str]) -> TypeSym:
        start, doc = self._doc(outer)
        value = self.field(node, "value")
        ts = TypeSym(name=self.t(self.field(node, "name")), kind="type", namespace=ns, start=self.line(start),
                     end=self.end_line(outer), doc=doc, modifiers=mods,
                     header=normalize(self.span_text(start.start_byte, value.start_byte if value is not None and value.type == "object_type" else outer.end_byte)))
        if value is not None and value.type == "object_type":
            for child in value.named_children:
                ts.members.extend(self._class_member(child, ts))
        elif value is not None:
            ts.refs |= self._refs_of(value)
        return ts

    def _enum(self, outer: Node, node: Node, ns: str, mods: list[str]) -> TypeSym:
        start, doc = self._doc(outer)
        body = self.field(node, "body")
        ts = TypeSym(name=self.t(self.field(node, "name")), kind="enum", namespace=ns, start=self.line(start),
                     end=self.end_line(outer), doc=doc, modifiers=mods,
                     header=normalize(self.span_text(start.start_byte, body.start_byte if body else node.end_byte)))
        for c in self.children_of(body):
            nm = self.t(self.field(c, "name")) if c.type == "enum_assignment" else self.t(c)
            ts.members.append(Member(name=nm, kind="enum", signature=collapse(self.t(c)), start=self.line(c),
                                     end=self.end_line(c), text=normalize(self.t(c))))
        return ts

    def _function(self, outer: Node, fn: Node, name: str, mods: list[str], decl: Node | None = None) -> Member:
        start, doc = self._doc(outer)
        params_node = self.field(fn, "parameters") or self.field(fn, "parameter")
        returns = self._annotation(self.field(fn, "return_type"))
        body = self.field(fn, "body")
        has_jsx = _contains(body, JSX_NODES)
        kind = "component" if has_jsx and name[:1].isupper() else "function"
        if "async" in [self.t(c) for c in fn.children]:
            mods = mods + ["async"]
        sig_node = decl if decl is not None else fn
        sig_end = body.start_byte if body is not None else fn.end_byte
        sig = self.span_text(sig_node.start_byte, sig_end).rstrip().rstrip("=>").rstrip()
        if decl is None and not sig.startswith(("function", "async")):
            sig = f"function {name}{self.t(params_node)}"
        m = Member(name=name, kind=kind, signature=collapse(sig), start=self.line(start), end=self.end_line(outer),
                   text=normalize(self.span_text(start.start_byte, outer.end_byte)), params=self._params(params_node),
                   returns=returns, modifiers=mods, doc=doc)
        if self._next_route and self._next_route[1] == "ROUTE" and name in HTTP_EXPORTS and "export" in mods:
            m.endpoints.append((name, self._next_route[0]))
        self._analyze(fn, m)
        return m

    # --- bodies ------------------------------------------------------------------------------------------
    def _analyze(self, root: Node, m: Member) -> None:
        skip: set[int] = set()
        stack = [root]
        while stack:
            n = stack.pop()
            tp = n.type
            if tp == "call_expression":
                fn = self.field(n, "function")
                args = self.field(n, "arguments")
                recv, name = self._callee(fn)
                if name:
                    argc = len(self.children_of(args))
                    m.calls.append(CallSite(name, recv, self.line(n), "call", argc))
                    low = name.lower()
                    first = args.named_children[0] if args is not None and args.named_children else None
                    if low in ROUTE_CALLS and recv and recv not in ("…",) and first is not None:
                        route = self._string_node(first)
                        if route is not None and route.startswith("/"):
                            m.endpoints.append((ROUTE_CALLS[low], route))
                    if low in PUBLISH_CALLS and first is not None and first.type == "new_expression":
                        msg = base_type_name(self.t(self.field(first, "constructor")))
                        if msg:
                            m.publishes.append(msg)
            elif tp == "new_expression":
                ctor = self.field(n, "constructor")
                nm = base_type_name(self.t(ctor))
                if nm:
                    m.calls.append(CallSite(nm, None, self.line(n), "new"))
            elif tp in ("jsx_opening_element", "jsx_self_closing_element"):
                tag = self.t(self.field(n, "name"))
                if tag[:1].isupper():
                    recv, name = (tag.rsplit(".", 1) if "." in tag else (None, tag))
                    m.calls.append(CallSite(name, recv, self.line(n), "render"))
                    m.refs.add(tag.split(".")[0])
            elif tp == "variable_declarator":
                name_node, value, tnode = self.field(n, "name"), self.field(n, "value"), self.field(n, "type")
                if name_node is not None:
                    skip.add(name_node.id)
                    declared = self._annotation(tnode)
                    if declared is None and value is not None and value.type == "new_expression":
                        declared = self.t(self.field(value, "constructor"))
                    if declared and name_node.type == "identifier":
                        m.locals[self.t(name_node)] = declared
            elif tp in ("required_parameter", "optional_parameter"):
                pat, tnode = self.field(n, "pattern"), self.field(n, "type")
                if pat is not None and pat.type == "identifier":
                    skip.add(pat.id)
                    declared = self._annotation(tnode)
                    if declared:
                        m.locals[self.t(pat)] = declared
            elif tp in ("pair", "property_signature", "public_field_definition", "method_definition"):
                key = self.field(n, "key", "name")
                if key is not None:
                    skip.add(key.id)
            elif tp == "type_identifier":
                m.refs.add(self.t(n))
                continue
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
        if fn.type == "member_expression":
            obj, prop = self.field(fn, "object"), self.field(fn, "property")
            recv = re.sub(r"\s+", "", self.t(obj)).replace("?", "").replace("!", "")
            return (recv if _SIMPLE_RECV.match(recv) else "…"), self.t(prop)
        return "…", ""

    # --- small helpers -----------------------------------------------------------------------------------
    def _refs_of(self, node: Node) -> set[str]:
        tmp = Member(name="", kind="", signature="", start=0, end=0, text="")
        self._analyze(node, tmp)
        return tmp.refs

    def _annotation(self, node: Node | None) -> str | None:
        if node is None:
            return None
        text = self.t(node).lstrip(":").strip()
        return text or None

    def _params(self, node: Node | None) -> list[tuple[str | None, str]]:
        if node is None:
            return []
        if node.type == "identifier":
            return [(None, self.t(node))]
        out = []
        for p in node.named_children:
            if p.type in ("required_parameter", "optional_parameter"):
                out.append((self._annotation(self.field(p, "type")), self.t(self.field(p, "pattern"))))
            elif p.type in ("identifier", "assignment_pattern", "object_pattern", "rest_pattern", "array_pattern"):
                out.append((None, self.t(p)))
        return out

    def _import(self, node: Node) -> Import | None:
        src = self._string_node(self.field(node, "source"))
        if src is None:
            return None
        imp = Import(module=src)
        clause = next((c for c in node.named_children if c.type == "import_clause"), None)
        for c in self.children_of(clause):
            if c.type == "identifier":
                imp.names[self.t(c)] = "default"
            elif c.type == "namespace_import":
                ident = next((x for x in c.named_children if x.type == "identifier"), None)
                if ident is not None:
                    imp.names[self.t(ident)] = "*"
            elif c.type == "named_imports":
                for spec in self.children_of(c, "import_specifier"):
                    name, alias = self.field(spec, "name"), self.field(spec, "alias")
                    imp.names[self.t(alias or name)] = self.t(name)
        return imp

    def _string(self, args: Node | None) -> str | None:
        first = args.named_children[0] if args is not None and args.named_children else None
        return self._string_node(first)

    def _string_node(self, node: Node | None) -> str | None:
        if node is None or node.type not in ("string", "template_string"):
            return None
        if node.type == "template_string" and "${" in self.t(node):
            return None
        return self.t(node)[1:-1]


def _contains(node: Node | None, types: tuple[str, ...]) -> bool:
    if node is None:
        return False
    stack = [node]
    while stack:
        n = stack.pop()
        if n.type in types:
            return True
        stack.extend(n.named_children)
    return False


def _next_route(path: str) -> tuple[str, str] | None:
    """Next.js app router: app/admin/forms/[id]/page.tsx -> ('/admin/forms/[id]', 'PAGE')."""
    parts = path.split("/")
    if "app" not in parts:
        return None
    filename = parts[-1]
    stem = filename.split(".", 1)[0]
    if stem not in ("page", "route"):
        return None
    idx = len(parts) - 1 - parts[::-1].index("app")
    segments = [p for p in parts[idx + 1 : -1] if not (p.startswith("(") and p.endswith(")")) and not p.startswith("@")]
    return "/" + "/".join(segments), ("PAGE" if stem == "page" else "ROUTE")
