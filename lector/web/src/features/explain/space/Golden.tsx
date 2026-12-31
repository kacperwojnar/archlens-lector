import { useEffect, useMemo, useRef, useState } from 'react'
import { useTexts } from '../../../shared/texts'
import { useRoom } from './Engraving'
import { inkOf, useInks } from './inks'
import { Full } from './Full'
import { spiral, squaresIn, type Spiral } from './golden'
import { SPACE } from './texts'
import { depth, last } from './things'
import { scrolls, wheelBy, type Shown } from './view'

/* Everything in its order on the squares of a golden spiral. How far in it goes can be chosen: the same whole in a few steps, or in many. */
export function Golden({ s, things, at, go }: Shown) {
  const t = useTexts(SPACE), host = useRef<HTMLDivElement>(null), move = useRef<Spiral | null>(null), { w, h } = useRoom(host), inks = useInks(),
    most = Math.max(...things.map((x) => depth(x.at)))
  const [far, setFar] = useState(3), deep = Math.min(most, Math.max(far, depth(at))), list = useMemo(() => things.filter((x) => depth(x.at) <= deep), [things, deep]),
    i = Math.max(0, list.findIndex((x) => x.at === at))
  const [turn, setTurn] = useState({ at, was: at })
  if (turn.at !== at) setTurn({ at, was: turn.at })
  const goes = useRef<(k: number) => void>(() => {})
  useEffect(() => { goes.current = (k) => go(list[k].at) })
  useEffect(() => {
    const e = host.current!, it = spiral(e, (k) => goes.current(k))
    let y: number | null = null
    const wheel = (x: WheelEvent) => { const by = wheelBy(x); if (scrolls(x.target as Element, by)) return; x.preventDefault(); it.slide(by * 0.0022) }
    const finger = (x: TouchEvent) => { const now = x.touches[0].clientY; if (y != null && x.touches.length === 1 && !scrolls(x.target as Element,
      y - now)) { x.preventDefault(); it.slide((y - now) / 150) } y = now }, up = () => { y = null }
    move.current = it
    e.addEventListener('wheel', wheel, { passive: false })
    e.addEventListener('touchmove', finger, { passive: false })
    e.addEventListener('touchend', up)
    return () => { it.end(); e.removeEventListener('wheel', wheel); e.removeEventListener('touchmove', finger); e.removeEventListener('touchend', up) }
  }, [])
  const squares = useMemo(() => (w && h ? squaresIn(w, h) : null), [w, h])
  useEffect(() => { if (squares) move.current?.show(squares, i) }, [squares, i, list])
  const size = { width: squares?.side, height: squares?.side }
  return (
    <div className="gd" ref={host}>
      {squares && list.map((x) => <button key={x.at || 'all'} type="button" className="gd-q" style={{ ...size, '--k': x.at ? inkOf(inks, x.at) : 'var(--ink)' } as object} tabIndex={x.at === at ? -1 : 0} aria-label={t.goIn(`${last(x.at) || ''} ${x.n}`.trim())}
        data-at={x.at} onClick={() => go(x.at)}><i /></button>)}
      {squares && list.map((x, k) => (
        <div key={x.at || 'all'} className={x.at === at ? 'gd-w on' : 'gd-w'} style={size}>
          <div className="gd-full">{(Math.abs(k - i) < 2 || x.at === turn.was) && <Full s={s} x={x} on={x.at === at} most={Math.max(16, Math.min(25, squares.side / 25))} />}</div>
          <div className="gd-few" style={{ fontSize: squares.side * 0.075 }}><span>{x.at && last(x.at)}</span><b>{x.n}</b></div>
        </div>
      ))}
      {most > 1 && <label className="gd-far">{t.exact}<input type="range" min={1} max={most} step={1} value={deep} onChange={(e) => setFar(Number(e.target.value))} /></label>}
    </div>
  )
}
