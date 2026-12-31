import { band, LEVEL, middle, mix, placeIn, SMALLER, wallPath, type Place } from './shell'
import { kidsOf, up, type Thing } from './things'
import { calm, clamp } from './view'

/* The living spiral: a shell that never stands still, with the parts floating on it. A log spiral looks the same after it has been turned and made larger by the
   right amount, so its ribs can flow outwards for ever and nothing ever jumps. Here are its places and its movement; Flow.tsx puts the words in.
   What is explained is one matter from the outside to the inside, so whoever goes on must not lose the line: the place where one reads never moves, and on the
   way from one part to the next only that part travels, straight and slowly. Everything else fades where it is. */

export interface Room {
  w: number; h: number; tall: boolean; shell: Place
  /** the disc with the words, and the room for them on it: how far its middle lies from that of the disc */
  big: { x: number; y: number; r: number }; text: { w: number; h: number; dy: number }
  /** the line above them, which says what this belongs to */
  from: { w: number; y: number }
  /** the place on the rim of the disc for the picture of what is read */
  seat: { x: number; y: number; r: number }
}
/** The words lie on a large disc at the mouth, the shell beside it, or below it on a narrow screen. */
export function roomOf(w: number, h: number): Room {
  const tall = w < 760 || w < h * 1.1
  if (tall) {
    /* only its lower edge can be seen there, so the words have the whole width */
    const wide = Math.min(w - 32, 620), end = h * 0.53, r = Math.max(wide * 0.95, end * 0.7), y = end - r, low = y + Math.sqrt(r * r - (wide / 2) ** 2) - 6,
      p = placeIn(w, Math.max(120, h - end - 14)), top = 36
    return { w, h, tall, big: { x: w / 2, y, r }, text: { w: wide, h: low - top, dy: (low + top) / 2 - y }, from: { w: wide, y: top - 6 }, seat: { x: w / 2, y: end, r: 24 },
      shell: { ...p, cy: p.cy + end - 4 } }
  }
  const r = Math.min(h / 2 - 16, w * 0.262), x = r + Math.max(18, w * 0.022), left = x + r * 0.93, p = placeIn(w - left, h), y = h / 2, a = -0.42
  return { w, h, tall, big: { x, y, r }, text: { w: r * 1.5, h: r * 1.28, dy: r * 0.05 }, from: { w: r * 1.12, y: y - r * 0.63 },
    seat: { x: x + r * Math.cos(a), y: y + r * Math.sin(a), r: clamp(r * 0.14, 26, 54) }, shell: { ...p, cx: p.cx + left } }
}

/** Where something is. u: its place along the spiral, 0 at the mouth and 1 a level further in. seat: 1 when it lies on the rim of the disc with the words.
 *  name: whether its name stands under it (1), over it (-1) or nowhere. */
export interface Spot { x: number; y: number; r: number; o: number; u: number; seat: number; dot: boolean; name: number }

/** What floats on the shell while somebody is at one thing: what lies in it, or its neighbours when there is nothing in it. */
export function rowOf(things: Thing[], at: string): Thing[] {
  const kids = kidsOf(things, at)
  return kids.length || !at ? kids : kidsOf(things, up(at)).filter((x) => x.at !== at)
}
/** The slip that asks for more: it lies first on the shell of a part in which nothing is written yet. */
export const SLIP = '+'
const FEW = 3, TINY = 6.5

/** Where everything is that can be seen from here, and what is one level around it. slip: there is something to ask for inside. */
export function spotsOf(things: Thing[], at: string, room: Room, slip = false): Map<string, Spot> {
  const { shell, big, seat } = room, out = new Map<string, Spot>(), row = rowOf(things, at).map((x) => x.at), all = slip ? [SLIP, ...row] : row, many = Math.max(FEW, all.length),
    inside = kidsOf(things, at).length > 0
  const lay = (id: string, a: number, b: number, most: number, part: number, dot: boolean) => {
    const m = middle(shell, a, b), r = Math.min(m.r * part, most)
    if (r > TINY) out.set(id, { x: m.x, y: m.y, r, o: 1, u: (a + b) / 2, seat: 0, dot, name: 0 })
  }
  all.forEach((id, i) => {
    lay(id, i / many, (i + 1) / many, big.r * 0.34, 0.8, false)
    const kids = inside ? kidsOf(things, id) : []
    kids.forEach((k, j) => lay(k.at, 1 + (i + j / kids.length) / many, 1 + (i + (j + 1) / kids.length) / many, 20, 0.62, true))
  })
  out.set(at, { ...seat, o: 1, u: -0.5, seat: 1, dot: false, name: 0 })
  return out
}

