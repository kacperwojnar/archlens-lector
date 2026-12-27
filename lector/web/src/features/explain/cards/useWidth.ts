import { useEffect, useState, type RefObject } from 'react'

/** How wide an element is now; 0 until it is on the page. */
export function useWidth(box: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const e = box.current
    if (!e) return
    const watch = new ResizeObserver(() => setWidth(e.clientWidth))
    watch.observe(e)
    return () => watch.disconnect()
  }, [box])
  return width
}
