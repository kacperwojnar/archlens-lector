import { useEffect, useRef } from 'react'

/** A dotted thread from the words in the message to the page that is about them. It is drawn again whenever something moves. */
export function Thread({ on, at }: { on: boolean; /** changes with what is open */ at: string }) {
  const line = useRef<SVGPathElement>(null)
  useEffect(() => {
    const box = document.getElementById('chatView'), room = document.getElementById('tkScroll'), wo = document.getElementById('wo'), p = line.current
    if (!box || !room || !wo || !p) return
    const draw = () => {
      const words = 'highlights' in CSS ? ([...(CSS.highlights.get('woq') ?? [])][0] as Range | undefined) : undefined
      const c = box.getBoundingClientRect(), b = room.getBoundingClientRect(), w = wo.getBoundingClientRect()
      const r = words && [...words.getClientRects()].reduce<DOMRect | null>((a, x) => (!a || x.right > a.right + 2 ? x : a), null)
      if (!on || !r || innerWidth <= 900 || r.top < b.top || r.bottom > b.bottom) { p.setAttribute('d', ''); return }
      const sheet = [...wo.querySelectorAll('.wo-sheet')].at(-1), cards = !!wo.querySelector('.dk'), x1 = r.right - c.left + 5, y1 = r.top + r.height / 2 - c.top
      const x2 = w.left - c.left + (cards ? -3 : 26), y2 = sheet ? sheet.getBoundingClientRect().top - c.top + 34 : y1, m = Math.max(24, (x2 - x1) / 2)
      p.setAttribute('d', `M${x1} ${y1}C${x1 + m} ${y1} ${x2 - m} ${y2} ${x2} ${y2}`)
    }
    draw()
    const timers = [60, 500].map((ms) => setTimeout(draw, ms)), size = new ResizeObserver(draw)
    size.observe(room)
    size.observe(wo)
    room.addEventListener('scroll', draw, { passive: true })
    return () => { timers.forEach(clearTimeout); size.disconnect(); room.removeEventListener('scroll', draw) }
  }, [on, at])
  return <svg className="wo-thread" id="woThread" aria-hidden="true"><path ref={line} /></svg>
}
