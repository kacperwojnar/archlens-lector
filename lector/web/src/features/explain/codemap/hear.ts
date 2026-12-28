import { textsNow } from '../../../shared/texts'
import { note } from '../../../shared/ui/toast'
import { making, nodeOf, turnOfNode } from '../cards/nodes'
import { stopReading } from '../cards/aloud'
import { goTo, here } from '../cards/player'
import { session } from '../session'
import { drawOnMap } from './draw'
import { homeOn, lookOf, mapNow } from './look'
import { light, showLens, showSpots, tear } from './show'
import { CODEMAP } from './texts'
import type { Board } from './types'

/** What somebody does inside the map is answered here, beside the conversation. */
export function hear(b: Board): void {
  b.on('lens', ((id: string) => { if (!mapNow()) return undefined; showLens(id); return true }) as (x: never) => unknown)
  b.on('ask', (q: string, o: { start?: string; picks?: string[] }) => {
    const s = session.get(), n = mapNow()
    if (s) drawOnMap({ q, start: o.start, picks: o.picks, parent: homeOn(s, n), turn: n && turnOfNode(s, n) })
    return true
  })
  b.on('step', (i: number) => { const p = here(); if (mapNow()?.d && p && i !== p.i) { stopReading(); goTo(i) } })
  b.on('close', () => { const s = session.get(), n = mapNow(); if (s && n) showSpots({ turn: n.turn, parent: homeOn(s, n) }) })
  b.on('lenses', () => { const n = mapNow(); if (n && lookOf(n).spots) light(n) })
  b.on('turned', () => { const n = mapNow(); if (n) tear(n, false) })
  /* somebody else drew: the agent of this very conversation has the map's tools too */
  b.on('drawn', ((d: { id: string; title: string }) => {
    const s = session.get(), t = textsNow(CODEMAP)
    if (s && !nodeOf(s, d.id) && !making.has(d.id)) note(t.drew(d.title), { label: t.opens, run: () => showLens(d.id) })
    return true
  }) as (x: never) => unknown)
}
