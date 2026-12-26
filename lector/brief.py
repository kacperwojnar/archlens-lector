"""What a project is and how it works, read from the project itself: for whoever has to explain it as a whole.

A list of names explains nothing. This gathers what a person would open first: what the README says, the parts and what each
file says about itself, what starts the program, what it is built on, and which part uses which. No model, no parser of a
language and no network: `git ls-files` and the first lines of the files. The answer is a text of at most `most` characters.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from collections import Counter, defaultdict

CODE = {"py": "Python", "js": "JavaScript", "mjs": "JavaScript", "cjs": "JavaScript", "jsx": "JavaScript", "ts": "TypeScript", "tsx": "TypeScript", "cs": "C#", "java": "Java", "kt": "Kotlin", "go": "Go",
        "rs": "Rust", "rb": "Ruby", "php": "PHP", "swift": "Swift", "vue": "Vue", "svelte": "Svelte", "scala": "Scala", "dart": "Dart", "ex": "Elixir", "exs": "Elixir", "lua": "Lua", "c": "C", "h": "C",
        "cc": "C++", "cpp": "C++", "hpp": "C++", "fs": "F#", "sql": "SQL", "sh": "Shell", "ps1": "PowerShell", "cmd": "Batch", "html": "HTML", "css": "CSS", "razor": "Razor", "proto": "Protobuf", "tf": "Terraform"}
PLAIN = {"HTML", "CSS", "SQL", "Shell", "PowerShell", "Batch", "Protobuf", "Terraform"}  # say little about how a program thinks
SKIP = re.compile(r"(^|/)(node_modules|vendor|dist|build|out|bin|obj|third_party|\.git|\.venv|venv|__pycache__|coverage|migrations|fixtures|__snapshots__|snapshots|locales?)(/|$)|\.min\.|\.(lock|snap|map|svg|png|jpe?g|gif|ico|woff2?|ttf|pdf|ipynb|csv)$|-lock\.(json|ya?ml)$", re.I)
# One rule for both apps: what usually holds a password or a key is never shown to a model, also when git does not ignore it.
# A name that speaks of a secret hides a configuration, a file without an ending and any ending not known here. Code is different:
# PasswordHasher.cs and token_service.py are what a question is about, and secrets.py is a place for the secrets themselves.
_ALWAYS = re.compile(r"(^|/)(\.env[^/]*|[^/]+\.env|[._]netrc|\.npmrc|\.pypirc|\.pgpass|\.htpasswd|\.git-credentials|\.(aws|ssh|kube)/config|\.docker/config\.json|id_[a-z0-9]+|[^/]*\.(pem|key|pfx|p12|kdbx|keystore|jks|ppk))$", re.I)
_SPEAKS = re.compile(r"secret|credential|password|token", re.I)
_SETTINGS = re.compile(r"\.(json|ya?ml|toml|ini|cfg|conf|txt|env|xml|properties)$", re.I)
_TOKENIZER = re.compile(r"tokeni[sz]", re.I)  # cuts a text into words; it keeps no token
_READABLE = re.compile(r"\.([cm]?[jt]sx?|pyi?|pyx|cs|fs[xi]?|vb|java|kts?|groovy|gradle|go|rs|rb|erb|php|swift|scala|clj[sc]?|dart|exs?|erl|hs|elm|ml|lua|pl|pm|r|jl|zig|nim|c|h|cc|cpp|cxx|hh|hpp|m|mm|sol|"
                       r"sql|sh|bash|zsh|fish|ps1|psm1|cmd|bat|html?|cshtml|razor|vue|svelte|astro|s?css|sass|less|proto|graphql|gql|tf|md|mdx|rst|adoc|ipynb|svg|png|jpe?g|gif|webp|ico|snap|csproj)$", re.I)
_WHOSE = r"my|app|db|database|aws|gcp|azure|api|client|user|arduino|env|config|local|dev|development|test|staging|prod|production|example|sample|default"
_KEEPS = re.compile(rf"^\.?((?:{_WHOSE})[-_.])*(secrets?|credentials|passwords)([-_.](?:{_WHOSE}))*\.[a-z0-9]+$", re.I)


def private(file: str) -> bool:
    """Whether a file of a project, named with / between its folders, stays closed."""
    name = file.rsplit("/", 1)[-1]
    if _ALWAYS.search(file):
        return True
    if not _SPEAKS.search(name):
        return False
    if _SETTINGS.search(name):
        return True
    if _READABLE.search(name):
        return bool(_KEEPS.search(name))
    return bool(_SPEAKS.search(_TOKENIZER.sub("", name)))


TESTS = re.compile(r"(^|/)(tests?|__tests__|specs?|e2e|evals?|benchmarks?)(/|$)|(^|/)test_[^/]*$|[._-](test|spec)s?\.[^/]+$|Tests?(/|\.csproj$|\.cs$)", re.I)
STARTS = re.compile(r"(^|/)(start|run|main|app|index|server|serve|cli|manage|__main__|program|startup|launch)\.(py|m?js|ts|cs|go|rs|rb|java|kt|sh|cmd|ps1|command)$", re.I)
WORDY = re.compile(r"(^|/)[^/]*(architect|overview|design|how[-_ ]?it[-_ ]?works|structure|concept|introduction|guide|projekt|opis)[^/]*\.(md|rst|adoc|txt)$", re.I)
READ_MAX, SECONDS, WALKED = 400_000, 4, 8_000


def _git(root: str, *args: str) -> str:
    done = subprocess.run(["git", "-C", root, "-c", "core.quotePath=false", *args], capture_output=True, timeout=20, stdin=subprocess.DEVNULL)
    return done.stdout.decode("utf-8", "replace") if done.returncode == 0 else ""


def files_of(root: str) -> list[str]:
    """What belongs to the project: what git knows and what is new and not ignored; without git, what lies in the folder."""
    listed = [line for line in _git(root, "ls-files", "--cached", "--others", "--exclude-standard").split("\n") if line]
    if not listed:
        for folder, inside, names in os.walk(root):
            inside[:] = [name for name in inside if not name.startswith(".") and not SKIP.search(name + "/")]
            listed += [os.path.relpath(os.path.join(folder, name), root).replace(os.sep, "/") for name in names]
            if len(listed) > WALKED:
                break
    return sorted({file for file in listed if not SKIP.search(file) and not private(file)})


class _Reader:
    def __init__(self, root: str, most: int = READ_MAX) -> None:
        self.root, self.most = os.path.realpath(root), most
        self.kept: dict[str, str] = {}
        self.until = time.monotonic() + SECONDS  # of a huge project on a slow disk the most telling files are read and the rest is not

    def size(self, file: str) -> int:
        try:
            return os.stat(os.path.join(self.root, file)).st_size
        except OSError:
            return 0

    def __call__(self, file: str) -> str:
        if file not in self.kept and time.monotonic() > self.until:
            return ""
        if file not in self.kept:
            path, text = os.path.realpath(os.path.join(self.root, file)), ""
            inside = path.startswith(self.root + os.sep)  # a link out of the project is not followed, nor one to a private file
            if inside and not private(file) and not private(path[len(self.root) + 1:].replace(os.sep, "/")):
                try:
                    with open(path, encoding="utf-8", errors="replace") as fh:
                        text = fh.read(self.most)
                except OSError:
                    pass
            self.kept[file] = "" if "\0" in text[:2000] else text
        return self.kept[file]


def _cut(text: str, most: int) -> str:
    text = text.strip()
    if len(text) <= most:
        return text
    head = text[:most]
    end = max(head.rfind(". "), head.rfind("\n"))
    return (head[: end + 1] if end > most * .6 else head).rstrip() + " …"


def _prose(text: str) -> str:
    """A README without its badges, pictures and tags."""
    text = re.sub(r"<!--.*?-->|!\[[^\]]*\]\([^)]*\)|\[!\[.*?\]\([^)]*\)\]\([^)]*\)|</?[a-z][^>\n]*>", "", text, flags=re.S | re.I)
    return re.sub(r"\n{3,}", "\n\n", re.sub(r"\[([^\]\n]*)\]\([^)\n]*\)", r"\1", text)).strip()


COMMENT = (re.compile(r'\A\s*(?:#![^\n]*\n)?(?:\s*#[^\n]*\n)*\s*[rRuU]?("""|\'\'\')(.*?)\1', re.S), re.compile(r"\A\s*(?:#![^\n]*\n)?(?:['\"]use strict['\"];?\s*)?/\*+(.*?)\*/", re.S),
           re.compile(r"\A\s*(?:#![^\n]*\n)?((?:[ \t]*(?://+|#+|--|REM\b|::)[^\n]*\n)+)", re.I), re.compile(r"<summary>(.*?)</summary>", re.S))
