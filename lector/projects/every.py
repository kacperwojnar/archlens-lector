"""Everything of one kind in the project of a conversation: "all 15 consumers", "every endpoint", "the workers one by one".

Somebody who asks about all of them needs all of them, each with its own work and its own place, not the definition of the
kind. Which ones there are, in which service they stand, what reaches them and what they send on is read from the code here,
so none can be forgotten and none can be made up. A model is asked only for the sentences about each one.

The map (archlens) reads the code when its parsers are here. What it does not see, and everything when it is not here, is
found with `git grep`.
"""
from __future__ import annotations

import os
import re
import unicodedata
from collections import Counter, defaultdict

from conversations import chats
from projects import maps
from projects.around import FLOW, PLACE, QUIET, TESTS, _deep, _Files, _inside
from archlens.shared.brief import private
from projects.maps import _git, repository

ITEMS, CODE, EACH, HELP = 60, 60_000, 3_400, 3  # so many are explained, with so much code in all, for one of them, and so many functions they call
REPOS = 12

# How people call a kind, in Polish and English, without accents and with every doubled letter written once.
WORDS = {
    "consumer": ("consumer", "consument", "konsument", "konsumer", "subscriber", "subskryb", "listener", "odbiorc"),
    "handler": ("handler",),
    "endpoint": ("endpoint", "route", "routing", "koncowk"),
    "controller": ("controler", "kontroler"),
    "worker": ("worker", "background", "hosted", "cron", "job"),
    "saga": ("saga", "sagi", "sag"),
    "middleware": ("midleware",),
    "component": ("component", "komponent"),
    "repository": ("repository", "repositories", "repozytori"),
    "message": ("event", "mesage", "wiadomosc", "komunikat", "zdarzen"),
    "service": ("service", "serwis", "uslug"),
    "module": ("microservice", "mikroserwis", "mikrouslug", "module", "modul"),
}
WHOLE = {"job", "cron", "saga", "sagi", "sag", "event", "route"}  # short ones count only as the word itself, with an ending
BEFORE = {"w", "we", "z", "ze", "na", "in", "of", "from", "inside", "within", "the", "tych", "naszych", "moich", "our", "my", "these"}
ALL = re.compile(r"^(?:wszystk(?!o$)\w*|kazd\w*|kolei|kolejno|wymien\w*|wylicz\w*|al|every|each|list\w*|jakie|ktore|which|\d{1,3})$")

NAMED = {"consumer": r"(?:Consumer|Subscriber|Listener|Handler)", "handler": r"Handler", "controller": r"Controller", "worker": r"(?:Worker|Job|HostedService|BackgroundService|Scheduler)",
         "saga": r"(?:Saga|StateMachine)", "middleware": r"Middleware", "repository": r"(?:Repository|Repo|Dao)", "service": r"Service"}
TAKES = re.compile(r"""\bI(?:Consumer|HandleMessages|NotificationHandler|RequestHandler|(?:Integration)?EventHandler|MessageHandler|Handle)\s*<\s*([\w.]+)
  |@(?:\w+\.)*(?:EventPattern|MessagePattern|KafkaListener|RabbitListener|SqsListener|JmsListener|StreamListener|RabbitSubscribe|OnEvent|OnQueueEvent|Processor|EventSubscriber|subscriber|subscribe|consumer|agent|task|shared_task|event_handler|on_event|receiver)\b\s*(?:\(([^)\n]*))?
  |\bimplements\s+(?:Event|Message|Command)Handler\s*<\s*([\w.]+)
  |\.(?:subscribe|basic_consume|consume|QueueSubscribe|Subscribe)\s*(?:<\s*([\w.]+))?\s*\(\s*(?:\{[^}\n]*?topics?\s*:\s*)?(?:queue\s*=\s*)?\[?\s*["'`]([\w./:-]+)["'`]
  |\b(?:KafkaConsumer|AIOKafkaConsumer)\s*\(\s*["']([\w./:-]+)["']""", re.X)
