import { useId, useMemo } from 'react'
import { SlideKit } from 'lector:slidekit'
import { Figure } from '../../../shared/ui/FigureBox'
import { partClass, type Is, type Tell } from './tools'
import { Said } from './Words'

/** Parts and what goes between them. The page lays it out: along the longer side of its place, each part one step after whoever leads to it. */
export function Graph({ x, tell, wide }: { x: Is<'graph'>; tell: Tell; wide: boolean }) {
  const g = useMemo(() => SlideKit.layout(x, wide), [x, wide]), id = useId().replace(/\W/g, ''), [x0, y0, w, h] = g.box, n = x.nodes.length
  /* a way that is told shows both of its ends as well */
  const way = tell.on && tell.part > n ? x.ways[tell.part - n - 1] : null
  const near = (node: string) => !!way && (way.a === node || way.b === node)
  return (
    <div className="sg-graph" style={{ width: w, height: h }}>
      <svg viewBox={`${x0} ${y0} ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <defs><marker id={id} viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" /></marker></defs>
        {g.ways.map((e, i) => <path key={i} className={[e.k, partClass(tell, n + i + 1)].filter(Boolean).join(' ') || undefined} d={e.d} markerEnd={`url(#${id})`} />)}
      </svg>
      {g.nodes.map((v, i) => (
        <div key={v.id} data-p={i + 1} data-id={v.id} className={['node', v.k, v.f && 'fig', near(v.id) ? 'now' : partClass(tell, i + 1)].filter(Boolean).join(' ')} style={{ left: v.x - x0, top: v.y - y0, width: g.w, height: g.h }}>
          {v.f && <Figure name={v.f} size={62} />}<span><b><Said text={v.n} tell={tell} /></b>{v.t && <small>{v.t}</small>}</span>
        </div>
      ))}
      {g.ways.map((e, i) => e.t && <em key={i} data-p={n + i + 1} className={[e.k, partClass(tell, n + i + 1)].filter(Boolean).join(' ') || undefined} style={{ left: e.x - x0, top: e.y - y0 }}><Said text={e.t} tell={tell} /></em>)}
    </div>
  )
}