NOTICE = re.compile(r"copyright|licen[cs]e|auto-?generated|generated by|eslint|pylint|coding[:=]|region |^\W*using |<reference|@ts-|noqa|nullable", re.I)


def says(file: str, text: str, most: int = 200) -> str:
    """What a file says about itself in its first comment, in one or two sentences."""
    for n, form in enumerate(COMMENT):
        found = form.search(text[:6000])
        if not found:
            continue
        said = found.group(2) if n == 0 else found.group(1)
        lines = [re.sub(r"^\s*(?:///?|\*+|#+|--|REM\b|::|@echo off)\s?", "", line, flags=re.I).strip() for line in said.split("\n")]
        first = " ".join(" ".join(lines).split("  ")[0].split())
        if len(first) < 12 or NOTICE.search(first[:160]):
            continue
        sentences = re.split(r"(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ\"`])", first)
        return _cut(" ".join(sentences[:2]) if len(sentences[0]) < 90 else sentences[0], most)
    return ""


NAMES = (re.compile(r"^\s*(?:export\s+)?(?:default\s+)?(?:public|internal|abstract|sealed|static|partial|open|data|final|\s)*\b(?:class|interface|record|struct|enum|trait|protocol|object|service)\s+([A-Za-z_]\w+)", re.M),
         re.compile(r"^(?:export\s+)?(?:async\s+)?(?:def|func|fn|function)\s+(?:\([^)]*\)\s*)?([A-Za-z]\w+)", re.M), re.compile(r"^(?:export\s+)?const\s+([A-Z]\w+)\s*=\s*(?:\(\(\)|\(|async|function|class)", re.M))


