import { reduceMo } from '../cards/bridge'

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
export interface Spiral { show: (squares: Squares, to: number) => void; slide: (by: number) => void; end: () => void }
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))

/** go: somebody has turned the wheel so far that another square is the first one. */
export function spiral(host: HTMLElement, go: (i: number) => void): Spiral {
  let it: Squares | null = null, at = 0, to = 0, id = 0, wait = 0, began: number | null = null,
    els: { field: HTMLElement; words: HTMLElement; full: HTMLElement; few: HTMLElement; name: HTMLElement }[] = []
  const draw = () => {
    if (!it) return
    const { side, first, pole } = it, dx = first[0] - pole[0], dy = first[1] - pole[1], seen = (px: number) => clamp((px - 10.5) / 1.8)
    els.forEach(({ field, words, full, few, name }, i) => {
      const j = i - at, z = PHI ** -j, off = z * side < 9 || z > 60, a = (j * Math.PI) / 2
      field.style.display = words.style.display = off ? 'none' : ''
      if (off) return
      const x = pole[0] + z * (dx * Math.cos(a) - dy * Math.sin(a)), y = pole[1] + z * (dx * Math.sin(a) + dy * Math.cos(a)), put = `translate(${(x - side / 2).toFixed(2)}px,${(y - side / 2).toFixed(2)}px)`
      const large = clamp((z - 0.72) / 0.2), small = side * 0.075 * z
      field.style.transform = `${put} rotate(${a}rad) scale(${z})`
      field.style.setProperty('--line', `${(clamp(z * 6, 0.5, 1.5) / z).toFixed(3)}px`)
      field.style.setProperty('--arc', `${(2.2 / z).toFixed(3)}px`)
      words.style.transform = `${put} scale(${z})`
      words.style.opacity = clamp(1 + (j + 0.15) * 1.6).toFixed(3)
      full.style.opacity = large.toFixed(3)
      full.style.visibility = large < 0.02 ? 'hidden' : ''
      few.style.opacity = ((1 - large) * seen(small * 0.72)).toFixed(3)
      name.style.opacity = seen(small * 0.72).toFixed(3)
    })
  }
  const move = () => {
    cancelAnimationFrame(id)
    const from = at, long = clamp(420 + 240 * Math.abs(to - from), 420, 2200)
    let start = 0
    host.dataset.rests = 'false'
    const frame = (ms: number) => {
      start ||= ms
      const t = clamp((ms - start) / long)
      at = t < 1 ? from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) : to
      draw()
      if (t < 1) id = requestAnimationFrame(frame); else host.dataset.rests = 'true'
    }
    if (reduceMo() || from === to) { at = to; draw(); host.dataset.rests = 'true' } else id = requestAnimationFrame(frame)
  }
  const settle = () => {
    const by = at - (began ?? at), next = clamp(by > 0.12 ? Math.ceil(at - 0.12) : by < -0.12 ? Math.floor(at + 0.12) : Math.round(at), 0, els.length - 1)
    began = null
    if (next === to) move(); else go(next)
  }
  return {
    show(squares, next) {
      const first = !it || it.w !== squares.w || it.h !== squares.h, pick = (e: Element, name: string) => e.querySelector<HTMLElement>(name)!
      it = squares; to = next
      const fields = [...host.querySelectorAll<HTMLElement>('.gd-q')]
      els = [...host.querySelectorAll<HTMLElement>('.gd-w')].map((words, i) => ({ field: fields[i], words, full: pick(words, '.gd-full'), few: pick(words, '.gd-few'), name: pick(words, '.gd-few b') }))
      if (first) { cancelAnimationFrame(id); at = to; draw(); host.dataset.rests = 'true' } else move()
    },
    slide(by) {
      cancelAnimationFrame(id)
      began ??= at
      at = clamp(at + by, -0.25, els.length - 0.75)
      draw()
      clearTimeout(wait)
      wait = window.setTimeout(settle, 150)
    },
    end() { cancelAnimationFrame(id); clearTimeout(wait) },
  }
}
