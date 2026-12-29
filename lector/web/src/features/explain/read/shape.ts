import type { Block } from '../cards/types'

/* How one part is laid out follows from what it holds. The words always stand at the thing that they are about: at the lines of the code,
   under the picture that has just changed, or below the place in a drawing that has their number. */
export interface Step {
  h: string; say: string; more: string; note: string; lines: [number, number] | null
  set: Record<string, unknown>; show: string[]; hide: string[]; on: string[]
}
export interface Code { lang: string; at: string; lines: string[] }
export interface Walked { code: Code | null; scene: { items: { id: string; k: string }[]; links: unknown[] } | null; steps: Step[] }
export const walked = (b: Block): Walked => b as unknown as Walked

/* pictures that show a state, not who is joined to whom: each state is a picture of its own, so that all of them are seen at once */
const STATES = new Set(['cells', 'bars', 'plot', 'value', 'list', 'note'])
export type Shape = 'states' | 'code' | 'scene'
export function shapeOf(b: Walked): Shape {
  if (b.scene && !b.scene.links.length && b.scene.items.every((x) => STATES.has(x.k))) return 'states'
  return b.code ? 'code' : 'scene'
}

/** Pictures of a state stand next to each other, so each of them is narrow: what is in it lies one below another. */
export function stacked(b: Block): Block {
  const { scene } = walked(b)
  return scene ? { ...b, scene: { ...scene, items: scene.items.map((x, i) => ({ ...x, at: [0, i], size: [1, 1] })) } } : b
}

/** Steps after which the picture looks the same share one picture. */
export function pictures(b: Walked): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []
  b.steps.forEach((s, i) => {
    const last = out.at(-1)
    if (last && !Object.keys(s.set).length && !s.show.length && !s.hide.length) last.to = i
    else out.push({ from: i, to: i })
  })
  return out
}

/** A drawing from which a step takes something away is a drawing for each time that this happens: on the last one alone, what was there before would be missing. */
export function acts(b: Walked): { from: number; to: number }[] {
  const out = [{ from: 0, to: 0 }], seen = new Set<string>()
  b.steps.forEach((s, i) => {
    if (s.hide.some((x) => seen.has(x))) out.push({ from: i, to: i })
    s.show.forEach((x) => seen.add(x))
    out.at(-1)!.to = i
  })
  return out
}

/** A piece of the code with the steps that are told at it; the numbers are those of the lines. */
export interface Piece { steps: number[]; from: number; to: number }
/** The code from top to bottom, cut where the next words begin. When the steps run through it in another order, each has its own lines. */
export function pieces(b: Walked): Piece[] {
  const { steps } = b, many = b.code?.lines.length ?? 0, falls = steps.every((s, i) => s.lines && (!i || s.lines[0] >= (steps[i - 1].lines?.[0] ?? 0)))
  if (!falls) return steps.map((s, i) => ({ steps: [i], from: s.lines?.[0] ?? 1, to: s.lines?.[1] ?? 0 }))
  const out: Piece[] = []
  steps.forEach((s, i) => {
    const from = s.lines![0], last = out.at(-1)
    if (last?.from === from) { last.steps.push(i); return }
    if (last) last.to = from - 1
    out.push({ steps: [i], from, to: many })
  })
  if (out.length) out[0].from = 1
  return out
}
