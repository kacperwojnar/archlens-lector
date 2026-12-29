import { useId } from 'react'
import { SlideKit } from 'lector:slidekit'
import { Figure } from '../../../shared/ui/FigureBox'
import { partClass, type Is, type Tell } from './tools'
import { Said } from './Words'

/* The tools that are pictures: things as engravings, layers, amounts, times and files. */
const of = (tell: Tell, i: number, more = '') => [more, partClass(tell, i)].filter(Boolean).join(' ') || undefined

export const OneFigure = ({ x, tell }: { x: Is<'figure'>; tell: Tell }) => <figure className="sg-fig"><Figure name={x.f} size={260} moves />{x.t && <figcaption><Said text={x.t} tell={tell} /></figcaption>}</figure>
const SIGN = { then: '→', and: '+', versus: '≠', or: '/' }
export function Figures({ x, tell }: { x: Is<'figures'>; tell: Tell }) {
  return <div className="sg-figs">{x.items.map((f, i) => (
    <div key={i} data-p={i + 1} className={of(tell, i + 1)}>
      {i > 0 && <i aria-hidden="true">{SIGN[x.by]}</i>}
      {f.f && <Figure name={f.f} size={132} />}{f.n && <b><Said text={f.n} tell={tell} /></b>}{f.t && <p>{f.t}</p>}
    </div>
  ))}</div>
}
export const Layers = ({ x, tell }: { x: Is<'layers'>; tell: Tell }) => (
  <ol className="sg-layers">{x.items.map((l, i) => <li key={i} data-p={i + 1} className={of(tell, i + 1, l.k)}><b><Said text={l.n} tell={tell} /></b>{l.t && <span>{l.t}</span>}</li>)}</ol>
)
export const Timeline = ({ x, tell }: { x: Is<'timeline'>; tell: Tell }) => (
  <ol className="sg-time" style={{ '--n': x.items.length } as React.CSSProperties}>
    {x.items.map((e, i) => <li key={i} data-p={i + 1} className={of(tell, i + 1, e.k)}><time>{e.at}</time><i aria-hidden="true">{e.k === 'good' ? '✓' : e.k === 'bad' ? '✕' : ''}</i><p><Said text={e.t} tell={tell} /></p></li>)}
  </ol>
)
export function Files({ x, tell, signs }: { x: Is<'tree'>; tell: Tell; signs: Record<'new' | 'changed' | 'gone', string> }) {
  return (
    <ul className="sg-tree">
      {SlideKit.tree(x.items).map((r, i) => {
        const it = r.i < 0 ? null : x.items[r.i]
        return (
          <li key={i} data-p={it ? r.i + 1 : undefined} className={it ? of(tell, r.i + 1, it.k || 'is') : 'dir'} style={{ '--deep': r.deep } as React.CSSProperties}>
            <code>{r.n}</code>{it && it.k && it.k !== 'main' && <em>{signs[it.k]}</em>}{it?.t && <span>{it.t}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/* ---- amounts ---- one kind of amount, so one ink; the one that matters is printed full, and each has its number beside it */
const number = (v: number, lang: string) => (Math.abs(v) >= 100 ? Math.round(v) : Number(v.toPrecision(3))).toLocaleString(lang)
export function Chart({ x, tell, lang, from }: { x: Is<'chart'>; tell: Tell; lang: string; from: string }) {
  const says = (v: number) => number(v, lang) + (x.u ? `\u00a0${x.u}` : '')
  return (
    <figure className={`sg-chart ${x.as}`}>
      {x.t && <figcaption>{x.t}</figcaption>}
      {x.as === 'line' ? <Line x={x} tell={tell} says={says} /> : <Bars x={x} tell={tell} says={says} />}
      {from && <small>{from}</small>}
    </figure>
  )
}
function Bars({ x, tell, says }: { x: Is<'chart'>; tell: Tell; says: (v: number) => string }) {
  const top = Math.max(...x.items.map((i) => i.v), 1e-9)
  return (
    <ul className="sg-bars">
      {x.items.map((b, i) => (
        <li key={i} data-p={i + 1} className={of(tell, i + 1, x.mark < 0 || i === x.mark ? 'main' : '')} title={`${b.l}: ${says(b.v)}`}>
          <span>{b.l}</span><div><i style={{ width: `${Math.max(0.6, (b.v / top) * 100)}%` }} /></div><b>{says(b.v)}</b>
        </li>
      ))}
    </ul>
  )
}
const W = 460, H = 190, L = 14, T = 32, B = 32
function Line({ x, tell, says }: { x: Is<'chart'>; tell: Tell; says: (v: number) => string }) {
  const id = useId(), vs = x.items.map((i) => i.v), hi = Math.max(...vs, 0), lo = Math.min(...vs, 0), n = x.items.length
  const at = (i: number) => [L + (i / (n - 1)) * (W - 2 * L), T + (1 - (vs[i] - lo) / (hi - lo || 1)) * (H - T - B)] as const
  const way = vs.map((_, i) => `${i ? 'L' : 'M'}${at(i).map((v) => v.toFixed(1)).join(' ')}`).join(''), zero = T + (hi / (hi - lo || 1)) * (H - T - B)
  /* only the ends, the highest and the one that matters carry a number: all of them would hide the line */
  const named = new Set([0, n - 1, vs.indexOf(hi), x.mark, tell.on ? tell.part - 1 : -1]), every = Math.ceil(n / 7)
  return (
    <svg className="sg-line" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id}>
      <title id={id}>{x.items.map((i) => `${i.l}: ${says(i.v)}`).join(', ')}</title>
      <path className="base" d={`M0 ${zero}H${W}`} /><path className="way" d={way} />
      {x.items.map((p, i) => {
        const [cx, cy] = at(i), side = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'
        return (
          <g key={i} data-p={i + 1} className={of(tell, i + 1, i === x.mark ? 'main' : '')}>
            <title>{`${p.l}: ${says(p.v)}`}</title><circle className="hit" cx={cx} cy={cy} r="17" /><circle cx={cx} cy={cy} r={i === x.mark ? 6.5 : 4} />
            {named.has(i) && <text className="v" x={cx} y={cy - 13} textAnchor={side}>{says(p.v)}</text>}
            {(i % every === 0 || i === n - 1 || i === x.mark) && <text className="l" x={cx} y={H - 9} textAnchor={side}>{p.l}</text>}
          </g>
        )
      })}
    </svg>
  )
}
