"""What the words of a message are in the project it speaks about.

An agent writes `TokenService.RevokeFamily` and goes on. Whoever explains that reply has to know what stands behind the
name: where it is defined, what is written there, who calls it, and what the project is at all. This looks it up with
`git grep` in the repository the conversation works in, without a model and without the language parsers.
"""
from __future__ import annotations

import os
import re
import subprocess
import threading
from collections import Counter

from conversations import chats
from archlens.shared.brief import private
from projects.maps import _file_in, _git, repository

NAMES, USED, LINES, SHOWN = 14, 4, 16, 9_000
SECONDS, READ = 5, 3_000_000  # a huge repository must not hold the explanation up

NAME = r"[A-Za-z_$][\w$]*"
TOKEN = re.compile(rf"/?{NAME}(?:(?:\.|::|->|#|/|-){NAME})*(?:\(\))?")
WORDS = frozenset("""true false null none undefined self this return async await public private static void string number boolean
object array class function const import export from default package main test tests build npm git json html http https api url
readme todo id ok get post put delete patch head commit push pull merge branch master origin""".split())
QUIET = ("*.min.js", "*.min.css", "*.map", "*.svg", "*.lock", "*-lock.json", "*-lock.yaml", "*.snap", "*.ipynb", "*.csv", "node_modules", "vendor", "dist")
SMALL = r"(?:public|private|protected|internal|static|async|override|virtual|final|abstract|readonly|sealed|export|default|declare|partial|open|suspend|inline|pub|extern|unsafe|new)"
KIND = r"(?:class|interface|struct|enum|record|trait|type|def|function|func|fn|fun|object|module|namespace|protocol|message|service|const|let|var|val|table|view|resource|component)"
PLACE = re.compile(rf"^\s*(?:{SMALL}\s+)*(?:class|interface|struct|enum|record|trait|def|function|func|fn|fun|object|module|protocol|service|impl)\b|^\s*(?:{SMALL}\s+)+[\w<>\[\]?,. ]+\(|^\s*(?:async\s+)?{NAME}\s*\([^)]*\)\s*(?::[^{{]+)?\{{\s*$")
FLOW = re.compile(r"^\s*(?:\}\s*)?(?:if|for|while|switch|catch|else|elif|with|return|try|do|foreach|using|lock|except|finally|match|when)\b")
FILE = r"\.(?:py|[cm]?[jt]sx?|cs|java|kt|go|rs|rb|php|swift|sql|ya?ml|json|toml|vue|svelte|proto|tf|sh|ps1|css|html)"
CODED = re.compile(r"[a-z\d][A-Z]|[A-Za-z]_[A-Za-z]|[A-Z][a-z]+[A-Z]|::|->")  # looks like a name from code, also without backticks
TESTS = re.compile(r"(^|/)(tests?|specs?|__tests__|e2e|examples?)/|[._](test|spec)\.|(^|/)test_", re.I)
PROSE = (".md", ".mdx", ".rst", ".txt", ".adoc")


def names_in(text: str) -> list[str]:
    """The names of code in a message, those between backticks first, then what looks like code in the sentences."""
    text = str(text or "")[:60_000]
    fenced = re.sub(r"```.*?(?:```|\Z)", " ", text, flags=re.S)
    quoted = re.findall(r"`([^`\n]{2,120})`", fenced)
    plain = re.sub(r"`[^`\n]*`|https?://\S+", " ", fenced)
    found: Counter = Counter()
    first: dict[str, int] = {}

    def add(name: str, weight: int) -> None:
        name = name.strip("/.-").removesuffix("()")
        if len(name) < 3 or len(name) > 90 or name.lower() in WORDS or name.isdigit():
            return
        first.setdefault(name, len(first))
        found[name] += weight

    for piece in quoted:
        tokens = TOKEN.findall(piece)
        whole = len(tokens) == 1 and tokens[0].removesuffix("()") == piece.strip().removesuffix("()")
        for token in tokens[:6]:
            if whole or CODED.search(token) or re.search(r"\w\.\w", token) or token.endswith("()"):
                add(token, 3 if whole else 1)
    for token in TOKEN.findall(plain):
        if token.endswith("()") or CODED.search(token) or re.fullmatch(rf"[\w./-]+{FILE}", token.strip("/.-")):
            add(token, 1)
    return sorted(found, key=lambda name: (-found[name], first[name]))[:NAMES]


