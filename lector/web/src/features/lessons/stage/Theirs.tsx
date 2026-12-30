import { useEffect, useLayoutEffect, useRef } from 'react'
import { SlideKit } from 'lector:slidekit'
import { Kit, Press } from '../../../shared/engines'
import { figureElement } from '../../../shared/ui/figure'
import { copyText } from '../../../shared/ui/copy'
import type { Piece } from '../../../shared/lesson/types'
import { partClass, type Tell } from './tools'

/** A tool of the short answers. It is drawn by kit.js; here its parts get their numbers, so that the narrator can point at them. */
export function Theirs({ x, tell, lang }: { x: Piece; tell: Tell; lang: string }) {
  const box = useRef<HTMLDivElement>(null), drawn = useRef<ReturnType<typeof Kit.draw>>(null), how = SlideKit.theirs(x.tool)
  useLayoutEffect(() => {
    const e = box.current
    if (!e) return
    e.replaceChildren()
    drawn.current = Kit.draw(e, SlideKit.given(x), {
      lang, copy: (text) => void copyText(text),
      fig: (name, size) => { const f = Press.fig(name, { strict: true }); return f ? figureElement(f, size) : null },
    })
    if (how?.q) e.querySelectorAll<HTMLElement>(how.q).forEach((p, i) => { p.dataset.p = String(Math.floor(i / (how.n ?? 1)) + 1) })
    else if (how?.on) e.querySelectorAll<HTMLElement>(how.on).forEach((p, i) => { const at = how.of ? how.of(x, i) : i; if (at >= 0) p.dataset.p = String(at + 1) })
  }, [x, lang, how])
  useEffect(() => {
    const e = box.current, walk = drawn.current?.walk
    if (!e || !tell.on) return
    if (how?.steps && walk && tell.part) walk.go(how.whole ? tell.part : tell.part - 1)
  }, [how, tell.on, tell.part])
  useEffect(() => {
    if (!how?.q) return // steps light up by themselves
    box.current?.querySelectorAll<HTMLElement>('[data-p]').forEach((p) => {
      p.classList.remove('sg-now', 'sg-past', 'sg-fut')
      const as = partClass(tell, Number(p.dataset.p))
      if (as) p.classList.add(`sg-${as}`)
    })
  }, [how, tell, x, lang])
  return <div className="sg-kit" ref={box} />
}
