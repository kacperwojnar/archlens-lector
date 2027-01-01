import { useEffect, useRef, useState } from 'react'
import { look } from '../../../shared/settings/look'
import { useStore } from '../../../shared/store'
import { drawFigure } from '../../../shared/ui/figure'

/** How large something is, now and after every change. */
export function useRoom(box: React.RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const e = box.current
    if (!e) return
    const watch = new ResizeObserver(() => setRoom({ w: e.clientWidth, h: e.clientHeight }))
    watch.observe(e)
    return () => watch.disconnect()
  }, [box])
  return room
}

/** What a part is, on a disc of paper, in the ink of its chamber. */
export function Engraving({ name, ink }: { name: string; ink?: string }) {
  const box = useRef<HTMLDivElement>(null), kind = useStore(look)
  useEffect(() => { if (box.current) drawFigure(box.current, name, { size: 112, color: ink }) }, [name, ink, kind])
  return <div className="fr-disc" ref={box} />
}
