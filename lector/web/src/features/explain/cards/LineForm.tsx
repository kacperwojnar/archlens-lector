import { useRef, useState } from 'react'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { CARDS } from './texts'
import { useWidth } from './useWidth'

interface Line { n: string; p: number[][] }
interface Data { h?: string; x: string; u: string; s: Line[]; at: { x: number; t: string } | null }

const nice = (v: number) => { const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e }
/** The value of a line at x, also between two of its points. */
function valueAt({ p }: Line, x: number): number | null {
  const i = p.findIndex((q) => q[0] >= x)
  if (i < 0 || p[0][0] > x) return null
  if (p[i][0] === x || !i) return p[i][1]
  const [a, c] = [p[i - 1], p[i]]
  return a[1] + ((c[1] - a[1]) * (x - a[0])) / (c[0] - a[0])
}
function ticksOf(ys: number[]): { ticks: number[]; lo: number; hi: number } {
  const low = Math.min(...ys), high = Math.max(...ys), flat = low >= 0 && low > high * 0.6 && high > low
  const step = nice((high - (flat ? low : Math.min(0, low)) || Math.abs(high) || 1) / 3), lo = flat ? Math.floor(low / step) * step : Math.min(0, Math.floor(low / step) * step)
  const hi = Math.max(lo + step, Math.ceil(high / step - 1e-9) * step), ticks: number[] = []
  for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(Number(v.toPrecision(12)))
  return { ticks, lo, hi }
}

/** How something grows or falls. The lines differ by their stroke and are named, so no colour has to be told apart; the exact numbers
 *  are under the pointer and in a table. */
export function LineForm({ b }: { b: Data }) {
  const t = useTexts(CARDS), { lang } = useSettings(), box = useRef<HTMLDivElement>(null), W = useWidth(box)
  const [over, setOver] = useState<number | null>(null)
  const f = (v: number) => (Math.round(v * 100) / 100).toLocaleString(lang), u = b.u && b.u.length <= 8 ? `\u00a0${b.u}` : ''
  const xs = [...new Set(b.s.flatMap((q) => q.p.map((p) => p[0])))].sort((p, q) => p - q), x0 = xs[0], x1 = xs[xs.length - 1]
  const { ticks, lo, hi } = ticksOf(b.s.flatMap((q) => q.p.map((p) => p[1])))
  const H = W < 460 ? 230 : 270, L = Math.max(...ticks.map((v) => (f(v) + u).length)) * 7.4 + 12
  const ends = Math.max(...b.s.map((q) => q.n.length)) * 7.6 + 16, side = b.s.length > 1 && ends < W * 0.34
  const R = side ? ends : 16, T = b.at ? 30 : 14, B = b.x ? 46 : 28
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B)
  const gap = nice((x1 - x0) / (W < 460 ? 4 : 6))
  const marks = xs.length <= 6 ? xs : Array.from({ length: 12 }, (_, i) => Math.ceil(x0 / gap) * gap + i * gap).filter((v) => v <= x1 + gap / 1e6)
  const shown = marks.filter((v, i) => !i || X(v) - X(marks[i - 1]) >= 34)
  /* names at the ends of the lines move apart when two lines end close together */
  const names = b.s.map((q, i) => ({ q, i, y: Y(q.p[q.p.length - 1][1]) })).sort((p, q) => p.y - q.y)
  names.forEach((e, i) => { if (i) e.y = Math.max(e.y, names[i - 1].y + 18) })
  const point = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), v = x0 + ((((e.clientX - r.left) * W) / r.width - L) / (W - L - R)) * (x1 - x0)
    setOver(xs.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p)))
  }
  return (
    <>
      {b.u && !u && <p className="bk-u">{b.u}</p>}
      <div className="bk-line" ref={box}>
        {W > 0 && b.s.length > 1 && !side && <p className="bk-key">{b.s.map((q, i) => <span key={i}><svg width="30" height="10"><path d="M1 5H29" className={`ln l${i}`} /></svg>{q.n}</span>)}</p>}
        {W > 0 && (
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={b.h || b.s.map((q) => q.n).join(', ')} onPointerMove={point} onPointerLeave={() => setOver(null)}>
            {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className={v === lo ? 'base' : 'grid'} /><text x={L - 9} y={Y(v) + 4.5} textAnchor="end">{f(v) + u}</text></g>)}
            {shown.map((v) => <text key={v} x={X(v)} y={H - B + 19} textAnchor="middle">{f(v)}</text>)}
            {b.x && <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="ax">{b.x}</text>}
            {b.at && b.at.x >= x0 && b.at.x <= x1 && <><line x1={X(b.at.x)} x2={X(b.at.x)} y1={T - 6} y2={H - B} className="at" /><text x={X(b.at.x)} y="14" textAnchor="middle" className="nm">{b.at.t}</text></>}
            {b.s.map((q, i) => <path key={i} d={q.p.map((p, j) => `${j ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('')} className={`ln l${i}`} />)}
            {side && names.map((e) => <text key={e.i} x={W - R + 9} y={e.y + 4.5} className="nm">{e.q.n}</text>)}
            {over != null && <line x1={X(over)} x2={X(over)} y1={T} y2={H - B} className="cur" />}
            {over != null && b.s.map((q, i) => { const y = valueAt(q, over); return y == null ? null : <circle key={i} r="4.5" cx={X(over)} cy={Y(y)} className="dot" /> })}
          </svg>
        )}
        {over != null && (
          <div className="bk-tip" style={X(over) > W * 0.6 ? { right: W - X(over) + 12 } : { left: X(over) + 12 }}>
            <b>{b.x ? `${b.x}: ` : ''}{f(over)}</b>{b.s.map((q, i) => { const y = valueAt(q, over); return y == null ? null : <span key={i}>{b.s.length > 1 ? `${q.n}: ` : ''}{f(y)}{u}</span> })}
          </div>
        )}
      </div>
      <details className="bk-nums">
        <summary>{t.numbers}</summary>
        <table><tbody>
          <tr><th>{b.x}</th>{b.s.map((q, i) => <th key={i}>{q.n}</th>)}</tr>
          {xs.map((x) => <tr key={x}><td>{f(x)}</td>{b.s.map((q, i) => { const p = q.p.find((r) => r[0] === x); return <td key={i}>{p ? f(p[1]) + u : ''}</td> })}</tr>)}
        </tbody></table>
      </details>
    </>
  )
}
