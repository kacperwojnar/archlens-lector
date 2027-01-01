"""Asks Lector real questions through a real browser and a real model, and writes down what a person would have seen.

    python evals/run.py                     the questions of evals/talks.py, each with what follows it
    python evals/run.py outbox-co dubel     only these
    python evals/run.py --chat              and the same question asked in a plain chat, to compare with
    python evals/run.py --learn             the lessons from the beginning, chapter by chapter
    python evals/run.py --judge             and marks: a second model reads both without knowing which is which
    python evals/run.py --marks             marks only, a few answers in one go: cheap, and it ends with an error below 7 of 10
    python evals/run.py --name d5 --marks x  the answers and marks land in evals/out/d5.json; --kept marks them again without asking

It costs what the questions cost: about 2 cents each, on the Claude account of whoever is signed in. EVAL_MOST (60) is the most
that is asked in one go. Everything is invented: no conversation of this computer is read. The answers land in evals/out/."""
from __future__ import annotations

import argparse
import base64
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "e2e")]
import conftest  # noqa: E402  the invented computer
import talks  # noqa: E402

OUT = HERE / "out"
KEEP = json.dumps({"lang": "pl", "sound": False, "before": False})  # no choice before a lesson: nobody is there to choose


class Real(conftest.Apps):
    """The invented computer, with other conversations on it and with the real model behind it."""

    def begin(self, command, env, url, log):
        home = os.environ.get("HOME") or os.environ.get("USERPROFILE", "")
        claude = shutil.which("claude") or sys.exit("Claude Code is not installed.")
        self.env = {**os.environ, **self.env, "EVAL_HOME": home, "EVAL_PROFILE": os.environ.get("USERPROFILE", home), "EVAL_CLAUDE": claude, "EVAL_COUNT": str(OUT / "asked"),
                    "LECTOR_CLAUDE": str(HERE / "real_claude.py"), "ARCHLENS_CLAUDE": str(HERE / "real_claude.py")}
        super().begin(command, env, url, log)


def computer(base: Path) -> Real:
    conftest.TALKS = [(f"eeeeeeee-0000-4000-8000-{n:012d}", project, n + 0.1, turns) for n, (project, turns) in enumerate(talks.TALKS.values())]
    return Real(base)


class Page:
    """Lector in a browser of its own, with one conversation open."""

    def __init__(self, url: str, talk: str, wide=1440, high=1600, scale=1, **cfg):
        from playwright.sync_api import sync_playwright
        self.play = sync_playwright().start()
        self.browser = self.play.chromium.launch(executable_path=os.environ.get("E2E_CHROMIUM") or None)
        self.context = self.browser.new_context(viewport={"width": wide, "height": high}, device_scale_factor=scale, locale="pl-PL", reduced_motion="reduce")
        self.context.route(lambda u: "127.0.0.1" not in u and not u.startswith("file:"), lambda r: r.abort())
        self.context.route("**/api/settings*", lambda r: r.abort())
        self.context.add_init_script("localStorage.getItem('lector.v1.cfg') || localStorage.setItem('lector.v1.cfg', %s)" % json.dumps(json.dumps({**json.loads(KEEP), **cfg})))
        self.context.set_default_timeout(15000)
        self.page = self.context.new_page()
        self.open, self.last, self.said, self.errors = 0, time.time(), [], []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)[:300]))
        self.page.on("request", self.begun)
        self.page.on("requestfinished", self.done)
        self.page.on("requestfailed", self.done)
        self.page.goto(url)
        if talk:
            self.page.locator("#tkList .tk-row").filter(has_text=talks.TALKS[talk][1][0][0][:40]).first.click()
            self.page.wait_for_function("q => { const a = [...document.querySelectorAll('#tkTurns .tk-a')].pop(); return a && document.querySelector('#tkTurns').textContent.includes(q) }", arg=talks.TALKS[talk][1][-1][0][:30])  # a long one shows its end first

    def begun(self, r):
        if r.url.endswith(("/api/generate", "/api/shot")):
            self.open += 1
            self.said.append({"tier": json.loads(r.post_data).get("tier"), "prompt": json.loads(r.post_data)["prompt"]})

    def done(self, r):
        if r.url.endswith(("/api/generate", "/api/shot")):
            self.open -= 1
            self.last = time.time()

    def settle(self, before, most=100):
        """Until the model has said all it was asked for. before: how often it had been asked until now."""
        begun = time.time()
        while time.time() - begun < most:
            self.page.wait_for_timeout(150)
            if len(self.said) > before and not self.open and time.time() - self.last > 1.2:
                return round(self.last - begun, 1)
        return None

    def close(self):
        self.browser.close()
        self.play.stop()


