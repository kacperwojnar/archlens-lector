"""Slides from everything: how a big text is cut into parts, how many slides there are, and what becomes of what does not fit (lector/deck/slides.js)."""
import json

from test_press import in_node

PAGE = "const cfg = { lang: 'pl', tell: '' }, short = (t, n) => String(t || '').slice(0, n), tkTell = t => `#${t.n + 1} AGENT\\n${t.text}`;\n"


def run(script):
    return in_node(PAGE + script)


def test_every_message_is_read_by_somebody_and_a_long_one_is_cut_not_shortened():
    counts, joined, most, one = run("""
      const ts = Array.from({ length: 200 }, (_, n) => ({ n, text: (n === 70 ? 'x'.repeat(60000) + 'KONIEC' : 'słowo '.repeat(60)) })), says = slSays(ts), parts = slParts(says), huge = slParts(slSays(Array.from({ length: 90 }, (_, n) => ({ n, text: 'y'.repeat(20000) }))));
      const all = parts.map(p => p.text.join('\\n')).join('\\n');
      console.log(JSON.stringify([[parts.length, parts[0].from, parts[parts.length - 1].to], [all.includes('KONIEC'), all.split('x').length - 1, all.includes('#71 (goes on)')], huge.length, slParts(slSays([{ n: 0, text: 'krótko' }])).length]));""")
    assert counts[0] > 2 and counts[1:] == [1, 200]
    assert joined == [True, 60000, True]
    assert most <= 11 and one == 1  # a very long talk gets bigger parts, not more of them


def test_as_many_slides_as_there_is_to_say():
    got = run("""const o = (n, turns, told = '') => slCount({ says: [{ n: 1, text: 'a'.repeat(n) }], told, turns });
      console.log(JSON.stringify([o(300, 1), o(2000, 1), o(9000, 1), o(3000, 4), o(9000, 18), o(9000, 50), o(90000, 200)]));""")
    assert got == [4, 6, 8, 6, 8, 10, 12]


def test_the_numbers_of_the_messages_survive_whatever_the_model_writes():
    got = run("console.log(JSON.stringify([slNums([3, '7', '#12']), slNums('4, 5'), slNums(9), slNums(null), slNums([0, -2, 1e9]), slLeft([{ t: ' Kopia ', n: '#8' }, { t: '' }, 'x', { t: 'Bez numeru' }])]));")
    assert got == [[3, 7, 12], [4, 5], [9], [], [2], [{"t": "Kopia", "n": [8]}, {"t": "Bez numeru", "n": []}]]


def test_who_asks_for_slides_gets_them_about_the_right_thing():
    yes = {"pokaż mi to jako slajdy": "", "zrób z tego prezentację": "", "zrób slajdy o kolejce maili": "kolejce maili", "Make slides about the refund key": "the refund key"}
    no = ["dlaczego slajd 3 się nie renderuje?", "Co robi SlideService?", "gdzie jest klucz?"]
    got = run(f"console.log(JSON.stringify([{json.dumps(list(yes))}.map(q => [slAsks(q), slSubject(q)]), {json.dumps(no)}.map(slAsks)]));")
    assert got == [[[True, s] for s in yes.values()], [False] * 3]


def test_both_languages_say_the_same():
    a, b = run("console.log(JSON.stringify([Object.keys(SLW.pl), Object.keys(SLW.en)]));")
    assert sorted(a) == sorted(b)
