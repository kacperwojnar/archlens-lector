import { isBrief } from './ever'
import { allNodes, making, nodeOf, sizeOf } from './cards/nodes'
import { openNode } from './cards/player'
import type { DeckNode } from './cards/types'
import type { Session } from './know'
import { explain } from './shots'
import { usual } from './ways/usual'
import { explainAs } from './ways/write'
import type { Turn } from '../conversations'

/* The whole conversation is explained at length only on a click. When it has gone on since, the next click tells what came after, in the same place and with the same people. */
export type WholeNow = { k: 'whole' } | { k: 'wholeBack'; node: DeckNode } | { k: 'wholeMore'; turn: Turn }
const upto = (n: DeckNode) => (typeof n.upto === 'number' ? n.upto : -1)
export function wholeNow(s: Session | null): WholeNow {
  const root = s && nodeOf(s, s.tree.doc.rootId), told = (n: DeckNode) => !!n.world || making.has(n.id)
  if (!s || !root || !told(root)) return { k: 'whole' }
  const last = allNodes(s).filter((n) => upto(n) >= 0 && told(n)).sort((a, b) => upto(b) - upto(a) || b.at - a.at).at(0) ?? root
  if (upto(last) < 0 || making.has(last.id)) return { k: 'wholeBack', node: last }
  const i = s.turns.findIndex((x) => x.n > upto(last) || (x.n === upto(last) && sizeOf(x) > (Number(last.uptoSize) || 0) + 40)), rest = i < 0 ? [] : s.turns.slice(i)
  return rest.some((x) => x.role === 'assistant' && (x.text || x.parts?.length)) ? { k: 'wholeMore', turn: rest[0] } : { k: 'wholeBack', node: last }
}
export function tellTheWhole(s: Session | null): void {
  const now = wholeNow(s)
  if (now.k === 'wholeBack') openNode(now.node.id)
  else if (now.k === 'whole' || isBrief()) explain({ whole: true })
  else { const o = { more: now.turn.n, turn: now.turn }; explainAs({ ...o, ...usual(s!, o) }) }
}
