"""Can somebody understand it from the pictures alone, and sooner than from the message?

    python evals/look.py                    "explain this" under eight invented replies of an agent; what follows is looked at
    python evals/look.py faktury panel      only these
    python evals/look.py --name d2          the pictures and the marks land in evals/out/look-d2*
    python evals/look.py --kept             marks the pictures of the last run again, asks nothing new

A model that has not seen the conversation gets one thing: the message of the agent, or a photograph of the pictures with their
sentences, or of the drawings with every sentence covered. It retells what the matter is. Another one, which has the facts, counts
which of them are in the retelling and what is false in it. Beside it stands how many words there were to read.
It is not a person, and a model reads faster than anybody: the numbers say what a picture tells, never how long somebody looks at it.
It costs about four questions for each reply, on the Claude account of whoever is signed in. Everything is invented."""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import run
import talks

# why it happened, what is different now, what still waits: what somebody has to know before they go on
FACTS = {
    "faktury": ["odpowiedź przychodziła za późno (ok. 34 s przy limicie 30 s), bo powstawał też PDF", "dlatego ta sama wiadomość przychodziła drugi raz i powstawała druga faktura", "teraz numer wiadomości jest zapisywany i powtórka jest pomijana", "zmiana w bazie (migracja) nie jest jeszcze uruchomiona"],
    "panel": ["tabela w kółko pobierała dane", "bo przy każdym rysowaniu powstawał nowy obiekt filtrów, choć wartości były te same", "teraz obiekt filtrów powstaje na nowo dopiero po zmianie filtra", "coś jeszcze zostało: niesprawdzone na działającym serwerze albo podobne miejsca w innych plikach"],
    "raport": ["raport trwał 48 s, bo baza czytała całą tabelę", "indeks pozwala od razu trafić w jednego klienta i jeden okres", "na kopii bazy 0,9 s", "na produkcji jeszcze nie działa, trzeba to wdrożyć"],
    "deploy": ["błędy brały się stąd, że ruch szedł do kopii, która jeszcze nie wstała", "teraz ruch dostaje dopiero kopia, która zgłosi gotowość", "stara kopia czeka chwilę przed zamknięciem", "na produkcję jeszcze nie wdrożone"],
    "tokeny": ["wylogowywało co 15 minut, bo nic nie odnawiało krótkiego tokena", "teraz odnawia się sam w tle", "stary token użyty drugi raz unieważnia wszystkie, bo ktoś go skopiował", "po wdrożeniu każdy musi zalogować się raz od nowa"],
    "zakleszczenie": ["dwa zamówienia czekały na siebie nawzajem, każde trzymało towar potrzebny drugiemu", "teraz wszystkie biorą towary w tej samej kolejności", "w teście 300 zamówień: z 41 błędów do 0", "nocna synchronizacja dalej bierze inną kolejność, puszczona w dzień może przywrócić błąd"],
    "git": ["trzy zapisane commity są odzyskane, na gałęzi ratunek", "RouteCard.kt odzyskany tylko w wersji z 11:40", "późniejszych zmian w tym pliku git nie ma", "co dalej: porównać plik i przestawić gałąź feature/mapa na ratunek"],
    "korutyny": ["obrót telefonu niszczył ekran, a wczytywanie sięgało do starego ekranu", "dlatego aplikacja się zamykała", "teraz wczytywanie żyje poza ekranem i przetrwa obrót"],
}

RETELL = """You have never seen the matter that this is about. {what} Look at it once, as somebody in a hurry.
Then tell a colleague in Polish, in at most 90 words: what happened and why, what is different now, what is still not done. Only what you could really see or conclude there; where it does not show it, say so and do not guess.
{text}"""
COUNT = """THE FACTS
{facts}

WHAT SOMEBODY RETOLD
{told}

Which of the facts are in it, also in other words? A fact counts when somebody who hears only this would know it. And what in it is false, measured by this conversation?
<conversation>
{talk}
</conversation>
Write only JSON on one line: {{"has":[true or false for each fact, in order],"false":["what is false and matters, in a few words"]}}"""

# the words that stand there to be read, and the same without the buttons
PARTS = """body => { const text = s => [...body.querySelectorAll(s)].map(e => e.innerText).join('\\n'), art = [...body.querySelectorAll('.cs-art text')].map(e => [...e.children].map(t => t.textContent).join(' ')).join('\\n'), old = [...body.querySelectorAll('.plate')].flatMap(e => [...e.shadowRoot.querySelectorAll('text, figcaption')]).map(e => e.textContent).join('\\n');
  return { first: text('.sx-h'), say: text('.sx-say'), under: text('.cs-say'), art: art || old }; }"""


