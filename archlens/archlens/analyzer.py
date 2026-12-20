"""Builds the model the viewer draws: modules, types with their members and bodies, the edges between types
(inheritance, use, calls, messages) and, when a scope has a base, what changed between base and head.

Resolution is name based but scoped like the languages scope names: C# and Java through namespaces and
usings, Go through packages and imports, Python and TypeScript through imports and tsconfig paths. Calls
are resolved through the receiver's declared type (locals, parameters, fields, primary constructors, this,
base), so `_repo.Save(x)` lands on the Save of the repository interface the field is declared as.
"""
from __future__ import annotations

import difflib
import posixpath
import re
import time
from collections import defaultdict
from dataclasses import dataclass, field

from .gitscope import Scope, is_ignored_path, RepoInfo
from .langs import LANGUAGE_FAMILY, dialect_for, parse_file
from .langs.base import CallSite, FileSymbols, Member, TypeSym, base_type_name
from .modules import ModuleInfo, ModuleMap

INVOKABLE = {"method", "ctor", "function", "operator", "indexer", "component"}
TS_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js", "/index.jsx"]


# --- ids shared by head and base so the two sides can be compared --------------------------------------------
def type_id(family: str, path: str, ts: TypeSym) -> str:
    if ts.synthetic:
        return f"{family}:{path}" if ts.kind == "module" else f"{family}:{path}#{ts.name}"
    if family in ("csharp", "java"):
        return f"{family}:{ts.namespace + '.' if ts.namespace else ''}{ts.name}"
    if family == "go":
        return f"go:{ts.namespace}.{ts.name}"
    return f"{family}:{path}#{ts.name}"


def member_ids(tid: str, members: list[Member]) -> list[str]:
    seen: dict[str, int] = {}
    out = []
    for m in members:
        key = m.name
        if m.kind in INVOKABLE:
            key += "(" + ",".join(re.sub(r"\s+", "", t or "_") for t, _ in m.params) + ")"
        n = seen.get(key, 0) + 1
        seen[key] = n
        out.append(f"{tid}::{key}" + (f"~{n}" if n > 1 else ""))
    return out


@dataclass
class FileCtx:
    path: str
    lang: str
    family: str
    namespace: str
    module: ModuleInfo
    usings: set[str] = field(default_factory=set)
    static_usings: list[str] = field(default_factory=list)
    aliases: dict[str, str] = field(default_factory=dict)
    imports: dict[str, tuple[str | None, str]] = field(default_factory=dict)  # local -> (file, name)
    go_imports: dict[str, str] = field(default_factory=dict)  # alias -> import path
    types: list["TypeRec"] = field(default_factory=list)
    module_type: "TypeRec | None" = None


@dataclass
class MemberRec:
    id: str
    sym: Member
    type: "TypeRec"
    ctx: FileCtx
    calls: list[tuple[CallSite, str | None, str | None]] = field(default_factory=list)


@dataclass
class TypeRec:
    id: str
    sym: TypeSym
    ctx: FileCtx
    parts: list[tuple[FileCtx, TypeSym]] = field(default_factory=list)
    members: list[MemberRec] = field(default_factory=list)
    by_name: dict[str, list[MemberRec]] = field(default_factory=lambda: defaultdict(list))
    bases: list[tuple[str, "TypeRec | None"]] = field(default_factory=list)
    fields: dict[str, tuple[str, FileCtx]] = field(default_factory=dict)

    @property
    def simple(self) -> str:
        return self.sym.name.rsplit(".", 1)[-1]


