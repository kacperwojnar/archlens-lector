import { useEffect, type RefObject } from 'react'
import { useStore } from '../../../shared/store'
import { useTexts } from '../../../shared/texts'
import { news } from '../cards/nodes'
import type { DeckCard, DeckNode } from '../cards/types'
import { dropMark, marksOf } from './edit'
import { READ } from './texts'

/* What somebody has marked for themselves, and what they have written at it. The words are lit where they stand; the page itself is not changed. */

/** Where these words stand inside an element, however they are cut into spans. */
export function rangeOf(root: Element, words: string): Range | null {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), at: [Text, number][] = []
  let text = ''
  for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) for (let i = 0; i < t.data.length; i++) {
    const c = /\s/.test(t.data[i]) ? ' ' : t.data[i]
    if (c === ' ' && text.endsWith(' ')) continue
    text += c
    at.push([t, i])
  }
  const i = text.indexOf(words), first = at.at(i), last = at.at(i + words.length - 1)
  if (i < 0 || !words || !first || !last) return null
  const range = document.createRange()
  range.setStart(first[0], first[1])
  range.setEnd(last[0], last[1] + 1)
  return range
}

/** Lights up everything that is marked on this page. */
export function useMarks(box: RefObject<HTMLElement | null>, n: DeckNode): void {
  const v = useStore(news)
  useEffect(() => {
    if (!('highlights' in CSS)) return
    const paint = () => {
      const all = [...(box.current?.querySelectorAll<HTMLElement>('.dk-sec') ?? [])]
      const ranges = marksOf(n).flatMap((m) => { const e = all.find((x) => x.dataset.id === m.c), r = e && rangeOf(e, m.q); return r ? [r] : [] })
      if (ranges.length) CSS.highlights.set('rdmark', new Highlight(...ranges)); else CSS.highlights.delete('rdmark')
    }
    const frame = requestAnimationFrame(paint)
    return () => { cancelAnimationFrame(frame); CSS.highlights.delete('rdmark') }
  }, [box, n, v])
}

/** The own notes under a part. Words that were only marked need no line here. */
export function Notes({ n, c }: { n: DeckNode; c: DeckCard }) {
  const t = useTexts(READ), list = marksOf(n).filter((m) => m.c === c.id)
  if (!list.length) return null
  return (
    <ul className="rd-notes" aria-label={t.ownNotes}>
      {list.map((m) => <li key={m.id}><q>{m.q}</q>{m.t && <p>{m.t}</p>}<button type="button" className="tk-link" onClick={() => dropMark(n, m.id)}>{t.unmark}</button></li>)}
    </ul>
  )
}
