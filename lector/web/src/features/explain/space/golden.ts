import { reduceMo } from '../cards/bridge'
import { calm, clamp } from './view'

/* The golden spiral of squares: each is smaller than the one before by the golden ratio and turned by a quarter, so all of them together are the same picture
   again. Going on by one turns and enlarges everything by just that. Golden.tsx puts the words in. */
const PHI = (1 + Math.sqrt(5)) / 2
export interface Squares { w: number; h: number; /** the side of the largest square */ side: number; first: [number, number]; pole: [number, number] }
export function squaresIn(w: number, h: number): Squares {
  const land = w > h, side = land ? Math.min(h - 16, (w - 16) / PHI) : Math.min(w - 12, (h - 12) / PHI), q = 1 / PHI
  const x = (w - (land ? side * PHI : side)) / 2, y = (h - (land ? side : side * PHI)) / 2, first: [number, number] = [x + side / 2, y + side / 2]
  const second = land ? [x + side + (side * q) / 2, y + (side * q) / 2] : [x + side - (side * q) / 2, y + side + (side * q) / 2]
  /* the point that stays where it is when the first square is turned and made smaller into the second one */
  const a = second[0] + first[1] * q, b = second[1] - first[0] * q, d = 1 + q * q
  return { w, h, side, first, pole: [(a - q * b) / d, (b + q * a) / d] }
}
/** Where a square lies that is j places after the first one: its middle, how large it is, and by how much it is turned. */
export interface Square { x: number; y: number; z: number; a: number }
export function squareAt({ first, pole }: Squares, j: number): Square {
  const z = PHI ** -j, a = (j * Math.PI) / 2, dx = first[0] - pole[0], dy = first[1] - pole[1]
  return { x: pole[0] + z * (dx * Math.cos(a) - dy * Math.sin(a)), y: pole[1] + z * (dx * Math.sin(a) + dy * Math.cos(a)), z, a }
}
/** o: how well it can be seen. curl: the same for the line that is bent through it. */
export interface Seen extends Square { o: number; curl: number }
const GONE = 0.28, COMES = 0.32, THERE = 0.86, inSight = (z: number, side: number) => z * side >= 9 && z <= 60
/** Which square moves when somebody goes from one to another: the one that becomes the first, or the one that was it and goes back among the others. */
export const mover = (from: number, to: number): number => Math.max(from, to)
/** Square i on the way from one to another, at t of it. The squares do not turn, or nobody would know up from down: one grows or shrinks, on a straight line, and
 *  the others go where they lie and come where they will lie. */
export function steppingAt(it: Squares, i: number, from: number, to: number, t: number): Seen | null {
  const a = squareAt(it, i - from), b = squareAt(it, i - to), late = clamp((t - COMES) / (THERE - COMES))
  if (i === mover(from, to) && inSight(a.z, it.side) && inSight(b.z, it.side)) {
    const e = calm(clamp(t / THERE)), one = (p: number, q: number) => p + (q - p) * e
    return { x: one(a.x, b.x), y: one(a.y, b.y), z: a.z * (b.z / a.z) ** e, a: e < 0.5 ? a.a : b.a, o: 1, curl: Math.abs(1 - 2 * e) }
  }
  if (t < COMES) return i < from ? null : { ...a, o: 1 - clamp(t / GONE), curl: 1 }
  return i < to ? null : { ...b, o: 1 - (1 - late) ** 2, curl: 1 }
}
export interface Spiral { show: (squares: Squares, to: number) => void; slide: (by: number) => void; end: () => void }

