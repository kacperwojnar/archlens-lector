import { band, LEVEL, middle, mix, MOUTH, placeIn, SMALLER, wallPath, type Place } from './shell'
import { depth, isIn, kidsOf, up, type Thing } from './things'

/* The living spiral: a shell that never stands still, with the parts floating on it. A log spiral looks the same after it has been turned and made larger by the
   right amount, so its ribs can flow outwards for ever and nothing ever jumps. Here are its places and its movement; Flow.tsx puts the words in. */

export interface Room {
  w: number; h: number; tall: boolean; shell: Place
  /** the disc with the words, and the room for them on it: how far its middle lies from that of the disc */
  big: { x: number; y: number; r: number }; text: { w: number; h: number; dy: number }
}
/** The words lie on a large disc at the mouth, the shell beside it, or below it on a narrow screen. */
export function roomOf(w: number, h: number): Room {
  const tall = w < 760 || w < h * 1.1
  if (tall) {
    /* only its lower edge can be seen there, so the words have the whole width */
    const wide = Math.min(w - 32, 620), end = h * 0.53, r = Math.max(wide * 0.95, end * 0.7), y = end - r, low = y + Math.sqrt(r * r - (wide / 2) ** 2) - 6,
      p = placeIn(w, Math.max(120, h - end - 14))
    return { w, h, tall, big: { x: w / 2, y, r }, text: { w: wide, h: low - 12, dy: (low + 12) / 2 - y }, shell: { ...p, cy: p.cy + end - 4 } }
  }
  const r = Math.min(h / 2 - 16, w * 0.262), x = r + Math.max(18, w * 0.022), left = x + r * 0.93, p = placeIn(w - left, h)
  return { w, h, tall, big: { x, y: h / 2, r }, text: { w: r * 1.5, h: r * 1.4, dy: 0 }, shell: { ...p, cx: p.cx + left } }
}

/** Where something is, seen from the middle of the shell: turns around it, and the logarithms of its distance and of its own radius. A straight line between
 *  two such places is a way along the spiral. */
export interface Spot { a: number; l: number; r: number; o: number }
const spotAt = ({ cx, cy }: Place, x: number, y: number, r: number, near: number): Spot => {
  const a = Math.atan2(y - cy, x - cx) / (2 * Math.PI)
  return { a: a + Math.round(near - a), l: Math.log(Math.hypot(x - cx, y - cy)), r: Math.log(r), o: 1 }
}
export const between = (p: Spot, q: Spot, t: number): Spot => ({ a: p.a + (q.a - p.a) * t, l: p.l + (q.l - p.l) * t, r: p.r + (q.r - p.r) * t, o: p.o + (q.o - p.o) * t })
export const xyOf = ({ cx, cy }: Place, s: Spot): [number, number, number] => { const d = Math.exp(s.l),
  a = s.a * 2 * Math.PI; return [cx + d * Math.cos(a), cy + d * Math.sin(a), Math.exp(s.r)] }
/** The place on the spiral as shell.ts counts it: 0 at the mouth, 1 a level further in. */
const HERE = MOUTH + 0.2
export const along = (s: Spot): number => (s.a - HERE) / LEVEL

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
  const { shell, big } = room, out = new Map<string, Spot>(), row = rowOf(things, at).map((x) => x.at), all = slip ? [SLIP, ...row] : row, many = Math.max(FEW, all.length),
    inside = kidsOf(things, at).length > 0
  const lay = (id: string, a: number, b: number, most: number, part: number) => {
    const m = middle(shell, a, b), r = Math.min(m.r * part, most)
    if (r > TINY) out.set(id, spotAt(shell, m.x, m.y, r, HERE + LEVEL * ((a + b) / 2)))
  }
  all.forEach((id, i) => {
    lay(id, i / many, (i + 1) / many, big.r * 0.34, 0.8)
    const kids = inside ? kidsOf(things, id) : []
    kids.forEach((k, j) => lay(k.at, 1 + (i + j / kids.length) / many, 1 + (i + (j + 1) / kids.length) / many, 20, 0.62))
  })
  out.set(at, spotAt(shell, big.x, big.y, big.r, room.tall ? 0.75 : 0.5))
  return out
}
/** Where something waits that is not in sight: outside, when somebody has gone past it, otherwise deep in the middle. */
export function hidden(room: Room, id: string, at: string): Spot {
  const outside = id !== SLIP && (isIn(at, id) || !isIn(id, at)) && depth(id) <= depth(at)
  return outside ? { a: room.tall ? 0.35 : 0.05, l: Math.log(Math.hypot(room.w, room.h) * 0.95), r: Math.log(room.big.r * 1.5), o: 0 }
    : { a: HERE + LEVEL * 2.3, l: Math.log(room.shell.r * SMALLER ** -2.3), r: Math.log(3), o: 0 }
}

/* ---- the ribs ---- */
const RIBS = 96, WAVE = 24, UNIT = 1000
let rib: Path2D | null = null
/** The colours along the shell: each part has its own around it, and it goes over into the next one. */
export function coloursOf(marks: { x: number; ink: string }[], own: string): (x: number) => string {
  const all = marks.filter((m) => m.x > -0.4 && m.x < 1.1).sort((a, b) => a.x - b.x)
  if (!all.length) return () => own
  const seen = new Map<number, string>()
  return (x) => {
    const u = Math.round((x < -0.25 ? -0.25 : x >= 1 ? x - Math.floor(x) : x) * 60), known = seen.get(u)
    if (known) return known
    const v = u / 60, i = all.findIndex((m) => m.x > v), a = i < 0 ? all.at(-1)! : i ? all[i - 1] : { x: -0.25, ink: own },
      b = i < 0 ? { x: all[0].x + 1, ink: all[0].ink } : all[i]
    const c = mix(a.ink, b.ink, Math.max(0, Math.min(1, (v - a.x) / (b.x - a.x || 1))))
    seen.set(u, c)
    return c
  }
}
export interface Paint { room: Room; dpr: number; phase: number; time: number; colour: (x: number) => string; line: string; paper: string; /** where the mouse is,
  on the spiral */ hot: number | null; lite: boolean }
/** One picture of the shell. phase: how far the ribs have flowed; a whole number of them looks the same again. */
export function paint(c: CanvasRenderingContext2D, { room, dpr, phase, time, colour, line, paper, hot, lite }: Paint): void {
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
    c.strokeStyle = wall ? line : colour(x)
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
