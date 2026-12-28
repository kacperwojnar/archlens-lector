import type { Every } from 'lector:ways'
import type { Box } from '../../../shared/engines'

/* The services, in the order in which the messages pass them, and one line for every pair that is joined. */
export interface Joined { a: string; b: string; m: Set<string>; /** which things send it, and what each of them sends */ by: Map<number, Set<string>> }
export interface Graph { nodes: { s: string; n: number; at: number }[]; wires: Joined[] }

export function graphOf(e: Every): Graph {
  const nodes = new Map<string, { s: string; n: number; at: number }>(), wires = new Map<string, Joined>()
  const node = (s: string) => nodes.get(s) ?? nodes.set(s, { s, n: 0, at: 0 }).get(s)!
  const join = (a: string, b: string, m: string, i: number) => {
    if (!a || !b) return
    node(a)
    node(b)
    if (a === b) return
    const key = `${a}\n${b}`, w = wires.get(key) ?? wires.set(key, { a, b, m: new Set(), by: new Map() }).get(key)!
    w.m.add(m)
    w.by.set(i, (w.by.get(i) ?? new Set<string>()).add(m))
  }
  e.items.forEach((x, i) => {
    if (!x.s) return
    node(x.s).n++
    x.from.forEach((f) => f.by?.forEach((b) => join(b.s, x.s, f.m, i)))
    x.to.forEach((f) => f.by?.forEach((b) => join(x.s, b.s, f.m, i)))
  })
  /* the one with the fewest messages still to come goes first; a circle is cut where that costs least */
  const left = new Set(nodes.keys()), level = new Map<string, number>(), all = [...wires.values()]
  while (left.size) {
    let best = '', least = Infinity
    for (const s of left) {
      const cost = all.filter((w) => w.b === s && left.has(w.a)).length * 10 - all.filter((w) => w.a === s && left.has(w.b)).length
      if (cost < least) { least = cost; best = s }
    }
    level.set(best, Math.max(0, ...all.filter((w) => w.b === best && level.has(w.a)).map((w) => level.get(w.a)! + 1)))
    left.delete(best)
  }
  nodes.forEach((x) => { x.at = level.get(x.s) ?? 0 })
  return { nodes: [...nodes.values()], wires: all }
}

/** Where each service stands in a room of this size. */
export function placed({ nodes }: Graph, W: number, high: number): { boxes: Map<string, Box>; H: number; slim: boolean } {
  const levels: Graph['nodes'][] = [], many = Math.max(2, Math.floor(W / 118))
  nodes.forEach((x) => (levels[x.at] ??= []).push(x))
  const rows = levels.filter(Boolean).flatMap((r) => Array.from({ length: Math.ceil(r.length / many) }, (_, i) => r.slice(i * many, (i + 1) * many)))
  const H = Math.max(high, rows.length * 74), h = 46, w = Math.min(132, (W - 12) / Math.max(2, ...rows.map((r) => r.length)) - 16), boxes = new Map<string, Box>()
  rows.forEach((r, y) => r.forEach((x, k) => {
    const one = r.length === 1 && rows.length > 2, cx = one ? W * (y % 2 ? 0.7 : 0.3) : (W * (k + 0.5)) / r.length
    boxes.set(x.s, { x: cx - w / 2, y: ((y + 0.5) * H) / rows.length - h / 2, w, h })
  }))
  return { boxes, H, slim: w < 112 }
}
