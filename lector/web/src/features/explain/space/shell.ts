import { frKids } from 'lector:fractal'

/* The drawing of a fractal explanation: a shell cut open. It is one spiral that gets smaller by the golden ratio with every half turn, so
   each part of it looks like the whole. The place on it is `x`: 0 at its mouth, 1 where the first level ends, 2 where the level inside that one
   ends, and so on to the middle. What lies between -1 and 0 is the whorl outside: the thing that somebody has gone into. */
type XY = readonly [number, number]
const HALF = (1 + Math.sqrt(5)) / 2, SWEEP = 0.3
/** Turns of the spiral that one level takes: a wall leaves the rim, and meets the whorl inside a quarter of a turn further on. */
export const LEVEL = 1.25
/** By how much one level is smaller than the one around it. */
export const SMALLER = HALF ** (2 * LEVEL)

export interface Place { cx: number; cy: number; /** the radius at the mouth */ r: number }
/* where the mouth is, in turns: at the left and above, so the shell opens towards the words */
export const MOUTH = 0.6
/** The largest shell that this room holds. */
export function placeIn(w: number, h: number): Place {
  const r = Math.max(40, Math.min((w - 20) / 1.3, (h - 20) / 1.4))
  return { cx: w / 2 - 0.03 * r, cy: h / 2 + 0.165 * r, r }
}
const spot = ({ cx, cy, r }: Place, turns: number, small: number, out = 1): XY => {
  const a = 2 * Math.PI * (MOUTH + turns), q = r * out * HALF ** (-2 * small)
  return [cx + q * Math.cos(a), cy + q * Math.sin(a)]
}
const rim = (p: Place, x: number, out = 1): XY => spot(p, LEVEL * x, LEVEL * x, out)
/** A point on the wall that leaves the rim at x; s goes from 0 at the rim to 1 at the whorl inside. It bends like an S: it leaves the one and meets the other along their line. */
const wall = (p: Place, x: number, s: number): XY => {
  const turn = 0.5 + Math.asin(2 * s - 1) / Math.PI
  return spot(p, LEVEL * x + SWEEP * turn + (LEVEL - 1 - SWEEP) * s, LEVEL * x + LEVEL * s)
}

/* a line through these points, round between them */
const say = ([x, y]: XY): string => `${x.toFixed(1)} ${y.toFixed(1)}`
const round = (all: XY[]): string => all.slice(1, -1).map((a, i) => { const b = all[i + 2]; return `Q${say(a)} ${say(i === all.length - 3 ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])}` }).join('')
const line = (all: XY[], first = 'M'): string => `${first}${say(all[0])}${round(all)}`
const arc = (p: Place, a: number, b: number, out = 1): XY[] => {
  const many = Math.max(2, Math.ceil(Math.abs(b - a) * LEVEL * 28))
  return Array.from({ length: many + 1 }, (_, i) => rim(p, a + ((b - a) * i) / many, out))
}
/* closer together where the wall bends most */
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2)
const ACROSS = steps(12), FEW = steps(7), TINY = steps(4)

/** A chamber: from one wall to the next, between the rim and the whorl inside. */
export const chamber = (p: Place, a: number, b: number): string =>
  `${line(arc(p, a, b))}${line(ACROSS.map((s) => wall(p, b, s)), 'L')}${line(arc(p, b + 1, a + 1), 'L')}${line(ACROSS.toReversed().map((s) => wall(p, a, s)), 'L')}Z`
export const wallPath = (p: Place, x: number, points = ACROSS): string => line(points.map((s) => wall(p, x, s)))
/** The rim as a band that gets thinner with the shell. */
export const band = (p: Place, a: number, b: number, inner: number, outer: number): string => `${line(arc(p, a, b, outer))}${line(arc(p, b, a, inner), 'L')}Z`
/** The middle of a chamber, and the radius of the largest circle that fits in there. */
export function middle(p: Place, a: number, b: number): { x: number; y: number; r: number } {
  const edge = [...arc(p, a, b), ...arc(p, a + 1, b + 1), ...ACROSS.flatMap((s) => [wall(p, a, s), wall(p, b, s)])]
  let best = { x: 0, y: 0, r: 0 }
  for (let i = 1; i < 8; i++) {
    for (let k = 2; k < 9; k++) {
      const [x, y] = wall(p, a + ((b - a) * i) / 8, k / 10), r = Math.min(...edge.map((e) => Math.hypot(e[0] - x, e[1] - y)))
      if (r > best.r) best = { x, y, r }
    }
  }
  return best
}

