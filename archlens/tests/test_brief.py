"""What a model is told about a whole project when somebody asks how it works, without picking a place."""
from archlens.shared import brief as made
from archlens.shared.brief import brief

from .conftest import run_git, write


def shop(tmp_path):
    root = tmp_path / "shop"
    root.mkdir()
    run_git(root, "init", "-q")
    write(root, "README.md", "# Shop\n\nPeople order bread and pick it up in the morning.\n")
    write(root, "requirements.txt", "fastapi==0.110\nredis\n")
    write(root, "api/main.py", """\"\"\"Takes the orders.\"\"\"
from fastapi import FastAPI
from api.store import save
app = FastAPI()


@app.post("/orders")
def order(item):
    return save(item)
""")
    write(root, "api/store.py", '"""Keeps the orders in Redis."""\nimport redis\n\n\ndef save(item):\n    return item\n')
    write(root, "web/panel.ts", "// The screen in the shop\nfetch('/orders')\n")
    write(root, ".env", "PASSWORD=never-tell\n")
    write(root, "tests/test_main.py", "def test_nothing(): pass\n")
    return root


def test_it_says_what_the_project_is_for_what_it_stands_on_and_how_the_parts_hang_together(tmp_path):
    told = brief(str(shop(tmp_path)))
    for part in ("bread", "fastapi", "redis", "Takes the orders", "The screen in the shop", "/orders"):
        assert part.lower() in told.lower(), part
    assert "never-tell" not in told


def test_it_keeps_to_its_room(tmp_path):
    root = shop(tmp_path)
    for n in range(80):
        write(root, f"api/part{n}.py", f'"""Part number {n} of the shop."""\n' + "x = 1\n" * 400)
    made._made.clear()
    assert len(brief(str(root), 7_000)) <= 7_400


def test_a_folder_without_git_and_an_empty_one_do_not_break_it(tmp_path):
    (tmp_path / "plain").mkdir()
    write(tmp_path / "plain", "main.go", "package main\n\nfunc main() {}\n")
    (tmp_path / "empty").mkdir()
    assert "main.go" in brief(str(tmp_path / "plain")) and isinstance(brief(str(tmp_path / "empty")), str)