def marked(page, words):
    """Marks words in the last answer that holds them, as a hand does."""
    page.evaluate("""w => { const it = document.createTreeWalker(document.querySelector('#tkTurns .tk-a:last-of-type') || document.querySelector('#tkTurns'), 4); let x; while (x = it.nextNode()) { const i = x.data.indexOf(w); if (i >= 0) { const r = document.createRange(); r.setStart(x, i); r.setEnd(x, i + w.length); getSelection().removeAllRanges(); getSelection().addRange(r); return; } } throw new Error('not there: ' + w); }""", words)


def lesson(p, case, name):
    """A lesson from the beginning, opened where a person would: below the last message, at words that are marked, or for a topic that is typed."""
    page = p.page
    if case.get("topic"):
        page.locator("#tkNew, #newB").first.click() if page.locator("#nwIn").is_hidden() else None
        page.locator("#nwIn").fill(case["topic"])
        page.locator("#nwLesson").click()
    elif case.get("mark"):
        marked(page, case["mark"])
        page.locator("#tkPopLearn").click()
    else:
        page.locator("#tkTurns .tk-a").last.locator("[data-learn]").click()
    begun = time.time()
    page.locator("#woStage .dk-toc button").first.wait_for(timeout=60000)
    first = round(time.time() - begun, 1)
    page.locator("#woStage .dk-toc .gen").wait_for(state="detached", timeout=100000)
    seconds, said, k = round(time.time() - begun, 1), [page.locator("#woStage").inner_text()], 0
    page.locator("#woStage").screenshot(path=str(OUT / f"{name}-0.png"))
    while page.locator("#woNextB").is_enabled() and k < 12:
        page.locator("#woNextB").click()
        k += 1
        page.wait_for_timeout(250)
        until = time.time() + 45
        while page.locator("#woStage .dk-pic.busy").count() and time.time() < until:
            page.wait_for_timeout(300)
        page.evaluate("""() => { const l = document.querySelector('#woStage .wo-sc'), st = document.querySelector('#woStage'); st.style.cssText += ';flex:none;height:' + Math.max(500, l.scrollHeight + 4) + 'px'; }""")
        page.locator("#woStage").screenshot(path=str(OUT / f"{name}-{k}.png"))
        page.evaluate("() => { const st = document.querySelector('#woStage'); st.style.flex = st.style.height = ''; }")
        said.append(page.locator("#woStage").inner_text())
    return first, seconds, "\n\n----\n\n".join(said)


