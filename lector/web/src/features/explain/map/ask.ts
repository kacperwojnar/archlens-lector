import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { answerOf, showTurn } from '../../conversations'
import { dig, topicsOf } from '../cards/dig'
import { explainCards } from '../cards/make'
import { allNodes, isDeck, isMap, isPlace, turnOfNode } from '../cards/nodes'
import { closePanel, openNode } from '../cards/player'
import type { DeckNode } from '../cards/types'
import { asksAll } from '../kinds'
import { drawOnMap } from '../codemap/draw'
import { usual } from '../ways/usual'
import { explainAs } from '../ways/write'
import type { Session } from '../know'
import { lead, see } from '../live'
import { session } from '../session'
import { liveOf } from '../shots'
import { branchOf } from './change'
import { mapState } from './state'
import { MAP } from './texts'
import { isSmall, type Small } from './thoughts'

/* Questions that are asked on the map, and the way back to a short answer. */

/** A question that starts at one thought, at a message, or at everything that was explained. */
export function askFromMap(s: Session, q: string): void {
  const { from } = mapState.get(), { rootId } = s.tree.doc, n = from ? branchOf(s, from) : undefined, i = s.turns.findIndex((x) => x.id === from)
  mapState.set((was) => ({ ...was, from: '' }))
  if (n && !isSmall(n) && isMap(n)) { drawOnMap({ q, parent: n.id, start: n.d ? n.id : '', turn: turnOfNode(s, n) }); return }
  if (n && !isSmall(n) && n.id !== rootId) { explainAs({ q, parent: n.id, turn: turnOfNode(s, n),
    ...(asksAll(q) ? { tell: 'all' } : isPlace(n) ? { tell: 'world' } : isDeck(n) ? { lean: n.world.stage.lean } : usual(s, {})) }); return }
  if (n || i < 0) { explainAs({ q, parent: rootId, tree: true, ...usual(s, { q }) }); return }
  /* a question about what the person wrote is about the reply to it */
  const after = s.turns.slice(i + 1), end = after.findIndex((x) => x.role === 'user'), reply = (end < 0 ? after : after.slice(0,
    end)).findLast((x) => x.role === 'assistant' && answerOf(x).trim())
  explainAs({ q, parent: rootId, turn: reply ?? s.turns[i], ...usual(s, { q }) })
}

/** An open question is followed: what comes of it grows where its slip stood. */
export function follow(s: Session, n: DeckNode, q: string, near: { x: number; y: number }): void {
  const far = topicsOf(n).find((x) => x.q === q)
  if (far) { dig(s, n, far); return }
  if (isMap(n)) { drawOnMap({ q, parent: n.id, start: n.d ? n.id : '', turn: turnOfNode(s, n) }); return }
  explainAs({ q, parent: n.id, turn: turnOfNode(s, n), near, ...usual(s, { q }) })
}

/** Two thoughts put next to each other: what connects them grows as a thought of its own. */
export function join(s: Session, a: string, b: string): void {
  const [x, y] = [branchOf(s, a), branchOf(s, b)]
  if (!x || !y) return
  if (isSmall(x) || isSmall(y)) { explainCards({ q: textsNow(MAP).joins(x.title, y.title), parent: isSmall(x) ? isSmall(y) ? s.tree.doc.rootId : y.id : x.id }); return }
  const [first, second] = [x, y].sort((p, r) => p.at - r.at), old = allNodes(s).find((n) => n.joins?.includes(first.id) && n.joins.includes(second.id))
  if (old) openNode(old.id)
  else explainAs({ q: textsNow(MAP).joins(first.title, second.title), joins: [first.id, second.id], parent: second.id, ...usual(s, {}) })
}

/** From the map back to the place where it was asked, with that answer open. */
export function showAnswer(s: Session, n: Small, ask = false): void {
  const { d } = n
  if (d.node) openNode(d.node)
  else {
    if (!s.turns.some((t) => t.id === d.turn)) { note(textsNow(MAP).gone); return }
    closePanel()
    lead(d.id)
    showTurn(d.turn)
  }
  const x = liveOf(d.id)
  if (!x || session.get() !== s) return
  x.follow = false
  if (n.c.key !== d.now) x.api.pick(n.c.key)
  x.api.open()
  /* it is on the page as soon as React has put it there, and the page has gone to its message */
  requestAnimationFrame(() => requestAnimationFrame(() => { see(x); if (ask) x.api.focus(); else x.api.root.focus({ preventScroll: true }) }))
}
