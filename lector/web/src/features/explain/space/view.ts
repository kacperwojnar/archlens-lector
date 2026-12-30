import { useRef, type WheelEvent } from 'react'
import type { Session } from '../know'
import type { Thing } from './things'

/** What every view is given: the things, where somebody stands, and how to go somewhere else. */
export interface Shown { s: Session; things: Thing[]; at: string; go: (at: string) => void }

/** The lines of the wheel, however the browser counts them. */
export const wheelBy = (e: WheelEvent | globalThis.WheelEvent): number => (e.deltaMode ? e.deltaY * 18 : e.deltaY)
/** Words that do not fit into their place are scrolled first. */
export function scrolls(on: Element, by: number): boolean {
  const words = on.closest('.sp-full')
  return !!words && words.scrollHeight > words.clientHeight + 2 && (by > 0 ? words.scrollTop + words.clientHeight < words.scrollHeight - 1 : words.scrollTop > 0)
}
/** One step inwards or outwards for one turn of the wheel, however many small events that is. */
export function useSteps(step: (inwards: boolean, on: Element) => void, each?: (by: number) => void): (e: WheelEvent) => void {
  const it = useRef({ sum: 0, at: 0, free: 0 })
  return (e) => {
    const now = it.current, by = wheelBy(e), on = e.target as Element
    if (scrolls(on, by)) return
    each?.(by)
    if (e.timeStamp - now.at > 400) now.sum = 0
    now.at = e.timeStamp
    now.sum += by
    if (Math.abs(now.sum) < 90 || e.timeStamp < now.free) return
    now.free = e.timeStamp + 650
    const inwards = now.sum < 0
    now.sum = 0
    step(inwards, on)
  }
}