def told(p, case, name):
    """The other ways of telling: cards, thing by thing, an imagined place. Opened from a short question, looked at page by page."""
    page = p.page
    page.locator("#tkQ").fill(case["q"])
    begun = time.time()
    page.locator("#tkQ").press("Enter")
    if case["way"] == "cards":
        page.locator("#tkTurns .sx-wide").click(timeout=40000)
    page.locator("#woStage .wo-sc").first.wait_for(timeout=60000)
    p.settle(0)
    seconds, said, k = round(time.time() - begun, 1), [], 0
    page.wait_for_timeout(900)
    while k < 11:
        until = time.time() + 40
        while page.locator("#woStage .wd-alt:disabled").count() and time.time() < until:
            page.wait_for_timeout(300)
        if page.locator("#woStage .wo-veil:not([disabled])").count():  # the riddle: its answer is a part of the story
            page.locator("#woNextB").click()
            page.wait_for_timeout(1500)
        page.locator("#woStage").screenshot(path=str(OUT / f"{name}-{k}.png"))
        said.append(page.locator("#woStage").inner_text())
        if not page.locator("#woNextB").is_enabled():
            break
        page.locator("#woNextB").click()
        k += 1
        page.wait_for_timeout(1100)
    return seconds, "\n\n----\n\n".join(said)


def mapped(url, case):
    """A question beside the map of the invented shop: a type that is picked, the whole change, or a drawing on the map."""
    p = Page(url, "", high=1000)
    page, got, before = p.page, [], 0
    try:
        page.wait_for_function("document.querySelector('#world').textContent.includes('PaymentGateway')")
        begun = time.time()
        if case.get("pick"):
            page.evaluate("n => Archlens.select([...Archlens.model.types].find(t => t.name === n).id)", case["pick"])
        say = page.locator("#say")
        if case.get("draw"):
            page.locator("#askQ").fill(case["q"])
            page.locator("#askDraw").click()
            page.wait_for_timeout(2500)
            read = []
            page.wait_for_function("document.body.classList.contains('boarded') && !document.querySelector('.board.draft, #board.draft')", timeout=95000)
            page.wait_for_timeout(2500)
            text = page.locator("#board, .board").first.inner_text()
            for _ in range(8):  # the drawing is told step by step, and all of it is the answer
                on = page.locator("#board .bs-next, .board .bs-next").first
                if not on.count() or not on.is_enabled():
                    break
                on.click()
                page.wait_for_timeout(700)
                step = page.locator("#board .bs, .board .bs").first
                text += "\n\n----\n\n" + (step if step.count() else page.locator("#board, .board").first).inner_text()
        else:
            (page.locator("#inspector").get_by_role("button", name="Wytłumacz", exact=True).first if case.get("pick") else page.locator("#askSend")).click()
            p.settle(before)
            read = []
            if case["q"]:
                before = len(p.said)
                read = [("(they pressed: explain)", say.inner_text())]
                say.locator("textarea").fill(case["q"])
                say.locator("textarea").press("Enter")
                p.settle(before)
            text = say.inner_text()
        page.screenshot(path=str(OUT / f"{case['id']}.png"))
        got.append({"id": case["id"], "talk": "", "q": case["q"] or "(Wytłumacz: " + case.get("pick", "cała zmiana") + ")", "must": case["must"], "seconds": round(time.time() - begun, 1), "tier": "map", "text": text, "read": read})
    except Exception as exc:
        page.screenshot(path=str(OUT / f"{case['id']}.png"))
        got.append({"id": case["id"], "talk": "", "q": case["q"], "must": case["must"], "text": "", "error": f"{type(exc).__name__}: {exc}"[:900]})
    if p.errors:
        got[-1]["error"] = " | ".join(p.errors)
    p.close()
    return got


