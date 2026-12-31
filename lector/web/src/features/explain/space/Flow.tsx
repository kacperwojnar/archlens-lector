import { useEffect, useMemo, useRef, useState } from 'react'
import { look } from '../../../shared/settings/look'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { Icon } from '../../../shared/ui/Icon'
import { Engraving, useRoom } from './Engraving'
import { inkOf, linesOf, onInk, useDark, useInks } from './inks'
import { coded } from '../cards/Text'
import { WAYS } from '../ways/texts'
import { roomOf, rowOf, SLIP, spotsOf, type Room } from './flow'
import { Full, goDeeper, grows, isGrowing } from './Full'
import { moveOn, type Moving } from './moving'
import { SPACE } from './texts'
import { last, thingAt, up, type Thing } from './things'
import { useSteps, type Shown } from './view'

/* The living spiral. What somebody reads lies on a large disc at its mouth, and that disc never moves; what is in it floats further in on the shell. The picture of
   what is chosen comes over to the rim of the disc and stays there while its words are read. Above them stands the sentence that they belong to. */

/** A thing that floats on the shell. dot: it lies one level further in, and only its number can be seen. */
interface Floating { x: Thing; dot: boolean; on: boolean; was: boolean; ink: string; print: boolean; view: Shown; onHot: (at: string) => void }
function Disc({ x, dot, on, was, ink, print, view, onHot }: Floating) {
  const t = useTexts(SPACE)
  return (
    <div className={['fl-d', on && 'on', was && 'was', x.gen && 'gen'].filter(Boolean).join(' ')} data-at={x.at} style={{ '--k': ink, '--on': ink.startsWith('#') ? onInk(ink) : undefined } as object}>
      <button type="button" className="fl-b" aria-label={t.goIn(`${last(x.at) || ''} ${x.n}. ${x.h}`.trim())} title={x.h} tabIndex={on || dot ? -1 : 0} aria-hidden={on || undefined} onClick={() => view.go(x.at)}
        onPointerEnter={() => onHot(x.at)} onPointerLeave={() => onHot('')} onFocus={() => onHot(x.at)} onBlur={() => onHot('')}>{!dot && <Engraving name={x.f} ink={print ? ink : undefined} />}</button>
      {!dot && <b className="fl-n">{x.n}</b>}
      {x.at && <i className="fl-no">{last(x.at)}</i>}
    </div>
  )
}
/** What is read, on the disc that stays where it is. Only its words change; the line above them stays as long as they belong to the same thing. */
function Reading({ s, things, go, at, was, room, ink }: Shown & { was: string; room: Room; ink: string }) {
  const t = useTexts(SPACE), { big, text, from } = room, most = room.tall ? 20 : Math.max(18, Math.min(27, big.r / 14.5)),
    belongs = (id: string) => (id ? thingAt(things, up(id)) : null)
  const lines = [...new Set([belongs(at), belongs(was)])].filter((x) => x?.h)
  return (
    <>
      <div className="fl-big" style={{ left: big.x - big.r, top: big.y - big.r, width: big.r * 2, height: big.r * 2, '--k': ink } as object} />
      {lines.map((x) => <button key={x!.at} type="button" className="fl-from" data-words={`^${x!.at}`} title={t.goOut} tabIndex={-1} onClick={() => go(x!.at)}
        style={{ left: big.x - from.w / 2, bottom: room.h - from.y, width: from.w }}><span>{coded(x!.h)}</span></button>)}
      {things.filter((x) => x.at === at || x.at === was).map((x) => (
        <div key={x.at || 'all'} className={x.at === at ? 'fl-full on' : 'fl-full'} data-words={x.at} style={{ left: big.x - text.w / 2, top: big.y + text.dy - text.h / 2, width: text.w, height: text.h }}>
          <Full s={s} x={x} on={x.at === at} most={most} slip /></div>
      ))}
    </>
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
  const shown = things.filter((x) => x.at === at || x.at === was || spots?.has(x.at) || before?.has(x.at)), inkAt = (id: string) => (id ? inkOf(inks, id) : lines[0])
  useEffect(() => {
    const rested = () => setTurn((x) => (x.was === x.at ? x : { at: x.at, was: x.at })), it = moveOn(host.current!, canvas.current!, rested)
    moving.current = it
    return () => { it.end(); moving.current = null }
  }, [kind])
  useEffect(() => {
    if (!room || !spots) return
    const css = getComputedStyle(host.current!)
    moving.current?.show({ room, at, spots, busy, words: at ? [at, `^${up(at)}`] : [at], ink: (id) => (id === SLIP ? lines[0] : inkOf(lines, id)), line: css.getPropertyValue('--ink').trim(), paper: css.getPropertyValue('--bg').trim() })
  }, [room, spots, at, busy, lines, kind])
  const onHot = (id: string) => moving.current?.hot(id)
  /* the wheel turns the spiral, and further on it goes into what lies under the mouse, or out */
  const turned = useSteps((inwards, on) => {
    const over = on.closest<HTMLElement>('.fl-d')?.dataset.at, row = rowOf(things, at)
    if (!inwards) { if (at) go(up(at)) } else if (over && over !== at && over !== SLIP) go(over); else if (row.length && !on.closest('.sp-full')) go(row[0].at)
  }, (by) => moving.current?.spin(-by * 0.0001))
  return (
    <div className={room?.tall ? 'fl tall' : 'fl'} ref={host} onWheel={turned}>
      <canvas ref={canvas} aria-hidden="true" />
      {room && <Reading {...view} was={was} room={room} ink={at ? inkAt(at) : 'var(--ink)'} />}
      {room && shown.map((x) => <Disc key={x.at || 'all'} x={x} on={x.at === at} was={x.at === was} dot={x.at !== at && x.at !== was && !row.has(x.at)} ink={inkAt(x.at)} print={kind === 'kolaz'} view={view} onHot={onHot} />)}
      {room && slip && <div className={busy ? 'fl-d slip gen' : 'fl-d slip'} data-at={SLIP}><button type="button" className="fl-b" aria-label={t.growB} title={t.growD} id="frGrow" disabled={busy} onClick={() => goDeeper(s, here)}><Icon name="plus" /></button><b className="fl-n">{busy ? t.grows : t.growB}</b></div>}
    </div>
  )
}
