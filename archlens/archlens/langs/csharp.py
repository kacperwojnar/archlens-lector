"""C# extractor: namespaces (block and file-scoped), classes, records, structs, interfaces, enums, delegates,
primary constructors, top-level statements, minimal-API routes, controller routes and bus messages."""
from __future__ import annotations

import re

import tree_sitter_c_sharp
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
    generic_args,
    normalize,
)

TYPE_KINDS = {
    "class_declaration": "class",
    "interface_declaration": "interface",
    "struct_declaration": "struct",
    "record_declaration": "record",
    "record_struct_declaration": "record",
    "enum_declaration": "enum",
}
CONSUMER_INTERFACES = {
    "IConsumer", "IHandleMessages", "INotificationHandler", "IRequestHandler", "IHandler", "IMessageHandler",
    "IEventHandler", "ICommandHandler", "IIntegrationEventHandler", "IJobConsumer", "IConsumerOf",
}
HTTP_ATTRIBUTES = {"HttpGet": "GET", "HttpPost": "POST", "HttpPut": "PUT", "HttpDelete": "DELETE",
                   "HttpPatch": "PATCH", "HttpHead": "HEAD", "HttpOptions": "OPTIONS"}
STRING_NODES = {"string_literal", "verbatim_string_literal", "raw_string_literal", "interpolated_string_expression"}
_USING = re.compile(r"^(?:global\s+)?using\s+(static\s+)?(?:(\w+)\s*=\s*)?([^;]+?)\s*;", re.S)
_SIMPLE_RECV = re.compile(r"^[\w.]+$")


