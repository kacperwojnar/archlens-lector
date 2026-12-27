import { useEffect, useRef } from 'react'

/* The keys of the page. Whoever stands in front is asked first: a menu before the map, the map before the page. */
type Heard = (e: KeyboardEvent) => boolean
const front: { heard: Heard }[] = []

const writes = (t: EventTarget | null) => t instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)

/** base: what the keys do when nobody in front has used them. */
export function listenToKeys(base: Heard): () => void {
  const down = (e: KeyboardEvent) => {
    /* AltGr writes a letter; Windows calls it Ctrl and Alt */
    if ((e.ctrlKey || e.metaKey || e.altKey) && !e.getModifierState('AltGraph')) return
    if (writes(e.target) && e.key !== 'Escape') return
    for (const one of [{ heard: base }, ...front].reverse()) if (one.heard(e)) { e.preventDefault(); return }
    if (writes(e.target)) (e.target as HTMLElement).blur()
  }
  document.addEventListener('keydown', down)
  return () => document.removeEventListener('keydown', down)
}

/** heard says true when the key was used. on: whether it listens now. */
export function useKeys(heard: Heard, on = true): void {
  const now = useRef(heard)
  useEffect(() => { now.current = heard })
  useEffect(() => {
    if (!on) return
    const one = { heard: (e: KeyboardEvent) => now.current(e) }
    front.push(one)
    return () => { front.splice(front.indexOf(one), 1) }
  }, [on])
}
