import { useEffect, useRef } from 'react'
import { Press } from '../engines'
import { useLook } from '../settings/look'

/** An engraving. It stands in a shadow, so that its marks do not meet those of another one. */
export function Figure({ name, size = 64, moves = false }: { name: string; size?: number; moves?: boolean }) {
  const box = useRef<HTMLDivElement>(null), look = useLook()
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const it = box.current
    if (!it || !Press.has(name)) return
    const root = it.shadowRoot ?? it.attachShadow({ mode: 'open' }), print = look === 'kolaz'
    const line = print ? '#1a1917' : getComputedStyle(it).getPropertyValue('--ink').trim() || '#1a1917'
    const color = print ? Press.SETS[Press.hash(name) % Press.SETS.length][0] : '#8fc3e6'
    const drawn = Press.figure(name, size / 2, size / 2, size * 0.94, {
      color, line, res: Math.min(2, (window.devicePixelRatio || 1) * 1.2), frames: moves && !still ? 8 : 1, dur: 1.6,
    })
    // eslint-disable-next-line no-restricted-syntax -- drawn by press.js from a name it knows; no text of a model or a conversation is in it
    root.innerHTML = `<svg viewBox="0 0 ${size} ${size}" width="100%" height="100%" style="display:block;overflow:visible">${drawn}</svg>`
  }, [name, size, look, moves])
  return <div className="fg" ref={box} aria-hidden="true" style={{ width: size, height: size }} />
}