# an answer as it stands on the screen, in words: the numbers of a list, its points, what is bold and what is code are seen there, so whoever gives marks sees them too
SEEN = r"""body => {
  const inline = e => [...e.childNodes].map(n => n.nodeType === 3 ? n.data : /^(B|STRONG)$/.test(n.nodeName) ? `**${inline(n)}**` : n.nodeName === 'CODE' ? '`' + n.textContent + '`' : /^(OL|UL|PRE)$/.test(n.nodeName) ? '\n' + block(n, '   ') : n.nodeName === 'svg' ? '' : inline(n)).join('');
  const block = (e, pad = '') => e.nodeName === 'PRE' ? '```\n' + e.textContent + '\n```' : /^(OL|UL)$/.test(e.nodeName) ? [...e.children].map((li, i) => pad + (e.nodeName === 'OL' ? (e.start || 1) + i + '. ' : '- ') + inline(li).trim()).join('\n')
    : e.nodeName === 'TABLE' ? [...e.rows].map(r => '| ' + [...r.cells].map(c => inline(c).trim()).join(' | ') + ' |').join('\n') : null;
  const out = [], walk = e => { for (const c of e.children) { if (c.hidden || !c.getClientRects().length || c.nodeName === 'BUTTON' || c.closest('svg, .sx-plate, .sx-pic')) continue; const b = block(c); if (b !== null) out.push(b); else if ([...c.childNodes].some(n => n.nodeType === 3 && n.data.trim()) || !c.children.length || /^(P|H\d)$/.test(c.nodeName)) out.push(inline(c).trim()); else walk(c); } };
  walk(body); return out.filter(Boolean).join('\n\n'); }"""


def one(job):
    """One question and what follows it. Gives back what stood on the screen."""
    url, case = job
    if case.get("map"):
        return mapped(url, case)
    p, got = Page(url, case["talk"], **({"tell": case["way"], "auto": False} if case.get("way") in ("world", "all") else {"auto": False})), []
    try:
        if case.get("way"):
            seconds, text = told(p, case, case["id"])
            got.append({"id": case["id"], "talk": case["talk"], "q": case["q"], "must": case["must"], "seconds": seconds, "tier": case["way"], "text": text, **({"error": " | ".join(p.errors)} if p.errors else {})})
            p.close()
            return got
        if case.get("learn"):
            first, seconds, text = lesson(p, case, case["id"])
            got.append({"id": case["id"], "learn": True, "talk": case["talk"], "q": "Naucz mnie tego od podstaw" + (": " + (case.get("topic") or case["mark"]) if case.get("topic") or case.get("mark") else ""), "must": case["must"], "first": first, "seconds": seconds, "tier": p.said[0]["tier"], "asked": len(p.said), "prompt": p.said[0]["prompt"], "text": text})
            if p.errors:
                got[-1]["error"] = " | ".join(p.errors)
            p.close()
            return got
        shot = p.page.locator("#tkTurns .sx").last
        for n, step in enumerate([case, *case.get("then", [])]):
            before = len(p.said)
            if step.get("press"):
                shot.locator(".sx-tabs").get_by_role("button", name=step["press"], exact=True).click()
                step = {"q": f"[przycisk: {step['press']}]", **step}
            elif n:
                shot.locator(".sx-ask textarea").fill(step["q"])
                shot.locator(".sx-ask textarea").press("Enter")
            elif step.get("mark"):
                marked(p.page, step["mark"])
                p.page.locator("#tkPopGo").click()
                step = {**step, "q": f"[zaznaczone słowa: {step['mark']}]"}
            elif step.get("whole"):
                p.page.locator("#tkWhole").click()
                step = {**step, "q": "[przycisk: Rozmowa w skrócie]"}
            elif step.get("topic"):
                p.page.keyboard.press("n")
                p.page.locator("#nwIn").fill(step["topic"])
                p.page.locator("#nwGo").click()
                step = {**step, "q": step["topic"]}
            elif step["q"]:
                p.page.locator("#tkQ").fill(step["q"])
                p.page.locator("#tkQ").press("Enter")
            else:
                p.page.locator("#tkTurns .tk-a").last.get_by_role("button", name="Wytłumacz to").click()
            seconds = p.settle(before)
            name = f"{case['id']}{'-' + str(n) if n else ''}"
            shot.locator(".sx-body").screenshot(path=str(OUT / f"{name}.png"))
            got.append({"id": name, "talk": case["talk"], "q": step["q"], "must": step["must"], "seconds": seconds, "tier": p.said[-1]["tier"], "asked": len(p.said) - before,
                        "prompt": p.said[-1]["prompt"], "text": shot.locator(".sx-body").evaluate(SEEN),
                        "note": p.page.evaluate("() => Object.fromEntries(Object.entries(JSON.parse(localStorage['lector.v1.talks'] || '[{}]')[0].note || {}).filter(([k, v]) => k !== 'key' && v.length))")})
    except Exception as exc:
        got.append({"id": case["id"], "talk": case["talk"], "q": case.get("q", ""), "must": case["must"], "text": "", "error": f"{type(exc).__name__}: {exc}"[:900]})
    if p.errors:
        got[-1]["error"] = " | ".join(p.errors)
    p.close()
    return got


