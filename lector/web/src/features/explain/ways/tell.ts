import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import type { Session } from '../know'
import { session } from '../session'
import { changed, draftOf, dropDraft, homeOf, keepNodes, making, nodeOf, openWorld, putDraft, tellOf } from '../cards/nodes'
import { here, nodeNow, openNode, panel } from '../cards/player'
import { CARDS } from '../cards/texts'
import type { DeckNode, Tell } from '../cards/types'

/* One thing can be told in three ways, and no way takes anything away from another: the one that is read lies in the thought itself, the
   others behind it (alts). A way that nobody has made yet is a page with a button, so looking costs nothing. */

/** The same thought in another way, while it is only looked for or being made. */
export const draftFor = (own: DeckNode, tell: Tell): DeckNode => ({
  id: `${own.id}*${tell}`, of: own.id, tell, parent: own.parent, title: own.title, label: own.label, frag: own.frag, kind: own.kind, turn: own.turn, size: own.size, at: Date.now(), named: 0,
  ...(own.joins ? { joins: own.joins } : {}), ...(own.brief ? { brief: own.brief } : {}), since: own.since, world: null, slides: [],
})
/** Puts what was made into the thought, and what it shows now behind it. */
function show(own: DeckNode, tell: Tell, made: { world: DeckNode['world']; slides: unknown }): void {
  const others = Object.fromEntries(Object.entries(own.alts ?? {}).filter(([way]) => way !== tell))
  own.alts = own.world ? { ...others, [tellOf(own)]: { world: own.world, slides: own.slides } } : others
  own.world = made.world
  own.slides = made.slides
}

/** Another way of telling what is open. */
export function turnTo(tell: Tell): void {
  const p = here(), n = nodeNow(), own = p && n && nodeOf(p.s, homeOf(n.id))
  if (!p || !own || tellOf(n) === tell) return
  if (making.has(own.id)) { note(textsNow(CARDS).waitOther); return }
  const { s } = p, alt = own.alts?.[tell]
  if (own.world && tellOf(own) === tell) openNode(own.id)
  else if (draftOf(s, own.id, tell)) openNode(`${own.id}*${tell}`)
  else if (alt?.world) {
    show(own, tell, { world: openWorld(alt.world), slides: alt.slides })
    keepNodes(s, own)
    changed()
    openNode(own.id)
  } else {
    putDraft(s, draftFor(own, tell))
    openNode(`${own.id}*${tell}`)
  }
}

/** A way that has been made joins the others: before the eyes of who waits for it, behind the open one for who reads that. */
export function joinWay(s: Session, d: DeckNode, open: boolean, ready: string): void {
  const own = nodeOf(s, d.of!)
  dropDraft(s, d.id)
  if (!own) return
  const made = { world: d.world, slides: d.slides }, tell = tellOf(d)
  if (open || !own.world) show(own, tell, made)
  else own.alts = { ...own.alts, [tell]: made }
  if (tell === 'show') own.lean = d.lean
  keepNodes(s, own)
  if (open) panel.set((p) => p && { ...p, id: own.id })
  else note(ready + own.title, { label: textsNow(CARDS).opens, run: () => { if (session.get() === s) { openNode(own.id); turnTo(tell) } } })
  changed()
}
