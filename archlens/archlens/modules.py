"""Modules are the deployable or buildable units of a repository: a .csproj, a package.json, a pyproject, a
go.mod, a pom.xml... Every source file belongs to the module whose manifest sits in its nearest ancestor
folder; files with no manifest above them are grouped by their top-level folder."""
from __future__ import annotations

import json
import posixpath
import re
from dataclasses import dataclass, field

MANIFESTS = [  # (matcher, kind, priority) - lower priority wins when one folder has several
    (re.compile(r"\.(cs|fs|vb)proj$"), "dotnet", 0),
    (re.compile(r"(^|/)go\.mod$"), "go", 0),
    (re.compile(r"(^|/)Cargo\.toml$"), "rust", 0),
    (re.compile(r"(^|/)pom\.xml$"), "java", 0),
    (re.compile(r"(^|/)build\.gradle(\.kts)?$"), "java", 1),
    (re.compile(r"(^|/)package\.json$"), "node", 1),
    (re.compile(r"(^|/)pyproject\.toml$"), "python", 1),
    (re.compile(r"(^|/)setup\.py$"), "python", 2),
    (re.compile(r"(^|/)requirements\.txt$"), "python", 3),
]
TEST_NAME = re.compile(r"(^|[._/-])(tests?|specs?|e2e|testing)([._/-]|$)", re.I)


@dataclass
class ModuleInfo:
    id: str
    name: str
    path: str  # folder, "" for the repository root
    kind: str
    manifest: str = ""
    test: bool = False
    declared_deps: set[str] = field(default_factory=set)  # module ids from project references
    tsconfig_paths: dict[str, list[str]] = field(default_factory=dict)
    ts_base_url: str = ""


class ModuleMap:
    def __init__(self, repo_name: str, paths: list[str], read_many):
        self.repo_name = repo_name
        self.modules: dict[str, ModuleInfo] = {}
        candidates: dict[str, tuple[int, str, str]] = {}
        for p in paths:
            for rx, kind, prio in MANIFESTS:
                if rx.search(p):
                    folder = posixpath.dirname(p)
                    if "node_modules/" in p + "/":
                        break
                    if folder not in candidates or prio < candidates[folder][0]:
                        candidates[folder] = (prio, kind, p)
                    break
        manifests = read_many([c[2] for c in candidates.values()] +
                              [posixpath.join(f, "tsconfig.json") for f, c in candidates.items() if c[1] == "node"])
        for folder, (_, kind, manifest) in sorted(candidates.items()):
            name = self._name(kind, manifest, manifests.get(manifest, ""), folder)
            mid = "m:" + (folder or ".")
            info = ModuleInfo(id=mid, name=name, path=folder, kind=kind, manifest=manifest)
            info.test = bool(TEST_NAME.search(name) or TEST_NAME.search(folder))
            self.modules[folder] = info
            if kind == "node":
                tsconfig = manifests.get(posixpath.join(folder, "tsconfig.json"))
                if tsconfig:
                    self._tsconfig(info, tsconfig)
        for folder, info in self.modules.items():
            if info.kind == "dotnet":
                text = manifests.get(info.manifest, "")
                for ref in re.findall(r'<ProjectReference\s+Include="([^"]+)"', text):
                    target = posixpath.normpath(posixpath.join(folder, ref.replace("\\", "/")))
                    dep = self.modules.get(posixpath.dirname(target))
                    if dep is not None and dep.id != info.id:
                        info.declared_deps.add(dep.id)
        self._folders = sorted(self.modules, key=len, reverse=True)

    def module_for(self, path: str) -> ModuleInfo:
        for folder in self._folders:
            if folder == "" or path == folder or path.startswith(folder + "/"):
                return self.modules[folder]
        top = path.split("/", 1)[0] if "/" in path else ""
        if top not in self.modules:
            name = top or self.repo_name
            self.modules[top] = ModuleInfo(id="m:" + (top or "."), name=name, path=top, kind="folder",
                                           test=bool(TEST_NAME.search(top)))
            self._folders = sorted(self.modules, key=len, reverse=True)
        return self.modules[top]

    def all(self) -> list[ModuleInfo]:
        return list(self.modules.values())

    @staticmethod
    def _name(kind: str, manifest: str, text: str, folder: str) -> str:
        base = posixpath.basename(manifest)
        if kind == "dotnet":
            return base.rsplit(".", 1)[0]
        if kind == "node" and text:
            try:
                name = json.loads(text).get("name")
                if name:
                    return name
            except ValueError:
                pass
        if kind == "python" and base == "pyproject.toml":
            m = re.search(r'^\s*name\s*=\s*"([^"]+)"', text, re.M)
            if m:
                return m.group(1)
        if kind == "go":
            m = re.search(r"^module\s+(\S+)", text, re.M)
            if m:
                return m.group(1).rsplit("/", 1)[-1]
        if kind == "java":
            m = re.search(r"<artifactId>([^<]+)</artifactId>", text)
            if m:
                return m.group(1)
        return posixpath.basename(folder) or "(root)"

    @staticmethod
    def _tsconfig(info: ModuleInfo, text: str) -> None:
        stripped = re.sub(r"//[^\n]*|/\*.*?\*/", "", text, flags=re.S)
        stripped = re.sub(r",(\s*[}\]])", r"\1", stripped)
        try:
            options = json.loads(stripped).get("compilerOptions", {})
        except ValueError:
            return
        info.ts_base_url = options.get("baseUrl", ".") or "."
        info.tsconfig_paths = {k: v for k, v in (options.get("paths") or {}).items() if isinstance(v, list)}