class Resolver:
    def __init__(self, parsed: dict[str, FileSymbols], modules: ModuleMap):
        self.modules = modules
        self.files: dict[str, FileCtx] = {}
        self.types: dict[str, TypeRec] = {}
        self.by_simple: dict[tuple[str, str], list[TypeRec]] = defaultdict(list)
        self.by_dir: dict[tuple[str, str], list[FileCtx]] = defaultdict(list)
        self._type_cache: dict[tuple[str, str, str], TypeRec | None] = {}
        global_usings: dict[str, set[str]] = defaultdict(set)

        for path, fs in parsed.items():
            family = LANGUAGE_FAMILY.get(fs.lang, fs.lang)
            ctx = FileCtx(path=path, lang=fs.lang, family=family, namespace=fs.namespace,
                          module=modules.module_for(path))
            self.files[path] = ctx
            self.by_dir[(family, posixpath.dirname(path))].append(ctx)
            for imp in fs.imports:
                if family in ("csharp", "java"):
                    if imp.names and family == "csharp":
                        ctx.aliases.update(imp.names)
                    elif imp.static:
                        ctx.static_usings.append(imp.module)
                    else:
                        ctx.usings.add(imp.module)
                        if family == "java":
                            for local in imp.names:
                                ctx.aliases[local] = f"{imp.module}.{local}"
                    if imp.is_global and not imp.static and not imp.names:
                        global_usings[ctx.module.id].add(imp.module)
                elif family == "go":
                    for alias in imp.names:
                        ctx.go_imports[alias] = imp.module
            for ts in fs.types:
                tid = type_id(family, path, ts)
                existing = self.types.get(tid)
                if existing is not None and family == "csharp" and not ts.synthetic:
                    existing.parts.append((ctx, ts))  # partial type
                    rec = existing
                else:
                    if existing is not None:
                        tid = f"{tid}@{path}"
                    rec = TypeRec(id=tid, sym=ts, ctx=ctx, parts=[(ctx, ts)])
                    self.types[tid] = rec
                    self.by_simple[(family, rec.simple)].append(rec)
                if ts.synthetic and ts.kind == "module":
                    ctx.module_type = rec
                ctx.types.append(rec)
                for mid, m in zip(member_ids(rec.id, ts.members), ts.members):
                    if any(x.id == mid for x in rec.by_name.get(m.name, [])):
                        mid = f"{mid}@{path}"
                    mrec = MemberRec(id=mid, sym=m, type=rec, ctx=ctx)
                    rec.members.append(mrec)
                    rec.by_name[m.name].append(mrec)
        for ctx in self.files.values():
            ctx.usings |= global_usings.get(ctx.module.id, set())
        # python and typescript imports need the full file list
        all_paths = set(self.files)
        for path, fs in parsed.items():
            ctx = self.files[path]
            if ctx.family == "js":
                for imp in fs.imports:
                    target = self._ts_target(path, imp.module, ctx.module, all_paths)
                    for local, name in imp.names.items():
                        ctx.imports[local] = (target, name)
            elif ctx.family == "python":
                for imp in fs.imports:
                    self._py_import(ctx, imp, all_paths)

        for rec in self.types.values():
            for ctx, part in rec.parts:
                for b in part.bases:
                    rec.bases.append((b, self.resolve_type(b, ctx, rec)))
                for m in rec.members:
                    if m.ctx is not ctx:
                        continue
                    s = m.sym
                    if s.value_type and s.kind in ("field", "property", "event"):
                        rec.fields.setdefault(s.name, (s.value_type, ctx))
                    if s.kind == "ctor" and ("primary" in s.modifiers):
                        for ptype, pname in s.params:
                            if ptype:
                                rec.fields.setdefault(pname, (ptype, ctx))

    # --- import targets ----------------------------------------------------------------------------------
    def _ts_target(self, path: str, spec: str, module: ModuleInfo, all_paths: set[str]) -> str | None:
        bases = []
        if spec.startswith("."):
            bases.append(posixpath.normpath(posixpath.join(posixpath.dirname(path), spec)))
        else:
            for pattern, targets in module.tsconfig_paths.items():
                prefix = pattern.rstrip("*")
                if spec.startswith(prefix) or spec == pattern:
                    rest = spec[len(prefix):]
                    for t in targets:
                        root = posixpath.join(module.path, module.ts_base_url or ".")
                        bases.append(posixpath.normpath(posixpath.join(root, t.replace("*", rest))))
        for base in bases:
            base = base.lstrip("./") if base.startswith("./") else base
            if base in all_paths:
                return base
            stem = re.sub(r"\.(m?js|cjs|jsx)$", "", base)
            for ext in TS_EXTENSIONS:
                if stem + ext in all_paths:
                    return stem + ext
        return None

    def _py_import(self, ctx: FileCtx, imp, all_paths: set[str]) -> None:
        def module_file(dotted: str, rel_dir: str | None) -> str | None:
            parts = dotted.split(".") if dotted else []
            if rel_dir is not None:
                stem = posixpath.join(rel_dir, *parts) if parts else rel_dir
                for cand in (stem + ".py", posixpath.join(stem, "__init__.py")):
                    if cand.lstrip("/") in all_paths:
                        return cand.lstrip("/")
                return None
            suffixes = ("/".join(parts) + ".py", "/".join(parts) + "/__init__.py")
            for p in all_paths:
                if p.endswith(suffixes) and (p in suffixes or p.endswith(tuple("/" + s for s in suffixes))):
                    return p
            return None

        module = imp.module
        rel_dir = None
        if module.startswith("."):
            dots = len(module) - len(module.lstrip("."))
            rel_dir = posixpath.dirname(ctx.path)
            for _ in range(dots - 1):
                rel_dir = posixpath.dirname(rel_dir)
            module = module[dots:]
        target = module_file(module, rel_dir)
        for local, name in imp.names.items():
            if name == "*" and local != "*":
                ctx.imports[local] = (target, "*")
                continue
            if local == "*":
                continue
            sub = module_file(f"{module}.{name}" if module else name, rel_dir)
            if sub is not None:
                ctx.imports[local] = (sub, "*")
            else:
                ctx.imports[local] = (target, name)

    # --- type names --------------------------------------------------------------------------------------
    def resolve_type(self, raw: str | None, ctx: FileCtx, near: TypeRec | None = None) -> TypeRec | None:
        if not raw:
            return None
        key = (ctx.path, raw, near.id if near else "")
        if key in self._type_cache:
            return self._type_cache[key]
        result = self._resolve_type(raw, ctx, near)
        self._type_cache[key] = result
        return result

    def _resolve_type(self, raw: str, ctx: FileCtx, near: TypeRec | None) -> TypeRec | None:
        text = re.sub(r"<.*$", "", raw.strip()).strip().lstrip("*&").rstrip("?[]*! ")
        text = re.sub(r"^(global::|typeof\s+)", "", text)
        if not text or not re.match(r"^[A-Za-z_][\w.]*$", text):
            return None
        fam = ctx.family
        if fam == "csharp" and text in ctx.aliases:
            text = ctx.aliases[text]
        if fam == "java" and text in ctx.aliases:
            text = ctx.aliases[text]
        simple = text.rsplit(".", 1)[-1]
        if fam in ("js", "python"):
            head = text.split(".", 1)[0]
            if head in ctx.imports:
                target, name = ctx.imports[head]
                if target is not None:
                    want = simple if "." in text else (name if name not in ("*", "default") else None)
                    tctx = self.files.get(target)
                    if tctx is not None:
                        for t in tctx.types:
                            if not t.sym.synthetic and (t.simple == want or (
                                    want is None and name == "default" and "default" in t.sym.modifiers)):
                                return t
                return None
        cands = self.by_simple.get((fam, simple), [])
        if not cands:
            return None
        if fam == "go":
            if "." in text:
                pkg = text.split(".", 1)[0]
                ipath = ctx.go_imports.get(pkg, "")
                matches = [c for c in cands if ipath and (ipath == c.sym.namespace or ipath.endswith("/" + c.sym.namespace))]
                return matches[0] if matches else None
            same = [c for c in cands if c.sym.namespace == ctx.namespace]
            return same[0] if same else None
        if fam in ("csharp", "java"):
            visible = [c for c in cands if self._visible(c, ctx, text, near)]
            if not visible:
                return None
            return max(visible, key=lambda c: (c.ctx.path == ctx.path, c.sym.namespace == ctx.namespace,
                                               c.ctx.module.id == ctx.module.id))
        same_file = [c for c in cands if c.ctx.path == ctx.path]
        if same_file:
            return same_file[0]
        non_synth = [c for c in cands if not c.sym.synthetic]
        return non_synth[0] if len(non_synth) == 1 else None

    @staticmethod
    def _visible(c: TypeRec, ctx: FileCtx, text: str, near: TypeRec | None) -> bool:
        ns = c.sym.namespace
        full = f"{ns}.{c.sym.name}" if ns else c.sym.name
        if "." in text:
            return full == text or full.endswith("." + text)
        if c.sym.outer:
            return near is not None and (near.sym.name == c.sym.outer or near.sym.name.startswith(c.sym.outer + ".")
                                         or near.id == c.id or c.ctx.path == ctx.path) or c.ctx.path == ctx.path
        if not ns or ns == ctx.namespace or ctx.namespace.startswith(ns + "."):
            return True
        return ns in ctx.usings

    # --- members -----------------------------------------------------------------------------------------
    def find_member(self, t: TypeRec | None, name: str, argc: int = -1, depth: int = 0) -> MemberRec | None:
        if t is None or depth > 6:
            return None
        cands = t.by_name.get(name)
        if cands:
            if argc >= 0 and len(cands) > 1:
                exact = [c for c in cands if len(c.sym.params) == argc]
                if exact:
                    return exact[0]
            return cands[0]
        for _, base in t.bases:
            found = self.find_member(base, name, argc, depth + 1)
            if found is not None:
                return found
        return None

    def field_type(self, t: TypeRec | None, name: str, depth: int = 0) -> TypeRec | None:
        if t is None or depth > 6:
            return None
        if name in t.fields:
            vtype, ctx = t.fields[name]
            return self.resolve_type(base_type_name(vtype) if "<" in vtype and not _is_wrapper(vtype) else _unwrap(vtype), ctx, t)
        for _, base in t.bases:
            found = self.field_type(base, name, depth + 1)
            if found is not None:
                return found
        return None

    def receiver_type(self, recv: str, mrec: MemberRec) -> TypeRec | None:
        t, ctx, m = mrec.type, mrec.ctx, mrec.sym
        segs = recv.split(".")
        first, rest = segs[0], segs[1:]
        cur: TypeRec | None
        if first in ("this", "self"):
            cur = t
        elif first in ("base", "super"):
            cur = next((b for _, b in t.bases if b is not None and b.sym.kind != "interface"), None)
        elif first in m.locals:
            cur = self.resolve_type(_unwrap(m.locals[first]), ctx, t)
        elif first in t.fields or self.field_type(t, first) is not None:
            cur = self.field_type(t, first)
        elif ctx.family in ("js", "python") and first in ctx.imports:
            target, name = ctx.imports[first]
            tctx = self.files.get(target) if target else None
            if tctx is None:
                return None
            if name in ("*",):
                if rest:
                    hit = next((x for x in tctx.types if x.simple == rest[0]), None)
                    if hit is not None:
                        cur, rest = hit, rest[1:]
                    else:
                        return None
                else:
                    return tctx.module_type
            else:
                cur = next((x for x in tctx.types if x.simple == name), None)
        elif t.sym.outer and t.ctx.family in ("csharp", "java") and first in (t.sym.outer.split(".")[-1],):
            cur = self.resolve_type(t.sym.outer, ctx, t)
        else:
            cur = self.resolve_type(first, ctx, t)
        for seg in rest:
            if cur is None:
                return None
            cur = self.field_type(cur, seg)
        return cur

    def resolve_call(self, c: CallSite, mrec: MemberRec) -> tuple[str | None, str | None]:
        t, ctx = mrec.type, mrec.ctx
        if c.kind == "route":
            hit = t.by_name.get(c.name)
            return (hit[0].id, t.id) if hit else (None, None)
        if c.kind == "new":
            target = self.resolve_type(c.name, ctx, t)
            if target is None:
                if ctx.family == "python":
                    return self._unqualified(c, mrec)
                return None, None
            ctor = self.find_member(target, target.simple if ctx.family in ("csharp", "java") else (
                "__init__" if ctx.family == "python" else "constructor"), c.args)
            if ctor is None and ctx.family == "csharp":
                ctor = next((m for m in target.members if m.sym.kind == "ctor"), None)
            return (ctor.id if ctor is not None else None), target.id
        if c.recv is None:
            return self._unqualified(c, mrec)
        if c.recv == "…":
            return None, None
        if ctx.family == "go" and "." not in c.recv and c.recv in ctx.go_imports and c.recv not in mrec.sym.locals:
            ipath = ctx.go_imports[c.recv]
            for (fam, d), ctxs in self.by_dir.items():
                if fam == "go" and d and (ipath == d or ipath.endswith("/" + d)):
                    for fctx in ctxs:
                        hit = self.find_member(fctx.module_type, c.name)
                        if hit is not None:
                            return hit.id, hit.type.id
                        tt = next((x for x in fctx.types if x.simple == c.name), None)
                        if tt is not None:
                            return None, tt.id
            return None, None
        target = self.receiver_type(c.recv, mrec)
        if target is None:
            return None, None
        hit = self.find_member(target, c.name, c.args)
        if hit is not None:
            return hit.id, hit.type.id
        return None, target.id

    def _unqualified(self, c: CallSite, mrec: MemberRec) -> tuple[str | None, str | None]:
        t, ctx = mrec.type, mrec.ctx
        hit = self.find_member(t, c.name, c.args)
        if hit is not None:
            return hit.id, hit.type.id
        if t.sym.outer:
            outer = self.resolve_type(t.sym.outer, ctx, t)
            hit = self.find_member(outer, c.name, c.args)
            if hit is not None:
                return hit.id, hit.type.id
        fm = ctx.module_type
        if fm is not None and fm is not t:
            hit = self.find_member(fm, c.name, c.args)
            if hit is not None:
                return hit.id, hit.type.id
        if c.kind == "render" or ctx.family in ("js", "python"):
            for x in ctx.types:
                if x.simple == c.name and not x.sym.synthetic:
                    return None, x.id
        if ctx.family in ("js", "python") and c.name in ctx.imports:
            target, name = ctx.imports[c.name]
            tctx = self.files.get(target) if target else None
            if tctx is not None:
                want = c.name if name in ("*",) else name
                if name == "default":
                    mt = tctx.module_type
                    hit = next((m for m in (mt.members if mt else []) if "default" in m.sym.modifiers), None)
                    if hit is not None:
                        return hit.id, hit.type.id
                    cls = next((x for x in tctx.types if "default" in x.sym.modifiers), None)
                    return (None, cls.id) if cls else (None, None)
                hit = self.find_member(tctx.module_type, want)
                if hit is not None:
                    return hit.id, hit.type.id
                cls = next((x for x in tctx.types if x.simple == want and not x.sym.synthetic), None)
                if cls is not None:
                    init = self.find_member(cls, "__init__" if ctx.family == "python" else "constructor")
                    return (init.id if init else None), cls.id
            return None, None
        if ctx.family == "go":
            for fctx in self.by_dir.get(("go", posixpath.dirname(ctx.path)), []):
                hit = self.find_member(fctx.module_type, c.name)
                if hit is not None:
                    return hit.id, hit.type.id
        if ctx.family == "csharp":
            for st in ctx.static_usings:
                hit = self.find_member(self.resolve_type(st, ctx, t), c.name, c.args)
                if hit is not None:
                    return hit.id, hit.type.id
        return None, None


