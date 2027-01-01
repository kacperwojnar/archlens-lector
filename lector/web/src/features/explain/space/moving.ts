import { reduceMo } from '../cards/bridge'
import { mix } from './shell'
import { breath, coloursOf, LONG, paint, passing, SLIP, traveller, wordsAt, type Room, type Spot } from './flow'
import { calm, clamp } from './view'

/* Moves the living spiral: the ribs on a canvas, and the elements that float on them. It writes straight to the page, many times a second, so React does not
   take part. */

export interface Scene {
  room: Room; at: string; spots: Map<string, Spot>; ink: (id: string) => string; line: string; paper: string
  /** the words that are read there, by their data-words */
  words: string[]
  /** something is being written */
  busy: boolean
}
export interface Moving { show: (next: Scene) => void; hot: (id: string) => void; spin: (by: number) => void; end: () => void }
interface Floats { e: HTMLElement; one: string; disc: HTMLElement | null; name: HTMLElement | null; no: HTMLElement | null }
const SMALL = 50, REST = 0.017, BUSY = 0.04

/** Whose names can stand there, under their pictures (1) or over them (-1): the largest first, and none over another name or over somebody else's picture. */
function nameThem(els: Floats[], { room, at, spots }: Scene): void {
  const all = els.flatMap(({ one, name }) => { const s = spots.get(one); return s && !s.dot && one !== at ? [{ one, name, s }] : [] }).sort((a, b) => b.s.r - a.s.r)
  const around = (one: string, { x, y, r }: { x: number; y: number; r: number }) => ({ one, l: x - r * 0.85, t: y - r * 0.9, w: r * 1.7, h: r * 1.7 })
  const taken = [...spots].map(([one, s]) => around(one, s)), { x: bx, y: by } = room.big, br = room.big.r * 1.03
  for (const { one, name, s } of all) {
    s.name = 0
    if (!name || s.r < 17) continue
    const w = name.offsetWidth, h = name.offsetHeight, l = s.x - w / 2
    for (const side of [1, -1]) {
      const t = side > 0 ? s.y + s.r - 4 : s.y - s.r - 2 - h, words = Math.hypot(Math.max(l - bx, 0, bx - l - w), Math.max(t - by, 0, by - t - h)) < br
      if (words || l < 2 || l + w > room.w - 2 || t < 2 || t + h > room.h - 1 || taken.some((q) => q.one !== one && l < q.l + q.w && q.l < l + w && t < q.t + q.h
        && q.t < t + h)) continue
      s.name = side
      taken.push({ one: '', l, t, w, h })
      break
    }
  }
}

