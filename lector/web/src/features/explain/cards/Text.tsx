import { Fragment, useLayoutEffect, useMemo, useRef, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { dgMark } from 'lector:texts'
import { Shot, Stage, type Term } from '../../../shared/engines'
import { textsNow } from '../../../shared/texts'
import { showTerm } from './term'
import { CARDS } from './texts'

/** `names` between backticks are set as code. */
export const coded = (text: string): ReactNode => text.split('`').map((x, i) => (i % 2 ? <code key={i}>{x}</code> : x))

function Known({ term, children }: { term: Term; children: ReactNode }) {
  const tell = (e: { currentTarget: Element; stopPropagation: () => void }) => {
    e.stopPropagation()
    showTerm(e.currentTarget.getBoundingClientRect(), term.w, term.is, textsNow(CARDS).whatIs(term.w))
  }
  /* Chrome marks nothing when the mouse goes down on something in the middle of a text that can have the focus, so at that moment it cannot */
  const press = (e: PointerEvent<HTMLElement>) => { const it = e.currentTarget; it.removeAttribute('tabindex'); setTimeout(() => { it.tabIndex = 0 }) }
  const click = (e: MouseEvent<HTMLElement>) => { if (getSelection()?.isCollapsed !== false) tell(e) } // whoever marks the word does not ask what it means
  return <dfn role="button" tabIndex={0} title={term.is} onPointerDown={press} onClick={click} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tell(e) } }}>{children}</dfn>
}
/** The texts of one card; the first place of each term gets a dotted line, and a click says what it means here. */
export function explained(texts: string[], terms: Term[]): ReactNode[] {
  const find = Stage.finder(terms), done = new Set<string>()
  return texts.map((text, k) => {
    /* the search does not look into code */
    const out: ReactNode[] = []
    text.split('`').forEach((part, i) => {
      if (i % 2) { out.push(<code key={out.length}>{part}</code>); return }
      let at = 0
      for (const h of terms.length ? find(part).filter((x) => !done.has(x.w.w)).sort((a, b) => a.a - b.a) : []) {
        if (done.has(h.w.w)) continue
        done.add(h.w.w)
        out.push(part.slice(at, h.a), <Known key={`t${out.length}`} term={h.w}>{part.slice(h.a, h.b)}</Known>)
        at = h.b
      }
      out.push(part.slice(at))
    })
    return <Fragment key={k}>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</Fragment>
  })
}

/** The text of a chapter: paragraphs, points, tables and code. shot.js builds it from elements, so nothing in it runs as markup. */
export function Rich({ text, look = 'dk-say sx-say' }: { text: string; look?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!box.current) return
    const built = Shot.rich(document.createElement('div'), text)
    dgMark(built)
    box.current.replaceChildren(...built.childNodes)
  }, [text])
  return <div className={look} ref={box} />
}
export function Paragraphs({ text, terms }: { text: string; terms: Term[] }) {
  const list = useMemo(() => text.split(/\n+/).filter((x) => x.trim()), [text])
  return <div className="dk-say">{explained(list, terms).map((x, i) => <p key={i}>{x}</p>)}</div>
}
