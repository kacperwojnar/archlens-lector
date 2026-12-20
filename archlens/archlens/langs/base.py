"""Language-neutral symbol records and helpers shared by every extractor.

An extractor turns one source file into a FileSymbols: the types it declares, their members, and for
every member the calls, type references, endpoints and published messages found in its body. Nothing
here is resolved yet; names stay names until analyzer.Resolver links them across files.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from tree_sitter import Node

HTTP_VERBS = {"get", "post", "put", "delete", "patch", "head", "options", "all", "any"}
# Calls that register an HTTP route when their first argument is a path literal, across frameworks:
# ASP.NET minimal APIs (MapGet), Express/Koa/Fastify (get), Flask/FastAPI decorators, Go net/http and gin.
ROUTE_CALLS = {
    "mapget": "GET", "mappost": "POST", "mapput": "PUT", "mapdelete": "DELETE", "mappatch": "PATCH",
    "mapmethods": "ANY", "map": "ANY", "mapfallback": "ANY", "maphub": "HUB",
    "get": "GET", "post": "POST", "put": "PUT", "delete": "DELETE", "patch": "PATCH", "head": "HEAD",
    "options": "OPTIONS", "all": "ANY", "route": "ANY", "handlefunc": "ANY", "handle": "ANY", "any": "ANY",
    "api_route": "ANY", "websocket": "WS",
}
# Calls that hand a message to a bus or mediator: MassTransit, NServiceBus, MediatR, Rebus, CAP, Kafka clients.
PUBLISH_CALLS = {
    "publish", "publishasync", "send", "sendasync", "sendlocal", "produce", "produceasync", "schedulesend",
    "schedulepublish", "respondasync", "dispatch", "emit", "enqueue",
}


@dataclass
class CallSite:
    name: str
    recv: str | None  # receiver text ("_repo", "this.repo", "Helper"), None when unqualified, "…" when complex
    line: int
    kind: str = "call"  # call | new | render
    args: int = -1


@dataclass
class Member:
    name: str
    kind: str  # method | ctor | property | field | event | function | component | operator | indexer | enum | main
    signature: str
    start: int  # 1-based, inclusive, includes leading doc comments and attributes
    end: int
    text: str  # normalized source used for change detection
    params: list[tuple[str | None, str]] = field(default_factory=list)  # (type, name)
    returns: str | None = None
    modifiers: list[str] = field(default_factory=list)
    doc: str = ""
    calls: list[CallSite] = field(default_factory=list)
    refs: set[str] = field(default_factory=set)
    locals: dict[str, str] = field(default_factory=dict)
    endpoints: list[tuple[str, str]] = field(default_factory=list)
    publishes: list[str] = field(default_factory=list)
    decorators: list[str] = field(default_factory=list)
    value_type: str | None = None  # declared type of a field or property


@dataclass
class TypeSym:
    name: str
    kind: str  # class | interface | struct | record | enum | trait | delegate | type | module | program
    namespace: str
    start: int
    end: int
    header: str  # normalized declaration text without the body, for change detection
    modifiers: list[str] = field(default_factory=list)
    bases: list[str] = field(default_factory=list)
    doc: str = ""
    attributes: list[str] = field(default_factory=list)
    members: list[Member] = field(default_factory=list)
    outer: str | None = None  # dotted name of the enclosing type for nested types
    synthetic: bool = False  # a file- or program-level container rather than a declared type
    consumes: list[str] = field(default_factory=list)
    route_prefix: str = ""
    refs: set[str] = field(default_factory=set)  # names referenced by the declaration itself


@dataclass
class Import:
    module: str  # "Shop.Data", "./lib/api", ".places", "net/http"
    names: dict[str, str] = field(default_factory=dict)  # local name -> imported name ("*" for the module itself)
    static: bool = False
    is_global: bool = False  # C# global using: applies to every file of the project


@dataclass
class FileSymbols:
    path: str
    lang: str
    namespace: str = ""
    imports: list[Import] = field(default_factory=list)
    types: list[TypeSym] = field(default_factory=list)
    error: str | None = None


def normalize(text: str) -> str:
    """Line endings and trailing whitespace do not count as changes (autocrlf checkouts differ from blobs)."""
    return "\n".join(line.rstrip() for line in text.replace("\r\n", "\n").replace("\r", "\n").split("\n")).strip("\n")


_WS = re.compile(r"\s+")


def collapse(text: str, limit: int = 240) -> str:
    out = _WS.sub(" ", text).strip()
    return out if len(out) <= limit else out[: limit - 1] + "…"


class Extractor:
    """Base class: holds the source of one file and small helpers over tree-sitter nodes."""

    lang = "?"

    def __init__(self, language):
        from tree_sitter import Parser

        self.parser = Parser(language)
        self.src = b""

    # --- entry point -------------------------------------------------------------------------------------
    def extract(self, path: str, source: str) -> FileSymbols:
        self.src = source.encode("utf-8")
        self.path = path
        fs = FileSymbols(path=path, lang=self.lang)
        try:
            tree = self.parser.parse(self.src)
            self.visit_file(tree.root_node, fs)
        except RecursionError:
            fs.error = "file is nested too deeply to analyze"
        return fs

    def visit_file(self, root: Node, fs: FileSymbols) -> None:  # pragma: no cover - abstract
        raise NotImplementedError

    # --- node helpers ------------------------------------------------------------------------------------
    def t(self, node: Node | None) -> str:
        if node is None:
            return ""
        return self.src[node.start_byte : node.end_byte].decode("utf-8", "replace")

    def span_text(self, start_byte: int, end_byte: int) -> str:
        return self.src[start_byte:end_byte].decode("utf-8", "replace")

    @staticmethod
    def line(node: Node) -> int:
        return node.start_point[0] + 1

    @staticmethod
    def end_line(node: Node) -> int:
        row, col = node.end_point
        return row + 1 if col > 0 or row == node.start_point[0] else row

    @staticmethod
    def field(node: Node, *names: str) -> Node | None:
        for name in names:
            child = node.child_by_field_name(name)
            if child is not None:
                return child
        return None

    @staticmethod
    def children_of(node: Node | None, *types: str) -> list[Node]:
        if node is None:
            return []
        return [c for c in node.named_children if not types or c.type in types]

    def leading_comments(self, node: Node, prefixes: tuple[str, ...]) -> tuple[list[Node], str]:
        """Contiguous comment siblings right above a node, e.g. /// docs in C# or // docs in Go."""
        found: list[Node] = []
        prev = node.prev_named_sibling
        expected_row = node.start_point[0] - 1
        while prev is not None and prev.type in ("comment", "line_comment", "block_comment", "documentation_comment"):
            if prev.end_point[0] < expected_row:
                break
            text = self.t(prev).lstrip()
            if not text.startswith(prefixes):
                break
            found.insert(0, prev)
            expected_row = prev.start_point[0] - 1
            prev = prev.prev_named_sibling
        return found, clean_doc("\n".join(self.t(c) for c in found))

    def member_text(self, start_node: Node, node: Node) -> str:
        return normalize(self.span_text(start_node.start_byte, node.end_byte))


