import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Actor } from 'lector:ways'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { useWidth } from '../cards/useWidth'
import { Art } from '../cards/Pictures'
import { allNodes, nodeOf } from '../cards/nodes'
import { sentences } from '../cards/blocks'
import { goTo, openNode, type Panel } from '../cards/player'
import { reading } from '../cards/aloud'
import { coded } from '../cards/Text'
import { CARDS } from '../cards/texts'
import type { DeckNode } from '../cards/types'
import { scenesOf, spotFigure } from './scenes'
import { WAYS } from './texts'

/* An imagined place: where somebody arrives, and the whole way at the end. The scenes between them are in Scene.tsx. */

/** Sentences that can be read aloud one by one: the one that is being read stands out, and so do those before it. */
export function Said({ tag: Tag = 'p', look, list, children, long }: { tag?: 'p' | 'h1' | 'h2' | 'span'; look?: string; list: string[]; children?: ReactNode; long?: number }) {
  const aloud = useStore(reading)
  return <Tag className={[look, !aloud && 'all'].filter(Boolean).join(' ')} data-say="1" style={long ? { '--n': long } as object : undefined}>{children}{list.map((t, i) => <span key={i}>{coded(t)} </span>)}</Tag>
}
/** Who stands for whom. */
export function Actors({ cast, who, size, flip }: { cast: Actor[]; who?: number[]; size: number; flip: boolean }) {
  return cast.map((c, i) => {
    const [a, r] = flip ? [c.r, c.a] : [c.a, c.r]
    return <div key={i} className={!who || who.includes(i) ? 'wo-act on' : 'wo-act'}><Art name={c.f} size={size} moves={size > 80} /><b>{soft(a)}</b><span>=&nbsp;{soft(r)}</span></div>
  })
}
const soft = (s: string) => s.replace(/\S{12,}/g, (w) => w.replace(/[a-z0-9](?=[A-Z])|[./_](?=\w)/g, '$&\u200b'))

export function Arrive({ n, flip }: { n: DeckNode; flip: boolean }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), w = n.world!, name = w.kick || w.place || n.title, open = w.open ? <Said look="wo-say" list={sentences(w.open)} /> : null
  const todo = w.todo && <p className="wo-todo"><b>{cards.move}</b>{coded(w.todo)}</p>, cast = w.cast ?? []
  return (
    <div className="wo-sc arrive gb">
      <p className="wo-kick">{w.kick ? cards.inOne : t.place}</p>
      <Said tag="h1" look={w.kick ? 'kick' : ''} list={[name]} long={name.length} />
      <div className="wo-sheet"><Said look="wo-gist" list={sentences(w.gist)} />{!w.kick && open}{todo}</div>
      {w.kick && <div className="wo-here"><i>{t.place}</i><b>{w.place}</b>{open}{w.pull && <Said look="wo-pull" list={[w.pull]} />}</div>}
      {cast.length > 0 && <div className="wo-troupe"><Actors cast={cast} size={118} flip={flip} /></div>}
    </div>
  )
}

/** What this one is joined with in other branches. */
function tiesOf(p: Panel, n: DeckNode): [DeckNode, string][] {
  const out = new Map<string, string>()
  for (const l of n.world?.links ?? []) if (nodeOf(p.s, l.to)) out.set(l.to, l.how)
  for (const x of allNodes(p.s)) for (const l of x.world?.links ?? []) if (l.to === n.id && !out.has(x.id)) out.set(x.id, l.how)
  for (const j of n.joins ?? []) if (nodeOf(p.s, j) && !out.has(j)) out.set(j, '')
  return [...out].slice(0, 4).map(([id, how]) => [nodeOf(p.s, id)!, how])
}
/** The dotted line from landmark to landmark. */
function useWay() {
  const way = useRef<HTMLDivElement>(null), line = useRef<SVGPathElement>(null), W = useWidth(way)
  const draw = () => {
    const box = way.current, r = box?.getBoundingClientRect()
    if (!box || !r) return
    const at = [...box.querySelectorAll('.wo-stop>.fg')].map((f) => { const q = f.getBoundingClientRect(); return [q.left + q.width / 2 - r.left, q.top + q.height / 2 - r.top] })
    line.current?.parentElement?.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`)
    line.current?.setAttribute('d', at.map(([x, y], k) => {
      if (!k) return `M${x} ${y}`
      const [a, b] = at[k - 1], m = (a + x) / 2
      return Math.abs(x - a) > 40 ? `C${m} ${b} ${m} ${y} ${x} ${y}` : `L${x} ${y}`
    }).join(''))
  }
  useLayoutEffect(draw)
  useEffect(draw, [W])
  return { way, line }
}
/** The whole walk in one look. The last glance is the one that is kept, so it holds the answer, the way to it and where the picture
 *  stops being true. */
export function WholeWay({ n, p }: { n: DeckNode; p: Panel }) {
  const t = useTexts(WAYS), cards = useTexts(CARDS), w = n.world!, scenes = scenesOf(n), ties = tiesOf(p, n), { way, line } = useWay()
  return (
    <div className="wo-sc pano ga">
      <p className="wo-kick">{t.wholeLook}</p>
      <Said tag="h1" look="kick" list={[w.kick]} long={w.kick.length} />
      <div className="wo-way" ref={way} style={{ '--c': scenes.length } as object}>
        <svg aria-hidden="true"><path ref={line} /></svg>
        {scenes.map((s, k) => (
          <button key={k} type="button" className={s.aha ? 'wo-stop aha' : 'wo-stop'} title={t.scene(k + 1)} onClick={() => goTo(k + 1)}>
            {s.by && k > 0 && <em>{cards[`by_${s.by}` as 'by_so']}</em>}
            <Art name={spotFigure(n, s)} size={150} ink={1} moves={s.aha} />
            <span className="wo-cap"><i>{k + 1}{s.spot && `. ${s.spot}`}</i><b>{s.title}</b>{(s.real || s.points[0]) && <span>{s.real || s.points[0]}</span>}</span>
          </button>
        ))}
      </div>
      {(w.todo || w.limit || ties.length > 0) && (
        <div className="wo-end">
          {w.todo && <p><i>{cards.move}</i><span data-say="1"><span>{coded(w.todo)}</span></span></p>}
          {w.limit && <p><i>{t.limitK}</i><span>{coded(w.limit)}</span></p>}
          {ties.length > 0 && <p><i>{cards.tiesK}</i><span className="wo-ties">{ties.map(([x, how]) => <button key={x.id} type="button" className="tk-link" onClick={() => openNode(x.id)}>{x.title}{how && ` · ${how}`}</button>)}</span></p>}
        </div>
      )}
    </div>
  )
}
