import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { short } from '../../../shared/words'
import { topicsOf, waiting } from '../cards/dig'
import { allNodes, changed, dropNode, making, nodeOf } from '../cards/nodes'
import { closePanel, openNode } from '../cards/player'
import type { DeckNode } from '../cards/types'
import { isStale } from '../cards/versions'
import type { Session } from '../know'
import { putBack, takeAway } from '../live'
import { session, works } from '../session'
import { saveTree, trunk, type Change, type TreeDoc } from '../tree'
import { drawingsOf, offMap, ontoMap } from '../codemap/shelf'
import { mapState } from './state'
import { MAP } from './texts'
import { isTold, smallOf, type Any, type Grown, type Small } from './thoughts'

/* What can be done with a branch: a mark, a place on the map, taking it away. */

export const grownOf = (s: Session, here = ''): Grown =>
  ({ topic: s.tree.doc.topic, goal: s.tree.doc.goal ?? '', rootId: s.tree.doc.rootId, nodes: allNodes(s), places: s.tree.places, making, here,
    topics: new Map(allNodes(s).filter((n) => topicsOf(n).length).map((n) => [n.id, waiting(s, n).map((x) => x.q)])),
    stale: new Set(allNodes(s).filter((n) => isStale(s, n)).map((n) => n.id)) })
export const smallIn = (s: Session): Small[] => smallOf(grownOf(s))
export const branchOf = (s: Session, id: string): Any | undefined => nodeOf(s, id) ?? smallIn(s).find((n) => n.id === id)
export const toldCount = (s: Session): number => allNodes(s).filter(isTold).length + smallIn(s).length
/** What waits for a second look. */
export const backCount = (s: Session): number => [...allNodes(s), ...smallIn(s)].filter((n) => n.mark === 'back').length

interface Patch { mark?: string; xy?: number[]; near?: undefined }
function amend(s: Session, patches: Map<string, Patch>, quiet = false): void {
  const small = new Map(smallIn(s).map((n) => [n.id, n])), nodes = new Map<string, Patch>()
  for (const [id, patch] of patches) {
    const it = small.get(id), n = nodeOf(s, id)
    if (it) Object.assign(it.keep, patch)
    else if (n) { Object.assign(n, patch); nodes.set(id, patch) }
  }
  const change: Change = (doc) => ({
    ...doc, nodes: Object.fromEntries(Object.entries(doc.nodes).map(([id, n]) => [id, nodes.has(id) ? { ...n, ...nodes.get(id) } : n])),
    shape: doc.shape?.map((r) => { const mark = nodes.get(r[0])?.mark; return typeof mark === 'string' ? [r[0], r[1], r[2], r[3], mark, r[5], r[6]] : r }),
  })
  /* while something is being written it is kept together with that. What nobody has done waits for the next change: written by itself, it could bring back
     a tree that was deleted in another browser */
  if (making.size || quiet) { s.tree.doc = change(s.tree.doc); s.tree.waits.push(change) } else saveTree(s.tree, change)
  changed()
}

export type Mark = 'ok' | 'back'
/** Clear, or to come back to; the same once more takes it away. */
export function setMark(s: Session, n: Any, mark: Mark): void {
  amend(s, new Map([[n.id, { mark: n.mark === mark ? '' : mark }]]))
  if (!backCount(s)) mapState.set((was) => ({ ...was, back: false }))
}
/** Every thought keeps the place where it was put. self: the map has put it there. */
export function place(s: Session, at: Record<string, { x: number; y: number }>, self = false): void {
  if (Object.keys(at).length) amend(s, new Map(Object.entries(at).map(([id, p]) => [id, { xy: [p.x, p.y], near: undefined }])), self)
}

/* ---- taking away, and back ---- */
const without = (ids: Set<string>): Change => (doc) => {
  const nodes = Object.fromEntries(Object.entries(doc.nodes).filter(([id]) => !ids.has(id)))
  return { ...doc, nodes, nodeCount: Object.keys(nodes).length, shape: doc.shape?.filter((r) => !ids.has(r[0])) }
}
const again = (nodes: TreeDoc['nodes'], rows: NonNullable<TreeDoc['shape']>): Change => (doc) => {
  const all = { ...doc.nodes, ...nodes }
  return { ...doc, nodes: all, nodeCount: Object.keys(all).length, shape: [...(doc.shape?.filter((r) => !rows.some((x) => x[0] === r[0])) ?? []), ...rows] }
}

/** One branch with everything that has grown from it. */
export function remove(s: Session, n: DeckNode): void {
  const t = textsNow(MAP), all = allNodes(s), { doc } = s.tree, ids = new Set([n.id])
  if (n.id === doc.rootId) return
  for (let size = 0; size !== ids.size;) { size = ids.size; for (const x of all) if (x.parent && ids.has(x.parent)) ids.add(x.id) }
  if ([...ids].some((id) => making.has(id))) { note(t.busy); return }
  const nodes = Object.fromEntries(Object.entries(doc.nodes).filter(([id]) => ids.has(id))), rows = doc.shape?.filter((r) => ids.has(r[0])) ?? [],
    over = s.tree.places.filter((d) => ids.has(d.node ?? ''))
  const up = nodeOf(s, n.parent), drawn = drawingsOf(Object.values(nodes))
  if (up?.world || up?.d) openNode(up.id)
  else { closePanel(); if (toldCount(s) > ids.size + over.length) mapState.set((was) => ({ ...was, on: true })) }
  offMap(drawn)
  takeAway(s, over)
  saveTree(s.tree, without(ids))
  ids.forEach((id) => dropNode(s, id))
  note(t.deleted(short(n.title, 50)), { run: () => {
    putBack(s, over)
    saveTree(s.tree, again(nodes, rows))
    ontoMap(drawn)
    changed()
    if (session.get() === s) openNode(n.id)
    note(t.undone)
  } })
}

/** Everything that was explained in this conversation, at once. The conversation, and the note of where it stands, are left alone. */
export function wipe(s: Session): void {
  const t = textsNow(MAP)
  if (works(s)) { note(t.busy); return }
  const { doc } = s.tree, many = toldCount(s), { nodes, rootId } = doc, rows = doc.shape?.filter((r) => r[3] !== 'shot') ?? [], places = [...s.tree.places],
    root = trunk(doc.topic), drawn = drawingsOf(Object.values(nodes))
  const empty: Change = (now) => ({ ...now, rootId: root.id, nodes: { [root.id]: root }, nodeCount: 1, shape: [[root.id, null, short(doc.topic, 60), 'root', '', 0, 0]],
    shots: [] })
  const full: Change = (now) => ({ ...now, rootId, nodes, nodeCount: Object.keys(nodes).length, shape: rows })
  closePanel()
  offMap(drawn)
  takeAway(s, places)
  saveTree(s.tree, empty)
  Object.keys(nodes).forEach((id) => dropNode(s, id))
  changed()
  note(t.wiped(many), { run: () => {
    dropNode(s, root.id)
    putBack(s, places)
    saveTree(s.tree, full)
    ontoMap(drawn)
    changed()
    note(t.undone)
  } })
}
