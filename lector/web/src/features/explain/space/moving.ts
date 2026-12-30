import { reduceMo } from '../cards/bridge'
import { LEVEL, mix } from './shell'
import { along, between, coloursOf, hidden, paint, SLIP, xyOf, type Paint, type Room, type Spot } from './flow'

/* Moves the living spiral: the ribs on a canvas, and the elements that float on them. It writes straight to the page, many times a second, so React does not
   take part. */

export interface Scene {
  room: Room; at: string; spots: Map<string, Spot>; ink: (id: string) => string; line: string; paper: string
  /** something is being written */
  busy: boolean
}
export interface Moving { show: (next: Scene) => void; hot: (id: string) => void; spin: (by: number) => void; end: () => void }
interface Floats { e: HTMLElement; one: string; disc: HTMLElement | null; name: HTMLElement | null; no: HTMLElement | null; full: HTMLElement | null }
const soft = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2), clamp = (x: number) => Math.max(0, Math.min(1, x))
const SMALL = 50, REST = 0.017, BUSY = 0.075

/** rested: everything has come to its place. */
export function moveOn(host: HTMLElement, canvas: HTMLCanvasElement, rested: () => void): Moving {
  const c = canvas.getContext('2d')!, still = reduceMo()
  let scene: Scene | null = null, from = new Map<string, Spot>(), to = new Map<string, Spot>(), now = new Map<string, Spot>(), t = 1, long = 1, started = 0, phase = 0,
    phase0 = 0, push = 0
  let time = 0, before = 0, id = 0, hot = '', els: Floats[] = [], slow = 0, odd = false, spun = 0, named = new Map<string, number>(), colour: Paint['colour'] = () => '#888'

  const colours = () => { if (scene) colour = coloursOf([...now].filter(([one, s]) => one !== scene!.at && one !== SLIP && s.o > 0.3
    && s.r > 2.6).map(([one, s]) => ({ x: along(s), ink: scene!.ink(one) })), scene.at ? scene.ink(scene.at) : mix(scene.line, scene.paper, 0.55)) }
  const place = () => {
    if (!scene) return
    const { room, at } = scene
    els.forEach(({ e, one, disc, name, no, full }, i) => {
      const s = now.get(one)
      if (!s || s.o < 0.02) { e.style.visibility = 'hidden'; return }
      /* they float a little; what is read, and what somebody is about to click, stands still */
      const floats = !still && t >= 1 && one !== at && one !== hot, spot = floats ? { ...s, a: s.a + 0.004 * Math.sin(time * 0.6 + i * 1.7),
        r: s.r + 0.022 * Math.sin(time * 0.9 + i * 2.3) } : s
      const [x, y, r] = xyOf(room.shell, spot), size = one === hot && one !== at ? r * 1.07 : r, large = r / room.big.r, small = clamp((0.6 - large) / 0.15), rim = -0.71 * size
      e.style.visibility = ''
      e.style.opacity = s.o.toFixed(3)
      e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`
      if (disc) { disc.style.setProperty('--fig', small.toFixed(3)); disc.style.setProperty('--line', `${((2 * SMALL) / size).toFixed(2)}px`); disc.style.transform = `translate(-50%,-50%) scale(${(size / SMALL).toFixed(4)})` }
      if (name) { name.style.transform = named.get(one) === -1 ? `translate(-50%,-100%) translateY(${(-2 - size).toFixed(1)}px)` : `translate(-50%,${(size - 4).toFixed(1)}px)`; name.style.opacity = (named.has(one) ? clamp((r - 10) / 6) * small : 0).toFixed(3) }
      if (no) { no.style.transform = `translate(-50%,-50%)${e.classList.contains('dot') ? '' : ` translate(${rim.toFixed(1)}px,${rim.toFixed(1)}px)`}`; no.style.opacity = (clamp((r - 9) / 2) * small).toFixed(3) }
      if (full) { full.style.transform = `translate(-50%,-50%) scale(${large.toFixed(4)}) translate(0,${room.text.dy.toFixed(1)}px)`; full.style.opacity = clamp((large - 0.5) / 0.35).toFixed(3) }
    })
  }
  /** Whose names can stand there, under their pictures (1) or over them (-1): the largest first, and none over another name or over somebody else's picture. */
  const names = ({ room, at }: Scene): Map<string, number> => {
    const out = new Map<string, number>()
    const all = els.flatMap(({ one, name }) => { const s = to.get(one); return s && s.o > 0.9 && one !== at ? [{ one, name, at: xyOf(room.shell, s) }] : [] }).sort((a,
      b) => b.at[2] - a.at[2])
    const taken = all.map(({ one, at: [x, y, r] }) => ({ one, l: x - r * 0.85, t: y - r * 0.9, w: r * 1.7, h: r * 1.7 })),
      [bx, by, br] = [room.big.x, room.big.y, room.big.r * 1.03]
    for (const { one, name, at: [x, y, r] } of all) {
      if (!name || r < 17) continue
      const w = name.offsetWidth, h = name.offsetHeight, l = x - w / 2
      for (const side of [1, -1]) {
        const t = side > 0 ? y + r - 4 : y - r - 2 - h, words = Math.hypot(Math.max(l - bx, 0, bx - l - w), Math.max(t - by, 0, by - t - h)) < br
        if (words || l < 2 || l + w > room.w - 2 || t < 2 || t + h > room.h - 1 || taken.some((q) => q.one !== one && l < q.l + q.w && q.l < l + w && t < q.t + q.h
          && q.t < t + h)) continue
        out.set(one, side)
        taken.push({ one: '', l, t, w, h })
        break
      }
    }
    return out
  }
  const draw = () => {
    if (!scene) return
    const { room, line, paper } = scene, lite = slow > 42, dpr = lite ? 1 : Math.min(2, devicePixelRatio || 1), w = Math.round(room.w * dpr), h = Math.round(room.h * dpr),
      at = hot ? now.get(hot) : undefined
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    paint(c, { room, dpr, phase, time, colour, line, paper, hot: at ? along(at) : null, lite })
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
      t = Math.min(1, (ms - started) / long)
      const e = soft(t)
      phase += push * e - phase0
      phase0 = push * e
      now = new Map([...to].map(([one, q]) => [one, t < 1 ? between(from.get(one)!, q, e) : q] as const).filter(([, q]) => t < 1 || q.o > 0))
      host.dataset.rests = String(t >= 1)
      colours()
      if (t >= 1) rested()
    }
    odd = !odd
    if (t < 1 || odd || Math.abs(spun) > 0.002) draw() // at rest half of the pictures are enough
    place()
  }
  if (!still) id = requestAnimationFrame(frame)
  return {
    show(next) {
      const was = scene, all = new Set([...next.spots.keys(), ...now.keys()]), jump = still || !was || was.room !== next.room
      scene = next
      els = [...host.querySelectorAll<HTMLElement>('.fl-d')].map((e) => ({ e, one: e.dataset.at!, disc: e.querySelector<HTMLElement>('.fl-b'), name: e.querySelector<HTMLElement>('.fl-n'), no: e.querySelector<HTMLElement>('.fl-no'), full: e.querySelector<HTMLElement>('.fl-full') }))
      to = new Map([...all].map((one) => [one, next.spots.get(one) ?? hidden(next.room, one, next.at)]))
      named = names(next)
      if (jump) { now = to; t = 1 } else {
        from = new Map([...all].map((one) => [one, now.get(one) ?? hidden(next.room, one, was.at)]))
        /* the ribs go along with whoever goes in or out */
        const inwards = was.at === '' || next.at.startsWith(`${was.at}.`) || !was.at.startsWith(next.at), lead = inwards ? next.at : was.at, a = from.get(lead), b = to.get(lead)
        push = was.at === next.at || !a || !b ? 0 : (a.a - b.a) / LEVEL
        phase0 = 0; t = 0; started = 0
        long = was.at === next.at ? 700 : Math.min(1700, 850 + 420 * Math.abs(push))
      }
      host.dataset.rests = String(t >= 1)
      if (t >= 1) { colours(); draw(); rested() }
      place()
    },
    hot(one) { hot = one; if (still) { draw(); place() } },
    spin(by) { spun = Math.max(-0.05, Math.min(0.05, spun + by)) },
    end() { cancelAnimationFrame(id) },
  }
}