def _names(text: str, most: int = 7) -> list[str]:
    found = [name for form in NAMES for name in form.findall(text)]
    return list(dict.fromkeys(name for name in found if not name.startswith("_")))[:most]


def _toml_names(text: str, table: str) -> list[str]:
    body = re.search(rf"^\[{re.escape(table)}\]\s*$(.*?)(?=^\[|\Z)", text, re.M | re.S)
    return re.findall(r"^\s*[\"']?([\w.-]+)[\"']?\s*=", body.group(1), re.M) if body else []


def _built_on(files: list[str], read: _Reader) -> tuple[list[str], list[str]]:
    """(what it is built on, how it is started), from the files in which a project writes that down."""
    uses, starts = [], []
    for file in files:
        name, where = file.rsplit("/", 1)[-1].lower(), f" ({file})"
        if name == "package.json":
            try:
                data = json.loads(read(file))
            except ValueError:
                continue
            if isinstance(data, dict):
                wants = [*(data.get("dependencies") or {})][:16]
                if wants:
                    uses.append(", ".join(wants) + where)
                starts += [f"`{key}`: {str(value)[:140]}{where}" for key, value in (data.get("scripts") or {}).items() if re.match(r"start|dev|serve|build$|main", key)][:4]
        elif name == "pyproject.toml":
            text = read(file)
            wants = re.search(r"^dependencies\s*=\s*\[(.*?)\]", text, re.M | re.S)
            names = re.findall(r"[\"']([A-Za-z][\w.-]*)", wants.group(1)) if wants else _toml_names(text, "tool.poetry.dependencies")
            if names:
                uses.append(", ".join(names[:16]) + where)
            starts += [f"command `{one}`{where}" for one in (_toml_names(text, "project.scripts") + _toml_names(text, "tool.poetry.scripts"))[:4]]
        elif name.startswith("requirements") and name.endswith(".txt"):
            names = re.findall(r"^([A-Za-z][\w.-]*)", read(file), re.M)
            if names:
                uses.append(", ".join(names[:16]) + where)
        elif name.endswith((".csproj", ".fsproj")):
            names = re.findall(r"<PackageReference\s+Include=\"([^\"]+)\"", read(file))
            if names and not TESTS.search(file):
                uses.append(", ".join(names[:14]) + where)
        elif name == "go.mod":
            names = [one for one in re.findall(r"^\s*(?:require\s+)?([\w.-]+\.[\w.-]+/\S+)\s+v\S+$", read(file), re.M)][:14]
            if names:
                uses.append(", ".join(names) + where)
        elif name == "cargo.toml":
            names = _toml_names(read(file), "dependencies")[:16]
            if names:
                uses.append(", ".join(names) + where)
        elif re.fullmatch(r"(docker-)?compose[\w.-]*\.ya?ml", name):
            text = read(file)
            body = re.search(r"^services:\s*\n(.*?)(?=^\S|\Z)", text, re.M | re.S)
            if body:
                for one, inner in re.findall(r"^  ([\w.-]+):\s*\n((?:    .*\n?|\s*\n)*)", body.group(1), re.M)[:16]:
                    image, needs = re.search(r"image:\s*(\S+)", inner), re.search(r"depends_on:\s*(\[[^\]]*\]|(?:\n\s+(?:-\s*)?[\w-]+:?)+)", inner)
                    starts.append(f"container `{one}`" + (f" from {image.group(1)}" if image else "") + (", needs " + ", ".join(re.findall(r"(?<![\w-])([a-z][\w-]+)", needs.group(1))[:6]) if needs else "") + where)
        elif name == "procfile":
            starts += [line.strip()[:160] + where for line in read(file).split("\n") if ":" in line][:6]
        elif name == "dockerfile":
            last = re.findall(r"^(?:CMD|ENTRYPOINT)\s+(.+)$", read(file), re.M)
            if last:
                starts.append(f"image starts {last[-1][:120]}{where}")
    return uses[:12], starts[:24]