def _parts(name: str) -> tuple[str, str, bool]:
    """What to look for, whose it is, and whether the name is a file or an address rather than a thing in the code."""
    if "/" in name or re.search(rf"{FILE}$", name):
        return name, "", True
    steps = [step for step in re.split(r"\.|::|->|#", name) if step not in ("self", "this", "cls", "")]
    return (steps[-1], steps[-2] if len(steps) > 1 else "", False) if steps else (name, "", False)


def _grep(root: str, words: list[str]) -> list[tuple[str, int, str]]:
    """Every line with one of these words in the files git knows or could know: (file, line, text)."""
    args = ["git", "-C", root, "-c", "core.quotePath=false", "grep", "--untracked", "--no-color", "-n", "-z", "-I", "-w", "-F"]
    for word in words:
        args += ["-e", word]
    args += ["--", ".", *(f":(exclude,glob)**/{name}" for name in QUIET), *(f":(exclude,glob)**/{name}/**" for name in QUIET if "*" not in name)]
    try:
        run = subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    except OSError:
        return []
    late = threading.Timer(SECONDS, run.kill)
    late.start()
    try:
        raw = run.stdout.read(READ)
    finally:
        late.cancel()
        run.kill()
        run.stdout.close()
        run.wait()
    out = []
    for row in raw.decode("utf-8", "replace").split("\n"):
        cells = row.split("\0", 2)
        if len(cells) == 3 and cells[1].isdigit() and len(cells[2]) < 400 and not private(cells[0]):
            out.append((cells[0], int(cells[1]), cells[2]))
    return out


class _Files:
    """The text of files of one repository, each read once; nothing outside of it and nothing private."""

    def __init__(self, root: str) -> None:
        self.root = root
        self.kept: dict[str, list[str]] = {}

    def __call__(self, file: str) -> list[str]:
        if file not in self.kept:
            real, text = _file_in(self.root, file), ""
            if real and not private(real) and not private(file):
                try:
                    with open(os.path.join(self.root, file), encoding="utf-8", errors="replace") as handle:
                        text = handle.read(600_000)
                except OSError:
                    pass
            self.kept[file] = [] if "\0" in text else text.splitlines()
        return self.kept[file]


def _deep(line: str) -> int:
    return len(line.expandtabs(4)) - len(line.expandtabs(4).lstrip())


def _weight(name: str, file: str, line: str) -> float:
    """How much a line looks like the place where the name is defined; 0 when it only uses it."""
    word = re.escape(name)
    if re.search(rf"^\s*(?:{SMALL}\s+)*{KIND}\b(?:\s*\([^)]*\))?\s+(?:[\w.]+\.)?{word}\b", line, re.I):
        got = 6.0
    elif re.search(rf"^\s*(?:{SMALL}\s+)+[\w<>\[\]?,. ]*\b{word}\s*[(<{{=;:]", line):
        got = 6.0
    elif re.search(rf"^\s*{word}\s*\([^)]*\)\s*(?::[^{{]+)?\{{\s*$", line) and not FLOW.search(line):
        got = 5.0
    elif re.search(rf"^\s*(?:self\.|this\.)?[\"']?{word}[\"']?\s*(?::[^=]+)?(?::|=(?![=>]))", line):
        got = 3.0
    else:
        return 0.0
    if file.lower().endswith(PROSE):
        return 0.0
    return got - (2.5 if TESTS.search(file) else 0)


def _excerpt(lines: list[str], at: int) -> str:
    """The definition that begins on this line: what is said about it above, and its beginning. Of a type, its members."""
    if not 0 < at <= len(lines):
        return ""
    head = lines[at - 1]
    deep, top = _deep(head), at - 1
    while top > 0 and at - 1 - top < 4 and re.match(r"\s*(?:#|//|/\*|\*|@|\[|--|\"\"\")", lines[top - 1]) and _deep(lines[top - 1]) >= deep:
        top -= 1
    body, end = [], at
    while end < len(lines) and end - at < 400:
        line = lines[end]
        if line.strip() and (_deep(line) < deep or _deep(line) == deep and not re.match(r"\s*[)\]}{:]", line)):
            break
        body.append(line)
        end += 1
        if line.strip() and _deep(line) == deep and re.match(r"\s*\}", line):
            break
    kept = lines[top:at]
    if re.match(rf"\s*(?:{SMALL}\s+)*(?:class|interface|struct|record|trait|impl|module|namespace|object)\b", head) and len(body) > LINES:
        members = [line for line in body if PLACE.search(line) and not FLOW.search(line) and _deep(line) <= deep + 8]
        kept += (members or body)[:LINES] + (["    …"] if len(members or body) > LINES else [])
    else:
        kept += body[:LINES] + (["    …"] if len(body) > LINES else [])
    kept = [line.rstrip()[:200] for line in kept if line.strip()]
    pad = min((_deep(line) for line in kept if line.strip() != "…"), default=0)
    return "\n".join(line.expandtabs(4)[pad:] if line.strip() != "…" else line for line in kept)


