import { br, brClean, brKnow, brRestAsk, brStepOf, md, type Aimed, type Turn } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { createStore } from '../../../shared/store'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import type { Session } from '../know'
import { askModel } from '../model'
import { CODE } from './ask'
import { during } from './begin'
import { explainCards, factsOf, looks, origin, stopFilling, typed, viewOfTree, want } from './make'
import { cardsOf, changed, depthOf, faceOf, isDeck, isLesson, jobsOf, keepNodes, making, openWorld, stopsOf } from './nodes'
import { here, speakOf } from './player'
import { CARDS } from './texts'
import { mendPlace, placeOf } from '../ways/piece'
import { explainAs } from '../ways/write'
import type { CardStop, DeckNode, Want } from './types'
import { keepVersion, snap } from './versions'
import { grown, nameMade, takeCards, takeLesson, type Writing } from './write'

/* An explanation that is not right yet: one card of it, all of it, or what is still to be read. */

/** What was chosen for the next words that are typed; '' leaves it to what they say. */
export const aimed = createStore<Aimed | ''>('')

const busy = (n: DeckNode) => making.has(n.id) || jobsOf(n).some((j) => !j.err && !j.quiet)
/** The card that somebody looks at, when one card can be put right by itself. */
export const spotOf = (s: CardStop | undefined): CardStop['c'] => (s?.k === 'card' && !s.c?.grows ? s.c : undefined)

export function mendWhole(s: Session, n: DeckNode, remark: string, stood = ''): void {
  if (busy(n)) { note(textsNow(CARDS).waitOther); return }
  stopFilling(n)
  explainAs({ ...origin(s, n), node: n, refine: remark, stood })
}
/** Gives back whether it was taken; what cannot be done now stays in the field. */
export function mend(s: Session, n: DeckNode, at: CardStop | undefined, how: 'piece' | 'whole', remark: string): boolean {
  const c = spotOf(at)
  if (busy(n)) { note(textsNow(CARDS).waitOther); return false }
  const place = c || isDeck(n) ? null : placeOf(n, at, remark)
  if (how === 'piece' && c) want({ re: c.id, how: 'mend', wish: remark })
  else if (how === 'piece' && place) void mendPlace(s, n, place, remark)
  else mendWhole(s, n, remark, c ? faceOf(n, c).h : place?.t)
  return true
}
/** What has grown from an old base is brought in line with the new one. */
export const refresh = (s: Session, n: DeckNode): void => mendWhole(s, n, md('freshQ'))

/** "Too easy", "more code": what was read stays, and what comes after it is written again. */
export function turnRest(k: Turn): void {
  const p = here(), n = p && viewOfTree(p.s).nodes[p.id]
  if (!p || !n || !isDeck(n)) return
  if (busy(n)) { note(textsNow(CARDS).waitOther); return }
  const { s } = p, st = cardsOf(n), stop = stopsOf(n)[p.i] as CardStop | undefined, depth = brStepOf(depthOf(n), k), learns = isLesson(n), lean = st.lean
  /* the question at the end of a lesson comes anew with the rest */
  const all = st.cards.filter((c) => !(learns && c.a === 'check' && !c.rich)), i = stop?.k === 'end' ? all.length - 1 : stop?.c ? all.indexOf(stop.c) : -1
  let at = i < 0 && stop?.k !== 'cover' ? all.length - 1 : i
  while (all.at(at + 1)?.re && at + 1 < all.length) at++
  if (k === 'easier' || k === 'harder') brKnow(st.field ?? '', { who: depth, by: true })
  const own = [n.brief?.own, { code: 'more code', less: 'less theory' }[k as string]].filter(Boolean).join('; ')
  const brief = brClean({ ...n.brief, who: depth, plan: null, ...(k === 'prac' ? { goal: 'use' } : {}), own }) ?? undefined
  if (at < 0) { explainCards({ ...origin(s, n), node: n, refine: br(k), brief, brow: true, lean }); return } // nothing is read yet, so all of it is the rest
  void during(s, n, () => rest(s, n, k, at, { ...origin(s, n), lean, depth, brief, told: true, frag: n.frag }))
}

async function rest(s: Session, n: DeckNode, k: Turn, at: number, o: Want): Promise<void> {
  const st = cardsOf(n), old = snap(n), was = n.brief, learns = isLesson(n), all = st.cards.filter((c) => !(learns && c.a === 'check' && !c.rich)), kept = all.slice(0, at + 1), later = all.slice(at + 1)
  const w: Writing = { n, o, early: {}, seen: 0, source: '', heard: () => {} }, t = textsNow(CARDS)
  st.cards = [...kept]
  st.at = o.depth
  st.rule = st.not = ''
  st.hook = null
  n.brief = o.brief
  making.add(n.id)
  note(br('turning') + br(k))
  changed()
  /* the lesson goes on as if its first page stood above it */
  const take = (text: string, end = false) => { if (learns ? takeLesson(w, `x\n\n${text.replace(/^[^#]*(?=^#)/m, '')}`, end) : takeCards(w, text)) changed() }
  let failed = ''
  try {
    const code = await factsOf(s, o)
    speakOf(s, n, o.depth)
    const prompt = brRestAsk(viewOfTree(s), n, o, k, kept, later).split(CODE).join(code) + (looks(s, o) ? `\n${Shot.looks}` : '')
    w.source = prompt
    take(`${await askModel(s, prompt, { kind: 'clear', signal: new AbortController().signal, asked: typed(s, o), look: looks(s, o), onText: (x) => take(x) })}\n`, true)
    if (st.cards.length <= kept.length) failed = md('none')
  } catch (e) { failed = e instanceof Error ? e.message : t.failed }
  grown(w)
  making.delete(n.id)
  if (failed) { n.world = openWorld(old.world); n.brief = was; note(`${t.failed}: ${failed}`) } else {
    keepVersion(n, old, br(k))
    nameMade(w)
    note(br('turned') + br(k))
  }
  keepNodes(s, n)
  changed()
}
