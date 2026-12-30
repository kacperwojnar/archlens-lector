import { mdSlideText, SLMAKE } from 'lector:slides'
import { mdGuess, type Aimed } from 'lector:texts'
import { spent } from '../../shared/api/usage'
import { closeBubble, openBubble, askQuick, bubble, type Spot } from '../../shared/bubble/quick'
import { BUBBLE } from '../../shared/bubble/texts'
import { speakInto } from '../../shared/dictation'
import { Aim } from '../../shared/engines'
import type { Lesson, Slide } from '../../shared/lesson/types'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { hush, narrate } from '../../shared/voice'
import { hold, goOnFrom, startAt } from './player'
import { branch, mendSlide, mendSlides } from './make'
import { changed, growing, nodeNow, open, play } from './state'
import { LESSONS } from './texts'

/* Questions in the middle of the slides. Somebody wants an answer now and the show to go on, so it is answered over the field; slides grow from it when somebody asks for them, in
   words or with the button under the answer. */
function readOut(answer: string, t: Lesson): void {
  const { phase, line, slide } = play.get()
  if (phase === 'speak') { hush(); goOnFrom(slide, Math.max(0, line)); changed({ phase: 'idle', paused: false, playing: false }) } // the slide goes on from this sentence afterwards
  if (answer) narrate([answer], 0, t.lang, () => {}, () => {}).catch(() => { /* it stands in the bubble */ })
}
const counts = (t: Lesson): Spot['counts'] => (got, prompt) => { Object.assign(t, spent({ usage: t.usage ?? undefined, tokens: t.tokens }, got, prompt)) }
const code = (s: Slide) => s.code.slice(0, 1500)

/** At words that were marked on a slide, or at a name in its drawing. line: the sentence that is about them, to which the narrator can go back. */
export function atSlide(t: Lesson, s: Slide, line = -1): Spot {
  const words = textsNow(LESSONS), bubbles = textsNow(BUBBLE)
  return {
    key: [t.id, t.at, t.slides.indexOf(s)].join('|'), where: 'a lesson slide', lang: t.lang, counts: counts(t), told: (a) => readOut(a, t),
    around: () => `Lesson topic: ${t.topic}\nCurrent slide: ${s.title}: ${s.points.join('; ')}${s.code ? `\nCode on the slide:\n${code(s)}` : ''}\nNarration of the slide: ${s.lines.map((l) => l.t).join(' ').slice(0, 1500)}`,
    ...(s.lines[line] ? { tools: [{ title: bubbles.from, about: bubbles.fromD, run: () => startAt(line) }] } : {}),
    more: { last: words.onSlides, about: words.onSlidesAbout, run: (q, frag) => void (q ? branch('fragq', q, frag) : branch('zoom', frag)) },
  }
}
/** About anything in the lesson. */
function atLesson(t: Lesson, s: Slide, slide: number): Spot {
  const words = textsNow(LESSONS)
  return {
    ...atSlide(t, s), wide: true,
    around: () => `Lesson topic: ${t.topic}\nThe slides of this part, in order:\n${t.slides.map(mdSlideText).join('\n\n').slice(0, 9000)}\n\nOn the screen now: slide ${slide + 1}, "${s.title}"${s.code ? `, with this code:\n${code(s)}` : ''}`,
    more: { last: words.onSlides, about: words.onSlidesAbout, run: (q) => void branch('question', q) },
  }
}

/** What a typed line is meant for, when somebody has not said it themselves. */
export const aimed = createStore<Aimed | ''>('')
export const aimOf = (q: string, held: Aimed | ''): Aimed => held || mdGuess(q, true, 'sl')
/** true when the line was taken. */
export function send(typed: string, at: DOMRect): boolean {
  const q = typed.trim().slice(0, 600), t = open(), n = nodeNow(), { slide, asking } = play.get(), s = n?.slides[slide]
  if (!q || !t || !n || !s) return false
  const aim = aimOf(q, aimed.get())
  aimed.set('')
  if (aim !== 'ask') {
    if (asking || growing.has(n)) { note(textsNow(LESSONS).waitOther); return false }
    closeBubble()
    void (aim === 'piece' ? mendSlide(q) : mendSlides(q))
    return true
  }
  if (asking) return false
  if (SLMAKE.test(Aim.norm(q))) { closeBubble(); void branch('question', q); return true }
  hold()
  if (!bubble.get()?.spot.wide) openBubble(at, s.title, atLesson(t, s, slide), true)
  void askQuick(q)
  return true
}

/** V: a question about the line that is being read, said aloud. */
export function askAloud(field: HTMLInputElement | null): void {
  const t = open(), { slide, line } = play.get(), s = nodeNow()?.slides[slide], words = textsNow(LESSONS)
  if (!t || !s || !field) return
  hold()
  field.value = ''
  speakInto(field, { lang: t.lang, done: (q) => {
    const lit = [...document.querySelectorAll<HTMLElement>('#code .ln.on')], text = lit.length ? lit.map((x) => x.innerText.replace(/←.*$/, '').trim()).join('\n') : (s.lines[line] ?? s.lines[0]).t
    const said = document.getElementById('cap')?.children[line], at = lit[0] ?? (said?.getBoundingClientRect().width ? said : document.getElementById('st'))
    if (!at) return
    openBubble(at.getBoundingClientRect(), text, atSlide(t, s), true)
    void askQuick(q)
  } })
  note(words.listens)
}