def _inside(lines: list[str], at: int) -> tuple[str, int]:
    """The function or type in which a line stands: its name and its first line."""
    if not 0 < at <= len(lines):
        return "", 0
    deep = _deep(lines[at - 1])
    for n in range(at - 2, max(-1, at - 400), -1):
        line = lines[n]
        if line.strip() not in ("", "{", "(") and _deep(line) < deep:
            deep = _deep(line)
            if PLACE.search(line) and not FLOW.search(line):
                named = re.search(rf"\b(?:class|interface|struct|enum|record|trait|def|function|func|fn|fun|object|module|protocol|service|impl)\s+(?:\([^)]*\)\s*)?({NAME})", line) or re.search(rf"({NAME})\s*(?:<[^>]*>)?\s*\(", line)
                if named:
                    return named.group(1), n + 1
        if not deep:
            break
    return "", 0


def _about(root: str, files: list[str]) -> dict:
    """What the project is: the first words of its README, and what it is written in."""
    said, name = "", next((file for file in files if re.fullmatch(r"readme(\.(md|rst|txt|adoc))?", file, re.I)), "")
    if name:
        text = "\n".join(_Files(root)(name)[:160])
        text = re.sub(r"```.*?(?:```|\Z)|<!--.*?-->|<[^>\n]+>|!\[[^\]]*\]\([^)]*\)", "", text, flags=re.S)
        blocks = [" ".join(block.split()) for block in re.split(r"\n\s*\n", re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text))]
        prose = [block for block in blocks if len(block) > 40 and not re.match(r"[#|=>-]|\d+\.", block)]
        said = " ".join(prose[:2])[:700]
    kinds = Counter(os.path.splitext(file)[1] for file in files)
    code = [(kind, count) for kind, count in kinds.most_common(12) if re.fullmatch(r"\.(?:py|[cm]?[jt]sx?|cs|java|kt|go|rs|rb|php|swift|sql|vue|svelte|proto|tf|sh|ps1|c|h|cc|cpp|hpp|scala|dart|ex|exs|lua)", kind)][:4]
    return {"name": os.path.basename(root), "says": said, "written": ", ".join(f"{kind[1:]} ({count})" for kind, count in code)}


def around(source: str, chat_id: str, turns: list[str], words: str = "") -> dict:
    """What the names in these messages, or in the words that were picked, are in the project of the conversation."""
    none = {"project": None, "names": []}
    chat = chats.read_chat(source, chat_id)
    place = chats.place_of(source, chat_id) if chat else None
    root = repository(place) if place else ""
    if not root:
        return none
    picked = [n for n, turn in enumerate(chat["turns"]) if (turn["id"] in turns if turns else turn["role"] == "assistant")]
    said = "\n".join(chat["turns"][n]["text"] for n in picked)
    asked_for = "\n".join(chat["turns"][n - 1]["text"] for n in picked if n and chat["turns"][n - 1]["role"] == "user")
    names = list(dict.fromkeys(names_in(words)[:NAMES] + names_in(said)[:NAMES - 3] + names_in(asked_for)[:5] + names_in(said)))[:NAMES]
    files = [file for file in _git(root, "-c", "core.quotePath=false", "ls-files").split("\n") if file]
    out = {"project": _about(root, files), "names": []}
    if not names:
        return out
    asked = {name: _parts(name) for name in names}
    hits = _grep(root, list(dict.fromkeys(word for word, _, _ in asked.values())))
    read, size, told, found = _Files(root), 0, set(), []
    for name in names:
        word, owner, path = asked[name]
        one = _path(word, files, hits, read) if path else _thing(word, owner, hits, read)
        if one:
            found.append({"name": name, **one})
    for one in sorted(found, key=lambda one: "foreign" in one):  # what the project itself defines comes first
        if (one["path"], one["line"]) in told or size > SHOWN:
            continue
        told.add((one["path"], one["line"]))
        out["names"].append(one)
        size += len(one["code"]) + sum(len(use["code"]) + 60 for use in one["used"])
    return out


