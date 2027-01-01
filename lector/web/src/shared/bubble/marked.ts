import { useEffect, useRef } from 'react'
import { bubble, closeBubble, openBubble, type Spot } from './quick'

/** Somebody marks words of the answer in the bubble, to copy them. */
export const inBubble = (): boolean => !!document.getElementById('explain')?.contains(getSelection()?.anchorNode ?? null)

/** Marked words get the bubble. inside: where on the page. spot: what stands around them; null when nothing can be said there. */
export function useMarkedWords(inside: string, spot: (words: string, at: Element) => Spot | null): void {
  const now = useRef(spot)
  useEffect(() => { now.current = spot })
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      /* somebody writes in the bubble: the words are not marked any more, and it stays */
      if (document.getElementById('explain')?.contains(document.activeElement)) return
      if (inBubble()) return
      const s = getSelection(), at = s && !s.isCollapsed && s.rangeCount ? s.getRangeAt(0) : null, words = String(s ?? '')
      const e = at && (at.startContainer instanceof Element ? at.startContainer : at.startContainer.parentElement)
      const it = e?.closest(inside) && words.trim() ? now.current(words, e) : null
      if (at && it) openBubble(at.getBoundingClientRect(), words, it)
      else if (!bubble.get()?.held) closeBubble()
    }
    const heard = () => { clearTimeout(timer); timer = setTimeout(look, 180) }
    document.addEventListener('selectionchange', heard)
    return () => { clearTimeout(timer); document.removeEventListener('selectionchange', heard); closeBubble() }
  }, [inside])
}
