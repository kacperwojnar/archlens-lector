import { cardDue, fsrs, gamesOn } from 'lector:slides'
import { keep } from '../../shared/settings/storage'
import { settings } from '../../shared/settings/settings'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { holdVoice, hush, narrate } from '../../shared/voice'
import type { Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { ask, checkOf, dropQuestion, explainBack, question } from './coach'
import { saveLesson } from './keep'
import { changed, growing, nodeNow, open, play } from './state'
import { LESSONS } from './texts'

/* The slides go by themselves: the narrator reads, the drawing follows, the questions come between them, and at the end of a branch it goes back to where it grew from. */
let turn = 0 // whoever has an older number than this has been overtaken
let back: { at: string; slide: number }[] = []
let resume: number | null = null, watched = false, atEnd = false
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const now = play.get
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function overtake(): number { hush(); return ++turn }
/** What is said stands still while somebody asks something. */
export function hold(): void {
  if (!now().playing) return
  if (now().phase === 'speak') { holdVoice(true); changed({ playing: false, paused: true }) } else changed({ playing: false })
}
export function saveIfWhole(t: Lesson): void { if (!growing.has(t.nodes[t.rootId])) saveLesson(t) }

export function show(slide: number, more: Partial<ReturnType<typeof now>> = {}): void {
  changed({ slide, line: -1, from: 0, lit: false, message: null, head: '', veil: '', torn: '', ...more })
}
export function stand(t: Lesson): void {
  overtake()
  dropQuestion()
  t.at = t.rootId
  back = []
  resume = null
  watched = atEnd = false
  show(0, { lesson: t, playing: false, paused: false, phase: 'idle', waiting: false, map: false, plan: false })
}
/** Where somebody stopped the last time. */
export function goOnFrom(slide: number, line: number): void { resume = line; show(slide) }

async function read(s: Slide, from: number, mine: number): Promise<void> {
  const t = open()!, n = nodeNow()!, last = s.lines.length - 1, lines = s.lines.map((l) => l.t), said = (i: number) => { if (mine === turn) changed({ line: i, lit: true }) }
  const riddle = s.aha && from < last ? (n.id === t.rootId ? t.plan?.puzzle : n.kind === 'question' && n.label) || '' : '', limit = () => note(textsNow(LESSONS).voiceLimit)
  changed({ from })
  if (!riddle) { await narrate(lines, from, t.lang, said, limit); return }
  changed({ veil: riddle })
  await narrate(lines.slice(0, last), from, t.lang, said, limit)
  for (let i = 0; (i < 10 || now().paused) && mine === turn; i++) await pause(90)
  if (mine !== turn) return
  unveil()
  await pause(calm() ? 0 : 480)
  while (now().paused && mine === turn) await pause(90)
  if (mine === turn) await narrate(lines, last, t.lang, said, limit)
}
export function unveil(): void { const { veil } = now(); if (veil) changed({ veil: '', torn: veil }) }

export async function playFrom(slide: number, line = 0): Promise<void> {
  const mine = ++turn, t = open()
  atEnd = watched = false
  resume = null
  dropQuestion()
  hush()
  show(slide, { paused: false, phase: 'idle' })
  if (!t) return
  const node = t.nodes[t.at], s = node.slides[slide] as Slide | undefined
  if (!t.sample) keep('place', { id: t.id, title: t.topic, slide, line, known: t.plan?.does ?? '', at: Date.now() })
  if (!now().playing || !s) return
  try {
    if (line === 0 && !(await before(s, node, slide)) || mine !== turn) return
    changed({ phase: 'speak' })
    await read(s, line, mine)
    if (mine !== turn) return
    changed({ lit: false })
    if (wantsCheck(slide, node, s) && !(await ask(checkOf(s, node, t), mine, () => turn))) return
  } catch (e) {
    if (mine === turn) silenced(e)
    return
  }
  watched = true
  changed({ phase: 'gap' })
  await pause(700)
  if (mine !== turn) return
  changed({ phase: 'idle' })
  if (!now().playing) return
  if (slide + 1 < node.slides.length) {
    if (settings.get().auto === false) changed({ playing: false }); else void playFrom(slide + 1)
  } else if (growing.has(node)) changed({ waiting: true })
  else await ended(mine)
}
function silenced(e: unknown): void {
  const t = textsNow(LESSONS), code = (e as { code?: string } | null)?.code
  changed({ playing: false, paused: false, phase: 'idle' })
  if (code === 'rate_limited') { resume = Math.max(0, now().line); note(t.voiceOut) } else if (code === 'not-allowed') note(t.voiceClick)
  else if (code === 'not_granted') note(t.voiceOff)
}
/** The questions before a slide; false when somebody has gone away from them. */
async function before(s: Slide, node: LessonNode, slide: number): Promise<boolean> {
  const mine = turn, t = open()!
  if (!gamesOn()) return true
  if (slide === 0 && s.pre && !node.guess) {
    changed({ phase: 'coach' })
    const r = await question({ mode: 'guess', q: s.pre, tree: t })
    if (mine !== turn || r.action === 'cancel') return false
    node.guess = r.answer || '-'
  }
  if (s.bet && !s.betDone) {
    changed({ phase: 'coach' })
    const r = await question({ mode: 'bet', q: s.bet.q, options: s.bet.options, right: s.bet.answer, why: s.bet.why, a: s.bet.options[s.bet.answer], tree: t })
    if (mine !== turn || r.action === 'cancel') return false
    s.betDone = Date.now()
    /* a confident miss is the best moment to learn: its question comes back soon */
    if (r.missed && s.check) s.srs = fsrs(s.srs, 1, Date.now())
    saveIfWhole(t)
  }
  return true
}
/* every few slides, and never twice at the end of a branch */
function wantsCheck(slide: number, node: LessonNode, s: Slide): boolean {
  if (!gamesOn() || !s.check || s.bet) return false
  if (slide === node.slides.length - 1 && !growing.has(node)) return !!node.explained
  return (slide + 1) % 3 === 0
}
export { cardDue }

/** The end of a branch: it is told back, and the slides go on where the branch had grown from. */
export async function ended(mine = turn): Promise<void> {
  const t = open(), node = nodeNow()
  if (!t || !node) return
  if (now().playing && gamesOn() && !node.explained && node.slides.length) {
    changed({ phase: 'coach' })
    if (!(await explainBack(node, t)) || mine !== turn) return
    node.explained = Date.now()
    saveIfWhole(t)
    changed({ phase: 'idle' })
  }
  const was = t.at
  for (let b = back.pop(); b; b = back.pop()) {
    if (!t.nodes[b.at]) continue
    t.at = b.at
    note(textsNow(LESSONS).backTo(t.nodes[b.at].title))
    if (b.slide + 1 < t.slides.length) { void playFrom(b.slide + 1); return }
    changed({ slide: b.slide })
  }
  atEnd = true
  if (t.at !== was) { show(Math.min(now().slide, t.slides.length - 1), { playing: false }); watched = true } else changed({ playing: false })
}

export function toggle(): void {
  const t = open(), { playing, paused, phase, slide } = now(), node = nodeNow()
  if (!t || !node || phase === 'coach' && playing) return
  if (playing) { hold(); return }
  changed({ playing: true })
  if (paused && phase === 'speak') { holdVoice(false); changed({ paused: false }) } else if (resume != null) void playFrom(slide, resume)
  else if (atEnd) void playFrom(0)
  else if (!watched) void playFrom(slide)
  else if (slide + 1 < node.slides.length) void playFrom(slide + 1)
  else if (growing.has(node)) changed({ waiting: true })
  else void ended()
}
/** A click on a bullet, a sentence or a part of the drawing: the narrator goes on from there. */
export function startAt(line: number): void {
  const { slide, asking } = now()
  if (asking || !nodeNow()?.slides[slide]) return
  changed({ playing: true, paused: false })
  void playFrom(slide, line)
}
export const startPart = (part: number): void => startAt(Math.max(0, nodeNow()?.slides[now().slide]?.lines.findIndex((l) => l.s === part) ?? 0))
export function step(by: 1 | -1): void {
  const { slide } = now(), n = nodeNow()?.slides.length ?? 0
  if (by > 0 ? slide + 1 < n : n > 0) void playFrom(Math.max(0, slide + by))
}

/** From the plan of the slides to one of them: where somebody stood, or the first when none was shown yet. */
export function leavePlan(slide = now().waiting ? 0 : now().slide): void {
  changed({ plan: false, waiting: false })
  void playFrom(slide)
}
/** One more slide of a branch is there. */
export function arrived(node: LessonNode): void {
  const { slide, playing, waiting } = now(), n = node.slides.length
  if (nodeNow() !== node) { changed(); return }
  const next = n === 1 ? 0 : waiting && playing && slide + 1 < n ? slide + 1 : -1
  if (next < 0 || now().plan) { changed(); return } // whoever reads the plan is not taken away from it
  changed({ waiting: false })
  void playFrom(next)
}
export function enter(node: LessonNode): void {
  const t = open()!
  back.push({ at: t.at, slide: now().slide })
  t.at = node.id
  changed({ playing: true })
  void playFrom(0)
}
/** The way into a branch is taken back, because nothing came of it. */
export function leave(node: LessonNode, at: string, slide: number): void {
  const t = open()
  if (!t || t.at !== node.id && t.at !== at) { changed(); return }
  t.at = at
  if (back.at(-1)?.at === at) back.pop()
  show(Math.min(slide, t.slides.length - 1), { playing: false })
}
export function openNode(id: string, slide = 0): void {
  const t = open()
  if (!t?.nodes[id]) return
  back = []
  t.at = id
  const n = t.slides.length, writing = growing.has(t.nodes[id])
  changed({ map: false, plan: false, waiting: !n && writing })
  void playFrom(n ? Math.min(Math.max(0, slide), n - 1) : 0)
}
export function goUp(): void { const n = nodeNow(); if (n?.parent != null) openNode(n.parent, Math.max(0, n.from)) }