GIVES = re.compile(r"""\b(?:\w+\.)*\w*(?:[Pp]ublish|[Ee]mit|[Pp]roduce|[Ss]end|convertAndSend|[Dd]ispatch|apply_async|delay|[Ee]nqueue|[Rr]aise)\w*\s*(?:<\s*(?P<a>[\w.]+)\s*>)?\s*\(\s*(?:new\s+(?P<b>[\w.]+)|(?P<c>[A-Z][A-Za-z]\w*)\s*\(|["'`](?P<d>[\w./:-]+)["'`]|\{\s*(?:topic|type|name)\s*:\s*["'`](?P<e>[\w./:-]+)["'`])""")
ROUTES = re.compile(r"""@(?:\w+\.)+(get|post|put|patch|delete|route|api_route|websocket)\(\s*["']([^"'\n]*)
  |@(Get|Post|Put|Patch|Delete|Request|All)(?:Mapping)?\s*\(\s*(?:(?:value|path)\s*=\s*)?\{?\s*["'`]?([^"'`)\n]*)
  |\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*"([^"\n]*))?
  |\.Map(Get|Post|Put|Patch|Delete)\(\s*"([^"\n]*)
  |\b(?:app|router|api|server|r|mux|e)\.(get|post|put|patch|delete|GET|POST|PUT|PATCH|DELETE|HandleFunc)\(\s*["'`](/[^"'`\n]*)""", re.X)
GREP = {
    "consumer": r"I(Consumer|HandleMessages|NotificationHandler|RequestHandler|EventHandler|IntegrationEventHandler|MessageHandler) *<|@([A-Za-z_]+\.)*(EventPattern|MessagePattern|KafkaListener|RabbitListener|SqsListener|JmsListener|StreamListener|RabbitSubscribe|OnEvent|Processor|EventSubscriber|subscriber|subscribe|consumer|agent|task|shared_task|event_handler|receiver)([^A-Za-z]|$)|implements (Event|Message|Command)Handler *<|\.(subscribe|basic_consume|consume|QueueSubscribe|Subscribe)[<(]|KafkaConsumer\(|class +[A-Za-z_0-9]*(Consumer|Subscriber|Listener|Handler)",
    "endpoint": r"@([A-Za-z_]+\.)+(get|post|put|patch|delete|route|api_route|websocket)\(|@(Get|Post|Put|Patch|Delete|Request|All)(Mapping)? *\(|\[Http(Get|Post|Put|Patch|Delete)|\.Map(Get|Post|Put|Patch|Delete)\(|(app|router|api|server|r|mux|e)\.(get|post|put|patch|delete|GET|POST|PUT|PATCH|DELETE|HandleFunc)\(",
    "gives": r"([Pp]ublish|[Ee]mit|[Pp]roduce|[Ss]end|convertAndSend|[Dd]ispatch|apply_async|\.delay|[Ee]nqueue|[Rr]aise)[A-Za-z]*( *<[^>]*>)? *\(",
}
MANIFEST = re.compile(r"(?:^|/)(?:[^/]+\.(?:cs|fs|vb)proj|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(?:\.kts)?|package\.json|pyproject\.toml|setup\.py|requirements\.txt|composer\.json|Gemfile|mix\.exs|Dockerfile)$")
PLAIN = {"", "src", "source", "services", "service", "apps", "app", "packages", "libs", "lib", "backend", "server", "modules", "projects", "microservices", "code", "building-blocks", "buildingblocks"}


# ---------- what was asked ----------
def plain(text: str) -> list[str]:
    """The words of a question as they sound: no accents, no capital letters, no doubled letters."""
    text = unicodedata.normalize("NFKD", str(text or "").replace("ł", "l").replace("Ł", "l").lower())
    text = "".join(sign for sign in text if not unicodedata.combining(sign))
    return re.findall(r"[a-z]+|\d+", re.sub(r"([a-z])\1+", r"\1", re.sub(r"(?<=[a-z])-(?=[a-z])", "", text)))