_XML_TAG = re.compile(r"<[^>]+>")
_DOC_PREFIX = re.compile(r"^\s*(///|//!|//|/\*\*|/\*|\*/|\*|#)\s?")


def clean_doc(raw: str, limit: int = 600) -> str:
    """Comment markup to plain prose: strips comment leaders, XML doc tags and JSDoc tags."""
    if not raw:
        return ""
    lines = []
    for line in raw.replace("\r\n", "\n").split("\n"):
        line = _DOC_PREFIX.sub("", line).rstrip()
        if line.endswith("*/"):
            line = line[:-2].rstrip()
        if line.strip().startswith("@") and lines:
            break  # JSDoc/JavaDoc tag section; keep only the description
        lines.append(line)
    text = _XML_TAG.sub(" ", "\n".join(lines))
    text = re.sub(r'<see cref="([^"]+)"\s*/>', r"\1", text)
    text = _WS.sub(" ", text).strip()
    return text if len(text) <= limit else text[: limit - 1] + "…"


def split_receiver(callee: str) -> tuple[str | None, str]:
    """'a.b?.Foo<T>' -> ('a.b', 'Foo'); 'Foo' -> (None, 'Foo'); complex receivers become '…'."""
    text = re.sub(r"<[^<>()]*>$", "", callee.strip())
    text = text.replace("?.", ".").replace("!.", ".").replace("::", ".").replace("->", ".")
    if "." not in text:
        return None, text.strip()
    recv, _, name = text.rpartition(".")
    recv = recv.strip()
    if any(ch in recv for ch in "()[]{}\"'` \n") or not recv:
        recv = "…"
    return recv, name.strip()


_GENERIC_ARGS = re.compile(r"[A-Za-z_][\w]*")


def type_names(type_text: str) -> list[str]:
    """All identifiers in a type expression: 'Dictionary<string, List<Foo>>' -> [Dictionary, string, List, Foo]."""
    return _GENERIC_ARGS.findall(type_text or "")


def base_type_name(type_text: str | None) -> str | None:
    """Outer name of a type expression, without namespace, generics, nullability or arrays."""
    if not type_text:
        return None
    text = type_text.strip().lstrip("*&").strip()
    text = re.sub(r"^(readonly|ref|out|in|params|const|final|mut)\s+", "", text)
    text = text.split("<", 1)[0].split("[", 1)[0].rstrip("?*! ").strip()
    if "|" in text:
        parts = [p.strip() for p in text.split("|") if p.strip() not in ("None", "null", "undefined")]
        text = parts[0] if parts else ""
    if text.startswith("Optional["):
        text = text[9:]
    text = text.rsplit(".", 1)[-1]
    return text or None


def generic_args(type_text: str | None) -> list[str]:
    if not type_text or "<" not in type_text:
        return []
    inner = type_text[type_text.index("<") + 1 : type_text.rindex(">")] if ">" in type_text else ""
    depth, cur, out = 0, "", []
    for ch in inner:
        if ch == "<":
            depth += 1
        elif ch == ">":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur.strip())
            cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur.strip())
    return out
