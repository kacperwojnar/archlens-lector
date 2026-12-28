import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { evKind, type Every } from 'lector:ways'
import { Stage } from '../../../shared/engines'
import { useTexts } from '../../../shared/texts'
import { graphOf, placed } from './graph'
import { WAYS } from './texts'

const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type Label = { m: string[]; at: [number, number] }

/** What a lit line carries. A label is moved until it covers no service and no other label. */
function useLabels(labels: Label[], boxes: ReturnType<typeof placed>['boxes'], W: number, H: number) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const kept: number[][] = [...boxes.values()].map((b) => [b.x + b.w / 2, b.y + b.h / 2, b.w, b.h])
    box.current?.querySelectorAll<HTMLElement>('.ev-t').forEach((e, i) => {
      const w = e.offsetWidth, h = e.offsetHeight, [x, y] = labels[i].at, cx = between(x, w / 2 + 1, W - w / 2 - 1)
      let cy = y
      for (let k = 0; k < 6; k++) {
        const q = kept.find((r) => Math.abs(r[0] - cx) < (r[2] + w) / 2 && Math.abs(r[1] - cy) < (r[3] + h) / 2 + 1)
        if (!q) break
        cy = q[1] + (cy >= q[1] ? 1 : -1) * ((q[3] + h) / 2 + 2)
      }
      cy = between(cy, h / 2, H - h / 2)
      kept.push([cx, cy, w, h])
      e.style.left = `${cx - w / 2}px`
      e.style.top = `${cy - h / 2}px`
    })
  })
  return box
}

/** The services and the messages between them; what the thing with the number `on` takes and sends is lit. */
export function EachMap({ e, on, go }: { e: Every; on: number; go: (i: number) => void }) {
  const t = useTexts(WAYS), outer = useRef<HTMLDivElement>(null), [[W, high], setSize] = useState([0, 0])
  const graph = graphOf(e), { nodes, wires } = graph, shown = nodes.length > 1 && wires.length > 0
  useEffect(() => {
    const it = outer.current
    if (!it) return
    const watch = new ResizeObserver(() => setSize([it.clientWidth, it.clientHeight]))
    watch.observe(it)
    return () => watch.disconnect()
  }, [shown])
  const { boxes, H, slim } = placed(graph, W, high), x = e.items.at(on), item = on >= 0 ? x : undefined, near = new Set(item ? [item.s] : []), labels: Label[] = []
  const lines = !W ? [] : wires.map((w) => ({ w, lit: !!item && w.by.has(on) })).sort((a, b) => Number(a.lit) - Number(b.lit)).map(({ w, lit }) => {
    const others = [...boxes].filter(([s]) => s !== w.a && s !== w.b).map(([, b]) => b), back = wires.some((v) => v.a === w.b && v.b === w.a)
    const way = Stage.route(boxes.get(w.a)!, boxes.get(w.b)!, others, W, H, back ? 9 : 0), end = way.at(-1)!, before = way[Math.max(0, way.length - 5)]
    if (lit) { near.add(w.a); near.add(w.b); labels.push({ m: [...(w.by.get(on) ?? w.m)], at: way[way.length >> 1] }) }
    return { key: `${w.a}\n${w.b}`, lit, d: `M${way.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}`, end, turn: (Math.atan2(end[1] - before[1], end[0] - before[0]) * 57.3).toFixed(1) }
  })
  const box = useLabels(labels, boxes, W, H)
  if (!shown) return <div className="ev-map" hidden />
  return (
    <div className="ev-map" ref={outer}>
      {W > 0 && (
        <div className={item ? 'ev-in lit' : 'ev-in'} style={{ height: H }} ref={box}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            {lines.map((l) => (
              <g key={l.key}>
                <path className={l.lit ? 'on' : ''} d={l.d} />
                <path className={l.lit ? 'tip on' : 'tip'} d="M0 0L-9 -4.5L-9 4.5Z" transform={`translate(${l.end[0].toFixed(1)} ${l.end[1].toFixed(1)}) rotate(${l.turn})`} />
              </g>
            ))}
          </svg>
          {nodes.map((s) => {
            const b = boxes.get(s.s)!, look = ['ev-s', !s.n && 'out', slim && 'slim', item?.s === s.s && 'on', near.has(s.s) && 'near'].filter(Boolean).join(' ')
            const about = !s.n ? t.evOnly : e.kind === 'module' ? '' : `${s.n} ${evKind(e.kind, s.n)}`
            return (
              <button key={s.s} type="button" className={look} disabled={!s.n} style={{ left: b.x, top: b.y, width: b.w, height: b.h }} onClick={() => go(e.items.findIndex((y) => y.s === s.s))}>
                <b>{s.s}</b><small>{about}</small>
              </button>
            )
          })}
          {labels.map((l, i) => <span key={i} className="ev-t">{l.m[0]}{l.m.length > 1 && ` +${l.m.length - 1}`}</span>)}
        </div>
      )}
    </div>
  )
}
