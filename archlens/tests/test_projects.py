"""Many projects behind one address: the list, the default one, and who may open the others."""
import http.client
import json
import os
import threading
from http.server import ThreadingHTTPServer

import pytest

from archlens import cli, projects, server
from archlens.server import App, make_handler

from .conftest import run_git, write


@pytest.fixture
def shelf(tmp_path):
    """Three repositories in one folder, and a folder that is none."""
    for name in ("shop", "billing", "atlas"):
        write(tmp_path / name, f"{name}.py", f"class {name.title()}:\n    pass\n")
        run_git(tmp_path / name, "init", "-q", "-b", "main")
    (tmp_path / "photos").mkdir()
    return tmp_path


@pytest.fixture
def site(shelf):
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(App(str(shelf / "shop"))))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    def ask(path, body=None, **headers):
        link = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=30)
        link.request("GET" if body is None else "POST", path, None if body is None else json.dumps(body), headers)
        got = link.getresponse()
        text = got.read().decode()
        link.close()
        return got.status, got.getheader("Location") or (json.loads(text) if "json" in (got.getheader("Content-Type") or "") else text)

    yield ask
    httpd.shutdown()
    httpd.server_close()


def at(folder):
    return f"/p/{projects.key_of(str(folder))}/"


def test_the_bare_address_leads_to_the_project_it_was_started_with(site, shelf):
    assert site("/") == (302, at(shelf / "shop"))
    assert site("/?embed=1#x")[1] == at(shelf / "shop") + "?embed=1"
    code, page = site(at(shelf / "shop"))
    assert code == 200 and 'id="project"' in page
    assert site("/api/info")[1]["name"] == site(at(shelf / "shop") + "api/info")[1]["name"] == "shop"
    assert site(at(shelf / "shop") + "app.css")[0] == 200


def test_another_project_opens_at_its_own_address(site, shelf):
    listed = site(at(shelf / "shop") + "api/projects")[1]
    assert [p["name"] for p in listed["projects"]] == ["shop"] and [p["name"] for p in listed["beside"]] == ["atlas", "billing"]
    code, got = site(at(shelf / "shop") + "api/projects", {"open": f'"{shelf / "billing"}"'})
    assert (code, f"/p/{got['key']}/") == (200, at(shelf / "billing"))
    model = site(at(shelf / "billing") + "api/model")[1]
    assert [t["name"] for t in model["types"]] == ["Billing"]
    assert [t["name"] for t in site(at(shelf / "shop") + "api/model")[1]["types"]] == ["Shop"]  # the first tab keeps its map
    assert [p["name"] for p in site(at(shelf / "billing") + "api/projects")[1]["projects"]] == ["billing", "shop"]


def test_the_default_project_opens_first_until_it_is_taken_back(site, shelf):
    site("/api/projects", {"open": str(shelf / "billing")})
    assert site(at(shelf / "billing") + "api/projects", {"default": True})[1]["isDefault"] is True
    assert site("/")[1] == at(shelf / "billing") and site("/api/info")[1]["name"] == "billing"
    assert site(at(shelf / "shop") + "api/projects")[1]["isDefault"] is False
    site(at(shelf / "shop") + "api/projects", {"default": False})  # another project cannot take it back
    assert site("/")[1] == at(shelf / "billing")
    site(at(shelf / "billing") + "api/projects", {"default": False})
    assert site("/")[1] == at(shelf / "shop")


def test_a_default_project_that_was_moved_does_not_stop_the_map(site, shelf):
    projects.set_default(str(shelf / "gone"))
    assert site("/")[1] == at(shelf / "shop")
    assert site(at(shelf / "gone"))[0] == 404


@pytest.mark.parametrize("folder", ["photos", "nowhere", ""])
def test_only_a_repository_can_be_opened(site, shelf, folder):
    code, got = site("/api/projects", {"open": str(shelf / folder) if folder else "shop"})
    assert code == 400 and got["error"].startswith("There is no ")
    assert projects.load()["projects"] == []


def test_another_allowed_name_sees_only_the_project_of_this_server(site, shelf, monkeypatch):
    monkeypatch.setenv("ARCHLENS_HOSTS", "maps.example")
    projects.opened(str(shelf / "billing"))
    projects.set_default(str(shelf / "billing"))
    strange = {"Host": "maps.example:7317"}
    assert site("/", **strange)[1] == at(shelf / "shop")
    assert site("/api/info", **strange)[1]["name"] == "shop"
    assert site(at(shelf / "billing") + "api/model", **strange)[0] == 404
    assert site("/api/projects", **strange)[0] == site("/api/projects", {"open": str(shelf / "atlas")}, **strange)[0] == 404
    assert site("/api/projects", {"open": str(shelf / "atlas")}, Origin="https://strange.example")[0] == 403


def test_the_list_keeps_the_last_ones_and_the_default(shelf, monkeypatch):
    monkeypatch.setattr(projects, "KEEP", 2)
    projects.opened(str(shelf / "atlas"))
    projects.set_default(str(shelf / "atlas"))
    for name in ("shop", "billing", "shop"):
        projects.opened(str(shelf / name))
    assert [os.path.basename(r) for r in projects.load()["projects"]] == ["shop", "billing", "atlas"]
    projects.path().write_text('{"default": 5, "projects": "x"', encoding="utf-8")
    assert projects.load() == {"default": "", "projects": []}


def test_projects_of_the_same_name_say_where_they_lie():
    a, b = os.path.join("x", "work", "shop"), os.path.join("x", "copy", "shop")
    assert [p["name"] for p in projects.named([a, b, os.path.join("x", "atlas")])] == ["atlas", "shop (copy)", "shop (work)"]


def test_serve_without_a_repository_opens_the_default_one(shelf, monkeypatch, capsys):
    class Still(ThreadingHTTPServer):
        def serve_forever(self, *a):
            raise KeyboardInterrupt

    monkeypatch.setattr(server, "ThreadingHTTPServer", Still)
    monkeypatch.chdir(shelf / "shop")

    def said(*args):
        assert cli.main(["serve", *args, "--port", "0", "--no-open"]) == 0
        return capsys.readouterr().out

    assert "archlens: shop (" in said()  # no default yet: the current folder
    assert "archlens: billing (" in said(str(shelf / "billing"), "--default")
    assert "archlens: billing (" in said()
    other = said(".")  # a folder that was asked for wins, and the default one stays
    assert "archlens: shop (" in other and at(shelf / "shop") in other and "default project is " + str(shelf / "billing") in other