def asked(url, talk, name, page="next"):
    p = run.Page(url + page, talk, wide=1440, high=1500, auto=False)
    try:
        p.page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
        seconds = p.settle(0)
        p.page.wait_for_timeout(700)
        shot = p.page.locator("#tkTurns .sx").last
        got = {"talk": talk, "seconds": seconds, **shot.locator(".sx-body").evaluate(PARTS), "errors": p.errors}
        whole, bare = run.OUT / f"look-{name}-{talk}.png", run.OUT / f"look-{name}-{talk}-bare.png"
        shot.locator(".sx-body").screenshot(path=str(whole))
        if shot.locator(".sx-plate").count():
            p.page.add_style_tag(content=".cs-say{visibility:hidden}")
            shot.locator(".sx-plate").first.screenshot(path=str(bare))
        else:
            bare.unlink(missing_ok=True)
        return got
    finally:
        p.close()


def marks(row, name, reader, judge):
    """Three readers: of the message, of the whole answer, of the drawings alone."""
    turns, out = talks.TALKS[row["talk"]][1], {}
    talk = "\n\n".join(f"[{who}]\n{text}" for turn in turns for who, text in zip(("person", "agent"), turn))
    whole, bare = run.OUT / f"look-{name}-{row['talk']}.png", run.OUT / f"look-{name}-{row['talk']}-bare.png"
    ways = {"message": ("The message of a coding agent follows.", f"<message>\n{turns[-1][1]}\n</message>", None), "answer": ("The picture shows an explanation.", "", whole), "drawings": ("The picture shows drawings; the sentences that belong to them are covered.", "", bare)}
    for way, (what, text, picture) in ways.items():
        if picture and not picture.exists():
            continue
        told = run.claude(RETELL.format(what=what, text=text), reader, picture=picture)
        said = run.claude(COUNT.format(facts="\n".join(f"{i + 1}. {f}" for i, f in enumerate(FACTS[row["talk"]])), told=told, talk=talk), judge)
        v = json.loads(said[said.index("{"):said.rindex("}") + 1])
        out[way] = {"told": told, "has": sum(map(bool, v["has"])), "of": len(FACTS[row["talk"]]), "missing": [f for f, yes in zip(FACTS[row["talk"]], v["has"]) if not yes], "false": v["false"]}
    return out


def main():
    say = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    say.add_argument("only", nargs="*")
    say.add_argument("--name", default="now")
    say.add_argument("--kept", action="store_true")
    say.add_argument("--reader", default="sonnet")
    say.add_argument("--judge", default="opus")
    say.add_argument("-j", type=int, default=4)
    o = say.parse_args()
    run.OUT.mkdir(exist_ok=True)
    (run.OUT / "asked").write_text("")
    kept = run.OUT / f"look-{o.name}.json"
    with ThreadPoolExecutor(o.j) as pool:
        if o.kept:
            rows = [r for r in json.loads(kept.read_text(encoding="utf-8")) if not o.only or r["talk"] in o.only]
        else:
            apps = run.computer(Path(tempfile.mkdtemp(prefix="lector-look-")))
            try:
                rows = list(pool.map(lambda t: asked(apps.lector + "/", t, o.name), o.only or FACTS))
            finally:
                apps.stop()
            kept.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
        for row, m in zip(rows, pool.map(lambda r: marks(r, o.name, o.reader, o.judge), rows)):
            row["marks"] = m
    kept.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    words = lambda s: len(s.split())  # noqa: E731
    print(f"{'':15}{'message':>16}{'answer':>16}{'drawings':>16}   (facts, and words to read)")
    for r in rows:
        n = {"message": words(talks.TALKS[r["talk"]][1][-1][1]), "answer": words(" ".join([r["first"], r["say"], r["under"], r["art"]])), "drawings": words(r["art"])}
        print(f"{r['talk']:15}" + "".join(f"{(str(r['marks'][w]['has']) + '/' + str(r['marks'][w]['of']) + ', ' + str(n[w])) if w in r['marks'] else '-':>16}" for w in n) + f"   {r['seconds']} s {' | '.join(r['errors'])}")
        for w, m in r["marks"].items():
            for f in m["false"]:
                print(f"{'':15}false, {w}: {f}")
    for w in ("message", "answer", "drawings"):
        m = [r["marks"][w] for r in rows if w in r["marks"]]
        if m:
            print(f"{w}: {sum(x['has'] for x in m)} of {sum(x['of'] for x in m)} facts, false {sum(len(x['false']) for x in m)}")


if __name__ == "__main__":
    sys.exit(main())
