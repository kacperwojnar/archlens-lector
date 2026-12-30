import { md } from 'lector:texts'
import { note } from '../../../shared/ui/toast'
import type { Session } from '../know'
import { isTopic } from '../facts'
import { allNodes, changed, isDeck, isEach, isFractal, keepNodes, making, openWorld, plainWorld } from './nodes'
import type { DeckNode, Version } from './types'

/* What was said about an explanation makes that one better, where it stands. The version before is kept behind it and can come back. */

export const snap = (n: DeckNode): Version =>
  JSON.parse(JSON.stringify({ world: plainWorld(n.world), slides: n.slides ?? [], title: n.title, note: '', at: Date.now() })) as Version
/** The version that would come next in this direction. Each way of telling has its own. */
export const lastOf = (n: DeckNode, from: 'was' | 'then'): Version | undefined => n[from]?.findLast((x) => !!x.world?.stage === isDeck(n) && !!x.world?.every === isEach(n) && !!x.world?.frac === isFractal(n))
/** The remark behind the version that is shown now. */
export const lastRemark = (n: DeckNode): string => n.notes?.at(-1)?.t ?? ''

export function keepVersion(n: DeckNode, old: Version, remark: string, at = ''): void {
  n.was = [...(n.was ?? []), { ...old, note: remark }].slice(-3)
  n.then = []
  n.notes = [...(n.notes ?? []), { t: remark.slice(0, 600), p: at.slice(0, 120) }].slice(-10)
}

/** One version back, or on again. */
export function step(s: Session, n: DeckNode, to: -1 | 1): void {
  const from = to < 0 ? 'was' : 'then', other = to < 0 ? 'then' : 'was', x = lastOf(n, from)
  if (!x || making.has(n.id)) return
  const now = { ...snap(n), note: x.note }
  n[from] = n[from]!.filter((y) => y !== x)
  n[other] = [...(n[other] ?? []), now].slice(-3)
  n.world = openWorld(x.world)
  n.slides = x.slides
  if (n.kind !== 'question' && x.title && n.parent != null) n.title = x.title
  n.redone = Date.now()
  keepNodes(s, n)
  changed()
  note(md(to < 0 ? 'undone' : 'redone'))
}

/** What it has grown from was put right since. The conversation itself is no such base: what grew from its messages stays true when its
 *  summary is told differently. */
export function isStale(s: Session, n: DeckNode): boolean {
  if (!n.world || making.has(n.id)) return false
  const own = Math.max(n.at || 0, n.redone ?? 0), by = new Map(allNodes(s).map((x) => [x.id, x])), root = s.tree.doc.rootId
  for (let p = by.get(n.parent ?? ''), i = 0; p && i < 40; p = by.get(p.parent ?? ''), i++) if ((p.redone ?? 0) > own && (p.id !== root || isTopic(s.turns))) return true
  return false
}
