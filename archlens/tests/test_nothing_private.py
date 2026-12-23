"""The repository is public: no keys, no addresses of people and no folders of somebody's computer may get into it."""
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]

KEYS = {
    "an Anthropic key": r"sk-ant-(?:api|oat|sid|admin)\d*-[\w-]{20,}",
    "an OpenAI key": r"\bsk-(?:proj-)?[A-Za-z0-9]{32,}",
    "a GitHub token": r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})",
    "a Cursor key": r"\b(?:crsr|key)_[0-9a-f]{40,}",
    "an AWS key": r"\bAKIA[0-9A-Z]{16}\b",
    "a Google key": r"\bAIza[\w-]{35}",
    "a Slack token": r"\bxox[abprs]-[\w-]{12,}",
    "a private key": r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----",
    "a signed token": r"\beyJ[\w-]{12,}\.eyJ[\w-]{12,}\.[\w-]{12,}",
}
MAIL = re.compile(r"\b[\w.+-]+@((?:[\w-]+\.)+[a-z]{2,})\b", re.I)
MAIL_OK = re.compile(r"(?:^|\.)(?:example\.(?:com|org|net|invalid)|example|test|invalid|localhost|users\.noreply\.github\.com)$|^(?:anthropic\.com|github\.com)$", re.I)
FOLDER = re.compile(r"(?:[A-Z]:[\\/]+Users[\\/]+|(?<![\w.])/Users/|(?<![\w.])/home/)([\w.-]+)", re.I)
FOLDER_OK = {"me", "you", "user", "name", "someone", "somebody", "dev", "test", "u", "x", "a", "ada", "jan", "runner", "public", "default", "username"}
SKIP = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".woff", ".woff2", ".ico", ".pdf", ".mp4"}


def committed():
    if not shutil.which("git") or not (ROOT / ".git").exists():
        pytest.skip("this copy is not a git repository")
    names = subprocess.run(["git", "-C", str(ROOT), "ls-files", "-z", "--cached", "--others", "--exclude-standard"], capture_output=True, check=True).stdout.decode("utf-8").split("\0")
    for name in filter(None, names):
        path = ROOT / name
        if path.suffix.lower() not in SKIP and path.is_file() and "vendor/" not in name:
            yield name, path.read_text(encoding="utf-8", errors="replace")


def private(text: str):
    for what, pattern in KEYS.items():
        for hit in re.finditer(pattern, text):
            yield what, hit.start(), hit[0][:12] + "…"
    for hit in MAIL.finditer(text):
        if not MAIL_OK.search(hit[1]):
            yield "an address", hit.start(), hit[0]
    for hit in FOLDER.finditer(text):
        if hit[1].lower() not in FOLDER_OK:
            yield "a folder of a person", hit.start(), hit[0]


def test_nothing_private_is_in_the_repository():
    found = [f"{name}:{text.count(chr(10), 0, at) + 1}: {what}: {shown}" for name, text in committed() for what, at, shown in private(text)]
    assert not found, "\n".join(found)


def test_the_check_would_notice():
    told = {what for what, _, _ in private("\n".join([
        "sk-ant-" + "api03-" + "a" * 40, "gh" + "p_" + "a" * 36, "AKIA" + "A" * 16, "write to jan.kowalski" + "@" + "poczta.pl", "C:\\Users\\" + "Kowalski\\code", "/home/" + "kowalski/code"]))}
    assert told == {"an Anthropic key", "a GitHub token", "an AWS key", "an address", "a folder of a person"}
    assert not list(private("ada@example.com, C:\\Users\\me\\code, noreply@anthropic.com"))
