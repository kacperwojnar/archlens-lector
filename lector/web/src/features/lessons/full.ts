import { useEffect } from 'react'
import { createStore } from '../../shared/store'
import { textsNow } from '../../shared/texts'
import { note } from '../../shared/ui/toast'
import { LESSONS } from './texts'

/* Full screen: the lesson takes the whole window, and the whole screen where the browser allows it. The bar comes up when the mouse goes to the bottom, or with Tab, and hides
   soon after. */
export const full = createStore(false)
export function setFull(on: boolean): void {
  full.set(on)
  if (!on) { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); return }
  const tip = () => note(textsNow(LESSONS).noFull)
  try { document.documentElement.requestFullscreen().catch(tip) } catch { tip() }
}

export function useFull(on: boolean): void {
  useEffect(() => {
    if (!on) return
    const b = document.body
    let hide: ReturnType<typeof setTimeout> | undefined, still: ReturnType<typeof setTimeout> | undefined
    const wake = (e?: Event) => {
      if (e?.type === 'mousemove') { b.classList.remove('still'); clearTimeout(still); still = setTimeout(() => b.classList.add('still'), 2500) }
      if (e instanceof KeyboardEvent && e.key !== 'Tab') return
      if (e instanceof MouseEvent && e.clientY < innerHeight * 0.78) return
      b.classList.remove('idle')
      clearTimeout(hide)
      hide = setTimeout(() => { if (document.getElementById('foot')?.querySelector('input:focus,textarea:focus')) wake(); else b.classList.add('idle') }, 2000)
    }
    const kinds = ['mousemove', 'pointerdown', 'keydown'], left = () => { if (!document.fullscreenElement) wake() }
    b.classList.add('focus')
    kinds.forEach((k) => document.addEventListener(k, wake, { passive: true }))
    document.addEventListener('fullscreenchange', left)
    wake()
    return () => {
      clearTimeout(hide)
      clearTimeout(still)
      kinds.forEach((k) => document.removeEventListener(k, wake))
      document.removeEventListener('fullscreenchange', left)
      b.classList.remove('focus', 'idle', 'still')
    }
  }, [on])
}
