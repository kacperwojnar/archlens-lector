import { brTake, md } from 'lector:texts'
import { Shot } from '../../../shared/engines'
import { settings } from '../../../shared/settings/settings'
import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { short } from '../../../shared/words'
import { answerOf } from '../../conversations'
import type { Session } from '../know'
import { keepNote } from '../model'
import { keepWhile, session } from '../session'
import { draftFor, joinWay, turnTo } from '../ways/tell'
import type { TreeView } from './ask'
import { addNode, allNodes, changed, dropDraft, dropNode, isDeck, keepNodes, making, newId, nodeOf, putDraft, sizeOf, tellOf } from './nodes'
import { here, openNode, panel } from './player'
import { CARDS } from './texts'
import type { DeckNode, Want } from './types'
import { keepVersion, snap } from './versions'

/* How an explanation begins and ends, whichever way it is told: the thought that it is written into, and what becomes of it when it is
   there, or when nothing came of it. */

const at = new WeakMap<DeckNode, Session>(), working = new Set<DeckNode>()
keepWhile((s) => [...working].some((n) => at.get(n) === s))
/** While something is written into it, its conversation stays open here. */
export async function during(s: Session, n: DeckNode, run: () => Promise<void>): Promise<void> {
  at.set(n, s)
  working.add(n)
  try { await run() } finally { working.delete(n) }
}

