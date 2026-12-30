import { Deck, type Stop } from 'lector:engine'
import { brKnow } from 'lector:texts'
import { choose, settings } from '../../../shared/settings/settings'
import { keep, kept } from '../../../shared/settings/storage'
import { createStore } from '../../../shared/store'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import type { Session } from '../know'
import { openSlides } from '../slides'
import { closeMap, mapState } from '../map/state'
import { closeSpace, space } from '../space/state'
import { session } from '../session'
import { answerFirst } from './aloud'
import { now } from './context'
import { allNodes, cardsOf, changed, depthOf, isDeck, isFractal, isLesson, isMap, jobsOf, keepNodes, making, news, nodeOf, stopsOf } from './nodes'
import { hideTerm } from './term'
import { CARDS } from './texts'
import type { CardStop, DeckNode, Depth } from './types'

/* Which explanation is open beside the conversation, and at which card somebody stands. Cards come in and go while they are read, so
   the place is remembered by the card (spot) and not only by its number. */
export type Move = '' | 'left' | 'right' | 'up' | 'down'
interface Spot { id: string; j: number; next?: string }
/** early: the first sentence, before there is a card. fail: why nothing came of it. */
export interface Panel { s: Session; id: string; i: number; spot: Spot | null; move: Move; full: boolean; fail?: { why: string; again: () => void } }
export const panel = createStore<Panel | null>(null)
/** What is known of an explanation before its first card: its first sentence, what the model is looking at, and how a remark was understood. */
export const early = createStore<Record<string, { kick?: string; eye?: string; got?: string }>>({})

export const here = (): Panel | null => { const p = panel.get(); return p && p.s === session.get() ? p : null }
export const nodeNow = (): DeckNode | undefined => { const p = here(); return p ? nodeOf(p.s, p.id) : undefined }
const spotAt = (list: CardStop[], i: number): Spot | null => { const s = list[i] as CardStop | undefined; return s ? { id: s.id, j: s.j,
  next: (s.k === 'wait' && s.job?.first) || list[i + 1]?.id } : null }
export function stopNow(id: string): CardStop | undefined {
  const p = here(), n = p?.id === id ? nodeNow() : undefined
  return n && stopsOf(n)[p!.i]
}

/** The shared files of the cards ask about the open explanation. */
export function speakOf(s: Session, n: DeckNode | null, depth = depthOf(n)): void {
  now.session = s
  now.node = n
  now.depth = depth
}

export function openNode(id: string): void {
  const s = session.get(), n = s && nodeOf(s, id)
  if (!s) return
  if (!n) { note(textsNow(CARDS).noNode); return }
  if (n.lesson) { void openSlides(s, n); return }
  /* nothing is told there: everything that grows from it is on the map of thoughts */
  if (!n.world && !n.of && !isMap(n) && !n.id.includes('*') && !making.has(id)) { mapState.set((was) => ({ ...was, on: true })); return }
  hideTerm()
  closeMap()
  speakOf(s, n)
  const list = stopsOf(n), i = backTo(n, list, !!here())
  panel.set((was) => ({ s, id, i, spot: spotAt(list, i), move: '', full: was?.full ?? false }))
}
export const closePanel = (): void => { hideTerm(); closeMap(); closeSpace(); panel.set(null) }
/** Whether something of this feature lies beside the conversation or over it. */
export const isOpen = (): boolean => !!panel.get() || mapState.get().on || space.get().on
export const setFull = (full: boolean): void => panel.set((p) => p && { ...p, full })

export function goTo(i: number, move?: Move): void {
  const p = here(), n = nodeNow(), list = n ? stopsOf(n) : []
  if (!p || !n || !list[i] || (i === p.i && !move) || (i === p.i + 1 && answerFirst())) return
  hideTerm()
  const spot = spotAt(list, i)
  panel.set({ ...p, i, spot, move: move ?? (i < p.i ? 'left' : 'right') })
  if (spot) stood(n, spot)
}
export function goToCard(id: string): void {
  const n = nodeNow(), i = n ? stopsOf(n).findIndex((s) => s.id === id) : -1
  if (i >= 0) goTo(i)
}

