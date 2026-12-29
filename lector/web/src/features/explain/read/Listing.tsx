import { Fragment, type CSSProperties } from 'react'
import { Walk } from 'lector:walk'
import { coded } from '../cards/Text'
import type { Code, Step } from './shape'

/** One line of code in its colours. A long one goes on below itself, a little further in. */
export function Line({ text, lang }: { text: string; lang: string }) {
  return <code style={{ '--n': text.search(/\S|$/) } as CSSProperties}>{text ? Walk.tokens(text, lang).map(([k, t], i) => (k ? <span key={i} className={`c-${k}`}>{t}</span> : <Fragment key={i}>{t}</Fragment>)) : '\u00a0'}</code>
}
const has = (s: Step | undefined, line: number) => !!s?.lines && line >= s.lines[0] && line <= s.lines[1]

/** Code as it stands in its file. steps: which of them are told at it; the one that is read now lights its lines up, and what the lines do
 *  stands right under them. from, to: only a piece of it. numbers: each step has its number at its first line, and its note stands there too. */
export function Listing({ code, steps, now = -1, from = 1, to = code.lines.length, head = true, numbers = false, onStep }: {
  code: Code; steps: Step[]; now?: number; from?: number; to?: number; head?: boolean; numbers?: boolean; onStep?: (j: number) => void
}) {
  const lit = steps[now] as Step | undefined, told = steps.some((s) => s.lines)
  return (
    <div className="wk-code rd-code">
      {head && (code.at || code.lang) && <p className="wk-file"><b>{code.at || code.lang}</b>{code.at && <span>{code.lang}</span>}</p>}
      <ol>
        {code.lines.slice(from - 1, to).map((text, k) => {
          const no = from + k, starts = numbers ? steps.findIndex((s) => s.lines?.[0] === no) : -1
          const notes = steps.flatMap((s, j) => (s.note && s.lines?.[numbers ? 0 : 1] === no ? [j] : []))
          return (
            <li key={no} className={lit?.lines ? (has(lit, no) ? 'on' : 'faint') : told && !steps.some((s) => has(s, no)) ? 'un' : undefined}>
              <i>{starts >= 0 && <button type="button" className="rd-no" aria-label={steps[starts].h} onClick={() => onStep?.(starts)}>{starts + 1}</button>}{no}</i><Line text={text} lang={code.lang} />
              {notes.map((j) => <em key={j} className="rd-note">{coded(steps[j].note)}</em>)}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
