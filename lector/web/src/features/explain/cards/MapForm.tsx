import { useRef, useState } from 'react'
import { useWidth } from './useWidth'

interface Data { parts: { n: string; is: string }[]; links: { from: string; to: string; t: string }[] }

/** Every part one row below the first one that leads to it; a circle does not push anything down for ever. */
function rowsOf({ parts, links }: Data): string[][] {
  const row = new Map<string, number>(), into = new Set(links.map((l) => l.to)), start = parts.filter((p) => !into.has(p.n))
  const queue = (start.length ? start : parts.slice(0, 1)).map((p) => p.n)
  queue.forEach((n) => row.set(n, 0))
  while (queue.length) {
    const n = queue.shift()!
    for (const l of links) if (l.from === n && !row.has(l.to)) { row.set(l.to, row.get(n)! + 1); queue.push(l.to) }
  }
  const rows: string[][] = []
  for (const p of parts) (rows[row.get(p.n) ?? 0] ??= []).push(p.n)
  return rows.filter(Boolean)
}
interface Box { x: number; y: number }
/** Where the line from one middle to another leaves a box. */
function edge(a: Box, b: Box, w: number, h: number): Box {
  const dx = b.x - a.x, dy = b.y - a.y, k = Math.min(dx ? (w / 2 + 5) / Math.abs(dx) : Infinity, dy ? (h / 2 + 5) / Math.abs(dy) : Infinity)
  return { x: a.x + dx * k, y: a.y + dy * k }
}

/** Parts and what joins them. A part that is pointed at lights up its own links. */
export function MapForm({ b }: { b: Data }) {
  const box = useRef<HTMLDivElement>(null), W = useWidth(box)
  const [on, setOn] = useState(''), many = Math.max(2, Math.floor(W / 170))
  const rows = rowsOf(b).flatMap((r) => Array.from({ length: Math.ceil(r.length / many) }, (_, i) => r.slice(i * many, (i + 1) * many)))
  const h = 64, tall = 128, H = Math.max(300, rows.length * tall), at = new Map<string, Box>()
  const w = Math.max(90, Math.min(190, (W - 12) / Math.max(2, ...rows.map((r) => r.length)) - 16))
  rows.forEach((r, y) => r.forEach((n, k) => {
    const alone = r.length === 1 && rows.length > 2
    at.set(n, { x: alone ? W * (y % 2 ? 0.68 : 0.32) : (W * (k + 0.5)) / r.length, y: ((y + 0.5) * H) / rows.length })
  }))
  return (
    <div className="ev-map dk-map" ref={box}>
      {W > 0 && (
        <div className="ev-in" style={{ height: H }}>
          <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
            <defs><marker id="dkm" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor" /></marker></defs>
            {b.links.map((l, i) => {
              const p = at.get(l.from)!, q = at.get(l.to)!, back = b.links.some((m) => m.from === l.to && m.to === l.from), s = edge(p, q, w, h), e = edge(q, p, w, h)
              const len = Math.hypot(e.x - s.x, e.y - s.y) || 1
              const bend = back ? 26 : 0, mx = (s.x + e.x) / 2 - ((e.y - s.y) / len) * bend, my = (s.y + e.y) / 2 + ((e.x - s.x) / len) * bend
              return (
                <g key={i} className={on && on !== l.from && on !== l.to ? 'dim' : undefined}>
                  <path d={`M${s.x} ${s.y}Q${mx} ${my} ${e.x} ${e.y}`} markerEnd="url(#dkm)" />
                  {l.t && <text x={(s.x + e.x) / 4 + mx / 2} y={(s.y + e.y) / 4 + my / 2 + 4} textAnchor="middle">{l.t}</text>}
                </g>
              )
            })}
          </svg>
          {b.parts.map((p) => {
            const c = at.get(p.n)!
            return (
              <button key={p.n} type="button" className={`ev-s${on === p.n ? ' on' : ''}${w < 112 ? ' slim' : ''}`} style={{ left: c.x - w / 2, top: c.y - h / 2, width: w, height: h }} aria-pressed={on === p.n}
                onPointerEnter={() => setOn(p.n)} onPointerLeave={() => setOn('')} onClick={() => setOn(p.n)}><b>{p.n}</b><small>{p.is}</small></button>
            )
          })}
        </div>
      )}
    </div>
  )
}