def _unwrap(type_text: str) -> str:
    """Task<Foo> / Lazy<Foo> / IOptions<Foo> / Optional[Foo] style wrappers to Foo; everything else unchanged."""
    text = type_text.strip()
    m = re.match(r"^(?:Task|ValueTask|Lazy|IOptions|IOptionsMonitor|IOptionsSnapshot|Func|Promise|Optional|Awaitable|Ref|Readonly)\s*[<\[]\s*(.+?)\s*[>\]]$", text)
    return m.group(1) if m else text


def _is_wrapper(type_text: str) -> bool:
    return bool(re.match(r"^(Task|ValueTask|Lazy|IOptions|IOptionsMonitor|IOptionsSnapshot|Promise|Optional)\b", type_text.strip()))


# --- stereotypes ---------------------------------------------------------------------------------------------
def stereotypes(rec: TypeRec, messages: set[str]) -> list[str]:
    s = rec.sym
    name = rec.simple
    bases = [base_type_name(b) or "" for b in s.bases]
    attrs = set(s.attributes)
    tags: list[str] = []
    member_decorators = {d for m in rec.members for d in m.sym.decorators}
    if rec.ctx.module.test or name.endswith(("Tests", "Test", "Spec", "Specs")) or name.startswith("Test") and s.kind == "class" \
            or attrs & {"TestClass", "TestFixture"} or member_decorators & {"Fact", "Theory", "Test", "TestMethod", "TestCase"} \
            or re.search(r"(^|/)(test_[^/]+|[^/]+_test)\.py$|\.(test|spec)\.[jt]sx?$|_test\.go$", rec.ctx.path):
        tags.append("test")
    if s.kind == "program" or any(m.sym.kind == "main" for m in rec.members):
        tags.append("entry")
    if any(m.sym.endpoints for m in rec.members):
        tags.append("endpoints")
    if name.endswith("Controller") or {"ControllerBase", "Controller", "ApiController"} & (set(bases) | attrs):
        tags.append("controller")
    if s.consumes:
        tags.append("consumer")
    if any("StateMachine" in b or "Saga" in b for b in bases):
        tags.append("saga")
    if any(b.endswith("DbContext") for b in bases) or name.endswith(("DbContext", "Db")) and s.kind == "class":
        tags.append("db")
    if any(b in ("BackgroundService", "IHostedService", "Worker", "Thread") for b in bases):
        tags.append("worker")
    if name.endswith(("Repository", "Repo", "Store", "Dao")):
        tags.append("repository")
    if name.endswith(("Service", "Client", "Provider", "Manager", "Gateway", "Facade")):
        tags.append("service")
    if name.endswith(("Options", "Settings", "Config", "Configuration")):
        tags.append("config")
    if any(b.endswith(("Exception", "Error")) for b in bases):
        tags.append("exception")
    if name.endswith("Extensions") and "static" in s.modifiers:
        tags.append("extensions")
    if name.endswith("Middleware"):
        tags.append("middleware")
    if name in messages:
        tags.append("message")
    if s.kind == "module" and any(m.sym.kind == "component" for m in rec.members):
        tags.append("ui")
    return tags