class CSharpExtractor(Extractor):
    lang = "csharp"

    def __init__(self):
        super().__init__(Language(tree_sitter_c_sharp.language()))
        self._handlers: list[Member] = []

    # --- file and namespace scopes -----------------------------------------------------------------------
    def visit_file(self, root: Node, fs: FileSymbols) -> None:
        program: list[Node] = []
        self._scope(root, fs, "", program)
        if program:
            fs.types.append(self._program(program, fs.namespace))

    def _scope(self, node: Node, fs: FileSymbols, ns: str, program: list[Node]) -> None:
        current = ns
        for child in node.named_children:
            tp = child.type
            if tp == "using_directive":
                imp = self._using(child)
                if imp:
                    fs.imports.append(imp)
            elif tp == "file_scoped_namespace_declaration":
                current = _join(ns, self.t(self.field(child, "name")))
                fs.namespace = current
                self._scope(child, fs, current, program)
            elif tp == "namespace_declaration":
                inner = _join(current, self.t(self.field(child, "name")))
                fs.namespace = fs.namespace or inner
                body = self.field(child, "body")
                if body is not None:
                    self._scope(body, fs, inner, program)
            elif tp in TYPE_KINDS:
                fs.types.extend(self._type(child, current, None))
            elif tp == "delegate_declaration":
                fs.types.append(self._delegate(child, current, None))
            elif tp == "global_statement":
                program.append(child)

    def _using(self, node: Node) -> Import | None:
        m = _USING.match(self.t(node).strip())
        if not m:
            return None
        static, alias, target = m.group(1), m.group(2), collapse(m.group(3))
        imp = Import(module=target, static=bool(static), is_global=self.t(node).lstrip().startswith("global"))
        if alias:
            imp.names[alias] = target
        return imp

    # --- types -------------------------------------------------------------------------------------------
    def _type(self, node: Node, ns: str, outer: str | None) -> list[TypeSym]:
        name = self.t(self.field(node, "name"))
        full = f"{outer}.{name}" if outer else name
        docs, doc = self.leading_comments(node, ("///", "/**"))
        start = docs[0] if docs else node
        kind = TYPE_KINDS[node.type]
        body = self.field(node, "body") or next(
            (c for c in node.named_children if c.type in ("declaration_list", "enum_member_declaration_list")), None)
        header_end = body.start_byte if body is not None else node.end_byte
        ts = TypeSym(
            name=full, kind=kind, namespace=ns, start=self.line(start), end=self.end_line(node),
            header=normalize(self.span_text(start.start_byte, header_end)),
            modifiers=self._modifiers(node), doc=doc, attributes=self._attributes(node), outer=outer,
        )
        base_list = next((c for c in node.named_children if c.type == "base_list"), None)
        for base in self.children_of(base_list):
            if base.type == "argument_list":
                continue
            if base.type == "primary_constructor_base_type":
                base = self.field(base, "type") or base.named_children[0]
            ts.bases.append(collapse(self.t(base)))
        for b in ts.bases:
            if base_type_name(b) in CONSUMER_INTERFACES:
                args = generic_args(b)
                if args:
                    ts.consumes.append(base_type_name(args[0]) or args[0])
        for part in [base_list, *[c for c in node.named_children if c.type in (
                "type_parameter_constraints_clause", "parameter_list", "attribute_list")]]:
            if part is not None:
                ts.refs |= self._type_refs(part)
        route = self._attribute_route(node, "Route")
        if route is not None:
            ts.route_prefix = route.replace("[controller]", re.sub(r"Controller$", "", name).lower())

        plist = next((c for c in node.named_children if c.type == "parameter_list"), None)
        if plist is not None:
            params = self._params(plist)
            if kind == "record":
                for (ptype, pname), pnode in zip(params, self.children_of(plist, "parameter")):
                    ts.members.append(Member(
                        name=pname, kind="property", signature=collapse(f"{ptype or ''} {pname}"),
                        start=self.line(pnode), end=self.end_line(pnode), text=normalize(self.t(pnode)),
                        params=[], value_type=ptype, modifiers=["public"], refs=self._type_refs(pnode)))
            else:
                ctor = Member(
                    name=name, kind="ctor", signature=collapse(f"{name}{self.t(plist)}"),
                    start=self.line(plist), end=self.end_line(plist), text=normalize(self.t(plist)),
                    params=params, modifiers=["primary"], refs=self._type_refs(plist))
                ts.members.append(ctor)

        out = [ts]
        if body is not None:
            for child in body.named_children:
                tp = child.type
                if tp in TYPE_KINDS:
                    out.extend(self._type(child, ns, full))
                elif tp == "delegate_declaration":
                    out.append(self._delegate(child, ns, full))
                elif tp == "enum_member_declaration":
                    nm = self.t(self.field(child, "name")) or self.t(child)
                    ts.members.append(Member(name=nm, kind="enum", signature=collapse(self.t(child)),
                                             start=self.line(child), end=self.end_line(child),
                                             text=normalize(self.t(child))))
                else:
                    ts.members.extend(self._member(child, ts, name))
        for m in ts.members:
            if m.kind == "property" and m.value_type and base_type_name(m.value_type) == "Event":
                args = generic_args(m.value_type)
                if args:
                    ts.consumes.append(base_type_name(args[0]) or args[0])
            if ts.route_prefix:
                m.endpoints = [(verb, _join_route(ts.route_prefix, route)) for verb, route in m.endpoints]
        return out

    def _delegate(self, node: Node, ns: str, outer: str | None) -> TypeSym:
        name = self.t(self.field(node, "name"))
        docs, doc = self.leading_comments(node, ("///", "/**"))
        start = docs[0] if docs else node
        return TypeSym(name=f"{outer}.{name}" if outer else name, kind="delegate", namespace=ns,
                       start=self.line(start), end=self.end_line(node),
                       header=normalize(self.span_text(start.start_byte, node.end_byte)),
                       modifiers=self._modifiers(node), doc=doc, outer=outer, refs=self._type_refs(node))

    def _program(self, statements: list[Node], ns: str) -> TypeSym:
        first, last = statements[0], statements[-1]
        member = Member(name="<top-level statements>", kind="main", signature="top-level statements",
                        start=self.line(first), end=self.end_line(last),
                        text=normalize(self.span_text(first.start_byte, last.end_byte)))
        self._handlers = []
        for stmt in statements:
            self._analyze(stmt, member)
        handlers, self._handlers = self._handlers, []
        return TypeSym(name="Program", kind="program", namespace=ns, start=member.start, end=member.end,
                       header="", synthetic=True, members=[member, *handlers])

    # --- members -----------------------------------------------------------------------------------------
    def _member(self, node: Node, owner: TypeSym, short_name: str) -> list[Member]:
        tp = node.type
        docs, doc = self.leading_comments(node, ("///", "/**"))
        start = docs[0] if docs else node
        text = self.member_text(start, node)
        mods = self._modifiers(node)
        attrs = self._attributes(node)
        common = dict(start=self.line(start), end=self.end_line(node), text=text, modifiers=mods, doc=doc,
                      decorators=attrs)

        if tp in ("field_declaration", "event_field_declaration"):
            decl = next((c for c in node.named_children if c.type == "variable_declaration"), None)
            if decl is None:
                return []
            vtype = self.t(self.field(decl, "type"))
            out = []
            for d in self.children_of(decl, "variable_declarator"):
                nm = self.t(self.field(d, "name") or next((c for c in d.named_children if c.type == "identifier"), None))
                m = Member(name=nm, kind="event" if tp == "event_field_declaration" else "field",
                           signature=collapse(" ".join([*mods, vtype, nm])), value_type=vtype, **common)
                self._analyze(node, m)
                out.append(m)
            return out

        body = self.field(node, "body")
        sig_start = next((c for c in node.children if c.type != "attribute_list" and c.type != "comment"), node)
        sig_end = body.start_byte if body is not None else node.end_byte
        signature = collapse(self.span_text(sig_start.start_byte, sig_end).rstrip().rstrip(";").rstrip("=>"))

        if tp == "property_declaration":
            vtype = self.t(self.field(node, "type"))
            nm = self.t(self.field(node, "name"))
            m = Member(name=nm, kind="property", signature=collapse(" ".join([*mods, vtype, nm])),
                       value_type=vtype, **common)
        elif tp == "indexer_declaration":
            vtype = self.t(self.field(node, "type"))
            m = Member(name="this[]", kind="indexer", signature=signature, value_type=vtype,
                       params=self._params(self.field(node, "parameters")), **common)
        elif tp in ("method_declaration", "local_function_statement"):
            m = Member(name=self.t(self.field(node, "name")), kind="method", signature=signature,
                       returns=self.t(self.field(node, "returns", "type")) or None,
                       params=self._params(self.field(node, "parameters")), **common)
        elif tp == "constructor_declaration":
            m = Member(name=short_name, kind="ctor", signature=signature,
                       params=self._params(self.field(node, "parameters")), **common)
        elif tp == "destructor_declaration":
            m = Member(name=f"~{short_name}", kind="method", signature=signature, **common)
        elif tp in ("operator_declaration", "conversion_operator_declaration"):
            op = self.field(node, "operator")
            label = f"operator {self.t(op)}" if op is not None else collapse(signature.split("(")[0].split()[-1])
            m = Member(name=label, kind="operator", signature=signature,
                       params=self._params(self.field(node, "parameters")), **common)
        elif tp == "event_declaration":
            vtype = self.t(self.field(node, "type"))
            m = Member(name=self.t(self.field(node, "name")), kind="event", signature=signature,
                       value_type=vtype, **common)
        elif tp == "delegate_declaration":
            m = Member(name=self.t(self.field(node, "name")), kind="method", signature=signature, **common)
        else:
            return []

        for attr in self._attribute_nodes(node):
            verb = HTTP_ATTRIBUTES.get(self.t(self.field(attr, "name")))
            if verb:
                m.endpoints.append((verb, self._first_string(attr) or ""))
        self._handlers = []
        self._analyze(node, m)
        handlers, self._handlers = self._handlers, []
        return [m, *handlers]

    # --- body analysis -----------------------------------------------------------------------------------
    def _analyze(self, root: Node, m: Member) -> None:
        skip: set[int] = set()
        skip_tree: set[int] = set()
        group_routes: dict[str, str] = {}
        stack = [root]
        while stack:
            n = stack.pop()
            tp = n.type
            if (tp == "attribute_list" and n is not root) or n.id in skip_tree:
                continue
            if tp in ("member_access_expression", "member_binding_expression"):
                nm = self.field(n, "name")
                if nm is not None:
                    skip.add(nm.id)
            elif tp == "invocation_expression":
                handler = self._invocation(n, m, group_routes)
                if handler is not None:
                    skip_tree.add(handler.id)
            elif tp == "object_creation_expression":
                tnode = self.field(n, "type")
                nm = base_type_name(self.t(tnode))
                if nm:
                    m.calls.append(CallSite(nm, None, self.line(n), "new"))
            elif tp == "parameter":
                ptype, pname = self.field(n, "type"), self.field(n, "name")
                if ptype is not None and pname is not None:
                    m.locals[self.t(pname)] = self.t(ptype)
                if pname is not None:
                    skip.add(pname.id)
            elif tp == "variable_declaration":
                self._locals(n, m)
            elif tp in ("foreach_statement", "declaration_expression", "declaration_pattern"):
                ttype = self.field(n, "type")
                tname = self.field(n, "left", "name")
                if ttype is not None and tname is not None and ttype.type != "implicit_type":
                    m.locals[self.t(tname)] = self.t(ttype)
            elif tp in ("variable_declarator", "local_function_statement", "method_declaration",
                        "property_declaration", "name_colon", "name_equals"):
                nm = self.field(n, "name") or next((c for c in n.named_children if c.type == "identifier"), None)
                if nm is not None:
                    skip.add(nm.id)
            elif tp == "assignment_expression" and n.parent is not None and n.parent.type in (
                    "initializer_expression", "anonymous_object_creation_expression"):
                left = self.field(n, "left")
                if left is not None:
                    skip.add(left.id)
            elif tp == "identifier":
                if n.id not in skip:
                    text = self.t(n)
                    if text[:1].isupper():
                        m.refs.add(text)
                continue
            elif tp in TYPE_KINDS and n is not root:
                continue
            stack.extend(reversed(n.named_children))

    def _invocation(self, n: Node, m: Member, group_routes: dict[str, str]) -> Node | None:
        """Records one call. Returns the lambda of a route registration, which becomes its own member."""
        fn = self.field(n, "function")
        args = self.field(n, "arguments")
        arg_nodes = self.children_of(args, "argument")
        recv, name, gargs = self._callee(fn)
        if not name:
            return None
        low = name.lower()
        if low in ROUTE_CALLS and arg_nodes:
            route = self._string_value(arg_nodes[0])
            if route is not None and (route.startswith("/") or route == "" or low.startswith("map")):
                prefix = group_routes.get(recv or "", "")
                verb, full = ROUTE_CALLS[low], _join_route(prefix, route)
                handler = arg_nodes[-1].named_children[-1] if len(arg_nodes) > 1 and arg_nodes[-1].named_children else None
                if handler is not None and handler.type in ("lambda_expression", "anonymous_method_expression"):
                    label = f"{verb} {full}"
                    ep = Member(name=label, kind="endpoint", signature=collapse(f"{label} {self.t(self.field(handler, 'parameters'))}"),
                                start=self.line(n), end=self.end_line(n), text=normalize(self.t(n)),
                                endpoints=[(verb, full)], modifiers=["public"])
                    self._analyze(handler, ep)
                    self._handlers.append(ep)
                    m.calls.append(CallSite(label, None, self.line(n), "route"))
                    return handler
                m.calls.append(CallSite(name, recv, self.line(n), "call", len(arg_nodes)))
                m.endpoints.append((verb, full))
                if handler is not None and handler.type in ("identifier", "member_access_expression"):
                    hrecv, hname, _ = self._callee(handler) if handler.type != "identifier" else (None, self.t(handler), [])
                    m.calls.append(CallSite(hname, hrecv, self.line(n), "call"))
                return None
        m.calls.append(CallSite(name, recv, self.line(n), "call", len(arg_nodes)))
        if low == "mapgroup" and arg_nodes:
            route = self._string_value(arg_nodes[0])
            parent = n.parent
            if parent is not None and parent.type == "equals_value_clause":
                parent = parent.parent
            if route is not None and parent is not None and parent.type == "variable_declarator":
                var = self.t(self.field(parent, "name") or parent.named_children[0])
                group_routes[var] = _join_route(group_routes.get(recv or "", ""), route)
        if low in PUBLISH_CALLS:
            msg = None
            if arg_nodes:
                creation = _find(arg_nodes[0], "object_creation_expression")
                if creation is not None:
                    msg = base_type_name(self.t(self.field(creation, "type")))
            if msg is None and gargs:
                msg = base_type_name(gargs[0])
            if msg:
                m.publishes.append(msg)

    def _callee(self, fn: Node | None) -> tuple[str | None, str, list[str]]:
        if fn is None:
            return None, "", []
        if fn.type == "member_access_expression":
            name_node = self.field(fn, "name")
            name, gargs = self._simple_name(name_node)
            expr = self.field(fn, "expression")
            recv_text = re.sub(r"\s+", "", self.t(expr)).replace("?", "").replace("!", "")
            return (recv_text if _SIMPLE_RECV.match(recv_text) else "…"), name, gargs
        if fn.type in ("identifier", "generic_name"):
            name, gargs = self._simple_name(fn)
            return None, name, gargs
        if fn.type == "member_binding_expression":
            name, gargs = self._simple_name(self.field(fn, "name"))
            return "…", name, gargs
        if fn.type == "conditional_access_expression":
            binding = _find(fn, "member_binding_expression")
            cond = fn.named_children[0] if fn.named_children else None
            name, gargs = self._simple_name(self.field(binding, "name")) if binding is not None else ("", [])
            recv_text = re.sub(r"\s+", "", self.t(cond))
            return (recv_text if _SIMPLE_RECV.match(recv_text) else "…"), name, gargs
        return "…", "", []

    def _simple_name(self, node: Node | None) -> tuple[str, list[str]]:
        if node is None:
            return "", []
        if node.type == "generic_name":
            ident = next((c for c in node.named_children if c.type == "identifier"), None)
            targs = next((c for c in node.named_children if c.type == "type_argument_list"), None)
            return self.t(ident), [self.t(c) for c in self.children_of(targs)]
        return self.t(node), []

    def _locals(self, decl: Node, m: Member) -> None:
        tnode = self.field(decl, "type")
        implicit = tnode is None or tnode.type == "implicit_type"
        for d in self.children_of(decl, "variable_declarator"):
            nm = self.field(d, "name") or next((c for c in d.named_children if c.type == "identifier"), None)
            if nm is None:
                continue
            if not implicit:
                m.locals[self.t(nm)] = self.t(tnode)
                continue
            value = next((c for c in d.named_children if c is not nm and c.type != "bracketed_argument_list"), None)
            if value is not None and value.type == "equals_value_clause":
                value = value.named_children[0] if value.named_children else None
            while value is not None and value.type in ("await_expression", "parenthesized_expression"):
                value = value.named_children[0] if value.named_children else None
            if value is not None and value.type == "object_creation_expression":
                m.locals[self.t(nm)] = self.t(self.field(value, "type"))
            elif value is not None and value.type == "cast_expression":
                m.locals[self.t(nm)] = self.t(self.field(value, "type"))

    # --- small helpers -----------------------------------------------------------------------------------
    def _type_refs(self, node: Node) -> set[str]:
        tmp = Member(name="", kind="", signature="", start=0, end=0, text="")
        self._analyze(node, tmp)
        return tmp.refs

    def _params(self, plist: Node | None) -> list[tuple[str | None, str]]:
        out = []
        for p in self.children_of(plist, "parameter"):
            ptype = self.field(p, "type")
            out.append((self.t(ptype) or None, self.t(self.field(p, "name"))))
        return out

    def _modifiers(self, node: Node) -> list[str]:
        return [self.t(c) for c in node.children if c.type == "modifier"]

    def _attribute_nodes(self, node: Node) -> list[Node]:
        out = []
        for al in node.children:
            if al.type == "attribute_list":
                out.extend(c for c in al.named_children if c.type == "attribute")
        return out

    def _attributes(self, node: Node) -> list[str]:
        return [self.t(self.field(a, "name")) for a in self._attribute_nodes(node)]

    def _attribute_route(self, node: Node, attr_name: str) -> str | None:
        for a in self._attribute_nodes(node):
            if self.t(self.field(a, "name")) == attr_name:
                return self._first_string(a) or ""
        return None

    def _first_string(self, node: Node) -> str | None:
        lit = _find(node, *STRING_NODES)
        return self._literal(lit) if lit is not None else None

    def _string_value(self, arg: Node) -> str | None:
        expr = arg.named_children[-1] if arg.named_children else None
        if expr is None or expr.type not in STRING_NODES:
            return None
        return self._literal(expr)

    def _literal(self, node: Node) -> str:
        text = self.t(node)
        text = text.lstrip("$@")
        return text.strip('"')


def _join(a: str, b: str) -> str:
    return f"{a}.{b}" if a and b else (a or b)


def _join_route(prefix: str, route: str) -> str:
    if not prefix:
        return route if route.startswith("/") or not route else "/" + route
    return "/" + "/".join(p.strip("/") for p in (prefix, route) if p.strip("/"))


def _find(node: Node | None, *types: str) -> Node | None:
    if node is None:
        return None
    stack = [node]
    while stack:
        n = stack.pop()
        if n.type in types:
            return n
        stack.extend(reversed(n.named_children))
    return None
