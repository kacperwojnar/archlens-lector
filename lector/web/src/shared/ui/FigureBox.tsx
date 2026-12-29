import { useEffect, useRef } from 'react'
import { useLook } from '../settings/look'
import { drawFigure } from './figure'

/** An engraving. */
export function Figure({ name, size = 64, moves = false }: { name: string; size?: number; moves?: boolean }) {
  const box = useRef<HTMLDivElement>(null), look = useLook()
  useEffect(() => { if (box.current) drawFigure(box.current, name, { size, moves }) }, [name, size, look, moves])
  return <div className="fg" ref={box} aria-hidden="true" style={{ width: size, height: size }} />
}
