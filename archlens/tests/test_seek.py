"""What a model may look up while it answers: the files of one project, the words of one conversation, and nothing else."""
import json
import os
import re
from pathlib import Path

import pytest

from archlens.shared import seek

from .conftest import run_git, write
from .test_shot import WEB, ask  # noqa: F401  the server with the invented model

TALK = [{"n": 1, "who": "the person", "text": "The laptop must stay quiet, please."}, {"n": 2, "who": "the agent", "text": "It checks the file every 0.4 seconds."}]


@pytest.fixture
def shop(tmp_path):
    root = tmp_path / "shop"
    root.mkdir()
    run_git(root, "init", "-q")
    write(root, "api/orders.py", "LIMIT = 3\n\n\ndef take_order(item):\n    return save(item)\n")
    write(root, "api/store.py", "from orders import take_order\n\n\ndef save(item):\n    return item\n")
    write(root, ".env", "SECRET_KEY=not-for-anybody\n")
    write(root, ".gitignore", "built/\n")
    write(root, "built/out.py", "def take_order(): pass\n")
    (tmp_path / "outside.txt").write_text("take_order of somebody else", encoding="utf-8")
    return root


def test_a_name_is_found_where_it_is_defined_first(shop):
    said = seek.Look(str(shop)).call("search_code", {"pattern": "take_order"})
    assert said.index("api/orders.py") < said.index("api/store.py") and "4: def take_order(item):" in said
    assert "built/" not in said and "outside" not in said


def test_a_pattern_that_is_no_pattern_is_searched_for_as_it_stands(shop):
    assert "take_order(item" in seek.Look(str(shop)).call("search_code", {"pattern": "take_order(item"})
    assert "Nothing in the project" in seek.Look(str(shop)).call("search_code", {"pattern": "refund"})


def test_a_file_is_read_with_its_lines_and_remembered(shop):
    look = seek.Look(str(shop))
    assert "def save(item):" in look.call("read_file", {"path": "store.py"}) and look.seen == ["api/store.py"]
    assert "There is no file" in look.call("read_file", {"path": "api/nothing.py"}) and look.seen == ["api/store.py"]


@pytest.mark.parametrize("path", [".env", "../outside.txt", "../../etc/passwd", "/etc/passwd", "built/out.py", "api/../../outside.txt"])
def test_nothing_private_and_nothing_outside_the_project_is_read(shop, path):
    look = seek.Look(str(shop))
    said = look.call("read_file", {"path": path})
    assert "not-for-anybody" not in said and "somebody else" not in said and "root:" not in said and "pass" not in said.replace("passwd", "") and not look.seen


CLOSED = [".env", ".env.local", "web/.envrc", "deploy/prod.env", ".npmrc", "web/.npmrc", ".netrc", "_netrc", ".pypirc", ".pgpass", ".git-credentials", ".aws/credentials", ".aws/config", ".ssh/config", ".kube/config",
          ".docker/config.json", "id_rsa", "keys/id_ed25519", "deploy/server.pem", "tls.key", "a.pfx", "a.p12", "vault.kdbx", "app.keystore", "app.jks",
          "config/secrets.json", "auth_tokens.json", "token.txt", "client_secret.json", "db-password.yml", "Credentials.xml", "aws_credentials", "passwords", "secrets.tfvars", "passwords.csv", "secrets.yaml.bak",
          "secrets.py", "config/secrets.py", "local_secrets.py", "secrets.prod.ts", "arduino_secrets.h", "aws-credentials.js", "secret.rb", "passwords.md"]
OPEN = ["README.md", "api/orders.py", "package.json", "tsconfig.json", "appsettings.json", "config/settings.yml", "environment.ts", "src/env.py", "keyboard.ts", "monkey.py", "keys.py", "aws/config.py", "id_generator.py",
        "PasswordHasher.cs", "password_reset.py", "auth/password.ts", "token_service.py", "tokens.css", "Token.java", "tokenizer.py", "Tokenizer.g4", "SecretSanta.cs", "secret_santa.py", "get_secrets.go", "Credential.cs",
        "CredentialStore.kt", "ResetPassword.cshtml", "docs/password-reset.md", "secrets/reader.py", "tokens/index.ts"]


@pytest.mark.parametrize("path", CLOSED)
def test_a_file_that_keeps_secrets_stays_closed(shop, path):
    write(shop, path, "not-for-anybody\n")
    look = seek.Look(str(shop))
    assert path not in look.files
    assert "not-for-anybody" not in look.call("read_file", {"path": path}) + look.call("search_code", {"pattern": "not-for-"}).replace("'not-for-'", "")


@pytest.mark.parametrize("path", OPEN)
def test_an_ordinary_file_stays_readable(shop, path):
    write(shop, path, "ordinary = 1\n")
    assert "ordinary = 1" in seek.Look(str(shop)).call("read_file", {"path": path})


def test_a_link_with_a_harmless_name_does_not_open_a_private_file(shop):
    try:
        os.symlink(shop / ".env", shop / "api/plain.py")
    except OSError:
        pytest.skip("no links on this computer")
    assert "not-for-anybody" not in seek.Look(str(shop)).call("read_file", {"path": "api/plain.py"})


def test_a_link_out_of_the_project_is_not_followed(shop, tmp_path):
    try:
        os.symlink(tmp_path / "outside.txt", shop / "api/link.txt")
    except OSError:
        pytest.skip("no links on this computer")
    look = seek.Look(str(shop))
    assert "somebody else" not in look.call("read_file", {"path": "api/link.txt"}) + look.call("search_code", {"pattern": "somebody"})