/* ---- from one to the next ---- */
/** How long it takes, and which part of that time is for what: first the old words go, then the new ones come. */
export const LONG = 1150
const GONE = 0.28, COMES = 0.32, THERE = 0.86
const share = (a: number, b: number, t: number) => a + (b - a) * t, soon = (t: number) => 1 - (1 - clamp(t)) ** 2
/** How well words can be seen at t of the way. line: the one above, with the sentence that was read last. It comes while that sentence goes, so the disc is never empty. */
export function wordsAt(a: number, b: number, t: number, line = false): number {
  const gone = line ? 0.06 : GONE, comes = line ? 0.06 : COMES
  return a === b ? b : b < a ? share(a, b, clamp(t / gone)) : share(a, b, soon((t - (a > 0.01 ? 0 : comes)) / (line ? 0.25 : THERE - comes)))
}
/** Which one travels: the one that was chosen comes from its place on the shell, or the one that somebody leaves goes back there. Never both. */
export function traveller(now: Map<string, Spot>, next: Map<string, Spot>, was: string, at: string): string {
  const comes = now.get(at), goes = now.get(was)
  if (was === at) return ''
  if (comes && comes.o > 0.5 && comes.seat < 1) return at
  return goes && goes.o > 0.5 && next.has(was) && !(comes && comes.o > 0.5) && !next.get(was)!.seat && isAround(at, was) ? was : ''
}
const isAround = (outer: string, inner: string) => up(inner) === outer
/** Where something is at t of the way. What does not travel leaves where it stands, and comes where it will stand. */
export function passing(a: Spot | undefined, b: Spot | undefined, t: number, travels: boolean): Spot | undefined {
  if (t >= 1) return b
  if (a && b) {
    const far = Math.hypot(a.x - b.x, a.y - b.y)
    if (travels || (far < 40 && a.dot === b.dot && a.seat === b.seat)) {
      /* a line that is bent a little, as a hand would draw it */
      const e = calm(clamp(t / THERE)), bend = 0.1 * Math.sin(Math.PI * e)
      return { ...b, x: share(a.x, b.x, e) + (a.y - b.y) * bend, y: share(a.y, b.y, e) + (b.x - a.x) * bend, r: a.r * (b.r / a.r) ** e, o: share(a.o, b.o, clamp(t / GONE)),
        seat: share(a.seat, b.seat, e),
        dot: false, name: b.seat ? a.name : b.name, ...(travels ? {} : { dot: b.dot, name: b.name }) }
    }
  }
  if (t < COMES) { const e = clamp(t / GONE); return a && { ...a, o: a.o * (1 - e), r: a.r * (1 - 0.06 * e) } }
  const e = soon((t - COMES) / (THERE - COMES))
  return b && { ...b, o: b.o * e, r: b.r * (0.94 + 0.06 * e) }
}
/** How far the ribs flow meanwhile, in levels: a breath in the direction in which somebody goes. A whole level would be more than a turn, and nobody can read then. */
export const breath = (was: string, at: string): number => (was === at ? 0 : at.split('.').length < was.split('.').length || !at ? -0.02 : 0.045)

/* ---- the ribs ---- */
const RIBS = 96, WAVE = 24, UNIT = 1000
let rib: Path2D | null = null
/** The colours along the shell: each part has its own around it, and it goes over into the next one. A table, so two of them can be mixed. */
const FINE = 60, FROM = -15
export function coloursOf(marks: { u: number; ink: string }[], own: string): string[] {
  const all = marks.filter((m) => m.u > -0.4 && m.u < 1.1).sort((a, b) => a.u - b.u)
  return Array.from({ length: FINE - FROM + 1 }, (_, k) => {
    if (!all.length) return own
    const v = (k + FROM) / FINE, i = all.findIndex((m) => m.u > v), a = i < 0 ? all.at(-1)! : i ? all[i - 1] : { u: -0.25, ink: own },
      b = i < 0 ? { u: all[0].u + 1, ink: all[0].ink } : all[i]
    return mix(a.ink, b.ink, clamp((v - a.u) / (b.u - a.u || 1)))
  })
}
export const colourOf = (table: string[], x: number): string => table[Math.round((x < -0.25 ? -0.25 : x >= 1 ? x - Math.floor(x) : x) * FINE) - FROM]
export interface Paint { room: Room; dpr: number; phase: number; time: number; colours: string[]; line: string; paper: string; /** where the mouse is,
  on the spiral */ hot: number | null; lite: boolean }
/** One picture of the shell. phase: how far the ribs have flowed; a whole number of them looks the same again. */
export function paint(c: CanvasRenderingContext2D, { room, dpr, phase, time, colours, line, paper, hot, lite }: Paint): void {
  const { w, h, shell: p } = room, reach = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.hypot(x - p.cx, y - p.cy))), step = lite ? 2 : 1
  const first = -1.1 - Math.log(Math.max(1, reach / p.r)) / Math.log(SMALLER)
  rib ??= new Path2D(wallPath({ cx: 0, cy: 0, r: UNIT }, 0))
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  c.lineCap = 'round'
  for (let k = Math.ceil(((first + phase) * RIBS) / step) * step; k < (3.3 + phase) * RIBS; k += step) {
    const x = k / RIBS - phase, s = (p.r * SMALLER ** -x) / UNIT, a = 2 * Math.PI * LEVEL * x, wall = k % WAVE === 0, cos = Math.cos(a) * s * dpr, sin = Math.sin(a) * s * dpr
    const swell = 1 + 0.42 * Math.sin((k * 2 * Math.PI) / WAVE + time * 0.9), near = hot == null ? 0 : Math.exp(-(((x - hot + 0.12) / 0.1) ** 2))
    c.setTransform(cos, sin, -sin, cos, p.cx * dpr, p.cy * dpr)
    c.globalAlpha = x < 0 ? Math.max(0.34, 0.8 + 0.3 * x) : 1
    c.strokeStyle = wall ? line : colourOf(colours, x)
    c.lineWidth = (wall ? Math.max(0.7, 2.3 * SMALLER ** (-0.5 * x)) : Math.max(0.3, Math.min(1.9, (1.25 * swell + 1.1 * near) * SMALLER ** (-0.62 * x)))) / s
    c.stroke(rib)
  }
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.globalAlpha = 1
  c.fillStyle = paper
  c.fill(new Path2D(band(p, first, 4, 1, 1.045)))
  c.fillStyle = line
  c.fill(new Path2D(band(p, first, 4, 0.985, 1.003)))
}
