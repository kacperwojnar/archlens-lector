import { boardSlide, cleanPlan, lineJ, slLeft, slNums } from 'lector:slides'
import type { AskOptions } from '../../shared/api'
import { short } from '../../shared/words'
import type { Board, BoardSlide, Lesson, LessonNode, Piece, Plan, Slide } from '../../shared/lesson/types'
import { askAI } from './model'
import { changed } from './state'

/* Before a slide is written, a model settles the whole set: how many there are, what each makes clear, what stands on it and where (deck/board.js).
   The plan stands on the screen while it grows (stage/PlanView.tsx), and a remark about it settles it anew. */
export interface Direct {
  stop: AbortSignal; asked?: string; look?: AskOptions['look']; src?: string; plan?: (p: Plan) => void
  /** the slides that stay in front of the new ones */
  kept?: BoardSlide[]
}

/** A slide of before has fixed places: its title, its points and its drawing or code. */
const fixed = (s: Slide): Piece[] => [
  { id: 'a', tool: 'title', at: [0, 0, 7, 2] }, { id: 'b', tool: 'points', at: [0, 2, 7, 7] }, { id: 'c', tool: s.code ? 'code' : 'drawing', at: [7, 0, 5, 9] },
]
/** What the plan of slides is that are written already; what stands on them counts more than what was planned. */
export const plansOf = (slides: Slide[], board?: Board | null): BoardSlide[] => slides.filter((s) => !s.extra).map((s, i, own) => {
  const b = board?.slides.find((x) => x.title === s.title) ?? (own.length <= (board?.slides.length ?? 0) ? board?.slides[i] : undefined)
  return { s: b?.s || s.points[0] || '', title: s.title, why: b?.why ?? '',
    els: (s.els ?? fixed(s)).map((x) => ({ id: x.id, tool: x.tool, at: x.at, tone: x.tone, when: x.when, has: b?.els.find((y) => y.id === x.id)?.has ?? '' })) }
})

const S = (x: unknown, n: number) => (typeof x === 'string' ? short(x, n) : '')
/** null when there is no plan that can be read. Then the slides are planned while they are written, and nobody waits in vain. */
export async function direct(t: Lesson, node: LessonNode, prompt: string, o: Direct): Promise<Board | null> {
  const board: Board = { thread: '', look: '', slides: [] }, began = Date.now(), kept = o.kept ?? [], all = () => { node.board = { ...board, slides: [...kept, ...board.slides] } }
  let seen = 0
  all()
  node.wait = { on: 'plan', n: 0, at: began }
  changed()
  const take = (text: string, whole: boolean) => {
    const lines = text.split('\n'), end = whole ? lines.length : lines.length - 1
    for (; seen < end; seen++) {
      const raw = lineJ(lines[seen])
      if (!raw) continue
      const deck = raw.deck as Record<string, unknown> | undefined
      if (raw.plan && typeof raw.plan === 'object') { t.plan = cleanPlan(raw.plan); o.plan?.(t.plan) } else if (deck && typeof deck === 'object') Object.assign(board, { thread: S(deck.thread, 300), look: S(deck.look, 300) })
      else if (Array.isArray(raw.left)) t.left = slLeft(raw.left)
      else { const s = boardSlide(raw, slNums); if (s && board.slides.length < 24) board.slides.push(s) }
      all()
      changed()
    }
  }
  try {
    const text = await askAI(t, prompt, { signal: o.stop, asked: o.asked, look: o.look, src: o.src, kind: 'clear',
      onWait: (w) => { if (board.slides.length) return; node.wait = { on: /^(search|look|retry)$/.test(w.on) ? w.on : 'plan', n: w.q ?? w.turn ?? 0, at: began }; changed() },
      onText(so) { if (!o.stop.aborted) take(so, false) } })
    if (!o.stop.aborted) take(text, true)
  } catch { /* whoever writes the slides says what is wrong, when it still is */ }
  if (board.slides.length) return board
  node.board = null
  changed()
  return null
}