/** rested: everything has come to its place. */
export function moveOn(host: HTMLElement, canvas: HTMLCanvasElement, rested: () => void): Moving {
  const c = canvas.getContext('2d')!, still = reduceMo()
  let scene: Scene | null = null, els: Floats[] = [], from = new Map<string, Spot>(), now = new Map<string, Spot>(), goes = '', t = 1, started = 0
  let words: { e: HTMLElement; key: string }[] = [], read0 = new Map<string, number>(), read = new Map<string, number>(), inks0: string[] = [], inks1: string[] = [],
    inks: string[] = []
  let time = 0, before = 0, id = 0, hot = '', slow = 0, odd = false, spun = 0, phase = 0, push = 0, pushed = 0
  const held = new Map<string, number>()

  const place = () => {
    if (!scene) return
    words.forEach(({ e, key }) => { const o = read.get(key) ?? 0; e.style.opacity = o.toFixed(3); e.style.visibility = o < 0.01 ? 'hidden' : '' })
    els.forEach(({ e, one, disc, name, no }, i) => {
      const s = now.get(one)
      if (!s || s.o < 0.02) { e.style.visibility = 'hidden'; return }
      /* they float a little; what somebody is about to click comes to rest, and what is read lies still */
      const hold = still ? Number(one === hot) : share(held.get(one) ?? 0, Number(one === hot), 0.12), free = still || s.dot ? 0 : (1 - hold) * (1 - s.seat)
      held.set(one, hold)
      const x = s.x + free * 2.6 * Math.sin(time * 0.6 + i * 1.7), y = s.y + free * 2.6 * Math.cos(time * 0.5 + i * 2.3), size = s.r * (1 + 0.06 * hold * (1 - s.seat)),
        rim = -0.71 * size, own = clamp(1 - s.seat * 5)
      e.style.visibility = ''
      e.style.opacity = s.o.toFixed(3)
      e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`
      e.dataset.dot = String(s.dot)
      if (disc) { disc.style.setProperty('--line', `${((2 * SMALL) / size).toFixed(2)}px`); disc.style.transform = `translate(-50%,-50%) scale(${(size / SMALL).toFixed(4)})` }
      if (name) {
        name.style.transform = s.name < 0 ? `translate(-50%,-100%) translateY(${(-2 - size).toFixed(1)}px)` : `translate(-50%,${(size - 4).toFixed(1)}px)`
        name.style.opacity = (s.name && !s.dot ? own : 0).toFixed(3)
      }
      if (no) { no.style.transform = `translate(-50%,-50%)${s.dot ? '' : ` translate(${rim.toFixed(1)}px,${rim.toFixed(1)}px)`}`; no.style.opacity = (clamp((s.r - 9) / 2) * own).toFixed(3) }
    })
  }
  const draw = () => {
    if (!scene) return
    const { room, line, paper } = scene, lite = slow > 42, dpr = lite ? 1 : Math.min(2, devicePixelRatio || 1), w = Math.round(room.w * dpr), h = Math.round(room.h * dpr),
      at = now.get(hot)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    paint(c, { room, dpr, phase, time, colours: inks, line, paper, hot: at && !at.seat ? at.u : null, lite })
  }
  const settle = () => {
    const { spots, words: keys } = scene!, e = calm(t)
    now = new Map([...new Set([...from.keys(), ...spots.keys()])].flatMap((one) => { const s = passing(from.get(one), spots.get(one), t,
      one === goes); return s ? [[one, s] as const] : [] }))
    read = new Map(words.map(({ key }) => [key, wordsAt(read0.get(key) ?? 0, Number(keys.includes(key)), t, key.startsWith('^'))]))
    inks = t >= 1 || !inks0.length ? inks1 : inks1.map((x, k) => mix(inks0[k], x, e))
    host.dataset.rests = String(t >= 1)
  }
  const frame = (ms: number) => {
    id = requestAnimationFrame(frame)
    const gap = Math.min(100, ms - (before || ms))
    before = ms
    if (!scene) return
    slow += (gap - slow) * 0.05
    time += gap / 1000
    phase += ((scene.busy ? BUSY : REST) * gap) / 1000 + spun * 0.12
    spun *= 0.88
    if (t < 1) {
      started ||= ms
      t = Math.min(1, (ms - started) / LONG)
      phase += push * calm(t) - pushed
      pushed = push * calm(t)
      settle()
      if (t >= 1) rested()
    }
    odd = !odd
    if (t < 1 || odd || Math.abs(spun) > 0.002) draw() // at rest half of the pictures are enough
    place()
  }
  if (!still) id = requestAnimationFrame(frame)
  return {
    show(next) {
      const was = scene, jump = still || !was || was.room !== next.room
      scene = next
      els = [...host.querySelectorAll<HTMLElement>('.fl-d')].map((e) => ({ e, one: e.dataset.at!, disc: e.querySelector<HTMLElement>('.fl-b'), name: e.querySelector<HTMLElement>('.fl-n'), no: e.querySelector<HTMLElement>('.fl-no') }))
      words = [...host.querySelectorAll<HTMLElement>('[data-words]')].map((e) => ({ e, key: e.dataset.words! }))
      nameThem(els, next)
      /* whoever turns round on the way goes on from where everything is */
      from = now; read0 = read; inks0 = inks
      inks1 = coloursOf([...next.spots].filter(([one, s]) => !s.seat && one !== SLIP).map(([one, s]) => ({ u: s.u, ink: next.ink(one) })),
        next.at ? next.ink(next.at) : mix(next.line, next.paper, 0.55))
      goes = was ? traveller(now, next.spots, was.at, next.at) : ''
      push = was ? breath(was.at, next.at) : 0
      pushed = 0; started = 0; t = jump ? 1 : 0
      settle()
      if (t >= 1) { draw(); rested() }
      place()
    },
    hot(one) { hot = one; if (still) { draw(); place() } },
    spin(by) { spun = clamp(spun + by, -0.02, 0.02) },
    end() { cancelAnimationFrame(id) },
  }
}
const share = (a: number, b: number, t: number) => a + (b - a) * t
