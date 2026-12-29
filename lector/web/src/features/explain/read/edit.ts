import { md } from 'lector:texts'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { aimed, mend } from '../cards/again'
import { stopReading } from '../cards/aloud'
import { want } from '../cards/make'
import { cardsOf, changed, faceOf, keepNodes, making, openWorld, stopsOf } from '../cards/nodes'
import { here, standAt } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { Deck, DeckCard, DeckNode } from '../cards/types'
import { snap } from '../cards/versions'
import { cardNow } from './state'
import { READ } from './texts'

/* What somebody does to an explanation with their own hands: at once, without a model, and with one click back. */

/** Changes it. told: what a model has to know about that later, so that it does not write again what was taken out. */
function edit(n: DeckNode, said: string, change: (st: Deck) => void, told = ''): void {
  const p = here()
  if (!p) return
  if (making.has(n.id)) { note(textsNow(CARDS).waitOther); return }
  const { world } = snap(n), notes = n.notes
  const done = () => { keepNodes(p.s, n); changed() }
  change(cardsOf(n))
  if (told) n.notes = [...(notes ?? []), { t: told.slice(0, 600), p: '' }].slice(-10)
  done()
  note(said, { run: () => { n.world = openWorld(world); n.notes = notes; done() } })
}
/** A part goes together with what was asked under it. */
const familyOf = (cards: DeckCard[], c: DeckCard) => (c.re ? [c] : cards.filter((x) => x === c || x.re === c.id))

export function removePart(n: DeckNode, c: DeckCard): void {
  const t = textsNow(READ), { h } = faceOf(n, c)
  edit(n, t.removed, (st) => {
    const gone = familyOf(st.cards, c), i = st.cards.indexOf(c), next = st.cards.filter((x) => !gone.includes(x)).at(Math.max(0, i - 1))
    st.cards = st.cards.filter((x) => !gone.includes(x))
    standAt([c.id], next?.id ?? 'cover')
  }, c.re ? '' : t.toldRemoved(h))
}
/** The parts are told one after another, so one of them can come sooner or later. */
export function movePart(n: DeckNode, c: DeckCard, by: -1 | 1): void {
  edit(n, textsNow(READ).moved, (st) => {
    const all = st.cards.filter((x) => !x.re).map((x) => familyOf(st.cards, x)), i = all.findIndex((f) => f[0] === c), [mine] = all.splice(i, 1)
    all.splice(i + by, 0, mine)
    st.cards = all.flat()
  })
}
export function placeOf(n: DeckNode, c: DeckCard): { first: boolean; last: boolean } {
  const own = cardsOf(n).cards.filter((x) => !x.re)
  return { first: own[0] === c, last: own.at(-1) === c }
}

export interface Mark { id: string; c: string; q: string; t: string }
export const marksOf = (n: DeckNode): Mark[] => (Array.isArray(cardsOf(n).marks) ? (cardsOf(n).marks as Mark[]) : [])
/** Words that somebody wants to find again, with what they think about them. */
export function addMark(n: DeckNode, c: string, q: string, t: string): void {
  edit(n, textsNow(READ).marked, (st) => { st.marks = [...marksOf(n), { id: `m${Date.now().toString(36)}`, c, q: q.replace(/\s+/g, ' ').trim().slice(0, 400), t: t.trim().slice(0, 600) }].slice(-80) })
}
export const dropMark = (n: DeckNode, id: string): void => edit(n, textsNow(READ).unmarked, (st) => { st.marks = marksOf(n).filter((m) => m.id !== id) })

/** The answer to a question stands under the part that it is about, as a part of its own. */
export function askHere(n: DeckNode, q: string, c = cardNow(n)): void {
  stopReading()
  want({ a: 'own', how: 'asked', wish: q, ...(c ? { re: c.re || c.id } : {}) })
}
/** One part is written again after a remark, in its place; the one before can come back. */
export function mendHere(n: DeckNode, c: DeckCard, remark: string): void {
  const p = here(), at = stopsOf(n).find((s) => s.id === c.id)
  if (p) { stopReading(); mend(p.s, n, at, 'piece', remark) }
}
/** The words wait in the field below, for what somebody wants to have changed about them. */
export function mendWords(words: string): void {
  const f = document.querySelector<HTMLTextAreaElement>('#woQ')
  if (!f) return
  aimed.set('piece')
  f.value = `„${words.replace(/\s+/g, ' ').slice(0, 200)}”: `
  f.dispatchEvent(new Event('input', { bubbles: true }))
  f.focus()
  f.placeholder = md('pieceP')
}