/** What somebody stands at has another name now. */
export function standAt(ids: string[], id: string): void {
  const p = here()
  if (p?.spot && ids.includes(p.spot.id)) panel.set({ ...p, spot: { ...p.spot, id } })
}

/* cards that came in before the one on the screen do not move anybody */
function hold(): void {
  const p = here(), n = nodeNow()
  if (!p || !n) return
  const list = stopsOf(n)
  if (!list.length) return
  /* what was waited for has come: its first card stands in the place of the notice */
  const came = jobsOf(n).find((j) => j.id === p.spot?.id)?.first
  let i = p.spot ? Deck.find(list as Stop[], came ? { id: came, j: 0 } : p.spot) : 0
  if (i < 0) i = Math.min(p.i, list.length - 1)
  if (i === p.i && p.spot?.id === list[i].id) return
  const spot = spotAt(list, i)
  panel.set({ ...p, i, spot })
  if (spot && list[i].k !== 'wait') stood(n, spot)
}
/** Listens as long as the page is open. */
export function followPanel(): () => void {
  const ends = [news.subscribe(hold), session.subscribe(() => { const p = panel.get(); if (p ? p.s !== session.get() : mapState.get().on || space.get().on) closePanel() })]
  return () => ends.forEach((end) => end())
}

/* ---- the place where somebody stopped, in this browser ---- */
type Spots = Record<string, [string | number, number]>
const spots = (): Spots => { const x = kept<Spots | null>('spots', {}); return x && typeof x === 'object' && !Array.isArray(x) ? x : {} }
function stood(n: DeckNode, spot: Spot): void {
  const all = spots()
  if (n.of || String(all[n.id]?.[0]) === spot.id) return
  const list = Object.entries({ ...all, [n.id]: [isDeck(n) || isFractal(n) ? spot.id : Number(spot.id), Date.now()] as [string | number, number] })
  keep('spots', Object.fromEntries(list.length > 240 ? list.sort((a, b) => b[1][1] - a[1][1]).slice(0, 160) : list))
}
/** The card at which somebody was in it last. */
export const stoodAt = (id: string): string | number | undefined => (spots()[id] as [string | number, number] | undefined)?.[0]
/** Who has read it to the end and opens it another day starts at its beginning. */
function backTo(n: DeckNode, list: CardStop[], inside: boolean): number {
  const id = stoodAt(n.id), i = id == null || making.has(n.id) ? 0 : list.findIndex((s) => s.id === String(id) && !s.j)
  return i <= 0 || (i === list.length - 1 && !inside) ? 0 : i
}

/* ---- the depth ---- */
/** The same card, said more simply or more exactly. It was written together with the first one, so it is there at once.
 *  Gives back whether this depth still has to be written. */
export function setDepth(d: Depth): boolean {
  const p = here(), n = nodeNow(), was = depthOf(n ?? null)
  if (!p || !n || !isDeck(n) || isLesson(n) || d === was) return false
  const st = cardsOf(n)
  st.at = d
  if (st.field) brKnow(st.field, { who: d, by: true })
  else choose('depth', d)
  speakOf(p.s, n)
  if (!making.has(n.id)) keepNodes(p.s, n)
  panel.set({ ...p, move: Deck.DEPTHS.indexOf(d) > Deck.DEPTHS.indexOf(was) ? 'down' : 'up' })
  changed()
  return st.cards.some((c) => !c.lv[d]) && !making.has(n.id)
}
/** All of it on one page, which is the usual thing; cards one by one for who has chosen them, and then a reminder is still read at a glance. */
export function viewOf(n: DeckNode): 'page' | 'slides' {
  const { view, cards } = settings.get()
  if (!cards) return 'page'
  return view === 'page' || view === 'slides' ? view : n.world?.stage?.lean === 'recall' ? 'page' : 'slides'
}
/** What stands before it in the list, for the way up. */
export const kidsOf = (s: Session, id: string): DeckNode[] => allNodes(s).filter((x) => x.parent === id && x.id !== id && (x.world || x.d || making.has(x.id))).sort((a,
  b) => a.at - b.at)