def _parts(files: list[str]) -> dict[str, list[str]]:
    """The folders in which the work is divided: the first level, and one more where nearly everything lies in one folder."""
    code = [file for file in files if CODE.get(file.rsplit(".", 1)[-1].lower())]

    def group(at: str) -> dict[str, list[str]]:
        found: dict[str, list[str]] = defaultdict(list)
        for file in code:
            if file.startswith(at):
                rest = file[len(at):]
                found[at + rest.split("/", 1)[0] if "/" in rest else at.rstrip("/") or "."].append(file)
        return found

    parts = group("")
    for _ in range(3):  # src/, src/Shop/ …: the folder that only holds the others is opened, and so is one that is most of the project
        big = max(parts, key=lambda name: len(parts[name]) if name != "." else 0, default=".")
        inner = group(big + "/") if big != "." else {}
        if len(parts.get(big, [])) < len(code) * .7 or len([name for name in inner if name != big]) < 2 or len(parts) + len(inner) > 26:
            break
        del parts[big]
        parts.update(inner)
    return dict(sorted(parts.items(), key=lambda item: (bool(TESTS.search(item[0] + "/")), item[0] == ".", -len(item[1]))))


TAKES = {"py": re.compile(r"^[ \t]*(?:from|import)[ \t]+([A-Za-z_][\w.]*)", re.M), "js": re.compile(r"""(?:\bfrom|\brequire\(|\bimport\(?)\s*['"](\.{1,2}/[^'"]+)['"]"""),
         "proj": re.compile(r"<ProjectReference\s+Include=\"([^\"]+)\""), "name": re.compile(r"^[ \t]*(?:global )?(?:using|import)[ \t]+(?:static )?([A-Za-z_][\w.]*)[ \t]*;?[ \t]*$", re.M),
         "go": re.compile(r"^\s*(?:import\s+)?(?:[\w.]+\s+)?\"([\w./-]+)\"\s*$", re.M), "rs": re.compile(r"^\s*(?:pub )?use\s+(\w+)::", re.M)}
FORM = {"mjs": "js", "cjs": "js", "jsx": "js", "ts": "js", "tsx": "js", "vue": "js", "svelte": "js", "csproj": "proj", "fsproj": "proj", "cs": "name", "java": "name", "kt": "name", "razor": "name"}
SPACE = re.compile(r"^\s*(?:namespace|package)\s+([A-Za-z_][\w.]*)", re.M)


