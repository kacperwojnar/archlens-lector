import { reduceMo } from '../cards/bridge'
import { isIn, kidsOf, thingAt, up, type Thing } from './things'

/* The plane on which every part lies inside the one it belongs to, and the camera over it. Zoom.tsx puts the words in. */

/** Where a page lies on the plane, and how large it is there: 1 is the whole. slot: its size inside the page around it. */
export interface Page { x: number; y: number; a: number; slot: number; outer: number }
export interface Plane { w: number; h: number; /** the page, without the rim around it */ pw: number; ph: number; m: number; narrow: boolean; pages: Map<string, Page> }
const GAP = 0.035

/** The places of the parts on their page: [left, top] in its own measure, their size, and the room that is left for its words. They stand beside the words, or
 *  under them on a narrow screen; many of them in two lines. */
export function slotsOf(many: number, narrow: boolean): { size: number; at: [number, number][]; text: [number, number, number, number] } {
  if (!many) return { size: 0, at: [], text: [0.06, 0.05, 0.88, 0.9] }
  const lines = many > 4 ? 2 : 1, line = Math.ceil(many / lines), most = narrow ? Math.max(line, 3) : line
  const size = Math.min(many === 1 && !narrow ? 0.4 : 0.32, (1 - GAP * (most + 1)) / most), all = lines * (size + GAP) - GAP
  const at = Array.from({ length: many }, (_, i): [number, number] => {
    const own = Math.floor(i / line), here = own < lines - 1 ? line : many - line * own, first = (1 - here * (size + GAP) + GAP) / 2 + (i % line) * (size + GAP),
      deep = 1 - GAP * 0.65 - all + own * (size + GAP)
    return narrow ? [first, deep] : [deep, first]
  })
  return { size, at, text: narrow ? [0.05, 0.03, 0.9, 1 - all - 0.075] : [0.045, 0.04, 1 - all - 0.045 - GAP * 2, 0.92] }
}
export function planeOf(things: Thing[], w: number, h: number): Plane {
  const narrow = w < 700, m = narrow ? 9 : 16, plane: Plane = { w, h, pw: w - 2 * m, ph: h - 2 * m, m, narrow, pages: new Map() }
  const lay = (at: string, x: number, y: number, a: number, slot: number, outer: number) => {
    const kids = kidsOf(things, at), { size, at: places } = slotsOf(kids.length, narrow)
    plane.pages.set(at, { x, y, a, slot, outer })
    kids.forEach((k, i) => lay(k.at, x + a * places[i][0] * plane.pw, y + a * places[i][1] * plane.ph, a * size, size, slot))
  }
  lay('', 0, 0, 1, 1, 1)
  return plane
}

/** What the camera sees: the middle of it, and how wide it is on the plane. */
export interface Eye { x: number; y: number; w: number }
export const restAt = ({ pages, pw, ph, w }: Plane, at: string): Eye => { const { x, y, a } = pages.get(at) ?? pages.get('')!; return { x: x + (a * pw) / 2, y: y + (a * ph) / 2, w: a * w } }
/** From one view to another on the way that looks shortest: out a little, across, and in again (van Wijk and Nuij, 2003). */
export function flight(a: Eye, b: Eye): { long: number; at: (t: number) => Eye } {
  const r = 1.3, r2 = r * r, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy)
  if (d < 1e-6 * a.w) { const S = Math.log(b.w / a.w) / r; return { long: Math.abs(S), at: (t) => ({ x: a.x + t * dx, y: a.y + t * dy, w: a.w * Math.exp(r * t * S) }) } }
  const turn = (w: number, sign: number) => { const q = (b.w ** 2 - a.w ** 2 + sign * r2 * r2 * d * d) / (2 * w * r2 * d); return Math.log(Math.sqrt(q * q + 1) - q) }
  const r0 = turn(a.w, 1), S = (turn(b.w, -1) - r0) / r
  return { long: S, at: (t) => { const s = t * S, u = (a.w / (r2 * d)) * (Math.cosh(r0) * Math.tanh(r * s + r0) - Math.sinh(r0)); return { x: a.x + u * dx, y: a.y + u * dy,
    w: (a.w * Math.cosh(r0)) / Math.cosh(r * s + r0) } } }
}

interface Faces { e: HTMLElement; at: string; page: HTMLElement; full: HTMLElement; card: HTMLElement; no: HTMLElement }
export interface Camera { show: (things: Thing[], plane: Plane, at: string) => void; closer: (by: number, x: number, y: number) => void; end: () => void }
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))

