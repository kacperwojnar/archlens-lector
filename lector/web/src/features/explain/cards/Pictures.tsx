import { useEffect, useLayoutEffect, useRef } from 'react'
import { dw } from 'lector:forms'
import { Plate, Shot } from '../../../shared/engines'
import { look } from '../../../shared/settings/look'
import { useSettings } from '../../../shared/settings/settings'
import { useStore } from '../../../shared/store'
import { drawFigure } from '../../../shared/ui/figure'
import { kolaz, tkInks } from './bridge'
import { pens } from './pens'
import { coded } from './Text'
import type { Block, DeckCard } from './types'

/** An engraving in one of the two inks of this conversation. */
export function Art({ name, size, ink = 0, moves }: { name: string; size: number; ink?: number; moves?: boolean }) {
  const box = useRef<HTMLDivElement>(null), kind = useStore(look)
  useEffect(() => { if (box.current) drawFigure(box.current, name, { size, moves, color: kolaz() ? tkInks()[ink] : undefined }) }, [name, size, ink, moves, kind])
  return <div className="fg" aria-hidden="true" ref={box} />
}

/** What the large picture of a card holds: that of a chapter, or the form "pic". */
export const picData = (c: DeckCard, b: Block | null): object | null => c.pic ?? (b?.block === 'pic' ? (b.pic as object) : null)

/** The large picture from the engravings, which comes with the card and stands above its words. */
export function BigPicture({ data, waits }: { data: object | null; waits: boolean }) {
  const box = useRef<HTMLDivElement>(null), { lang, draw, answer } = useSettings(), kind = useStore(look), text = data && JSON.stringify(data)
  useLayoutEffect(() => {
    if (!box.current || !text) return
    box.current.replaceChildren()
    Plate.draw(box.current, JSON.parse(text) as object, { lang, still: matchMedia('(prefers-reduced-motion: reduce)').matches })
  }, [text, lang, kind])
  if (draw === false && answer === 'text') return null
  if (!text) return waits ? <div className="sx-plate dk-plate on">{dw('drawing')}</div> : null
  return <div className="sx-plate dk-plate" ref={box} />
}

/** The picture of a chapter that is drawn for it; shot.js lets only shapes and letters through. */
export function Drawing({ c }: { c: DeckCard }) {
  const box = useRef<HTMLDivElement>(null), { draw } = useSettings(), pen = useStore(pens)[c.id] as string | undefined, svg = c.svg || pen || '', off = c.grows || (!c.draw && !c.svg) || (c.pic && !c.svg) || c.nopic || (draw === false && !c.svg)
  useLayoutEffect(() => { if (box.current && svg) Shot.picture(box.current, svg, c.seen || c.draw) }, [svg, c.seen, c.draw])
  if (off) return null
  return <figure className={`sx-pic dk-pic${c.svg ? '' : ' busy'}`} data-pic={c.id}><div className="sx-canvas" ref={box} /><figcaption>{c.svg ? coded(c.seen ?? '') : dw('drawing')}</figcaption></figure>
}