def test_the_conversation_is_searched_and_read_by_its_numbers(shop):
    look = seek.Look(str(shop), TALK)
    assert "1" in look.call("search_conversation", {"words": "quiet laptop"}) and "0.4 seconds" in look.call("read_message", {"number": 2})
    assert "search_conversation" not in seek.Look(str(shop)).tools() and "read_file" not in seek.Look("", TALK).tools()


def test_after_enough_looks_it_has_to_answer(shop):
    look = seek.Look(str(shop))
    for _ in range(seek.LOOKS):
        look.call("list_files", {})
    assert "looked enough" in look.call("search_code", {"pattern": "save"})


def test_the_tools_are_there_only_while_the_question_is_open(shop):
    look = seek.Look(str(shop))
    asked = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "read_file", "arguments": {"path": "api/orders.py"}}}
    assert seek.mcp(look.token, asked)[0] == 404
    with look:
        code, said = seek.mcp(look.token, asked)
        assert code == 200 and "LIMIT = 3" in said["result"]["content"][0]["text"]
        assert [x["name"] for x in seek.mcp(look.token, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})[1]["result"]["tools"]] == look.tools()
        assert seek.mcp(look.token, {"jsonrpc": "2.0", "method": "notifications/initialized"}) == (202, None)
        assert seek.mcp("another", asked)[0] == 404
    assert seek.mcp(look.token, asked)[0] == 404


def test_a_model_without_tools_asks_for_a_look_in_its_answer(shop):
    asked, out, told = [], [], []
    replies = iter(['@@LOOK {"search_code": {"pattern": "LIMIT"}}\n@@LOOK {"read_file": {"path": "api/orders.py"}}', "Three orders at most."])

    def model(prompt, write):
        asked.append(prompt)
        for piece in re.findall(r".{1,7}|\n", next(replies)):
            write(piece)
        return {"inputTokens": 5, "model": "x"}

    look = seek.Look(str(shop))
    spent = seek.rounds(look, "How many?", model, out.append, lambda stage, **more: told.append((stage, more["q"])))
    assert "".join(out) == "Three orders at most." and spent["inputTokens"] == 10 and look.seen == ["api/orders.py"]
    assert "LIMIT = 3" in asked[1] and "LIMIT = 3" not in asked[0] and [x[0] for x in told] == ["look", "look"]


def test_a_model_that_only_wants_to_look_is_told_to_answer(shop):
    asked, out = [], []

    def model(prompt, write):
        asked.append(prompt)
        write('@@LOOK {"list_files": {}}' if "answer now" not in prompt else "Here.")
        return {}

    seek.rounds(seek.Look(str(shop)), "?", model, out.append, lambda *a, **k: None)
    assert "".join(out) == "Here." and len(asked) == seek.ROUNDS


def test_the_paragraph_about_looking_goes_out_when_there_is_nothing_to_look_into():
    script = (Path(WEB) / "shot.js").read_text(encoding="utf-8")
    looks = re.search(r"const looks = `(.*?)`;", script, re.S).group(1)
    assert len(looks) > 800 and seek.without(f"Before.\n{looks}After.") == "Before.\nAfter."


def test_only_a_question_that_asks_for_it_gets_the_tools(ask):  # noqa: F811
    _, _, told = ask(prompt="What does it do?")
    assert "--mcp-config" not in told[-1]["args"]
    _, events, told = ask(prompt="What does it do?", look=True)
    args = told[-1]["args"]
    assert "mcp__look" in args[args.index("--allowedTools") + 1] and "--safe-mode" not in args and events[-1].get("done")
    assert args[args.index("--tools") + 1] == "" and "--strict-mcp-config" in args


def test_a_look_of_the_model_reaches_the_page(ask, repo):  # noqa: F811
    write(repo, "README.md", "# Shop\n")
    fake = Path(os.environ["ARCHLENS_CLAUDE"])
    fake.write_text(fake.read_text(encoding="utf-8").replace("for piece in (", '''if "--mcp-config" in args:
    import urllib.request
    at = args[args.index("--mcp-config") + 1]
    at = json.loads(at if at.lstrip().startswith("{") else open(at, encoding="utf-8").read())["mcpServers"]["look"]["url"]
    call = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "read_file", "arguments": {"path": "README.md"}}}
    said = json.loads(urllib.request.urlopen(urllib.request.Request(at, json.dumps(call).encode(), {"content-type": "application/json"})).read())
    print(json.dumps({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "mcp__look__read_file", "input": {"path": "README.md"}}]}}), flush=True)
for piece in (''', 1), encoding="utf-8")
    _, events, _ = ask(prompt="What does it do?", look=True)
    assert {"see": "README.md"} in events and events[-1] == {"done": True, "read": ["README.md"]}


def test_what_either_setting_keeps_from_the_proxy_stays_reachable():
    env = seek.around_proxy({"NO_PROXY": "127.0.0.1,localhost", "no_proxy": "localhost, model.example", "KEEP": "1"})
    assert env["NO_PROXY"] == env["no_proxy"] == "127.0.0.1,localhost,model.example" and env["KEEP"] == "1"
    assert seek.around_proxy({})["NO_PROXY"] == "127.0.0.1,localhost"