# --- model -------------------------------------------------------------------------------------------------
def build_model(info: RepoInfo, scope: Scope) -> dict:
    started = time.time()
    head_paths = scope.head.paths()
    modules = ModuleMap(info.name, head_paths, scope.head.read_many)
    src_paths = [p for p in head_paths if dialect_for(p) and not is_ignored_path(p)]
    head_texts = scope.head.read_many(src_paths)
    parsed: dict[str, FileSymbols] = {}
    errors = []
    for p in src_paths:
        text = head_texts.get(p)
        if text is None:
            continue
        fs = parse_file(p, text)
        if fs is None:
            continue
        if fs.error:
            errors.append({"path": p, "error": fs.error})
        parsed[p] = fs
    resolver = Resolver(parsed, modules)

    # calls, messages, edges
    messages_published: dict[str, set[str]] = defaultdict(set)
    messages_consumed: dict[str, set[str]] = defaultdict(set)
    for rec in resolver.types.values():
        for name in rec.sym.consumes:
            messages_consumed[name].add(rec.id)
        for mrec in rec.members:
            for c in mrec.sym.calls:
                to_member, to_type = resolver.resolve_call(c, mrec)
                mrec.calls.append((c, to_member, to_type))
            for msg in mrec.sym.publishes:
                messages_published[msg].add(rec.id)
    message_names = set(messages_published) | set(messages_consumed)

    edges: dict[tuple[str, str], dict] = {}

    def add_edge(s: str, t: str | None, kind: str, w: int = 1) -> None:
        if not t or s == t:
            return
        e = edges.setdefault((s, t), {"s": s, "t": t, "k": set(), "w": 0})
        if kind == "uses" and e["k"] & {"inherits", "implements"}:
            return  # naming a base type is part of deriving from it, not a separate use
        e["k"].add(kind)
        e["w"] += w

    types_out, members_out = [], []
    for rec in resolver.types.values():
        s = rec.sym
        bases_out = []
        for text, target in rec.bases:
            rel = "implements" if (target is not None and target.sym.kind == "interface") or (
                target is None and re.match(r"^I[A-Z]", base_type_name(text) or "")) else "inherits"
            if target is not None and target.sym.kind == "interface" and s.kind == "interface":
                rel = "inherits"
            bases_out.append([text, target.id if target else None, rel])
            if target is not None:
                add_edge(rec.id, target.id, rel, 3)
        ref_names: set[tuple[str, int]] = set()
        for ctx, part in rec.parts:
            for name in part.refs:
                ref_names.add((name, id(ctx)))
        ctx_by_id = {id(ctx): ctx for ctx, _ in rec.parts}
        for name, cid in ref_names:
            add_edge(rec.id, getattr(resolver.resolve_type(name, ctx_by_id[cid], rec), "id", None), "uses")
        member_ids_out = []
        for mrec in rec.members:
            m = mrec.sym
            for name in m.refs:
                target = resolver.resolve_type(name, mrec.ctx, rec)
                if target is not None:
                    add_edge(rec.id, target.id, "uses")
            if m.value_type:
                target = resolver.resolve_type(_unwrap(m.value_type), mrec.ctx, rec)
                if target is not None:
                    add_edge(rec.id, target.id, "uses")
            calls_out, seen = [], set()
            for c, to_member, to_type in mrec.calls:
                if to_type and to_type != rec.id:
                    add_edge(rec.id, to_type, "calls")
                key = (c.recv, c.name, to_member)
                if key in seen:
                    continue
                seen.add(key)
                calls_out.append([c.name, c.recv, c.line, c.kind, to_member, to_type, c.args])
            pubs = []
            for msg in dict.fromkeys(m.publishes):
                target = resolver.resolve_type(msg, mrec.ctx, rec)
                pubs.append([msg, target.id if target else None])
            members_out.append({
                "id": mrec.id, "t": rec.id, "name": m.name, "kind": m.kind, "sig": m.signature,
                "file": mrec.ctx.path, "line": m.start, "end": m.end, "mods": m.modifiers, "doc": m.doc,
                "ret": m.returns, "params": [[a, b] for a, b in m.params], "vtype": m.value_type,
                "calls": calls_out, "ep": [list(e) for e in dict.fromkeys(m.endpoints)], "pub": pubs,
                "dec": m.decorators,
            })
            member_ids_out.append(mrec.id)
        consumes = []
        for msg in dict.fromkeys(s.consumes):
            target = None
            for ctx, _ in rec.parts:
                target = target or resolver.resolve_type(msg, ctx, rec)
            consumes.append([msg, target.id if target else None])
            if target is not None:
                add_edge(rec.id, target.id, "uses")
        types_out.append({
            "id": rec.id, "name": s.name, "kind": s.kind, "ns": s.namespace, "module": rec.ctx.module.id,
            "lang": rec.ctx.lang, "file": rec.ctx.path, "line": s.start, "end": s.end, "mods": s.modifiers,
            "bases": bases_out, "doc": s.doc, "attrs": s.attributes, "members": member_ids_out,
            "consumes": consumes, "outer": s.outer, "synthetic": s.synthetic,
            "parts": [[ctx.path, part.start, part.end] for ctx, part in rec.parts],
            "stereo": stereotypes(rec, message_names), "routePrefix": s.route_prefix,
        })

    message_edges = []
    for msg, pubs in messages_published.items():
        for p in pubs:
            for c in messages_consumed.get(msg, ()):
                if p != c:
                    message_edges.append({"s": p, "t": c, "k": ["message"], "w": 1, "label": msg})

    # modules: declared references plus dependencies seen between their types
    type_module = {t["id"]: t["module"] for t in types_out}
    module_deps: dict[str, set[str]] = defaultdict(set)
    for (s, t), e in edges.items():
        ms, mt = type_module.get(s), type_module.get(t)
        if ms and mt and ms != mt:
            module_deps[ms].add(mt)
    used_modules = set(type_module.values())
    modules_out = []
    for mod in modules.all():
        if mod.id not in used_modules:
            continue
        langs = sorted({resolver.files[p].lang for p in resolver.files if resolver.files[p].module.id == mod.id})
        modules_out.append({"id": mod.id, "name": mod.name, "path": mod.path, "kind": mod.kind, "test": mod.test,
                            "manifest": mod.manifest, "langs": langs,
                            "deps": sorted((module_deps[mod.id] | mod.declared_deps) & used_modules),
                            "declared": sorted(mod.declared_deps)})

    model = {
        "version": 1,
        "meta": {
            "repo": info.name, "root": info.root, "branch": info.branch, "head": info.head[:12],
            "defaultBranch": info.default_branch, "scope": scope.kind, "label": scope.label,
            "scopeInfo": scope.info, "generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            "headLabel": scope.head.label, "baseLabel": scope.base.label if scope.base else None,
        },
        "modules": modules_out,
        "types": types_out,
        "members": members_out,
        "edges": [{**e, "k": sorted(e["k"])} for e in edges.values()] + message_edges,
        "files": [{"path": p, "lang": fs.lang, "module": resolver.files[p].module.id, "status": None}
                  for p, fs in parsed.items()],
        "text": {p: head_texts[p] for p in parsed},
        "baseText": {},
        "errors": errors,
    }
    if scope.base is not None:
        head_texts_by_member = {m.id: m.sym.text for r in resolver.types.values() for m in r.members}
        head_headers = {r.id: {ctx.path: part.header for ctx, part in r.parts} for r in resolver.types.values()}
        apply_changes(model, scope, modules, head_texts_by_member, head_headers)
    model["meta"]["elapsed"] = round(time.time() - started, 2)
    return model


