"""Both apps in a real browser, on invented conversations and an invented project. Nothing of this computer is read.

    python -m pip install playwright pytest && python -m playwright install chromium
    python -m pytest e2e

E2E_CHROMIUM names a browser that is already installed; E2E_SHOTS a folder for pictures of the pages.
"""
import json
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
HERE = Path(__file__).resolve().parent
NOW = datetime.now(timezone.utc).replace(microsecond=0)

SHOP = {
    "shop/__init__.py": "",
    "shop/orders.py": '''"""Orders of the shop."""
from shop.payments import PaymentGateway
from shop.store import OrderStore


class Order:
    def __init__(self, number: str, amount: int):
        self.number = number
        self.amount = amount
        self.paid = False


class OrderService:
    """Takes an order from the cart to the paid state."""

    def __init__(self, gateway: PaymentGateway, store: OrderStore):
        self.gateway = gateway
        self.store = store

    def place(self, order: Order) -> Order:
        self.gateway.charge(order.number, order.amount)
        order.paid = True
        self.store.save(order)
        return order

    def refund(self, number: str) -> bool:
        order = self.store.find(number)
        return self.gateway.refund(number, order.amount)
''',
    "shop/payments.py": '''"""Money goes in and out here."""


class PaymentGateway:
    """Talks to the payment provider."""

    def __init__(self, provider: str = "bank"):
        self.provider = provider
        self.done: set[str] = set()

    def charge(self, number: str, amount: int) -> bool:
        return self.send("charge", number, amount)

    def refund(self, number: str, amount: int) -> bool:
        return self.send("refund", number, amount)

    def send(self, kind: str, number: str, amount: int) -> bool:
        return amount > 0
''',
    "shop/store.py": '''"""Where orders are kept."""


class OrderStore:
    def __init__(self):
        self.rows: dict = {}

    def save(self, order) -> None:
        self.rows[order.number] = order

    def find(self, number: str):
        return self.rows[number]
''',
    "shop/mail.py": '''from shop.orders import Order


class Mailer:
    """Tells the customer what happened."""

    def confirm(self, order: Order) -> str:
        return f"Order {order.number} is paid"
''',
}

# id, project, how many hours ago, turns; the texts are invented
TALKS = [
    ("aaaaaaaa-0000-4000-8000-000000000001", "webshop", 0.1, [
        ("Dlaczego zwrot pieniędzy idzie czasem dwa razy?", "Bo kliknięcie i powtórka po błędzie sieci wysyłają to samo żądanie. Bramka nie wie, że już je widziała, więc zwraca pieniądze drugi raz. Potrzebny jest klucz idempotencji: numer, po którym bramka pozna powtórkę."),
        ("A gdzie ten klucz zapisać?", "W `PaymentGateway.refund`, obok numeru zamówienia. Zapisz go przed wysłaniem żądania, żeby powtórka po awarii też go znalazła."),
        ("Popraw to w kodzie.", "Gotowe. `PaymentGateway.refund` sprawdza teraz `self.done`, zanim wyśle zwrot."),
    ]),
    ("aaaaaaaa-0000-4000-8000-000000000002", "webshop", 3, [
        ("How does the order get from the cart to the database?", "`OrderService.place` charges the card through `PaymentGateway`, marks the order as paid and hands it to `OrderStore.save`."),
    ]),
    ("aaaaaaaa-0000-4000-8000-000000000003", "webshop", 26, [
        ("Czy kolejka wiadomości ma sens przy wysyłaniu maili?", "Tak. Klient nie czeka wtedy na serwer pocztowy, a mail, który się nie wysłał, wraca do kolejki. Hasło na dziś: latarnia morska."),
    ]),
    ("bbbbbbbb-0000-4000-8000-000000000001", "weather-station", 30, [
        ("Why does the sensor report 85 degrees after a reset?", "85 °C is the power-on value of the DS18B20. The first reading was taken before the conversion finished. Wait 750 ms or drop the first value."),
    ]),
    ("bbbbbbbb-0000-4000-8000-000000000002", "weather-station", 24 * 9, [
        ("Compare SQLite and InfluxDB for ten years of readings.", "One reading a minute is five million rows in ten years. SQLite holds that easily in one file; InfluxDB pays off with many stations."),
    ]),
]


def part(page, name) -> None:
    """The settings show one section at a time."""
    page.locator(".st-menu").get_by_role("button", name=name, exact=True).click()