def _far(a: str, b: str, most: int) -> int:
    """How many letters have to change to get from one word to the other; stops counting above `most`."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
        if min(row) > most:
            return most + 1
    return row[-1]


def _is(word: str, stem: str) -> bool:
    """The word begins like this one, also when a letter is missing or wrong: "cosumenta" is a consumer."""
    if stem in WHOLE:
        return word.startswith(stem) and len(word) <= len(stem) + 3
    if word.startswith(stem):
        return True
    may = 0 if len(stem) < 7 else 1 if len(stem) < 9 else 2
    return bool(may) and len(word) >= len(stem) - may and word[0] in stem[0] + {"c": "k", "k": "c"}.get(stem[0], "") and min(_far(word[: len(stem) + d], stem, may) for d in (-1, 0, 1)) <= may


def kind_of(text: str) -> str:
    """Which kind of thing a question is about; empty when none. "All consumers in the services" is about consumers."""
    words, found = plain(text), []
    counts = [n for n, word in enumerate(words) if ALL.match(word)]
    for n, word in enumerate(words):
        for rank, (kind, stems) in enumerate(WORDS.items()):
            if any(_is(word, stem) for stem in stems):
                place = n > 0 and words[n - 1] in BEFORE and not any(ALL.match(w) for w in words[max(0, n - 3):n])
                found.append((place, min((abs(n - c) for c in counts), default=99), rank, kind))
                break
    return min(found)[3] if found else ""


# ---------- where things stand ----------
def services_of(files: list[str], name: str):
    """A function from a file to the service it belongs to. A service is what is built or started on its own; projects such as
    Orders.Api and Orders.Domain are one service, Orders."""
    folders: dict[str, str] = {}
    for file in files:
        if MANIFEST.search(file) and "node_modules/" not in file:
            folder, base = os.path.split(file)
            title = base.rsplit(".", 1)[0] if base.endswith("proj") else os.path.basename(folder) or name
            if folder not in folders or base.endswith("proj"):
                folders[folder] = title
    live = {folder: title for folder, title in folders.items() if folder and not TESTS.search(folder + "/")}
    if len(live) < 2:  # nothing is built on its own: the folders say what belongs together
        def by_folder(file: str) -> str:
            steps = file.split("/")[:-1]
            while len(steps) > 1 and steps[0].lower() in PLAIN:
                steps = steps[1:]
            return steps[0] if steps else name
        return by_folder
    shared = Counter(os.path.dirname(folder) for folder in live)
    groups = {folder for folder, many in shared.items() if many > 1 and os.path.basename(folder).lower() not in PLAIN}
    of: dict[str, str] = {}
    if len(groups) > 1:
        of = {folder: os.path.basename(os.path.dirname(folder)) if os.path.dirname(folder) in groups else title for folder, title in folders.items()}
    else:
        split = {folder: title.split(".") for folder, title in live.items()}
        while all(len(steps) > 1 for steps in split.values()) and len({steps[0] for steps in split.values()}) == 1:
            split = {folder: steps[1:] for folder, steps in split.items()}
        cut = {len(title.split(".")) - len(split[folder]) for folder, title in live.items()}.pop()
        of = {folder: (title.split(".")[cut:] or [title])[0] for folder, title in folders.items()}
    order = sorted(of, key=len, reverse=True)

    def service(file: str) -> str:
        for folder in order:
            if not folder or file.startswith(folder + "/"):
                return of[folder]
        return file.split("/", 1)[0] if "/" in file else name
    return service


def _simple(name: str) -> str:
    return name.strip("\"'` ").rsplit(".", 1)[-1] if re.fullmatch(r"[\w.]+", name.strip("\"'` ")) and re.search(r"\.[A-Z]\w*$", name) else name.strip("\"'` ")


def _spaced(name: str) -> list[str]:
    return re.findall(r"[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+", name)


class _Repo:
    """One repository: its files, its services and, when the parsers are here, the model that the map draws."""

    def __init__(self, root: str) -> None:
        self.root, self.name = root, os.path.basename(root)
        self.files = [file for file in _git(root, "-c", "core.quotePath=false", "ls-files", "--cached", "--others", "--exclude-standard").split("\n") if file]
        self.service = services_of(self.files, self.name)
        self.read = _Files(root)
        self.model: dict = {}
        if not maps.missing():
            try:
                self.model = maps.app_for(root)[1].ws.model({"scope": "none"})
            except Exception:  # noqa: BLE001  (a repository the map cannot read is still searched by its text)
                self.model = {}
        self.types = {t["id"]: t for t in self.model.get("types") or []}
        self.members = {m["id"]: m for m in self.model.get("members") or []}
        self.made_by: dict[str, list[str]] = defaultdict(list)  # an interface and the types that do its work
        for t in self.types.values():
            for _, target, how in t.get("bases") or []:
                if target and how == "implements":
                    self.made_by[target].append(t["id"])

    def lines(self, file: str, first: int, last: int) -> str:
        return "\n".join(self.read(file)[max(0, first - 1):last])

    def test(self, file: str) -> bool:
        return bool(TESTS.search(file))

    def grep(self, pattern: str) -> list[tuple[str, int, str]]:
        args = ["-c", "core.quotePath=false", "grep", "--untracked", "--no-color", "-n", "-z", "-I", "-E", "-e", pattern, "--", "."]
        args += [f":(exclude,glob)**/{name}" for name in QUIET] + [f":(exclude,glob)**/{name}/**" for name in QUIET if "*" not in name]
        out = []
        for row in _git(self.root, *args).split("\n"):
            cells = row.split("\0", 2)
            if len(cells) == 3 and cells[1].isdigit() and len(cells[2]) < 500 and not private(cells[0]) and re.search(r"\.(?:py|[cm]?[jt]sx?|cs|java|kts?|go|rs|rb|php|swift|scala|vue|svelte|exs?|dart|fs|vb)$", cells[0]):
                out.append((cells[0], int(cells[1]), cells[2]))
        return out


def _block(lines: list[str], at: int, most: int = 160) -> int:
    """The last line of the definition that begins on line `at`."""
    if not 0 < at <= len(lines):
        return at
    deep, end = _deep(lines[at - 1]), at
    while end < len(lines) and end - at < most:
        line = lines[end]
        if line.strip() and (_deep(line) < deep or _deep(line) == deep and not re.match(r"\s*[)\]}{:]", line)):
            break
        end += 1
        if line.strip() and _deep(line) == deep and re.match(r"\s*\}", line):
            break
    while end > at and not lines[end - 1].strip():
        end -= 1
    return end


def _cut(text: str, most: int) -> str:
    """Code without empty lines and imports, short enough; the indentation it all shares is taken away."""
    kept = [line.rstrip().expandtabs(4)[:220] for line in text.split("\n") if line.strip() and not re.match(r"\s*(?:using [\w.]+;|import\b|from \S+ import\b)", line)]
    pad = min((_deep(line) for line in kept), default=0)
    out, size = [], 0
    for line in kept:
        size += len(line) - pad + 1
        if size > most:
            out.append("…")
            break
        out.append(line[pad:])
    return "\n".join(out)


# ---------- from the model of the map ----------
def _reach(repo: _Repo, starts: list[str], own: str) -> tuple[dict[str, str], list[str]]:
    """The messages sent from these functions, also through what they call, and the first functions of this project they call."""
    sent, helps, seen, level = {}, [], set(starts), list(starts)
    for depth in range(4):
        following: list[str] = []
        for mid in level:
            member = repo.members.get(mid) or {}
            for message, _ in member.get("pub") or []:
                sent.setdefault(message, "" if depth == 0 else f"{(repo.types.get(member['t']) or {}).get('name', '')}.{member['name']}")
            for call in member.get("calls") or []:
                target = repo.members.get(call[4] or "")
                if not target:
                    continue
                kind = repo.types.get(target["t"]) or {}
                same = [m for t in repo.made_by.get(target["t"], ()) for m in (repo.types[t].get("members") or []) if repo.members[m]["name"] == target["name"]] if kind.get("kind") == "interface" else [target["id"]]
                for one in same:
                    owner = repo.types.get(repo.members[one]["t"]) or {}
                    if one in seen or "test" in (owner.get("stereo") or []) or owner.get("id") != own and owner.get("consumes"):
                        continue
                    seen.add(one)
                    following.append(one)
                    if depth == 0 and owner.get("id") != own and repo.members[one]["end"] - repo.members[one]["line"] > 1:
                        helps.append(one)
        level = following
    return sent, helps


def _mapped(repo: _Repo, kind: str) -> list[dict]:
    """What the map knows of this kind, in the languages it reads."""
    out, types = [], [t for t in repo.types.values() if "test" not in (t.get("stereo") or []) and not repo.test(t["file"])]

    def one(name: str, item: dict, starts: list[str], own: str, **more) -> None:
        sent, helps = _reach(repo, starts, own)
        code = repo.lines(item["file"], item["line"], item["end"])
        help_ = [f"// {(repo.types.get(repo.members[m]['t']) or {}).get('name', '')}.{repo.members[m]['name']} ({repo.members[m]['file']}:{repo.members[m]['line']})\n"
                 + _cut(repo.lines(repo.members[m]["file"], repo.members[m]["line"], repo.members[m]["end"]), 700) for m in helps[:HELP]]
        out.append({"n": name, "path": item["file"], "line": item["line"], "end": item["end"], "takes": [], "sent": sent, "ep": [], "code": code, "help": help_, **more})

    if kind == "endpoint":
        for t in types:
            for mid in t.get("members") or []:
                m = repo.members[mid]
                if m.get("ep"):
                    one(" ".join(m["ep"][0]), m, [mid], t["id"], ep=[" ".join(e) for e in m["ep"]], of=f"{t['name']}.{m['name']}" if m["kind"] != "endpoint" else t["name"])
        return out
    for t in types:
        stereo, tail = set(t.get("stereo") or []), t["name"].rsplit(".", 1)[-1]
        mine = {
            "consumer": bool(t.get("consumes")) and "saga" not in stereo, "handler": bool(t.get("consumes")) or tail.endswith("Handler"), "controller": "controller" in stereo,
            "worker": "worker" in stereo, "saga": "saga" in stereo, "repository": "repository" in stereo, "component": "ui" in stereo,
            "middleware": "middleware" in stereo, "service": tail.endswith("Service"), "message": "message" in stereo,
        }.get(kind, False)
        if mine and t.get("kind") != "interface":
            one(tail, t, list(t.get("members") or []), t["id"], takes=[m for m, _ in t.get("consumes") or []])
    return out


# ---------- from the text ----------
def _written(repo: _Repo, kind: str, known: set[str]) -> list[dict]:
    """What the words of the code show, in every language, in the files the map did not read for this kind."""
    named = NAMED.get(kind, "")
    pattern = GREP.get("consumer" if kind == "handler" else kind) or (rf"(class|struct|object|record) +[A-Za-z_0-9]*{named.replace('?:', '')}" if named else "")
    if not pattern:
        return []
    out: dict[tuple[str, str], dict] = {}
    for file, at, text in repo.grep(pattern):
        if file in known or repo.test(file) or re.match(r"\s*(?://|#(?!\[)|\*|/\*|import\b|from\b|using\b|export \*)", text):
            continue
        lines, takes, route = repo.read(file), [], ""
        for m in TAKES.finditer(text):
            told = next((g for g in m.groups() if g), "")
            takes += [_simple(x) for x in re.findall(r"[\"'`]([\w./:-]+)[\"'`]", told)] or ([_simple(told)] if re.fullmatch(r"[\w.]+", told or "-") else [])
        for m in ROUTES.finditer(text) if kind == "endpoint" else ():
            told = [g for g in m.groups() if g is not None]
            route = f"{told[0].upper().replace('HANDLEFUNC', '').replace('ROUTE', '')} {'/' + told[1].lstrip('/') if len(told) > 1 else ''}".strip()
        first, name = at, ""
        if re.match(r"\s*[@\[]", text):  # what a mark above says belongs to the definition below it
            while first < len(lines) and first - at < 8 and not (PLACE.search(lines[first]) and not FLOW.search(lines[first]) and not re.match(r"\s*[@\[]", lines[first])):
                first += 1
            first += 1
        defined = re.search(r"\b(?:class|struct|object|record|def|function|func|fun|fn)\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)", lines[first - 1]) if first <= len(lines) else None
        method = re.search(r"([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(", lines[first - 1]) if first <= len(lines) and first != at else None
        whole = bool(defined and re.search(r"\b(?:class|struct|object|record)\b", lines[first - 1]))
        if defined or method:
            name = (defined or method).group(1)
        else:
            name, first = _inside(lines, at)
        if not name:
            name, first = os.path.basename(file).split(".")[0], at
        if kind != "endpoint" and not whole:  # a method of a class that is a consumer: the class is what people call it
            owner, line = _inside(lines, first)
            if owner and line and re.search(rf"\b(?:class|struct|object|record)\s+{re.escape(owner)}\b", lines[line - 1]):
                name, first = (owner, line) if re.search(NAMED["consumer"] + "$", owner) or not takes else (f"{owner}.{name}", first)
        if kind in ("consumer", "handler") and not takes and not (whole and re.search(NAMED["consumer"] + "$", name)):
            continue
        if kind != "consumer" and kind in NAMED and not re.search(NAMED[kind] + "$", name) and not takes:
            continue
        key = (file, route or name)
        if key not in out:
            end = _block(lines, first)
            out[key] = {"n": route or name, "path": file, "line": first, "end": end, "takes": [], "sent": {}, "ep": [route] if route else [], "code": repo.lines(file, min(at, first), end), "help": [], **({"of": name} if route else {})}
        out[key]["takes"] += [take for take in takes if take not in out[key]["takes"]]
    found = [one for one in out.values() if one["takes"] or kind not in ("consumer", "handler") or not re.search(r"\b(?:abstract|interface)\b", one["code"].split("\n", 1)[0])]
    for one in found:
        for m in GIVES.finditer(one["code"]):
            told = next((g for g in m.groups() if g), "")
            if told and _simple(told) not in one["takes"]:
                one["sent"].setdefault(_simple(told), "")
    return found


def _senders(repo: _Repo) -> dict[str, list[dict]]:
    """Who sends which message in this repository."""
    out: dict[str, list[dict]] = defaultdict(list)
    seen = set()
    for m in repo.members.values():
        owner = repo.types.get(m["t"]) or {}
        if "test" in (owner.get("stereo") or []) or repo.test(m["file"]):
            continue
        for message, _ in m.get("pub") or []:
            seen.add((m["file"], message))
            out[message].append({"n": f"{owner.get('name', '').rsplit('.', 1)[-1]}.{m['name']}" if m["kind"] != "endpoint" else m["name"], "s": repo.service(m["file"]), "path": m["file"], "line": m["line"]})
    for file, at, text in repo.grep(GREP["gives"]):
        for m in () if repo.test(file) else GIVES.finditer(text):
            message = _simple(next((g for g in m.groups() if g), ""))
            if message and (file, message) not in seen:
                seen.add((file, message))
                name, line = _inside(repo.read(file), at)
                owner = _inside(repo.read(file), line)[0] if line else ""
                out[message].append({"n": f"{owner}.{name}" if owner and name else name or os.path.basename(file), "s": repo.service(file), "path": file, "line": at})
    return out


def _whole(repo: _Repo) -> list[dict]:
    """Every service of a repository as one thing: its entry points, the messages that reach it and those it sends."""
    files = defaultdict(list)
    for file in repo.files:
        if re.search(r"\.(?:py|[cm]?[jt]sx?|cs|java|kts?|go|rs|rb|php|swift|scala|exs?|fs|vb)$", file) and not repo.test(file) and not private(file):
            files[repo.service(file)].append(file)
    ways = {file: [] for group in files.values() for file in group}
    for one in _found(repo, "endpoint") + _found(repo, "handler") + _found(repo, "worker"):
        ways.setdefault(one["path"], []).append(one)
    sent = defaultdict(dict)
    for message, who in _senders(repo).items():
        for x in who:
            sent[x["s"]].setdefault(message, x["n"])
    out = []
    for name, group in files.items():
        inside = [one for file in group for one in ways.get(file, ())]
        if not inside and not sent[name]:
            continue  # shared code, not something that runs
        folder = os.path.commonpath([os.path.dirname(file) or "." for file in group]) if all(os.path.dirname(file) for file in group) else ""
        code = "\n".join([f"{one['n']}{' (' + ', '.join(one['takes']) + ')' if one['takes'] else ''}: {_cut(one['code'], 420)}" for one in inside[:14]] + ["Files: " + ", ".join(os.path.basename(file) for file in group[:60])])
        out.append({"n": name, "path": folder or group[0], "line": 0, "end": 0, "takes": list(dict.fromkeys(take for one in inside for take in one["takes"])), "sent": {message: "" for message in sent[name]}, "ep": [e for one in inside for e in one["ep"]][:3], "code": code, "help": []})
    return out


def _found(repo: _Repo, kind: str) -> list[dict]:
    if kind == "module":
        return _whole(repo)
    mapped = _mapped(repo, kind)
    return mapped + _written(repo, kind, {one["path"] for one in mapped})


# ---------- all of it ----------
def repositories(place: dict) -> list[str]:
    """The repository of a conversation; when it was started in a folder that holds several, all of those."""
    out = [root for root in [repository(place)] if root]
    for folder in place["folders"][:3]:
        if os.path.isdir(folder) and not maps._root_of(folder):
            try:
                inside = sorted(entry.path for entry in os.scandir(folder) if entry.is_dir(follow_symlinks=False) and os.path.exists(os.path.join(entry.path, ".git")))
            except OSError:
                inside = []
            out += [root for root in map(maps._root_of, inside[:REPOS]) if root]
    return list(dict.fromkeys(out))[:REPOS]


def _narrow(items: list[dict], kind: str) -> list[dict]:
    """The word "consumer" also covers handlers of commands; when some are called consumers, those were meant."""
    if kind != "consumer":
        return items
    said = [one for one in items if re.search(r"Consumer|Subscriber|Listener", one["n"]) or re.search(r"IConsumer\s*<|KafkaListener|RabbitListener|EventPattern|subscribe|consume", one["code"][:1500])]
    return said if len(said) > 1 else items


def _levels(items: list[dict]) -> None:
    """How far along the way each one stands: 0 for those that nothing else on the list wakes."""
    gives = defaultdict(set)
    for n, one in enumerate(items):
        for message in one["sent"]:
            gives[message].add(n)
    level = [0] * len(items)
    for _ in range(12):
        fresh = [max((level[g] + 1 for take in one["takes"] for g in gives.get(take, ()) if g != n), default=0) for n, one in enumerate(items)]
        if fresh == level:
            break
        level = [min(x, 12) for x in fresh]
    for one, at in zip(items, level):
        one["at"] = at


def every(source: str, chat_id: str, turns: list[str], words: str = "") -> dict:
    """All things of the kind that a question, or the question behind a message, asks about; without such a kind, those the message names."""
    none = {"kind": "", "count": 0, "items": [], "services": []}
    chat = chats.read_chat(source, chat_id)
    place = chats.place_of(source, chat_id) if chat else None
    roots = repositories(place) if place else []
    if not roots:
        return none
    picked = [n for n, turn in enumerate(chat["turns"]) if turn["id"] in turns]
    said = "\n".join(chat["turns"][n]["text"] for n in picked)
    asked = words or "\n".join(chat["turns"][n - 1]["text"] for n in picked if n and chat["turns"][n - 1]["role"] == "user")
    repos = [_Repo(root) for root in roots]
    kind, items = kind_of(asked), []

    def look(what: str) -> list[dict]:
        return _narrow([{**one, "repo": repo} for repo in repos for one in _found(repo, what)], what)

    if kind:
        items = look(kind)
    if kind == "service":  # "the payments service" is a program that runs, not a class whose name ends with Service
        running = look("module")
        if len(running) > 1 and (not items or any(_is(word, plain(one["n"])[0]) for word in plain(asked) for one in running if plain(one["n"]) and len(plain(one["n"])[0]) > 4)):
            kind, items = "module", running
    if kind and not items and kind != "message":  # "validators", "policies": a kind that only this project has, by the last word of its names
        kind = ""
    if not kind:
        tails = Counter(_spaced(t["name"].rsplit(".", 1)[-1])[-1].lower() for repo in repos for t in repo.types.values() if _spaced(t["name"].rsplit(".", 1)[-1]) and "test" not in (t.get("stereo") or []))
        tail = next((name for word in plain(asked) for name, many in tails.items() if many > 2 and len(name) > 4 and _is(word, plain(name)[0] if plain(name) else name)), "")
        if tail:
            kind = tail
            items = [{"n": t["name"].rsplit(".", 1)[-1], "path": t["file"], "line": t["line"], "end": t["end"], "takes": [m for m, _ in t.get("consumes") or []], "sent": _reach(repo, list(t.get("members") or []), t["id"])[0], "ep": [],
                      "code": repo.lines(t["file"], t["line"], t["end"]), "help": [], "repo": repo} for repo in repos for t in repo.types.values() if t["name"].lower().endswith(tail) and not repo.test(t["file"]) and t["kind"] != "interface"]
    if not items and not words and said:  # nobody asked for a kind: what the message itself names
        best = max(((sum(one["n"] in said for one in found), what, found) for what in ("consumer", "endpoint", "worker", "controller", "service") for found in [look(what)]), key=lambda x: x[0], default=(0, "", []))
        if best[0] > 2:
            kind, items = best[1], [one for one in best[2] if one["n"] in said]
    if not items and kind != "message":
        return none
    for one in items:
        one["s"] = one["n"] if kind == "module" else one["repo"].service(one["path"])
    if len(repos) > 1 and len({one["s"] for one in items}) == 1:
        for one in items:
            one["s"] = one["repo"].name
    inside = [one for one in items if any(word == part or len(part) > 4 and _is(word, part) for word in plain(words) for part in ["".join(plain(one["s"]))] if len(part) > 3)] if words else []
    where = inside[0]["s"] if inside and len(inside) < len(items) and len({one["s"] for one in inside}) == 1 else ""
    takers, senders = defaultdict(list), defaultdict(list)
    for repo in repos:
        for message, who in _senders(repo).items():
            senders[message] += [{**x, "repo": repo} for x in who]
        for one in _found(repo, "handler") + _found(repo, "saga") if repo.model else _found(repo, "handler"):
            for message in one["takes"]:
                if not any(x["n"] == one["n"] and x["path"] == one["path"] for x in takers[message]):
                    takers[message].append({"n": one["n"], "s": repo.service(one["path"]), "path": one["path"], "line": one["line"], "repo": repo})
    if kind == "message":  # a topic has no definition in the code: it is only a name that one side sends and another one waits for
        known = {one["n"] for one in items}
        for name in dict.fromkeys([*takers, *(name for name in senders if re.fullmatch(r"[A-Z][a-z]\w+|[\w]+(?:[-.:/]\w+)+", name))]):
            if name not in known:
                at = (senders.get(name) or takers[name])[0]
                items.append({"n": name, "path": at["path"], "line": at["line"], "s": at["s"], "takes": [], "sent": {}, "ep": [], "code": "", "help": [], "repo": at["repo"]})
        if not items:
            return none
    _levels(items)
    if kind == "message":  # a message stands with the service that sends it; what matters is who sends it and who waits for it
        for one in items:
            one["s"] = next((who["s"] for who in senders.get(one["n"], ())), one["s"])
            one["takes"], one["sent"] = [one["n"]], {one["n"]: ""}
            for word, who in (("sent by", senders.get(one["n"], ())), ("received by", takers.get(one["n"], ()))):
                for x in who[:2]:
                    code = x["repo"].read(x["path"])
                    start = _inside(code, x["line"])[1] or x["line"] if word == "sent by" else x["line"]
                    one["code"] += f"\n\n{word} {x['n']}:\n" + _cut("\n".join(code[start - 1:_block(code, start, 60) + 1]), 900)
    total = len(items)
    if where:
        items = inside
    first, wakes = {}, Counter(who["s"] for one in items for message in one["takes"] for who in senders.get(message, ()))
    for one in items:
        first[one["s"]] = min(first.get(one["s"], 99), one["at"])
    items.sort(key=lambda one: (first[one["s"]], -wakes[one["s"]], one["s"], one["at"], one["path"], one["line"]))  # the service that starts the most comes first
    room = min(EACH, CODE // max(1, min(len(items), ITEMS)))

    def slim(who, one: dict) -> list[dict]:
        if kind == "module":
            return [{"n": s, "s": s} for s in dict.fromkeys(x["s"] for x in who) if s != one["n"]][:8]
        return [{"n": x["n"], "s": x["s"]} for x in who if x["n"] != one["n"]][:8]

    out = [{
        "n": one["n"][:90], "path": one["path"], "line": one["line"], "s": one["s"], "of": one.get("of", ""), "ep": one["ep"][:3],
        "from": [{"m": message, "by": slim(senders.get(message, ()), one)} for message in one["takes"][:8]],
        "to": [{"m": message, "via": via, "by": slim(takers.get(message, ()), one)} for message, via in list(one["sent"].items())[:8]],
        "code": _cut(one["code"], room), "help": one["help"] if room > 1500 else one["help"][:1],
    } for one in items[:ITEMS]]
    return {"kind": kind, "count": len(items), "total": total, "where": where, "items": out, "services": list(dict.fromkeys(one["s"] for one in out))}
