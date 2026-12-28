import type { Session } from '../know'
import { allNodes, isMap, making, nodeOf, tellOf, turnOfNode } from '../cards/nodes'
import { openNode } from '../cards/player'
import type { DeckNode, Tell } from '../cards/types'
import { leanNow } from '../ever'
import { turnTo } from '../ways/tell'
import { explainAs } from '../ways/write'
import { homeOn, temp } from './look'
import { showSpots } from './show'

/* From an explanation to the map of the code, and back to the words. What is there is shown; what is not waits for a click. */
export function toMap(s: Session, n: DeckNode): void {
  const drawn = allNodes(s).find((x) => isMap(x) && (x.d || making.has(x.id)) && (x.parent === n.id || (!!n.turn && x.turn === n.turn && !x.label && x.frag === n.frag.slice(0,
    300))))
  if (drawn) openNode(drawn.id)
  else showSpots({ turn: n.turn, frag: n.frag, parent: homeOn(s, nodeOf(s, n.of ?? n.id)) })
}
export function toWay(s: Session, n: DeckNode, tell?: Tell): void {
  const all = allNodes(s).filter((x) => !isMap(x)), up = nodeOf(s, n.parent)
  const told = all.find((x) => x.parent === n.id && (x.world || making.has(x.id))) ?? (n.turn ? all.find((x) => x.turn === n.turn && x.kind === 'zoom' && !x.frag && x.world) : undefined)
    ?? (up && !isMap(up) && up.world && (!n.turn || up.turn === n.turn) ? up : undefined)
  if (told) {
    openNode(told.id)
    if (tell && tellOf(told) !== tell) turnTo(tell)
  } else openNode(temp(s, { kind: 'zoom', tell: tell ?? 'show', parent: homeOn(s, n), title: n.title, frag: n.frag, turn: n.turn }).id)
}
/** Somebody wants it: it is made, and grows from the map. */
export const wayFrom = (s: Session, n: DeckNode, tell: Tell): void =>
  explainAs({ parent: n.parent ?? undefined, turn: turnOfNode(s, n), frag: n.frag, whole: !n.turn && !n.frag, tell, ...(tell === 'show' ? { lean: leanNow() } : {}) })