# --- change overlay ------------------------------------------------------------------------------------------
def _opcodes(a: list[str], b: list[str]) -> list[list]:
    sm = difflib.SequenceMatcher(None, [x.rstrip() for x in a], [x.rstrip() for x in b], autojunk=False)
    return [[tag[0], i1, i2, j1, j2] for tag, i1, i2, j1, j2 in sm.get_opcodes()]


def _lines(text: str | None, start: int, end: int) -> list[str]:
    if not text:
        return []
    return text.split("\n")[start - 1 : end]


def apply_changes(model: dict, scope: Scope, modules: ModuleMap, member_texts: dict[str, str],
                  headers: dict[str, dict[str, str]]) -> None:
    changes = scope.changes
    by_path = {c.path: c for c in changes}
    source_changes = [c for c in changes if dialect_for(c.path) or (c.old_path and dialect_for(c.old_path))]
    base_paths = [c.old_path or c.path for c in source_changes if c.status != "A" and not is_ignored_path(c.old_path or c.path)]
    base_texts = scope.base.read_many(base_paths) if base_paths else {}
    base_parsed = {p: fs for p, fs in ((p, parse_file(p, t)) for p, t in base_texts.items()) if fs is not None}
    model["baseText"] = {p: base_texts[p] for p in base_parsed}

    changed_head = {c.path for c in changes if c.status != "D"}
    types = {t["id"]: t for t in model["types"]}
    members = {m["id"]: m for m in model["members"]}
    text = model["text"]

    # base symbols of every changed file, keyed with the same ids the head uses
    base_types: dict[str, tuple[TypeSym, str]] = {}
    base_members: dict[str, tuple[Member, str, str]] = {}
    for path, fs in base_parsed.items():
        family = LANGUAGE_FAMILY.get(fs.lang, fs.lang)
        for ts in fs.types:
            tid = type_id(family, path, ts)
            new_path = next((c.path for c in changes if c.old_path == path), path)
            if ts.synthetic or family not in ("csharp", "java", "go"):
                tid = type_id(family, new_path, ts)  # file-scoped ids follow renames
            base_types.setdefault(tid, (ts, path))
            for mid, m in zip(member_ids(tid, ts.members), ts.members):
                base_members.setdefault(mid, (m, tid, path))

    head_changed_types = {t["id"] for t in model["types"] if any(p[0] in changed_head for p in t["parts"])}
    head_unchanged_types = {t["id"] for t in model["types"] if any(p[0] not in changed_head for p in t["parts"])}

    # a type that moved (to another namespace or package) is the same type, not one removed and one added
    moved: dict[str, str] = {}
    gone: dict[tuple, list[str]] = defaultdict(list)
    for tid, (bts, _) in base_types.items():
        if tid not in types and not bts.synthetic:
            gone[(tid.split(":", 1)[0], bts.name.rsplit(".", 1)[-1], bts.kind)].append(tid)
    for tid in sorted(head_changed_types):
        if tid in base_types or tid in head_unchanged_types or types[tid]["synthetic"]:
            continue
        key = (tid.split(":", 1)[0], types[tid]["name"].rsplit(".", 1)[-1], types[tid]["kind"])
        if len(gone.get(key, ())) == 1:
            old = gone.pop(key)[0]
            moved[tid] = old
            base_types[tid] = base_types.pop(old)
            for mid in [x for x in base_members if x.startswith(old + "::")]:
                bm, _, bpath = base_members.pop(mid)
                base_members[tid + mid[len(old):]] = (bm, tid, bpath)

    for m in model["members"]:
        m["status"] = None
    for t in model["types"]:
        t["status"] = None

    # members of changed files
    for mid in [m["id"] for m in model["members"] if m["file"] in changed_head]:
        m = members[mid]
        if mid in base_members:
            bm, _, bpath = base_members[mid]
            if bm.text != member_texts.get(mid):
                m["status"] = "modified"
                m.update(baseFile=bpath, baseLine=bm.start, baseEnd=bm.end)
            else:
                m["status"] = None
        else:
            m["status"] = "added"
    removed_members = [(mid, v) for mid, v in base_members.items() if mid not in members]

    # a member whose parameters changed shows up as removed + added: pair them back into one modification
    added_by_key = defaultdict(list)
    for m in model["members"]:
        if m["status"] == "added":
            added_by_key[(m["t"], m["name"])].append(m)
    still_removed = []
    for mid, (bm, tid, bpath) in removed_members:
        pair = added_by_key.get((tid, bm.name))
        if pair and len(pair) == 1 and len([1 for x, (b2, t2, _) in removed_members if t2 == tid and b2.name == bm.name]) == 1:
            m = pair.pop()
            m["status"] = "modified"
            m["renamedFrom"] = mid
            m.update(baseFile=bpath, baseLine=bm.start, baseEnd=bm.end)
        else:
            still_removed.append((mid, bm, tid, bpath))

    # types
    for tid in head_changed_types:
        t = types[tid]
        if tid not in base_types and tid not in head_unchanged_types:
            t["status"] = "added"
            for mid in t["members"]:
                members[mid]["status"] = "added"
            continue
        if tid in base_types:
            bts, bpath = base_types[tid]
            head_part = next((p for p in t["parts"] if p[0] in changed_head), t["parts"][0])
            if headers.get(tid, {}).get(head_part[0], bts.header) != bts.header:
                t["headerChanged"] = True
            t.update(baseFile=bpath, baseLine=bts.start, baseEnd=bts.end)
        if tid in moved:
            t["movedFrom"] = moved[tid]
        if t.get("headerChanged") or tid in moved or any(members[mid]["status"] for mid in t["members"]):
            t["status"] = "modified"

    # removed members of surviving types, and removed types as ghosts read from the base text
    ghost_types: dict[str, dict] = {}
    for tid, (bts, bpath) in base_types.items():
        if tid in types:
            continue
        family = LANGUAGE_FAMILY.get(base_parsed[bpath].lang)
        mod = modules.module_for(bpath)
        ghost_types[tid] = {
            "id": tid, "name": bts.name, "kind": bts.kind, "ns": bts.namespace, "module": mod.id,
            "lang": base_parsed[bpath].lang, "file": bpath, "line": bts.start, "end": bts.end, "mods": bts.modifiers,
            "bases": [[b, None, "inherits"] for b in bts.bases], "doc": bts.doc, "attrs": bts.attributes,
            "members": [], "consumes": [[c, None] for c in bts.consumes], "outer": bts.outer,
            "synthetic": bts.synthetic, "parts": [[bpath, bts.start, bts.end]], "stereo": [], "status": "removed",
            "side": "base", "baseFile": bpath, "baseLine": bts.start, "baseEnd": bts.end, "family": family,
        }
    for mid, bm, tid, bpath in still_removed:
        owner = types.get(tid) or ghost_types.get(tid)
        if owner is None:
            continue
        ghost = {"id": mid, "t": tid, "name": bm.name, "kind": bm.kind, "sig": bm.signature, "file": bpath,
                 "line": bm.start, "end": bm.end, "mods": bm.modifiers, "doc": bm.doc, "ret": bm.returns,
                 "params": [[a, b] for a, b in bm.params], "vtype": bm.value_type, "calls": [], "ep": [list(e) for e in bm.endpoints],
                 "pub": [], "dec": bm.decorators, "status": "removed", "side": "base",
                 "baseFile": bpath, "baseLine": bm.start, "baseEnd": bm.end}
        model["members"].append(ghost)
        members[mid] = ghost
        owner["members"].append(mid)
        if owner.get("status") is None:
            owner["status"] = "modified"
    for g in ghost_types.values():
        g.pop("family", None)
        model["types"].append(g)
    known_modules = {m["id"] for m in model["modules"]}
    for g in ghost_types.values():
        if g["module"] not in known_modules:
            mod = modules.module_for(g["file"])
            model["modules"].append({"id": mod.id, "name": mod.name, "path": mod.path, "kind": mod.kind,
                                     "test": mod.test, "manifest": mod.manifest, "langs": [g["lang"]], "deps": [],
                                     "declared": []})
            known_modules.add(mod.id)

    # line diffs for every changed member and type, and for every changed source file
    base_text = model["baseText"]
    for m in model["members"]:
        if m.get("status") == "modified":
            m["diff"] = _opcodes(_lines(base_text.get(m["baseFile"]), m["baseLine"], m["baseEnd"]),
                                 _lines(text.get(m["file"]), m["line"], m["end"]))
    for t in model["types"]:
        if t.get("status") == "modified" and t.get("baseFile"):
            head_part = next((p for p in t["parts"] if p[0] in changed_head), t["parts"][0])
            t["diff"] = _opcodes(_lines(base_text.get(t["baseFile"]), t["baseLine"], t["baseEnd"]),
                                 _lines(text.get(head_part[0]), head_part[1], head_part[2]))
            t["diffFile"] = head_part[0]

    file_entries = {f["path"]: f for f in model["files"]}
    other = []
    for c in changes:
        entry = file_entries.get(c.path)
        record = {"path": c.path, "status": c.status, "oldPath": c.old_path, "adds": c.adds, "dels": c.dels}
        if entry is not None:
            entry.update(record)
            bpath = c.old_path or c.path
            if c.status in ("M", "R") and bpath in base_text:
                entry["diff"] = _opcodes(base_text[bpath].split("\n"), text[c.path].split("\n"))
        elif c.status == "D" and (c.path in base_parsed):
            mod = modules.module_for(c.path)
            model["files"].append({**record, "lang": base_parsed[c.path].lang, "module": mod.id})
        else:
            other.append(record)
    model["otherChanges"] = other
    other_paths = [o["path"] for o in other]
    model["otherText"] = scope.head.read_many(other_paths) if other_paths else {}
    base_other = [o.get("oldPath") or o["path"] for o in other if o.get("status") != "A"]
    model["otherBaseText"] = scope.base.read_many(base_other) if scope.base and base_other else {}

    def count(items, status):
        return sum(1 for x in items if x.get("status") == status)

    model["summary"] = {
        "files": len(changes), "sourceFiles": len(source_changes),
        "adds": sum(c.adds for c in changes), "dels": sum(c.dels for c in changes),
        "types": {s: count(model["types"], s) for s in ("added", "modified", "removed")},
        "members": {s: count(model["members"], s) for s in ("added", "modified", "removed")},
    }
