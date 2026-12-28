import { brFields, brNext, dgIs, dgSame, dgWide, type Topic } from 'lector:texts'
import { settings } from '../../../shared/settings/settings'
import { asksCards, isBrief } from '../ever'
import { isTopic, projectOf } from '../facts'
import type { Session } from '../know'
import { explainCards } from './make'
import { allNodes, cardsOf, isDeck, making, turnOfNode } from './nodes'
import { openNode, stoodAt } from './player'
import type { DeckNode } from './types'

/* A question about a whole field gets a show of what matters most, and at its end a map of the topics that lie further. */

/** Whether a typed question is such a one. Where there is a conversation or a project, that is what the question is about. */
export const digs = (s: Session, o: { q?: string; want?: string; node?: string; turn?: object; frag?: string }): boolean =>
  !!o.q && !o.want && !o.node && !o.turn && !o.frag && isTopic(s.turns) && !projectOf(s.chat) && settings.get().tell === 'aim' && isBrief() && !asksCards(o.q) && dgWide(o.q)

/** ok: read to its end or marked as clear; on: it is there; read: explained in another conversation; wait: nobody has opened it. */
export type Known = 'ok' | 'on' | 'read' | 'wait'
export function knownOf(s: Session, n: DeckNode, x: Topic): { is: Known; kid?: DeckNode } {
  const name = dgSame(x.q), kid = allNodes(s).find((y) => y.id !== n.id && (y.world || making.has(y.id)) && dgSame(y.label || y.title) === name)
  if (kid) return { is: kid.mark === 'ok' || stoodAt(kid.id) === 'end' ? 'ok' : 'on', kid }
  return { is: Object.values(brFields()).some((f) => (f.read ?? []).some((r) => dgSame(r) === name)) ? 'read' : 'wait' }
}
/** Each topic opens as the next such show, or the one that is there. */
export function dig(s: Session, n: DeckNode, x: Topic): void {
  const { kid } = knownOf(s, n, x)
  if (kid) openNode(kid.id)
  else explainCards({ q: x.q, parent: n.id, turn: turnOfNode(s, n), lean: 'learn', way: 'map', brief: brNext(n) ?? { kind: 'tour' } })
}
/** A show of the whole field of a typed topic. */
export const digInto = (q: string): void => explainCards({ q, lean: 'learn', brief: { kind: 'tour' } })
export const topicsOf = (n: DeckNode): Topic[] => (isDeck(n) && dgIs(n) ? cardsOf(n).map ?? [] : [])
/** Those that nobody has opened yet. */
export const waiting = (s: Session, n: DeckNode): Topic[] => topicsOf(n).filter((x) => knownOf(s, n, x).is === 'wait')
/** The topic to go to now: the first that one should know. */
export function nextTopic(s: Session, n: DeckNode): Topic | undefined {
  const all = waiting(s, n)
  return all.find((x) => x.g === 'must') ?? all.at(0)
}