/* ---- where the parts lie ---- */
export type Span = readonly [number, number]
const deep = (at: string) => (at ? at.split('.').length : 0)
/** Each part shares the stretch of the one it belongs to evenly with the others there. */
function spans(parts: { at: string }[], at = '', own: Span = [0, 1], out = new Map<string, Span>()): Map<string, Span> {
  const kids = frKids(parts, at), step = (own[1] - own[0]) / (kids.length || 1)
  out.set(at, own)
  kids.forEach((x, i) => spans(parts, x.at, [own[0] + i * step, own[0] + (i + 1) * step], out))
  return out
}
/** Where every part lies while somebody is in `open`: what is inside it between 0 and 1, what is inside that further in, and itself outside. */
export function layout(parts: { at: string }[], open: string): Map<string, Span> {
  const all = spans(parts), [a, b] = all.get(open) ?? [0, 1], at = deep(open), into = (v: number) => Math.max(0, Math.min(1, (v - a) / (b - a)))
  return new Map([...all].map(([id, [p, q]]) => [id, [deep(id) - 1 - at + into(p), deep(id) - 1 - at + into(q)] as const]))
}
/** How far the shell turns when somebody goes on, in levels: a whole one would be more than a turn, and nobody finds their place again after that. The ribs lie
 *  that far apart, so they flow on from one picture to the next without a jump. */
export const NUDGE = 1 / 16
/** Between two such pictures. turn: -1, 0 or 1. The first one turns a little and fades, then the next one comes from just beside its place. much: how well it is seen. */
export function between(from: Map<string, Span>, to: Map<string, Span>, turn: number, t: number): { spans: Map<string, Span>; much: number } {
  const first = t < 0.4, by = turn * NUDGE * (first ? -t : 1 - t), much = t >= 1 ? 1 : first ? 1 - t / 0.4 : (t - 0.4) / 0.6
  return { spans: by ? new Map([...(first ? from : to)].map(([id, [a, b]]) => [id, [a + by, b + by] as const])) : first ? from : to, much }
}
/** Which way it turns: inwards, outwards, or on along the row. */
export function wayTo(parts: { at: string }[], from: string, to: string): number {
  if (from === to) return 0
  const order = (at: string) => spans(parts).get(at)?.[0] ?? 0
  return Math.sign(deep(to) - deep(from) || order(to) - order(from)) || 1
}

/* ---- the ribs ---- */
type RGB = [number, number, number]
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
export const mix = (a: string, b: string, t: number): string => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}` }
/** The colours of one picture along the spiral: each part has its own in its middle, and it goes over into the next one. own: that of the part somebody is in. */
export interface Colours { inks: string[]; many: number; own: string }
export function colourAt({ inks, many, own }: Colours, x: number): string {
  if (x < 0 && own) return own
  const u = (x - Math.floor(x)) * many - 0.5, i = Math.floor(u), ink = (k: number) => inks[((k + many) % many) % inks.length]
  return mix(ink(i), ink(i + 1), u - i)
}
export interface Rib { d: string; colour: string; width: number; faint: number }
/** The ribs of the shell and its waves outside, as far as `reach` from the middle. They flow with it when it turns: at t of the way in the direction `turn`. */
export function ribs(p: Place, reach: number, from: Colours, to: Colours, turn: number, t: number, many: number): Rib[] {
  const first = -1.1 - Math.log(Math.max(1, reach / p.r)) / Math.log(SMALLER), out: Rib[] = [], TOGETHER = 3, moved = ((turn * t) % (TOGETHER / many)) + TOGETHER / many
  for (let k = Math.floor((first * many) / TOGETHER) * TOGETHER; k < 3.4 * many; k += TOGETHER) {
    const at = k / many - moved, m = at + 1 / many, a = colourAt(from, m + turn * t), b = colourAt(to, m - turn * (1 - t))
    out.push({
      d: Array.from({ length: TOGETHER }, (_, i) => wallPath(p, at + i / many, at > 1.2 ? TINY : FEW)).join(''), colour: t <= 0 ? a : t >= 1 ? b : mix(a, b, t),
      width: Math.max(0.3, Math.min(1.5, 1.25 * SMALLER ** (-0.62 * m))), faint: m < 0 ? Math.max(0.25, 0.62 + 0.25 * m) : 1,
    })
  }
  return out
}