def trees_view(page) -> None:
    """Goes to the Library, as a link in the page does."""
    page.evaluate("() => { const place = { lector: { v: 'trees' } }; history.pushState(place, ''); dispatchEvent(new PopStateEvent('popstate', { state: place })) }")


def asks(prompt: str) -> bool:
    """Whether an explanation is asked for. The page also asks before one what a remark means, and after it whether all is there: test_intent.py looks at these."""
    return "WHAT DO THEY REALLY WANT\n" not in prompt and "IS EVERYTHING THERE\n" not in prompt


def steps(asked: list) -> list:
    """Slides are asked for twice: first their plan, then what stands on them."""
    return ["plan" if "You are now the director of these slides" in x else "slides" if "exactly" in x and "slide lines" in x else "other" for x in asked]


def in_order(prompt: str, *words: str) -> list:
    """The words that are not in a question to the model, or not after the ones before them. What is read last counts most, so the order is a part of what is asked."""
    at, gone = 0, []
    for w in words:
        i = prompt.find(w, at)
        gone, at = (gone + [w], at) if i < 0 else (gone, i + len(w))
    return gone


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def git(folder: Path, *args: str) -> None:
    subprocess.run(["git", "-C", str(folder), "-c", "user.name=e2e", "-c", "user.email=e2e@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", *args], check=True, capture_output=True)


def write(folder: Path, files: dict) -> None:
    for name, text in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")


def transcript(projects: Path, chat_id: str, folder: Path, hours: float, turns: list) -> None:
    at, lines, parent = NOW - timedelta(hours=hours, minutes=2 * len(turns)), [], None
    for n, (question, answer) in enumerate(turns):
        for role, text in (("user", question), ("assistant", answer)):
            uid = f"{chat_id[:-4]}{n:02d}{'0' if role == 'user' else '1'}0"
            content = text if role == "user" else [{"type": "text", "text": text}]
            lines.append({"type": role, "uuid": uid, "parentUuid": parent, "sessionId": chat_id, "cwd": str(folder), "gitBranch": "main", "isSidechain": False,
                          "timestamp": at.isoformat().replace("+00:00", "Z"), "message": {"role": role, "content": content, **({"id": "msg_" + uid, "model": "invented"} if role == "assistant" else {})}})
            parent, at = uid, at + timedelta(minutes=1)
    path = projects / "".join(c if c.isalnum() else "-" for c in str(folder)) / (chat_id + ".jsonl")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(line, ensure_ascii=False) + "\n" for line in lines), encoding="utf-8")
    stamp = (NOW - timedelta(hours=hours)).timestamp()
    os.utime(path, (stamp, stamp))


class Apps:
    """The invented computer: a home of its own, two projects, five conversations and both servers."""

    def __init__(self, base: Path):
        self.home, self.shop = base / "home", base / "code" / "webshop"
        self.projects = self.home / ".claude" / "projects"
        write(self.shop, SHOP)
        git(self.shop, "init", "-q", "-b", "main"); git(self.shop, "add", "."); git(self.shop, "commit", "-qm", "The shop")
        pay = self.shop / "shop" / "payments.py"
        pay.write_text(pay.read_text(encoding="utf-8").replace('        return self.send("refund", number, amount)', '        if number in self.done:\n            return True\n        self.done.add(number)\n        return self.send("refund", number, amount)'), encoding="utf-8", newline="\n")
        (base / "code" / "weather-station").mkdir(parents=True)
        for chat_id, project, hours, turns in TALKS:
            transcript(self.projects, chat_id, base / "code" / project, hours, turns)
        for name in ("Downloads", ".archlens"):
            (self.home / name).mkdir(parents=True, exist_ok=True)
        self.env = {name: value for name, value in os.environ.items() if name.upper() in ("PATH", "SYSTEMROOT", "COMSPEC", "TEMP", "TMP", "PATHEXT", "LANG", "WINDIR")}
        self.env.update(HOME=str(self.home), USERPROFILE=str(self.home), APPDATA=str(self.home / "AppData" / "Roaming"), LOCALAPPDATA=str(self.home / "AppData" / "Local"),
                        LECTOR_CLAUDE_PROJECTS=str(self.projects), LECTOR_CURSOR_PROJECTS=str(self.home / "no-cursor"), LECTOR_CURSOR_DB=str(self.home / "no.vscdb"), LECTOR_CURSOR_CHATS=str(self.home / "no-cli"),
                        LECTOR_DOWNLOADS=str(self.home / "Downloads"), LECTOR_KEPT=str(self.home / "kept.db"), LECTOR_TREES=str(self.home / "trees"), LECTOR_CLAUDE=str(HERE / "fake_claude.py"), ARCHLENS_CLAUDE=str(HERE / "fake_claude.py"),
                        LECTOR_CURSOR_AGENT=str(self.home / "no-agent"), ARCHLENS_CURSOR_AGENT=str(self.home / "no-agent"), PYTHON=sys.executable,
                        ARCHLENS_NO_UPDATE_CHECK="1", PYTHONUTF8="1", PYTHONPATH=str(ROOT / "archlens"), NO_PROXY="127.0.0.1,localhost")
        self.running = []
        port, other = free_port(), free_port()
        self.lector, self.archlens = f"http://127.0.0.1:{port}", f"http://127.0.0.1:{other}"
        self.env["ARCHLENS_LECTOR"] = self.lector
        self.begin([sys.executable, str(ROOT / "lector" / "serve.py")], {"LECTOR_PORT": str(port)}, self.lector + "/api/config", base / "lector.log")
        self.begin([sys.executable, "-m", "archlens", "serve", str(self.shop), "--port", str(other), "--no-open"], {}, self.archlens + "/api/info", base / "archlens.log")

    def begin(self, command: list, env: dict, url: str, log: Path) -> None:
        with log.open("wb") as out:
            proc = subprocess.Popen(command, env={**self.env, **env}, cwd=str(self.home), stdin=subprocess.DEVNULL, stdout=out, stderr=out)
        self.running.append(proc)
        for _ in range(150):
            try:
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url, timeout=5):
                    return
            except OSError:
                if proc.poll() is not None:
                    break
                time.sleep(0.1)
        raise RuntimeError(f"{command} did not start:\n" + log.read_text(encoding="utf-8", errors="replace")[-2000:])

    def stop(self) -> None:
        for proc in self.running:
            proc.terminate()
        for proc in self.running:
            proc.wait(10)