def claude(prompt: str, model: str, effort: str = "low", picture: Path | None = None) -> str:
    said = [{"type": "text", "text": prompt}]
    if picture:
        said.insert(0, {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": base64.b64encode(picture.read_bytes()).decode()}})
    r = subprocess.run([shutil.which("claude"), "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--tools", "", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--effort", effort, "--model", model],
                       input=json.dumps({"type": "user", "message": {"role": "user", "content": said}}) + "\n", capture_output=True, text=True, encoding="utf-8", timeout=110, cwd=tempfile.gettempdir())
    last = json.loads(r.stdout.strip().splitlines()[-1])
    if last.get("is_error") or "result" not in last:
        raise RuntimeError(str(last)[:400])
    return last["result"]


def chat(row, model="sonnet"):
    """The same question where they would have asked it otherwise: below the conversation itself."""
    said = "\n\n".join(f"[{who}]\n{text}" for turn in (talks.TALKS[row["talk"]][1] if row["talk"] else []) for who, text in zip(("person", "agent"), turn))
    before = "".join(f"\n\n[person]\n{q}\n\n[agent]\n{a}" for q, a in row.get("before", []))
    return claude(f"You are a coding agent in a conversation with a person. Go on with it: answer the last message.\n\n{said}{before}\n\n[person]\n{row['q'] or 'Wytłumacz mi to.'}\n\n[agent]", model)


JUDGE = """Somebody works with a coding agent, is not an expert, and asked a question. Two answers to it follow. Judge them as that person, who reads each once and wants to go on with their work.

THE CONVERSATION
{talk}
{before}
THE QUESTION: {q}

WHAT AN ANSWER HAS TO GIVE THEM (each point counts, also in other words):
{must}

ANSWER 1 ({how1})
{a}

ANSWER 2 ({how2})
{b}

For each answer: "has": how many of the {n} points are really in it, understandably; "clear": 1 to 10, would this person now understand it and be able to say it in their own words; "wrong": anything false or misleading, else ""; "bad": the one thing that makes it worse than it could be (off the question, too dense, a riddle, a term not explained, padding, a drawing that says nothing or something else), at most 20 words, in Polish. Buttons, tabs and fields around an answer are the page and not the answer; the look of a page counts for nothing in itself, only how easily the answer is understood. Then "better": 1, 2 or 0 when they are equal.
Write only JSON on one line: {{"1":{{"has":0,"clear":0,"wrong":"","bad":""}},"2":{{"has":0,"clear":0,"wrong":"","bad":""}},"better":0}}"""


def judge(row, model="opus"):
    said = "\n\n".join(f"[{who}]\n{text}" for turn in (talks.TALKS[row["talk"]][1] if row["talk"] else []) for who, text in zip(("person", "agent"), turn))
    before = "".join(f"\n[then they asked] {q}\n[and read] {a}\n" for q, a in row.get("before", []))
    turned = random.Random(row["id"]).random() < .5  # nobody can learn on which side ours stands
    a, b = (row["chat"], row["text"]) if turned else (row["text"], row["chat"])
    seen, plain = "a lesson of several pages with pictures beside the text; here are the words of its pages" if row.get("learn") else "it is in the picture above, as the person sees it; here is its text", "plain text, in which **bold**, lists and code are shown as such"
    said = claude(JUDGE.format(how1=plain if turned else seen, how2=seen if turned else plain, talk=said, before=before, q=row["q"] or "(they pressed: explain this message)", must="\n".join("- " + m for m in row["must"]), n=len(row["must"]), a=a, b=b), model, picture=None if row.get("learn") else OUT / f"{row['id']}.png")
    v = json.loads(said[said.index("{"):said.rindex("}") + 1])
    ours, theirs = (v["2"], v["1"]) if turned else (v["1"], v["2"])
    return {"ours": ours, "chat": theirs, "better": 0 if not v["better"] else 1 if (v["better"] == 2) == turned else -1}


STRICT = """You are the strictest reader of an app that explains things to a person who works with a coding agent and is not an expert. Below are {n} questions with the answer the person got in the app (its words; buttons and pictures are not shown to you). Read each answer once, as that person would, in a hurry.

{all}

Give marks for each, from 1 to 10, and do not be kind; 7 is just good enough, 9 is as a very good teacher would say it, 5 means they learn more from the original text:
- "aim": it answers exactly what was asked, with the answer itself first, and not some neighbouring thing or the question before
- "right": it is true and agrees with the conversation; nothing invented, nothing important twisted
- "clear": this person understands it at the first reading: words they do not know are explained, sentences are whole, steps are not skipped, nothing is chopped into slogans, nothing is said twice
- "has": how many of the listed points are in it, understandably (a count, never more than there are)
- "fix": the ONE change that would help the most, concretely, quoting the words that fail; "" when nothing matters
Write only JSON on one line: {{"id":{{"aim":0,"right":0,"clear":0,"has":0,"fix":""}},...}} with the ids as given."""


def strictly(rows, model="opus"):
    """A few answers in one go. Text only: pictures are for a person to look at."""
    def shown(row):
        said = "\n\n".join(f"[{who}]\n{text}" for turn in (talks.TALKS[row["talk"]][1] if row["talk"] else []) for who, text in zip(("person", "agent"), turn))
        before = "".join(f"\n[then they asked] {q}\n[and read] {a[:900]}\n" for q, a in row.get("before", []))
        return f"=== id: {row['id']}\nTHE CONVERSATION BEFORE IT{' (their project is called ' + talks.TALKS[row['talk']][0] + ')' if row['talk'] else ''}\n{said or '(none: they typed a topic, or stand beside the map of a small shop in Python whose uncommitted change makes a second refund with the same number do nothing)'}{before}\nTHE QUESTION: {row['q'] or '(they pressed: explain this message)'}\nPOINTS\n" + "\n".join("- " + m for m in row["must"]) + f"\nTHE ANSWER THEY GOT\n{row['text']}"
    said = claude(STRICT.format(n=len(rows), all="\n\n\n".join(map(shown, rows))), model)
    return json.loads(said[said.index("{"):said.rindex("}") + 1])


def main():
    say = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    say.add_argument("only", nargs="*")
    say.add_argument("--chat", action="store_true")
    say.add_argument("--judge", action="store_true")
    say.add_argument("--marks", action="store_true")
    say.add_argument("--kept", action="store_true", help="give marks to the answers of the last run with this name, ask nothing again")
    say.add_argument("--learn", action="store_true")
    say.add_argument("--name", default="answers")
    say.add_argument("-j", type=int, default=4)
    o = say.parse_args()
    OUT.mkdir(exist_ok=True)
    (OUT / "asked").write_text("")
    cases = [c for c in talks.ASK + talks.LEARN if (c["id"] in o.only if o.only else bool(c.get("learn")) == o.learn)]
    if o.kept:
        rows = json.loads((OUT / f"{o.name}.json").read_text(encoding="utf-8"))
    else:
        apps = computer(Path(tempfile.mkdtemp(prefix="lector-eval-")))
        try:
            with ProcessPoolExecutor(o.j) as pool:
                rows = [row for rows in pool.map(one, [((apps.archlens if c.get("map") else apps.lector) + "/", c) for c in cases]) for row in rows]
        finally:
            apps.stop()
    for row in rows:
        head = row["id"].rsplit("-", 1)[0] if row["id"][-1:].isdigit() and row["id"] not in [c["id"] for c in talks.ASK] else ""
        row["before"] = row.get("read") or [(r["q"], r["text"]) for r in rows[:rows.index(row)] if head and (r["id"] == head or r["id"].startswith(head + "-"))]
    if o.chat or o.judge:
        kept = OUT / "chat.json"  # the plain chat is asked once for each question
        known = json.loads(kept.read_text(encoding="utf-8")) if kept.exists() else {}
        with ThreadPoolExecutor(o.j) as pool:
            for row, text in zip(rows, pool.map(lambda r: known.get(r["id"]) or chat(r), rows)):
                row["chat"] = known[row["id"]] = text
            kept.write_text(json.dumps(known, ensure_ascii=False, indent=1), encoding="utf-8")
            if o.judge:
                for row, marks in zip(rows, pool.map(lambda r: judge(r) if r["text"] else None, rows)):
                    row["marks"] = marks
    (OUT / f"{o.name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")  # what was paid for is kept, whatever comes after
    if o.marks:
        with_text, given = [r for r in rows if r["text"]], {}
        with ThreadPoolExecutor(o.j) as pool:
            for got in pool.map(strictly, [with_text[i:i + 5] for i in range(0, len(with_text), 5)]):
                given.update(got)
        for row in rows:
            row["given"] = given.get(row["id"]) or {"aim": 0, "right": 0, "clear": 0, "has": 0, "fix": row.get("error", "no answer")}
    (OUT / f"{o.name}.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
    for row in rows:
        m = row.get("marks")
        print(f"\n=== {row['id']} [{row.get('tier')}, {row.get('seconds')} s] {row['q'] or '(Wytłumacz to)'}\n{row['text'].strip()}" + (f"\n!! {row['error']}" if row.get("error") else "") + (f"\n(understood: {json.dumps(row['note'], ensure_ascii=False)})" if row.get("note") else ""))
        if m:
            print(f"--> facts {m['ours']['has']}/{len(row['must'])} (chat {m['chat']['has']}), clear {m['ours']['clear']} (chat {m['chat']['clear']}), {['equal', 'BETTER', 'WORSE'][m['better']]}. {m['ours']['wrong']} {m['ours']['bad']}")
    if o.marks:
        print("\nMARKS (aim, right, clear, points)")
        low = [r for r in rows if min(r["given"][k] for k in ("aim", "right", "clear")) < 7]
        for r in sorted(rows, key=lambda r: min(r["given"][k] for k in ("aim", "right", "clear"))):
            g = r["given"]
            print(f"{g['aim']:>3}{g['right']:>3}{g['clear']:>3}  {g['has']}/{len(r['must'])}  {r['id']}: {g['fix']}")
        print("mean " + ", ".join(f"{k} {sum(r['given'][k] for r in rows) / len(rows):.1f}" for k in ("aim", "right", "clear")) + f"; below 7: {len(low)} of {len(rows)}")
        if low:
            sys.exit(1)
    marked = [r["marks"] for r in rows if r.get("marks")]
    if marked:
        mean = lambda f: sum(map(f, marked)) / len(marked)  # noqa: E731
        print(f"\nTOGETHER {len(marked)}: clear {mean(lambda m: m['ours']['clear']):.1f} (chat {mean(lambda m: m['chat']['clear']):.1f}), better {sum(m['better'] == 1 for m in marked)}, equal {sum(m['better'] == 0 for m in marked)}, worse {sum(m['better'] == -1 for m in marked)}")


if __name__ == "__main__":
    main()
