import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { useKeys } from '../keys'

const HOLD = 350 // "e" and "s" are keys of the bubble only when nothing is written after them
/** Beside the words: above them when there is room, on a touch screen below, where the system puts nothing. */
export function stand(e: HTMLElement | null, at: DOMRect, gap = 10): void {
  if (!e) return
  e.style.left = '0px' // from the edge, or the old place would make it narrower
  const w = e.offsetWidth, h = e.offsetHeight, y = gap > 10 || at.top - h - 10 < 8 ? at.bottom + gap : at.top - h - 10
  e.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2))}px`
  e.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`
}

/** Writes into a field that is not led by React. */
function write(f: HTMLTextAreaElement | null, text: string): void {
  if (!f) return
  f.value += text
  f.focus({ preventScroll: true })
}
/** Whoever marks something and simply begins to write is asking about it, so the letters go into the field. */
export function useTyping(field: RefObject<HTMLTextAreaElement | null>, held: Record<string, () => void>, close: () => void) {
  const waits = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  useEffect(() => () => clearTimeout(waits.current?.timer), [])
  useKeys((e) => {
    if (e.key === 'Escape') { close(); return true }
    if (!/^[\p{L}\p{N}?]$/u.test(e.key)) return false
    if (waits.current && e.repeat) return true
    const now = held[e.key.toLowerCase()]
    if (now && !waits.current) {
      waits.current = { key: e.key, timer: setTimeout(() => { waits.current = null; now() }, HOLD) }
      return true
    }
    clearTimeout(waits.current?.timer)
    write(field.current, (waits.current?.key ?? '') + e.key)
    waits.current = null
    return true
  })
}
export const leaves = (close: () => void) => (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