/** go: somebody has turned the wheel so far that another square is the first one. */
export function spiral(host: HTMLElement, go: (i: number) => void): Spiral {
  let it: Squares | null = null, at = 0, to = 0, step: { from: number; t: number } | null = null, id = 0, wait = 0, began: number | null = null,
    els: { field: HTMLElement; words: HTMLElement; full: HTMLElement; few: HTMLElement; name: HTMLElement }[] = []
  /** While the wheel turns it, or a finger, it goes round under the hand. */
  const turning = (i: number): Seen | null => { const j = i - at, q = squareAt(it!, j); return inSight(q.z, it!.side) ? { ...q, o: clamp(1 + (j + 0.15) * 1.6), curl: 1 } : null }
  const draw = () => {
    if (!it) return
    const { side } = it, seen = (px: number) => clamp((px - 10.5) / 1.8)
    els.forEach(({ field, words, full, few, name }, i) => {
      const s = step ? steppingAt(it!, i, step.from, to, step.t) : turning(i), off = !s || !inSight(s.z, side)
      field.style.display = words.style.display = off ? 'none' : ''
      if (off) return
      const { x, y, z, a, o, curl } = s, put = `translate(${(x - side / 2).toFixed(2)}px,${(y - side / 2).toFixed(2)}px)`, large = clamp((z - 0.76) / 0.18), away = clamp((z - 0.63) / 0.1), small = side * 0.075 * z, first = step && i === mover(step.from, to)
      field.style.transform = `${put} rotate(${a}rad) scale(${z})`
      field.style.setProperty('--line', `${(clamp(z * 6, 0.5, 1.5) / z).toFixed(3)}px`)
      field.style.setProperty('--arc', `${(2.2 / z).toFixed(3)}px`)
      field.style.setProperty('--curl', curl.toFixed(3))
      field.style.zIndex = first ? '1' : ''
      words.style.zIndex = first ? '2' : ''
      words.style.transform = `${put} scale(${z})`
      field.style.opacity = step ? o.toFixed(3) : ''
      words.style.opacity = o.toFixed(3)
      full.style.opacity = large.toFixed(3)
      full.style.visibility = large < 0.02 ? 'hidden' : ''
      few.style.opacity = ((1 - away) * seen(small * 0.72)).toFixed(3)
      name.style.opacity = seen(small * 0.72).toFixed(3)
    })
  }
  const stand = () => { cancelAnimationFrame(id); at = to; step = null; draw(); host.dataset.rests = 'true' }
  const move = () => {
    cancelAnimationFrame(id)
    if (reduceMo() || at === to) { stand(); return }
    /* what the hand has left half way goes on to its place; whoever chooses a square sees only that one move */
    const from = at, half = !Number.isInteger(from), long = half ? 600 : 1150
    let start = 0
    host.dataset.rests = 'false'
    const frame = (ms: number) => {
      start ||= ms
      const t = clamp((ms - start) / long)
      if (t >= 1) { stand(); return }
      if (half) at = from + (to - from) * calm(t); else { step = { from, t }; if (t > 0.4) at = to }
      draw()
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
  }
  const settle = () => {
    const by = at - (began ?? at), next = clamp(by > 0.12 ? Math.ceil(at - 0.12) : by < -0.12 ? Math.floor(at + 0.12) : Math.round(at), 0, els.length - 1)
    began = null
    if (next === to) move(); else go(next)
  }
  return {
    show(squares, next) {
      const first = !it || it.w !== squares.w || it.h !== squares.h || host.querySelectorAll('.gd-w').length !== els.length, pick = (e: Element, name: string) => e.querySelector<HTMLElement>(name)!
      it = squares; to = next
      const fields = [...host.querySelectorAll<HTMLElement>('.gd-q')]
      els = [...host.querySelectorAll<HTMLElement>('.gd-w')].map((words, i) => ({ field: fields[i], words, full: pick(words, '.gd-full'), few: pick(words, '.gd-few'), name: pick(words, '.gd-few b') }))
      if (first) stand(); else move()
    },
    slide(by) {
      cancelAnimationFrame(id)
      step = null
      began ??= at
      at = clamp(at + by, -0.25, els.length - 0.75)
      draw()
      clearTimeout(wait)
      wait = window.setTimeout(settle, 150)
    },
    end() { cancelAnimationFrame(id); clearTimeout(wait) },
  }
}