def _joined(parts: dict[str, list[str]], read: _Reader, files: list[str]) -> list[str]:
    """Which part takes something from which: only what an import really leads to, with one of them as the proof."""
    part_of = {file: part for part, inside in parts.items() for file in inside}
    owner: dict[str, str] = {}  # the name by which others import it -> the part, "" when two parts have the same
    for part, inside in parts.items():
        names = {part.rsplit("/", 1)[-1].replace("-", "_")} if part != "." else set()
        for file in inside:
            if TESTS.search(file) and not TESTS.search(part + "/"):
                continue  # nobody imports a test; what stands in one is often made up
            stem, end = os.path.splitext(file.rsplit("/", 1)[-1])
            if end == ".py":
                names.add(stem)
                names |= {file.rsplit("/", 2)[-2]} if stem == "__init__" and file.count("/") > 1 else set()
            elif FORM.get(end[1:]) == "name":
                names |= set(SPACE.findall(read(file))[:1])
        for name in names - {"__init__", "__main__", "conftest", "setup"}:
            owner[name] = part if owner.get(name, part) == part else ""
    known = set(files)

    def leads(file: str, form: str, said: str) -> str:
        if form in ("js", "proj"):
            at = os.path.normpath(os.path.join(os.path.dirname(file), said.replace("\\", "/"))).replace(os.sep, "/")
            if form == "proj":
                return next((part for part in sorted(parts, key=len, reverse=True) if at.startswith(part + "/")), "")
            hit = next((one for one in (at, *(at + end for end in (".js", ".ts", ".tsx", ".jsx", ".mjs", "/index.js", "/index.ts", "/index.tsx"))) if one in known), "")
            return part_of.get(hit, "")
        if form == "go":
            return next((part for part in sorted(parts, key=len, reverse=True) if part != "." and ("/" + said).endswith("/" + part)), "")
        if form == "name":
            return next((owner[said.rsplit(".", n)[0]] for n in range(said.count(".") + 1) if said.rsplit(".", n)[0] in owner), "")
        head = said.split(".", 1)[0]
        return "" if head in sys.stdlib_module_names else owner.get(head, "")

    found: dict[tuple[str, str], list[str]] = defaultdict(list)
    for file in files:
        end = file.rsplit(".", 1)[-1].lower()
        form = FORM.get(end, end)
        mine = part_of.get(file) or next((part for part in sorted(parts, key=len, reverse=True) if file.startswith(part + "/")), "")
        if form not in TAKES or not mine:
            continue
        for said in dict.fromkeys(TAKES[form].findall(read(file))):
            to = leads(file, form, said)
            if to and to != mine:
                found[mine, to].append(f"{file} takes {said}")
    return [f"{a} uses {b} ({len(proof)} import{'s' if len(proof) > 1 else ''}, e.g. {proof[0]})" for (a, b), proof in sorted(found.items(), key=lambda item: -len(item[1]))[:20]]


TALK = re.compile(r"""\b(?:fetch|urlopen|axios\.\w+|HttpClient|requests\.\w+)\(\s*[^)\n]{0,60}?["'`]([^"'`\s]{3,80})|(?:MapGet|MapPost|MapPut|MapDelete|app\.(?:get|post|put|delete|route)|router\.\w+|@(?:Get|Post|Put|Delete)Mapping|\[Http(?:Get|Post|Put|Delete))\(\s*["'`]([^"'`\s]{2,80})|(?:url\.)?path\s*==\s*["']([^"'\s]{2,80})["']""")


def _doors(parts: dict[str, list[str]], read: _Reader) -> list[str]:
    """The addresses that each part answers or asks: how parts speak that import nothing from each other."""
    out = []
    for part, inside in parts.items():
        if TESTS.search(part + "/"):
            continue
        asked, open_ = Counter(), Counter()
        for file in inside[:160]:
            if TESTS.search(file):
                continue
            for a, b, c in TALK.findall(read(file)):
                if a and re.match(r"https?:|/|api", a):
                    asked[a.split("?")[0]] += 1
                elif b or c:
                    open_[(b or c).split("?")[0]] += 1
        if open_:
            out.append(f"{part} answers at: " + ", ".join(name for name, _ in open_.most_common(16)))
        if asked:
            out.append(f"{part} asks: " + ", ".join(name for name, _ in asked.most_common(12)))
    return out[:14]


_made: dict[tuple, tuple[float, str]] = {}


def brief(root: str, most: int = 26_000, about: str = "") -> str:
    """The project in one text. about: what the person asks; files whose name it mentions come first. Kept for a minute."""
    root = os.path.realpath(root)
    key = (root, most, about)
    if key not in _made or time.monotonic() - _made[key][0] > 60:
        while len(_made) > 20:
            _made.pop(next(iter(_made)), None)
        _made[key] = (time.monotonic(), _write(root, most, about))
    return _made[key][1]


