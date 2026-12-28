import { countUp, flatLive, plate, plateRes, skinRoot } from 'lector:live'
import { look } from '../settings/look'

export interface Moves { inks: string[]; bleed: boolean; lang: string; /** the names in the picture that have a figure of their own */ own: [string, string][] }
/** Draws a small moving picture into a root of its own. `v` has been through liveOf, and both drawers escape every label. */
export function drawMoving(root: ShadowRoot, v: object, o: Moves, room: HTMLElement): void {
  const print = look.get() === 'kolaz'
  // eslint-disable-next-line no-restricted-syntax -- drawn from forms with escaped labels, see live.test.ts; nothing that a model wrote as markup gets here
  root.innerHTML = print ? plate(v, { ...o, res: plateRes(room) }) : `<style>:host{display:grid;place-items:center}svg:not(#ic){height:100%;max-width:100%;aspect-ratio:2}</style>${flatLive(v)}`
  if (!print) skinRoot(root)
  countUp(root)
}
