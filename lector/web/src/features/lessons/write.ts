import { checkChangeSlide, cleanPlan, fromRef, lineJ, norm } from 'lector:slides'
import { brWay } from 'lector:texts'
import type { AskOptions } from '../../shared/api'
import { textsNow } from '../../shared/texts'
import { why } from '../../shared/texts/errors'
import { note } from '../../shared/ui/toast'
import { Shot } from '../../shared/engines'
import type { Board, Lesson, LessonNode, Plan } from '../../shared/lesson/types'
import { askAI } from './model'
import { arrived, ended } from './player'
import { changed, growing, open, play } from './state'
import { LESSONS } from './texts'

/* The slides of one branch, line by line as the model writes them. */
export interface Grow {
  stop: AbortSignal; asked?: string; look?: AskOptions['look']; src?: string
  /** the plan that they are written from, slide by slide */
  board?: Board | null
  /** the plan of the whole has come, and where a question belongs */
  plan?: (p: Plan) => void; placed?: (x: { parent: string; title?: unknown }) => void
  /** its first slide is there, although another branch is on the screen */
  enter?: () => void
}
/** Why the last one failed, for the page that stands in its place. */
export let lastError = ''
export const forgetError = (): void => { lastError = '' }
export const noteError = (e: unknown): void => { lastError = why(e) }

/** The slides about a conversation or a project may look things up in it: a question always, the first slides when they answer one. */
export function eyesOf(t: Lesson, any = false): { look?: { source: string; id: string }; words: string } {
  const f = t.from, at = f?.at && (any || f.q) ? f.at : null
  return at ? { look: at, words: `\n${Shot.looks}` } : { words: '' }
}

const S = (x: unknown) => (typeof x === 'string' ? x.trim() : '')
export async function grow(t: Lesson, node: LessonNode, prompt: string, o: Grow): Promise<boolean> {
  const began = Date.now(), first = node.slides.length
  let seen = 0, nth = 0, entered = false
  growing.add(node)
  const wait = (on: string, n: string | number = 0) => {
    if (on === 'think' && /^(search|look)$/.test(node.wait?.on ?? '')) return // what is looked up stays on the screen until it writes
    node.wait = { on, n, at: began }
    changed()
  }
  wait('start')
  const take = (text: string, whole: boolean) => {
    const lines = text.split('\n'), end = whole ? lines.length : lines.length - 1
    for (; seen < end; seen++) {
      const raw = lineJ(lines[seen])
      if (!raw) continue
      if (o.placed && typeof raw.parent === 'string' && raw.say === undefined) { o.placed(raw as { parent: string }); changed(); continue }
      if (raw.say === undefined && raw.points === undefined) {
        if (raw.ways && typeof raw.ways === 'object') { node.ways = brWay(raw.ways); continue }
        if (raw.plan && typeof raw.plan === 'object') { t.plan = cleanPlan(raw.plan); o.plan?.(t.plan); changed(); continue }
        if (S(raw.branch)) {
          node.title = S(raw.branch).replace(/[?.]+$/, '').slice(0, 60)
          node.named = 1
          if (typeof raw.kick === 'string') node.kick = raw.kick.trim().slice(0, 200)
          changed()
          continue
        }
      }
      const s = norm(raw, o.board?.slides[nth++])
      if (!s) continue
      if (s.ref && !s.code0) fromRef(s, t.source)
      checkChangeSlide(s, node.slides.at(-1), t.source)
      node.slides.push(s)
      if (open() !== t) continue
      if (node.slides.length === 1 && o.enter && t.at !== node.id && !entered) { entered = true; o.enter() } else arrived(node)
    }
  }
  let ok = false
  try {
    const text = await askAI(t, prompt, {
      signal: o.stop, asked: o.asked, look: o.look, src: o.src, onWait: (w) => wait(w.on, w.on === 'search' || w.on === 'look' ? w.q : w.turn),
      onText(so) { if (o.stop.aborted) return; take(so, false); if (!node.slides.length) wait('write', so.length) },
    })
    if (!o.stop.aborted) { take(text, true); ok = node.slides.length > first }
  } catch (e) { if (!o.stop.aborted) { noteError(e); note(lastError) } }
  growing.delete(node)
  delete node.wait
  changed()
  const { waiting, playing, slide } = play.get(), n = node.slides.length
  if (open() === t && t.at === node.id && waiting && playing && n && slide + 1 >= n) { changed({ waiting: false }); void ended() }
  return ok
}
export const badFormat = (): string => lastError || textsNow(LESSONS).badFormat
