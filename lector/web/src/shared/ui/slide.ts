import DOMPurify from 'lector:purify'
import { countUp, engraving, flatLive, ICON_NAMES, ICONS, LOADER, PCSS, plate, PLATECSS, plateRes, Plates, PURE, skinRoot, VCSS } from 'lector:live'
import { Press } from '../engines'
import { look } from '../settings/look'
import { settings } from '../settings/settings'

/* The drawings of a slide, each in a root of its own. What a model has drawn goes through DOMPurify first, with the same rules as on the old page: shapes and letters
   only, no styles, no pictures from elsewhere, no scripts; a sign may only be one of ours. The Collage look prints them, the others paint them in their colours. */
DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (node.nodeName?.toLowerCase() !== 'use' || !/href$/i.test(data.attrName)) return
  const m = /^#([a-z]+)$/.exec(data.attrValue || '')
  if (!m || !ICON_NAMES.has(m[1])) data.keepAttr = false
})
const clean = (svg: string): DocumentFragment => DOMPurify.sanitize(svg, PURE)
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, print = () => look.get() === 'kolaz'
const quiet = (run: () => void) => { try { run() } catch { /* a drawing that fails leaves its place empty */ } }
const rootOf = (box: HTMLElement): ShadowRoot => box.shadowRoot ?? box.attachShadow({ mode: 'open' })
/* the only place where markup is set: our own styles, signs and prints. Nothing that a model wrote comes here */
function put(root: ShadowRoot, ours: string): void {
  // eslint-disable-next-line no-restricted-syntax -- see above
  root.innerHTML = ours
}

/** The two inks of a slide; neighbours never share a pair. */
export const inksAt = (seed: string, slide: number, more = 0): string[] => Press.SETS[(Press.hash(seed) + slide * 5 + more) % Press.SETS.length]
export interface Drawing { inks: string[]; seed: string }

/** The large picture. Without one stands an engraving that fits the title. */
export function drawPicture(box: HTMLElement, svg: string, { inks: [A, B], seed }: Drawing): void {
  const root = rootOf(box)
  if (!print()) {
    put(root, `<style>${VCSS}</style>${ICONS}`)
    if (svg) root.append(clean(svg))
    skinRoot(root)
    return
  }
  if (!svg) { put(root, `<style>svg{display:block;width:100%;height:100%}</style>${engraving(seed, { block: false, inks: [A, B], res: 2 })}`); return }
  const { width } = box.getBoundingClientRect()
  put(root, `<style>${PCSS}${Press.css}</style>${Press.defs(width > 40 ? 800 / width : 1, A, B)}${ICONS}`)
  const signs = root.querySelector('#ic'), drawn = clean(svg), it = drawn.querySelector('svg')
  root.append(drawn)
  if (signs) root.append(signs)
  if (!it) return
  const n = Press.hash(seed), third = Object.values(Press.INK).filter((c) => c !== A && c !== B && c !== Press.INK.red)
  quiet(() => Press.diagram(it, { A, B, G: third[n % third.length], seed: n, frames: still() ? 1 : 8 }))
}
/** While the first slide is written: words become pictures. */
export function drawWaiting(box: HTMLElement, inks: string[]): void {
  const root = rootOf(box)
  if (!print()) { put(root, `<style>${VCSS}</style>${ICONS}${LOADER}`); skinRoot(root); return }
  const pl = settings.get().lang === 'pl', r = Plates.draw({ morph: { from: pl ? 'słowa' : 'words', via: '', to: pl ? 'obrazy' : 'pictures' } }, { how: 'press', inks,
    still: still(), res: 1.6 })
  put(root, PLATECSS + Press.defs(1, r.k.A, r.k.B) + r.svg)
}

