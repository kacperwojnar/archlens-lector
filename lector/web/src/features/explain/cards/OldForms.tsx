import type { ReactNode } from 'react'
import { useSettings } from '../../../shared/settings/settings'
import { useTexts } from '../../../shared/texts'
import { copyText } from '../../../shared/ui/copy'
import { LineForm } from './LineForm'
import { MapForm } from './MapForm'
import { coded } from './Text'
import { CARDS } from './texts'
import type { Block } from './types'

/* The older forms of a card. The newer ones are drawn by lector/deck/forms.js (Form.tsx). */
const MARK: Record<string, string> = { good: '✓', bad: '✕', open: '?' }
function Mark({ k }: { k: string }) {
  const t = useTexts(CARDS)
  return k ? <i className="bk-k" aria-label={t[`k_${k}` as 'k_good']}>{MARK[k]}</i> : null
}

function TableForm({ b }: { b: { cols: string[]; rows: { l: string; c: { t: string; k: string }[] }[]; pick: number; why: string } }) {
  const t = useTexts(CARDS), pick = (i: number) => (i === b.pick ? 'pick' : '')
  return (
    <>
      <div className="bk-wrap">
        <table>
          <tbody>
            <tr><td />{b.cols.map((c, i) => <th key={i} scope="col" className={pick(i)}>{coded(c)}{i === b.pick && <small>{t.picked}</small>}</th>)}</tr>
            {b.rows.map((r, i) => <tr key={i}><th scope="row">{coded(r.l)}</th>{r.c.map((c, k) => <td key={k} className={`${pick(k)} ${c.k}`.trim()} data-l={b.cols[k]}><Mark k={c.k} />{coded(c.t)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      {b.why && <p className="bk-why">{coded(b.why)}</p>}
    </>
  )
}
function ListForm({ b }: { b: { items: { n: string; in: string; t: string; at: string; k: string }[] } }) {
  const groups = [...new Set(b.items.map((x) => x.in))]
  return groups.map((name) => (
    <div key={name}>
      {name && groups.length > 1 && <h3 className="bk-g">{coded(name)}</h3>}
      <ul className="bk-list">
        {b.items.filter((x) => x.in === name).map((x, i) => (
          <li key={i} className={x.k || undefined}><p className={x.k || undefined}><Mark k={x.k} /><b>{coded(x.n)}</b>{x.at && <span className="ev-p">{x.at}</span>}</p>{x.t && <p className="bk-t">{coded(x.t)}</p>}</li>
        ))}
      </ul>
    </div>
  ))
}
function StepsForm({ b }: { b: { items: { t: string; code: string; ok: string }[] } }) {
  const t = useTexts(CARDS)
  return (
    <ol className="bk-steps">
      {b.items.map((x, i) => (
        <li key={i}>
          <p className="bk-t">{coded(x.t)}</p>
          {x.code && <div className="bk-code"><pre className="sh-code">{x.code}</pre><button type="button" className="tk-link" onClick={() => void copyText(x.code)}>{t.copy}</button></div>}
          {x.ok && <p className="bk-ok"><i>✓ {t.stepOk} </i>{coded(x.ok.replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (c) => c.toLowerCase()))}</p>}
        </li>
      ))}
    </ol>
  )
}
function BarsForm({ b }: { b: { u: string; items: { l: string; v: number; k: string }[] } }) {
  const { lang } = useSettings(), top = Math.max(...b.items.map((x) => x.v)), long = b.u.length > 8
  return (
    <>
      {long && <p className="bk-u">{b.u}</p>}
      <dl className="bk-bars">
        {b.items.map((x, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <dt>{coded(x.l)}</dt><dd><i className={x.k || undefined} style={{ width: `${Math.max(0.6, (x.v / top) * 100)}%` }} /><b>{x.v.toLocaleString(lang)}{b.u && !long ? `\u00a0${b.u}` : ''}</b></dd>
          </div>
        ))}
      </dl>
    </>
  )
}
/** A text with some of its pieces marked, each at its first place. */
function marked(text: string, marks: string[], put: (piece: string, i: number) => ReactNode): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  marks.map((m, i): [number, number, number] => [text.indexOf(m), m.length, i]).filter(([a]) => a >= 0).sort((p, q) => p[0] - q[0]).forEach(([a, n, i]) => {
    if (a < at) return
    out.push(text.slice(at, a), put(text.slice(a, a + n), i))
    at = a + n
  })
  return [...out, text.slice(at)]
}
function PairForm({ b }: { b: { task: string; sides: { n: string; text: string; marks: string[]; end: string; k: string }[] } }) {
  const wide = Math.min(46, Math.max(...b.sides.flatMap((x) => x.text.split('\n').map((l) => l.length))))
  return (
    <>
      {b.task && <p className="bk-u">{coded(b.task)}</p>}
      <div className="bk-pair" style={{ '--c': wide } as object}>
        {b.sides.map((x, i) => (
          <figure key={i} className={x.k || undefined}>
            <figcaption>{coded(x.n)}</figcaption><pre className="sh-code">{marked(x.text, x.marks, (p, k) => <mark key={k}>{p}</mark>)}</pre>
            {x.end && <p className={`bk-end ${x.k}`.trim()}><Mark k={x.k} />{coded(x.end)}</p>}
          </figure>
        ))}
      </div>
    </>
  )
}
/** The original stays whole, and each note stands at the words it is about. */
function SourceForm({ b }: { b: { at: string; text: string; marks: { q: string; t: string }[] } }) {
  const order = b.marks.map((m, i) => ({ i, a: b.text.indexOf(m.q) })).sort((x, y) => x.a - y.a).map((x) => x.i), number = (i: number) => order.indexOf(i) + 1
  return (
    <>
      {b.at && <p className="wo-loc">{b.at}</p>}
      <pre className="bk-src">{marked(b.text, b.marks.map((m) => m.q), (p, i) => <mark key={i}>{p}<sup>{number(i)}</sup></mark>)}</pre>
      <ol className="bk-notes">{order.map((i) => <li key={i}>{coded(b.marks[i].t)}</li>)}</ol>
    </>
  )
}
const wordsIn = (x: unknown): string[] => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(wordsIn) : x && typeof x === 'object' ? Object.values(x).flatMap(wordsIn) : []).filter((s) => s.trim().length > 1)
/** A moving picture is still on the old page: here are its words. */
function LiveForm({ b }: { b: { v: unknown } }) {
  const t = useTexts(CARDS)
  return <><ul className="bk-list">{[...new Set(wordsIn(b.v))].slice(0, 9).map((x) => <li key={x}><p><b>{x}</b></p></li>)}</ul><p className="bk-from">{t.moving}</p></>
}

const FORMS: Record<string, (p: { b: never }) => ReactNode> = {
  table: TableForm, list: ListForm, steps: StepsForm, bars: BarsForm, pair: PairForm, source: SourceForm, line: LineForm, map: MapForm, live: LiveForm,
}
export const isOldForm = (b: Block): boolean => Object.hasOwn(FORMS, b.block)
export function OldForm({ b }: { b: Block }) {
  const It = FORMS[b.block] as (p: { b: Block }) => ReactNode
  return <It b={b} />
}