/** One that is there already for the same thing: told in the same way if there is such a one, else in another. */
function same(s: Session, o: Want, frag: string): DeckNode | undefined {
  const root = s.tree.doc.rootId, home = o.parent ?? root, lean = o.lean ?? '', size = sizeOf(o.turn), { tell } = o
  const all = allNodes(s).filter((n) => {
    if (!n.world && !making.has(n.id)) return false
    if (o.whole) return n.id === root || !!n.all
    if (n.id === root || n.all) return false
    return o.q ? n.kind === 'question' && n.label === o.q && n.parent === home : n.kind === 'zoom' && !!o.turn && n.turn === o.turn.id && n.size === size && n.frag === frag.slice(0, 300)
  })
  return all.find((n) => tellOf(n) === tell && (tell !== 'show' || (n.world?.stage?.lean ?? n.lean ?? '') === lean)) ?? (lean || o.exact ? undefined : all.find((n) => tellOf(n) !== tell))
}
function blank(s: Session, o: Want, frag: string): DeckNode {
  const { rootId } = s.tree.doc, nodes = allNodes(s), { turn } = o, base = { named: 0, guess: '', explained: 0, from: -1, at: Date.now(), upto: -1, uptoSize: 0, since: -1,
    mark: '', slides: [], world: null }
  const root = nodeOf(s, rootId)
  if (o.more != null) return { ...base, id: newId('w'), parent: rootId, title: textsNow(CARDS).moreT, label: '', frag: '', kind: 'zoom', turn: turn!.id, size: -1, since: o.more }
  if (o.whole) {
    /* the root is the whole conversation; when it was told in another way already, this one grows beside it */
    if (root && !root.world) return { ...root, slides: [] }
    return { ...base, id: newId('w'), parent: rootId, title: textsNow(CARDS).rootH, label: '', frag: '', kind: 'zoom', all: 1, turn: '', size: -1 }
  }
  /* words of an explained message grow from that message, a question from the place where it was asked */
  const up = o.parent ?? (frag && turn ? nodes.find((n) => n.turn === turn.id && n.kind === 'zoom' && !n.frag && n.world)?.id : undefined) ?? rootId,
    plain = turn ? answerOf(turn) : ''
  const title = short(o.q || frag || plain.replace(/[#*`>|]/g, '').trim(), 60)
  return { ...base, id: newId('w'), parent: up, title, label: (o.q || plain).slice(0, 500), frag: frag.slice(0, 300), kind: o.q ? 'question' : 'zoom', turn: turn?.id ?? '',
    size: sizeOf(turn),
    ...(o.joins ? { joins: o.joins } : {}), ...(o.near ? { near: o.near } : {}) }
}

/** The thought that this is written into. null: it is there already and has been opened. */
export function begin(s: Session, t: TreeView, o: Want): DeckNode | null {
  const frag = (o.frag = (o.frag ?? '').slice(0, 1500)), last = s.turns.at(-1)
  if (!o.whole && !o.q && !o.turn) o.turn = s.turns.findLast((x) => x.role === 'assistant') ?? last
  const old = o.node || o.swap || o.more != null ? undefined : same(s, o, frag)
  if (old) {
    openNode(old.id)
    if (o.tell !== 'all' && tellOf(old) !== 'all' && !making.has(old.id)) turnTo(o.tell!)
    return null
  }
  brTake(t, o)
  const n = o.node ?? (o.swap ? draftFor(o.swap, o.tell!) : blank(s, o, frag))
  /* the one that is there stays behind the new one, and comes back when that fails */
  if (o.node) { o.old = snap(n); o.back = { ...n }; n.world = null; n.slides = [] }
  if (o.brief) n.brief = o.brief
  n.tell = o.tell
  if (o.tell === 'show') n.lean = o.lean
  n.lang = settings.get().lang
  if (o.whole || o.more != null) { n.upto = last?.n ?? -1; n.uptoSize = sizeOf(last) }
  making.add(n.id)
  if (n.of) putDraft(s, n)
  else addNode(s, n)
  t.nodes[n.id] = n
  return n
}
/** Up to which message the model has seen the conversation; null when it was asked about an older one. */
export function seenTo(s: Session, o: Want): number | null {
  const last = s.turns.at(-1)?.n ?? -1
  return !o.turn || o.tree || o.more != null || o.turn.n >= last - 4 ? last : null
}

/** The first line of an answer may say what was understood of the conversation: it is kept, and the rest is given back. */
export function noted(s: Session, o: Want, text: string): string {
  const cut = o.grasp ? Shot.noteCut(text) : null
  if (!cut) return text
  if (cut.note && !o.noted) { o.noted = true; keepNote(s, cut.note, parseInt(o.grasp!, 10), { note: { ...cut.note, key: o.grasp } }) }
  return cut.text
}

const isOpen = (s: Session, n: DeckNode) => { const p = here(); return p?.id === n.id && p.s === s }
/** Nothing came of it: what was there before comes back, or it goes. */
export function giveUp(s: Session, n: DeckNode, o: Want, why: string, again: () => void): void {
  const t = textsNow(CARDS), open = isOpen(s, n), say = () => note(t.failed + (why ? `: ${why}` : ''))
  delete n.tell
  if (o.old?.world) { Object.assign(n, o.back); changed(); say(); return }
  n.world = null
  n.slides = []
  if (n.of) dropDraft(s, n.id)
  else if (n.id !== s.tree.doc.rootId) dropNode(s, n.id)
  if (open) panel.set((x) => x && { ...x, fail: { why, again } })
  else say()
  changed()
}
/** It is there. ready: what is said to somebody who reads something else by now. */
export function settle(s: Session, n: DeckNode, o: Want, ready = textsNow(CARDS).readyS): void {
  const open = isOpen(s, n)
  if (o.refine && o.old?.world) {
    keepVersion(n, o.old, o.refine)
    n.redone = Date.now()
    if (open) note(md('done'))
  }
  delete n.tell
  if (n.of) { joinWay(s, n, open, ready); return }
  keepNodes(s, n)
  changed()
  if (!open) note(ready + n.title, { label: textsNow(CARDS).opens, run: () => { if (session.get() === s) openNode(n.id) } })
}
/** Whether cards came of it. */
export const hasCards = (n: DeckNode): boolean => isDeck(n) && (n.world.stage.came.length > 0 || n.world.stage.cards.length > 0)