/** The part that is spoken about stands out, what was told already is paler, and what comes is only a shadow. part 0: all of it. */
export function lightPart(box: HTMLElement, part: number, seen: Set<number>): void {
  box.shadowRoot?.querySelectorAll('[data-s]').forEach((g) => {
    const n = Number(g.getAttribute('data-s'))
    g.classList.remove('fut', 'past', 'on')
    if (part) g.classList.add(n === part ? 'on' : seen.has(n) ? 'past' : 'fut')
  })
}
/** Underlines the letters in the drawing that are being said. */
export function lightWords(box: HTMLElement, words: string): void {
  const w = words.trim().toLowerCase()
  box.shadowRoot?.querySelectorAll('.kx').forEach((t) => t.classList.remove('kx'))
  if (!w) return
  box.shadowRoot?.querySelectorAll('text').forEach((t) => {
    const s = (t.textContent ?? '').toLowerCase().trim()
    if (s && ((s.length > 2 && w.includes(s)) || (w.length > 2 && s.includes(w)))) t.classList.add('kx')
  })
}
let zooms = 0
/** The drawing comes nearer to the part that is spoken about. part 0: back to the whole. */
export function zoomTo(box: HTMLElement, part: number): void {
  const root = box.shadowRoot, svg = root?.querySelector<SVGSVGElement>('svg.px') ?? root?.querySelector<SVGSVGElement>('svg:not(#ic)'), most = print() ? 0.9 : 0.7
  if (!root || !svg) return
  svg.dataset.vb ??= svg.getAttribute('viewBox') ?? ''
  const numbers = (s: string) => s.split(/[\s,]+/).map(Number), base = numbers(svg.dataset.vb)
  if (base.length !== 4 || !(base[2] > 0) || !(base[3] > 0)) return
  let to = base, b: DOMRect | undefined
  if (part) quiet(() => { b = root.querySelector<SVGGraphicsElement>(`[data-s="${part}"]`)?.getBBox() })
  if (b && b.width > 0 && b.height > 0) {
    const pad = 72, ratio = base[2] / base[3]
    let w = Math.max(b.width + pad, base[2] * most), h = Math.max(b.height + pad, base[3] * most)
    if (w / h > ratio) h = w / ratio; else w = h * ratio
    w = Math.min(w, base[2]); h = Math.min(h, base[3])
    to = [Math.max(base[0], Math.min(b.x + b.width / 2 - w / 2, base[0] + base[2] - w)), Math.max(base[1], Math.min(b.y + b.height / 2 - h / 2, base[1] + base[3] - h)), w, h]
  }
  const from = numbers(svg.getAttribute('viewBox') ?? svg.dataset.vb), mine = ++zooms, start = performance.now()
  if (from.length !== 4 || still()) { svg.setAttribute('viewBox', to.join(' ')); return }
  const step = (now: number) => {
    if (mine !== zooms || !svg.isConnected) return
    const k = Math.min(1, (now - start) / 800), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
    svg.setAttribute('viewBox', from.map((v, i) => (v + (to[i] - v) * e).toFixed(1)).join(' '))
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

/** The small picture of one sentence. again: how often somebody has asked for another print of it. */
export function drawLive(box: HTMLElement, v: Record<string, unknown>, o: { inks: string[]; lang: string; again: number }): void {
  const root = rootOf(box), svg = typeof v.svg === 'string' ? v.svg : ''
  if (print() && !svg) {
    put(root, plate(v, { ...(o.inks.length ? { inks: o.inks } : {}), lang: o.lang, res: plateRes(box), ...(o.again ? { salt: o.again } : {}) }))
    countUp(root)
    return
  }
  put(root, flatLive(v))
  const drawn = svg ? clean(svg) : null, it = drawn?.querySelector('svg')
  if (drawn) root.append(drawn)
  it?.classList.add('in')
  if (print() && it) {
    const [A, B] = o.inks
    put(root, `<style>${PCSS}${Press.css}</style>${Press.defs(1, A, B)}${ICONS}`)
    root.append(it)
    quiet(() => Press.diagram(it, { A, B, frames: still() ? 1 : 8 }))
  }
  skinRoot(root)
  countUp(root)
}
/** An engraving in the place of the small picture. */
export function drawArt(box: HTMLElement, words: string, inks: string[], size: { w: number; h: number; size: number; res?: number; still?: boolean } = { w: 720, h: 268,
  size: 330 }): void {
  put(rootOf(box), `<style>:host{display:block}svg{display:block;width:100%;height:100%}</style>${engraving(words, { ...(inks.length ? { inks } : {}), ...size })}`)
}