/** go: somebody has zoomed so far that another page fills the screen. */
export function camera(host: HTMLElement, go: (at: string) => void): Camera {
  let things: Thing[] = [], plane: Plane | null = null, at = '', eye: Eye = { x: 0, y: 0, w: 1 }, els: Faces[] = [], id = 0, wait = 0, began: number | null = null
  const draw = () => {
    if (!plane) return
    const { w, h, pw, ph, pages } = plane, k = w / eye.w
    for (const { e, at: one, page, full, card, no } of els) {
      const q = pages.get(one)
      if (!q) continue
      const z = q.a * k, x = w / 2 + (q.x - eye.x) * k, y = h / 2 + (q.y - eye.y) * k, seen = z > 0.028 && x < w && y < h && x + z * pw > 0 && y + z * ph > 0
      e.style.display = seen ? '' : 'none'
      if (!seen) continue
      const put = (it: HTMLElement, own: number, much: number) => { it.style.visibility = much < 0.01 ? 'hidden' : ''; it.style.opacity = much.toFixed(3); it.style.transform = `scale(${(z / own).toFixed(4)})` }
      e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`
      page.style.width = `${(pw * z).toFixed(1)}px`
      page.style.height = `${(ph * z).toFixed(1)}px`
      put(full, 1, Math.min(clamp((z - 0.5) / 0.28), clamp((2.4 - z) / 0.9)))
      /* its name can be read when the page around it is open, and its number from one page further out */
      const near = z / q.slot, far = near / q.outer
      put(card, q.slot, one ? Math.min(clamp((near - 0.55) / 0.3), clamp((0.62 - z) / 0.16)) : 0)
      put(no, q.slot * q.outer, one ? Math.min(clamp((far - 0.55) / 0.3), clamp((0.8 - near) / 0.25)) : 0)
    }
  }
  const fly = () => {
    cancelAnimationFrame(id)
    if (!plane) return
    const to = restAt(plane, at), way = flight(eye, to), long = clamp(260 + 430 * way.long, 300, 1500)
    host.dataset.rests = 'false'
    let start = 0
    const frame = (ms: number) => {
      start ||= ms
      const t = clamp((ms - start) / long)
      eye = t < 1 ? way.at(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) : to
      draw()
      if (t < 1) id = requestAnimationFrame(frame); else host.dataset.rests = 'true'
    }
    if (reduceMo() || way.long < 1e-4) { eye = to; draw(); host.dataset.rests = 'true' } else id = requestAnimationFrame(frame)
  }
  /** The innermost page under a point that is at least so large on the screen. */
  const under = (x: number, y: number, least: number): string => {
    const { w, h, pw, ph, pages } = plane!, k = w / eye.w, X = eye.x + (x - w / 2) / k, Y = eye.y + (y - h / 2) / k
    const hit = (one: string) => { const q = pages.get(one)!; return X >= q.x && Y >= q.y && X <= q.x + q.a * pw && Y <= q.y + q.a * ph && q.a * k >= least }
    let one = ''
    for (let kid = kidsOf(things, one).find((x) => hit(x.at)); kid; kid = kidsOf(things, one).find((x) => hit(x.at))) one = kid.at
    return one
  }
  const settle = (x: number, y: number) => {
    if (!plane || began == null) return
    const much = began / eye.w, near = under(x, y, 0.3)
    let to = at
    began = null
    if (much > 1.1 && isIn(near, at)) to = near
    if (much < 0.92) { to = up(at); while (to && (plane.pages.get(to)!.a * plane.w) / eye.w < 0.5) to = up(to) }
    if (to === at) fly(); else go(to)
  }
  return {
    show(all, next, where) {
      const first = !plane || plane.w !== next.w || plane.h !== next.h
      things = all; plane = next; at = thingAt(all, where).at
      els = [...host.querySelectorAll<HTMLElement>('.zm-p')].map((e) => { const [page, full, card, no] = [...e.children] as HTMLElement[]; return { e, at: e.dataset.at!, page, full, card, no } })
      if (first) { cancelAnimationFrame(id); eye = restAt(plane, at); draw(); host.dataset.rests = 'true' } else fly()
    },
    closer(by, x, y) {
      if (!plane) return
      cancelAnimationFrame(id)
      const least = restAt(plane, under(x, y, 0.12)).w * 0.92, w = clamp(eye.w / by, least, plane.w * 1.15), g = 1 - w / eye.w
      began ??= eye.w
      eye = { x: eye.x + ((x - plane.w / 2) / plane.w) * eye.w * g, y: eye.y + ((y - plane.h / 2) / plane.w) * eye.w * g, w }
      draw()
      clearTimeout(wait)
      wait = window.setTimeout(() => settle(x, y), 170)
    },
    end() { cancelAnimationFrame(id); clearTimeout(wait) },
  }
}
