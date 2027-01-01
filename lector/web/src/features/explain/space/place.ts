import { homeOf, isFractal, making, nodeOf, stopsOf } from '../cards/nodes'
import { closePanel, goTo, here, openNode, type Panel } from '../cards/player'
import type { DeckNode } from '../cards/types'
import type { Session } from '../know'
import { closeMap } from '../map/state'
import { turnTo } from '../ways/tell'
import { make } from '../ways/write'
import { closeSpace, space, type SpaceState } from './state'
import { keyOf, type Thing } from './things'

/* Where somebody stands in the fractal, and how they get somewhere else. An explanation that is open stays open in the panel under it. */

/** The place of the panel, under the name that a thing has. */
function panelKey(p: Panel | null): string {
  const n = p && nodeOf(p.s, p.id), stop = n && n.world ? stopsOf(n)[p.i] : undefined
  return p ? `${homeOf(p.id)}|${stop && ['part', 'scene', 'card'].includes(stop.k) ? stop.id : ''}` : ''
}
/** A fractal is always shown here; anything else when somebody has asked for it. What failed, or was never made, is a page of the panel. */
export function inSpace(on: boolean, p: Panel | null): boolean {
  if (!p) return on
  const n = nodeOf(p.s, p.id)
  return !p.fail && (isFractal(n) || (on && !p.id.includes('*')))
}
export function standsAt(things: Thing[], state: SpaceState, p: Panel | null): string {
  const now = panelKey(p), key = state.on && state.key && state.was === now ? state.key : now, by = (k: string) => things.find((x) => keyOf(x) === k)
  return (by(key) ?? by(`${key.split('|')[0]}|`) ?? things[0]).at
}
export const openSpace = (): void => { closeMap(); space.set({ on: true, key: '', was: '' }) }
/** From one explanation: what was already taken apart to be gone into, otherwise what it is made of now. */
export function enterSpace(): void {
  const p = here(), n = p && nodeOf(p.s, p.id), own = n && p ? nodeOf(p.s, homeOf(n.id)) ?? n : null
  if (own?.alts?.fractal?.world) turnTo('fractal'); else openSpace()
}
export function goThere(s: Session, x: Thing): void {
  const p = here(), n = nodeOf(s, x.node), told = !!n && (!!n.world || making.has(n.id)) && !n.lesson && x.kind !== 'near' && x.kind !== 'some'
  if (told) {
    if (!p || homeOf(p.id) !== x.node) openNode(x.node)
    const now = here(), stops = now ? stopsOf(nodeOf(now.s, now.id)!) : [], i = x.stop ? stops.findIndex((stop) => stop.id === x.stop && stop.k !== 'cover') : 0
    if (i >= 0) goTo(i)
  }
  space.set({ on: true, key: keyOf(x), was: panelKey(here()) })
}
/** The model takes it apart so that every part can be gone into; what was there before stays behind it. */
export function splitUp(s: Session, own: DeckNode): void {
  if (here()?.id !== own.id) openNode(own.id)
  if (own.alts?.fractal?.world) turnTo('fractal'); else make(s, own, 'fractal', '')
}
/** Back to where they came from: the page of the explanation, or the conversation. */
export function leaveSpace(): void {
  const p = here()
  if (!p || isFractal(nodeOf(p.s, p.id))) closePanel()
  else closeSpace()
}
