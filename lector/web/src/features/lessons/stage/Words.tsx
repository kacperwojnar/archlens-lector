import type { ReactNode } from 'react'
import { partClass, type Is, type Tell } from './tools'

/* The tools that are made of words. */
/** The words that are being said are marked where they stand. */
export function Said({ text, tell }: { text: string; tell: Tell }): ReactNode {
  const words = tell.words.trim().toLowerCase(), at = words ? text.toLowerCase().indexOf(words) : -1
  return at < 0 ? text : <>{text.slice(0, at)}<mark>{text.slice(at, at + words.length)}</mark>{text.slice(at + words.length)}</>
}
const only = (tell: Tell, i: number): Tell => (tell.on && tell.part === i ? tell : { ...tell, words: '' })

export function Title({ x, title, tell }: { x: Is<'title'>; title: string; tell: Tell }) {
  return <>{x.over && (x.at?.[3] ?? 0) > 1 && <p className="sg-over">{x.over}</p>}<h1 id="st" className="sg-title"><Said text={title} tell={tell} /></h1></>
}
export function Statement({ x, tell }: { x: Is<'statement'>; tell: Tell }) {
  return (
    <div className="sg-say">
      <p className="t">{x.t.split(/\[\[(.+?)\]\]/).map((s, i) => (i % 2 ? <em key={i}>{s}</em> : <span key={i}><Said text={s} tell={tell} /></span>))}</p>
      {x.sub && <p className="sub">{x.sub}</p>}
    </div>
  )
}
export function Points({ x, tell }: { x: Is<'points'>; tell: Tell }) {
  return <ul className={`sg-points ${x.as}`}>{x.items.map((s, i) => <li key={i} data-p={i + 1} className={partClass(tell, i + 1) || undefined}><span><Said text={s} tell={only(tell, i + 1)} /></span></li>)}</ul>
}
export const Text = ({ x, tell }: { x: Is<'text'>; tell: Tell }) => <div className="sg-text">{x.h && <h3>{x.h}</h3>}<p><Said text={x.t} tell={tell} /></p></div>
export const Term = ({ x, tell, not }: { x: Is<'term'>; tell: Tell; not: string }) =>
  <dl className="sg-term"><dt>{x.w}</dt><dd><Said text={x.d} tell={tell} />{x.not && <small><i>{not}</i> {x.not}</small>}</dd></dl>
export function Quotes({ x, tell }: { x: Is<'said'>; tell: Tell }) {
  return <div className="sg-quotes">{x.items.map((q, i) => (
    <figure key={i} data-p={i + 1} className={[q.k, partClass(tell, i + 1)].filter(Boolean).join(' ') || undefined}><blockquote><Said text={q.t} tell={only(tell, i + 1)} /></blockquote>{q.who && <figcaption>{q.who}</figcaption>}</figure>
  ))}</div>
}
