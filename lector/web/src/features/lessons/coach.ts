import { gamesOn, gradePrompt, fsrs, LV } from 'lector:slides'
import { choose, settings } from '../../shared/settings/settings'
import { keep, kept } from '../../shared/settings/storage'
import { stopSpeaking } from '../../shared/dictation'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { hush, narrate } from '../../shared/voice'
import { langName } from '../../shared/words'
import type { Lesson, LessonNode, Slide } from '../../shared/lesson/types'
import { askAI } from './model'
import { COACH } from './coach-texts'

/* Questions between the slides, when somebody has switched them on: a guess before the answer, a bet on what happens, a check from memory, and telling it back. */
export type Mode = 'guess' | 'bet' | 'check' | 'explain' | 'review'
export interface Question {
  mode: Mode; q: string; a?: string; tree: Lesson; kind?: string
  options?: string[]; right?: number; why?: string
  /** what a good explanation covers, and who asks for it */
  key?: string; junior?: boolean
}
export type Verdict = 'correct' | 'partial' | 'wrong' | ''
export interface Reply { action: 'done' | 'skip' | 'cancel' | 'open'; answer?: string; rating?: number; /** they were sure, and wrong */ missed?: boolean }
export interface Asked extends Question { busy: boolean; result: { verdict: Verdict; says: string } | null; picked: number }
export const asked = createStore<Asked | null>(null)
let answer: ((r: Reply) => void) | null = null

const aloud = (text: string, t: Lesson) => { narrate([text], 0, t.lang, () => {}, () => {}).catch(() => { /* it stands on the screen */ }) }
export function question(q: Question): Promise<Reply> {
  if (answer) reply({ action: 'cancel' })
  asked.set({ ...q, busy: false, result: null, picked: -1 })
  aloud(q.q, q.tree)
  return new Promise((done) => { answer = done })
}
export function reply(r: Reply): void {
  const f = answer
  answer = null
  asked.set(null)
  stopSpeaking()
  f?.(r)
}
/** Somebody has gone on to another slide. Reviews have a page of their own and stay. */
export function dropQuestion(): void { if (asked.get() && asked.get()?.mode !== 'review') reply({ action: 'cancel' }) }

function told(verdict: Verdict, says: string): void {
  const it = asked.get()
  if (!it) return
  asked.set({ ...it, busy: false, result: { verdict, says } })
  if (says) aloud(says, it.tree)
}
export const showAnswer = (): void => { if (!asked.get()?.busy) told('', '') }
let sure = false
export function bet(i: number, how: string): void {
  const it = asked.get()
  if (!it || it.mode !== 'bet' || it.result) return
  const ok = i === it.right
  sure = !ok && how === 'sure'
  asked.set({ ...it, picked: i })
  told(ok ? 'correct' : 'wrong', it.why ?? '')
}
export const goOn = (answer: string): void => { const missed = sure; sure = false; reply({ action: 'done', answer, missed }) }

export async function check(text: string): Promise<void> {
  const it = asked.get(), said = text.trim()
  if (!it || it.busy) return
  if (it.mode === 'guess') { reply({ action: 'done', answer: said }); return }
  if (!said) return
  hush()
  asked.set({ ...it, busy: true })
  const same = () => asked.get()?.q === it.q && asked.get()?.busy
  try {
    const text = await askAI(it.tree, gradePrompt(it.mode, it, said, it.tree, langName(it.tree.lang)), { kind: 'ask' }), m = /\{[\s\S]*\}/.exec(text)
    if (!m) throw new Error('no verdict in the answer')
    const o = JSON.parse(m[0]) as { verdict?: string; feedback?: unknown }, verdict = (['correct', 'partial', 'wrong'].includes(o.verdict ?? '') ? o.verdict : 'partial') as Verdict
    if (same()) told(verdict, String(o.feedback ?? '').slice(0, 700))
    adapt(verdict)
  } catch (e) {
    if (!same()) return
    note(textsNow(COACH).notChecked(why(e)))
    told('', '')
  }
}
/* about 85% right answers is the sweet spot: the level moves up or down to stay near it */
function adapt(v: Verdict): void {
  if (!gamesOn() || !v) return
  const last = [...kept<number[]>('hist', []), v === 'correct' ? 1 : v === 'partial' ? 0.5 : 0].slice(-12), levels = Object.keys(LV), i = levels.indexOf(String(settings.get().level)), t = textsNow(COACH)
  const good = last.reduce((a, b) => a + b, 0) / last.length, to = last.length < 8 ? 0 : good >= 0.9 ? 1 : good <= 0.5 ? -1 : 0
  if (!to || !levels[i + to]) { keep('hist', last); return }
  choose('level', levels[i + to])
  keep('hist', [])
  note(to > 0 ? t.harder : t.easier)
}

export const checkOf = (s: Slide, node: LessonNode, tree: Lesson) => ({ s, node, tree })
/** Asks the question of a slide and writes down when it comes back; false when somebody has gone on. */
export async function ask({ s, tree }: ReturnType<typeof checkOf>, mine: number, now: () => number): Promise<boolean> {
  const r = await question({ mode: 'check', q: s.check!.q, a: s.check!.a, tree })
  if (mine !== now() || r.action === 'cancel') return false
  if (r.rating) { s.srs = fsrs(s.srs, r.rating, Date.now()); rated(tree) }
  return true
}
/** Set by the player: a lesson that is still being written is saved when it is whole. */
let rated: (t: Lesson) => void = () => {}
export const onRated = (f: (t: Lesson) => void): void => { rated = f }

export async function explainBack(node: LessonNode, tree: Lesson): Promise<boolean> {
  const t = textsNow(COACH), asks = node.id === tree.rootId ? tree.plan?.junior : ''
  const r = await question({
    mode: 'explain', tree, junior: true, kind: t.teach, q: asks ? t.juniorAsks(asks) : t.juniorWonders(node.title), key: node.slides.map((x) => `- ${x.title}: ${x.points.join('; ')}`).join('\n'),
  })
  return r.action !== 'cancel'
}
