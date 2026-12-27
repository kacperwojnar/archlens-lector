import { Press } from '../engines'
import { look } from '../settings/look'

/** Prints an engraving into a box. It stands in a shadow, so that its marks do not meet those of another one. */
export function drawFigure(box: HTMLElement, name: string, { size = 64, moves = false, color }: { size?: number; moves?: boolean; color?: string } = {}): void {
  if (!Press.has(name)) return
  const root = box.shadowRoot ?? box.attachShadow({ mode: 'open' }), print = look.get() === 'kolaz', still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const line = print ? '#1a1917' : getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#1a1917'
  const ink = color ?? (print ? Press.SETS[Press.hash(name) % Press.SETS.length][0] : '#8fc3e6')
  const drawn = Press.figure(name, size / 2, size / 2, size * 0.94, {
    color: ink, line, res: Math.min(2, (window.devicePixelRatio || 1) * 1.2), frames: moves && !still ? 8 : 1, dur: 1.6,
  })
  // eslint-disable-next-line no-restricted-syntax -- drawn by press.js from a name it knows; no text of a model or a conversation is in it
  root.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" style="display:block;overflow:visible">${drawn}</svg>`
}

/** The same as an element, for the shared files, which build their own. */
export function figureElement(name: string, size: number, color?: string): HTMLElement {
  const box = document.createElement('div')
  box.className = 'fg'
  box.setAttribute('aria-hidden', 'true')
  drawFigure(box, name, { size, color })
  return box
}