@pytest.fixture(scope="session")
def apps(tmp_path_factory):
    made = Apps(tmp_path_factory.mktemp("computer"))
    yield made
    made.stop()


@pytest.fixture(scope="session")
def chromium():
    api = pytest.importorskip("playwright.sync_api")
    with api.sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("E2E_CHROMIUM") or None)
        yield browser
        browser.close()


@pytest.fixture
def visit(chromium, request):
    """Opens an address in a clean browser. A test fails when a page it opened had an error of its own."""
    if "apps" in request.fixturenames:  # what the last test chose lies in the file that both apps share; the next one starts without it
        (request.getfixturevalue("apps").home / ".archlens" / "settings.json").unlink(missing_ok=True)
        kept = request.getfixturevalue("apps").home / "trees"
        for _ in range(20):  # the last test may have closed its page while the server was still writing: what lands after the cleaning goes too
            shutil.rmtree(kept, ignore_errors=True)
            time.sleep(0.05)
            if not kept.exists():
                break
        for pack in (request.getfixturevalue("apps").home / ".archlens").glob("outbox/*.json"):  # handed over by archlens: the next open page of Lector would begin that lesson by itself
            pack.unlink(missing_ok=True)
    contexts, errors = [], []

    def opened(url: str, width: int = 1280, height: int = 800, storage: dict | None = None, **more):
        context = chromium.new_context(viewport={"width": width, "height": height}, **{"locale": "pl-PL", "reduced_motion": "reduce", **more})
        contexts.append(context)
        context.route(lambda u: "127.0.0.1" not in u and not u.startswith("file:"), lambda route: route.abort())  # nothing goes out
        if storage:
            if "lector.v1.cfg" in storage:  # the choice before a lesson and the one page have tests of their own; everywhere else a lesson starts at once, and one goes from card to card
                storage = {**storage, "lector.v1.cfg": json.dumps({"before": False, "cards": True, **json.loads(storage["lector.v1.cfg"])})}
            context.add_init_script("for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)" % json.dumps(storage))
        context.set_default_timeout(8000)
        page = context.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        if os.environ.get("E2E_SLOW"):  # a computer so many times slower: shows which tests pass only on a quick one
            context.new_cdp_session(page).send("Emulation.setCPUThrottlingRate", {"rate": float(os.environ["E2E_SLOW"])})
        page.goto(url)
        return page

    yield opened
    shots = os.environ.get("E2E_SHOTS")
    for n, context in enumerate(contexts):
        if shots:
            for m, page in enumerate(context.pages):
                page.screenshot(path=str(Path(shots) / f"{request.path.stem[5:]}-{request.node.name[5:]}-{n}{m}.png"))
        context.close()
    assert not errors, errors
