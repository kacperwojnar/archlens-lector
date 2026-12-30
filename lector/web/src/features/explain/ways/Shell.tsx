import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { frKids, type Frac } from 'lector:fractal'
import { Press } from '../../../shared/engines'
import { look } from '../../../shared/settings/look'
import { useStore } from '../../../shared/store'
import { drawFigure } from '../../../shared/ui/figure'
import { reduceMo } from '../cards/bridge'
import { band, between, chamber, layout, middle, mix, placeIn, ribs, SMALLER, wallPath, wayTo, type Colours, type Span } from './shell'

/* The shell of a fractal explanation. Each part is a chamber; the parts of that part are the chambers right inside it. Whoever goes into one is turned into the
   spiral until it is as large as the whole was before. It is a second way to what stands beside it as a list, for the eye and the mouse. */

const { clay, green, yellow, blue } = Press.INK
const INKS: Record<string, string[]> = {
  kolaz: [clay, green, yellow, blue], porcelana: ['#c07d52', '#1f9d61', '#b08a1e', '#4f74b8'], grafit: ['#e0a27c', '#7ed0a2', '#f2bd73', '#8fb2e6'],
  tusze: ['#1f27a8', '#ff5c39'], current: ['#ff9f6b', '#19c37d', '#ffb400', '#4d8dff'],
}
/** The inks of the parts, one after another. */
export const useInks = (): string[] => INKS[useStore(look)]
export const inkOf = (inks: string[], at: string): string => inks[(Number(at.split('.').at(-1)) - 1) % inks.length]

interface Picture { open: string; spans: Map<string, Span>; colours: Colours }
const LASTS = 760, RIBS = 96
const soft = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
/** From the picture that is there to the next one. Another click on the way goes on from where it is. */
function useTurn(frac: Frac, to: Picture) {
  const [now, setNow] = useState({ from: to, to, turn: 0, t: 1 })
  if (now.to !== to) setNow({ from: { ...now.to, spans: between(now.from.spans, now.to.spans, now.t) }, to, turn: wayTo(frac.parts, now.to.open, to.open), t: reduceMo() ? 1 : 0 })
  useEffect(() => {
    if (reduceMo()) return
    let id = 0, start = 0
    const frame = (time: number) => {
      start ||= time
      const t = Math.min(1, (time - start) / LASTS)
      setNow((was) => (was.to !== to || was.t >= 1 ? was : { ...was, t: t < 1 ? soft(t) : 1 }))
      if (t < 1) id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [to])
  return now
}
function useRoom(box: React.RefObject<HTMLElement | null>) {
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
function Engraving({ name, ink }: { name: string; ink?: string }) {
  const box = useRef<HTMLDivElement>(null), kind = useStore(look)
  useEffect(() => { if (box.current) drawFigure(box.current, name, { size: 112, color: ink }) }, [name, ink, kind])
  return <div className="fr-disc" ref={box} />
}
interface Asked {
  frac: Frac
  /** the part whose inside is seen; '' is the whole */
  open: string
  /** the one that is read, and the one under the mouse, here or in the list */
  lit: string; hot: string; onHot: (at: string) => void
  onPick: (at: string) => void; onOut: () => void; out: string
}
export function Shell({ frac, open, lit, hot, onHot, onPick, onOut, out }: Asked) {
  const box = useRef<HTMLDivElement>(null), { w, h } = useRoom(box), inks = useInks(), kind = useStore(look), dark = kind === 'grafit' || kind === 'current'
  const lines = useMemo(() => (dark ? inks : inks.map((x) => mix(x, '#1a1917', 0.24))), [inks, dark])
  const to = useMemo((): Picture => ({ open, spans: layout(frac.parts, open),
    colours: { inks: lines, many: frKids(frac.parts, open).length || 1, own: open && inkOf(lines, open) } }), [frac.parts, open, lines])
  const { from, turn, t, to: next } = useTurn(frac, to), p = useMemo(() => placeIn(w, h), [w, h]), rests = t >= 1
  const spans = useMemo(() => between(from.spans, next.spans, t), [from, next, t])
  const drawn = useMemo(() => (w ? ribs(p, Math.hypot(w, h) / 2, from.colours, next.colours, turn, t, RIBS) : []), [w, h, p, from, next, turn, t])
  /* what is only passed on the way keeps its walls, and gets no name */
  const stays = (at: string) => [from.spans, next.spans].some((x) => { const [a, b] = x.get(at) ?? [0, 0]; return b > a && a > -0.001 && a < 0.999 })
  const seen = [...spans].filter(([at, [a, b]]) => at && b - a > 0.004 && b > -0.98 && a < 2), rooms = seen.filter(([at, [a]]) => a > -0.6 && a < 1.2 && stays(at))
  const walls = [...new Set(seen.flatMap(([, x]) => x).map((x) => x.toFixed(3)))].map(Number).filter((x) => x > -0.98 && x < 2.001)
  const near = hot || lit, mark = near && spans.get(near)
  return (
    <div className="fr-shell" ref={box} aria-hidden="true" data-open={open} data-rests={rests}>
      {w > 0 && <svg viewBox={`0 0 ${w} ${h}`}>
        {mark && mark[0] > -0.5 && <path className="fr-lit" d={chamber(p, ...mark)} style={{ fill: inkOf(inks, near) }} />}
        <g fill="none">{drawn.map((r, i) => <path key={i} d={r.d} stroke={r.colour} strokeWidth={r.width} strokeOpacity={r.faint} />)}</g>
        <path className="fr-gap" d={band(p, -0.7, 4, 1, 1.05)} /><path className="fr-rim" d={band(p, -0.7, 4, 0.985, 1.004)} />
        <g className="fr-walls">{walls.map((x) => <path key={x} d={wallPath(p, x)} strokeWidth={Math.max(1, 2.7 * SMALLER ** (-0.5 * x))} />)}</g>
        <rect className={open ? 'fr-out' : undefined} width={w} height={h} fill="none" onClick={open ? onOut : undefined}>{open && <title>{out}</title>}</rect>
        {rests && rooms.map(([at, x]) => <path key={at} className="fr-room" data-at={at} d={chamber(p, ...x)} onClick={() => onPick(at)} onPointerMove={() => onHot(at)} onPointerLeave={() => onHot('')} />)}
      </svg>}
      {rooms.map(([at, x]) => {
        const m = middle(p, ...x), one = frac.parts.find((y) => y.at === at), named = m.r > 44, size = Math.min(120, m.r * (named ? 1.3 : 1.45))
        if (!one || size < 22) return null
        return (
          <div key={at} className={at === near ? 'fr-name on' : 'fr-name'} style={{ left: m.x, top: m.y, '--s': `${size}px`, '--k': inkOf(inks, at) } as CSSProperties}>
            {size > 44 && <Engraving name={one.f} ink={kind === 'kolaz' ? inkOf(inks, at) : undefined} />}<i>{at}</i>{named && <b style={{ maxWidth: m.r * 2.1 }}>{one.n}</b>}
          </div>
        )
      })}
    </div>
  )
}