def _exact(word: str) -> re.Pattern:
    """The name itself: "cancel" is not a use of cancel() in the address /orders/cancel."""
    return re.compile(re.escape(word) if "/" in word else rf"(?<![\w$/-]){re.escape(word)}(?![\w$-])")


def _uses(word: str, hits: list, read: _Files, but: tuple[str, int]) -> tuple[list[dict], int]:
    """Where else the name stands in the code, one line for each function that uses it."""
    exact, seen, out = _exact(word), set(), []
    rows = [hit for hit in hits if hit[:2] != but and exact.search(hit[2]) and not hit[0].lower().endswith(PROSE)
            and not re.match(r"\s*(?:import|from|using|#include|require|package|//|#|\*|/\*)", hit[2])]
    rows.sort(key=lambda hit: bool(TESTS.search(hit[0])))
    for file, line, text in rows:
        inside = _inside(read(file), line)[0] if len(out) < USED else ""
        if (file, inside) in seen:
            continue
        seen.add((file, inside))
        if len(out) < USED:
            out.append({"path": file, "line": line, "in": inside, "code": text.strip()[:160]})
    return out, max(0, len(rows) - len(out))


def _thing(word: str, owner: str, hits: list, read: _Files) -> dict | None:
    """A type, a function, a field or a setting."""
    exact = _exact(word)
    best, at = 0.0, None
    for file, line, text in hits:
        if not exact.search(text):
            continue
        weight = _weight(word, file, text)
        if weight and owner and (owner.lower() in os.path.basename(file).lower() or _inside(read(file), line)[0] == owner):
            weight += 2
        if weight > best:
            best, at = weight, (file, line)
    if not at:
        return _foreign(word, owner, exact, hits, read)
    code = _excerpt(read(at[0]), at[1])
    used, more = _uses(word, hits, read, at)
    return {"path": at[0], "line": at[1], "code": code, "used": used, "more": more} if code else None


def _foreign(word: str, owner: str, exact: re.Pattern, hits: list, read: _Files) -> dict | None:
    """A thing of a library, defined nowhere here: the function of this project that uses it says the most."""
    rows = [hit for hit in hits if exact.search(hit[2]) and not hit[0].lower().endswith(PROSE) and not re.match(r"\s*(?:import|from|using|#include|require|package)\b", hit[2])]
    if not rows:
        return None
    rows.sort(key=lambda hit: (bool(owner) and owner.lower() not in hit[2].lower(), bool(TESTS.search(hit[0]))))
    file, line, text = rows[0]
    at = _inside(read(file), line)[1]
    code = _excerpt(read(file), at) if at else text.strip()[:200]
    if not exact.search(code):
        at, code = line, text.strip()[:200]
    used, more = _uses(word, rows, read, (file, line))
    return {"path": file, "line": at or line, "code": code, "used": used, "more": more, "foreign": True}


def _path(word: str, files: list[str], hits: list, read: _Files) -> dict | None:
    """A file by its name (line 0: its outline), or an address that is written down somewhere in the code."""
    same = [file for file in files if (file == word or file.endswith("/" + word)) and not private(file)]
    if same:
        lines = read(min(same, key=len))
        outline = [line.rstrip()[:160] for line in lines if PLACE.search(line) and not FLOW.search(line)][:LINES]
        code = "\n".join(outline or [line.rstrip()[:160] for line in lines[:8] if line.strip()])
        return {"path": min(same, key=len), "line": 0, "code": code, "used": [], "more": 0} if code else None
    rows = [hit for hit in hits if word in hit[2] and not hit[0].lower().endswith(PROSE)]
    if not rows:
        return None
    file, line, text = rows[0]
    used, more = _uses(word, rows, read, (file, line))
    return {"path": file, "line": line, "code": text.strip()[:200], "used": used, "more": more}
