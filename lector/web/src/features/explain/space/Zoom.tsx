import { useEffect, useMemo, useRef } from 'react'
import { useTexts } from '../../../shared/texts'
import { coded } from '../cards/Text'
import { useRoom } from './Engraving'
import { inkOf, useInks } from './inks'
import { Full, Name } from './Full'
import { SPACE } from './texts'
import { kidsOf, last, up } from './things'
import { scrolls, wheelBy, type Shown } from './view'
import { camera, planeOf, slotsOf, type Camera } from './zooming'

/* Going closer: every part lies as a small copy inside the page it belongs to. One zooms in with the wheel, with two fingers or with a click until it fills the
   screen, and finds the next ones inside it. */
export function Zoom({ s, things, at, go }: Shown) {
  const t = useTexts(SPACE), host = useRef<HTMLDivElement>(null), eye = useRef<Camera | null>(null), { w, h } = useRoom(host), inks = useInks(),
    plane = useMemo(() => (w && h ? planeOf(things, w, h) : null), [things, w, h])
  const goes = useRef(go)
  useEffect(() => { goes.current = go })
  useEffect(() => {
    const e = host.current!, it = camera(e, (to) => goes.current(to)), at = (x: number, y: number): [number,
      number] => { const r = e.getBoundingClientRect(); return [x - r.left, y - r.top] }
    let far = 0
    const wheel = (x: WheelEvent) => { const by = wheelBy(x); if (scrolls(x.target as Element,
      by)) return; x.preventDefault(); it.closer(Math.exp(-by * (x.ctrlKey ? 0.012 : 0.0024)), ...at(x.clientX, x.clientY)) }
    const fingers = (x: TouchEvent) => {
      if (x.touches.length !== 2) { far = 0; return }
      const [a, b] = x.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      x.preventDefault()
      if (far) it.closer(d / far, ...at((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2))
      far = d
    }
    eye.current = it
    /* React listens to these two without being able to stop the page from scrolling */
    e.addEventListener('wheel', wheel, { passive: false })
    e.addEventListener('touchmove', fingers, { passive: false })
    return () => { it.end(); e.removeEventListener('wheel', wheel); e.removeEventListener('touchmove', fingers) }
  }, [])
  useEffect(() => { if (plane) eye.current?.show(things, plane, at) }, [plane, things, at])
  return (
    <div className={plane?.narrow ? 'zm narrow' : 'zm'} ref={host}>
      {plane && things.filter((x) => plane.pages.has(x.at)).map((x) => {
        const page = plane.pages.get(x.at)!, { size, text } = slotsOf(kidsOf(things, x.at).length, plane.narrow),
          near = x.at === at || up(x.at) === at || up(at) === x.at || up(x.at) === up(at)
        const kid = !!x.at && up(x.at) === at, [left, top, wide, high] = text, cw = plane.pw * page.slot, ch = plane.ph * page.slot,
          free = plane.narrow ? [1, size ? 1 - size - 0.05 : 1] : [size ? left + wide : 1, 1]
        const few = plane.narrow && kidsOf(things, up(x.at)).length > 3, lines = Math.max(1, Math.floor((ch * free[1] - (plane.narrow ? 72 : 92)) / (plane.narrow ? 17 : 19.7)))
        return (
          <div key={x.at || 'all'} className="zm-p" data-at={x.at} style={{ zIndex: page.a < 1 ? x.at.split('.').length + 1 : 0, '--k': x.at ? inkOf(inks, x.at) : 'var(--ink)' } as object}>
            <button type="button" className={x.at === at ? 'zm-b on' : 'zm-b'} tabIndex={kid ? 0 : -1} aria-hidden={!kid} aria-label={t.goIn(`${last(x.at)} ${x.n}`)}
              onClick={() => { if (x.at !== at) go(x.at) }} />
            <div className="zm-f" style={{ left: left * plane.pw, top: top * plane.ph, width: wide * plane.pw, height: high * plane.ph, transformOrigin: `${-left * plane.pw}px ${-top * plane.ph}px`, pointerEvents: x.at === at ? 'auto' : 'none' }}>
              {near && <Full s={s} x={x} on={x.at === at} most={plane.narrow ? 19 : 24} />}</div>
            <div className={few ? 'zm-c few' : 'zm-c'} style={{ width: cw * free[0], height: ch * free[1], '--lines': lines } as object}><Name x={x} />{!few && <p>{coded(x.h)}</p>}</div>
            <div className="zm-n" style={{ width: (cw * page.outer), height: (ch * page.outer) }}><i className="sp-no">{last(x.at)}</i></div>
          </div>
        )
      })}
    </div>
  )
}
