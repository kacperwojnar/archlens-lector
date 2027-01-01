import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { early } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { DeckNode, Want } from '../cards/types'
import type { TreeView } from '../cards/ask'
import type { Session } from '../know'

/* What a list, a story and a fractal have in common while they are written. */
export type Loose = Record<string, unknown>
export const S = (x: unknown, n: number): string => (typeof x === 'string' ? x.trim().slice(0, n) : '')
export const questions = (x: unknown): string[] => (Array.isArray(x) ? x : []).map((q) => S(q, 120)).filter(Boolean).slice(0, 3)
export const kindOf = (o: Want) => (o.deep ? 'best' : o.whole || o.tree || o.joins ? 'whole' : o.tell === 'all' ? 'each' : settings.get().quality !== 'fast' ? 'clear'
  : o.q && o.q.length <= 140 ? 'ask' : 'each')

const cardsText = () => textsNow(CARDS)
/** What can be read before the first piece is there. */
export const tellEarly = (n: DeckNode, x: { kick?: string; eye?: string }): void => early.set((was) => ({ ...was, [n.id]: { ...was[n.id], ...x } }))
export const lookSaid = (n: DeckNode) => ({
  onSee: (q: string) => tellEarly(n, { eye: cardsText().codeLook(q) }), onLook: (q: string) => tellEarly(n, { eye: cardsText().webLook(q) }),
})
export function named(s: Session, n: DeckNode): void {
  if (n.id !== s.tree.doc.rootId && n.world?.title && (n.kind !== 'question' || n.joins)) { n.title = n.world.title; n.named = 1 }
}
/** The other explanations that it is joined with; the model has named them by their numbers. */
export function linksOf(t: TreeView, n: DeckNode, o: Want, links: unknown): { to: string; how: unknown }[] {
  const from = o.past ?? [], known = Object.values(t.nodes)
  return (Array.isArray(links) ? (links as (Loose | null)[]) : []).map((l) => ({ to: from[Number(l?.to) - 1] ?? known.find((y) => y !== n && y.title === l?.to)?.id ?? '', how: l?.how }))
    .filter((l) => l.to && l.to !== n.id && l.to !== n.of)
}