def _write(root: str, most: int, about: str) -> str:
    files = files_of(root)
    if not files:
        return ""
    read = _Reader(root)
    code = Counter(CODE[end] for file in files if (end := file.rsplit(".", 1)[-1].lower()) in CODE)
    out = [f"PROJECT {os.path.basename(root)}: {len(files)} files; " + ", ".join(f"{name} {count}" for name, count in code.most_common(6))]
    readme = next((file for name in ("readme.md", "readme.rst", "readme.txt", "readme") for file in files if file.lower() == name), "")
    if readme:
        out.append(f"WHAT ITS README SAYS ({readme}):\n" + _cut(_prose(read(readme)), int(most * .27)))
    parts = _parts(files)
    words = {word for word in re.findall(r"\w{4,}", about.lower())}
    rows, room = [], int(most * .42)
    for part, inside in parts.items():
        test = bool(TESTS.search(part + "/"))
        own = next((file for file in files if file.lower() == f"{part}/readme.md".lower()), "") if part != "." else ""
        kinds = Counter(CODE[file.rsplit(".", 1)[-1].lower()] for file in inside)
        rows.append(f"\n## {part if part != '.' else 'files at the top'} ({len(inside)} files, " + ", ".join(name for name, _ in kinds.most_common(3)) + (", tests" if test else "") + ")"
                    + (": " + _cut(" ".join(line for line in _prose(read(own)).split("\n") if line and not re.match(r"[#|>*-]|```", line)), 420) if own else ""))
        ranked = sorted((file for file in inside if not TESTS.search(file) or test), key=lambda file: (
            -sum(word in file.lower() for word in words), CODE[file.rsplit(".", 1)[-1].lower()] in PLAIN, not STARTS.search(file), -read.size(file)))
        shown = 0
        for file in ranked[: 3 if test else 26]:
            text = read(file)
            told, names = says(file, text, 130 if test else 230), _names(text)
            if not told and not names:
                continue
            shown += 1
            rows.append(f"- {file} ({text.count(chr(10)) + 1} lines)" + (f": {told}" if told else "") + (f" [{', '.join(names)}]" if names and not test and (not told or shown < 9) else ""))
        if len(ranked) > shown and not test:
            rows.append(f"- and {len(ranked) - shown} more files")
    text, used = [], 0
    share = max(900, room // max(1, sum(row.startswith("\n##") for row in rows)))  # every part gets its lines, however large the first one is
    mine = 0
    for row in rows:
        mine = 0 if row.startswith("\n##") else mine
        if not row.startswith("\n##") and mine > share and used > room * .5 or used > room and not row.startswith("\n##"):
            continue
        text.append(row)
        used += len(row)
        mine += len(row)
    out.append("ITS PARTS, and what the files say about themselves in their first lines (in brackets: the names they define):" + "\n".join(["", *text]))
    uses, starts = _built_on(files, read)
    starts += [f"{file}: {told}" if (told := says(file, read(file), 160)) else file for file in files if STARTS.search(file) and file.count("/") < 3 and not TESTS.search(file)][:10]
    if starts:
        out.append("HOW IT IS STARTED:\n" + "\n".join("- " + one for one in dict.fromkeys(starts)))
    if uses:
        out.append("WHAT IT IS BUILT ON:\n" + "\n".join("- " + one for one in uses))
    joined, doors = _joined(parts, read, files), _doors(parts, read)
    if joined or doors:
        out.append("HOW THE PARTS HANG TOGETHER:\n" + "\n".join("- " + one for one in joined + doors))
    left = most - sum(len(one) + 2 for one in out)
    for file in [file for file in files if WORDY.search(file) and file != readme][:4]:
        if left > 900:
            out.append(f"FROM {file}:\n" + _cut(_prose(read(file)), min(left - 200, 3600)))
            left -= len(out[-1])
    # what room is left goes to the code itself: a small project is there whole, of a large one the files in which it begins
    sources = [file for part, inside in parts.items() for file in inside if not TESTS.search(file) and CODE[file.rsplit(".", 1)[-1].lower()] not in PLAIN]
    sources.sort(key=lambda file: (-sum(word in file.lower() for word in words), not STARTS.search(file), read.size(file)))
    whole = sum(read.size(file) for file in sources) < left
    shown = []
    for file in sources[: 60 if whole else 6]:
        text = read(file).strip()
        piece = text if whole or len(text) < 2600 else text[:2600].rsplit("\n", 1)[0] + "\n[… the rest is left out]"
        if text and len(piece) + 80 < left:
            shown.append(f"--- {file}\n{piece}")
            left -= len(piece) + 80
    if shown:
        out.append(("THE WHOLE CODE:" if whole else "HOW THE FILES BEGIN IN WHICH IT STARTS:") + "\n" + "\n\n".join(shown))
    return "\n\n".join(out)[:most]
