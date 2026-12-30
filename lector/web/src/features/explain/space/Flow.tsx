import { useEffect, useMemo, useRef, useState } from 'react'
import { look } from '../../../shared/settings/look'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { Engraving, useRoom } from './Engraving'
import { inkOf, linesOf, onInk, useDark, useInks } from './inks'
import { WAYS } from '../ways/texts'
import { roomOf, rowOf, SLIP, spotsOf } from './flow'
import { Full, goDeeper, grows, isGrowing } from './Full'
import { moveOn, type Moving } from './moving'
import { SPACE } from './texts'
import { last, thingAt, up, type Thing } from './things'
import { useSteps, type Shown } from './view'

/* The living spiral. What somebody reads lies on a large disc at its mouth; what is in it floats further in on the shell. Whoever chooses something is drawn in:
   its disc comes along the spiral towards them and grows until its words can be read. */

/** A thing that floats on the shell. dot: it lies one level further in, and only its number can be seen. */
interface Floating { x: Thing; dot: boolean; on: boolean; was: boolean; ink: string; print: boolean; most: number; view: Shown; onHot: (at: string) => void }
function Disc({ x, dot, on, was, ink, print, most, view, onHot }: Floating) {
  const t = useTexts(SPACE)
  return (
    <div className={['fl-d', dot && 'dot', on && 'on', x.gen && 'gen'].filter(Boolean).join(' ')} data-at={x.at} style={{ '--k': ink, '--on': dot ? onInk(ink) : undefined } as object}>
      <button type="button" className="fl-b" aria-label={t.goIn(`${last(x.at) || ''} ${x.n}. ${x.h}`.trim())} title={x.h} tabIndex={on || dot ? -1 : 0} onClick={() => view.go(x.at)}
        onPointerEnter={() => onHot(x.at)} onPointerLeave={() => onHot('')} onFocus={() => onHot(x.at)} onBlur={() => onHot('')}>{!dot && <Engraving name={x.f} ink={print ? ink : undefined} />}</button>
      {!dot && <b className="fl-n">{x.n}</b>}
      {x.at && <i className="fl-no">{last(x.at)}</i>}
      {(on || was) && <div className="fl-full"><Full key={x.at} s={view.s} x={x} on={on} most={most} slip /></div>}
    </div>
  )
}

export function Flow(view: Shown) {
  const { s, things, at, go } = view, host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), moving = useRef<Moving | null>(null), { w, h } = useRoom(host)
  const [turn, setTurn] = useState({ at, was: at }), kind = useStore(look), inks = useInks(), dark = useDark(), lines = useMemo(() => linesOf(inks, dark), [inks, dark]),
    t = useTexts(WAYS)
  if (turn.at !== at) setTurn({ at, was: turn.at })
  const { was } = turn, room = useMemo(() => (w && h ? roomOf(w, h) : null), [w, h]), here = thingAt(things, at), slip = grows(s, here) || isGrowing(s, here),
    busy = isGrowing(s, here) || here.gen
  const spots = useMemo(() => (room ? spotsOf(things, at, room, slip) : null), [things, at, room, slip])
  /* what was in sight before goes on floating until it is out of it */
  const before = useMemo(() => (room && things.some((x) => x.at === was) ? spotsOf(things, was, room) : null), [things, was, room])
  const row = new Set([...rowOf(things, at), ...rowOf(things, was)].map((x) => x.at))
  const shown = things.filter((x) => x.at === at || x.at === was || spots?.has(x.at) || before?.has(x.at))
  useEffect(() => {
    const rested = () => setTurn((x) => (x.was === x.at ? x : { at: x.at, was: x.at })), it = moveOn(host.current!, canvas.current!, rested)
    moving.current = it
    return () => { it.end(); moving.current = null }
  }, [kind])
  useEffect(() => {
    if (!room || !spots) return
    const css = getComputedStyle(host.current!)
    moving.current?.show({ room, at, spots, busy, ink: (id) => (id === SLIP ? lines[0] : inkOf(lines, id)), line: css.getPropertyValue('--ink').trim(), paper: css.getPropertyValue('--bg').trim() })
  }, [room, spots, at, busy, lines, kind])
  const onHot = (id: string) => moving.current?.hot(id)
  /* the wheel turns the spiral, and further on it goes into what lies under the mouse, or out */
  const turned = useSteps((inwards, on) => {
    const over = on.closest<HTMLElement>('.fl-d')?.dataset.at, row = rowOf(things, at)
    if (!inwards) { if (at) go(up(at)) } else if (over && over !== at && over !== SLIP) go(over); else if (row.length && !on.closest('.sp-full')) go(row[0].at)
  }, (by) => moving.current?.spin(-by * 0.0001))
  return (
    <div className={room?.tall ? 'fl tall' : 'fl'} ref={host} onWheel={turned} style={room ? { '--fw': `${room.text.w}px`, '--fh': `${room.text.h}px` } as object : undefined}>
      <canvas ref={canvas} aria-hidden="true" />
      {room && shown.map((x) => <Disc key={x.at || 'all'} x={x} on={x.at === at} was={x.at === was} dot={x.at !== at && x.at !== was && !row.has(x.at)} ink={x.at ? inkOf(inks, x.at) : 'var(--ink)'} print={kind === 'kolaz'} most={room.tall ? 20 : Math.max(18, Math.min(27, room.big.r / 14.5))} view={view} onHot={onHot} />)}
      {room && slip && <div className={busy ? 'fl-d slip gen' : 'fl-d slip'} data-at={SLIP}><button type="button" className="fl-b" aria-label={t.growB} title={t.growD} id="frGrow" disabled={busy} onClick={() => goDeeper(s, here)}><Icon name="plus" /></button><b className="fl-n">{busy ? t.grows : t.growB}</b></div>}
    </div>
  )
}
